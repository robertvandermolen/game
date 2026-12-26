// Pure recording tests. Nothing serves a game or accesses account data.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {posted, sports} = require('./fixtures/film.cjs');
const Coach = require('../backend/apps_script/Coach.gs');
const Engine = require('../backend/apps_script/Continuous.gs');
const Room = require('../backend/apps_script/FilmRoom.gs');
const Film = require('../site/assets/live-film.js');
const Decisions = require('../site/assets/live-decisions.js');

function fixture(sport) {
  const f = posted(sport), {game,film} = f.state.coach;
  const view = Coach.project(f.world,f.state);
  const input = {...view,usageAdjustment:view.plan?.applies ? view.plan : null};
  return {game,clips:film.clips,input};
}
const only = (game,indices) => ({...game,tape:game.tape.map((row,i) =>
  indices.includes(i) ? row : {...row,title:''})});

for (const sport of sports) test(sport+' · eligible film, sparse evidence and verified team totals', () => {
  const {game,clips,input} = fixture(sport);
  const before = JSON.stringify(game);
  assert.equal(new Set(clips.map(c=>c.skill)).size,3);
  assert.deepEqual(Room.select(game,input),clips);
  assert.equal(JSON.stringify(game),before);
  assert.ok(Room.valid(game,clips,sport));
  assert.equal(Room.valid(game,clips,sport==='baseball' ? 'football' : 'baseball'),false);
  assert.equal(Room.valid(game,[clips[0],clips[0]],sport),false);
  assert.equal(Room.valid(game,clips.slice().reverse(),sport),false);
  // A quiet graph supplies no swing. Knock out that ranking signal while
  // preserving the recorded outcomes, available options and their owners.
  const flat = structuredClone(game);
  for (const event of flat.tape) { event.win=.5; event.draw=0; }
  for (const call of flat.calls) { call.afterWin=.5; call.afterDraw=0; }
  const picks = Room.select(flat,{...input,win:.5,draw:0});
  assert.equal(new Set(picks.map(c=>c.skill)).size,3);
  assert.ok(Room.valid(flat,picks,sport));
  for (const clip of clips) {
    const row = game.tape[clip.anchor];
    assert.equal(Room.drill(clip.skill),clip.drill);
    assert.ok(clip.start<=clip.anchor && clip.end>=clip.anchor);
    assert.equal(clip.outcome,row.outcome);
    assert.equal(clip.action,row.title);
    assert.equal(clip.options[clip.choice].label,row.title);
    assert.deepEqual(clip.score,row.scoreBefore);
    assert.equal(clip.n>0 && clip.total>=clip.n,true);
    assert.ok(clip.options.every(o => o.target && o.chance>=0 && o.chance<=1));
    if (clip.comparable) assert.ok(clip.options.every(o => o.target===clip.metric));
    assert.equal(clip.emphases.length,2);
    assert.equal(new Set(clip.emphases.map(e=>e.id)).size,2);
    assert.ok(clip.emphases.every(e=>e.id.startsWith(clip.skill+'-') && e.detail && e.label));
    assert.equal(clip.origin,row.automatic?'reconstructed':'recorded');
    if (sport.endsWith('volleyball')) assert.match(clip.context,/Sets \d–\d/);
    if (sport==='mens-basketball') assert.match(clip.phase,/half|OT/);
    if (sport==='womens-basketball') assert.match(clip.phase,/^Q|OT/);
    if (sport==='baseball' || sport==='softball') assert.match(clip.phase,/^(Top|Bottom) \d/);
  }
  // Omit the metadata that qualifies an anchor without changing the film or
  // score. No automatic promotion of another row from the same possession.
  for (const n of [1,2]) {
    const ids = clips.slice(0,n).map(c=>c.anchor), sparse = only(game,ids);
    const choices = Room.select(sparse,input);
    assert.deepEqual(choices.map(c=>c.anchor),ids);
    assert.ok(Room.valid(sparse,choices,sport));
  }
  const none = only(game,[]), totals = Room.select(none,input);
  assert.ok(Room.valid(none,totals,sport));
  assert.equal(totals.length,1);
  const [box] = totals;
  assert.equal(box.origin,'totals');
  assert.equal(box.owner,null);
  assert.equal(box.anchor,null);
  assert.deepEqual(box.options,[]);
  assert.equal(box.phase,'Team totals');
  assert.match(box.outcome,/^\d+ .* in [1-9]\d* /);
  assert.deepEqual(box.score,game.score);
  assert.equal(Room.valid(none,[{...box,outcome:'9 invented events'}],sport),false);
  assert.deepEqual(Room.select({...game,finished:false},input),[]);
  assert.deepEqual(Room.select({...game,score:[999,999]},input),[]);
  assert.deepEqual(Room.select({...game,home:1-game.home},input),[]);
});

test('Attribution does not drive selection, even for a full manual replay of staff calls', () => {
  const {game,input,clips} = fixture('mens-soccer');
  assert.ok(clips.every(c => c.owner === 'staff'));
  // Replay the same options against the exact saved samples. No random source.
  const stream = (index,samples) => {
    const values = index === 'opening' ? game.opening : game.tape[index].film;
    return () => {
      assert.ok(samples.length<values.length);
      const v = values[samples.length];
      samples.push(v);
      return v/4294967296;
    };
  };
  const f = Film.open(input);
  f.replay(game.opening,read=>{
    f.start(read); f.stop();
    if (f.s.scene.ceremony) { f.run(0,read); f.stop(); }
  })();
  let manual = Decisions.start(input,stream);
  for (const [i,row] of game.tape.entries()) {
    manual = Decisions.apply(input,manual,{stage:'call',step:'choose',index:i,eventIndex:i,
      optionId:row.play},stream,f);
    assert.equal(manual.tape[i].outcome,row.outcome);
  }
  Engine.validate(input,manual);
  assert.equal(manual.automaticCount,0);
  const picks = Room.select(manual,input);
  assert.ok(picks.every(c => c.owner === 'student' && c.origin === 'recorded'));
  assert.deepEqual(picks.map(c=>({...c,owner:'staff',origin:'reconstructed'})),clips);
  const first = Room.select(only(manual,[0]),input)[0];
  assert.equal(first.anchor,0);
  assert.equal(first.owner,'student');
  manual.calls[0].eventIndex++;
  assert.equal(Room.select(only(manual,[0]),input)[0].origin,'totals');
  const ambiguous = only(game,[clips[0].anchor]);
  ambiguous.tape[clips[0].anchor] = {...ambiguous.tape[clips[0].anchor],callIndex:0};
  assert.equal(Room.select(ambiguous,input)[0].origin,'totals');
});

test('Missing, excess and incompatible observations never supply reconstructed options', () => {
  const {game,input} = fixture('softball');
  for (const edit of [
    g=>g.tape[0].film.pop(),
    g=>g.tape[0].film.push(0),
    g=>g.tape[0].film[0]=4294967296,
    g=>g.tape[0].film.fill(g.tape[0].film[0]<2147483648 ? 4294967295 : 0),
    g=>g.tape[0].score[0]++,
    g=>g.tape[0].kinds.push(['strikeout',1]),
    g=>g.tape[0].deltas.push([0,'fabricated',{pitches:1}]),
    g=>g.calls[0].options[0].chance=0,
    g=>g.tape.at(-1).film.push(1)
  ]) {
    const copy=structuredClone(game);
    edit(copy);
    const [choice] = Room.select(copy,input);
    assert.equal(choice.origin,'totals');
    assert.equal(choice.comparable,false);
    assert.equal(choice.start,null);
  }
});

test('A zero shot denominator can use verified goalkeeper totals, never an invented percentage', () => {
  const {game,input} = fixture('womens-soccer');
  const damaged = only(game,[]);
  damaged.tape.forEach(row=>row.deltas=[]);
  const row = damaged.tape[1], id = input.players[0][0].id;
  row.deltas = [[0,id,{shots:0,shotsOnTarget:0,shotsFaced:5,saves:0}]];
  const [box] = Room.select(damaged,input);
  assert.equal(box.origin,'totals');
  assert.equal(box.outcome,'0 saves in 5 shots faced.');
  assert.equal(box.skill,'soccer-keeper');
  row.deltas[0][2].shotsFaced=0;
  assert.deepEqual(Room.select(damaged,input),[]);
  delete row.deltas;
  assert.deepEqual(Room.select(damaged,input),[]);
  assert.equal(Room.valid(game,[],input.sportKey),false);
});

test('Football clips include rulings and reads, with no common scale for unlike targets', () => {
  const {game,input} = fixture('football');
  const index = predicate => game.tape.findIndex(predicate);
  const fourth = index(e=>e.clock.startsWith('4th') && e.side===0 && !e.kinds.some(([k])=>k==='enforcement'));
  const tryIndex = index(e=>e.clock==='After touchdown' && e.side===0);
  const ruling = index(e=>e.kinds.some(([k])=>k==='enforcement'));
  assert.ok(fourth>=0 && tryIndex>=0 && ruling>=0);
  for (const i of [fourth,tryIndex]) {
    const clip = Room.select(only(game,[i]),input)[0];
    assert.equal(clip.anchor,i);
    assert.equal(clip.comparable,false);
    assert.ok(new Set(clip.options.map(o=>o.target)).size>1);
  }
  const coverage=index(e=>e.side===0 && e.kinds.length===1 && e.kinds[0][0]==='coverage');
  const read=Room.select(only(game,[coverage]),input)[0];
  assert.equal(read.anchor,coverage);
  assert.ok(read.end>=coverage+1);
  const flag=Room.select(only(game,[ruling]),input)[0];
  assert.ok(flag.origin==='totals' || flag.skill==='football-flag');
});
