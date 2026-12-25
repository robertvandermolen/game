// Nonplayable link and return tests use the actual markup and control handlers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ControllerElement } from "./fixtures/controller.mjs";
import { renderMeeting, bindMeeting } from "../site/assets/meeting.js";
import fixtures from "./fixtures/meetings.cjs";
const { ready, sports, save, pick, Data, League } = fixtures;

function rehearsal(meeting, ids, coach) {
  const view = { ids:{...ids}, dirty:true };
  const root = new ControllerElement({});
  const button = selector => root.querySelector(selector);
  let replayed;
  function render() {
    root.innerHTML = renderMeeting(meeting,view,{coach});
    button(".bm").isConnected = true;
    bindMeeting(root,meeting,view,{render,save:() => assert.fail("Unexpected save"),replay:source => replayed = source});
  }
  render();
  const report = Data.compose(meeting.brief.bank,ids,true);
  const tasks = report.panels.flatMap(p => p.prep);
  assert.equal(root.querySelectorAll("[data-bm-cue]").length,tasks.length);
  assert.ok(root.textContent.includes("Prepare for Your Meeting"));
  assert.ok(!button('[data-save-report="confirm"]').disabled);
  for (const [i,task] of tasks.entries()) {
    const selector = '[data-bm-cue="' + i + '"]';
    button(selector).trigger("click");
    assert.equal(view.cue,i);
    const reader = button(".bm-evidence");
    assert.ok(reader.textContent.includes(task.title));
    assert.ok(reader.textContent.includes(task.question));
    assert.ok(reader.textContent.includes(task.task));
    for (const t of task.tables) {
      assert.ok(reader.textContent.includes(t.title));
      assert.ok(t.rows.length);
    }
    assert.ok(reader.querySelector("table"));
    if (coach && task.replay) {
      assert.ok(coach.game.calls.some(c => c.eventIndex === task.replay.eventIndex));
      button("[data-bm-replay]").trigger("click");
      assert.deepEqual(replayed,task.replay);
    } else assert.ok(!button("[data-bm-replay]"));
    button("[data-bm-return]").trigger("click");
    assert.equal(root.ownerDocument.activeElement,button(selector));
    assert.deepEqual(view.ids,ids);
    assert.equal(view.dirty,true);
  }
  return tasks.length;
}
for (const sport of sports) test(sport+" · both private meetings, all preparation sources, exact replay and return",t => {
  const f = ready(sport,8);
  const initial = structuredClone(f.state);
  const coach = League.projectCoach(f.state, f.league);
  let links = 0;
  for (const week of [4,8]) {
    const {bank} = save(f,week);
    const meeting = {brief:{week,bank,draft:{choices:{}},confirmed:null}};
    const base = pick(bank);
    const seen = new Set();
    for (const g of bank.groups.filter(g => g.key !== "plan")) {
      for (const o of g.options) {
        const ids = {...base,[g.key]:o.id};
        ids.plan = Data.choices(bank,bank.groups.at(-1),ids)[0].id;
        delete ids.fan;
        ids.fan = Data.resolve(bank,ids).fans[0].id;
        const tasks = Data.compose(bank,ids,true).panels.flatMap(p => p.prep);
        const keys = tasks.map(cue => JSON.stringify(cue));
        if (keys.every(k => seen.has(k))) continue;
        keys.forEach(k => seen.add(k));
        links += rehearsal(meeting,ids,week === 8 ? coach : null);
      }
    }
    if (week === 8) links += rehearsal(meeting,base,null);
    const saved = save(f,week,base,true);
    const html = renderMeeting({brief:{week,...saved}},{},{completedWeeks:League.completion(f.state),readOnly:true});
    assert.match(html,new RegExp("WEEK "+week+" COMPLETE"));
    assert.match(html,/Prepare for Your Meeting/);
    assert.doesNotMatch(html,/data-save-report|data-bm-option/);
    if (week === 4) assert.doesNotMatch(JSON.stringify(bank),/\b(elo|standings|rankings|polls?|ballots?)\b/i);
  }
  for (const key of ["coach","season","poll","gameDay","week2"]) assert.deepEqual(f.state[key],initial[key]);
  assert.deepEqual(f.state.boardReports.meeting1,initial.boardReports.meeting1);
  assert.ok(JSON.stringify(f.state).length < 480000);
  t.diagnostic(links+" rehearsal links and return paths");
});
