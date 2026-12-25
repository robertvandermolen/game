'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ready, save, pick, League, Data, sports, at } = require('./fixtures/meetings.cjs');
const Season = require('../backend/apps_script/Season.gs');
const Opening = require('../backend/apps_script/BoardOpening.gs');
const Week2 = require('../backend/apps_script/Week2.gs');
const choices = (b, key) => b.groups.find(g => g.key === key).options;
const sum = a => a.reduce((t,n) => t + n,0);
const copy = data => JSON.parse(JSON.stringify(data));

function usePair(f, pair, id, legacy=false) {
  const decision = {starterId:pair.starterId, reserveId:pair.reserveId, statisticId:id,
    adjustment:'same', confirm:true, recordedAt:at};
  const season = Season.applyDecision({...f.state.season,decision:null},f.league,decision,legacy);
  return {...f.state,season};
}
function sample(f, state, view) {
  return Opening.build(state,f.league,f.evidence,view);
}

for (const sport of sports) test(sport + ' · only the five recorded games enter the Week 4 exhibits and focused views', () => {
  const f=ready(sport,4), opening=copy(f.state.season);
  const view=Season.project(opening,f.league,true);
  const {bank}=save(f,4);
  assert.deepEqual(opening,f.state.season);
  assert.ok(JSON.stringify(bank).length<100000);
  assert.doesNotMatch(JSON.stringify(bank),/undefined|NaN|Infinity|standings|ranking|ranked|\bElo\b|poll|week [5-9]|"seed"|"leagueId"|"accessCode"|"usageAdjustment"|"snapshot"|matchs\b/i);
  const team = choices(bank,'team'), investigation = choices(bank,'game');
  const chart = name => team.find(o => o.id===name).panel.chart;
  const games=view.games.filter(g=>[g.homeId,g.awayId].includes('student'));
  assert.equal(games.length,5);
  const scores=games.map(g=>g.homeId==='student'?[g.homeScore,g.awayScore]:[g.awayScore,g.homeScore]);
  const margins=scores.map(([u,t])=>u-t);
  assert.deepEqual(chart('scores').series.map(s=>s.values),[scores.map(s=>s[0]),scores.map(s=>s[1])]);
  assert.deepEqual(chart('margins').series[0].values,margins);
  assert.deepEqual(chart('running').series[0].values,margins.map((_,i)=>sum(margins.slice(0,i+1))));
  assert.deepEqual(bank.metrics.slice(1).map(m=>Number(m.value)),[sum(scores.map(s=>s[0])),sum(scores.map(s=>s[1])),sum(margins)]);
  assert.equal(bank.sources.schedule.rows.length,5);
  for (const [i,g] of games.entries()) {
    const id='g'+(i+1), meta=bank.sources[id];
    assert.ok(meta.title.includes(g.date));
    assert.equal(meta.rows.length,2);
    const opts=investigation.filter(o=>o.panel.prep[0].tables.includes(id) && o.panel.subtitle.includes(g.date));
    assert.ok(opts.length>0);
    for (const o of opts) {
      const p=o.panel, task=p.prep[0];
      assert.match(task.source,/Schedule → Previous games → Final · Box score/);
      assert.ok(task.task.includes(g.date));
      assert.ok(g.boxScores.find(b=>b.teamId==='student').players.some(r=>r.participated && task.task.includes(r.name)));
      assert.ok(p.tables[1].rows.length>0);
      if (g.details.lineScore || g.details.sets) {
        assert.ok(task.tables.includes(id+'line'));
        const [a,b]=bank.sources[id+'line'].rows;
        const actual=g.details.sets ? [0,1].map(j=>g.details.sets.map(s=>s[j])) :
          [g.details.lineScore.away,g.details.lineScore.home];
        for (const [j,row] of [a,b].entries()) {
          assert.deepEqual(row.slice(1,-1),actual[j].map(t=>t===null?'—':String(t)));
        }
      }
    }
  }
  const signs=choices(bank,'signing');
  for (const [i,r] of f.evidence.recruits.entries()) {
    const source=bank.sources['recruit'+i];
    assert.deepEqual(source.rows.map(row=>row[0]),[r.name,...r.alternatives.map(a=>a.name)]);
    assert.ok(signs.some(o=>o.id.startsWith(r.id+'-') && o.intro.includes(r.name)));
    for (const a of r.alternatives) {
      assert.ok(signs.some(o=>o.id===r.id+'-'+a.id && o.intro.includes(a.name)));
      assert.equal(r.position,a.position);
      assert.ok(a.cost<=r.cost+f.league.budget);
    }
  }
  for (const [i,d] of f.state.week2.decisions.entries()) {
    const source=bank.sources['slot'+i];
    assert.deepEqual(source.rows[0].slice(1),[d.starter.formula,d.alternative.formula]);
    const prior=choices(bank,'lineup').find(o=>o.id===d.slotId+'-prior-rate');
    assert.deepEqual(prior.panel.chart.series[0].values,[d.starter.value,d.alternative.value]);
    assert.deepEqual(prior.panel.portraits.map(p=>p.id),[d.starterId,d.alternativeId]);
    if (d.rateId==='era') assert.match(prior.panel.caption,sport==='softball'?/× 21 \/ pitching outs/:/× 27 \/ pitching outs/);
  }
  const ids=pick(bank);
  for (const g of bank.groups) for (const item of g.options) {
    const report=Data.compose(bank,{...ids,[g.key]:item.id,fan:item.fan ? g.key : 'game'},true);
    assert.equal(report.panels.length,4);
    assert.equal(report.panels.flatMap(p=>p.prep).length,5);
    for (const panel of report.panels) for (const cue of panel.prep) {
      assert.ok(cue.tables.length>0 && cue.tables.every(t=>t.rows.length>0 && t.rows.every(r=>r.length===t.headers.length)));
    }
    if (item.fan) assert.equal(report.fan,item.fan);
  }
  assert.ok(new Set(bank.groups.flatMap(g=>g.options.map(o=>o.angle))).size>=15);
});

test('every eligible position retains the Week 3 pair, valid denominators, nonappearances, SD and threshold direction',()=>{
  const roles = new Set();
  for (const sport of sports) {
    const f=ready(sport,4);
    const v=Season.project(f.state.season,f.league,true);
    for (const p of v.pairs.filter((p,i)=>i===v.pairs.findIndex(q=>q.position===p.position))) {
      roles.add(sport+':'+p.position);
      const id=p.statisticIds.find(s=>s==='rate:ops') || p.statisticIds[0];
      const state=usePair(f,p,id), b=sample(f,state,v), opts=choices(b,'usage');
      assert.ok(opts.length>=2);
      const pair=[p.starterId,p.reserveId].map(id=>v.players.find(x=>x.id===id));
      for (const o of opts) {
        const panel=o.panel, data=panel.chart.series;
        assert.deepEqual(panel.portraits.map(p=>p.name),pair.map(p=>p.name));
        assert.match(panel.subtitle,/keep the split/);
        const statId=o.id.replace(/^(game-rates|game-totals|consistency|threshold|pooled|without-\d|workload|opportunity-mix)-/,'');
        const s=v.statistics.find(s=>s.id===statId);
        assert.ok(s && s.positions.includes(p.position),o.id);
        const values=pair.map(a=>a.analyses[s.id]);
        if (o.angle.startsWith('game-')) {
          assert.deepEqual(data.map(x=>x.values),values.map(a=>a.values));
          for (let k=0;k<2;k++) for (const [i,log] of pair[k].logs.entries()) {
            if (!log.participated) assert.equal(data[k].values[i],null);
          }
        } else if (o.angle==='workload') {
          assert.deepEqual(data.map(x=>x.values),values.map(a=>a.opportunities));
        } else if (o.angle==='sensitivity' || o.angle==='pooled') {
          assert.deepEqual(data[0].values,values.map(a=>a.rate.value));
          if (o.angle==='sensitivity') {
            const omit=Number(o.id.split('-')[1])-1;
            const reduced=pair.map(a=>Season.analysis({...a,logs:a.logs.filter((_,i)=>i!==omit)},s,sport).rate);
            assert.deepEqual(data[1].values,reduced.map(a=>a.value));
            for (const calc of reduced) assert.ok(calc.denominator>0);
          }
        } else if (o.angle==='consistency') {
          assert.deepEqual(data[0].values,values.map(a=>a.average));
          assert.deepEqual(data[1].values,values.map(a=>a.sampleSD));
        } else if (o.angle==='threshold') {
          const target=Number(panel.chart.title.match(/\d+/)[0]);
          assert.deepEqual(data[0].values,values.map(a=>a.values.filter(n=>n!==null && (s.lowerIsBetter ? n<=target : n>=target)).length));
          assert.deepEqual(data[0].values.map((n,i)=>n+data[1].values[i]),values.map(a=>a.n));
        } else if (o.angle==='opportunity-mix') {
          assert.deepEqual(data[0].values.map((n,i)=>n+data[1].values[i]),values.map(a=>a.rate.denominator));
        }
      }
    }
  }
  assert.ok(roles.size>=30);
});

test('later lineup and plan edits preserve original report facts before and after starting a meeting',()=>{
  const f=ready('womens-basketball',4), before=copy(f.state);
  const d=before.season.decision;
  const decide=adjustment=>{f.state=League.apply(f.state,f.org,{type:'playingTime',confirm:true,recordedAt:at,
    decision:{starterId:d.starterId,reserveId:d.reserveId,statisticId:d.statisticId,adjustment}});};
  decide('less');
  const swaps=before.week2.decisions.map(({slotId,starterId,alternativeId,rateId})=>({slotId,starterId:alternativeId,alternativeId:starterId,rateId}));
  f.state=League.apply(f.state,f.org,{type:'lineup',confirm:true,decisions:swaps,recordedAt:at});
  const {bank}=save(f,4);
  assert.ok(choices(bank,'usage').every(o=>/more time/.test(o.panel.subtitle)));
  assert.deepEqual(choices(bank,'lineup').find(o=>o.id==='PG-prior-rate').panel.portraits.map(p=>p.id),
    [before.week2.decisions[0].starterId,before.week2.decisions[0].alternativeId]);
  const ids=pick(bank);
  const saved=copy(save(f,4,ids,true));
  decide('same');
  assert.deepEqual(f.state.boardReports.briefing1,saved);
  assert.equal(f.state.season.currentPlan.adjustment,'same');
});

test('legacy comparisons retain the surviving rate and never restore unrecorded data',()=>{
  const f=ready('baseball',4,{generatorVersion:2});
  delete f.state.season.boardLineupCurrent;
  const view=Season.project(f.state.season,f.league,true,true);
  const p=view.pairs.find(p=>p.statisticIds.includes('rate:hits:ab'));
  f.state=usePair(f,p,'rate:hits:ab',true);
  const {bank}=save(f,4);
  assert.match(bank.sources.slot0.title,/earlier revisions unavailable/);
  assert.match(bank.sources.decision.title,/Hits \/ at-bat/);
  assert.doesNotMatch(JSON.stringify(bank),/strikeout rate|fielding chances/i);
  assert.ok(choices(bank,'usage').some(o=>o.id.includes('battingAverage')));
});
