/* Week 7 engine 3. Keep opening and original single-action streams,
 * archive verification and official box scores on the server. */
var ContinuousCoach = (function () {
  'use strict';
  function fail(message) {
    const e = new Error(message || 'The recorded game and this decision do not match. Reload the game.');
    e.leagueCode = e.code = 'VALIDATION'; throw e;
  }
  const decisions = () => typeof LiveDecisions !== 'undefined' ? LiveDecisions : require('../../site/assets/live-decisions.js');
  function strategy(input,number) {
    const tactics = typeof Tactics !== 'undefined' ? Tactics : require('../../site/assets/tactics.js');
    const model = typeof StrategyModel !== 'undefined' ? StrategyModel : require('../../.local/deployment/StrategyModel.gs');
    return {matrix:tactics.matrix(input),estimate:model.scout(input,number)};
  }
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
  function start(input) {
    const game=decisions().start(input,(i,samples)=>stream(input,i,samples));
    const id=typeof Utilities!=='undefined'?Utilities.getUuid():require('node:crypto').randomUUID();
    game.syncId=id.replace(/-/g,'').toLowerCase();
    return game;
  }
  function apply(input,saved,action) {
    return decisions().apply(input,saved,action,(i,samples)=>stream(input,i,samples));
  }
  function batch(input,saved,change) {
    return decisions().batch(input,saved,change);
  }
  function project(input,saved,offset,calls) {
    return decisions().project(input,saved,offset,calls);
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
      !Array.isArray(g.calls)||g.finished!==!g.pending||g.finished&&(!g.details||input.minimumCalls!==0&&g.calls.length<8)||
      g.pending&&(!call(g.pending)||g.pending.eventIndex!==g.tape.length||g.pending.event.callIndex!==g.calls.length)||
      g.automaticCount+g.calls.length!==g.tape.length||!score(g.score)||
      ![0,25,50,75,100].includes(g.frequency)||typeof g.returnClose!=='boolean'||
      !Number.isInteger(g.segmentStart)||g.segmentStart<0||g.segmentStart>g.tape.length)fail();
    const {token}=decisions(),nonces=new Set();
    if(input.strategy) {
      if(typeof g.atBreak!=='boolean' || g.atBreak && (g.finished || g.resume) ||
        (g.atBreak || input.strategy.breakIndex!=null)!==score(g.breakScore))fail();
    } else if(g.atBreak!==undefined || g.breakScore!==undefined)fail();
    if(g.syncId!==undefined && !token(g.syncId))fail();
    let count=0;
    g.tape.forEach((row,j)=>{
      if(row.tactic!==undefined) {
        const t=row.tactic;
        if(!input.strategy || typeof row.tacticAutomatic!=='boolean' || !Array.isArray(t) || t.length!==3 ||
          ![0,1].includes(t[0]) || ![0,1].includes(t[1]) || !Number.isInteger(t[2]) ||
          (input.sportKey==='football'? Math.abs(t[2])>100 :
            t[2]<0 || t[2]>(input.sportKey.endsWith('basketball')?4:1)))fail();
      }
      if(row.syncNonce!==undefined) {
        if(!token(row.syncNonce)||nonces.has(row.syncNonce))fail();
        nonces.add(row.syncNonce);
      }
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
    if(g.resumeNonce!==undefined && (!g.resume || !nonces.has(g.resumeNonce)))fail();
    if(count!==g.calls.length||g.score.some((v,i)=>v!==(g.tape.length?g.tape[g.tape.length-1].score[i]:0)))fail();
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
  return {start,apply,batch,project,result,validate,strategy};
}());
if(typeof module!=='undefined')module.exports=ContinuousCoach;
