// Pure render, event and playback checks on fictional records. No browser or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { coachFixture, sports, legacyStart } from './fixtures/coach.cjs';
import { validateRecord } from '../site/assets/api.js';
import { bindCoach, renderCoach, validPicks } from '../site/assets/coach.js';
import { samplePlay } from '../site/assets/coach-routes.js';
import { box, breakdown, clockAt, frameAt, likelihood, livePanel, moveCursor, percent,
  playbook, probabilityChart, totals, startCursor } from '../site/assets/coach-broadcast.js';
import { escapeText as esc } from '../site/assets/athletic-type.js';
import { parseManagementRoute, routeAllowed } from '../site/assets/management.js';
import { renderNavigation } from '../site/assets/navigation.js';
import { nextStep } from '../site/assets/next-step.js';

const require = createRequire(import.meta.url);
const League = require('../backend/apps_script/League.gs');
const Coach = require('../backend/apps_script/Coach.gs');
const scope = { LeagueCore: League, Week2Core: require('../backend/apps_script/Week2.gs') };
runInNewContext(readFileSync(new URL('../backend/apps_script/Core.gs', import.meta.url), 'utf8'), scope);
const Storage = scope.SportsStorage;
const route = parseManagementRoute('#/coach');
const count = (html, token) => html.split(token).length - 1;
const check = html => assert.doesNotMatch(html, /undefined|NaN|Infinity|\[object Object\]|<script|correct play|recommended play|best play/i);

function fixture(sport) {
  const source = coachFixture(sport);
  const { state, world, org } = source;
  const at = '2026-12-24T10:00:00.000Z';
  const organization = { ...org, creationStatus:'created', createdAt:at,
    organizationId:'10000000-0000-4000-8000-000000000001' };
  const row = { gameId:'league-001', state:{ league:state, sport, version:1, updatedAt:at, organization, receipts:[] } };
  function read(open = true) {
    // Earlier weeks may be relocked. Coaching must still have its own snapshot.
    const { features } = Storage.normalizeFeatures({ weeks:{ week1:false, week7:open } });
    return validateRecord(Storage.publicRecord(row, features));
  }
  function save(change) {
    if (change.step === "start") legacyStart(source,change.starterIds);
    else Coach.apply(world,state,change);
    row.state.version++;
    return read();
  }
  return { read, save };
}

function menu(record) {
  const { features, league, progression } = record;
  const allowed = (page,section) => routeAllowed({page,section}, features, league, progression);
  return renderNavigation(route,allowed,league,false);
}

function screen(record, stage, hint) {
  const c = record.league.coach, { completedWeeks } = record.progression;
  const before = JSON.stringify(record), step = nextStep(record);
  assert.equal(c.stage, stage);
  assert.equal(completedWeeks.week7, stage === 'complete');
  assert.equal(record.progression.availableWeeks.week8, false);
  assert.ok(routeAllowed(route,record.features,record.league,record.progression));
  if (stage === 'complete') {
    assert.deepEqual([step.status,step.latest,step.task], ['caught-up',7,null]);
    assert.match(menu(record), /Coaching Review/);
  } else {
    assert.deepEqual([step.week,step.status,step.task.page,step.task.focus],[7,'active','coach','coach']);
    assert.match(step.task.description,hint);
    assert.match(menu(record), /Coach Game/);
  }
  const html = renderCoach(c,{}, {completedWeeks});
  const inspector = renderCoach(c,{}, {completedWeeks,readOnly:true,inspect:true});
  for (const output of [html,inspector]) check(output);
  assert.match(inspector,/Read only/);
  assert.doesNotMatch(inspector,/data-coach-save|data-c7-pick/);
  assert.equal(html.includes('data-week-complete="7"'),stage === 'complete');
  if (c.game && stage !== 'complete') assert.match(html,/data-week-draft="7"/);
  assert.equal(JSON.stringify(record),before);
  return html;
}

// Isolate one change or click. This mock has no display, timers or transport.
function inputs(c, view, {readOnly=false,blocked=false}={}) {
  const changes = [], notice = {}, plan = {};
  function control(dataset, value) {
    const events = {};
    return { dataset,value,options:[],addEventListener(type,fn) { events[type] = fn; },
      click() { events.click?.(); }, change(next) { this.value = next; events.change?.(); } };
  }
  const slots = c.starterIds.map((id,i) => control({c7Slot:String(i)},id));
  const picks = ['defend','reconsider'].map(c7Pick => control({c7Pick}));
  const [draft,start,review] = ['draft','start','review'].map(coachSave => control({coachSave}));
  const area = {
    querySelector(s) {
      return ({ '[data-c7-plan]':plan, '[data-c7-note]':notice, '[data-c7-choice]':notice,
        '[data-coach-save="review"]':review })[s];
    },
    querySelectorAll(s) {
      return ({ '[data-c7-slot]':slots, '[data-c7-pick]':picks, '[data-coach-save]':[draft,start,review] })[s] || [];
    }
  };
  bindCoach({querySelector:() => area},c,view,() => {},{readOnly,blocked,save:action => changes.push(action)});
  return {changes,slots,picks,notice,plan,draft,start,review};
}

test('Week 7 navigation, catch-up and completion require the authorized progression facts', () => {
  const f = fixture('softball'), record = f.read(), {features,league,progression} = record;
  assert.equal(route.page,'coach');
  assert.equal(routeAllowed(route,{},league,progression),false);
  assert.equal(routeAllowed(route,features,league),false);
  assert.equal(routeAllowed(route,features,{...league,coach:undefined},progression),false);
  for (const n of [1,2,3,4,5,6]) {
    const early = structuredClone(progression);
    early.completedWeeks['week'+n] = false;
    early.currentWeek = 'week'+n;
    assert.equal(routeAllowed(route,features,league,early),false);
    const task = nextStep({...record,progression:early});
    assert.equal(task.laterWeek,7);
    assert.equal(task.task,null);
  }
  for (const section of ['availableWeeks','unlockedWeeks']) {
    const locked = structuredClone(progression);
    locked[section].week7 = false;
    assert.equal(routeAllowed(route,features,league,locked),false);
    assert.equal(nextStep({...record,progression:locked}).task,null);
  }
  const closed = f.read(false);
  assert.equal(closed.league.coach,undefined);
  assert.doesNotMatch(menu(closed),/data-route="coach"|Coach Game/);
  assert.deepEqual([nextStep(closed).latest,nextStep(closed).task],[6,null]);
  assert.throws(() => validateRecord({...record,features:{...features,coach:false}}));
});

function verifyCall(c,index) {
  const g = c.game, call = g.pending;
  assert.equal(index,g.calls.length);
  const before = JSON.stringify(c);
  const skip = moveCursor(g,{index:g.segmentStart,seconds:0},0,true);
  const normal = moveCursor(g,{index:g.segmentStart,seconds:0},3600);
  assert.deepEqual(skip,normal);
  assert.equal(skip.phase,'preview');
  assert.equal(skip.selection,undefined);
  assert.equal(skip.end,call.eventIndex);
  assert.equal(skip.final,false);
  assert.equal(skip.event.outcome,undefined);
  const html = playbook(c,call,null,false), risks = breakdown(c,call);
  check(html); check(risks);
  assert.ok(html.includes(esc(call.situation)) && html.includes(esc(call.metric)));
  assert.equal(count(html,'aria-pressed="false"'),call.options.length);
  assert.match(html,/data-coach-save="choose" disabled/);
  assert.doesNotMatch(risks,/Your call/);
  assert.equal(count(risks,'Expected win chance'),call.options.length);
  for (const option of call.options) {
    const cursor = {index:call.eventIndex,seconds:0,selected:option.id};
    const preview = moveCursor(g,cursor,86400);
    assert.equal(preview.phase,'preview');
    assert.equal(preview.selection,option);
    const active = playbook(c,call,option,false);
    assert.equal(count(active,'aria-pressed="true"'),1);
    assert.ok(active.includes(esc(option.description)) && active.includes(esc(percent(option.chance,0))));
    assert.doesNotMatch(active,/data-coach-save="choose" disabled/);
    assert.match(playbook(c,call,option,true),/data-coach-save="choose" disabled/);
    for (const b of option.branches) {
      assert.ok(risks.includes(esc(b.label)));
      assert.ok(risks.includes(esc(likelihood(c,b.win,b.draw))));
    }
  }
  assert.equal(JSON.stringify(c),before);
}

function verifyTransition(c,index,option) {
  const g = c.game, call = g.calls[index], cursor = {index:g.segmentStart,seconds:0};
  const wipe = frameAt(g,cursor);
  assert.equal(wipe.index,call.eventIndex);
  assert.equal(wipe.phase,'wipe');
  assert.equal(wipe.selection.id,option.id);
  // A substitution replaces a starter in the selected preview. Compare that
  // lineup with the first live frame, including actual player identities.
  const family = c.sportKey.replace(/^(mens|womens)-/,'');
  const preview = samplePlay(family,call.event,option,0), opening = samplePlay(family,wipe.event,null,0);
  const spots = frame => frame.players.map(({side,id,x,y,r}) => [side,id,x,y,r]);
  assert.deepEqual(spots(opening),spots(preview));
  assert.deepEqual(opening.ball,preview.ball);
  assert.equal(moveCursor(g,cursor,0.225).t,0.5);
  const live = moveCursor(g,cursor,0.225);
  assert.deepEqual([live.phase,live.t,live.end],['live',0,call.eventIndex]);
  const e = live.event, end = live.end, before = totals(c,end);
  const commentary = livePanel(c,end,0,before);
  check(commentary);
  assert.match(commentary,/Live coverage|Play-by-play/);
  assert.ok(commentary.includes(esc(e.description)));
  const chart = probabilityChart(c,end);
  assert.equal(count(chart,'<g transform='),index);
  assert.equal(chart.includes('Dashes show draws'),c.sportKey.endsWith('soccer'));
  const hold = moveCursor(g,cursor,0.9*e.seconds);
  assert.deepEqual([hold.phase,hold.end],['result',end+1]);
  assert.equal(clockAt(e,hold.t),e.clockEnd);
  const after = totals(c,end+1);
  for (const [side,id,deltas] of e.deltas) {
    for (const [key,n] of Object.entries(deltas)) {
      assert.equal(after[side].get(id)[key],(before[side].get(id)[key] || 0)+n);
    }
  }
  const result = livePanel(c,end,hold.t,after);
  assert.ok(result.includes(esc(call.outcome)));
  const updated = probabilityChart(c,end+1);
  assert.equal(count(updated,'<g transform='),index+1);
  assert.ok(updated.includes(esc(percent(call.afterWin))+' win'));
  assert.equal(count(box(c,end+1),'<tfoot>'),2);
  for (const html of [result,chart,updated,box(c,end+1)]) check(html);
}

for (const [i,sport] of sports.entries()) test(sport+' · legacy scouting, decisions, skipped and timed playback, final, review and replay', () => {
  const f = fixture(sport);
  let record = f.read(), c = record.league.coach;
  const scouting = screen(record,'pregame',/Scout/);
  assert.match(scouting,/Pregame scouting/);
  assert.equal(count(scouting,'data-c7-slot='),c.slots.length);
  assert.ok(scouting.includes(c.rankingName) && scouting.includes(likelihood(c,c.win,c.draw)));
  for (const t of c.teams) for (const text of [t.name,t.form,t.strength,t.weakness,'No. '+t.pollRank,'No. '+t.customRank]) {
    assert.ok(scouting.includes(esc(text)));
  }
  assert.match(scouting,/Confirmed plan active/);
  for (const mode of [{blocked:true},{readOnly:true}]) {
    const locked = inputs(c,{},mode);
    locked.start.click();
    assert.deepEqual(locked.changes,[]);
    assert.match(renderCoach(c,{},mode),/data-c7-slot="0" disabled/);
  }
  const view = {}, form = inputs(c,view);
  const slot = c.starterIds.indexOf(c.plan.starterId);
  form.slots[slot].change(c.plan.reserveId);
  assert.match(form.notice.textContent,/Unsaved/);
  assert.match(form.plan.textContent,/pauses/);
  assert.equal(form.changes.length,0);
  form.draft.click();
  record = f.save(form.changes[0]);
  c = record.league.coach;
  assert.equal(c.starterIds[slot],c.plan.reserveId);
  assert.match(screen(record,'pregame',/Scout/),/pauses/);
  const ready = inputs(c,{});
  ready.start.click();
  record = f.save(ready.changes[0]);
  for (let index=0; index<3; index++) {
    c = record.league.coach;
    const screenHtml = screen(record,'call',new RegExp('call '+(index+1)+' of 3'));
    assert.match(screenHtml,/ASPN Game Day/);
    assert.match(screenHtml,/Toggle full screen/);
    for (const action of ['pause','normal','fast','skip','chart','stats','chance','log']) {
      assert.ok(screenHtml.includes('data-c7-action="'+action+'"'));
    }
    verifyCall(c,index);
    assert.equal(frameAt(c.game,startCursor(c.game,{})).phase,'preview');
    const {options} = c.game.pending, option = options[(i+index)%options.length];
    record = f.save({stage:'call',step:'choose',index,optionId:option.id});
    verifyTransition(record.league.coach,index,option);
    const savedGame = record.league.coach.game;
    const automatic = startCursor(savedGame,{justCalled:true});
    assert.equal(automatic.index,savedGame.calls[index].eventIndex);
    assert.equal(moveCursor(savedGame,automatic,7).atEnd,true);
  }
  c = record.league.coach;
  assert.match(screen(record,'finish',/record the result/),/data-coach-save="finish"/);
  const g = c.game, end = g.events.length;
  const final = moveCursor(g,{index:g.segmentStart,seconds:0},0,true);
  assert.deepEqual([final.phase,final.final,final.end],['result',true,end]);
  assert.match(livePanel(c,end-1,1,totals(c,end)),/Final score/);
  const totalSeconds = g.events.reduce((sum,event) => sum+event.seconds,0)+0.45*g.calls.length;
  assert.ok(totalSeconds >= 600 && totalSeconds <= 900, 'normal playback fixture is 10–15 minutes');
  assert.deepEqual(moveCursor(g,{index:0,seconds:0},totalSeconds+1),final);
  record = f.save({stage:'finish',step:'finish'});
  c = record.league.coach;
  const review = screen(record,'review',/defend/);
  assert.equal(count(review,'data-c7-row='),g.calls.length);
  assert.equal(count(review,'data-c7-marker='),g.calls.length);
  assert.ok(review.includes(g.score.join(' – ')));
  assert.equal(review.includes('Draw chance'),sport.endsWith('soccer'));
  for (const [selectedCall,call] of g.calls.entries()) {
    const focused = renderCoach(c,{selectedCall});
    check(focused);
    assert.equal(count(focused,'c7-call-card'),1);
    const card = focused.split('c7-call-card')[1];
    assert.ok(card.includes(esc(call.outcome)));
    assert.equal(count(card,'Expected after your choice'),1);
    assert.equal(count(card,'After the actual play'),1);
    assert.equal(count(card,' · Your call'),1);
    assert.equal(count(card,'Expected win chance'),call.options.length);
    assert.ok(card.includes('data-c7-replay="' + call.eventIndex + '"'));
  }
  assert.match(review,/data-coach-save="review" disabled/);
  const choices = {}, form2 = inputs(c,choices);
  form2.picks[0].change('0');
  form2.picks[1].change('0');
  assert.equal(form2.review.disabled,true);
  assert.equal(validPicks(choices.picks,3),false);
  form2.picks[1].change('2');
  assert.equal(form2.review.disabled,false);
  assert.equal(form2.changes.length,0);
  form2.review.click();
  assert.deepEqual(form2.changes,[{stage:'review',step:'review',defend:0,reconsider:2}]);
  record = f.save(form2.changes[0]);
  const saved = screen(record,'complete');
  assert.match(saved,/Saved for Week 8/);
  assert.match(saved,/Defend call 1 · Reconsider call 3/);
  assert.doesNotMatch(saved,/data-coach-save|data-c7-pick/);
  assert.ok(saved.indexOf('data-week-complete="7"') < saved.indexOf('Coaching Review'));
  assert.equal(count(saved,'data-c7-replay='),2);
  assert.equal(count(saved,'data-c7-watch='),g.events.length);
  const replay = renderCoach(record.league.coach,{replay:g.calls[2].eventIndex});
  assert.match(replay,/Back to review/);
  assert.doesNotMatch(replay,/data-coach-save/);
  assert.deepEqual(f.read().league.coach.game,g);
  assert.equal(f.read(false).league.coach,undefined);
});
