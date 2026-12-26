'use strict';
// Noninteractive fictional films. When @napi-rs/canvas is present, paint the
// actual production callbacks at multiple timestamps and compare pixels.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const film = require('../site/assets/live-film.js');
const { fixture } = require('./fixtures/board.cjs');
let raster;
try { raster = require('@napi-rs/canvas'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }

function context(sportKey) {
  const { league, state } = fixture(sportKey, { seed:'fictional-diamond-fixture-3', generatorVersion:4 });
  return { sportKey, home:0, players:[league.roster, league.opponents[0].roster],
    starters:state.season.starters.slice(0, 2), teams:[league.roster[0].team, league.opponents[0]],
    usageAdjustment:state.season.decision.usageAdjustment };
}
function sequence(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}
const kinds = ['ball', 'strike', 'walk', 'strikeout', 'contact', 'foul', 'catch', 'hit',
  'force', 'home-run', 'hold', 'direct-throw', 'cutoff', 'wild-pitch', 'passed-ball',
  'outfield-throw', 'infield-throw', 'bobble', 'dropped-fly'];
const union = kinds.flatMap(k => [k + '-0', k + '-1']);
const add = (out, row) => { for (const [key,n] of Object.entries(row)) out[key] = (out[key] || 0) + n; };

function contest(input, n, observer) {
  const seed = 473*n, random = sequence(seed), strategy = sequence(seed*707);
  const f = film.open(input,observer.art), s = f.s;
  f.start(random);
  assert.equal(s.board[2], 'Top 1');
  assert.equal(s.board[4], input.home ? 'You bat' : 'You pitch');
  const scores = [0,0], totals = [{},{}], participants = new Set();
  let draws = 0, calls = 0, switches = 0;
  const sample = () => { draws++; return random(); };
  while (s.mode === 'turn') {
    assert.ok(++calls < 1500);
    if (s.scene.aim && strategy() < .25) f.aim([[377,441,505][Math.floor(strategy()*3)],[313,393,473][Math.floor(strategy()*3)]]);
    const { choices, grid, coach } = s.scene;
    const active = f.active(), offense = +!grid.us;
    assert.ok(active[offense].includes(grid.batterId));
    assert.ok(active[1-offense].includes(grid.pitcherId));
    assert.ok(active[0].includes(grid.actorId));
    assert.ok(coach.plans.every(p => choices[p.index]));
    for (const o of choices) {
      assert.ok(o.p >= 0 && o.p <= 1);
      assert.ok(!/undefined|NaN/.test(o.detail + o.name));
    }
    const i = Math.floor(strategy()*choices.length);
    f.run(i,sample);
    while (s.mode === 'move') {
      const before = draws;
      observer.draw(s.scene);
      assert.equal(draws,before);
      s.scene.done();
    }
    if (s.mode === 'turn' && s.scene.grid.us !== grid.us) {
      switches++;
      assert.equal(s.scene.grid.outs,0);
      assert.equal(s.scene.grid.bases.filter(Boolean).length,0);
      assert.equal(s.scene.grid.inning,grid.inning + Number(grid.us === !input.home));
    }
    for (const [side,id,row] of f.deltas()) {
      const player = input.players[side].find(p=>p.id===id);
      assert.ok(player);
      if (row.pitches || row.strikeouts || row.battersFaced) assert.equal(player.position,'P');
      if (row.passedBalls) assert.equal(player.position,'C');
      if (row.plateAppearances && input.sportKey==='baseball') assert.notEqual(player.position,'P');
      if (row.plateAppearances) assert.equal(id,grid.batterId);
      if (row.pitches) assert.equal(id,grid.pitcherId);
      if (row.runs) scores[side]+=row.runs;
      add(totals[side],row);
      participants.add(id);
    }
    assert.deepEqual(scores,s.board.slice(0,2));
    if (s.shots.some(([k])=>['bobble','infield-throw','dropped-fly'].includes(k))) {
      assert.ok(!s.shots.some(([k])=>k==='hit'));
    }
  }
  assert.equal(s.mode,'end');
  assert.notEqual(scores[0],scores[1]);
  assert.ok(participants.has(input.usageAdjustment.reserveId));
  const {lineScore,innings,regulationInnings} = s.details;
  assert.equal(regulationInnings,input.sportKey==='softball'?7:9);
  assert.ok(innings>=regulationInnings);
  assert.equal(switches,2*innings-(lineScore.home.at(-1)===null?2:1));
  for (const j of [0,1]) {
    const t=totals[j], o=totals[1-j], line=j===input.home?lineScore.home:lineScore.away;
    assert.equal(line.length,innings);
    assert.equal(line.reduce((a,b)=>a+(b||0),0), scores[j]);
    assert.equal((o.earnedRuns||0)+(o.unearnedRuns||0),scores[j]);
    assert.equal(t.hits||0,s.board[5].hits[j]);
    assert.equal(t.errors||0,s.board[5].errors[j]);
    assert.equal(t.hits||0,o.hitsAllowed||0);
    assert.equal(t.walks||0,o.walksAllowed||0);
    assert.equal(t.plateAppearances,t.ab+(t.walks||0));
    assert.equal(t.plateAppearances,o.battersFaced);
    assert.equal(t.putouts,t.outs);
    assert.equal(t.battingStrikeouts||0,o.strikeouts||0);
    assert.ok((t.rbi||0)<=scores[j]);
  }
  return {extra:innings>regulationInnings,totals,scores};
}

function rasterObserver(input, seen) {
  const { liveArt } = require('../site/assets/live-art.js');
  globalThis.Path2D = raster.Path2D;
  const art = liveArt(input,raster.createCanvas);
  const canvas = raster.createCanvas(412,320), c = canvas.getContext('2d');
  function frame(scene,t) {
    c.save(); c.scale(.5,.5); c.lineCap=c.lineJoin='round';
    scene.draw(c,t); c.restore();
    return c.getImageData(0,0,412,320).data;
  }
  return {art,draw(scene){
    const key = scene.eventKind ? scene.eventKind+'-'+Number(!scene.eventSide) :
      scene.shift ? 'switch' : scene.beat?.kind==='tag' ? 'tag' : scene.contact;
    if (!key || seen.has(key)) return;
    const early=frame(scene,.12), late=frame(scene,.7);
    let changed=0;
    for(let i=0;i<early.length;i+=4) {
      if(Math.abs(late[i]-early[i])+Math.abs(late[i+1]-early[i+1])+Math.abs(late[i+2]-early[i+2])>45)changed++;
    }
    assert.ok(changed>50,key+' should visibly move, changed pixels '+changed);
    assert.deepEqual(frame(scene,.7),late);
    seen.add(key);
  }};
}

for(const sport of ['baseball','softball']) {
  test(sport+' • public film replays the identical frozen lineup, calls and outcomes',()=>{
    const input=context(sport);
    const arm=input.starters[0][0];
    const reserve=input.players[0].find(p=>p.position==='P'&&p.id!==arm);
    const sample=sequence(796);
    input.usageAdjustment={starterId:arm,reserveId:reserve.id,direction:'more',position:'P'};
    const server=film.open(input);
    const client=film.open({...input,usageAdjustment:{starterId:arm,reserveId:reserve.id,direction:'more',applies:true}});
    server.start(sample);
    client.replay([],read=>client.start(read))();
    let seenRelief=false;
    while(server.s.mode==='turn'){
      if(server.s.scene.aim){
        server.aim([377,313]);
        client.aim([377,313]);
      }
      assert.deepEqual(client.s.scene.grid,server.s.scene.grid);
      assert.deepEqual(client.s.scene.choices.map(o=>[o.name,o.p,o.detail]),server.s.scene.choices.map(o=>[o.name,o.p,o.detail]));
      const i=server.s.scene.coach.plans[1].index;
      const samples=[];
      server.run(i,()=>{const r=sample();samples.push(r*4294967296);return r;});
      server.stop();
      client.replay(samples,read=>{client.run(i,read);client.stop();})();
      seenRelief ||= server.active()[0].includes(reserve.id);
      assert.deepEqual(client.s.board,server.s.board);
      assert.deepEqual(client.deltas(),server.deltas());
    }
    assert.ok(seenRelief);
    assert.equal(client.s.mode,'end');
    assert.deepEqual(client.s.details,server.s.details);
  });

  test(sport+' • score, innings, athletes, errors and event coverage on both sides',()=>{
    const input=context(sport), seen=new Set();
    let extras=0;
    const observer={draw(scene){
      if (scene.eventKind) {
        assert.equal(typeof scene.draw,'function');
        assert.ok(scene.duration>0);
        seen.add(scene.eventKind+'-'+Number(!scene.eventSide));
      }
    }};
    for(let n=1;n<=32;n++) {
      input.home=n%2;
      extras+=Number(contest(input,n,observer).extra);
    }
    assert.ok(extras>0);
    assert.deepEqual(union.filter(k=>!seen.has(k)),[]);
  });

  test(sport+' • actual motion for both clubs on the production canvas',
    {skip:!raster&&'Raster check requires @napi-rs/canvas'},()=>{
    const input=context(sport), seen=new Set(), expected=union.concat('switch','tag','homer','single');
    for(let n=1;n<=32&&expected.some(k=>!seen.has(k));n++){
      input.home=n%2;
      contest(input,n,rasterObserver(input,seen));
    }
    assert.deepEqual(expected.filter(k=>!seen.has(k)),[]);
  });

  test(sport+' • fielding, control and strike-zone choices enter the same comparison',()=>{
    const input=context(sport);
    const snapshot=(target=null)=>{
      const f=film.open(input);f.start(()=>assert.fail('No random pregame draw'));
      f.aim(target);
      const option=f.s.scene.choices[0];
      return {strike:option.p,error:parseFloat(option.detail.match(/([\d.]+)% fielding error/)[1])};
    };
    const arm=input.players[0].find(p=>p.id===input.starters[0][0]);
    arm.stats.walksAllowed=0;arm.stats.battersFaced=240;
    const control=snapshot();
    arm.stats.walksAllowed=50;
    assert.ok(snapshot().strike<control.strike);
    assert.notEqual(snapshot([441,393]).strike,snapshot([377,313]).strike);
    const infield=input.players[0].filter(p=>p.position==='IF');
    infield.forEach(p=>Object.assign(p.stats,{putouts:120,fieldingAssists:100,errors:0}));
    const low=snapshot();
    infield.forEach(p=>{p.stats.errors=20;});
    assert.ok(snapshot().error>low.error);
  });

  test(sport+' • forecast and observed strike / reach frequencies agree',()=>{
    const input=context(sport);
    for(const home of [0,1]){
      input.home=home;
      const sample=sequence(984083);
      for(const i of [0,1,2]){
        const count=1500;
        let observed=0, predicted;
        for(let trial=0;trial<count;trial++){
          const f=film.open(input);
          f.start(sample);
          const opening=f.s.scene.coach.key;
          predicted=f.s.scene.choices[i].p;
          // Compare assumes contact swings for any remaining pitches.
          let choice=i;
          do {
            f.run(choice,sample); f.stop();
            const events=f.s.shots.map(([k])=>k);
            if(!home){
              observed+=Number(events[0]==='strike'||events[0]==='foul');
              break;
            }
            if(events.some(k=>['hit','home-run','bobble','dropped-fly','infield-throw','walk'].includes(k))){
              observed++;
              break;
            }
            choice=0;
          } while(f.s.scene.coach.key===opening);
        }
        const stderr=Math.sqrt(predicted*(1-predicted)/count);
        assert.ok(Math.abs(predicted-observed/count)<4*stderr,
          'option '+i+' forecast '+predicted+' observed '+observed/count);
      }
    }
  });
}
