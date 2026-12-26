// Pure historical fixtures. Exercise every ordering of the two reviewed calls
// without replaying a decision or acquiring a student or instructor account.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ready, sports, Data } = require('./fixtures/meetings.cjs');
const Development = require('../backend/apps_script/BoardDevelopment.gs');
const Season = require('../backend/apps_script/Season.gs');
const Rank = require('../site/assets/rankings.js');
const byId = (list, id) => list.find(item => item.id === id);
const side = (g, id) => g.boxScores.find(b => b.teamId === id);
const student = g => g.homeId === 'student' || g.awayId === 'student';

for (const sport of sports) test(sport + ' · Meeting 2 reads the right forecasts, periods and coaching choices', () => {
  const f = ready(sport, 8, { generatorVersion: sports.indexOf(sport) % 3 + 1 });
  const { state, league } = f;
  const past = Season.extendedHistory({ ...league, season: state.season }, state.poll.segments);
  const games = past.games.filter(student), final = games.at(-1);
  assert.equal(final.id, state.coach.gameId);
  const rival = league.opponents.find(t => t.id === final.awayId || t.id === final.homeId);
  assert.equal(Development.build({ ...state, coach: { ...state.coach, review: null } }, league), null);
  const [upset, locked] = state.gameDay.history;
  const counted = Rank.compare([locked.score]).totals;
  const before = JSON.stringify(state);
  for (const defend of [0,1,2]) for (const reconsider of [0,1,2]) {
    if (defend === reconsider) continue;
    const review = { defend, reconsider };
    const scenario = { ...state, coach: { ...state.coach, review } };
    const evidence = Development.build(scenario,league);
    const bank = { ...evidence, week:8, version:2, sportKey:sport, team:league.roster[0].team };
    Data.validate(bank, 8, sport);
    const encoded = JSON.stringify(evidence);
    assert.ok(encoded.length < 80000);
    assert.doesNotMatch(encoded, /(?:NaN|Infinity|undefined|https?:|Sycamore Index|"(?:user|leagueId|token|weights|seed|cursor|votes|tape|session|codeHash)":)/);
    assert.ok(!encoded.includes(state.seed));
    const [team,ranking,defensive,reconsidered,plan] = evidence.groups.map(g => g.options);
    assert.equal(evidence.sources.results.rows.length, games.length);
    assert.deepEqual(evidence.sources.results.rows.map(row => Number(row[1])), games.map(g => g.round * 7));
    const projected = byId(team,'scoring').panel.chart.series;
    for (const [index, matches] of [games.slice(0,5),games.slice(5)].entries()) {
      const forTeam = matches.reduce((n,g) => n + (g.homeId === 'student' ? g.homeScore : g.awayScore),0);
      const against = matches.reduce((n,g) => n + (g.homeId === 'student' ? g.awayScore : g.homeScore),0);
      assert.equal(projected[0].values[index], forTeam / matches.length);
      assert.equal(projected[1].values[index], against / matches.length);
      for (const row of team.filter(a => a.id.startsWith('production-'))) {
        const rate = row.id.slice('production-'.length);
        const total = key => matches.reduce((n,g) => n + side(g,'student').totals[key],0);
        const ratio = (key,den) => total(key) / total(den);
        const value = {
          'fgm:fga':ratio('fgm','fga')*100, 'threePm:threePa':ratio('threePm','threePa')*100,
          'goals:shots':ratio('goals','shots')*100, 'shotsOnTarget:shots':ratio('shotsOnTarget','shots')*100,
          'kills:attacks':ratio('kills','attacks')*100, 'hitting:attacks':(total('kills')-total('attackErrors'))/total('attacks'),
          'passCompletions:passAttempts':ratio('passCompletions','passAttempts')*100, 'passYards:passAttempts':ratio('passYards','passAttempts'),
          battingAverage:ratio('hits','ab'), whip:(total('hitsAllowed') + total('walksAllowed'))*3/total('outs')
        }[rate];
        assert.ok(Math.abs(row.panel.chart.series[0].values[index] - value) < 1e-8, rate);
      }
    }
    assert.ok(byId(ranking,'upset').panel.prep[0].tables.includes('edition' + upset.before.pollNumber));
    assert.equal(byId(ranking,'votes'), undefined);
    assert.match(evidence.sources.edition4.title, /Our vote carried from edition 1/);
    assert.doesNotMatch(encoded, /updated ballots|How our ballot changed/);
    const formulaRows = Rank.rank(locked.before,locked.formula);
    assert.deepEqual(byId(ranking,'systems').panel.tables[0].rows.map(row => row.slice(1).map(Number)),
      formulaRows.map(r => [state.poll.editions[0].ballot.order.indexOf(r.teamId) + 1, r.pollRank, r.eloRank, r.rank]));
    assert.match(evidence.sources.picks11.title, /no locked system/);
    for (const g of locked.score.games) {
      const story = byId(ranking,'picks-' + g.id);
      assert.ok(story.panel.caption.includes(g.awayScore + '–' + g.homeScore));
      assert.ok(story.panel.prep[0].tables.includes('edition' + locked.before.pollNumber));
      assert.deepEqual(story.panel.tables[0].rows.map(row => +row[3]), [g.awayId,g.homeId].map(id =>
        Rank.rank(locked.before,locked.formula).find(row => row.teamId === id).rank));
    }
    for (const story of ranking) {
      const links = story.panel.prep.flatMap(c => c.tables);
      assert.ok(links.includes('picks12') && links.includes('formula'));
      if (story.id === 'weight') assert.match(story.panel.subtitle,/hypothetical/);
    }
    const accuracy = byId(ranking,'accuracy');
    if (!counted.poll.attempts) assert.equal(accuracy, undefined);
    else assert.deepEqual(accuracy.panel.chart.series[0].values, [counted.poll.correct,counted.elo.correct,counted.custom.correct]);
    for (const [key, options] of [['defend',defensive],['reconsider',reconsidered]]) {
      const call = state.coach.game.calls[review[key]], chosen = byId(call.options,call.selection);
      for (const {panel} of options) {
        assert.deepEqual(panel.prep[0].replay, {gameId:state.coach.gameId,eventIndex:call.eventIndex});
        assert.ok(panel.title.includes(chosen.label));
        assert.ok(panel.subtitle.includes(call.event.scoreBefore.join('–')));
        assert.ok(panel.caption.includes(call.outcome));
        assert.equal(evidence.sources[key+'Facts'].rows.length, call.options.length);
        assert.equal(evidence.sources[key+'Risks'].rows.length, call.options.flatMap(o => o.branches).length);
      }
      if (key === 'defend') {
        const forecast = byId(options,'forecast').panel.chart;
        assert.deepEqual(forecast.series[0].values, call.options.map(o => o.win * 100));
        if (/soccer$/.test(sport)) assert.deepEqual(forecast.series[1].values, call.options.map(o => o.draw * 100));
      } else {
        for (const item of options) {
          const d = item.panel.diagram;
          assert.equal(d.selection.play, chosen.play);
          assert.deepEqual(d.event.active,call.event.active);
          assert.equal(d.home, state.coach.game.home);
          for (const [side, players] of d.event.active.entries()) for (const id of players) {
            assert.equal(byId(d.players[side], id).number, byId(side ? rival.roster : league.roster,id).number);
          }
          const eligible = plan.filter(p => p.dependsOn === item.id);
          assert.ok(eligible.some(p => p.angle === 'retain'));
          assert.ok(eligible.some(p => p.angle.startsWith('change-')));
        }
      }
    }
  }
  assert.equal(JSON.stringify(state), before);
});

test('soccer · tied ranks, a draw, one eligible game and a single weighted factor', t => {
  const { fixture, selection, at } = require('./fixtures/board.cjs');
  const League = require('../backend/apps_script/League.gs');
  const Poll = require('../backend/apps_script/Poll.gs');
  const Day = require('../backend/apps_script/GameDay.gs');
  const Coach = require('../backend/apps_script/Coach.gs');
  const f = fixture('womens-soccer',{generatorVersion:3,seed:'fictional-tied-ranks-60'});
  const {league,org} = f;
  const state = League.apply(f.state,org,{type:'boardReport',meetingId:'meeting1',
    selection:selection(f.evidence),recordedAt:at,confirm:true});
  const world = {...league,season:state.season};
  const opening = Poll.advance(world,null,'opening');
  state.poll = Poll.save(world,opening,opening.teamIds,'student:record',true);
  const apply = (stage,step,args={}) => Day.apply(world,state,{stage,step,...args});
  apply('prepare','prepare');
  const before = Day.project(world,state.poll,state.gameDay), u = before.predictions[0], starterIds = before.starterIds;
  const upsetId = u.picks.poll === u.homeId ? u.awayId : u.homeId;
  apply('first','simulate',{starterIds,upsetId});
  const formula = {...Rank.defaults(league.sportKey),name:'Test System',winPct:100,margin:0,elo:0,sos:0};
  apply('lab','lock',{formula});
  apply('second','simulate',{starterIds});
  require('./fixtures/coach.cjs').historicalStart({league,state},starterIds);
  for (let index=0;index< 8;index++) {
    Coach.apply(world,state,{stage:'call',step:'choose',index,optionId:state.coach.game.pending.options[0].id});
  }
  Coach.apply(world,state,{ stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
  Coach.apply(world,state,{stage:'finish',step:'finish'});
  Coach.apply(world,state,{stage:'review',step:'review',defend:1,reconsider:2});
  const original = League.validate(state,org);
  const zero = original.gameDay.history[1].score.games.find(g => !g.picks.custom && !g.winnerId);
  assert.ok(zero);
  const bank = Development.build(original,league);
  const ranking = bank.groups[1].options;
  const tied = byId(ranking,'picks-' + zero.id);
  assert.match(tied.panel.title,/draw/);
  assert.match(tied.panel.subtitle,/No pick/);
  assert.match(tied.panel.caption,/Elo draw chance/);
  assert.match(tied.panel.caption,/Tied ranks/);
  assert.match(byId(ranking,'accuracy').panel.subtitle,/1 of 2/);
  assert.equal(byId(ranking,'weight'),undefined);
  const future = structuredClone(original);
  future.poll.segments.push({throughRound:14,games:[]});
  future.poll.editions.push({number:6,round:14});
  assert.deepEqual(Development.build(future,league),bank);
  // Simulate a partial historical box. Never turn missing chances into a
  // zero or silently drop one game or player from a pooled comparison.
  const partial = Season.extendedHistory(world,state.poll.segments);
  const final = partial.games.find(g => g.id === original.coach.gameId);
  side(final,'student').players.find(p => p.participated && p.position === 'FWD').stats.shots = null;
  t.mock.method(Season, 'extendedHistory', () => partial);
  const limited = Development.build(original,league);
  assert.equal(limited.groups[0].options.some(o => o.id.startsWith('production-')),false);
  assert.ok(byId(limited.groups[0].options,'scoring'));
});
