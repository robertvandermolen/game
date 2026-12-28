'use strict';
// Pure evidence tests. No transport, account or playable environment.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {join} = require('node:path');
const {ready,sports} = require('./fixtures/third.cjs');
const {Data,pick} = require('./fixtures/meetings.cjs');
const Third = require('../backend/apps_script/BoardThird.gs');
const F = require('../backend/apps_script/Fixtures.gs');
const S = require('../backend/apps_script/Season.gs');
const Poll = require('../backend/apps_script/Poll.gs');
const models = ['PracticeModel','StrategyModel','TicketModel'].every(name=>
  existsSync(join(__dirname,'../.local/deployment',name+'.gs')));
const group=(bank,key)=>bank.groups.find(g=>g.key===key).options;
const option=(bank,key,id)=>group(bank,key).find(o=>o.id===id);
const chart=(bank,key,id)=>option(bank,key,id)?.panel.chart;
const values=(bank,key,id,j=0)=>chart(bank,key,id).series[j].values;
const count=(rows,predicate)=>rows.filter(predicate).length;
const total=(rows,fn)=>rows.reduce((n,row)=>n+fn(row),0);
const currency=x=>(x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' vs '+b);
function verifySeason(bank,f) {
  const {world,state}=f, poll=F.poll(state), v=S.extendedHistory(world,poll.segments);
  const games=v.games.filter(g=>g.homeId==='student'||g.awayId==='student');
  const scored=games.map(g=>g.homeId==='student'?g.homeScore:g.awayScore);
  const against=games.map(g=>g.homeId==='student'?g.awayScore:g.homeScore);
  const standing=Poll.standings(v.teams,v.games,world.sportKey).find(r=>r.teamId==='student');
  const wld=(a,b)=>[a.filter((n,i)=>n>b[i]).length,a.filter((n,i)=>n<b[i]).length,
    ...(/soccer/.test(world.sportKey)?[a.filter((n,i)=>n===b[i]).length]:[])].join('–');
  assert.equal(games.length,16);
  assert.equal(bank.metrics[0].value,wld(scored,against));
  assert.equal(bank.metrics[1].value,'No. '+standing.rank);
  assert.equal(bank.metrics[2].value,wld(scored.slice(10),against.slice(10)));
  for (const [j,data] of [scored,against].entries()) {
    assert.deepEqual(values(bank,'team','season',j),data);
    assert.deepEqual(values(bank,'team','recent',j),data.slice(10));
    assert.deepEqual(values(bank,'team','scoring',j),[data.slice(0,10),data.slice(10)].map(a=>total(a,n=>n)/a.length));
  }
  assert.deepEqual(values(bank,'team','poll'),poll.editions.filter(e=>e.round>=games[9].round)
    .map(e=>e.rankings.find(r=>r.teamId==='student').rank));
  for (const id of bank.rates.map(r=>r.id)) {
    const data=values(bank,'team','rate-'+id);
    for (const [i,period] of [games.slice(0,10),games.slice(10)].entries()) {
      const n=k=>total(period,g=>g.boxScores.find(b=>b.teamId==='student').totals[k]);
      const slug=()=> (n('hits')+n('doubles')+2*n('triples')+3*n('hr'))/n('ab');
      const expected={
        'fgm:fga':()=>100*n('fgm')/n('fga'),
        'threePm:threePa':()=>100*n('threePm')/n('threePa'),
        'passYards:passAttempts':()=>n('passYards')/n('passAttempts'),
        'rushYards:rushAttempts':()=>n('rushYards')/n('rushAttempts'),
        'shotsOnTarget:shots':()=>100*n('shotsOnTarget')/n('shots'),
        'saves:shotsFaced':()=>100*n('saves')/(n('saves')+n('goalsAllowed')),
        'hitting:attacks':()=>(n('kills')-n('attackErrors'))/n('attacks'),
        receptionErrorPct:()=>100*n('receptionErrors')/n('receptions'),
        slugging:slug, era:()=>n('earnedRuns')*(world.sportKey==='baseball'?27:21)/n('outs'),
        ops:()=>slug()+(n('hits')+n('walks')+n('hbp'))/(n('ab')+n('walks')+n('hbp')+n('sacFlies'))
      }[id];
      close(data[i],expected());
    }
  }
  if (['baseball','softball'].includes(world.sportKey)) {
    assert.ok(chart(bank,'team','rate-era'));
    if (games.some(g=>!Number.isFinite(g.boxScores.find(b=>b.teamId==='student').totals.sacFlies)))
      assert.equal(chart(bank,'team','rate-ops'),undefined);
  }
  if (chart(bank,'team','wins-focused')) {
    const pairs=values(bank,'team','wins-focused');
    assert.deepEqual(pairs,values(bank,'team','wins'));
    pairs.forEach((n,i)=>close(n,100*Poll.standings(v.teams,v.games.filter(g=>g.round<=games[i+9].round),world.sportKey)
      .find(r=>r.teamId==='student').winPct));
  }
}
function verifyPractice(bank,state) {
  const {finals,summary}=state.fixtures;
  const allocation=chart(bank,'practice','minutes');
  assert.deepEqual(allocation.series[0].values,finals[0].minutes);
  assert.deepEqual(allocation.series.at(-1).values,finals[1].minutes);
  for (const [i,{proposal:p}] of state.practice.archive.entries()) {
    assert.ok(bank.sources['staff'+i].rows[0][1].includes(p.claim.split('. ')[0]));
    assert.deepEqual(bank.sources['staff'+i+'players'].rows.map(a=>a.slice(0,3)),
      p.players.map(a=>[a.name,a.position,a.attended?'Extra':'Regular']));
  }
  for (const {id,panel} of group(bank,'practice')) {
    const index=/^measure(\d+)/.exec(id)?.[1];
    if (index==null) continue;
    const m=summary.metrics[index];
    const v=a=>[a.before,a.after].map(t=>t.n*(m.percent?100:1)/t.d);
    assert.deepEqual(panel.chart.series[0].values,v(m));
    assert.equal(bank.measures.find(r=>r.label===m.label).lowerIsBetter,m.lowerIsBetter);
    if (id.endsWith('-player')) {
      const athlete=panel.portraits[0], row=m.players.find(a=>a.id===athlete.id);
      assert.equal(row.name,athlete.name);
      assert.equal(row.position,athlete.position);
      assert.deepEqual(panel.chart.series[1].values,v(row));
      assert.ok(panel.prep.some(c=>c.page==='player/'+athlete.id));
    }
  }
}
function verifyTactics(bank,state,scouting) {
  const games=state.fixtures.finals.slice(2,4), stages=games.flatMap(g=>[g.strategy.before,g.strategy.after]);
  const plan=games.flatMap(g=>[g.strategy.original,g.strategy.current]);
  assert.deepEqual(values(bank,'tactics','plan'),plan);
  assert.deepEqual(values(bank,'tactics','versus'),plan);
  for (const [j,g] of games.entries()) {
    const scout=scouting[j], form=bank.sources['scout'+j+'form'].rows[0];
    assert.equal(bank.rivals[j].name,scout.name);
    assert.equal(form[1],scout.wins+'–'+scout.losses+(/soccer/.test(bank.sportKey)?'–'+scout.draws:''));
    assert.equal(form[2],scout.form);
    assert.deepEqual(g.strategy.estimate,scout.strategy.estimate);
    assert.deepEqual(g.strategy.matrix,scout.strategy.matrix);
    assert.equal(bank.tactics.rows[j][1],g.mode==='play'?'Played':'Simulated');
    assert.equal(bank.tactics.rows[j][3],g.strategy.score.join('–'));
    assert.equal(bank.sources['scout'+j].rows.length,2);
  }
  const personal=stages.map(a=>String(count(a,r=>!r[4])));
  assert.deepEqual(bank.sources.mix.rows.map(a=>a[6]),personal);
  for (const [i,rows] of stages.entries()) {
    const share=key=>100*count(rows,r=>r[key]===0)/rows.length;
    close(values(bank,'tactics','versus',1)[i],share(1));
    close(values(bank,'tactics','actual')[i],share(1));
    close(values(bank,'tactics','response')[i],share(2));
    close(values(bank,'tactics','outcome')[i],
      total(rows,r=>r[3])*(/football|basketball/.test(bank.sportKey)?1:100)/rows.length);
  }
}
function verifyTicket(bank,state) {
  const sales=state.fixtures.finals.slice(4).map(f=>f.ticket), history=sales[0].history;
  const actual=sales.map(t=>t.actual);
  const combined=total(actual,a=>a.net);
  assert.equal(bank.metrics[3].value,currency(combined));
  assert.deepEqual(bank.totals.map(t=>t.value),[total(actual,a=>a.attendance).toLocaleString('en-US'),currency(combined)]);
  assert.deepEqual(values(bank,'attendance','history'),history.concat(actual).map(a=>a.attendance));
  assert.deepEqual(values(bank,'attendance','fans'),actual.map(a=>a.attendance));
  assert.deepEqual(values(bank,'attendance','capacity'),sales.map(t=>100*t.actual.attendance/t.context.capacity));
  if (chart(bank,'attendance','focused')) {
    assert.deepEqual(values(bank,'attendance','focused'),values(bank,'attendance','capacity'));
    assert.notDeepEqual(chart(bank,'attendance','focused').scale,chart(bank,'attendance','capacity').scale);
  }
  for (const [j,k] of ['projected','actual'].entries()) {
    assert.deepEqual(values(bank,'attendance','forecast',j),sales.map(t=>t[k].attendance));
    assert.deepEqual(values(bank,'finance','projected',j),sales.map(t=>t[k].net));
  }
  for (const k of ['gross','net']) assert.deepEqual(values(bank,'finance',k),actual.map(a=>a[k]));
  if (actual.some(a=>a.cost)) {
    assert.deepEqual(values(bank,'finance','cost',1),actual.map(a=>a.cost));
    assert.deepEqual(values(bank,'finance','split',1),actual.map(a=>a.net));
    assert.deepEqual(values(bank,'finance','split'),actual.map(a=>a.gross));
  }
  for (const [i,t] of sales.entries()) {
    const {price,promotion,context:c,actual:a}=t;
    const cost=(n,p)=>promotion==='giveaway'?c.giveawayCost:promotion==='family'?Math.floor(n*c.familyPercent/400)*p:0;
    assert.equal(a.gross,a.attendance*price);
    assert.equal(a.cost,cost(a.attendance,price));
    assert.equal(a.net,a.gross-a.cost);
    assert.deepEqual(bank.sales.rows[i].slice(-3),[a.gross,a.cost,a.net].map(currency));
    const curve=chart(bank,'finance','price'+i), points=curve.series[0].values;
    assert.equal(points[curve.marker],t.projected.net);
    assert.equal(curve.categories[curve.marker],currency(price));
    assert.equal(points.length,c.max-c.min+1);
    points.forEach((value,j)=>{
      const p=c.min+j,[r,slope]=c.curves[promotion];
      const n=Math.min(c.capacity,Math.max(0,Math.round(r-p*slope)));
      assert.equal(value,n*p-cost(n,p));
    });
  }
  const ids=group(bank,'story').map(o=>o.id);
  assert.equal(ids.includes('opposite'),(actual[0].attendance-actual[1].attendance)*(actual[0].net-actual[1].net)<0);
  assert.equal(ids.includes('sold'),sales.some(t=>t.actual.attendance===t.context.capacity));
  assert.equal(ids.includes('loss'),actual.some(a=>a.cost>a.gross));
  assert.equal(ids.includes('miss'),sales.every(t=>t.actual.attendance<t.projected.attendance && t.actual.net<t.projected.net));
}
function verifySelections(bank) {
  Data.validate(bank,12,bank.sportKey);
  const ids=pick(bank);
  for (const [i,g] of bank.groups.entries()) {
    for (const option of g.options) {
      const report=Data.compose(bank,{...ids,[g.key]:option.id,...i<5&&{fan:g.key}},true);
      if (i>=5) {
        assert.equal(report[g.key],option.text);
        continue;
      }
      assert.equal(report.fan,option.fan);
      const panel=report.panels[i], {chart:c}=panel;
      assert.ok(panel.prep.every(cue=>cue.page && cue.tables.every(t=>t.headers.length && t.rows.length)));
      assert.ok(panel.title.length<=48 && panel.subtitle.length<=155 && panel.caption.length<=160 && c.title.length<=46);
      assert.ok(c.series.length<=2 && c.series.every(s=>s.values.every(Number.isFinite)));
      if (c.scale && c.type!=='line') assert.equal(c.scale.lo,0);
      if (c.scale) assert.ok(c.series.every(s=>s.values.every(v=>v>=c.scale.lo && v<=c.scale.hi)));
    }
  }
  const encoded=JSON.stringify(bank);
  assert.ok(encoded.length<120000);
  assert.doesNotMatch(encoded,/"(?:seed|receipts|model|form|curves|turnout|people|spread|recordings|effects|votes|sessions|tape)"\s*:|NaN|undefined|Infinity/);
  return encoded.length;
}

for(const [i,sport] of sports.entries()) test(sport+' · Meeting 3 public facts, story eligibility, every option and scale',
  {skip:!models}, t=>{
    const modes=[['simulate','simulate'],['start','start'],['start','simulate'],['simulate','start']][i%4];
    const f=ready(sport,{modes,manual:i%4===2,variation:i%2,
      ...(i===2&&{generatorVersion:1}),...(i===4&&{minutes:[0,0,0,60],revised:[20,20,20,0]})});
    const {state,league}=f, before=JSON.stringify(state);
    const start=performance.now(), bank=Third.build(state,league), ms=performance.now()-start;
    assert.deepEqual(Third.build(state,league),bank);
    assert.equal(JSON.stringify(state),before);
    verifySeason(bank,f);
    verifyPractice(bank,state);
    verifyTactics(bank,state,f.scouting);
    const manual=state.fixtures.finals.slice(2,4).flatMap(g=>g.strategy.before).filter(r=>!r[4]);
    assert.equal(manual.length>0,i%4===2);
    verifyTicket(bank,state);
    const units=verifySelections(bank);
    t.diagnostic([modes.join('/'),bank.metrics[0].value,units+' UTF-16 units',ms.toFixed(1)+' ms',
      group(bank,'story').map(s=>s.id).join(', ')].join(' · '));
    // A later allocation does not rewrite either game. A missing sample
    // removes the statistic instead of plotting a synthetic zero.
    state.practice.plan=[0,0,0,60];
    assert.deepEqual(Third.build(state,league),bank);
    state.fixtures.summary.metrics=[];
    state.fixtures.finals[2].strategy.after=[];
    const missing=Third.build(state,league);
    verifySelections(missing);
    assert.equal(chart(missing,'practice','measure0'),undefined);
    assert.equal(chart(missing,'tactics','actual'),undefined);
    assert.equal(values(missing,'tactics','opportunities')[1],0);
    assert.deepEqual(values(missing,'finance','net'),values(bank,'finance','net'));
  });
