/* A single official path per scheduled contest. Weeks authorize a count of
 * student fixtures, never a client-supplied opponent, score or engine input.
 * Round evidence, including byes, extends the untouched Week 7 checkpoint.
 * The active game and on-demand recordings have independent lifetimes. */
var FixtureCore = (function () {
  'use strict';
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const polls = () => typeof PollCore !== 'undefined' ? PollCore : require('./Poll.gs');
  const coach = () => typeof CoachCore !== 'undefined' ? CoachCore : require('./Coach.gs');
  const day = () => typeof GameDayCore !== 'undefined' ? GameDayCore : require('./GameDay.gs');
  const ranking = () => typeof RankingCore !== 'undefined' ? RankingCore : require('../../site/assets/rankings.js');
  const live = () => typeof ContinuousCoach !== 'undefined' ? ContinuousCoach : require('./Continuous.gs');
  const practice = () => typeof PracticeCore !== 'undefined' ? PracticeCore : require('./Practice.gs');
  const copy = x => JSON.parse(JSON.stringify(x));
  const own = g => [g.homeId,g.awayId].includes('student');
  const last = a => a[a.length - 1];
  const same = (a,b) => day().same(a,b);
  function fail(message) {
    const e = new Error(message || 'This fixture does not match the recorded season. Reload your saved game.');
    e.code = e.leagueCode = 'VALIDATION';
    throw e;
  }
  function exact(value, keys) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== keys.length || !keys.every(k => Object.prototype.hasOwnProperty.call(value,k))) fail();
  }
  function allocation(m) {
    return Array.isArray(m) && m.length === 4 && m.every(n => Number.isInteger(n) && n >= 0 && n % 5 === 0) &&
      m.reduce((a,b) => a + b,0) === 60;
  }
  function create() {
    return {version:1, active:null, rounds:[], finals:[], recordings:{}, summary:null};
  }
  // Assignment windows are cumulative. A future feature, after its own
  // access checks, can extend the allowance without changing how games
  // are played or which games the Week 9 report covers.
  const WINDOW = 2;
  const allowance = () => WINDOW;
  function complete(state) {
    const f = state.fixtures;
    return !!(f && f.finals && f.finals.length >= WINDOW && f.summary);
  }
  function poll(state, through) {
    const base = state.poll, rounds = state.fixtures?.rounds || [];
    if (!rounds.length) return base;
    const included = through == null ? rounds : rounds.filter(r => r.segment.throughRound <= through);
    if (!included.length) return base;
    return {...base, checkpoint:last(included).edition.checkpoint,
      segments:base.segments.concat(included.map(r=>r.segment)),
      editions:base.editions.concat(included.map(r=>r.edition))};
  }
  function history(state) { return (state.fixtures?.rounds || []).map(r=>r.history); }
  const stage = active => !active?.game ? 'pregame' : active.game.finished ? 'finish' : 'call';
  const defaultLineup = state => state.fixtures?.active?.starterIds ||
    last(state.fixtures?.rounds || [])?.history.starterIds || state.coach.starterIds;
  const nextGame = p => season().nextStudentFixture(last(p.segments).throughRound,p.segments);

  // Only composite, transient game form enters the shared sport adapters.
  // Team and individual variation are independent of the plan and its order.
  // No source components or practice classifications leave the server.
  const skills = {
    basketball:['shot','shotPower','free','handle','defend','rebound'],
    volleyball:['serve','servePower','receive','set','attack','block'],
    soccer:['finish','pass','passPower','save','mark'],
    football:['throw','throwPower','protect','run','tackle','cover','kick','return'],
    diamond:['bat','batPower','pitch','field','steal','catch']
  };
  function formFor(input, effects) {
    const keys = skills[input.sportKey.replace(/^(mens|womens)-/,'')] || skills.diamond;
    let h = 2166136261;
    for (const c of input.seed + '|form|1') h = Math.imul(h ^ c.charCodeAt(0),16777619);
    function draw() {
      h = (h + 0x6D2B79F5) >>> 0;
      let t = Math.imul(h ^ h >>> 15,1 | h);
      t ^= t + Math.imul(t ^ t >>> 7,61 | t);
      return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1;
    }
    return input.players.map((players,side) => {
      const team = keys.map(()=>draw()*.49);
      return players.map(p => keys.map((k,i) => {
        const movement = team[i] + draw()*.57 + (side ? 0 : .84*(effects[p.id]?.[k] || 0));
        return Math.round(1000*Math.max(-1,Math.min(1,movement)))/1000;
      }));
    });
  }
  function applyForm(input, form) {
    const width = (skills[input.sportKey.replace(/^(mens|womens)-/,'')] || skills.diamond).length;
    if (!Array.isArray(form) || form.length !== 2) fail();
    input.players.forEach((players,i)=>{
      if (!Array.isArray(form[i]) || players.length !== form[i].length) fail();
      players.forEach((p,j)=>{
        const values = form[i][j];
        if (!Array.isArray(values) || values.length !== width ||
            !values.every(x=>Number.isFinite(x) && Math.abs(x)<=1)) fail();
        p.form = values;
      });
    });
  }
  function context(world,state,p,ids,saved,scouting) {
    const view = scouting ? season().extendedHistory(world,p.segments) : season().scoreHistory(world,p.segments);
    const fixture = nextGame(p), formula = state.gameDay.formula;
    let forecast;
    if (fixture.round === view.throughRound + 1) {
      forecast = day().forecast(view,p,fixture,formula);
    } else {
      // Preview only. A pending bye has no known results. Show estimates
      // from today's record, then freeze the actual pregame picks on start.
      const before = day().snapshot(view,p,view.throughRound);
      const games = view.schedule.filter(g=>g.round===fixture.round).map(g=>({...g,round:view.throughRound+1}));
      forecast = {before,predictions:ranking().predict(before,games,formula)};
    }
    const plan = saved?.plan || season().activePlan(world,view.completedGames);
    if (saved?.plan) season().validatePlan(world,plan,view.completedGames);
    const c = coach().matchup(world,ids,view,fixture,forecast,plan);
    c.input.minimumCalls = 0;
    if (saved?.game) applyForm(c.input,saved.form);
    return c;
  }
  function broadcast(world,state,p,saved,current) {
    const ids = saved?.starterIds || defaultLineup(state);
    const c = context(world,state,p,ids,saved,true);
    const view = coach().broadcast(world,state,saved,ids,c,current);
    view.minimumCalls = 0;
    view.practiceMinutes = (saved?.minutes || state.practice.plan).slice();
    if (current === 'pregame') {
      view.preview = {stage:'fixture', plan:view.plan, starterIds:view.starterIds,
        playingTimeDraft:!!state.season.planDraft, teams:c.view.teams.map(t=>({id:t.id,name:t.name})),
        fixtures:c.view.schedule.filter(g=>g.round>c.view.throughRound && g.round<=c.fixture.round)};
    }
    return view;
  }
  function postRound(world,state,p,saved,recorded) {
    const next = polls().publishRound(world,p,recorded && saved.starterIds,recorded);
    const entry = coach().history(world,next,state.gameDay.formula,saved)[0];
    state.fixtures.rounds.push({segment:last(next.segments),edition:last(next.editions),history:entry});
    return next;
  }
  function byes(world,state,p,ids) {
    const target = nextGame(p);
    while (last(p.segments).throughRound + 1 < target.round) {
      const view = season().scoreHistory(world,p.segments);
      const forecast = day().forecast(view,p,{round:view.throughRound+1},state.gameDay.formula);
      if (forecast.predictions.some(own)) fail();
      p = postRound(world,state,p,{starterIds:ids,forecast});
    }
    return p;
  }
  function post(world,state,p,c,mode) {
    const f = state.fixtures, a = f.active, id = a.gameId;
    if (!a.game.finished || f.finals.some(row=>row.gameId===id) || id !== c.fixture.id) fail();
    live().validate(c.input,a.game);
    const result = live().result(c.input,a.game);
    const next = postRound(world,state,p,a,{id,result,plan:a.plan});
    const final = {gameId:id, mode, minutes:a.minutes};
    if (mode === 'play') {
      final.form = a.form;
      f.recordings[id] = a.game;
    }
    f.finals.push(final);
    f.active = null;
    if (f.finals.length === WINDOW) {
      const view = season().extendedHistory(world,next.segments);
      f.summary = report(world,state,view.games.filter(own));
    }
  }
  function simulate(input, game) {
    // Same assistant, choices, motion and probabilities as an immediate
    // handoff. Mix both instructions by possession, rally, attack, drive or
    // at-bat so a simulated team can take deep shots and contest the net.
    // This stream is independent of all play outcomes and practice decisions.
    const staffChoice = key => {
      let h = 2166136261;
      for (const c of input.seed+'|staff|1|'+key) h = Math.imul(h ^ c.charCodeAt(0),16777619);
      h = Math.imul(h ^ (h>>>16),0x7feb352d);
      return (h ^ (h>>>15)) >>> 31;
    };
    return live().apply({...input,staffChoice},game,{stage:'call',step:'delegate',index:0,eventIndex:0,
      scope:'game',plan:0,frequency:0,returnClose:false,watch:false});
  }
  function apply(world,state,change) {
    if (!practice().ready(state.practice)) fail('Confirm your practice schedule first.');
    const f = state.fixtures || create(), a = f.active;
    if (f.finals.length >= allowance() || !change || change.stage !== stage(a)) fail('This game step is closed.');
    state.fixtures = f;
    let p = poll(state);
    if (change.stage === 'pregame') {
      exact(change,['stage','step','gameId','starterIds']);
      const id = nextGame(p).id, ids = change.starterIds;
      if (!['draft','start','simulate'].includes(change.step) || change.gameId !== id) fail();
      if (!season().validStarters(world,ids)) fail('Select a distinct eligible starter for each position.');
      const active = f.active = {gameId:id,starterIds:ids.slice(),game:null};
      if (change.step === 'draft') return state;
      p = byes(world,state,p,ids);
      const c = context(world,state,p,ids);
      active.plan = c.frozen;
      active.minutes = state.practice.plan.slice();
      active.forecast = c.forecast;
      active.form = formFor(c.input,practice().effects(world,state,active.minutes));
      applyForm(c.input,active.form);
      active.game = live().start(c.input);
      if (change.step === 'simulate') {
        active.game = simulate(c.input,active.game);
        post(world,state,p,c,'simulate');
      }
    } else if (change.stage === 'call') {
      a.game = coach().resolveCall(context(world,state,p,a.starterIds,a).input,a.game,change);
    } else {
      exact(change,['stage','step']);
      if (change.step !== 'finish') fail();
      post(world,state,p,context(world,state,p,a.starterIds,a),'play');
    }
    return state;
  }
  // Request-scoped append and response slices keep a call independent of
  // the length or number of archived recordings.
  function append(input,state,action) {
    const f = state.fixtures, active = f.active;
    if (input.minimumCalls !== 0 || action.stage !== 'call' || stage(active) !== 'call') fail();
    const game = coach().resolveCall(input,active.game,action);
    live().validate(input,game);
    return {...state,fixtures:{...f,active:{...active,game}}};
  }
  function delta(world,state,events,calls) {
    const a = state.fixtures.active;
    return {gameId:a.gameId,stage:stage(a),events,calls,game:live().project(null,a.game,events,calls)};
  }
  function replay(world,state,id) {
    const f = state.fixtures, final = f.finals.find(r=>r.gameId===id && r.mode==='play');
    const row = f.rounds.find(r=>r.segment.coachedGameId===id);
    const game = f.recordings[id];
    if (!final || !row || !game?.finished) fail('This recording is unavailable.');
    const p = poll(state,row.segment.fromRound-1);
    const active = {gameId:id,starterIds:row.segment.starterIds,game,form:final.form,
      minutes:final.minutes,plan:season().planSnapshot(row.segment)};
    const c = context(world,state,p,active.starterIds,active);
    live().validate(c.input,game);
    const vector = season().coachedVector(world,c.fixture,live().result(c.input,game));
    if (!same(vector,row.segment.games.find(g=>!g[1] || !g[2]))) fail();
    return broadcast(world,state,p,active,'complete');
  }
  function validate(world,state,coaching) {
    const f = state.fixtures;
    if (!practice().ready(state.practice) || !f || f.version !== 1 || !Array.isArray(f.rounds) ||
        !Array.isArray(f.finals) || f.finals.length > allowance() || !f.recordings ||
        state.poll.checkpoint !== 'coach' || (f.finals.length>=WINDOW) !== !!f.summary ||
        (f.finals.length===allowance() && f.active)) fail();
    const p = poll(state);
    if (f.rounds.length) polls().validate(p,world);
    let posted = 0, tapes = 0;
    const view = f.rounds.length && season().scoreHistory(world,p.segments);
    f.rounds.forEach(row=>{
      const s = row.segment, h = row.history;
      if (!h || h.round !== s.throughRound || h.upsetId !== null || !same(h.formula,state.gameDay.formula) ||
          !season().validStarters(world,h.starterIds)) fail();
      const expected = day().forecast(view,p,h,h.formula);
      if (!same(expected.before,h.before) || !same(expected.predictions,h.predictions) ||
          !same(day().snapshot(view,p,h.round),h.after) || !same(ranking().score(h.predictions,view.games),h.score)) fail();
      if (!s.coachedGameId) return;
      const final = f.finals[posted++];
      if (!final || !['simulate','play'].includes(final.mode) || !allocation(final.minutes) ||
          final.gameId !== s.coachedGameId || !same(h.starterIds,s.starterIds)) fail();
      if (final.mode === 'play') {
        tapes++;
        const tape = f.recordings[final.gameId];
        if (!final.form || !tape || !(tape.format === 'fixture-film-v1' || tape.version === 3 && tape.finished)) fail();
      }
    });
    if (posted !== f.finals.length || tapes !== Object.keys(f.recordings).length) fail();
    if (f.active) {
      const a = f.active;
      if (a.gameId !== nextGame(p).id || !season().validStarters(world,a.starterIds)) fail();
      if (a.game) {
        const c = context(world,state,p,a.starterIds,a);
        if (!allocation(a.minutes) || !same(a.forecast,c.forecast) || !a.plan) fail();
        live().validate(c.input,a.game);
        if (coaching && stage(a) === 'call') coaching.fixtureInput = c.input;
      } else exact(a,['gameId','starterIds','game']);
    }
    return state;
  }
  function project(world,state) {
    const f = state.fixtures || create(), p = poll(state);
    const next = practice().ready(state.practice) && f.finals.length < allowance() ?
      broadcast(world,state,p,f.active,stage(f.active)) : null;
    const view = f.finals.length && season().extendedHistory(world,p.segments);
    const results = f.finals.map(final=>{
      const game = view.games.find(g=>g.id===final.gameId);
      const h = f.rounds.find(r=>r.history.round===game.round).history;
      const rankings = ranking().rank(h.after,h.formula);
      const standings = polls().standings(view.teams,view.games.filter(g=>g.round<=game.round),world.sportKey);
      const {wins,losses,draws} = standings.find(t=>t.teamId==='student');
      return {gameId:final.gameId,mode:final.mode,minutes:final.minutes,game,
        teams:view.teams,standings,rankings,record:{wins,losses,draws}};
    });
    return {next,results:copy(results),summary:copy(f.summary)};
  }

  // Only official columns available in each appearance can enter a pooled
  // comparison. A missing legacy field is never filled with a synthetic zero.
  // Separate keys preserve the distinction between a drill and game activity.
  function report(world,state,games) {
    const before = games.slice(0,-WINDOW), after = games.slice(-WINDOW);
    const metrics = [];
    const per = (key,label,lower=false) => [key,'games',label+' per game',label,'games',false,lower];
    const rate = (key,den,label,numerator,denominator,lower=false) => [key,den,label,numerator,denominator,true,lower];
    const avg = (key,den,label,numerator,denominator) => [key,den,label,numerator,denominator,false,false];
    const completion = rate('passCompletions','passAttempts','Pass completion','Completed passes','pass attempts');
    const attack = rate('kills','attacks','Kill rate','Kills','attack attempts');
    const catalog = {
      shot:[rate('fgm','fga','Field goal percentage','Field goals made','field goal attempts'),
        rate('threePm','threePa','Three-point percentage','Three-pointers made','three-point attempts')],
      free:[rate('ftm','fta','Free throw percentage','Free throws made','free throw attempts'),per('ftm','Free throws made')],
      handle:[per('turnovers','Turnovers',true),per('assists','Assists')],
      defend:[per('steals','Steals'),per('blocks','Blocks')],
      rebound:[per('offensiveRebounds','Offensive rebounds'),per('rebounds','Rebounds')],
      finish:[rate('shotsOnTarget','shots','Shots on target','Shots on target','shots'),
        rate('goals','shots','Shot conversion','Goals','shots')],
      pass:[completion,per('assists','Assists')],
      save:[rate('saves','shotsFaced','Save percentage','Saves','shots on target faced'),per('goalsAllowed','Goals allowed',true)],
      mark:[per('interceptions','Interceptions'),per('clearances','Clearances')],
      serve:[rate('serviceErrors','serves','Service error rate','Service errors','serves',true),
        rate('aces','serves','Ace rate','Aces','serves'),per('serviceErrors','Service errors',true),per('aces','Aces')],
      receive:[rate('receptionErrors','receptions','Reception error rate','Reception errors','receptions',true),per('digs','Digs')],
      set:[per('assists','Assists'),attack],
      attack:[attack,rate('attackErrors','attacks','Attack error rate','Attack errors','attack attempts',true)],
      block:[per('blocks','Blocks'),per('digs','Digs')],
      throw:[completion,avg('passYards','passAttempts','Yards per attempt','Passing yards','pass attempts'),
        rate('receptions','targets','Catch percentage','Catches','targets')],
      protect:[per('sacksAllowed','Sacks allowed',true),completion],
      run:[avg('rushYards','rushAttempts','Yards per carry','Rushing yards','rushing attempts'),per('rushYards','Rushing yards')],
      tackle:[per('tackles','Tackles'),per('sacks','Sacks')],
      cover:[per('interceptions','Interceptions'),per('tackles','Tackles')],
      kick:[rate('fgMade','fgAttempts','Field goal percentage','Field goals made','field goal attempts'),
        rate('extraPoints','extraPointAttempts','Extra point percentage','Extra points made','extra point attempts'),per('fgMade','Field goals made')],
      kickoff:[avg('kickReturnYards','kickReturns','Opponent kick return average','Opponent kick return yards','kick returns'),
        per('kickReturnYards','Opponent kick return yards',true)],
      rush:[rate('fgMade','fgAttempts','Opponent field goal percentage','Opponent field goals made','field goal attempts',true),
        per('fgMade','Opponent field goals made',true)],
      return:[avg('kickReturnYards','kickReturns','Kick return average','Kick return yards','kick returns'),
        avg('puntReturnYards','puntReturns','Punt return average','Punt return yards','punt returns'),per('kickReturnYards','Kick return yards')],
      bat:[avg('hits','ab','Batting average','Hits','at-bats'),avg('bases','ab','Slugging percentage','Total bases','at-bats')],
      pitch:[rate('strikeouts','battersFaced','Strikeout rate','Strikeouts','batters faced'),
        avg('hitsAllowed','battersFaced','Hits per batter faced','Hits allowed','batters faced'),per('strikeouts','Strikeouts')],
      field:[per('errors','Fielding errors',true),per('fieldingAssists','Fielding assists')],
      steal:[per('runs','Runs'),per('doubles','Doubles')],
      catch:[per('passedBalls','Passed balls',true),per('wildPitches','Wild pitches',true),per('errors','Fielding errors',true)]
    };
    function read(stats,key) {
      return key === 'bases' ? stats.hits+stats.doubles+2*stats.triples+3*stats.hr : stats[key];
    }
    state.practice.archive.forEach(({proposal},proposalIndex)=>{
      const choices = catalog[proposal.mode].slice();
      const defense = ['kickoff','rush'].includes(proposal.mode);
      const boxes = rows=>rows.map(g=>g.boxScores.find(b=>(b.teamId!=='student')===defense));
      const groups = [boxes(before), boxes(after)];
      const start = metrics.length;
      const eligible = new Set(proposal.players.map(p=>p.id));
      if (proposal.mode === 'throw' && !proposal.players.some(p=>p.position==='QB')) choices.unshift(choices.pop());
      for (const [key,den,label,numerator,denominator,percent,lower] of choices) {
        function collect(boxes,player) {
          const pair = {n:0,d:0,games:0};
          for (const box of boxes) {
            const row = player && box.players.find(p=>p.playerId===player.id);
            if (player && !row?.participated) continue;
            const stats = player ? row.stats : box.totals;
            const n = read(stats,key), d = den === 'games' ? 1 : read(stats,den);
            if (!Number.isFinite(n) || !Number.isFinite(d)) continue;
            pair.n += n;
            pair.d += d;
            pair.games++;
          }
          return pair;
        }
        const [prior,current] = groups.map(g=>collect(g));
        if (!prior.d || !current.d) continue;
        const players = world.roster.filter(p=>!defense && eligible.has(p.id)).map(p=>({
          id:p.id,name:p.name,position:p.position,before:collect(groups[0],p),after:collect(groups[1],p)
        })).filter(p=>p.before.d && p.after.d);
        const description = 'Official '+(defense?'opponent':'team')+' totals from games with this measure ('+prior.games+' before and '+current.games+
          ' after). Player comparisons use appearances only.';
        metrics.push({proposalIndex,label,numerator,denominator,description,percent,
          lowerIsBetter:lower||defense||key==='hitsAllowed',before:prior,after:current,players});
        if (metrics.length-start===2) break;
      }
    });
    return {beforeGames:before.length,afterGames:after.length,metrics};
  }
  return {apply,append,delta,complete,validate,project,replay,history,poll,formFor,applyForm,simulate};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = FixtureCore;
