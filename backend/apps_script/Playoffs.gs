/* The only writer of postseason predictions and finals. All mutations run
 * under the same lock, expected game revision, receipt and journal as Week 13. */
var PlayoffCore = (function () {
  'use strict';
  const rules = () => typeof BracketCore !== 'undefined' ? BracketCore : require('../../site/assets/bracket.js');
  const games = () => typeof PlayoffSeason !== 'undefined' ? PlayoffSeason : require('./PlayoffSeason.gs');
  function fail(message) {
    const error = new Error(message);
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }
  function complete(p) {
    return !!p && p.version===1 && p.stage===4 && !!p.field && rules().valid(p);
  }
  function validate(world, state) {
    const p = state.playoffs;
    if (!p || p.version!==1) fail('Unknown tournament archive.');
    games().validate(world,state,p);
    if (!rules().valid(p)) fail('The bracket does not match the saved predictions and results.');
  }
  function project(world,state) {
    if (!state.playoffs) return {stage:-1,preview:games().preview(world,state)};
    const {stage,field,picks,versions,results} = state.playoffs;
    return {stage,field,picks,versions,results,recap:rules().recap(state.playoffs)};
  }
  function apply(world,state,change) {
    const current = state.playoffs;
    const start = !current;
    if (!change || change.stage!==(start ? -1 : current.stage) || change.stage===4 ||
        Object.keys(change).sort().join(',')!==(start ? 'stage,step' :
          change.step==='save' && change.sources ? 'picks,sources,stage,step' : 'picks,stage,step') ||
        (start ? change.step!=='finish' : !['save','simulate'].includes(change.step)))
      fail('Reload the current tournament stage before continuing.');
    if (start) {
      const extension = games().finish(world,state);
      return {...state,playoffs:{...extension,version:1,stage:0,picks:Array(11).fill(null),versions:[],results:[]}};
    }
    const b = rules(), {stage,field,versions,results} = current;
    const simulate = change.step==='simulate';
    if (!b.validPicks(field,change.picks,results,versions[stage-1],simulate))
      fail('Keep every locked choice and select a team from each available matchup.');
    const picks = change.picks.slice();
    // An edit in the same batch can remove a projected opponent after a
    // semifinal or title choice. Check the earlier matchup too in that case.
    // Only the final draft is stored. The same locks apply to both states.
    for (let i=results.length; i<11; i++) {
      if (!picks[i] || picks[i]===current.picks[i] || b.pair(field,picks,i).every(Boolean)) continue;
      const source = change.sources && change.sources[i];
      if (i<8 || !b.validPicks(field,source,results,versions[stage-1],false) ||
          source[i]!==picks[i] || !b.pair(field,source,i).every(Boolean))
        fail('Choose the earlier winners first.');
    }
    const next = {...current,picks};
    if (simulate) {
      // Capture first, then resolve a whole round. The immutable snapshot and
      // its finals commit atomically. No browser-supplied teams enter play.
      next.versions = versions.concat([picks.slice()]);
      next.results = results.slice();
      const actual = results.map(r=>r.winner);
      for (let i=b.starts[stage]; i<b.starts[stage+1]; i++) {
        const teams = b.pair(field,actual,i);
        const final = games().play(field,teams,i,state.season.seed,current.squads);
        next.results.push({...final,pick:picks[i]});
      }
      next.picks = b.advance(field,picks,next.results);
      next.stage++;
    }
    if (!b.valid(next)) fail('The current round is incomplete.');
    return {...state,playoffs:next};
  }
  return {apply,project,validate,complete,poll:(base,p)=>games().poll(base,p)};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = PlayoffCore;
