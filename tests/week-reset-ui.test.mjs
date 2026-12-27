import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createAdminSession, accountTargets } from '../site/assets/admin-api.js';
import { escapeText } from '../site/assets/athletic-type.js';

const source = (await fs.readFile(new URL('../site/assets/admin.js', import.meta.url), 'utf8')).replace(/^import .+;\n/gm, '');
const bootstrap = source.lastIndexOf('\nif (!isAdminLocation(location.href))');
const account = { gameId: 'league-007', accountVersion: 8, recordVersion: 42, teamName: 'Fictional City Foxes', sport: 'football', status: 'active' };
const catalog = [
  { key: 'week1', label: 'Week 1 · Recruiting', available: true },
  { key: 'week2', label: 'Week 2 · Overrated?', available: true },
  { key: 'week3', label: 'Week 3 · Boom or Bust?', available: true },
  { key: 'week4', label: 'Week 4 · The Board Meeting', available: true },
  { key: 'week5', label: 'Week 5', available: false, reason: 'Not implemented' },
];
function plan(week = 'week2') {
  return { week, label: 'Week ' + week.slice(4), confirmation: 'RESET WEEK ' + week.slice(4), canReset: true, hasChanges: true,
    affectedWeeks: [{ key: 'week2', label: 'Week 2', summary: 'Three lineup choices and confirmation will be cleared.' }, { key: 'week3', label: 'Week 3', summary: 'Five games, published news and the coaching decision will be cleared.' }, { key: 'week4', label: 'Week 4', summary: 'Board Meeting 1 draft and confirmation will be cleared.' }],
    preserved: ['Access code and team identity', 'Week 1 recruiting', 'Class unlocks and account overrides'] };
}
function fixture({ response = { plan: plan() }, chosen = 'week2' } = {}) {
  const calls = [], dialogs = [], removed = [], root = { innerHTML: '' }, choice = { value: chosen };
  const detail = { account: structuredClone(account), record: { organization: null, league: null }, weekReset: { catalog: structuredClone(catalog) } };
  const context = vm.createContext({ structuredClone, console, Date, URL, setTimeout, clearTimeout, SPORT_IDS: [], accountTargets, esc: escapeText, createAssetLoader: () => () => {},
    document: { getElementById: id => id === 'admin-app' ? root : id === 'week-reset-choice' ? choice : null }, fixtureDetail: detail, dialogs, removed, calls,
    respond: async (action, fields) => {
      calls.push({ action, fields: structuredClone(fields) });
      if (action === 'admin.accounts.resetWeekPreview') return structuredClone(response);
      if (action === 'admin.accounts.resetWeek') return { accounts: [{ ...account, accountVersion: 9, recordVersion: 43 }] };
      if (action === 'admin.accounts.detail') return { ...structuredClone(detail), account: { ...account, accountVersion: 9, recordVersion: 43 } };
      throw Error('Unexpected fixture request ' + action);
    } });
  vm.runInContext(source.slice(0, bootstrap) + `
    session={authenticated:true,hasPending:false,call:respond}; detail=fixtureDetail; inspectedGameId=fixtureDetail.account.gameId; section='account';
    render=()=>{}; studentPreview=()=>'<main>READ ONLY STUDENT PREVIEW</main>';
    dialogForm=(...args)=>{dialogs.push(args);return {close:()=>removed.push('closed'),remove:()=>removed.push('removed')};};
    globalThis.showReset=()=>weekResetPanel(detail);
    globalThis.showAccount=()=>accountDetail();
    globalThis.reviewReset=()=>reviewWeekReset(fixtureDetail.account.gameId);
    globalThis.setPreview=value=>{preview=value;};
    globalThis.setPending=value=>{session.hasPending=value;};
    globalThis.changeRevision=()=>{detail.account.accountVersion++;};
    globalThis.reloadDetails=()=>applySectionData('account',fixtureDetail);
    globalThis.failRead=()=>readFailure(Error('Fixture read failure'));
    globalThis.feedback=()=>({notice,noticeError});
  `, context);
  return { context, calls, dialogs, removed, detail, choice };
}

test('instructor week reset uses only the authoritative catalog and never appears in View as Student', () => {
  const f = fixture(), html = f.context.showReset();
  assert.match(html, /Reset a week/); assert.match(html, /data-reset-week="league-007" disabled/);
  assert.match(html, /<option value="week4">Week 4 · The Board Meeting/);
  assert.match(html, /<option value="week5" disabled>/); assert.doesNotMatch(html, /week6/);
  assert.match(html, /verified private backup/);
  f.context.setPreview(true);
  assert.equal(f.context.showAccount(), '<main>READ ONLY STUDENT PREVIEW</main>');
  assert.deepEqual(f.calls, []);
  f.detail.weekReset.catalog.push({ key: 'week10', label: 'Future implemented assignment', available: true });
  assert.match(f.context.showReset(), /value="week10">Future implemented assignment/);
  delete f.detail.weekReset;
  assert.equal(f.context.showReset(), '', 'older backends cannot enable an unsupported reset');
});

test('review reads an exact reset plan before the separate explicit confirmation writes one frozen account', async () => {
  const f = fixture(), before = structuredClone(f.detail);
  await f.context.reviewReset();
  assert.deepEqual(f.calls, [{ action: 'admin.accounts.resetWeekPreview', fields: { target: { gameId: 'league-007', expectedVersion: 8, expectedRecordVersion: 42 }, week: 'week2' } }]);
  assert.deepEqual(f.detail, before, 'preview leaves saved projections unchanged');
  assert.equal(f.dialogs.length, 1);
  const [heading, content, submit, confirm, options] = f.dialogs[0];
  assert.match(heading, /Week 2/); assert.match(content, /Fictional City Foxes/); assert.match(content, /league-007/);
  assert.match(content, /Five games, published news and the coaching decision/);
  assert.match(content, /Board Meeting 1 draft and confirmation/);
  assert.match(content, /Access code and team identity/); assert.match(content, /create and verify a private backup/);
  assert.equal(submit, 'Reset Week 2'); assert.equal(options.expected, 'RESET WEEK 2'); assert.equal(options.destructive, true);
  options.validate(); await confirm(new Map([['confirmation', 'RESET WEEK 2']]));
  assert.deepEqual(f.calls[1], { action: 'admin.accounts.resetWeek', fields: { target: { gameId: 'league-007', expectedVersion: 8, expectedRecordVersion: 42 }, week: 'week2', confirmation: 'RESET WEEK 2' } });
  assert.equal(f.calls[2].action, 'admin.accounts.detail', 'confirmed reset refreshes the account instead of retaining stale progress');
});

test('week reset refuses unavailable weeks, pending saves and read-only preview without issuing requests', async () => {
  const f = fixture();
  f.choice.value = 'week5'; await f.context.reviewReset();
  assert.deepEqual(f.calls, []); assert.match(f.context.feedback().notice, /Choose a recorded week/);
  f.choice.value = 'week2'; f.context.setPending(true); await f.context.reviewReset();
  f.context.setPending(false); f.context.setPreview(true); await f.context.reviewReset();
  assert.deepEqual(f.calls, []); assert.equal(f.dialogs.length, 0);
});

test('changed account revisions invalidate confirmation and detail reloads or errors close the reset review', async () => {
  const f = fixture(); await f.context.reviewReset(); f.context.changeRevision();
  assert.throws(() => f.dialogs[0][4].validate(), /changed after the preview/);
  assert.equal(f.calls.length, 1, 'a stale review never submits a write');
  f.context.reloadDetails(); assert.deepEqual(f.removed, ['closed', 'removed']);
  const g = fixture(); await g.context.reviewReset(); g.context.failRead();
  assert.deepEqual(g.removed, ['closed', 'removed']); assert.equal(g.calls.length, 1);
});

test('no-change or refused plans and mismatched previews never produce a reset confirmation', async () => {
  for (const value of [{ ...plan(), hasChanges: false, reason: 'No recorded work in this week.' }, { ...plan(), canReset: false, reason: 'A later handler is unavailable.' }, { ...plan(), week: 'week3' }]) {
    const f = fixture({ response: { plan: value } }); await f.context.reviewReset();
    assert.equal(f.calls.length, 1); assert.equal(f.dialogs.length, 0);
    assert.match(f.context.feedback().notice, /No recorded|unavailable|could not be verified/);
  }
});

test('instructor reset transport treats preview as read-only and preserves an uncertain reset request for exact retry', async () => {
  const requests = []; let failWrite = true, now = Date.parse('2027-01-01T12:00:00Z');
  const session = createAdminSession('fixture', { now: () => now, transport: {
    makeRequest: (action, fields = {}) => ({ apiVersion: 1, requestId: 'request-' + requests.length, action, ...fields }),
    send: async request => {
      requests.push(structuredClone(request));
      if (request.action === 'admin.auth.finish') return { sessionToken: 'S'.repeat(43), expiresAt: new Date(now + 600000).toISOString() };
      if (request.action === 'admin.accounts.resetWeekPreview') return { plan: plan() };
      if (request.action === 'admin.accounts.resetWeek' && failWrite) { failWrite = false; throw Object.assign(Error('Lost fixture response'), { code: 'TRANSPORT' }); }
      return { accounts: [] };
    } } });
  await session.googleFinish({});
  const fields = { target: { gameId: 'league-007', expectedVersion: 8, expectedRecordVersion: 42 }, week: 'week2' };
  await session.call('admin.accounts.resetWeekPreview', fields); assert.equal(session.hasPending, false);
  await assert.rejects(session.call('admin.accounts.resetWeek', { ...fields, confirmation: 'RESET WEEK 2' }), { code: 'TRANSPORT' });
  const pending = structuredClone(requests.at(-1)); assert.equal(session.hasPending, true);
  await assert.rejects(session.call('admin.accounts.resetWeek', { ...fields, week: 'week1' }), { code: 'PENDING' });
  await session.retry(); assert.deepEqual(requests.at(-1), pending); assert.equal(session.hasPending, false);
  assert.equal(Object.hasOwn(pending, 'adminToken'), false); assert.equal(pending.sessionToken, 'S'.repeat(43));
});
