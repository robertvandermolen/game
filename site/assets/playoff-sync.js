// One bounded outbox per league. It contains at most two sets of public
// team or player IDs, the stage and revision. Never cache credentials or responses.
import "./bracket.js?v=20261228-playoffs";

const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const conflict = () => Object.assign(Error("Reload your latest choices."),{code:"CONFLICT"});

export function createPlayoffQueue(session, record, fail, browser=window) {
  const {playoffs:initial,leagueId} = record.league;
  const {stage}=initial;
  return createPickQueue(record,fail,browser,{
    key:"sm400.bracket.1."+leagueId, initial, stage,
    valid:picks=>globalThis.BracketCore.valid({...initial,picks}),
    pair:(picks,i)=>globalThis.BracketCore.pair(initial.field,picks,i).every(Boolean),
    write:(picks,final,sources)=>session.savePlayoffs({step:final?"simulate":"save",stage,picks,...(sources?{sources}:{})}),
    matches:(saved,picks,final)=>saved.league?.playoffs?.stage===stage+Number(final) &&
      (final || same(saved.league.playoffs.picks,picks))
  });
}

export function createOffseasonQueue(session,record,fail,browser=window) {
  const {offseason:initial,leagueId}=record.league;
  return createPickQueue(record,fail,browser,{
    key:"sm400.offseason.1."+leagueId, initial, stage:initial.version,
    valid(picks) {
      if (!Array.isArray(picks) || picks.length!==3 || initial.confirmed) return false;
      return initial.slots.reduce((n,{players},i)=>n+(picks[i]===null ?
        Math.min(...players.map(p=>p.salary)) : players.find(p=>p.id===picks[i])?.salary),0)<=initial.budget;
    },
    write:(picks,final)=>session.saveOffseason({step:final?"confirm":"save",picks}),
    matches:(saved,picks,final)=>saved.league?.offseason?.confirmed===final &&
      same(saved.league.offseason.picks,picks) && (!final || saved.league.boardReports?.meeting4?.brief?.bank)
  });
}

// Both activities can accept a newer draft while the previous one is
// saving. A pending choice may resume, but a final action is never replayed
// from browser storage. Only the student can explicitly start that save.
function createPickQueue(record, fail, browser, {key,initial,stage,valid,pair,write,matches}) {
  let version = record.version, confirmed = initial.picks, latest = confirmed;
  let store, disk, writing, timer, stopped = false, closing = false;
  let waiting = [], sources = {};
  function supporting(picks) {
    if (!pair) return;
    const evidence = {};
    for (let i=8;i<11;i++) {
      if (picks[i] && sources[i] && !pair(picks,i))
        evidence[i]=sources[i];
    }
    return Object.keys(evidence).length ? evidence : undefined;
  }
  try {
    store = browser.localStorage;
    disk = store.getItem(key);
    if (disk) {
      const prior = JSON.parse(disk);
      // A request can have committed between closing and reopening the tab.
      // An instructor reset, changed stage or unrelated edit invalidates it.
      if (prior.stage===stage && (prior.version===version ||
          prior.version+1===version && same(prior.sending,confirmed)) &&
          valid(prior.picks)) {
        latest = prior.picks;
        sources = prior.sources || {};
      }
      if (same(latest,confirmed)) { store.removeItem(key); disk=null; }
    }
  } catch { store = null; }

  function persist(sending) {
    if (!store) return;
    try {
      if (store.getItem(key)!==disk) throw conflict();
      disk = sending || !same(latest,confirmed) ? JSON.stringify({stage,version,picks:latest,sending,sources:supporting(latest)}) : null;
      if (disk) store.setItem(key,disk);
      else store.removeItem(key);
    } catch (error) {
      if (error.code==="CONFLICT") throw error;
      store = null; // Keep the in-memory save and unload warning.
    }
  }
  function settle(error) {
    for (const w of waiting.splice(0)) error ? w.reject(error) : w.resolve();
  }
  function stop(error) {
    if (stopped) return;
    stopped=true;
    clearTimeout(timer);
    settle(error);
    fail(error);
  }
  function plan() {
    if (!writing && !timer && !stopped && !closing)
      timer=setTimeout(()=>{ void flush().catch(()=>{}); },store ? 1800 : 0);
  }
  async function flush() {
    clearTimeout(timer); timer=null;
    try {
      while (!stopped) {
        if (writing) { await writing.promise; continue; }
        if (same(latest,confirmed) || closing) { persist(null); if (!closing) settle(); return; }
        const picks=latest;
        persist(picks);
        const promise=write(picks,false,supporting(picks));
        writing={picks,promise};
        const saved=await promise;
        writing=null;
        if (stopped) return;
        if (saved.version!==version+1 || !matches(saved,picks,false)) throw conflict();
        version=saved.version;
        confirmed=picks;
        persist(null);
      }
    } catch (error) { stop(error); throw error; }
  }
  if (!same(latest,confirmed)) plan();
  return {
    stage,
    get picks() { return latest.slice(); },
    get pending() { return !!writing || !same(latest,confirmed); },
    get durable() { return !!store; },
    save(picks) {
      if (closing || stopped) return Promise.reject(conflict());
      latest=picks.slice();
      if (pair) for (let i=8;i<11;i++) {
        if (picks[i] && pair(picks,i)) sources[i]=latest;
      }
      try { persist(writing?.picks); } catch(error) { stop(error); return Promise.reject(error); }
      plan();
      return new Promise((resolve,reject)=>waiting.push({resolve,reject}));
    },
    flush,
    async finalize(picks) {
      if (closing || stopped || !same(latest,picks)) throw conflict();
      closing=true;
      // Let a draft already in flight finish first. Any remaining edits go
      // with the explicit final action in one authoritative save.
      clearTimeout(timer);
      if (writing) await flush();
      if (stopped) throw conflict();
      persist(null);
      const saved=await write(picks,true);
      if (saved.version!==version+1 || !matches(saved,picks,true)) throw conflict();
      confirmed=latest;
      persist(null);
      settle();
      return saved;
    },
    simulate(picks) { return this.finalize(picks); },
    dispose() { stopped=true; clearTimeout(timer); settle(); }
  };
}
