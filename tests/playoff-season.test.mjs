// Pure fictional leagues and projections. No server, accounts or UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {validatePoll,validateGameDay,validateSeason,validatePlayoffs} from '../site/assets/api.js';
import {checkpoint,simulate,counters,sports} from './calibrate-playoffs.cjs';
const require=createRequire(import.meta.url);
const P=require('../backend/apps_script/PlayoffSeason.gs');
const S=require('../backend/apps_script/Season.gs');
const F=require('../backend/apps_script/Fixtures.gs');
const Poll=require('../backend/apps_script/Poll.gs');
const Day=require('../backend/apps_script/GameDay.gs');
const Week2=require('../backend/apps_script/Week2.gs');
const League=require('../backend/apps_script/League.gs');
const Playoffs=require('../backend/apps_script/Playoffs.gs');
const Bracket=require('../site/assets/bracket.js');
const privateModels=['PracticeModel','StrategyModel','TicketModel','TrainingModel'].every(k=>
  existsSync(new URL('../.local/deployment/'+k+'.gs',import.meta.url)));
const invalid={code:'VALIDATION'};
const own=g=>[g.homeId,g.awayId].includes('student');
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const count=(text,c)=>[...text].filter(letter=>letter===c).length;

function balanced(field) {
  const {regions,teams}=field;
  assert.equal(Object.keys(teams).length,20);
  const qualified=regions.flat();
  assert.equal(new Set(qualified).size,12);
  const northMarks=new Set(regions[0].map(id=>teams[id].logoId));
  assert.equal(new Set(qualified.map(id=>teams[id].logoId)).size,northMarks.size+9);
  assert.equal(new Set(qualified.map(id=>teams[id].short)).size,12);
  for (const region of regions) {
    const all=[region[0],...Object.keys(teams[region[0]].meetings)].map(id=>teams[id]);
    assert.equal(all.length,5);
    assert.deepEqual(all.sort((a,b)=>a.seed-b.seed).slice(0,3).map(t=>t.id),region);
    assert.equal(sum(all.map(t=>t.wins)),sum(all.map(t=>t.losses)));
    for (const t of all) {
      assert.equal(t.wins+t.losses+t.draws,24);
      assert.equal(t.stats[0],count(t.recent,'W'));
      assert.equal(t.stats.length,field.metrics.length);
      assert.equal(t.samples.length,t.stats.length);
      if (!field.standings.includes(t.id)) {
        assert.ok(t.samples.slice(1).every(sample=>sample.startsWith('24 games · ')));
      }
      const meetings=Object.values(t.meetings).join(' · ');
      for (const [letter,key] of [['W','wins'],['D','draws'],['L','losses']]) assert.equal(count(meetings,letter),t[key]);
      for (const [id,scores] of Object.entries(t.meetings)) {
        const reverse=scores.split(' · ').map(score=>{
          const [,result,first,second]=/^([WLD]) (\d+)–(\d+)$/.exec(score);
          return ({W:'L',L:'W',D:'D'}[result])+' '+second+'–'+first;
        });
        assert.equal(reverse.length,6);
        assert.equal(reverse.join(' · '),teams[id].meetings[t.id]);
      }
    }
  }
}

function statistics(field,view) {
  const team=field.teams.student, games=view.games.filter(own);
  const boxes=games.map(g=>g.boxScores.find(b=>b.teamId==='student').totals);
  const total=k=>sum(boxes.map(b=>b[k]));
  const index=k=>field.metrics.findIndex(m=>m.id===k);
  const check=(k,value)=>{
    assert.notEqual(index(k),-1);
    assert.equal(team.stats[index(k)],Number(value.toFixed(field.metrics[index(k)].decimals)));
  };
  if (!/volleyball/.test(field.sportKey)) {
    check('scored',sum(games.map(g=>g.homeId==='student'?g.homeScore:g.awayScore))/24);
    assert.equal(field.metrics[index('allowed')].dir,-1);
  }
  if (/basketball/.test(field.sportKey)) {
    check('efgPct',100*(total('fgm')+0.5*total('threePm'))/total('fga'));
    check('tsPct',100*total('points')/(2*total('fga')+0.88*total('fta')));
  } else if (/soccer/.test(field.sportKey)) {
    check('goals:shots',100*total('goals')/total('shots'));
    check('saves:shotsFaced',100*total('saves')/(total('saves')+total('goalsAllowed')));
  } else if (/volleyball/.test(field.sportKey)) {
    check('kills:sets',total('kills')/sum(games.map(g=>g.homeScore+g.awayScore)));
    check('hitting:attacks',(total('kills')-total('attackErrors'))/total('attacks'));
  } else if (field.sportKey==='football') {
    check('yardsPlay',(total('passYards')+total('rushYards'))/(total('passAttempts')+total('rushAttempts')));
  } else {
    check('era',(field.sportKey==='softball'?21:27)*total('earnedRuns')/total('outs'));
    check('whip',3*(total('walksAllowed')+total('hitsAllowed'))/total('outs'));
    const full=boxes.filter(b=>Number.isFinite(b.hbp) && Number.isFinite(b.sacFlies));
    assert.ok(full.length<24);
    const raw=k=>sum(full.map(b=>b[k]));
    check('ops',(raw('hits')+raw('walks')+raw('hbp'))/(raw('ab')+raw('walks')+raw('hbp')+raw('sacFlies'))+
      (raw('hits')+raw('doubles')+2*raw('triples')+3*raw('hr'))/raw('ab'));
    assert.equal(parseInt(team.samples[index('ops')],10),full.length);
  }
}

// Force opposite personal selections on every editable game. Compare all
// actual scores and tiebreaks through the real, stage-gated server writer.
function paired(world,state,data) {
  function submit(side) {
    let saved={...state,playoffs:{...data,version:1,stage:0,picks:Array(11).fill(null),versions:[],results:[]}};
    for(let stage=0;stage<4;stage++) {
      const p=saved.playoffs,picks=p.picks.slice();
      for(let i=0;i<11;i++) if (!picks[i]) picks[i]=Bracket.pair(p.field,picks,i)[side];
      saved=Playoffs.apply(world,saved,{step:'simulate',stage,picks});
      assert.equal(saved.playoffs.results.length,Bracket.starts[stage+1]);
    }
    assert.ok(Playoffs.complete(saved.playoffs));
    return saved.playoffs;
  }
  const left=submit(0),right=submit(1);
  assert.notDeepEqual(left.versions[0],right.versions[0]);
  const actual=p=>p.results.map(({winner,scores,extra})=>({winner,scores,extra}));
  assert.deepEqual(actual(left),actual(right));
}
for (const [i,sport] of sports.entries()) {
  test(sport+' · real checkpoint, regional records, statistics, schedule and ranking history',
    {skip:!privateModels},()=>{
      const {world,state}=checkpoint(sport,{generatorVersion:1+i%4});
      const original=structuredClone(state);
      const before=F.poll(state), preview=P.preview(world,state);
      assert.equal(validatePlayoffs({stage:-1,preview},sport).stage,-1);
      assert.equal(preview.remaining,6);
      assert.equal(preview.fixtures.length,14);
      assert.equal(preview.fixtures.filter(own).length,6);
      const data=P.finish(world,state);
      assert.deepEqual(state,original);
      P.validate(world,state,JSON.parse(JSON.stringify(data)));
      const {field}=data, p=P.poll(before,data);
      assert.equal(validatePlayoffs({stage:0,field,results:[],versions:[],picks:Array(11).fill(null),recap:null},sport).stage,0);
      assert.equal(field.remaining,0);
      assert.deepEqual(preview.fixtures.map(g=>g.id),field.fixtures.map(g=>g.id));
      assert.equal(JSON.stringify(data).length<200000,true);
      assert.doesNotMatch(JSON.stringify(field),/"(?:roster|players|squads|votes|starterIds|forecast|proposal|history|usageAdjustment)":/);
      assert.equal(p.checkpoint,'fixture30');
      assert.deepEqual(p.segments.slice(0,before.segments.length),before.segments);
      assert.deepEqual(p.editions.slice(0,before.editions.length),before.editions);
      assert.deepEqual(data.practiceMinutes,state.practice.plan);
      assert.deepEqual(data.segments.filter(s=>s.coachedGameId).map(s=>s.coachedGameId),
        preview.fixtures.filter(own).map(g=>g.id));
      const revised=structuredClone(state);
      revised.practice.plan=[0,0,0,60];
      P.validate(world,revised,data);
      assert.deepEqual(data.practiceMinutes,state.practice.plan);
      const view=S.extendedHistory(world,p.segments);
      assert.equal(view.completedGames,24);
      assert.equal(view.games.length,60);
      assert.equal(new Set(view.games.map(g=>g.id)).size,60);
      assert.ok(view.schedule.every(g=>g.status==='final'));
      const history=state.coach.history.concat(F.history(state),data.history);
      const opening=validateSeason(S.project(state.season,world));
      const poll=validatePoll(Poll.project(world,p,state.gameDay.history.concat(history)),sport,opening);
      assert.equal(validateGameDay(Day.project(world,p,state.gameDay,{history}),poll,world.roster).history.length,20);
      assert.deepEqual(field.standings,poll.standings.map(t=>t.teamId));
      balanced(field);
      statistics(field,view);
      paired(world,state,data);
      const seed='nonplayable-checkpoint-'+sport;
      const copy=JSON.parse(JSON.stringify(data));
      assert.deepEqual(simulate(data,seed,counters()),simulate(copy,seed,counters()));
      copy.history[0].predictions[0].draw+=0.1;
      assert.throws(()=>P.validate(world,state,copy),invalid);
      assert.throws(()=>P.finish(world,{...state,fixtures:null}),invalid);
    });

  // The deciding-game tests also run in public source checkouts, using two
  // generated teams with equal records and no access to restricted models.
  test(sport+' · both sides can advance and a tied score is resolved in sport units',()=>{
    const rosters=League.opponentRosters('fictional-deciders-'+sport,sport);
    const pair=['left','right'], squads={columns:{},teams:{},modern:true};
    const field={sportKey:sport,regions:[pair],standings:[],metrics:[{id:'form',dir:1},{id:'scored',dir:1},{id:'allowed',dir:-1}],teams:{}};
    for (const [index,id] of pair.entries()) {
      field.teams[id]={id,stats:[3,2,2],wins:12,draws:0,losses:12};
      const roster=rosters[index];
      const players=roster.map(p=>{
        const keys=squads.columns[p.position]??=Object.keys(p.stats);
        return [p.id,p.position,keys.map(k=>p.stats[k]??null)];
      });
      const starters=Week2.fill(roster,Week2.lineupConfig(sport),[]).map(a=>a.playerId);
      squads.teams[id]={players,starters};
    }
    let decided=false, sides=new Set();
    for(let trial=0;trial<1000 && (!decided||sides.size<2);trial++) {
      const seed='fictional-tiebreak-'+trial;
      const r=P.play(field,pair,10,seed,squads);
      const winner=pair.indexOf(r.winner);
      assert.ok(winner>=0);
      sides.add(winner);
      if (r.scores[0]===r.scores[1]) {
        assert.match(sport,/soccer/);
        const [,a,b]=/^ on penalties \((\d+)–(\d+)\)$/.exec(r.extra);
        assert.ok(+a>+b);
        if (winner===1) decided=true;
      } else {
        assert.ok(r.scores[winner]>r.scores[1-winner]);
        if (/volleyball/.test(sport)) {
          assert.equal(r.scores[winner],3);
          if (r.scores[1-winner]===2) decided=true;
        } else if (/ball$/.test(sport) && !/baseball|softball/.test(sport)) {
          if (r.extra.includes('overtime')) decided=true;
        } else if (/baseball|softball/.test(sport) && r.extra.includes('innings')) {
          assert.ok(Number(r.extra.match(/\d+/)[0])>(sport==='softball'?7:9));
          decided=true;
        }
      }
    }
    assert.equal(sides.size,2);
    assert.equal(decided,true);
  });
}
