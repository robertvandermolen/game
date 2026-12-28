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
  const training = () => typeof TrainingCore !== 'undefined' ? TrainingCore : require('./Training.gs');
  const workload = () => typeof WorkloadCore !== 'undefined' ? WorkloadCore : require('./Workload.gs');
  const tickets = () => typeof TicketOfficeCore !== 'undefined' ? TicketOfficeCore : require('./TicketOffice.gs');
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
  // Access is checked by SportsStorage. Only a server-selected assignment
  // can open the next window. Legacy fixture mutations still end at two.
  const WINDOW = 2;
  const allowance = () => WINDOW;
  const END10 = WINDOW + 2;
  const END11 = END10 + 2;
  const END13 = END11 + 2;
  const STRATEGY_VERSION = 1;
  function complete(state) {
    const f = state.fixtures;
    return !!(f && f.finals && f.finals.length >= WINDOW && f.summary);
  }
  function complete10(state) {
    const f = state.fixtures;
    return complete(state) && f.finals.length >= END10 &&
      f.finals.slice(WINDOW,END10).every((final,i)=>final.strategy?.number===i+1 &&
        Array.isArray(final.strategy.before) && Array.isArray(final.strategy.after));
  }
  function has10(state) {
    return complete(state) && !!(state.fixtures.active?.strategy || state.fixtures.finals[WINDOW]?.strategy);
  }
  function complete11(state) {
    return complete10(state) && state.fixtures.finals.length >= END11 &&
      state.fixtures.finals.slice(END10,END11).every((final,i) => final.ticket?.context?.number === i+1 &&
        final.ticket.context.gameId === final.gameId && final.ticket.projected && final.ticket.actual && final.ticket.result);
  }
  function has11(state) {
    return complete10(state) && !!(state.fixtures.active?.ticket || state.fixtures.finals[END10]?.ticket);
  }
  function complete13(state) {
    const f = state.fixtures;
    return complete11(state) && f.finals.length === END13 && f.training?.games?.length === 2 &&
      f.training.games.every((game,i) => game.gameId === f.finals[END11+i].gameId);
  }
  function through11(state) {
    if (!state.fixtures?.training) return state;
    const prior = checkpoint(state,END11);
    delete prior.fixtures.training;
    return prior;
  }
  function clear13(state) { state.fixtures = through11(state).fixtures; }

  // Both dates begin with the same underlying lineup. A substitution in
  // game one cannot displace an available starter from game two.
  function regulars(state) {
    const f = state.fixtures;
    return f.rounds.find(row => row.segment.coachedGameId === f.finals[END11-1].gameId).history.starterIds;
  }
  function availableLineup(world,state) {
    const base = regulars(state);
    if (!state.fixtures.training?.plan) return base;
    return workload().lineup(world,base,training().instructions(state),season().activePlan(world));
  }
  // Drop every round after the requested checkpoint, including any later
  // intervening byes. Keep earlier film references and evidence intact.
  function checkpoint(state,count) {
    const f = state.fixtures, finals = f.finals.slice(0,count);
    const end = f.rounds.findIndex(r=>r.segment.coachedGameId===last(finals).gameId);
    if (end < 0) fail();
    const recordings = {};
    for (const {gameId,mode} of finals) if (mode === 'play') recordings[gameId] = f.recordings[gameId];
    return {...state,fixtures:{...f,active:null,rounds:f.rounds.slice(0,end+1),finals,recordings}};
  }
  function through9(state) { return has10(state) ? checkpoint(state,WINDOW) : state; }
  function through10(state) { return has11(state) ? checkpoint(state,END10) : state; }
  function clear10(state) {
    if (has10(state)) state.fixtures = through9(state).fixtures;
  }
  function clear11(state) {
    if (has11(state)) state.fixtures = through10(state).fixtures;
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
  const stage = active => !active?.game ? 'pregame' : active.game.atBreak ? 'break' :
    active.game.finished ? 'finish' : 'call';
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
  const validPercent = n => Number.isInteger(n) && n >= 0 && n <= 100 && n % 5 === 0;
  function planFor(input, number, percent) {
    const {matrix,estimate} = live().strategy(input,number);
    return {number,original:percent,current:percent,breakIndex:null,matrix,estimate};
  }
  function planFields(s) {
    const {number,original,current,breakIndex,matrix,estimate} = s;
    return {number,original,current,breakIndex,matrix,estimate};
  }
  // A final carries its own report, including the original expectations and
  // the two disjoint, ordered series. The engine records only eligible plays.
  // Event indices link each row to the optional interactive recording.
  function evidence(strategy,game) {
    if (!game.finished || !strategy.breakIndex || game.atBreak || !game.breakScore) fail();
    const before = [], after = [];
    game.tape.forEach((row,index)=>{
      // A personal set or pass call can finish on a delegated follow-up.
      if (row.tactic) (index < strategy.breakIndex ? before : after)
        .push([index,...row.tactic,row.tacticAutomatic ?? row.automatic]);
    });
    return {...planFields(strategy),score:game.breakScore.slice(),before,after};
  }
  function checkStrategy(saved,number,sport) {
    const {strategy:s,mode,game} = saved;
    const range = sport === 'football' ? [-100,100] : [0,sport.endsWith('basketball') ? 4 : 1];
    const validValue = value=>Number.isFinite(value) && value >= range[0] && value <= range[1];
    if (saved.strategyVersion !== STRATEGY_VERSION || !s || s.number !== number || !['play','simulate'].includes(mode) ||
        !validPercent(s.original) || !validPercent(s.current) ||
        !Number.isFinite(s.estimate) || s.estimate < 0 || s.estimate > 1 ||
        !Array.isArray(s.matrix) || s.matrix.length !== 2 ||
        !s.matrix.every(row=>Array.isArray(row) && row.length === 2 && row.every(validValue))) fail();
    const split = s.breakIndex;
    if (split !== null && (!Number.isSafeInteger(split) || split <= 0 || split > 16000)) fail();
    if (game) {
      exact(s,Object.keys(planFields(s)));
      if ((split === null ? s.current !== s.original || game.finished : split > game.tape.length || game.atBreak) ||
          (game.atBreak || split !== null) !== !!game.breakScore ||
          mode === 'simulate' && (!game.atBreak || game.calls.length)) fail();
      return;
    }
    exact(s,Object.keys(planFields(s)).concat('score','before','after'));
    if (!split || !Array.isArray(s.score) || s.score.length !== 2 ||
        !s.score.every(n=>Number.isSafeInteger(n) && n >= 0)) fail();
    let previous = -1;
    for (const rows of [s.before,s.after]) {
      if (!Array.isArray(rows) || rows.length > 16000) fail();
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 5) fail();
        const [event,tactic,response,value,automatic] = row;
        if (!Number.isInteger(event) || event <= previous || event >= 16000 ||
            (event < split) !== (rows === s.before) || ![0,1].includes(tactic) ||
            ![0,1].includes(response) || !validValue(value) || !Number.isInteger(value) || typeof automatic !== 'boolean' ||
            (mode === 'simulate' && !automatic)) fail();
        previous = event;
      }
    }
  }
  function context(world,state,p,ids,saved,scouting) {
    const view = scouting || season().scoreHistory(world,p.segments);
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
    if (saved?.orders) workload().apply(c.input,saved.orders);
    if (saved?.game) applyForm(c.input,saved.form);
    if (saved?.strategy) c.input.strategy = planFields(saved.strategy);
    return c;
  }
  function broadcast(world,state,p,saved,current,number,history) {
    const ids = saved?.starterIds || defaultLineup(state);
    const c = context(world,state,p,ids,saved,history || season().extendedHistory(world,p.segments));
    const view = coach().broadcast(world,state,saved,ids,c,current);
    view.minimumCalls = 0;
    view.practiceMinutes = (saved?.minutes || state.practice.plan).slice();
    if (saved?.strategy) {
      view.mode = saved.mode;
      view.strategy = copy(planFields(saved.strategy));
    } else if (number) {
      // Estimate on the same personnel and form as kickoff. Reading a
      // scouting report neither starts a game nor draws an outcome.
      applyForm(c.input,formFor(c.input,practice().effects(world,state,view.practiceMinutes)));
      view.mode = null;
      view.strategy = planFor(c.input,number,50);
    }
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
    const final = {gameId:id, mode, minutes:a.minutes};
    if (a.strategy) {
      if (mode !== a.mode) fail();
      final.strategyVersion = a.strategyVersion;
      final.strategy = evidence(a.strategy,a.game);
      checkStrategy(final,f.finals.length-WINDOW+1,world.sportKey);
    }
    const next = postRound(world,state,p,a,{id,result,plan:a.plan});
    if (a.orders) {
      if (mode !== a.mode) fail();
      final.orders = a.orders;
      const game = season().extendedHistory(world,next.segments).games.find(g=>g.id===id);
      training().post(world,state,game);
    }
    if (a.ticket) {
      if (mode !== a.mode || c.fixture.home !== 0) fail();
      // Copy the exact commitment. The posted score cannot affect sales.
      final.ticket = tickets().post(a.ticket,{id,round:c.fixture.round,homeId:'student',
        awayId:world.opponents[c.fixture.away-1].id,homeScore:result.homeScore,awayScore:result.awayScore});
    }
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
    if (input.strategy) {
      // Use the same delegation and random stream as quick handoff in Play
      // Game. The first run ends at the mandatory stop, even with pauses off.
      return live().apply(input,game,{stage:'call',step:'delegate',index:game.calls.length,
        eventIndex:game.tape.length,scope:'game',plan:0,frequency:0,returnClose:false,watch:false});
    }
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
  function apply(world,state,change,week) {
    if (!practice().ready(state.practice)) fail('Confirm your practice schedule first.');
    const f = state.fixtures || create(), a = f.active;
    const strategy = week === 10, ticket = week === 11, room = week === 13;
    if (room && (!complete11(state) || !state.boardReports?.meeting3?.confirmed))
      fail('Finish the third board meeting before setting workloads.');
    if (strategy && !complete(state)) fail('Finish both Practice Facility games before opening Game Plan.');
    if (ticket && !complete10(state)) fail('Finish both Game Plan fixtures before opening the Ticket Office.');
    if (f.finals.length >= (room ? END13 : ticket ? END11 : strategy ? END10 : allowance()) ||
        !change || change.stage !== stage(a) || a && (!!a.strategy !== strategy || !!a.ticket !== ticket || !!a.orders !== room)) {
      fail('This game step is closed.');
    }
    state.fixtures = f;
    let p = poll(state);
    if (change.stage === 'pregame') {
      if (room && change.step === 'plan') {
        exact(change,['stage','step','gameId','levels']);
        const fixture = nextGame(p);
        if (a || fixture.id !== change.gameId) fail();
        const view = season().extendedHistory(world,p.segments);
        training().confirm(world,state,fixture,regulars(state),change.levels,view);
        if (!season().validStarters(world,availableLineup(world,state))) fail('Choose workloads that leave enough eligible starters.');
        return state;
      }
      exact(change,['stage','step','gameId','starterIds'].concat(strategy ? ['percent'] : ticket ? ['price','promotion'] : []));
      const fixture = nextGame(p), id = fixture.id, ids = change.starterIds;
      if (!['draft','start','simulate'].includes(change.step) || change.gameId !== id) fail();
      if (!season().validStarters(world,ids)) fail('Select a distinct eligible starter for each position.');
      if (strategy && (change.step === 'draft' || !validPercent(change.percent) ||
          !same(ids,defaultLineup(state)))) fail('Check your Game Plan and use the scouted lineup.');
      if (room && (change.step === 'draft' || !f.training?.plan || !same(ids,availableLineup(world,state))))
        fail('Confirm the workloads and use the available lineup for this game.');
      if (ticket && (change.step === 'draft' || fixture.home !== 0 || !same(ids,defaultLineup(state)))) {
        fail('Use the current home fixture and lineup for ticket sales.');
      }
      // Lock both the projection and the gate before the engine draws any
      // events. Neither attendance nor the promotion enters the sport model.
      const sales = ticket && tickets().begin(world,state,fixture,change.price,change.promotion);
      const active = f.active = {gameId:id,starterIds:ids.slice(),game:null};
      if (change.step === 'draft') return state;
      if (ticket) {
        active.ticket = sales;
        active.mode = change.step === 'start' ? 'play' : 'simulate';
      }
      if (room) {
        active.orders = training().instructions(state);
        active.mode = change.step === 'start' ? 'play' : 'simulate';
      }
      p = byes(world,state,p,ids);
      const c = context(world,state,p,ids);
      active.plan = c.frozen;
      active.minutes = state.practice.plan.slice();
      active.forecast = c.forecast;
      active.form = formFor(c.input,practice().effects(world,state,active.minutes));
      if (room) {
        workload().apply(c.input,active.orders);
        workload().form(c.input,active.form,active.orders,regulars(state));
      }
      applyForm(c.input,active.form);
      if (strategy) {
        active.mode = change.step === 'start' ? 'play' : 'simulate';
        active.strategyVersion = STRATEGY_VERSION;
        active.strategy = planFor(c.input,f.finals.length-WINDOW+1,change.percent);
        c.input.strategy = planFields(active.strategy);
      }
      active.game = live().start(c.input);
      if (change.step === 'simulate') {
        active.game = simulate(c.input,active.game);
        if (!strategy) post(world,state,p,c,'simulate');
        else if (!active.game.atBreak || active.game.finished) fail('The coaching break is unavailable.');
      }
    } else if (change.stage === 'break') {
      exact(change,['stage','step','gameId','percent']);
      if (!strategy || change.gameId !== a.gameId || change.step !== 'resume' ||
          !validPercent(change.percent) || a.strategy.breakIndex !== null) fail('Check the saved coaching break.');
      a.strategy.current = change.percent;
      a.strategy.breakIndex = a.game.tape.length;
      a.game.atBreak = false;
      if (a.mode === 'simulate') {
        const c = context(world,state,p,a.starterIds,a);
        a.game = simulate(c.input,a.game);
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
    if (final.orders) active.orders = final.orders;
    if (final.strategy) {
      active.mode = final.mode;
      active.strategy = planFields(final.strategy);
      if (!same(final.strategy,evidence(active.strategy,game))) fail();
    }
    const c = context(world,state,p,active.starterIds,active);
    live().validate(c.input,game);
    const vector = season().coachedVector(world,c.fixture,live().result(c.input,game));
    if (!same(vector,row.segment.games.find(g=>!g[1] || !g[2]))) fail();
    return broadcast(world,state,p,active,'complete');
  }
  function validate(world,state,coaching) {
    const f = state.fixtures, max = Math.max(allowance(),END13);
    if (!practice().ready(state.practice) || !f || f.version !== 1 || !Array.isArray(f.rounds) ||
        !Array.isArray(f.finals) || f.finals.length > max || !f.recordings ||
        state.poll.checkpoint !== 'coach' || (f.finals.length>=WINDOW) !== !!f.summary ||
        (f.finals.length===max && f.active)) fail();
    const p = poll(state);
    if (f.training !== undefined) {
      if (!complete11(state) || !state.boardReports?.meeting3?.confirmed) fail();
      training().validate(world,state);
    } else if (f.finals.length > Math.max(allowance(),END11) || f.active?.orders) fail();
    if (f.rounds.length) polls().validate(p,world);
    let posted = 0, tapes = 0;
    const view = f.rounds.length && season().scoreHistory(world,p.segments);
    function checkSale(ticket,number,fixture,game) {
      tickets().check(ticket,fixture,number,game,view);
      if (number === 2 && ticket.context.capacity !== f.finals[END10].ticket.context.capacity) fail();
    }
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
      const room = posted > Math.max(allowance(),END11);
      if (room !== !!final.orders) fail();
      if (room && !same(workload().lineup(world,regulars(state),final.orders,season().planSnapshot(s)),s.starterIds)) fail();
      const ticket = posted > Math.max(allowance(),END10) && !room;
      if (ticket) {
        const game = view.games.find(g=>g.id===final.gameId);
        if (!game || game.homeId !== 'student') fail();
        checkSale(final.ticket,posted-END10,game,game);
      } else if (final.ticket !== undefined) fail();
      if (posted > allowance() && !ticket && !room) checkStrategy(final,posted-WINDOW,world.sportKey);
      else if (final.strategy || final.strategyVersion !== undefined) fail();
      if (final.mode === 'play') {
        tapes++;
        const tape = f.recordings[final.gameId];
        if (!final.form || !tape || !(tape.format === 'fixture-film-v1' || tape.version === 3 && tape.finished)) fail();
        if (final.strategy && tape.finished && !same(final.strategy,evidence(final.strategy,tape))) fail();
      }
    });
    if (posted !== f.finals.length || tapes !== Object.keys(f.recordings).length) fail();
    if (f.active) {
      const a = f.active;
      const fixture = nextGame(p);
      if (a.gameId !== fixture.id || !season().validStarters(world,a.starterIds)) fail();
      if (posted >= Math.max(allowance(),END11)) {
        if (a.mode !== 'play' || !a.game || a.ticket || a.strategy || a.strategyVersion !== undefined ||
            !f.training?.plan || !same(a.orders,training().instructions(state))) fail();
      } else if (a.orders) fail();
      else if (posted >= Math.max(allowance(),END10)) {
        if (fixture.home !== 0 || a.mode !== 'play' || !a.game || a.strategy || a.strategyVersion !== undefined) fail();
        checkSale(a.ticket,posted-END10+1,view.schedule.find(g=>g.id===a.gameId),null);
      } else if (a.ticket !== undefined) fail();
      else if (posted >= allowance()) {
        if (!a.game) fail();
        checkStrategy(a,posted-WINDOW+1,world.sportKey);
      } else if (a.strategy || a.mode || a.strategyVersion !== undefined) fail();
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
    return windowView(world,through9(state),0,allowance());
  }
  function project10(world,state) {
    if (!complete(state)) return {next:null,results:[],summary:null};
    return windowView(world,through10(state),WINDOW,END10);
  }
  function project11(world,state) {
    if (!complete10(state)) return {next:null,results:[],summary:null,history:[],context:null};
    return windowView(world,through11(state),END10,END11);
  }
  function project13(world,state) {
    if (!complete11(state) || !state.boardReports?.meeting3?.confirmed) fail();
    return windowView(world,state,END11,END13);
  }
  function windowView(world,state,start,end) {
    const f = state.fixtures || create(), p = poll(state);
    const finals = f.finals.slice(start,end);
    const pending = practice().ready(state.practice) && f.finals.length < end;
    // Decode the ledger once for the scouting report, standings and ticket
    // context. Only the relevant two results are included in this window.
    const view = (pending || finals.length) && season().extendedHistory(world,p.segments);
    const saved = pending && start === END11 && !f.active ? {starterIds:availableLineup(world,state)} : f.active;
    const next = pending ? broadcast(world,state,p,saved,stage(f.active),start === WINDOW ? finals.length+1 : 0,view) : null;
    const results = finals.map(final=>{
      const game = view.games.find(g=>g.id===final.gameId);
      const h = f.rounds.find(r=>r.history.round===game.round).history;
      const rankings = ranking().rank(h.after,h.formula);
      const standings = polls().standings(view.teams,view.games.filter(g=>g.round<=game.round),world.sportKey);
      const {wins,losses,draws} = standings.find(t=>t.teamId==='student');
      const result = {gameId:final.gameId,mode:final.mode,minutes:final.minutes,game,
        teams:view.teams,standings,rankings,record:{wins,losses,draws}};
      if (final.strategy) result.strategy = final.strategy;
      if (final.ticket) result.ticket = final.ticket;
      return result;
    });
    const page = {next,results:copy(results),summary:start ? null : copy(f.summary)};
    if (start === WINDOW) page.summary = complete10(state) || null;
    if (start === END11) {
      page.summary = complete13(state) || null;
      if (next) next.mode = f.active?.mode || null;
      Object.assign(page,training().project(world,state,view,regulars(state)));
    }
    if (start === END10) {
      const fixture = next ? nextGame(p) : null;
      if (fixture && fixture.home !== 0) fail();
      if (next) next.mode = f.active?.mode || null;
      page.summary = complete11(state) || null;
      Object.assign(page,tickets().project(world,state,fixture,view));
    }
    return page;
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
  return {apply,append,delta,complete,validate,project,replay,history,poll,formFor,applyForm,simulate,
    complete10,has10,clear10,through9,project10,complete11,has11,clear11,through10,project11,
    complete13,clear13,through11,project13};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = FixtureCore;
