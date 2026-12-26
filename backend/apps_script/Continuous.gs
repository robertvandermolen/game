/* Engine 3. Only the server can extend a recording. Playback and reconnection
 * drain completed callbacks from the tape, never draw a new outcome. */
var ContinuousCoach = (function () {
  'use strict';
  function fail(message) {
    const e = new Error(message || 'The recorded game and this decision do not match. Reload the game.');
    e.leagueCode = e.code = 'VALIDATION'; throw e;
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  const film = () => typeof LiveFilm !== 'undefined' ? LiveFilm : require('../../site/assets/live-film.js');
  const clamp = (x,a,b)=>Math.min(b,Math.max(a,x));
  const rounded = x=>Math.round(1e6*x)/1e6;
  // Independent blocks per play. Only consumed samples are copied to film.
  // No stream state, source key or unused bytes are sent to the browser.
  function stream(input, index, samples) {
    let block=[], n=0;
    return function () {
      if (!block.length) {
        const text=input.seed+'|film3|'+index+'|'+n++;
        block = typeof Utilities!=='undefined' && Utilities.DigestAlgorithm && Utilities.DigestAlgorithm.SHA_256 ?
          Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text).map(v=>v&255) :
          Array.from(require('node:crypto').createHash('sha256').update(text).digest());
      }
      let word=0;
      for(let k=0;k<4;k++)word=word*256+block.pop();
      if(samples)samples.push(word);
      return word/4294967296;
    };
  }
  function open(input,g) {
    const f=film().open(input);
    function initial(read) {
      f.start(read); f.stop();
      if(f.s.scene.ceremony){f.run(0,read);f.stop();}
    }
    if(!g.opening) {
      g.opening=[];
      initial(stream(input,'opening',g.opening));
    } else f.replay(g.opening,initial)();
    for(const row of g.tape) {
      f.aim(row.aim);
      f.replay(row.film,read=>{f.run(row.choice,read);f.stop();})();
      f.deltas();
    }
    return f;
  }
  function side(f) {
    const o=f.s.scene, grid=o.grid;
    if(typeof grid?.us==='boolean')return +!grid.us;
    return +/defen|goalkeeper|pitch|field|receiv|block|cover|stop|return|dig/i.test(f.s.board[4]);
  }
  // The playbook probability is the sport engine's own rate. The separate
  // continuation estimate uses score, time/outs, possession and pregame form.
  // It weights a two-branch change in scoring opportunity at the current phase.
  function estimate(input,f,shift) {
    const board=f.s.board, sport=input.sportKey.replace(/^(mens|womens)-/,'');
    const [a,b,phase,info]=board, diff=a-b;
    if(f.s.mode==='end')return {win:+(diff>0),draw:+(diff===0)};
    const match=phase.match(/(\d+):(\d+)/), seconds=match ? +match[1]*60+ +match[2] : 0;
    const period=Number(phase.match(/\d+/)?.[0]||1), possession=side(f)?-1:1;
    let left, scale, margin=diff, lift=0;
    if(sport==='volleyball') {
      const target=period===5?15:25;
      left=clamp((6-(board[5]+board[6])*1.2-Math.max(a,b)/target)/6,.04,1);
      margin=(board[5]-board[6])*7+diff*7/Math.max(7, target-Math.min(a,b));
      scale=5.4;
    } else if(sport==='soccer') {
      left=clamp(1-seconds/5400,.007,1);
      const edge=(input.win+input.draw/2-.5)*1.5;
      const row=i=>{
        const mean=1.45*left*Math.exp((i?-1:1)*edge)+
          (i===side(f)?.09:0)+Math.max(0,(i?-1:1)*shift);
        const out=[Math.exp(-mean)];
        for(let n=1;n<24;n++)out.push(out[n-1]*mean/n);
        return out;
      };
      let win=0,draw=0;const other=row(1);
      row(0).forEach((p,i)=>other.forEach((q,j)=>{if(diff+i>j)win+=p*q;else if(diff+i===j)draw+=p*q;}));
      return {win:Math.min(rounded(win),1-rounded(draw)),draw:rounded(draw)};
    } else if(sport==='basketball'||sport==='football') {
      const football=sport==='football', length=football?900:input.sportKey==='mens-basketball'?1200:600;
      left=(/^OT/.test(phase)?seconds||120:(length===1200?2-period:4-period)*length+seconds)/(football?3600:2400);
      scale=football?9:7.8;
      lift=possession*(football?clamp((100-(f.s.scene.grid?.y??75))*.052,0,5.2):.54);
    } else {
      const innings=sport==='baseball'?9:7, bottom=/Bottom/.test(phase);
      left=((innings-period)*6+(bottom?3:6)-parseInt(info,10))/(6*innings);
      scale=1.95; lift=possession*(bottom?.39:.08);
    }
    left=clamp(left||.01,.01,1);
    const prior=clamp(input.win,.03,.97), bias=Math.log(prior/(1-prior));
    const logit=(margin+lift+shift)/(scale*Math.sqrt(left+.016))+bias*Math.sqrt(left);
    return {win:rounded(1/(1+Math.exp(-logit))),draw:0};
  }
  function snapshot(input,g,f,close) {
    const {scene:o,board:b}=f.s, before=estimate(input,f,0);
    const active=f.active(), owner=side(f), grid=o.grid||{};
    const event={period:b[2],clock:b[3]||b[4],side:owner,active,scoreBefore:b.slice(0,2),
      callIndex:g.calls.length,targets:{},clockEnd:b[3]||b[4],seconds:0};
    if(grid.bases)Object.assign(event,{bases:grid.bases,outs:grid.outs,batterId:grid.batterId});
    if(grid.actorId)event.playerId=grid.actorId;
    if(grid.n)Object.assign(event,{down:grid.n,toGo:grid.y-grid.to,yard:grid.y});
    const family=input.sportKey.replace(/^(mens|womens)-/,'');
    const scale=({football:1.8,basketball:1.1,soccer:.22,volleyball:1,baseball:.42,softball:.42})[family];
    const center=o.choices.reduce((v,opt)=>v+opt.p,0)/o.choices.length;
    const options=o.choices.map((opt,i)=>{
      const id='play-'+i, chance=opt.display?1:opt.p;
      if(!Number.isFinite(chance)||chance<0||chance>1)fail('Invalid play forecast.');
      const branches=opt.display?[{label:opt.display,chance:1,...before}]:[
        {label:o.metric,chance,...estimate(input,f,scale*(1-center))},
        {label:'Other outcomes',chance:1-chance,...estimate(input,f,-scale*center)}];
      const mean=k=>rounded(branches.reduce((v,b)=>v+b.chance*b[k],0));
      return {id,play:id,side:0,playerId:opt.playerId||grid.actorId||null,label:opt.name,chance,branches,display:opt.display||null,
        description:[opt.desc,opt.detail].filter(Boolean).join(' '),win:mean('win'),draw:Math.min(1-mean('win'),mean('draw'))};
    });
    return {...before,event,eventIndex:g.tape.length,closeReturn:!!close,options,title:o.title,
      situation:o.body||o.kicker,contextLabel:b[4],contextValue:o.kicker||b[3],metric:o.metric};
  }
  function checkpoint(input,g,f,close) {
    g.finished=f.s.mode==='end';g.score=f.s.board.slice(0,2);
    g.pending=g.finished?null:snapshot(input,g,f,close);
    if(g.finished) {
      if(g.calls.length<8)fail('The assistant must leave enough calls for you.');
      g.details=clone(f.s.details);
    }
  }
  function start(input) {
    const g={version:3,statsVersion:4,home:input.home,tape:[],calls:[],automaticCount:0,
      frequency:50,returnClose:true,segmentStart:0,policy:null};
    checkpoint(input,g,open(input,g),false);return g;
  }
  function commit(input,g,f,i,auto) {
    const o=f.s.scene,choice=o.choices[i];
    if(!choice)fail();
    const before=auto?{period:f.s.board[2],clock:f.s.board[3]||f.s.board[4],side:side(f),
      active:f.active(),scoreBefore:f.s.board.slice(0,2),targets:{},seconds:0,callIndex:null}:g.pending.event;
    const values=[],aim=o.snapshot?.()||null;
    f.run(i,stream(input,g.tape.length,values));f.stop();
    const after=estimate(input,f,0), score=f.s.board.slice(0,2), cue=f.s.cue;
    const outcome=f.s.text||cue?.summary||cue?.detail||f.s.scene.body||f.s.scene.title;
    const play='play-'+i, deltas=f.deltas();
    const row={...before,...after,choice:i,aim,film:values,automatic:!!auto,plan:auto||null,score,play,
      title:choice.name,outcome,headline:cue?.headline||f.s.beat?.title||choice.name,
      clockEnd:f.s.board[3]||f.s.board[4],deltas,kinds:f.s.shots};
    if(auto)g.automaticCount++;
    else {
      g.calls.push({...g.pending,selection:play,outcome,afterWin:after.win,afterDraw:after.draw});
    }
    g.tape.push(row);
  }
  function allowed(meta,g) {
    return !!meta && (g.calls.length>=8 ||
      (Number.isInteger(meta.remaining)?meta.remaining>8-g.calls.length:g.tape.length<12));
  }
  function apply(input,saved,action) {
    const step=action.step;
    const fields=step==='choose'?['optionId','aim','manual']:['scope','plan','frequency','returnClose','watch'];
    if(!['choose','delegate'].includes(step)||action.index!==saved.calls.length||action.eventIndex!==saved.tape.length||
       Object.keys(action).some(k=>!['step','stage','index','eventIndex'].concat(fields).includes(k)))fail();
    const g={...saved,tape:saved.tape.slice(),calls:saved.calls.slice(),segmentStart:saved.tape.length};
    const f=open(input,g);
    let policy=g.policy,meta=f.s.scene.coach;
    if (f.s.mode!=='turn')fail();
    if(step==='choose') {
      if(action.aim!=null) {
        try{ f.aim(action.aim); }catch(e){fail('Select a location in the strike zone.');}
        g.pending=snapshot(input,g,f,g.pending.closeReturn);
      }
      const i=g.pending.options.findIndex(o=>o.id===action.optionId);
      if(action.manual!==undefined && typeof action.manual!=='boolean')fail();
      commit(input,g,f,i,null);
      if(action.manual)policy=null;
    } else {
      const {scope,plan,frequency,returnClose,watch}=action;
      if(!['unit','period','game'].includes(scope)||![0,1].includes(plan)||!meta?.plans[plan]||
        !allowed(meta,g)||typeof watch!=='boolean'||typeof returnClose!=='boolean'||
        ![0,25,50,75,100].includes(frequency)||g.calls.length<8&&scope!=='unit'||
        scope==='period'&&(!meta.half||meta.urgent))fail('This handoff is unavailable. Keep coaching this stretch.');
      if(scope==='game') {g.frequency=frequency;g.returnClose=returnClose;}
      policy={scope,plan,frequency:scope==='game'?frequency:0,returnClose,watch,
        key:meta.key,half:meta.half||null,one:!!meta.urgent&&scope==='unit'};
    }
    let close=false;
    g.resume=false;g.reason='';
    if(policy) {
      const game=policy.scope==='game';
      let n=0;
      while(f.s.mode==='turn') {
        meta=f.s.scene.coach;
        if(!allowed(meta,g)) {g.reason='Your next decision is required.';break;}
        if(n && (policy.one || policy.scope==='unit'&&meta.key!==policy.key ||
          policy.scope==='period'&&meta.half!==policy.half))break;
        if(n||step==='choose') {
          if(policy.returnClose&&meta.urgent&&(!game||meta.closeLate!==false)){
            close=true;g.reason=meta.urgent;break;
          }
          if(game && stream(input,'share-'+g.tape.length)()*100<policy.frequency)break;
          // Limit watched batches so control can return at a recorded boundary.
          if(policy.watch && n>=4 && game && policy.frequency===0) {g.resume=true;break;}
        }
        if(policy.frequency===100)break;
        const p=meta.plans[policy.plan];
        if(!p)break;
        const pick=(!game&&!n&&p.oneCall)||p;
        commit(input,g,f,pick.index,pick.name);n++;
      }
    }
    g.policy=policy?.scope==='game'&&policy.frequency>0&&policy.frequency<100&&f.s.mode==='turn'?policy:null;
    checkpoint(input,g,f,close);
    return g;
  }
  function validate(input,g) {
    function samples(a){return Array.isArray(a)&&a.every(v=>Number.isInteger(v)&&v>=0&&v<4294967296);}
    function score(a){return Array.isArray(a)&&a.length===2&&a.every(v=>Number.isSafeInteger(v)&&v>=0);}
    function forecast(c){return c && Number.isFinite(c.win)&&Number.isFinite(c.draw)&&
      c.win>=0&&c.draw>=0&&c.win+c.draw<=1.000001;}
    function call(c){
      return forecast(c)&&Array.isArray(c.options)&&c.options.length>=2&&c.options.length<=4&&
        c.options.every((o,i)=>forecast(o)&&o.id==='play-'+i&&o.chance>=0&&o.chance<=1&&
          Array.isArray(o.branches)&&o.branches.length>0&&o.branches.every(forecast)&&
          o.chance===o.branches[0].chance&&Math.abs(1-o.branches.reduce((s,b)=>s+b.chance,0))<1e-6);
    }
    if(g.version!==3||g.statsVersion!==4||g.home!==input.home||!Array.isArray(g.tape)||!samples(g.opening)||
      !Array.isArray(g.calls)||g.finished!==!g.pending||g.finished&&(!g.details||g.calls.length<8)||
      g.pending&&(!call(g.pending)||g.pending.eventIndex!==g.tape.length||g.pending.event.callIndex!==g.calls.length)||
      g.automaticCount+g.calls.length!==g.tape.length||!score(g.score)||
      ![0,25,50,75,100].includes(g.frequency)||typeof g.returnClose!=='boolean'||
      !Number.isInteger(g.segmentStart)||g.segmentStart<0||g.segmentStart>g.tape.length)fail();
    let count=0;
    g.tape.forEach((row,j)=>{
      const prev=j?g.tape[j-1].score:[0,0];
      if(!forecast(row)||!score(row.scoreBefore)||!score(row.score)||!samples(row.film)||
         !Number.isInteger(row.choice)||row.choice<0||row.choice>3||row.play!=='play-'+row.choice||
         !Array.isArray(row.deltas)||!Array.isArray(row.kinds)||
         row.scoreBefore.some((v,i)=>v!==prev[i])||row.automatic!==(row.callIndex===null))fail();
      if(!row.automatic){
        const c=g.calls[count];
        if(row.callIndex!==count++||!call(c)||c.eventIndex!==j||c.selection!==row.play||c.outcome!==row.outcome||
          c.options[row.choice]?.id!==c.selection||c.afterWin!==row.win||c.afterDraw!==row.draw)fail();
      }
    });
    if(count!==g.calls.length||g.score.some((v,i)=>v!==(g.tape.length?g.tape[g.tape.length-1].score[i]:0)))fail();
  }
  function project(input,g,offset=0,calls=0) {
    const last=g.tape[g.tape.length-1]||g.pending;
    return {version:3,statsVersion:4,opening:g.opening,frequency:g.frequency,returnClose:g.returnClose,
      activePlan:g.policy?.plan??null,automaticCount:g.automaticCount,segmentStart:g.segmentStart,
      resume:g.resume||false,reason:g.reason||'',score:g.score,win:last.win,draw:last.draw,
      calls:g.calls.slice(calls),events:g.tape.slice(offset),pending:g.pending,finished:g.finished};
  }
  function result(input,g) {
    if(!g.finished)fail();
    const h=input.home, orient=a=>[a[h],a[1-h]];
    const boxes=input.players.map(roster=>roster.map(player=>({player,stats:{gp:0}})));
    const byId=boxes.map(rows=>new Map(rows.map(row=>[row.player.id,row.stats])));
    g.tape.forEach(e=>e.deltas.forEach(([i,id,d])=>{
      const s=byId[i].get(id);if(!s)fail();
      s.gp=1; Object.keys(d).forEach(k=>{s[k]=(s[k]||0)+d[k];});
    }));
    const details={...g.details,statsVersion:4};
    if(details.sets)details.sets=details.sets.map(orient);
    for(const k of ['twoPoints','shortMinutes','periods','substitutions'])if(Array.isArray(details[k]))details[k]=orient(details[k]);
    return {home:boxes[h],away:boxes[1-h],homeScore:g.score[h],awayScore:g.score[1-h],details};
  }
  return {start,apply,project,result,validate};
}());
if(typeof module!=='undefined')module.exports=ContinuousCoach;
