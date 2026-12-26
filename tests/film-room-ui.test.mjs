// Nonplayable adapter tests against completed fixtures and recorded samples.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { ControllerElement } from "./fixtures/controller.mjs";
import { posted, practice, schedule, sports } from "./fixtures/film.cjs";
import { bindCoach, renderCoach } from "../site/assets/coach.js";
import { validateCoach } from "../site/assets/api.js";
import { playback, paintPosters, paintFrame, excerpt } from "../site/assets/film-replay.js";
import { liveArt } from "../site/assets/live-art.js";

const require = createRequire(import.meta.url);
const Coach = require("../backend/apps_script/Coach.gs");
let raster;
try { raster = require("@napi-rs/canvas"); }
catch (error) { if (error.code !== "MODULE_NOT_FOUND") throw error; }

function screen(c,view={},options={}) {
  const doc = {}, root = new ControllerElement(doc), saves = [];
  const html = renderCoach(c,view,options);
  assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]/);
  root.innerHTML=html;
  const dispose = bindCoach(root,c,view,()=>{}, {...options,save:change=>saves.push(change)});
  const find = selector=>root.querySelector(selector), all = selector=>root.querySelectorAll(selector);
  return {html,doc,root,view,saves,find,all,dispose,click:selector=>find(selector).trigger("click")};
}

for (const sport of sports) test(sport+" · Film Room opens real plays independently of practice and owner",async ()=>{
  const f = posted(sport), c = validateCoach(Coach.project(f.world,f.state),sport,f.league.roster);
  const before = JSON.stringify(c), u = screen(c), {game,film} = c;
  assert.match(u.html,/Final posted/);
  assert.match(u.html,/Game archive/);
  assert.doesNotMatch(u.html,/data-c7-pick|data-c7-assign=|data-c7-marker|Reconsider/);
  assert.equal(u.all("[data-c7-row]").length,game.calls.length);
  assert.equal(u.all("[data-c7-watch]").length,game.events.length);
  assert.equal(u.all("[data-fr-marker]").length,3);
  assert.equal(u.all("[data-fr-watch]").length,3);
  assert.equal(u.find("[data-coach-save]"),null);
  assert.equal(u.find(".fr-draw")!==null,sport.endsWith("-soccer"));
  const counts = u.all(".fr-plot")[0].querySelectorAll("path").map(p=>p.getAttribute("d").split("L").length);
  assert.equal(counts.filter(n=>n===game.events.length+1).length,sport.endsWith("-soccer")?2:1);
  for (const [i,clip] of film.clips.entries()) {
    const marker = '[data-fr-marker="'+i+'"]', button = '[data-fr-watch="'+i+'"]';
    const panel = '[data-fr-panel="'+i+'"]', card = u.find('[data-fr-card="'+i+'"]');
    u.click(marker);
    assert.equal(u.doc.activeElement,u.find(panel));
    assert.equal(u.view.filmOpen,clip.id);
    assert.equal(u.find(panel).hidden,false);
    assert.equal(u.find(marker).getAttribute("aria-expanded"),"true");
    u.click(button);
    assert.equal(u.find(button).getAttribute("aria-expanded"),"true");
    assert.equal(u.all("[data-fr-panel]").filter(p=>!p.hidden).length,1);
    assert.ok(card.textContent.includes(clip.action));
    assert.ok(card.textContent.includes(clip.outcome));
    assert.ok(card.textContent.includes(game.events[clip.anchor].automatic ? "Staff call" : "Your call"));
    assert.ok(u.find(panel).textContent.includes(clip.n+" of "+clip.total));
    assert.equal(u.view.practice,undefined);
    const [lo,hi]=excerpt(c,clip);
    assert.ok(clip.start<=lo && lo<=clip.anchor && clip.anchor<=hi && hi<=clip.end);
    const rows = [...playback(c,clip.start,clip.end)].filter(f=>f.before);
    assert.deepEqual(rows.map(x=>x.i),Array.from({length:clip.end-clip.start+1},(_,j)=>clip.start+j));
  }
  if (raster) {
    globalThis.Path2D = raster.Path2D;
    const posters = film.clips.map(()=>raster.createCanvas(412,320));
    paintPosters(c,film.clips,posters,raster.createCanvas);
    const scene = film.clips[0], target = raster.createCanvas(412,320);
    const frames = playback(c,scene.start,scene.end,liveArt(c,raster.createCanvas));
    let painted=false;
    for (const frame of frames) {
      if (frame.i!==scene.anchor) continue;
      paintFrame(target,frame,.52);
      if (frame.before) assert.deepEqual(target.data(),posters[0].data());
      else if (!painted) { painted=true; assert.ok(!target.data().equals(posters[0].data())); }
    }
    assert.ok(painted);
  }
  const clip = film.clips[1];
  u.click('[data-fr-pick="1"]');
  assert.equal(u.find("[data-coach-save]").disabled,true);
  assert.equal(u.all("[data-fr-emphasis]").length,clip.emphases.length);
  assert.ok(u.all("[data-fr-emphasis]").every(e=>e.getAttribute("aria-pressed")==="false"));
  u.click('[data-fr-emphasis="'+clip.emphases[0].id+'"]');
  u.click('[data-fr-watch="2"]');
  assert.equal(u.find("[data-coach-save]").disabled,false);
  assert.equal(u.saves.length,0);
  u.click("[data-coach-save]");
  u.click("[data-coach-save]");
  assert.deepEqual(u.saves,[practice(film,clip)]);
  assert.equal(JSON.stringify(c),before);
  u.dispose();
  const retry = screen(c,u.view);
  assert.equal(retry.find("[data-coach-save]").disabled,false);
  retry.click('[data-fr-pick="0"]');
  assert.equal(retry.find("[data-coach-save]").disabled,true);
  retry.dispose();
  const inspection = screen(c,{}, {readOnly:true,inspect:true});
  assert.equal(inspection.find("[data-fr-pick]"),null);
  assert.equal(inspection.find("[data-coach-save]"),null);
  inspection.dispose();
  schedule(f,clip);
  const saved = Coach.project(f.world,f.state), linked = screen(saved,{filmOpen:clip.id,filmAutoplay:"full"});
  await Promise.resolve();
  assert.equal(linked.find('[data-fr-panel="1"]').hidden,false);
  assert.equal(linked.find("[data-coach-save]"),null);
  assert.match(linked.html,/data-week-complete="7"/);
  assert.ok(linked.find(".fr-booked").textContent.includes(clip.emphases[0].label));
  assert.deepEqual(linked.saves,[]);
  linked.dispose();
});

test("Film Room · sparse evidence, team totals, damage recovery and saved legacy review",()=>{
  const f=posted("baseball"), raw = Coach.project(f.world,f.state), film=raw.film;
  const {start,end}=film.clips[0], game=raw.game;
  const row = game.events.slice(start,end+1).find(e=>e.film.length);
  const samples=row.film;
  for (const invalid of [samples.slice(1), [...samples,0]]) {
    row.film=invalid;
    assert.throws(()=>[...playback(raw,start,end)]);
  }
  row.film=samples;
  for (const n of [1,2]) {
    const short=screen({...raw,film:{...film,clips:film.clips.slice(0,n)}});
    assert.equal(short.all("[data-fr-marker]").length,n);
    short.dispose();
  }
  const clip={...film.clips[0],origin:"totals",id:"totals",anchor:null,start:null,end:null,
    owner:null,phase:"Team totals",outcome:"4 hits in 21 at-bats",options:[]};
  const fallback=screen({...raw,film:{...film,clips:[clip]}});
  assert.match(fallback.html,/Team totals/);
  assert.equal(fallback.find("[data-fr-watch]"),null);
  assert.equal(fallback.find("[data-fr-marker]"),null);
  fallback.click("[data-fr-pick]");
  fallback.click("[data-fr-emphasis]");
  fallback.click("[data-coach-save]");
  assert.equal(fallback.saves[0].clipId,"totals");
  fallback.dispose();
  const damaged=screen({...raw,film:{...film,clips:[]}});
  assert.match(damaged.html,/Reload your saved game/);
  assert.equal(damaged.find("[data-coach-save]"),null);
  damaged.dispose();
  const legacy=screen({...raw,stage:"complete",review:{defend:0,reconsider:1},film:null});
  assert.match(legacy.html,/Defend call 1 · Reconsider call 2/);
  assert.equal(legacy.find("[data-fr-watch]"),null);
});
