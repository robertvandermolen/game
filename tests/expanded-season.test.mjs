// Pure fixtures only. Exercise the expanded roster across all eight weeks
// through the server's real projections and the browser's response reader.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { validateRecord } from "../site/assets/api.js";
import { renderOpeningFive } from "../site/assets/season.js";
import { renderGameDay } from "../site/assets/game-day.js";
import { renderPoll } from "../site/assets/poll.js";
import { renderCoach } from "../site/assets/coach.js";

const require = createRequire(import.meta.url);
const { League, Data, sports, save, pick, at } = require("./fixtures/meetings.cjs");
const Week2 = require("../backend/apps_script/Week2.gs");
const Reset = require("../backend/apps_script/WeekReset.gs");
const Ranking = require("../site/assets/rankings.js");
const storage = runInNewContext(readFileSync(new URL("../backend/apps_script/Core.gs", import.meta.url), "utf8") +
  "\nSportsStorage", { LeagueCore:League, Week2Core:Week2 });
const weeks = Object.fromEntries(Array.from({length:8}, (_,i) => ["week"+(i+1),true]));
const flags = storage.normalizeFeatures({weeks}).features;
const mine = game => [game.homeId,game.awayId].includes("student");

function recruited(sport, role) {
  const org = { sport, homeCity:"Twin Oaks", nickname:"Foxes", logoId:"foxes",
    primaryColor:"#103D60", secondaryColor:"#FAB646", creationStatus:"created", createdAt:at,
    organizationId:"10000000-0000-4000-8000-000000000001" };
  const f = { org, state: League.create({sport, organization:org,
    seed:"fictional-expanded-season-" + sport + role, leagueId:"fixture-season"}) };
  f.apply = action => { f.state = League.apply(f.state,org,{...action,recordedAt:at}); };
  f.view = () => League.project(f.state,org);
  f.read = () => {
    const row = {gameId:"league-007",state:{league:f.state,sport,organization:org,version:3,updatedAt:at,receipts:[]}};
    return validateRecord(structuredClone(storage.publicRecord(row,flags))).league;
  };
  const original = f.read();
  const positions = [...original.openings.map(o=>o.position), role];
  for (const position of positions) {
    const p = f.read().candidates.filter(p => p.position === position && p.recruitable).sort((a,b)=>a.salary-b.salary)[0];
    assert.ok(p);
    f.apply({type:"sign",playerId:p.id});
  }
  f.extra = f.view().roster.at(-1);
  assert.equal(f.extra.id, f.view().discretionary.playerId);
  assert.equal(f.extra.position, role);
  assert.equal(f.read().candidates.length,0);
  return f;
}

function lineup(f, start) {
  const { roster, sportKey } = f.view();
  const config = Week2.lineupConfig(sportKey);
  const selected = config.slots.find(s=>s.positions.includes(f.extra.position));
  const decisions = [];
  for (const slot of [selected,...config.slots.filter(s=>s!==selected)]) {
    const players = roster.filter(p=>slot.positions.includes(p.position));
    const starter = slot === selected && start ? f.extra :
      players.find(p=>p.id!==f.extra.id && !decisions.some(d=>d.starterId===p.id));
    const other = slot === selected && !start ? f.extra : players.find(p=>p.id!==starter?.id);
    if (!starter || !other) continue;
    const rate = Week2.catalog(sportKey).find(r=>r.positions.includes(starter.position) &&
      [starter,other].every(p=>Week2.calculate(p,r).value!==null));
    if (rate) decisions.push({slotId:slot.id,starterId:starter.id,alternativeId:other.id,rateId:rate.id});
    if (decisions.length===3) break;
  }
  f.apply({type:"lineup",decisions,confirm:true});
  const ids = f.state.week2.assignments.map(a=>a.playerId);
  assert.equal(ids.includes(f.extra.id),start);
  assert.equal(new Set(ids).size,config.slots.length);
  f.apply({type:"seasonAdvance"});
  const {season} = f.read();
  const logs = season.players.find(p=>p.id===f.extra.id);
  assert.equal(logs.logs.length,5);
  assert.equal(logs.starter,start);
  if (start) assert.ok(logs.logs.some(r=>r.participated));
  const choice = season.pairs.find(p=>[p.starterId,p.reserveId].includes(f.extra.id));
  if (sportKey.endsWith("basketball")) assert.ok(choice);
  const {starterId,reserveId,statisticIds} = choice || season.pairs[0];
  f.plan = {starterId,reserveId,statisticId:statisticIds[0],adjustment:"more"};
  f.apply({type:"playingTime",decision:f.plan,confirm:true});
}

function report(f, week) {
  const {bank} = save(f,week);
  const initial = JSON.stringify(bank);
  assert.ok(initial.length < 150000);
  assert.throws(()=>save(f,week),/already started/);
  const choices = pick(bank);
  if (week === 4) {
    const league = f.view();
    const options = bank.groups.find(g=>g.key==="signing").options.filter(o=>o.angle==="roster-depth");
    const swaps = league.recruitingHistory.filter(h=>h.status!=="signed" && h.player.position!==f.extra.position &&
      h.cost <= f.extra.salary+league.budget);
    assert.ok(swaps.length);
    assert.deepEqual(options.map(o=>o.id).sort(),swaps.map(h=>f.extra.id+"-depth-"+h.player.id).sort());
    choices.signing = options[0].id;
    const card = Data.compose(bank,choices,true).panels[2];
    assert.match(card.intro,/Additional spot/);
    assert.ok(card.intro.includes(f.extra.name));
    assert.equal(card.prep[0].tables[0].rows.length, swaps.length+1);
    assert.equal(card.prep[0].tables[1].rows.length,5);
  }
  save(f,week,choices);
  const reportKey = week===4?"meeting1":"meeting2";
  const reread = () => f.read().boardReports[reportKey].brief;
  assert.deepEqual(reread().draft.choices,choices);
  save(f,week,choices,true);
  assert.equal(JSON.stringify(reread().bank),initial);
  assert.deepEqual(reread().confirmed.choices,choices);
}

for (const [i,sport] of sports.entries()) test(sport + " expanded roster, both bye paths, frozen reports and coaching", () => {
  const role = ["SG","C","MID","FWD","OPP","OH","K","OF","IF"][i];
  const f = recruited(sport,role);
  lineup(f,i%2===0);
  report(f,4);
  const opening = f.read();
  const original = opening.season;
  f.apply({type:"pollAdvance",checkpoint:"opening"});
  const week5 = f.read(), pollHtml = renderPoll(week5);
  assert.match(pollHtml,/cp-new-results/);
  assert.equal(week5.poll.schedule.at(-1).round,11);
  const partial = renderPoll(week5,{tab:"compare"});
  assert.match(partial,/Published schedule/);
  assert.match(partial,/Round 12 opponents are announced after round 11/);
  assert.doesNotMatch(partial,/Full schedule/);
  for (const g of week5.poll.games.filter(mine)) {
    assert.ok(pollHtml.includes('data-season-game="'+g.id+'"'));
    const scores = g.homeId==="student"?[g.homeScore,g.awayScore]:[g.awayScore,g.homeScore];
    assert.ok(pollHtml.includes(scores.join("–")));
  }
  const vote = {order:f.state.poll.teamIds,evidenceId:"student:record"};
  f.apply({type:"ballot",...vote,confirm:true});
  assert.ok(League.completion(f.state).week5);
  const pending = f.state;
  const day = (stage,step,rest={})=>f.apply({type:"gameDay",change:{stage,step,...rest}});
  day("prepare","prepare");
  const entered = f.state;
  const first = f.read();
  assert.match(renderGameDay(first),/While you were away/);
  assert.throws(()=>day("prepare","prepare"),/closed/);
  f.state = pending;
  f.apply({type:"pollAdvance",checkpoint:"nightOff"});
  const optional = f.read();
  assert.deepEqual(optional.poll,first.poll);
  assert.deepEqual(optional.gameDay,first.gameDay);
  assert.equal(first.poll.completedGames,7);
  assert.equal(first.poll.schedule.filter(g=>g.round===10 && g.status==="final").length,2);
  assert.equal(first.poll.schedule.filter(g=>g.round===10 && mine(g)).length,0);
  assert.deepEqual(first.poll.editions[1].ballot,first.poll.editions[0].ballot);
  if (i%2) f.state = entered;
  const {starterIds,predictions:[game]} = first.gameDay;
  day("first","simulate",{starterIds,upsetId:game.picks.poll===game.homeId?game.awayId:game.homeId});
  const lab = f.read();
  assert.equal(lab.poll.schedule.length,60);
  assert.match(renderPoll(lab,{tab:"compare"}),/Full schedule/);
  assert.equal(lab.gameDay.predictions.length,2);
  assert.deepEqual(lab.gameDay.predictions.map(p=>p.id),lab.poll.schedule.filter(g=>g.round===12).map(g=>g.id));
  assert.deepEqual(lab.poll.schedule.filter(g=>g.round<=10),first.poll.schedule.filter(g=>g.round<=10));
  const prior = League.projectPoll(f.state,f.view(),true);
  assert.equal(prior.schedule.at(-1).round,11);
  assert.equal(prior.editions.length,2);
  day("lab","lock",{formula:{...Ranking.defaults(sport),name:"Lakeside"}});
  day("second","simulate",{starterIds});
  const reviewed=f.read();
  assert.equal(reviewed.gameDay.stage, "complete");
  assert.equal(League.completion(f.state).week6, true);
  assert.deepEqual(reviewed.poll.ballot, first.poll.editions[0].ballot);
  for(const entry of reviewed.gameDay.history) {
    const markup=renderGameDay(entry.round===11?lab:reviewed);
    for (const g of entry.score.games) {
      const card = markup.split('data-season-game="'+g.id+'"')[1]?.split('</section>')[0];
      assert.ok(card,"A saved final must link to its own box score");
      const lines = [...card.matchAll(/class="gd-team-final[^"]*">.*?<strong>([^<]+).*?<b>(\d+)<\/b>/gs)];
      assert.deepEqual(lines.map(m=>[m[1].trim(),Number(m[2])]),["away","home"].map(side=>[
        reviewed.poll.teams.find(t=>t.id===g[side+'Id']).name,g[side+'Score']
      ]));
    }
  }
  const coach = change=>f.apply({type:"coach",change});
  require("./fixtures/coach.cjs").historicalStart({league:f.view(),state:f.state},starterIds);
  for(let index=0; index< 8; index++) {
    const call = League.projectCoach(f.state,f.view()).game.pending;
    coach({stage:"call",step:"choose",index,optionId:call.options[index % call.options.length].id});
  }
  coach({ stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
  coach({stage:"finish",step:"finish"});
  const review=f.read();
  assert.match(renderCoach(review.coach),/c7-consequence/);
  assert.equal(review.poll.completedGames,10);
  coach({stage:"review",step:"review",defend:0,reconsider:2});
  report(f,8);
  assert.ok(League.completion(f.state).week8);
  const all = f.read();
  assert.deepEqual(all.season.games,original.games);
  assert.equal(renderOpeningFive(all,{}),renderOpeningFive(opening,{}));
  assert.ok(JSON.stringify(f.state).length < 479988);
  const frozen = JSON.stringify([f.state.boardReports,f.state.poll,f.state.coach,f.state.season.decision]);
  f.apply({type:"playingTime",decision:{...f.plan,adjustment:"less"},confirm:true});
  assert.equal(JSON.stringify([f.state.boardReports,f.state.poll,f.state.coach,f.state.season.decision]),frozen);
  const reset = Reset.resetFrom(f.state,f.org,"week1").league;
  assert.equal(reset.generatorVersion,4);
  assert.deepEqual(reset.portraitAssignments,f.state.portraitAssignments);
  assert.equal(League.project(reset,f.org).discretionary.available,true);
  assert.equal(reset.season,undefined);
});

test("legacy expanded roster · a newly signed punter takes the specialist slot and every recorded punt",()=>{
  const f=recruited("football","P");
  delete f.state.seasonProfileVersion;
  lineup(f,true);
  const season = f.read().season;
  const punters = season.players.filter(p=>p.position==="P");
  assert.equal(punters.length,2);
  for(const player of punters) {
    for(const log of player.logs) assert.equal(log.participated && log.stats.punts>0, player.id===f.extra.id);
  }
});

for (const role of ["K","P"]) test("new football season · both " + role + " specialists share recorded kicks",()=>{
  const f=recruited("football",role);
  lineup(f,true);
  const {season} = f.read();
  const specialists = season.players.filter(p=>p.position===role);
  assert.equal(specialists.length,2);
  assert.equal(specialists.find(p=>p.starter).id,f.extra.id);
  for (const player of specialists) {
    const observed = player.logs.filter(log=>log.participated);
    assert.ok(observed.length>=2);
    for (const {stats:s} of observed) {
      assert.ok(s.snaps>0);
      assert.equal(s.snaps,role==="P" ? s.punts : s.extraPointAttempts+s.fgAttempts);
    }
    for (const log of player.logs.filter(log=>!log.participated)) assert.ok(!log.stats?.snaps);
  }
  const pair=season.pairs.find(p=>p.starterId===f.extra.id);
  assert.ok(pair?.statisticIds.length);
  assert.equal(pair.reserveId,specialists.find(p=>!p.starter).id);
});
