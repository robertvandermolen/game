// Nonplayable recorded finals, a mocked session and the production controller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { posted, practice, schedule, sports } from './fixtures/film.cjs';
import { League, Board, save, pick, Data } from './fixtures/meetings.cjs';
import { controllerHarness, click } from './fixtures/controller.mjs';
import { validateCoach } from '../site/assets/api.js';
import { nextStep } from '../site/assets/next-step.js';

const require = createRequire(import.meta.url);
const Reset = require('../backend/apps_script/WeekReset.gs');
const Film = require('../backend/apps_script/FilmRoom.gs');
const invalid = { code: 'VALIDATION' };
const read = f => validateCoach(League.projectCoach(f.state, f.league), f.org.sport, f.league.roster);
const send = (f, change) => League.apply(f.state, f.org, {type:'coach', change});
function record(f) {
  const completedWeeks = League.completion(f.state);
  const currentWeek = completedWeeks.week7 ? 'week8' : 'week7';
  const enabled = {week7:true, week8:completedWeeks.week7};
  return { version:2, organization:f.org, sport:f.org.sport, gameId:'league-001',
    features:{coach:true, boardFollowUp:true},
    progression:{completedWeeks, currentWeek, unlockedWeeks:enabled, availableWeeks:enabled},
    league:{...f.league, coach:read(f), boardReports:Board.project(f.state,f.league,null,{boardFollowUp:true})} };
}

test('Film Room · unreviewed legacy final is read-only, saved once, older board remains frozen', () => {
  const f = posted('baseball');
  delete f.state.coach.film;
  delete f.state.coach.game.syncId;
  const old = structuredClone(f.state);
  const c = read(f);
  assert.equal(c.stage,'review');
  assert.equal(c.film.clips.length,3);
  assert.deepEqual(read(f),c);
  assert.deepEqual(f.state,old);
  const action = practice(c.film);
  f.state=send(f,action);
  assert.equal(read(f).review.clipId,action.clipId);
  assert.deepEqual(f.state.coach.game,old.coach.game);
  assert.throws(()=>send(f,action),invalid);
  f.state = old;
  f.state.coach.review = {defend:0,reconsider:1};
  const {bank} = save(f,8);
  const draft = save(f,8,pick(bank));
  assert.equal(draft.bank.variant,undefined);
  assert.deepEqual(League.validate(f.state,f.org).boardReports.meeting2,draft);
  assert.ok(!read(f).film);
  assert.throws(()=>send(f,action),invalid);
});

test('Film Room · no extra selection after posting, no practice input can overwrite evidence', () => {
  const original=Film.select;
  let passes=0;
  Film.select=(...args)=>{passes++;return original(...args);};
  try {
    const f=posted('womens-volleyball');
    assert.equal(passes,1);
    const c=read(f), action=practice(c.film), before=structuredClone(f.state);
    assert.match(nextStep(record(f)).task.description,/30 minutes/);
    for (const override of [{gameId:'other'}, {recording:'stale'}, {version:'film-v2'}, {clipId:'unknown'},
      {emphasisId:c.film.clips[1].emphases[0].id}, {owner:'student'}, {minutes:15}, {score:[0,0]}, {chance:1},
      {selector:2}, {clips:[]}, {anchor:0}]) assert.throws(()=>send(f,{...action,...override}),invalid);
    assert.deepEqual(f.state,before);
    for (const edit of [x=>x.owner='unknown', x=>x.start=x.anchor+1, x=>x.anchor=-1, x=>x.action='wrong',
      x=>x.score[0]++, x=>x.emphases.pop(), x=>x.outcome='wrong', x=>x.phase='wrong']) {
      const modified=structuredClone(c);
      edit(modified.film.clips[0]);
      assert.throws(()=>validateCoach(modified,f.org.sport,f.league.roster),{code:'TRANSPORT'});
      const tampered=structuredClone(before);
      edit(tampered.coach.film.clips[0]);
      assert.throws(()=>League.validate(tampered,f.org),invalid);
    }
    schedule(f);
    assert.equal(passes,1);
    assert.equal(read(f).review.minutes,30);
    assert.deepEqual(f.state.coach.game,before.coach.game);
    const prior=structuredClone(f.state);
    const {bank}=save(f,8);
    save(f,8,pick(bank),true);
    assert.deepEqual(Reset.resetFrom(f.state,f.org,'week8').league,prior);
    const reset=Reset.resetFrom(f.state,f.org,'week7').league;
    assert.ok(!reset.coach && !reset.boardReports.meeting2);
    assert.throws(()=>send({...f,state:reset},action),invalid);
    assert.equal(passes,1);
    const next=posted('womens-volleyball');
    assert.notEqual(read(next).film.recording,c.film.recording);
    assert.throws(()=>send(next,action),invalid);
  } finally { Film.select=original; }
});

test('no verified clips or team totals preserves the posted final without awarding completion',()=>{
  const original=Film.select;
  Film.select=()=>[];
  try {
    const f=posted('football');
    const c=read(f);
    assert.equal(c.stage,'review');
    assert.equal(c.game.finished,true);
    assert.deepEqual(c.film.clips,[]);
    assert.equal(League.completion(f.state).week7,false);
    assert.throws(()=>send(f,practice(c.film,{id:'totals',emphases:[{id:'invented'}]})),invalid);
    assert.deepEqual(read(f),c);
  } finally { Film.select=original; }
});

for (const sport of sports) test(sport+' · replay staff anchors from Prepare and return to the same draft',async()=>{
  const f=posted(sport);
  const staff=f.state.coach.film.clips.filter(c=>c.owner==='staff');
  assert.ok(staff.length>=1);
  schedule(f,staff[0]);
  const {bank}=save(f,8), ids=pick(bank);
  save(f,8,ids);
  const req=record(f);
  const env=controllerHarness(req,1280,{hash:'#/board-meeting-2',methods:{
    saveBoardReport(){assert.fail('Unexpected report save');},saveCoach(){assert.fail('Unexpected coaching save');}
  }});
  const cue=Data.compose(bank,ids,true).panels.flatMap(p=>p.prep).findIndex(p=>p.replay?.clipId===staff[0].id);
  assert.ok(cue>=0);
  const find=selector=>env.root.querySelector(selector);
  find(".bm").isConnected = true;
  click(env,find('[data-bm-cue="'+cue+'"]'));
  const prior=find('.bm-evidence').textContent;
  find(".bm").isConnected = true;
  click(env,find('[data-bm-replay]'));
  await Promise.resolve();
  assert.equal(env.location.hash,'#/coach');
  assert.equal(find('#fr-'+staff[0].id).hidden,false);
  click(env,find('[data-bm-back]'));
  assert.equal(env.location.hash,'#/board-meeting-2');
  assert.equal(find('.bm-evidence').textContent,prior);
  assert.deepEqual(env.session.record,req);
  env.controller.dispose();
});
