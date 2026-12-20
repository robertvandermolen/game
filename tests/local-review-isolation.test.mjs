import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, lstat, link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Copy only executable sources into a temporary workspace. No test reads the
// repository's actual .local directory, starts a listening server, or uses APIs.
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const blockedListen = 'SM400_TEST_LISTEN_WAS_ATTEMPTED';
const beforeListen = 'data:text/javascript,' + encodeURIComponent(
  `import http from 'node:http'; http.Server.prototype.listen = function () { process.stderr.write('${blockedListen}'); process.exit(97); };`
);
const syntheticCode = 'A'.repeat(43);
const validStore = () => ({
  localReviewOnly: true,
  adminToken: 'Z'.repeat(43),
  featureState: null,
  rows: [{
    gameId: 'league-811', codeHash: createHash('sha256').update(syntheticCode).digest('hex'),
    enabled: true, rowIndex: 2,
    state: { sport: null, version: 0, updatedAt: '2026-12-19T00:00:00.000Z', receipts: [] },
  }],
  codes: [{ gameId: 'league-811', variant: 'fresh-onboarding', accessCode: syntheticCode }],
});

async function workspace(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'sm400-review-isolation-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'tools'));
  await mkdir(path.join(root, 'backend', 'apps_script'), { recursive: true });
  await copyFile(path.join(repository, 'tools', 'local-review.mjs'), path.join(root, 'tools', 'local-review.mjs'));
  for (const file of ['League.gs', 'Core.gs']) {
    await copyFile(path.join(repository, 'backend', 'apps_script', file), path.join(root, 'backend', 'apps_script', file));
  }
  return root;
}

function rejectedBeforeListen(root, expectedError) {
  const child = spawnSync(process.execPath, ['--import', beforeListen, path.join(root, 'tools', 'local-review.mjs'), 'serve'], {
    cwd: root, encoding: 'utf8', timeout: 4000, maxBuffer: 128 * 1024,
    env: { ...process.env, SM400_REVIEW_PORT: '0' },
  });
  assert.equal(child.error, undefined, `Child must exit within four seconds: ${child.error?.message}`);
  assert.equal(child.signal, null, 'Child must reject the fixture without a timeout or signal');
  assert.equal(child.status, 1, `Expected validation failure before listen. stderr: ${child.stderr}`);
  assert.equal(child.stderr.includes(blockedListen), false, 'The server must reject the store before trying to listen');
  assert.equal(child.stdout.includes('Isolated local review:'), false);
  assert.match(child.stderr, expectedError);
}

async function snapshot(filename) {
  return { contents: await readFile(filename), mode: (await lstat(filename)).mode & 0o777 };
}
async function unchanged(filename, before) {
  assert.deepEqual(await readFile(filename), before.contents, 'A protected marker must not be overwritten');
  assert.equal((await lstat(filename)).mode & 0o777, before.mode, 'A protected marker must not be chmodded through a link');
}

for (const target of ['.local', '.local/recruiting-review', '.local/recruiting-review/store.json', '.local/recruiting-review/access-codes.csv']) {
  test(`local review rejects a symbolic link at ${target} without touching its target`, async t => {
    const root = await workspace(t);
    const markers = path.join(root, 'markers');
    await mkdir(markers);
    const markerState = path.join(markers, 'store.json');
    const markerCodes = path.join(markers, 'access-codes.csv');
    await writeFile(markerState, JSON.stringify(validStore()), { mode: 0o640 });
    await writeFile(markerCodes, 'synthetic marker CSV must remain unchanged\n', { mode: 0o640 });
    const beforeState = await snapshot(markerState);
    const beforeCodes = await snapshot(markerCodes);
    const linked = path.join(root, target);
    if (target === '.local') {
      await symlink(markers, linked, 'dir');
    } else if (target === '.local/recruiting-review') {
      await mkdir(path.join(root, '.local'));
      await symlink(markers, linked, 'dir');
    } else {
      await mkdir(path.dirname(linked), { recursive: true });
      if (target.endsWith('access-codes.csv')) {
        await writeFile(path.join(path.dirname(linked), 'store.json'), JSON.stringify(validStore()), { mode: 0o600 });
      }
      await symlink(target.endsWith('store.json') ? markerState : markerCodes, linked, 'file');
    }
    rejectedBeforeListen(root, target.endsWith('.json') || target.endsWith('.csv') ? /ordinary unlinked private files/ : /real private folders/);
    assert.equal((await lstat(linked)).isSymbolicLink(), true, 'A rejected link must remain unchanged');
    await unchanged(markerState, beforeState);
    await unchanged(markerCodes, beforeCodes);
    assert.deepEqual((await readdir(markers)).sort(), ['access-codes.csv', 'store.json']);
  });
}

for (const filename of ['store.json', 'access-codes.csv']) {
  test(`local review rejects a multiply-linked ${filename} before reading or replacing it`, async t => {
    const root = await workspace(t);
    const directory = path.join(root, '.local', 'recruiting-review');
    await mkdir(directory, { recursive: true });
    const marker = path.join(root, 'hard-link-marker');
    await writeFile(marker, filename === 'store.json' ? JSON.stringify(validStore()) : 'synthetic CSV marker\n', { mode: 0o640 });
    const before = await snapshot(marker);
    await link(marker, path.join(directory, filename));
    if (filename === 'access-codes.csv') await writeFile(path.join(directory, 'store.json'), JSON.stringify(validStore()), { mode: 0o600 });
    rejectedBeforeListen(root, /ordinary unlinked private files/);
    await unchanged(marker, before);
    assert.equal((await lstat(marker)).nlink, 2, 'A rejected hard link must not be replaced');
  });
}

for (const [description, contents] of [
  ['invalid JSON', '{"localReviewOnly":true,"rows":'],
  ['valid JSON without the isolated-store marker', JSON.stringify({ ...validStore(), localReviewOnly: false })],
  ['a corrupt marked store', JSON.stringify({ ...validStore(), rows: 'corrupt' })],
  ['an invalid saved Core record', JSON.stringify({ ...validStore(), rows: validStore().rows.map(row => ({ ...row, state: { ...row.state, version: -1 } })) })],
  ['invalid instructor feature settings', JSON.stringify({ ...validStore(), featureState: { featureVersion: 0, features: { traditionalScouting: false, teamStats: false, advancedAnalytics: false, gameLog: false }, receipts: [] } })],
  ['a mismatched local code mapping', JSON.stringify({ ...validStore(), rows: validStore().rows.map(row => ({ ...row, codeHash: '0'.repeat(64) })) })],
]) {
  test(`local review fails closed for ${description} and preserves its existing files`, async t => {
    const root = await workspace(t);
    const directory = path.join(root, '.local', 'recruiting-review');
    await mkdir(directory, { recursive: true });
    const state = path.join(directory, 'store.json');
    const codes = path.join(directory, 'access-codes.csv');
    await writeFile(state, contents, { mode: 0o600 });
    await writeFile(codes, 'existing synthetic code list must remain unchanged\n', { mode: 0o600 });
    const beforeState = await snapshot(state);
    const beforeCodes = await snapshot(codes);
    rejectedBeforeListen(root, /(?:SyntaxError|isolated review store|invalid|corrupt|schema|mapping)/i);
    await unchanged(state, beforeState);
    await unchanged(codes, beforeCodes);
    assert.deepEqual((await readdir(directory)).sort(), ['access-codes.csv', 'store.json'], 'Rejection must not leave replacement or temporary files');
  });
}
