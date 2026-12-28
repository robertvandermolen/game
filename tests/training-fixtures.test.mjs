// Pure season mutations only. A private model is required to play actual
// fixture events, but all student-visible math and UI tests run separately.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {createRequire} from "node:module";
import {ready,plan,sports} from "./fixtures/training.cjs";
import {Fixtures as F,kickoff,delegate,finish} from "./fixtures/game-plan.cjs";
import {validateCoach} from "../site/assets/api.js";
const require=createRequire(import.meta.url);
const season=require("../backend/apps_script/Season.gs");
const league=require("../backend/apps_script/League.gs");
const reset=require("../backend/apps_script/WeekReset.gs");
const math=require("../site/assets/training-math.js");
const T=require("../backend/apps_script/Training.gs");
const privateModels=["PracticeModel","StrategyModel","TicketModel","TrainingModel"]
  .every(k=>existsSync(new URL("../.local/deployment/"+k+".gs",import.meta.url)));
const invalid={code:"VALIDATION"};
for (const [index,sport] of sports.entries()) test(sport+" · two games, four mode orders, plans, reports and checkpoints",
  {skip:!privateModels},()=>{
  const {world,state:original,org}=ready(sport,{generatorVersion:1+index%4});
  const base=structuredClone(original);
  const initial=F.project13(world,original);
  assert.deepEqual(original,base);
  assert.deepEqual(initial,F.project13(world,original));
  assert.equal(new Set(initial.players.map(p=>p.id)).size,3);
  assert.equal(initial.next.minimumCalls,0);
  assert.throws(()=>F.apply(world,original,kickoff(initial.next,"simulate"),13),invalid);
  for(const levels of [[0,1],[-1,0,1],[1,2,4],[0,0,null],[3,2,"1"]])
    assert.throws(()=>F.apply(world,structuredClone(original),plan(initial.next,levels),13),invalid);
  for(const modes of [["simulate","simulate"],["start","simulate"],["simulate","start"],["start","start"]]){
    const state=structuredClone(original);
    const page=()=>F.project13(world,state);
    const save=change=>F.apply(world,state,change,13);
    for (const [i,mode] of modes.entries()) {
      const levels=modes[0]==="start" ? i ? [2,2,2] : [0,1,3] : modes[1]==="start" ? [0,0,0] : [2,2,2];
      const before=page();
      assert.equal(before.next.minimumCalls,0);
      assert.equal(before.plan,null);
      save(plan(before.next));
      save(plan(before.next,levels));
      F.validate(world,state);
      const prepared=page();
      assert.deepEqual(prepared.plan,levels);
      assert.equal(prepared.results.length,i);
      assert.ok(season.validStarters(world,prepared.next.starterIds));
      for(const [k,p] of prepared.players.entries()) if(levels[k]===0)assert(!prepared.next.starterIds.includes(p.id));
      const req=kickoff(prepared.next,mode);
      save(req);
      if(mode==="start"){
        const coach=validateCoach(page().next,sport,world.roster,true);
        assert.equal(coach.game.calls.length,0);
        assert.equal(coach.players[0].filter(p=>p.workload!==undefined).length,3);
        assert.throws(()=>save(req),invalid);
        assert.throws(()=>save(plan(prepared.next)),invalid);
        save(delegate(coach));
        assert.equal(page().next.stage,"finish");
        save(finish);
        const film=F.replay(world,state,req.gameId);
        assert.equal(film.game.finished,true);
        assert.equal(film.game.calls.length,0);
      }
      assert.throws(()=>save(req),invalid);
      F.validate(world,state);
      const room=page(), result=room.results[i];
      assert.equal(room.results.length,i+1);
      assert.equal(result.gameId,req.gameId);
      assert.equal(result.mode,mode==="start"?"play":"simulate");
      assert.equal(Object.values(result.record).filter(Number.isFinite).reduce((a,b)=>a+b),17+i);
      assert.equal(F.complete13(state),i===1);
      const players=result.game.boxScores.find(b=>b.teamId==="student").players;
      room.players.forEach((p,k)=>{
        assert.equal(p.id,initial.players[k].id);
        assert.deepEqual(p.fit,initial.players[k].fit);
        assert.deepEqual(p.points,initial.players[k].points);
        const o=p.games[i], row=players.find(r=>r.playerId===p.id);
        assert.equal(o.level,levels[k]);
        if (!o.effective) {
          assert.equal(row.participated,false);
          assert.deepEqual([o.x,o.y,o.predicted,o.residual],[0,null,null,null]);
        } else {
          const measured=T.measured(T.key(sport,p.position),row);
          assert.deepEqual([o.x,o.y],[measured.x,measured.y]);
          const expected=o.y===null?null:math.predict(p.fit,o.x,p.metric);
          assert.equal(o.predicted,expected);
          assert.equal(o.residual,expected===null?null:o.y-expected);
        }
      });
      assert.doesNotMatch(JSON.stringify(room),/"(?:orders|formDelta|reserveForm|seed|scenario|storyline|tolerance|limited)"\s*:/);
    }
    assert.deepEqual(F.through11(state),original);
    assert.deepEqual(page(),F.project13(world,JSON.parse(JSON.stringify(state))));
    assert.equal(league.completion(state).week13,true);
    assert.deepEqual(reset.resetFrom(state,org,"week13").league,original);
    assert.deepEqual(reset.resetFrom(state,org,"week12").league,reset.resetFrom(original,org,"week12").league);
  }
});
