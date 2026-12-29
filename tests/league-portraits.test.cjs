'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const League = require('../backend/apps_script/League.gs');
const { createFixtureLeague } = require('./fixtures/league.cjs');
const { fixture, sports, selection, at } = require('./fixtures/board.cjs');

function create(sport, sample = 0, version = 4) {
  const org = { sport, homeCity: 'Example', nickname: 'Wild Cats', logoId: 'mustangs',
    primaryColor: '#000000', secondaryColor: '#FFFFFF' };
  return { org, state: createFixtureLeague(League, { sport, organization: org, leagueId: 'fixture001',
    seed: 'fictional-portrait-seed-' + sample }, version) };
}

test('the nine independent backend pools can assign every approved runtime ID and no others', async () => {
  const { default: catalog } = await import('../site/assets/portraits/catalog.mjs');
  for (const sport of sports) {
    const observed = new Set();
    for (let sample = 0; sample < 24; sample++) {
      const { state } = create(sport, sample);
      for (const [id, face] of Object.entries(state.portraitAssignments)) {
        if (id.startsWith('o-')) assert.equal(face, null);
        else {
          assert.ok(face);
          observed.add(face);
        }
      }
    }
    assert.deepEqual(observed, new Set(Object.keys(catalog[sport])), sport);
  }
});

test('legacy backfill reserves even passed-over recruits, stays read-only and survives signing', () => {
  for (const sport of sports) {
    const { state, org } = create(sport, 0, 3);
    const faces = state.portraitAssignments;
    // Simulate a saved face that a fresh allocation would give to an earlier
    // player. Filling the first hole must respect this later reservation.
    const first = sport === 'womens-soccer' ? 'r-2' : 'r-1';
    const reserved = faces[first];
    faces['c-15'] = reserved;
    faces[first] = null;
    faces['c-1'] = null;
    const original = structuredClone(state);
    const view = League.project(state, org);
    const visible = [...view.roster, ...view.candidates];
    assert.equal(view.candidates.at(-1).portraitId, reserved);
    assert.ok(visible.every(p => p.portraitId));
    assert.equal(new Set(visible.map(p => p.portraitId)).size, visible.length);
    const candidate = view.candidates[0];
    const signed = League.apply(state, org, { type: 'sign', playerId: candidate.id, recordedAt: at });
    assert.deepEqual(state, original);
    for (const p of visible) {
      if (faces[p.id]) assert.equal(p.portraitId, faces[p.id]);
      assert.equal(signed.portraitAssignments[p.id], p.portraitId);
    }
    const current = League.project(JSON.parse(JSON.stringify(signed)), org);
    const player = current.roster.find(p => p.id === candidate.id);
    assert.equal(player.portraitId, candidate.portraitId);
    assert.equal(player.team.nickname, org.nickname);
    assert.notEqual(player.team.nickname, candidate.team.nickname);
    assert.notEqual(player.number, candidate.number);
    assert.deepEqual(current.recruitingHistory.map(entry => entry.player), view.recruitingHistory.map(entry => entry.player));
  }
});

test('older null assignments can be completed without changing saved Week 1–5 work or replaying games', () => {
  for (const sport of ['womens-soccer', 'softball', 'baseball']) {
    const { state, org, evidence } = fixture(sport);
    const report = League.apply(state, org, { type: 'boardReport', meetingId: 'meeting1',
      selection: selection(evidence), confirm: true, recordedAt: at });
    const open = League.apply(report, org, { type: 'pollAdvance', checkpoint: 'opening' });
    const poll = League.projectPoll(open, League.project(open, org));
    const order = poll.teams.map(team => team.id);
    const saved = League.apply(open, org, { type: 'ballot', order, confirm: true,
      evidenceId: poll.evidence.find(item => item.teamId === order[0]).id });
    for (const [id, face] of Object.entries(saved.portraitAssignments)) {
      if (sport !== 'womens-soccer' || face >= 'ws40') saved.portraitAssignments[id] = null;
    }
    const before = structuredClone(saved);
    const projected = League.project(saved, org);
    const normalized = League.validate(saved, org);
    assert.deepEqual(saved, before);
    assert.deepEqual({ ...normalized, portraitAssignments: before.portraitAssignments }, before);
    assert.deepEqual(League.project(normalized, org), projected);
    assert.deepEqual(League.projectPoll(normalized, projected), League.projectPoll(before, projected));
    assert.deepEqual(League.completion(normalized), {
      week1: true, week2: true, week3: true, week4: true, week5: true, week6: false, week7: false, week8: false, week9: false, week10: false, week11: false, week12: false, week13: false, week14: false, week15: false
    });
    for (const p of [...projected.roster, ...projected.recruitingHistory.map(entry => entry.player)]) {
      assert.ok(p.portraitId);
      assert.equal(p.portraitId, normalized.portraitAssignments[p.id]);
      if (before.portraitAssignments[p.id]) assert.equal(p.portraitId, before.portraitAssignments[p.id]);
    }
  }
});

test('validation rejects opponent photos, crossed baseball/soccer IDs and keeper mismatches', () => {
  for (const [sport, id, invalid] of [
    ['softball', 'o-1-1', 'sb51'], ['baseball', 'r-1', 'ms02'], ['mens-soccer', 'c-1', 'ba02'],
    ['womens-soccer', 'r-1', 'ws50'], ['womens-soccer', 'c-6', 'ws44']
  ]) {
    const { state, org } = create(sport);
    for (const key of Object.keys(state.portraitAssignments)) state.portraitAssignments[key] = null;
    state.portraitAssignments[id] = invalid;
    assert.throws(() => League.validate(state, org), error => error.leagueCode === 'VALIDATION');
  }
});
