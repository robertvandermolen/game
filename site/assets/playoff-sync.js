// One bounded outbox per league. It contains at most two sets of public
// team IDs, the round and revision. Never cache credentials or responses.
import "./bracket.js?v=20261228-playoffs";

const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const conflict = () => Object.assign(Error("Reload the latest bracket."),{code:"CONFLICT"});

export function createPlayoffQueue(session, record, fail, browser=window) {
  const initial = record.league.playoffs;
  const key = "sm400.bracket.1."+record.league.leagueId;
  const stage = initial.stage;
  let version = record.version, confirmed = initial.picks, latest = confirmed;
  let store, disk, writing, timer, stopped = false, closing = false;
  let waiting = [], sources = {};
  function supporting(picks) {
    const evidence = {};
    for (let i=8;i<11;i++) {
      if (picks[i] && sources[i] && !globalThis.BracketCore.pair(initial.field,picks,i).every(Boolean))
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
          globalThis.BracketCore.valid({...initial,picks:prior.picks})) {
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
        const evidence=supporting(picks);
        const promise=session.savePlayoffs({step:"save",stage,picks,...(evidence ? {sources:evidence} : {})});
        writing={picks,promise};
        const saved=await promise;
        writing=null;
        if (stopped) return;
        if (saved.version!==version+1 || saved.league?.playoffs?.stage!==stage ||
            !same(saved.league.playoffs.picks,picks)) throw conflict();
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
      for (let i=8;i<11;i++) {
        if (picks[i] && globalThis.BracketCore.pair(initial.field,picks,i).every(Boolean)) sources[i]=latest;
      }
      try { persist(writing?.picks); } catch(error) { stop(error); return Promise.reject(error); }
      plan();
      return new Promise((resolve,reject)=>waiting.push({resolve,reject}));
    },
    flush,
    async simulate(picks) {
      if (closing || stopped || !same(latest,picks)) throw conflict();
      closing=true;
      // Let a draft already in flight finish first. Any remaining edits go
      // with the simulation in the server's atomic pre-round snapshot.
      clearTimeout(timer);
      if (writing) await flush();
      if (stopped) throw conflict();
      persist(null);
      const saved=await session.savePlayoffs({step:"simulate",stage,picks});
      if (saved.league?.playoffs?.stage!==stage+1) throw conflict();
      confirmed=latest;
      persist(null);
      settle();
      return saved;
    },
    dispose() { stopped=true; clearTimeout(timer); settle(); }
  };
}
