// Read-only playback of engine-3 film at a coaching break or after posting.
// This module has no decision resolver, save transport or random source.
import "./live-film.js?v=20261228-training";
import "./tactics.js?v=20261227-poison";
import "./live-diamond.js?v=20261228-training";
import "./live-field.js?v=20261228-training";
import "./live-court.js?v=20261228-training";
import { liveArt } from "./live-art.js";

function canvas(w,h) {
  const el = document.createElement("canvas");
  el.width=w;
  el.height=h;
  return el;
}
const input = c => ({...c, usageAdjustment:c.plan?.applies ? c.plan : null});
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
function verify(ok) {
  if (!ok) throw Error("This recording does not match the posted game.");
}

// Reconstruct one forward pass for all posters, or seek to one requested
// excerpt. Yield while a scene is current because its draw callback can
// reference mutable players, bases and camera state.
export function* playback(c,start,end,art) {
  const {game} = c;
  // A Game Plan break also exposes the already committed prefix. This reader
  // consumes only recorded film and cannot step past the available events.
  const paused = c.stage==="break" && c.strategy && game.atBreak;
  verify(game.version===3 && (game.finished || paused) && start>=0 && start<=end && end<game.events.length);
  const f = LiveFilm.open(input(c),art), s = f.s;
  f.replay(game.opening,read=>{
    f.start(read);
    f.stop();
    if (s.scene.ceremony) { f.run(0,read); f.stop(); }
  })();
  for (let i=0; i<=end; i++) {
    const e = game.events[i];
    verify(s.mode==="turn" && same(s.board.slice(0,2),e.scoreBefore) &&
      (e.automatic ? e.callIndex===null : game.calls[e.callIndex]?.eventIndex===i));
    f.aim(e.aim);
    verify(s.scene.choices[e.choice]?.name===e.title && same(f.active(),e.active));
    if (i>=start) yield {i,scene:s.scene,before:true,choice:e.choice};
    const finish = f.replay(e.film,read=>f.run(e.choice,read));
    while (s.mode==="move") {
      if (i>=start) yield {i,scene:s.scene,before:false};
      s.scene.done();
    }
    finish();
    verify(same(e.score,s.board.slice(0,2)) && same(e.deltas,f.deltas()) && same(e.kinds,s.shots));
  }
}

export function paintFrame(target,frame,t) {
  const ctx = target.getContext("2d",{alpha:false});
  ctx.save();
  try {
    ctx.scale(target.width/824,target.height/640);
    ctx.lineCap=ctx.lineJoin="round";
    ctx.fillStyle="#09182c";
    ctx.fillRect(0,0,824,640);
    if (frame.before) frame.scene.draw(ctx,frame.choice,0);
    else frame.scene.draw(ctx,t);
  } finally { ctx.restore(); }
}

export function paintPosters(c,clips,targets,createCanvas=canvas) {
  const anchors = new Map(clips.map((clip,i)=>[clip.anchor,i]));
  const art = liveArt(input(c),createCanvas,[],true);
  for (const frame of playback(c,clips[0].start,clips.at(-1).end,art)) {
    if (frame.before && anchors.has(frame.i)) paintFrame(targets[anchors.get(frame.i)],frame,0);
  }
}

// The quick cut starts immediately before the selected action. Keep a
// football read, return or ruling with its snap. Week 8 always requests the
// entire inclusive range.
export function excerpt(c,clip) {
  return [clip.anchor, c.sportKey==="football" ? clip.end : clip.anchor];
}

export function playClip(c,clip,el,full,standby) {
  const q = s=>el.querySelector(s);
  const target = q("canvas"), pause = q("[data-fr-pause]"), skip = q("[data-fr-skip]");
  const caption = q("[data-fr-caption]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [start,end] = full ? [clip.start,clip.end] : excerpt(c,clip);
  const reel = playback(c,standby ? clip.anchor : start,end,liveArt(input(c),canvas,[],reduced));
  let frame,elapsed=0,previous=0,anim=0,paused=false;
  function stop() {
    cancelAnimationFrame(anim);
    pause.hidden=skip.hidden=true;
    pause.onclick=skip.onclick=null;
    reel.return();
  }
  function next() {
    elapsed=0;
    frame = reel.next().value;
    if (!frame) {
      caption.textContent = full ? "End of sequence" : "End of clip";
      stop();
      return;
    }
    if (frame.before) {
      const row = c.game.events[frame.i];
      caption.textContent = (frame.i===clip.anchor ? "◆ " : "")+row.period+" · "+row.scoreBefore.join("–")+
        " · "+(row.automatic ? "Staff call" : "Your call")+" · "+row.title;
    }
    paintFrame(target,frame,reduced ? 1 : 0);
  }
  function unavailable() {
    stop();
    target.hidden=true;
    caption.textContent = "Film unavailable. See the sequence transcript.";
  }
  function tick(ms) {
    try {
      elapsed += previous ? Math.min(.15,(ms-previous)/1000) : 0;
      previous=ms;
      const duration = frame.before ? .65 : reduced ? 1 : frame.scene.duration;
      const t = Math.min(1,elapsed/duration);
      if (!frame.before && !reduced) paintFrame(target,frame,t);
      if (t>=1) next();
      if (frame) anim=requestAnimationFrame(tick);
    } catch { unavailable(); }
  }
  pause.hidden=skip.hidden=standby;
  pause.textContent="Pause";
  pause.onclick=()=>{
    paused=!paused;
    pause.textContent=paused ? "Resume" : "Pause";
    if (paused) cancelAnimationFrame(anim);
    else {previous=0;anim=requestAnimationFrame(tick);}
  };
  skip.onclick=()=>{
    stop();
    caption.textContent="Playback skipped. The result is in the clip notes.";
    q("[data-fr-replay]").focus({preventScroll:true});
  };
  try {
    next();
    if (!standby) anim=requestAnimationFrame(tick);
  } catch { unavailable(); }
  return stop;
}
