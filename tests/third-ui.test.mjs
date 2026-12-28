// Exercise every offered graph and unique rehearsal table using the
// nonplayable controller fixture. No credentials, application or server.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {ControllerElement} from "./fixtures/controller.mjs";
import {renderMeeting,bindMeeting} from "../site/assets/meeting.js";
import {scaleFor} from "../site/assets/board-brief-layout.js";
import {ready,sports} from "./fixtures/third.cjs";
import {Board,Data,pick} from "./fixtures/meetings.cjs";

const models=["PracticeModel","StrategyModel","TicketModel"].every(name=>existsSync(
  new URL("../.local/deployment/"+name+".gs",import.meta.url)));
for (const sport of sports) test(sport+" · meeting 3 selects every exhibit and opens every source", {skip:!models}, t=>{
  const {state,league}=ready(sport);
  const meeting=Board.project(state,league,null,{boardThird:true}).meeting3;
  const {bank}=meeting.brief, view={}, root=new ControllerElement({});
  const find=selector=>root.querySelector(selector);
  function render() {
    root.innerHTML=renderMeeting(meeting,view,{canVisit:()=>true});
    find(".bm").isConnected=true;
    bindMeeting(root,meeting,view,{render,save:()=>assert.fail("Unexpected save")});
  }
  render();
  assert.deepEqual(view.ids,{});
  assert.ok(!find("[data-bm-start]"));
  assert.ok(find('[data-save-report="confirm"]').disabled);
  const visited=new Set(),ids=pick(bank);
  let graphs=0;
  for (const [step,g] of bank.groups.slice(0,5).entries()) {
    view.ids={...ids,fan:g.key};
    view.step=step;
    render();
    assert.equal(root.querySelectorAll("[data-bm-option]").length,g.options.length);
    for (const [index,item] of g.options.entries()) {
      const b=find('[data-bm-option="'+index+'"]');
      assert.ok(b.querySelector("svg"));
      const changed=view.ids[g.key]!==item.id;
      b.trigger("click");
      assert.equal(view.ids[g.key],item.id);
      if (changed) assert.equal(view.ids.fan,undefined);
      const chart=item.panel.chart, {lo,hi}=scaleFor(chart);
      assert.ok(lo<hi);
      if (chart.type!=="line") assert.ok(lo<=0 && hi>=0);
      for (const s of chart.series) assert.ok(s.values.every(v=>v===null||v>=lo && v<=hi));
      const report=Data.compose(bank,view.ids,false);
      assert.deepEqual(report.panels[step].chart,chart);
      graphs++;
      const before={...view.ids};
      for (const [i,cue] of report.panels.flatMap(p=>p.prep).entries()) {
        const key=JSON.stringify([cue.page,cue.title,cue.tables]);
        if (visited.has(key)) continue;
        visited.add(key);
        const s='[data-bm-cue="'+i+'"]';
        find(s).trigger("click");
        const text=find(".bm-evidence").textContent;
        for (const table of cue.tables) assert.ok(text.includes(table.title),table.title);
        assert.doesNotMatch(text,/NaN|undefined|Infinity|Be ready for a follow-up/);
        find("[data-bm-return]").trigger("click");
        assert.deepEqual(view.ids,before);
        assert.equal(root.ownerDocument.activeElement,find(s));
      }
    }
  }
  const html=renderMeeting({brief:{...meeting.brief,confirmed:{choices:ids}}},{},
    {completedWeeks:{week12:true},readOnly:true,canVisit:()=>true});
  assert.match(html,/WEEK 12 COMPLETE/);
  assert.match(html,/Download PowerPoint/);
  assert.doesNotMatch(html,/data-save-report|data-bm-visit|data-bm-option|Start Week|NaN|undefined/);
  t.diagnostic(graphs+" graphs and "+visited.size+" evidence views");
});
