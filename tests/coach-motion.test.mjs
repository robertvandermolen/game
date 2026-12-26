// Pure geometry and event-to-screen checks. No DOM, storage, or playable UI.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { samplePlay } from "../site/assets/coach-routes.js";
import { footballSpot, basePositions } from "../site/assets/coach-surface.js";
const require = createRequire(import.meta.url);
const {sports,fixture} = require("./fixtures/board.cjs");
const Engine = require("../backend/apps_script/CoachEngine.gs");

const count = {basketball:10, soccer:19, football:22, volleyball:12};
const locations = frame => frame.players.map(({x,y}) => [x,y]);
const ids = frame => frame.players.map(({side,id})=>side+"-"+id);
const positions = frame => frame.players.map(({x,y,id,side,r})=>[x,y,id,side,r]);

for (const legacy of [true,false]) for (const [i,sportKey] of sports.entries()) test(
  sportKey+(legacy ? " • legacy" : " • expanded")+" • selected routes match live positions and recorded participants",()=>{
  const family = sportKey.replace(/^(mens|womens)-/,"");
  const {state,league} = fixture(sportKey);
  const input = {sportKey,home:i%2,seed:"motion-"+sportKey,usageAdjustment:state.season.decision.usageAdjustment,
    win:.52,draw:0,players:[league.roster,league.opponents[0].roster],starters:state.season.starters.slice(0,2)};
  let game = legacy ? Engine.startLegacy(input) : Engine.start(input);
  while (game.pending) {
    if (game.awaitingControls) {
      game = Engine.control(input,game,{frequency:25,returnClose:true});
      continue;
    }
    const {options,event,eventIndex} = game.pending;
    const unchanged = structuredClone(event);
    const neutral = samplePlay(family,event,null,0);
    assert.equal(neutral.players.some(p=>p.focus),false,"no suggestion until selection");
    const paths = new Set();
    const alternatives = options.map(option=>{
      const preview = samplePlay(family,event,option,0);
      assert.deepEqual(locations(preview),locations(neutral),option.id+" keeps formation");
      assert.ok(preview.players.some(p=>p.id===option.playerId && p.side===option.side && p.focus),option.id+" highlights the actual target");
      assert.ok(preview.arrows.length>0 && preview.arrows.every(a=>a.path.flat().every(Number.isFinite)));
      assert.deepEqual(event,unchanged);
      const resolved = Engine.choose(input,game,option.id);
      const recorded = Engine.project(input,resolved).events[eventIndex];
      const first = samplePlay(family,recorded,null,0);
      assert.deepEqual(positions(first),positions(preview),option.id+" committed lineup stays in place");
      assert.deepEqual(first.ball,preview.ball,option.id+" no ball jump");
      paths.add(JSON.stringify([preview.arrows,ids(preview)]));
      return resolved;
    });
    assert.equal(paths.size,options.length);
    game = alternatives[(game.calls.length+i)%alternatives.length];
  }
  const {events} = Engine.project(input,game);
  for (const e of events) {
    const before = samplePlay(family,e,null,0);
    const expected = count[family] || (10 + e.bases.filter(Boolean).length);
    assert.equal(before.players.length,expected,e.play);
    assert.equal(new Set(ids(before)).size,expected);
    assert.ok(before.players.some(p=>p.side===e.side && p.id===e.playerId),e.play+" participant");
    for (const p of before.players) assert.ok(e.active[p.side].includes(p.id),e.play+" active");
    for (const t of [.16,.37,.51,.664,.84,.98,1]) {
      const frame = samplePlay(family,e,null,t);
      assert.deepEqual(ids(frame),ids(before));
      assert.ok(frame.players.every(p=> p.x > 0 && p.x < 864 && p.y > 0 && p.y < 838 && p.r>0));
      if (frame.ball) assert.ok(Object.values(frame.ball).every(Number.isFinite));
    }
    assert.notDeepEqual(locations(before),locations(samplePlay(family,e,null,1)));
  }
});

test("Approved court and field dimensions keep the framing through the transition",()=>{
  const e = {side:0,active:[["pg","sg","sf","pf","c"],["1","2","3","4","5"]],
    targets:{drive:"pg",three:"sg",jumper:"sf"},play:"three",playerId:"sg",result:"made"};
  const freeze = samplePlay("basketball",e,null,0);
  const corner = freeze.players.find(p=>p.id==="sg");
  assert.deepEqual([corner.x+33,corner.y+109,corner.r],[821.8,285,27]);
  assert.deepEqual([freeze.ball.x+33,freeze.ball.y+109],[338.6,691]);
  const shot = samplePlay("basketball",e,null,.92);
  assert.ok(shot.ball.height > .8 && shot.ball.x < corner.x);
  assert.equal(samplePlay("basketball",e,null,1).ball,null);
  assert.ok(samplePlay("basketball",{...e,result:"miss"},null,1).ball);
  assert.deepEqual(footballSpot({yard:18,toGo:3}),{yard:18,scrimmage:443,goal:173,gainLine:398});
  assert.deepEqual(basePositions(false)[1],[432,360]);
  assert.deepEqual(basePositions(true)[1],[432,302]);
});
