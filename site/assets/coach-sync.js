// One outbox per started fixture. Only decisions and their already-used random
// values are durable here. Access codes, API envelopes and records stay in RAM.
const MAX_BATCH = 16;
const delay = 12000;
const conflictMessage = "Play changed in another window. Check saved progress before continuing.";

function nonce() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,"0")).join("");
}

function samePlay(a,b) {
  return b && a.choice === b.choice && a.callIndex === b.callIndex && a.syncNonce === b.syncNonce &&
    a.tacticAutomatic === b.tacticAutomatic && JSON.stringify(a.tactic) === JSON.stringify(b.tactic) &&
    a.score[0] === b.score[0] && a.score[1] === b.score[1] && a.outcome === b.outcome &&
    a.film.length === b.film.length && a.film.every((n,i) => n === b.film[i]);
}

async function loadEngine() {
  await Promise.all([import("./tactics.js?v=20261227-poison"),import("./live-film.js?v=20261228-training"),import("./live-court.js?v=20261228-training"),import("./live-field.js?v=20261228-training"),
    import("./live-diamond.js?v=20261228-training"),import("./live-decisions.js?v=20261227-poison")]);
}

// The session always points to the last server confirmation. Only the active
// coaching surface sees the local extension. A reply never rewinds its viewer.
export function createCoachSync({session,record,redraw,post,reload,browser=window,fixture=false,gamePlan=false,ticketOffice=false,trainingRoom=false}) {
  const selection = r => trainingRoom ? r.league?.trainingRoom?.next : ticketOffice ? r.league?.ticketOffice?.next : gamePlan ? r.league?.gamePlan?.next : fixture ? r.league?.fixtures?.next : r.league?.coach;
  const coach = selection(record);
  const id = coach.game.syncId;
  const key = "sm400.w7.1." + (id === "0".repeat(32) ? record.gameId + "." : "") + id;
  let store, disk;
  try {
    store = browser.localStorage;
    disk = store.getItem(key);
    if (!disk) {
      store.setItem(key+".check","1");
      store.removeItem(key+".check");
    }
  } catch { return null; } // No durable buffer. Keep the confirmed single-call path.

  let current = coach, pending = [], sending = null, timer, retryCount = 0;
  let stopped = false, fault = null, interrupted = false, writing = false, closing = false;
  let loading = !!disk;
  const listeners = new Set();
  const online = () => browser.navigator?.onLine !== false;
  const count = () => pending.length ? current.game.events.length - pending[0].action.eventIndex : 0;
  function status() {
    const n = count();
    if (fault) return {count:n, canRetry:false, ...fault};
    if (pending.length && (interrupted || !online())) {
      return {state:"offline",count:n,canRetry:!writing,
        message:(online() ? "Save delayed" : "Offline") + " · " + n + " " + (n===1?"play":"plays") + " pending"};
    }
    return {state:closing ? "finishing" : n ? "pending" : "saved",count:n,canRetry:false,
      message:closing ? "Saving before the final…" : n ? "Saving " + n + (n===1?" play…":" plays…") : "All plays saved"};
  }
  function publish() {
    if (stopped) return;
    const info = status();
    for (const listener of listeners) listener(info);
  }
  function stop(message=conflictMessage, state="conflict") {
    fault = {state,message};
    closing = false;
    clearTimeout(timer);
    publish();
  }
  function persist(next) {
    try {
      // Another tab may own an outstanding choice. Never replace its queue.
      if (store.getItem(key) !== disk) { stop(); return false; }
      const json = next.length ? JSON.stringify(next) : null;
      if (json) store.setItem(key,json);
      else store.removeItem(key);
      disk = json;
      pending = next;
      return true;
    } catch {
      stop("Browser storage is full or unavailable. Your last action could not be buffered. Check saved progress.", "error");
      return false;
    }
  }

  function plan(ms) {
    if (writing || loading || fault || stopped || !pending.length || !online()) return;
    if (timer && ms) return;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void send(); }, ms);
  }
  function play(action) {
    if (stopped || loading || closing || fault || current.stage !== "call") return false;
    const entry = {action:structuredClone(action),nonce:nonce()};
    let next;
    try { next = globalThis.LiveDecisions.advance(current,entry); }
    catch {
      stop("This play could not be resolved. Check saved progress before trying again.", "error");
      return false;
    }
    // Commit locally before allowing the result animation to start.
    if (!persist([...pending,entry])) return false;
    current = next;
    publish();
    plan(next.game.finished || next.game.atBreak || pending.length >= 4 ? 0 : delay);
    return true;
  }

  function acknowledged(saved, recovered=false) {
    const game = selection(saved)?.game;
    if (!game || game.syncId !== id) {
      stop("Access to this game changed. Reload saved progress.");
      return false;
    }
    const events = game.events, local = current.game.events;
    // A replayed receipt can include a later revision. Never silently splice
    // a competing branch onto the locally displayed sequence.
    const first = sending[0].action.eventIndex;
    // A refresh may race the last page's write. It could have sent a
    // different sized batch. Only accept an exact prefix of our own plays.
    const confirmed = recovered ? pending.filter(e => e.action.eventIndex < events.length).length : sending.length;
    const end = pending[confirmed]?.action.eventIndex ?? local.length;
    if (!confirmed || events.length !== end) { stop(); return false; }
    for (let i=first; i<end; i++) {
      if (!samePlay(local[i],events[i])) {
        stop("The saved play differs from this display. Check the official game before continuing.");
        return false;
      }
    }
    if (!persist(pending.slice(confirmed))) return false;
    if (!pending.length) current = selection(saved);
    sending = null;
    interrupted = false;
    retryCount = 0;
    return true;
  }

  async function send() {
    if (stopped || fault || loading || writing || !pending.length || !online()) return;
    writing = true;
    // Preserve the exact in-flight prefix across timeouts. More choices may
    // enter pending during this await without modifying the original request.
    sending ||= pending.slice(0,MAX_BATCH);
    try {
      let saved, recovered=false;
      try {
        saved = session.hasPendingSave ? await session.retry() :
          await session[fixture ? "saveFixture" : "saveCoach"]({stage:"call",step:"batch",syncId:id,entries:sending});
      } catch (error) {
        if (stopped || fault || error.code !== "CONFLICT" || !session.refresh) throw error;
        saved = await session.refresh();
        recovered = true;
      }
      if (stopped || fault || !acknowledged(saved,recovered)) return;
    } catch (error) {
      if (stopped || fault) return;
      if (error.code === "CONFLICT" || error.code === "FINALIZED") stop();
      else if (error.code === "FEATURE_LOCKED" || error.code === "AUTH") {
        stop("Access changed. Reload saved progress to check your game.");
      } else if (error.retryable || error.uncertain || ["TRANSPORT","BUSY"].includes(error.code)) {
        interrupted = true;
        retryCount++;
      } else {
        stop("The server could not confirm these plays. Check saved progress.", "error");
      }
    } finally {
      writing = false;
      if (fault) publish();
      else if (!stopped) {
        publish();
        if (pending.length) {
          plan(interrupted ? Math.min(30000,2000 * 2**Math.min(4,retryCount-1)) :
            closing || current.game.finished || current.game.atBreak || pending.length>=4 ? 0 : delay);
        } else if (closing) post();
        else redraw(false);
      }
    }
  }

  // A response may have reached Google just before a refresh. Match each
  // committed boundary against its nonce, then reconstruct only the suffix.
  async function restore() {
    try {
      const entries = JSON.parse(disk);
      if (!Array.isArray(entries) || !entries.length || entries.length > 16000) throw new Error();
      const events = coach.game.events;
      let n = 0;
      while (n < entries.length && entries[n].action.eventIndex < events.length) {
        const e = entries[n], from = e.action.eventIndex;
        let to = from;
        while (to < events.length && !events[to].syncNonce) to++;
        if (!events[to] || !e.nonce || events[to].syncNonce !== e.nonce ||
            entries[n+1] && entries[n+1].action.eventIndex !== to+1) {
          stop(); return;
        }
        n++;
      }
      const rest = entries.slice(n);
      if (rest.length) {
        if (rest[0].action.eventIndex !== events.length) { stop(); return; }
        await loadEngine();
        if (stopped || fault) return;
        let next = coach;
        for (const entry of rest) next = globalThis.LiveDecisions.advance(next,entry);
        current = next;
      }
      if (!persist(rest)) return;
    } catch {
      stop("Pending plays could not be reopened. Check saved progress.", "error");
    } finally {
      loading = false;
      if (!stopped) { redraw(true); publish(); plan(0); }
    }
  }

  function retry() {
    if (stopped || writing || fault) return;
    interrupted = false;
    publish();
    plan(0);
  }
  function changed(event) {
    if (event.key !== key && event.key !== null) return;
    if (event.newValue !== disk) stop();
  }
  function visibility() {
    if (browser.document?.visibilityState === "hidden") plan(0);
  }
  browser.addEventListener("storage",changed);
  browser.addEventListener("online",retry);
  browser.addEventListener("offline",publish);
  browser.document?.addEventListener("visibilitychange",visibility);
  if (loading) queueMicrotask(restore);
  return {
    id, play, retry, fixture, gamePlan, ticketOffice, trainingRoom,
    get coach() { return current; },
    get pending() { return !!pending.length || loading; },
    get blocked() { return !!fault || loading || closing; },
    get status() { return status(); },
    get loading() { return loading; },
    get writing() { return writing; },
    get closing() { return closing; },
    subscribe(listener) {
      listeners.add(listener);
      listener(status());
      return () => listeners.delete(listener);
    },
    finish() {
      if (closing || stopped || loading || fault || current.stage !== "finish") return;
      closing = true;
      publish();
      if (!pending.length) post();
      else retry();
    },
    flush() { plan(0); },
    reload() {
      if (stopped || writing) return;
      return reload();
    },
    // Called ONLY after the user explicitly chooses the server version AND
    // refresh succeeds. A different tab's later outbox must be left intact.
    discard() {
      if (store.getItem(key) === disk) store.removeItem(key);
    },
    dispose() {
      stopped = true;
      clearTimeout(timer);
      listeners.clear();
      browser.removeEventListener("storage",changed);
      browser.removeEventListener("online",retry);
      browser.removeEventListener("offline",publish);
      browser.document?.removeEventListener("visibilitychange",visibility);
    }
  };
}
