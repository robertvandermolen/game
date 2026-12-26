// Fictional, offline snapshots exercise old dates with and without a vote.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { renderPoll } from "../site/assets/poll.js";
import { validatePoll, validateGameDay, validateSeason } from "../site/assets/api.js";
const require = createRequire(import.meta.url);
const { legacy } = require("./fixtures/legacy-poll.cjs");
const { save, pick, Data, League } = require("./fixtures/meetings.cjs");
const Reset = require("../backend/apps_script/WeekReset.gs");
const reject = e => e.leagueCode === "VALIDATION";

for (const status of ["locked","results","reviewed","draft","confirmed"]) {
  test("Legacy round 12 · " + status + " · no repeated games, review or new student ballot", () => {
    const f = legacy("womens-soccer", status), { org, league } = f;
    const raw = f.state, original = structuredClone(raw);
    const normalized = League.validate(raw,org);
    assert.deepEqual(raw,original,"validation is read only");
    assert.deepEqual(League.validate(raw,org),normalized);
    assert.deepEqual(League.validate(normalized,org),normalized);
    assert.deepEqual(normalized.gameDay,raw.gameDay);
    assert.deepEqual(normalized.poll.segments,raw.poll.segments);
    assert.deepEqual(normalized.poll.editions.slice(0,raw.poll.editions.length),raw.poll.editions);
    const starterIds = raw.gameDay.starterIds;
    if (status === "locked") {
      assert.equal(League.completion(normalized).week6,false);
      f.state = League.apply(raw,org,{type:"gameDay",change:{stage:"second",step:"simulate",starterIds}});
      assert.equal(f.state.gameDay.version,2);
      assert.deepEqual(f.state.gameDay.history[1].predictions,raw.gameDay.locked.predictions);
    } else {
      assert.equal(League.completion(raw).week6,true);
      f.state = normalized;
    }
    const { poll, gameDay } = f.state;
    assert.equal(League.completion(f.state).week6,true);
    const submitted = status === "confirmed";
    if (submitted) assert.deepEqual(f.state,original,"a published second vote is immutable");
    assert.deepEqual(poll.ballot,submitted ? original.poll.ballot : original.poll.editions[0].ballot);
    assert.deepEqual(poll.legacyDraft,status === "draft" ? original.poll.ballot : undefined);
    assert.deepEqual(poll.editions.at(-1).votes[0].order, poll.ballot.order);
    const published = validatePoll(League.projectPoll(f.state,league),league.sportKey,validateSeason(League.seasonRules().project(f.state.season,league)));
    assert.equal(published.editions.at(-1).carriedFrom,submitted ? undefined : 1);
    assert.equal("legacyDraft" in published,false);
    const day = validateGameDay(League.projectGameDay(f.state,league),published,league.roster);
    assert.equal(day.stage,"complete");
    assert.deepEqual(day.history,gameDay.history);
    const page = renderPoll({poll:published,gameDay:day},{tab:"official"});
    assert.doesNotMatch(page,/data-save-ballot|data-poll-review|next ballot/);
    assert.match(page,/\d+–\d+(?:–\d+)?: [\d(].* ÷ /);
    assert.doesNotMatch(page,/\d+–\d+(?:–\d+)? · [\d(].* ÷ /);
    if (submitted) assert.doesNotMatch(page,/Carried from Poll/);
    else assert.match(page,/Carried from Poll 1/);
    if (status === "draft") {
      const bad = structuredClone(f.state);
      bad.poll.legacyDraft.evidence.detail += " altered";
      assert.throws(() => League.validate(bad,org),reject);
    }
    const bad = structuredClone(f.state);
    bad.gameDay.history.at(-1).predictions[0].picks.custom = "fake";
    assert.throws(() => League.validate(bad,org),reject);
    const reset = Reset.resetFrom(f.state,org,"week6").league;
    assert.equal(reset.poll.schemaVersion,1);
    assert.equal(reset.poll.checkpoint,"opening");
    assert.equal(reset.poll.legacyDraft,undefined);
    assert.deepEqual(reset.poll.ballot,raw.poll.editions[0].ballot);
    const before = structuredClone(f.state);
    const coach = change => {f.state = League.apply(f.state,org,{type:"coach",change});};
    require("./fixtures/coach.cjs").historicalStart(f,starterIds);
    for(let index=0;index< 8;index++) {
      const optionId=f.state.coach.game.pending.options[0].id;
      coach({stage:"call",step:"choose",index,optionId});
    }
    coach({ stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
    coach({stage:"finish",step:"finish"});
    coach({stage:"review",step:"review",defend:0,reconsider:1});
    assert.equal(League.completion(f.state).week7,true);
    assert.deepEqual(Reset.resetFrom(f.state,org,"week7").league,before);
    const next = League.projectPoll(f.state,league);
    assert.equal(next.editions.at(-1).carriedFrom,submitted ? 4 : 1);
    assert.deepEqual(next.ballot,poll.ballot);
    const {bank}=save(f,8);
    const rankings=bank.groups.find(g=>g.key==="ranking").options;
    assert.equal(rankings.some(r=>r.id==="votes"),submitted);
    assert.ok(rankings.some(r=>r.id==="systems"));
    assert.match(bank.sources.edition1.title,/\d+–\d+(?:–\d+)?: /);
    const choices={...pick(bank),ranking:submitted?"votes":"systems",fan:"ranking"};
    // A started report keeps its own source wording. Simulate pre-change
    // evidence titles, check presentation, and preserve the exact saved title.
    const savedBank = f.state.boardReports.meeting2.bank;
    savedBank.sources.edition1.title = savedBank.sources.edition1.title.replace(": "," · ");
    const frozen=structuredClone(savedBank);
    const done=save(f,8,choices,true);
    assert.deepEqual(done.bank,frozen);
    assert.deepEqual(League.validate(f.state,org),f.state);
    const report=Data.compose(done.bank,choices,true);
    const first=report.panels[1].prep.flatMap(p=>p.tables).find(t=>t.title.startsWith("Coaches Poll 1 "));
    assert.match(first.title,/\d+–\d+(?:–\d+)?: /);
    assert.deepEqual(done.bank,frozen);
    assert.equal(League.completion(f.state).week8,true);
  });
}
