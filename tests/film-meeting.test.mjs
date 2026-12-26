// Fictitious completed recordings only. No browser game or transport.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ControllerElement } from "./fixtures/controller.mjs";
import { renderMeeting, bindMeeting } from "../site/assets/meeting.js";
import games from "./fixtures/film.cjs";
import meetings from "./fixtures/meetings.cjs";
const { posted, schedule, sports } = games;
const { League, Board, Data, save, pick } = meetings;

function rehearsal(brief, ids, coach) {
  const root = new ControllerElement({}), meeting = {brief};
  const view = {ids:{...ids}, dirty:true, step:2};
  const button = selector => root.querySelector(selector);
  let replayed;
  function render() {
    root.innerHTML = renderMeeting(meeting,view,{coach});
    button(".bm").isConnected = true;
    bindMeeting(root,meeting,view,{render,save:()=>assert.fail("Unexpected save"),replay:source=>replayed=source});
  }
  render();
  assert.ok(button(".bm-timeline"));
  assert.equal(button('[data-save-report="confirm"]').disabled,false);
  const report = Data.compose(brief.bank,ids,true);
  const cues = report.panels.flatMap(p => p.prep);
  for (const [i,cue] of cues.entries()) {
    if (!cue.replay) continue;
    const selector = '[data-bm-cue="' + i + '"]';
    button(selector).trigger("click");
    assert.equal(view.cue,i);
    assert.ok(root.textContent.includes(cue.task));
    assert.ok(root.textContent.includes(cue.question));
    if (coach) {
      button("[data-bm-replay]").trigger("click");
      assert.deepEqual(replayed,cue.replay);
      const clip=coach.review.clips.find(c=>c.id===replayed.clipId);
      assert.equal(coach.game.events[clip.anchor].callIndex,null);
      assert.deepEqual(replayed,{gameId:coach.gameId,start:clip.start,end:clip.end,eventIndex:clip.anchor,clipId:clip.id});
    } else assert.ok(!button("[data-bm-replay]"));
    button("[data-bm-return]").trigger("click");
    assert.equal(root.ownerDocument.activeElement,button(selector));
    assert.deepEqual(view.ids,ids);
    assert.equal(view.dirty,true);
  }
  button('[data-bm-step="3"]').trigger("click");
  assert.ok(root.textContent.includes(brief.bank.practice));
  button('[data-bm-option="1"]').trigger("click");
  assert.equal(view.ids.tradeoff,brief.bank.groups[3].options[1].id);
  assert.equal(view.ids.fan,undefined);
}

for (const [i,sport] of sports.entries()) test(sport+" · staff-only practice, competing clip, frozen evidence and rehearsal replay",()=>{
  const f=posted(sport,sport==="womens-basketball"?{seed:"film-room-staff-only-basketball-2"}:{});
  const {clips}=f.state.coach.film;
  assert.ok(clips.length===3 && clips.every(c=>c.owner==="staff"));
  const clip=clips[i%3];
  schedule(f,clip,i%2);
  const coach = League.projectCoach(f.state, f.league);
  const original=JSON.stringify(f.state.coach);
  const brief={week:8,...save(f,8)}, {bank}=brief;
  assert.equal(bank.variant,"film-v1");
  assert.match(bank.practice,/30 minutes/);
  assert.ok(bank.practice.includes(clip.emphases[i%2].label));
  assert.deepEqual(bank.groups.map(g=>g.key),["team","ranking","film","tradeoff"]);
  assert.deepEqual(bank.groups[3].options.map(o=>o.id),clips.filter(c=>c!==clip).map(c=>c.id));
  assert.equal(bank.timeline.marker,clip.anchor+1);
  assert.deepEqual(bank.timeline.win,[coach.win,...coach.game.events.map(e=>e.win)]);
  assert.deepEqual(bank.timeline.draw,/soccer$/.test(sport)?[coach.draw,...coach.game.events.map(e=>e.draw)]:null);
  assert.doesNotMatch(JSON.stringify(bank),/Sycamore Index|"tape"|"seed"|"syncId"|"recording"|"opening"|"syncNonce"/);
  const ids={...pick(bank),fan:"tradeoff"};
  assert.throws(()=>Data.resolve(bank,{...ids,tradeoff:clip.id},true));
  assert.throws(()=>Data.resolve(bank,{...ids,plan:"repeat"},true));
  rehearsal(brief,ids,coach);
  rehearsal(brief,ids,null);
  const draft=save(f,8,ids);
  assert.deepEqual(draft.bank,bank);
  const confirmed=save(f,8,ids,true);
  assert.deepEqual(confirmed.bank,bank);
  assert.equal(League.completion(f.state).week8,true);
  const reloaded=League.validate(f.state,f.org);
  const locked=Board.project(reloaded,f.league,null,{boardReports:false,boardFollowUp:true}).meeting2;
  assert.deepEqual(locked.brief.bank,bank);
  assert.deepEqual(locked.brief.confirmed.choices,ids);
  const report=Data.compose(bank,ids,true);
  const html=renderMeeting(locked,{}, {completedWeeks:League.completion(f.state),readOnly:true});
  assert.match(html,/WEEK 8 COMPLETE/);
  assert.doesNotMatch(html,/data-save-report|data-bm-option/);
  assert.equal(report.plan,bank.practice);
  assert.ok(report.fan.includes(clip.drill));
  assert.equal(JSON.stringify(f.state.coach),original);
});

test("Sparse film and totals support an alternate emphasis without another clip or invented replay",()=>{
  const source=posted("softball");
  for (const totals of [false,true]) {
    const f=structuredClone(source);
    if (totals) {
      // A previously posted, unreviewed game with surplus samples no
      // longer supports reconstruction. The box score is unaffected.
      delete f.state.coach.film;
      f.state.coach.game.tape[0].film.push(0);
      f.state.coach.film=League.projectCoach(f.state,f.league).film;
    } else f.state.coach.film.clips=f.state.coach.film.clips.slice(0,1);
    const [clip]=f.state.coach.film.clips;
    assert.equal(clip.origin==="totals",totals);
    schedule(f,clip,0);
    const {bank}=save(f,8), choices=pick(bank);
    assert.equal(bank.groups[3].options.length,2);
    const report=Data.compose(bank,choices,true);
    assert.ok(report.panels[3].subtitle.includes(clip.emphases[1].label));
    const alternative=Data.compose(bank,{...choices,tradeoff:bank.groups[3].options[1].id},true);
    assert.match(alternative.panels[3].subtitle,/Team totals/);
    assert.equal(alternative.panels[3].prep[0].replay,undefined);
    assert.equal(report.panels[3].prep[0].replay,undefined);
    assert.equal(report.panels[2].chart.marker===null,totals);
    if(totals) {
      assert.match(report.panels[2].subtitle,/Team totals/);
      assert.equal(report.panels[2].prep[0].replay,undefined);
    }
    save(f,8,choices,true);
    assert.equal(League.completion(League.validate(f.state,f.org)).week8,true);
  }
});
