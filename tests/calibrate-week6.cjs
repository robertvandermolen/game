'use strict';
// Offline, fictional league measurements. No network, interactive game or student data.
// Run this file from either source revision with node tests/calibrate-week6.cjs [n] [sport].
const assert = require('node:assert/strict');
const League = require('../backend/apps_script/League.gs');
const Week = require('../backend/apps_script/Week2.gs');
const Season = require('../backend/apps_script/Season.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const Day = require('../backend/apps_script/GameDay.gs');
const Rank = require('../site/assets/rankings.js');
const sports = ['mens-basketball', 'womens-basketball', 'mens-soccer', 'womens-soccer',
  'mens-volleyball', 'womens-volleyball', 'football', 'baseball', 'softball'];
const at = '2026-12-21T12:00:00Z';
const keys = ['winPct', 'margin', 'sos', 'elo'];
const row = (rows,id) => rows.find(r => r.teamId === id);
function random(seed) {
  let n = 333;
  for (const c of seed) n = (Math.imul(n,33) + c.charCodeAt()) >>> 0;
  return () => (n = (Math.imul(1664525,n) + 1013904223) >>> 0) / 4294967296;
}
function sample(values,r) {
  assert.ok(values.length);
  return values[Math.floor(r() * values.length)];
}
function shuffle(values,r) {
  const out = values.slice();
  for (let i=out.length-1;i;i--) {
    const j = Math.floor(r() * (i+1));
    [out[i],out[j]] = [out[j],out[i]];
  }
  return out;
}
function worldFor(sport,index,legacy = false) {
  const seed = 'fictional-ranking-study-' + sport + '-' + index;
  const org = { sport, homeCity:'Twin Oaks', nickname:'Foxes', logoId:'foxes', primaryColor:'#103D60', secondaryColor:'#FAB646' };
  const r = random(seed);
  let state = League.create({ sport, seed, organization:org, leagueId:'ranking-study' });
  if (legacy) delete state.seasonProfileVersion;
  let view = League.project(state,org);
  while (!view.complete) {
    const eligible = view.candidates.filter(p => p.recruitable);
    const order = [(a,b) => a.salary-b.salary, (a,b) => b.salary-a.salary, (a,b) => b.stats.gp-a.stats.gp][index%5];
    const player = order ? eligible.sort(order)[0] : sample(eligible,r);
    state = League.apply(state,org,{ type:'sign', playerId:player.id, recordedAt:at });
    view = League.project(state,org);
  }
  const rates = Week.catalog(sport), decisions = [];
  for (const slot of shuffle(Week.lineupConfig(sport).slots,r)) {
    const available = shuffle(view.roster.filter(p => slot.positions.includes(p.position)),r);
    const starter = available.find(p => !decisions.some(d => d.starterId === p.id));
    const alt = available.find(p => p !== starter);
    if (!starter || !alt) continue;
    const rate = rates.find(k => k.positions.includes(starter.position) &&
      [starter,alt].every(p => Week.calculate(p,k).value !== null));
    if (rate) decisions.push({ slotId:slot.id, starterId:starter.id, alternativeId:alt.id, rateId:rate.id });
    if (decisions.length === 3) break;
  }
  state = League.apply(state,org,{ type:'lineup', decisions, confirm:true, recordedAt:at });
  view = League.project(state,org);
  const season = Season.start(view,seed + '|season|1',state.seasonProfileVersion);
  const pair = sample(Season.project(season,view,true).pairs,r);
  view.season = Season.applyDecision(season,view,{starterId:pair.starterId,reserveId:pair.reserveId,
    statisticId:pair.statisticIds[0], adjustment:['more','less','same'][index%3], confirm:true, recordedAt:at});
  return view;
}
function management(world,ids,r) {
  const used = new Set(ids);
  return ids.map(id => {
    const position = world.roster.find(p => p.id === id).position;
    const reserves = world.roster.filter(p => p.position === position && !used.has(p.id));
    if (!reserves.length || r() < 0.6) return id;
    const reserve = sample(reserves,r);
    used.add(reserve.id);
    return reserve.id;
  });
}
function run(sport,index) {
  const world = worldFor(sport,index), r = random(world.season.seed + '|management');
  const opening = Poll.advance(world,null,'opening');
  const view = Season.scoreHistory(world,opening.segments);
  const table = Poll.standings(view.teams,view.games,sport);
  switch(Math.floor(index/5)%5) {
    case 1: table.sort((a,b) => (b.for-b.against)/b.played-(a.for-a.against)/a.played); break;
    case 2: table.sort((a,b) => (b.winPct+b.sos.value)-(a.winPct+a.sos.value)); break;
    case 3: table.sort((a,b) => (b.qow.value || 0)-(a.qow.value || 0)); break;
    case 4: table.splice(0,table.length,...shuffle(table,r)); break;
  }
  const ballot = table.map(t => t.teamId);
  const next = { poll:Poll.save(world,opening,ballot,ballot[0]+':record',true) };
  if (index % 2) Day.apply(world,next,{stage:'prepare', step:'prepare'});
  else next.poll = Poll.advance(world,next.poll,'nightOff');
  const day = Day.project(world,next.poll,next.gameDay);
  const options = day.predictions.flatMap(p => [p.homeId,p.awayId].filter(id =>
    [p.picks.poll,p.picks.elo].some(fav => fav && fav !== id)));
  const action = { stage:'first', step:'simulate', upsetId:sample(options,r),
    starterIds:index%3 ? day.starterIds : management(world,day.starterIds,r) };
  const alternate = { ...next, gameDay:structuredClone(next.gameDay) };
  Day.apply(world,next,action);
  Day.apply(world,alternate,{...action,upsetId:options.find(id => id !== action.upsetId)});
  assert.deepEqual(next.poll.segments.at(-1),alternate.poll.segments.at(-1),
    'The personal upset selection must not influence a game');
  const formula = { ...Rank.defaults(sport), name:'River Index', [sample(keys,r)]:Math.round(50*r()) };
  Day.apply(world,next,{stage:'lab', step:'lock', formula});
  Day.apply(world,next,{stage:'second', step:'simulate',
    starterIds:index%2 ? management(world,action.starterIds,r) : action.starterIds});
  Day.validate(world,next.poll,next.gameDay);
  Poll.validate(next.poll,world);
  const [first,last] = next.gameDay.history;
  const final = Season.scoreHistory(world,next.poll.segments);
  return {first,last,games:final.games};
}
function compareScores(ranks,a,b) {
  return Math.sign(row(ranks,b).rank-row(ranks,a).rank);
}
function sensitivity(snap,upcoming) {
  const defaults = Rank.defaults(snap.sportKey), ranks = Rank.rank(snap,defaults);
  const pairs = ranks.flatMap((a,i) => ranks.slice(i+1).map(b => [a.teamId,b.teamId]));
  const fixtures = upcoming.map(g => [g.homeId,g.awayId]);
  const one = step => keys.flatMap(k => [-step,step].filter(delta => defaults[k]+delta >= 0)
    .map(delta => Rank.rank(snap,{...defaults,[k]:defaults[k]+delta})));
  const alternative = keys.flatMap(k => [55,70].map(weight => Rank.rank(snap,
    {...defaults,...Object.fromEntries(keys.map(key => [key,key === k ? weight : (100-weight)/3]))})));
  const flipped = ([a,b],options) => {
    const signs = new Set([ranks,...options].map(list => compareScores(list,a,b)));
    return signs.has(1) && signs.has(-1);
  };
  const changed = (pair,options) => compareScores(ranks,...pair) !== 0 && flipped(pair,options);
  const output = { alternative:fixtures.some(pair => flipped(pair,alternative)),
    hypothetical:pairs.some(pair => flipped(pair,alternative)),
    conflict:pairs.some(([a,b]) => {
      const differences = keys.map(k => row(ranks,a).normalized[k] - row(ranks,b).normalized[k]);
      return Math.max(...differences) >= 20 && Math.min(...differences) <= -20;
    }) };
  for (const delta of [10,20,25]) {
    const options = one(delta);
    output['ranking'+delta] = pairs.some(pair => changed(pair,options));
    output['prediction'+delta] = fixtures.some(pair => changed(pair,options));
  }
  // Also compare both versions using the same effective percentage change,
  // independent of their different initial raw weights or slider step sizes.
  // 9/(9+3*17) and 21/(21+3*13) give exact 15% and 35% shares.
  const tenPoints = keys.flatMap(k => [[9,17],[21,13]].map(([weight,other]) => Rank.rank(snap,
    {...defaults,...Object.fromEntries(keys.map(key => [key,key === k ? weight : other]))})));
  output.tenPoints = fixtures.some(pair => changed(pair,tenPoints));
  const extremes = keys.flatMap(k => [0,100].map(value => Rank.rank(snap,{...defaults,[k]:value})));
  output.noExtreme = !fixtures.some(pair => changed(pair,extremes));
  const variedCap = [1,Rank.limits(snap.sportKey).max].map(cap => Rank.rank(snap,{...defaults,cap}));
  output.cap = pairs.some(pair => changed(pair,variedCap));
  output.dead = !output.hypothetical && !output.cap && !output.ranking25;
  output.scenarioE = upcoming.some(g => disagreement(g) && flipped([g.homeId,g.awayId],alternative));
  output.scenarioF = pairs.some(pair => pair.includes('student') && flipped(pair,alternative));
  const moderate = one(10);
  output.scenarioH = pairs.some(([a,b]) => Math.abs(row(ranks,a).score-row(ranks,b).score) <= 5 && flipped([a,b],moderate));
  return output;
}
function disagreement(g) {return !!(g.picks.elo && g.picks.poll && g.picks.elo !== g.picks.poll);}
function upset(g,key) {return !!(g.winnerId && g.picks[key] && g.winnerId !== g.picks[key]);}
function observe(sport,index) {
  const {first,last,games} = run(sport,index);
  const early = first.score.games, late = last.score.games, all = [...early,...late];
  const snap = last.before, records = snap.teams;
  const rows = games.filter(g => g.round <= 11).flatMap(g => [[g.homeId,g.awayId,g.homeScore-g.awayScore],
    [g.awayId,g.homeId,g.awayScore-g.homeScore]]);
  const list = id => rows.filter(([team]) => team === id);
  const family = sport.replace(/^(womens|mens)-/,'');
  const [narrow,large,high] = {basketball:[5,15,125], soccer:[1,3,7], volleyball:[1,3,3],
    football:[7,21,70], baseball:[1,5,20], softball:[1,5,20]}[family];
  const scores = games.flatMap(g => [g.homeScore,g.awayScore]);
  const winner = early.find(g => g.winnerId === first.upsetId);
  const independent = {
    ...sensitivity(snap,late),
    scenarioA:records.some(a => a.winPct >= 0.6 && records.some(b => b.winPct < a.winPct && b.sos-a.sos >= 0.025)),
    scenarioB:records.some(a => a.winPct > 0.5 && a.margins.filter(m => m > 0 && m <= narrow).length >= 2 &&
      a.margins.some(m => m <= -large)),
    scenarioC:records.some(a => list(a.teamId).filter(([,b,m]) => row(records,b).winPct < 0.5 && m >= large).length >= 2 &&
      list(a.teamId).some(([,b,m]) => row(records,b).winPct > 0.5 && m < 0)),
    scenarioD:records.some(a => a.winPct <= 0.5 && list(a.teamId).some(([,b,m]) =>
      row(records,b).winPct >= 0.625 && m > 0)),
    scenarioG:early.some(g => upset(g,'elo') && (row(first.before.teams,g.winnerId).eloRank === row(first.after.teams,g.winnerId).eloRank ||
      row(first.after.teams,g.winnerId).eloRank > row(first.after.teams,g.picks.elo).eloRank)),
    selected:!!winner, disagreement:all.some(disagreement), firstDisagreement:early.some(disagreement),
    finalDisagreement:late.some(disagreement), firstElo:early.some(g => upset(g,'elo')),
    firstPoll:early.some(g => upset(g,'poll')), firstBoth:early.some(g => upset(g,'elo') && upset(g,'poll')),
    firstEither:early.some(g => upset(g,'elo') || upset(g,'poll')),
    elo:early.filter(g => upset(g,'elo')).length/2, poll:early.filter(g => upset(g,'poll')).length/2,
    both:early.filter(g => upset(g,'elo') && upset(g,'poll')).length/2,
    split:all.filter(disagreement).length/4,
    bothRoundsPoll:all.filter(g => upset(g,'poll')).length/4,
    bothRoundsConsensus:all.filter(g => upset(g,'poll') && upset(g,'elo')).length/4,
    bothRoundsEloTies:all.filter(g => !g.picks.elo).length/4,
    brier:all.reduce((sum,g) => {
      const actual = g.winnerId ? Number(g.homeId === g.winnerId) : 0.5;
      return sum + (actual-g.expected)**2;
    },0)/4,
    evenBrier:all.reduce((sum,g) => sum + (g.winnerId ? 0.25 : 0),0)/4,
    eloForecast:all.reduce((n,g) => n+Math.min(g.homeWin,g.awayWin),0)/4,
    eloObserved:all.filter(g => upset(g,'elo')).length/4,
    drawForecast:all.reduce((n,g) => n+g.draw,0)/4, drawObserved:all.filter(g => !g.winnerId).length/4,
    high:scores.filter(score => score > high).length/48,
    score:scores.reduce((n,s) => n+s,0)/48, max:Math.max(...scores), min:Math.min(...scores)
  };
  return independent;
}
function measure(sport,n) {
  const samples = Array.from({length:n},(_,i) => observe(sport,i));
  const result = {sport,n};
  for (const k of Object.keys(samples[0])) {
    const values = samples.map(x => Number(x[k]));
    result[k] = ['max','min'].includes(k) ? Math[k](...values) :
      +(values.reduce((a,b) => a+b,0)/n*(k === 'score' ? 1 : 100)).toFixed(2);
  }
  return result;
}
if (require.main === module) {
  const n = Number(process.argv[2] || 100);
  for (const sport of sports.filter(s => !process.argv[3] || process.argv[3] === s)) console.log(JSON.stringify(measure(sport,n)));
}
module.exports = { worldFor, run, measure, sports };
