// Shared bracket rules. Team identifiers are public. No simulator or future
// result is available to this module.
var BracketCore = (function () {
  'use strict';
  const starts = [0, 4, 8, 10, 11];
  function pair(field, picks, i) {
    if (i < 4) return field.regions[i].slice(1);
    if (i < 8) return [field.regions[i-4][0], picks[i-4]];
    const first = 4 + 2 * (i-8);
    return [picks[first], picks[first+1]];
  }
  function frozen(state, i) {
    return !!state.stage && !state.results[i] && !!state.picks[i] && state.picks[i] === state.versions[state.stage-1][i];
  }
  // Slots are in dependency order. An absent opponent cannot knock out a
  // surviving winner from the other side of the same matchup.
  function advance(field, picks, results) {
    const next = picks.slice();
    for (let i=0; i<11; i++) {
      if (results[i]) next[i] = results[i].winner;
      else if (next[i] && !pair(field,next,i).includes(next[i])) next[i] = null;
    }
    return next;
  }
  function choose(state, i, id) {
    const next = state.picks.slice();
    if (!Number.isInteger(i) || i<0 || i>10 || state.results[i] || frozen(state,i)) return next;
    const teams = pair(state.field,next,i);
    if (!teams.every(Boolean) || !teams.includes(id)) return next;
    next[i] = id;
    return advance(state.field,next,state.results);
  }
  function validPicks(field, picks, results, previous, complete) {
    if (!Array.isArray(picks) || picks.length !== 11) return false;
    // Reconstruct the lock mask from the last immutable snapshot and posted
    // results alone. Never trust the submitted choices to determine locks.
    const locked = previous && advance(field,previous,results);
    for (let i=0; i<11; i++) {
      if (locked && locked[i] && picks[i] !== locked[i]) return false;
      if (picks[i] === null && !complete) continue;
      if (typeof picks[i] !== 'string' || !pair(field,picks,i).includes(picks[i])) return false;
    }
    return true;
  }
  function valid(state) {
    const {field, stage, versions, results, picks} = state;
    if (!Number.isInteger(stage) || stage<0 || stage>4 || !Array.isArray(versions) ||
        !Array.isArray(results) || versions.length!==stage || results.length!==starts[stage]) return false;
    for (let v=0; v<stage; v++) {
      const before = results.slice(0, starts[v]);
      const version = versions[v];
      if (!validPicks(field,version,before,versions[v-1],true)) return false;
      for (let i=starts[v]; i<starts[v+1]; i++) {
        const r = results[i], teams = pair(field,version,i);
        if (!r || r.pick!==version[i] || !teams.includes(r.winner) || !Array.isArray(r.scores) ||
            r.scores.length!==2 || !r.scores.every(s=>Number.isSafeInteger(s) && s>=0) ||
            typeof r.extra!=='string' || r.extra.length>100) return false;
        const margin = r.scores[0]-r.scores[1];
        if (margin===0) {
          const kicks = /^ on penalties \((\d+)–(\d+)\)$/.exec(r.extra);
          if (!/soccer$/.test(field.sportKey) || !kicks || +kicks[1]<=+kicks[2]) return false;
        } else if (teams[Number(margin<0)]!==r.winner || r.extra.includes('penalties')) return false;
      }
    }
    return validPicks(field,picks,results,versions[stage-1],false);
  }
  function recap(state) {
    if (state.stage!==4) return null;
    const {results, versions} = state;
    const summaries = versions.map((version,v)=>{
      const start = starts[v], remaining = results.slice(start);
      const hits = picks => remaining.filter((r,i)=>r.winner===picks[i+start]).length;
      return {correct:hits(version), total:remaining.length,
        changed:v ? remaining.filter((_,i)=>version[i+start]!==versions[v-1][i+start]).length : 0,
        previous:v ? hits(versions[v-1]) : null};
    });
    const original = summaries[0].correct;
    const updated = results.filter(r=>r.pick===r.winner).length;
    return {original, updated, delta:updated-original, versions:summaries};
  }
  return Object.freeze({starts:Object.freeze(starts), pair, frozen, advance, choose, validPicks, valid, recap});
}());
if (typeof module !== 'undefined' && module.exports) module.exports = BracketCore;
if (typeof globalThis !== 'undefined') globalThis.BracketCore = BracketCore;
