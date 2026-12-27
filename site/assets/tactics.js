/* A continuous game owns one observation history. Replay reconstructs it
 * from the decisions and consumed film samples, never from a later plan. */
var Tactics = (function () {
  'use strict';
  const clamp = x=>Math.min(1,Math.max(0,x));
  const mix = (a,b,t)=>a+(b-a)*t;
  const film = ()=>typeof LiveFilm!=='undefined' ? LiveFilm : require('./live-film.js');
  function matrix(input) {
    // Each adapter integrates its own play branches for a representative
    // situation, before any opening ceremony, play, or outcome.
    const f=film().open({...input,previewMatrix:true,strategy:{estimate:.5}});
    f.start(()=>.5);
    return f.G.tactics.matrix;
  }
  function open(input) {
    const {estimate}=input.strategy;
    const prior=estimate;
    const mobility=1-.93*clamp((Math.abs(prior-.5)-.17)/.07);
    const roster=input.players[1];
    // Jersey numbers repeat across clubs. The opposing roster names
    // distinguish fictional teams across anonymous leagues.
    let rosterKey=2166136261;
    for(const player of roster) for(const ch of String(player.name||player.number)) {
      rosterKey=Math.imul(rosterKey^ch.charCodeAt(0),16777619);
    }
    const tempo=(rosterKey>>>0)/4294967296;
    const urgency=clamp((tempo-.55)*5);
    const read=clamp((.44-tempo)*6);
    const memory=[[],[]], history=[];
    function responseRate() {
      const n=history.length;
      if(!n)return prior;
      let mass=0,total=0;
      for(let j=0;j<Math.min(n,12);j++){
        const [a,,win]=history[n-1-j];
        const weight=Math.pow(.9-.4*urgency,j)*(1+(.32+.84*urgency)*win);
        mass+=weight*(1-a);total+=weight;
      }
      const recent=mass/total;
      // Transitions after the last observed tactic provide evidence for
      // an alternating pattern as well as a streak. Shrink sparse counts.
      const priorCalls=memory[history[n-1][0]].slice(-12);
      const transition=(2*recent+priorCalls.reduce((s,v)=>s+1-v,0))/(2+priorCalls.length);
      const belief=mix(recent,transition,.82*read);
      const exposure=n/(n+2.8-2*urgency);
      const response=.5+(belief-.5)*(.97+.53*urgency);
      return Math.max(.055,Math.min(.945,mix(prior,response,mobility*exposure)));
    }
    const state={
      preview:!!input.previewMatrix,
      grid(cell){
        state.matrix=[0,1].map(row=>[0,1].map(column=>cell(row,column)));
      },
      rate:responseRate,
      begin(eligible,rand) {
        state.pause=false;
        state.last=null;
        // Commit using only completed observations. The selected option,
        // assignment slider and next outcome are not inputs.
        if (eligible) state.response=rand()<responseRate()?0:1;
      },
      record(a,value) {
        const success=input.sportKey==='football'?+(value>=4):+(value>0);
        if(history.length)memory[history[history.length-1][0]].push(a);
        history.push([a,state.response,success]);
        state.last=[a,state.response,value];
      }
    };
    return state;
  }
  return {open,matrix};
}());
if(typeof globalThis!=='undefined')globalThis.Tactics=Tactics;
if(typeof module!=='undefined')module.exports=Tactics;
