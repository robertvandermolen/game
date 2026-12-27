/* Week 7. The browser and the saved game resolve the same choices from
 * an existing public recording. Each new choice supplies its own random
 * nonce. Opening and single-action streams are supplied only by the server. */
var LiveDecisions = (function () {
  'use strict';
  function fail(message) {
    const e = new Error(message || 'The recorded game and this decision do not match. Reload the game.');
    e.leagueCode = e.code = 'VALIDATION'; throw e;
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  const film = () => typeof LiveFilm !== 'undefined' ? LiveFilm : require('./live-film.js');
  const clamp = (x,a,b)=>Math.min(b,Math.max(a,x));
  const rounded = x=>Math.round(1e6*x)/1e6;
  function open(input,g,stream) {
    const f=film().open(input);
    function initial(read) {
      f.start(read); f.stop();
      if(f.s.scene.ceremony){f.run(0,read);f.stop();}
    }
    if(!g.opening) {
      g.opening=[];
      initial(stream('opening',g.opening));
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
      if(input.minimumCalls!==0 && g.calls.length<8)fail('The assistant must leave enough calls for you.');
      g.details=clone(f.s.details);
    }
  }
  function start(input,stream) {
    const g={version:3,statsVersion:4,home:input.home,tape:[],calls:[],automaticCount:0,
      frequency:50,returnClose:true,segmentStart:0,policy:null};
    if(input.strategy)g.atBreak=false;
    checkpoint(input,g,open(input,g,stream),false);return g;
  }
  function commit(input,g,f,i,auto,stream) {
    const o=f.s.scene,choice=o.choices[i];
    if(!choice)fail();
    const before=auto?{period:f.s.board[2],clock:f.s.board[3]||f.s.board[4],side:side(f),
      active:f.active(),scoreBefore:f.s.board.slice(0,2),targets:{},seconds:0,callIndex:null}:g.pending.event;
    const values=[],aim=o.snapshot?.()||null;
    f.run(i,stream(g.tape.length,values));f.stop();
    const after=estimate(input,f,0), score=f.s.board.slice(0,2), cue=f.s.cue;
    const outcome=f.s.text||cue?.summary||cue?.detail||f.s.scene.body||f.s.scene.title;
    const play='play-'+i, deltas=f.deltas();
    const row={...before,...after,choice:i,aim,film:values,automatic:!!auto,plan:auto||null,score,play,
      title:choice.name,outcome,headline:cue?.headline||f.s.beat?.title||choice.name,
      clockEnd:f.s.board[3]||f.s.board[4],deltas,kinds:f.s.shots};
    const tactics=f.G.tactics;
    if(tactics?.last) {
      row.tactic=tactics.last;
      // The read after a pass and the swing after a set can change
      // hands. Credit the caller of the original route, not its finish.
      row.tacticAutomatic=o.tactics?row.automatic:g.tape[g.tape.length-1].automatic;
    }
    if(tactics?.pause) {
      if(input.strategy.breakIndex!=null || g.breakScore)fail();
      g.atBreak=true;
      g.breakScore=input.sportKey.endsWith('volleyball')?f.s.board.slice(5,7):score.slice();
    }
    if(auto)g.automaticCount++;
    else {
      g.calls.push({...g.pending,selection:play,outcome,afterWin:after.win,afterDraw:after.draw});
    }
    g.tape.push(row);
  }
  function allowed(meta,g,input) {
    return !!meta && (input.minimumCalls===0 || g.calls.length>=8 ||
      (Number.isInteger(meta.remaining)?meta.remaining>8-g.calls.length:g.tape.length<12));
  }
  function apply(input,saved,action,stream,session) {
    if(saved.atBreak)fail('Resolve the coaching break before the next play.');
    const step=action.step;
    const fields=step==='choose'?['optionId','aim','manual']:['scope','plan','frequency','returnClose','watch'];
    if(!['choose','delegate'].includes(step)||action.index!==saved.calls.length||action.eventIndex!==saved.tape.length||
       Object.keys(action).some(k=>!['step','stage','index','eventIndex'].concat(fields).includes(k)))fail();
    const g={...saved,tape:saved.tape.slice(),calls:saved.calls.slice(),segmentStart:saved.tape.length};
    const f=session||open(input,g);
    let policy=g.policy,meta=f.s.scene.coach;
    if (f.s.mode!=='turn')fail();
    if(step==='choose') {
      if(action.aim!=null) {
        try{ f.aim(action.aim); }catch(e){fail('Select a location in the strike zone.');}
        g.pending=snapshot(input,g,f,g.pending.closeReturn);
      }
      const i=g.pending.options.findIndex(o=>o.id===action.optionId);
      if(action.manual!==undefined && typeof action.manual!=='boolean')fail();
      commit(input,g,f,i,null,stream);
      if(action.manual)policy=null;
    } else {
      const {scope,plan,frequency,returnClose,watch}=action;
      if(!['unit','period','game'].includes(scope)||![0,1].includes(plan)||!meta?.plans[plan]||
        !allowed(meta,g,input)||typeof watch!=='boolean'||typeof returnClose!=='boolean'||
        ![0,25,50,75,100].includes(frequency)||input.minimumCalls!==0&&g.calls.length<8&&scope!=='unit'||
        scope==='period'&&(!meta.half||meta.urgent))fail('This handoff is unavailable. Keep coaching this stretch.');
      if(scope==='game') {g.frequency=frequency;g.returnClose=returnClose;}
      policy={scope,plan,frequency:scope==='game'?frequency:0,returnClose,watch,
        key:meta.key,half:meta.half||null,one:!!meta.urgent&&scope==='unit'};
    }
    let close=false;
    g.resume=false;g.reason='';
    delete g.resumeNonce;
    if(policy) {
      const game=policy.scope==='game';
      let n=0;
      while(f.s.mode==='turn' && !g.atBreak) {
        meta=f.s.scene.coach;
        if(!allowed(meta,g,input)) {g.reason='Your next decision is required.';break;}
        if(n && (policy.one || policy.scope==='unit'&&meta.key!==policy.key ||
          policy.scope==='period'&&meta.half!==policy.half))break;
        if(n||step==='choose') {
          if(policy.returnClose&&meta.urgent&&(!game||meta.closeLate!==false)){
            close=true;g.reason=meta.urgent;break;
          }
          if(game && stream('share-'+g.tape.length)()*100<policy.frequency)break;
          // Limit watched batches so control can return at a recorded boundary.
          if(policy.watch && n>=4 && game && policy.frequency===0) {g.resume=true;break;}
        }
        if(policy.frequency===100)break;
        // A quick simulation can vary its tactics between units. A real
        // handoff always honors the student's chosen instruction.
        const p=meta.plans[input.staffChoice ? input.staffChoice(meta.key) : policy.plan];
        if(!p)break;
        const pick=(!game&&!n&&p.oneCall)||p;
        const scene=f.s.scene;
        let index=scene.assistant??pick.index;
        if(input.strategy && scene.tactics) {
          const draw=stream('tactic-'+g.tape.length);
          const options=scene.tactics[draw()*100<input.strategy.current?0:1];
          index=options[Math.floor(draw()*options.length)];
        }
        commit(input,g,f,index,scene.tactics?'Game plan':pick.name,stream);n++;
      }
    }
    g.policy=policy?.scope==='game'&&policy.frequency>0&&policy.frequency<100&&f.s.mode==='turn'?policy:null;
    checkpoint(input,g,f,close);
    return g;
  }
  function project(input,g,offset=0,calls=0) {
    const last=g.tape[g.tape.length-1]||g.pending;
    return {version:3,statsVersion:4,syncId:syncId(g),policy:g.policy||null,opening:g.opening,frequency:g.frequency,returnClose:g.returnClose,
      ...(g.atBreak!==undefined?{atBreak:g.atBreak}:{}),...(g.breakScore?{breakScore:g.breakScore}:{}),
      activePlan:g.policy?.plan??null,automaticCount:g.automaticCount,segmentStart:g.segmentStart,
      resume:g.resume||false,resumeNonce:g.resumeNonce||null,reason:g.reason||'',score:g.score,win:last.win,draw:last.draw,
      calls:g.calls.slice(calls),events:g.tape.slice(offset),pending:g.pending,finished:g.finished};
  }
  // A public identifier distinguishes resets of the same scheduled fixture.
  // Games begun before sync retain their original stored representation.
  const legacyId='0'.repeat(32);
  const syncId=g=>g.syncId===undefined?legacyId:g.syncId;
  const token=value=>typeof value==='string' && /^[0-9a-f]{32}$/.test(value);
  function exact(value,names) {
    return value && typeof value==='object' && !Array.isArray(value) &&
      Object.keys(value).length===names.length && names.every(k=>Object.prototype.hasOwnProperty.call(value,k));
  }
  // Use the league's integer generator with a fresh nonce per action. Split
  // assistant participation from the film so its draws never enter playback.
  function fromNonce(nonce) {
    return function (index,samples) {
      const text=nonce+'|film3|'+index;
      let h=2166136261;
      for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;
      return function () {
        h=(h+0x6D2B79F5)>>>0;
        let t=Math.imul(h^(h>>>15),1|h);
        t^=t+Math.imul(t^(t>>>7),61|t);
        const word=(t^(t>>>14))>>>0;
        if(samples)samples.push(word);
        return word/4294967296;
      };
    };
  }
  function batch(input,saved,change) {
    if(!exact(change,['stage','step','syncId','entries']) || change.stage!=='call' || change.step!=='batch' ||
      !token(change.syncId) || change.syncId!==syncId(saved) || saved.version!==3 || saved.finished ||
      !Array.isArray(change.entries) || !change.entries.length || change.entries.length>16)fail();
    const seen=new Set(saved.tape.map(e=>e.syncNonce));
    for(const entry of change.entries) {
      if(!exact(entry,['action','nonce']) || !token(entry.nonce) || seen.has(entry.nonce) ||
        entry.action?.stage!=='call' || !['choose','delegate'].includes(entry.action.step) ||
        entry.action.frequency===100 || JSON.stringify(entry.action).length>512)fail();
      seen.add(entry.nonce);
    }
    // Replay the committed prefix just once for the entire request. Every
    // change starts at the precise event and personal-call count it observed.
    const session=open(input,saved);
    let game=saved;
    for(const entry of change.entries) {
      const offset=game.tape.length;
      // Watching a handoff in chunks or skipping the remaining animation
      // must produce the same plays. Each save still has its own marker.
      const a=entry.action;
      const resume=game.resume && a.step==='delegate' && a.scope==='game' && a.frequency===0;
      const root=resume && game.resumeNonce || entry.nonce;
      game=apply(input,game,a,fromNonce(root),session);
      if(game.tape.length===offset)fail();
      if(game.resume)game.resumeNonce=root;
      game.tape[game.tape.length-1].syncNonce=entry.nonce;
    }
    return game;
  }
  function advance(coach,entry) {
    const game=coach?.game;
    if(coach?.stage!=='call' || game?.version!==3 || !game.pending || !token(game.syncId))fail();
    const input={...coach,usageAdjustment:coach.plan?.applies?coach.plan:null};
    const saved={...game,tape:game.events};
    const next=batch(input,saved,{stage:'call',step:'batch',syncId:game.syncId,entries:[entry]});
    return {...coach,stage:next.atBreak?'break':next.finished?'finish':'call',game:project(input,next)};
  }
  return {advance,start,apply,project,batch,token};
}());
if(typeof globalThis!=='undefined')globalThis.LiveDecisions=LiveDecisions;
if(typeof module!=='undefined')module.exports=LiveDecisions;
