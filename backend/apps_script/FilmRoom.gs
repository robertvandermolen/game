/* Film Room v1. A single read-only pass over a posted engine-3 recording.
 * No simulation source, optimizer, student preference or coaching grade. */
var FilmRoom = (function () {
  'use strict';

  // The drill is the use of practice time. A and B are future instructions,
  // independent of the playbook alternatives available during a real game.
  const catalog = Object.create(null);
  function sport(prefix) {
    return function (key, title, drill, help, first, a, second, b) {
      const skill = prefix + '-' + key;
      catalog[skill] = {skill, title, drill, help, emphases:[
        {id:skill + '-a', label:first, detail:a},
        {id:skill + '-b', label:second, detail:b}
      ]};
    };
  }
  const diamond = sport('diamond');
  diamond('pitch', 'The pitch choice', 'Pitch location', 'A pitch in the strike zone can put the pitcher ahead in the count. The count lists balls first, then strikes.',
    'Locate the fastball', 'Hit a corner of the strike zone with speed.',
    'Change speeds', 'Throw a slower pitch with the same arm motion and keep it in the zone.');
  diamond('finish', 'One strike away', 'Two-strike pitching', 'With two strikes, one more strike ends the at-bat. A foul ball can keep the hitter alive.',
    'Aim for the edge', 'Target the edge of the zone to invite a swing and miss.',
    'Pitch for contact', 'Position the defense and aim for contact the fielders can handle.');
  diamond('bat', 'Swing or take?', 'Pitch selection at the plate', 'Taking a pitch means letting it pass. Four balls earn a walk to first base.',
    'Work the count', 'Let pitches near the edge go until the pitcher comes into the zone.',
    'Attack early', 'Choose one part of the zone and swing at the first pitch there.');
  diamond('protect', 'Two strikes on the hitter', 'Protect the plate', 'A third strike ends this turn at bat. A shorter swing gives the hitter more time to read the pitch.',
    'Shorten the swing', 'Keep the bat close to the body and make contact with pitches in the zone.',
    'Let it go', 'Recognize pitches moving out of the zone and stop the swing.');
  diamond('advance', 'The extra base', 'Baserunning signals', 'A runner can advance on the hit or stop before a fielder can tag them out.',
    'Read the fielder', 'Check how far the fielder is from the base before turning the corner.',
    'Stop and retreat', 'Read the stop signal and return to the previous base under control.');
  diamond('relay', 'The outfield throw', 'Throws from the outfield', 'A cutoff is a relay through another fielder. It shortens a long throw and helps the defense reach the runner.',
    'Throw directly', 'Set the feet toward the base and throw straight there when in range.',
    'Line up the cutoff', 'Put an infielder between the ball and the target for a shorter relay.');
  diamond('runners', 'Two runners in motion', 'Choose the out', 'A tag can retire one runner while another run scores. The timing matters, especially with two outs.',
    'Protect home', 'Line up the throw to the catcher to tag the lead runner.',
    'Take the closer out', 'Watch the lead runner while throwing to the more accessible base.');
  diamond('error', 'A loose ball in the field', 'Control the first touch', 'A clean catch and transfer gets the ball into the throwing hand. A teammate behind the play limits the next advance.',
    'Secure the ball', 'Field the ball cleanly and bring it to the throwing hand before moving.',
    'Back up the play', 'Move behind the target and keep the next runner from advancing.');
  diamond('escape', 'The pitch gets away', 'Recover a loose pitch', 'A loose pitch can let a runner advance. The catcher and pitcher can cover the ball and home plate together.',
    'Block the pitch', 'Get the body behind the ball to keep it in front of the catcher.',
    'Cover home', 'Send the pitcher to home plate while the catcher recovers and calls the throw.');

  const basketball = sport('basketball');
  basketball('create', 'Creating space', 'Free a teammate', 'A screen is a stationary teammate in a defender’s path. It can clear a lane to the basket.',
    'Time the cut', 'Wait until the screen is set, then run close past it toward the basket.',
    'Spread the floor', 'Move away from the middle so the ball handler can drive inside.');
  basketball('shot', 'Shoot or pass?', 'Shot selection', 'A shot from inside the arc is worth two points. Passing to a teammate outside the arc can open a three-point shot.',
    'Finish inside', 'Get close to the basket and finish before a second defender arrives.',
    'Pass back out', 'Spot the open teammate outside when another defender moves inside.');
  basketball('shape', 'Protect the lane', 'Defensive positioning', 'The lane is the area in front of the basket. Moving toward the ball can leave space behind a defender.',
    'Pressure the ball', 'Move with the ball handler and keep hands clear of contact.',
    'Stay between', 'Slide between the attacker and the basket to take away the drive.');
  basketball('help', 'Send a second defender?', 'Help defense', 'Help defense means leaving one player to stop another. The player left open may receive the next pass.',
    'Close the lane', 'Step across early to meet the attacker near the basket.',
    'Recover outside', 'Turn and get back to the open shooter as the pass goes out.');
  basketball('break', 'Out on the break', 'Attack in transition', 'A fast break is an attack before the defense has time to get back in position.',
    'Go to the rim', 'Push the ball up the middle and attack the basket before defenders set.',
    'Lead the runner', 'Pass ahead of a running teammate for a finish in stride.');
  basketball('retreat', 'A race back on defense', 'Stop the fast break', 'A fast break gives the other team a chance to attack before defenders are set.',
    'Protect the basket', 'Sprint to the basket first and meet the closest attacker.',
    'Find the shooter', 'Locate the outside shooter and close the passing lane.');
  basketball('putback', 'Another look at the basket', 'Offensive rebounds', 'An offensive rebound gives the shooting team another chance after a miss.',
    'Finish in traffic', 'Keep the ball high and shoot quickly among defenders.',
    'Reset the offense', 'Protect the ball and look outside for an open teammate.');
  basketball('recover', 'An extra shot to defend', 'Defend a second chance', 'The other team recovered its own miss. A defender can get between the shooter and the basket before the next shot.',
    'Box out', 'Find a player and hold rebounding position between them and the basket.',
    'Find the next shooter', 'Turn toward the ball and recover to the open shooter.');
  basketball('handle', 'Ball under pressure', 'Protect possession', 'A turnover gives the ball to the other team. A pivot keeps one foot in place to turn safely and find a pass.',
    'Protect the dribble', 'Keep the body between defender and ball, then pivot on one foot.',
    'Find an outlet', 'Move a teammate into clear space and make the pass earlier.');
  basketball('clock', 'Stop the clock?', 'Late-game fouling', 'A foul can stop the clock. In the bonus, a defensive foul may also give the opponent free throws.',
    'Stop the clock', 'Rehearse when to use a legal play on the ball to draw a whistle.',
    'Defend cleanly', 'Stay in front without reaching and secure the rebound.');
  basketball('lead', 'Protect a late lead', 'Keep the ball under pressure', 'When a team leads, avoiding a steal can matter as much as taking a shot.',
    'Find a receiver', 'Get the ball to a reliable receiver before the defense traps the passer.',
    'Build a second outlet', 'Bring another teammate into view if the first route closes.');
  basketball('fouls', 'Foul trouble', 'Adjust the matchup', 'Too many personal fouls can force a player out of the game. A reserve may need to take over that assignment.',
    'Hold legal position', 'Move into position early and keep both arms straight up.',
    'Switch assignments', 'Walk the reserve through who to guard on the next possession.');

  const soccer = sport('soccer');
  soccer('pass', 'A run behind the defense', 'Time the pass and run', 'Offside depends on the runner’s position when a teammate plays the ball. The timing of the pass and run matters.',
    'Delay the run', 'Start a step deeper and accelerate as the pass leaves the passer’s foot.',
    'Switch to the wing', 'Find a teammate near the sideline when the middle closes.');
  soccer('deny', 'A break to stop', 'Cover the passing lanes', 'A passing lane is the space between a passer and receiver. Closing one route can leave another open.',
    'Close the middle', 'Step into the central route before the forward can receive the pass.',
    'Track the wide runner', 'Stay alongside the runner moving up the wing.');
  soccer('create', 'Room on the wing', 'Create the shot', 'A cross is a pass from the side across the front of goal. A trailing teammate arrives behind the first runner.',
    'Cross in front', 'Send the ball across goal where the first runner can meet it.',
    'Pull it back', 'Pass back toward a teammate arriving behind the play.');
  soccer('finish', 'One look at goal', 'Shot placement', 'The keeper can cover more of the goal by coming forward, leaving room for a shot overhead.',
    'Aim low across goal', 'Place the shot low toward the corner farthest from the ball.',
    'Lift the shot', 'Chip the ball over the keeper when the keeper moves forward.');
  soccer('keeper', 'The keeper’s read', 'Keeper positioning', 'The goalkeeper can stay central to react to either side or move early to cover a corner.',
    'Hold the center', 'Stay balanced and watch the shooter’s foot before moving.',
    'Commit to a corner', 'Push toward the corner as soon as the shooter gives a clear cue.');
  soccer('restart', 'Our attacking restart', 'Find a runner on a restart', 'A corner kick or throw-in puts the ball back in play. A short option draws defenders away from deeper runners.',
    'Offer a short outlet', 'Move close enough for a quick pass back into play.',
    'Time the longer run', 'Start away from the target and arrive as the ball comes in.');
  soccer('mark', 'Their attacking restart', 'Mark a restart', 'Marking means staying close to an opponent to deny a pass. One runner may move short while another runs behind.',
    'Deny the short pass', 'Stay between the nearest receiver and the ball.',
    'Cover the deeper run', 'Track the runner moving behind the first defender.');
  soccer('place', 'A kick at goal', 'Place the set kick', 'A direct free kick or penalty lets the kicker shoot directly at goal from a stationary ball.',
    'Pick a corner', 'Rehearse the same approach and aim just inside the chosen post.',
    'Read the keeper', 'Watch the keeper’s first move and adjust placement.');
  soccer('save-kick', 'Face the set kick', 'Defend the kick', 'The goalkeeper reads the kicker’s approach to a stationary ball before deciding when to move.',
    'Wait for contact', 'Stay balanced on the line for a late read of the shot.',
    'Move on a cue', 'Commit when the approach gives away a clear direction.');
  soccer('follow', 'A second ball near goal', 'Follow up the shot', 'A rebound is a loose ball after a shot. The first player there can get another chance to score.',
    'Follow immediately', 'Run toward the likely rebound as the first shot is taken.',
    'Arrive late', 'Hold back a step to collect a ball that bounces past the first runner.');
  soccer('clear', 'A loose ball near goal', 'Defend the rebound', 'A rebound can leave the goalkeeper out of position and give the attack another shot.',
    'Control the first save', 'Catch the ball or turn it away from the center of goal.',
    'Clear the danger', 'Send a defender toward the rebound to move it away from goal.');
  soccer('deflect', 'A deflection near goal', 'Cover a blocked shot', 'A block can redirect the ball in front of goal. The keeper and defenders need to cover the new angle.',
    'Guard the goal', 'Keep a second player behind the defender who steps toward the shot.',
    'Clear to the side', 'Redirect loose balls toward the sideline and away from goal.');
  soccer('foul', 'The whistle and restart', 'Defend without contact', 'A foul stops play and can give the opponent a kick at goal. The defense has to get back into position.',
    'Slow the attack', 'Stay goal-side and delay the attacker without contact.',
    'Reset at the whistle', 'Identify the kicker and organize defenders before the restart.');

  const volleyball = sport('volleyball');
  volleyball('serve', 'The service target', 'Place the serve', 'A serve starts the rally. In this game an ace lands untouched and wins a point.',
    'Aim for the corner', 'Drive the serve into space behind a receiver.',
    'Find the middle', 'Repeat a controlled serve over the center of the net.');
  volleyball('receive', 'Short serve or deep?', 'Read the serve', 'A seam is the gap between receivers. Calling the ball early helps control the first pass.',
    'Move forward', 'Read a short approach and step toward the net.',
    'Protect the back line', 'Hold enough depth for the long serve and call who covers the gap.');
  volleyball('set', 'Which hitter gets the set?', 'Set up the hitter', 'A set lifts the ball for the next hitter. Changing the timing can leave fewer blockers in the way.',
    'Run a quick middle', 'Time a low, fast set with the middle hitter’s jump.',
    'Go outside', 'Lift the set toward the sideline for an outside hitter.');
  volleyball('attack', 'A hitter faces the block', 'Attack past the block', 'Blockers jump at the net to stop the hit. A tip is a softer touch just over their hands.',
    'Hit across court', 'Drive the ball diagonally into open space.',
    'Tip behind the block', 'Use a soft touch to drop the ball behind the blockers.');
  volleyball('defend', 'Read the hitter', 'Cover an attack', 'A block stops the ball at the net. A dig keeps a hard attack in play from farther back.',
    'Close the block', 'Bring the blockers together in the line of the hit.',
    'Cover the soft shot', 'Drop back enough to reach the ball behind the block.');
  volleyball('rescue', 'One touch left', 'Rescue a difficult pass', 'A team normally has three touches to return the ball. On the last touch the ball must cross the net.',
    'Buy time', 'Send a high ball safely over so teammates can reset.',
    'Make them move', 'Aim away from the easiest pass to their setter.');
  volleyball('loose', 'A ball at the net', 'Recover an overpass', 'An overpass crosses the net before the attack is set up. The other team can send it straight back.',
    'Recover at the net', 'Move the closest player into position for a quick block.',
    'Set the back row', 'Spread the back row for the immediate return.');
  const faults = {
    'foot-fault':['Foot on the line', 'Leave room behind the end line and serve before stepping forward.'],
    rotation:['Starting positions', 'Check the order of teammates before the serve.'],
    'net-touch':['Contact with the net', 'Jump straight up and land clear of the net.'],
    'double-touch':['Two touches by one player', 'Release the set cleanly with both hands together.'],
    'four-touches':['A fourth touch', 'Send the ball across on the third touch.']
  };
  Object.keys(faults).forEach(function (kind) {
    const fault = faults[kind];
    volleyball(kind, fault[0], 'Prevent a fault', 'A fault ends the rally and awards a point to the other team.',
      'Repeat the legal motion', fault[1],
      'Call assignments', 'Name the next player and count touches aloud during the rally.');
  });

  const football = sport('football');
  football('snap', 'The play at the line', 'Read the defense', 'The snap starts the play. Pressure near the line can leave space for a longer pass.',
    'Make the short gain', 'Use a quick route against pressure to move the ball a few yards.',
    'Stretch the field', 'Send a receiver deeper when defenders crowd the line.');
  football('read', 'The quarterback’s read', 'Find a receiver', 'After the snap the quarterback can pass to an open receiver or run if both routes close.',
    'Release quickly', 'Find the uncovered receiver and throw before the defender can recover.',
    'Escape pressure', 'Practice a running lane when both passing routes close.');
  football('stop', 'Run or pass?', 'Defensive coverage', 'Covering the deep pass can leave room for a short run. Closing a running lane can open space behind it.',
    'Close running lanes', 'Fill the gaps between blockers as the runner approaches.',
    'Guard the deep route', 'Keep the farthest receiver in front of the defense.');
  football('fourth', 'The fourth-down choice', 'Fourth-down options', 'On fourth down, missing the line to gain usually turns the ball over. A kick offers a different use of the down.',
    'Reach the marker', 'Run a route just beyond the line needed to keep the drive alive.',
    'Organize the kick', 'Rehearse the available kick and assign coverage if the ball comes back.');
  football('fourth-stop', 'One down to hold', 'Defend fourth down', 'The offense must reach the marker to keep the ball. A stop can end the drive.',
    'Guard the marker', 'Close space around the line the offense needs to reach.',
    'Stay deep', 'Keep a defender with the deeper receiver.');
  football('kick', 'Setting the field', 'Kickoff placement', 'Kickoff coverage means closing the open space as the returner catches the ball.',
    'Kick deep', 'Send the kick deep as teammates spread across the field.',
    'Aim toward the boundary', 'Kick near the sideline to narrow the return lane.');
  football('return', 'A lane on the kickoff', 'Kickoff returns', 'The returner can follow blockers inside or try to reach open space near the sideline.',
    'Follow the blocks', 'Wait for the inside lane to open behind the first blocker.',
    'Find the outside lane', 'Turn toward open space near the sideline before coverage arrives.');
  football('punt', 'Fielding the punt', 'Punt returns', 'A punt gives up possession for field position. A fair catch protects the receiver and ends the play at the catch.',
    'Secure the catch', 'Signal for a fair catch when defenders are close.',
    'Set up the return', 'Call the lane and line up blockers when there is room to run.');
  football('goal', 'A kick for three', 'Defend a field goal', 'A field goal is worth three points. A defender can pressure the kick from the edge or through the middle.',
    'Rush the edge', 'Time the outside rush to reach the kick.',
    'Push through the middle', 'Create pressure between the inside blockers.');
  football('kick-choice', 'Inside kicking range', 'Field goal decisions', 'A field goal attempts to score three points in one play. Running another play first risks using up the clock.',
    'Set up the kick', 'Get the kicking unit in position and rehearse the snap and hold.',
    'Keep the drive alive', 'Rehearse the short route and get out of bounds to save time.');
  football('try', 'One point or two?', 'After-touchdown choices', 'The try after a touchdown offers one point for a kick or two for reaching the end zone on a play.',
    'Rehearse the kick', 'Coordinate the snap, hold and kick for the extra point.',
    'Go for two', 'Time the short route into the end zone in tight space.');
  football('two', 'Two points in overtime', 'Two-point conversion', 'On this try, crossing the goal line on one play is the only way for the offense to score.',
    'Attack inside', 'Follow an inside block toward the goal line.',
    'Use the outside', 'Move a receiver into space near the edge of the end zone.');
  football('try-stop', 'One play to defend', 'Defend the try', 'The defense has one chance to prevent points on the try.',
    'Stop the quick play', 'Close down the immediate threat at the line.',
    'Cover the end zone', 'Stay with the receiver to take away the second option.');
  football('loose', 'Possession changes hands', 'React to a turnover', 'An interception, lost fumble or blocked kick can turn the offense into defenders in an instant.',
    'Protect the ball', 'Secure the exchange before moving upfield.',
    'Organize pursuit', 'Call out the new ball carrier and cover the path to the end zone.');
  football('flag', 'The enforced flag', 'Reset after a penalty', 'An accepted penalty changes the official spot. The apparent gain before enforcement may disappear.',
    'Rehearse legal technique', 'Repeat the movement that drew the flag within the rules.',
    'Reset at the new spot', 'Call the down, distance and assignments after enforcement.');

  const live = () => typeof LiveFilm !== 'undefined' ? LiveFilm : require('../../site/assets/live-film.js');
  const familyOf = key => key.replace(/^(mens|womens)-/, '').replace(/^(baseball|softball)$/, 'diamond');
  const units = {football:'series', basketball:'possession', soccer:'attack', volleyball:'rally', diamond:'at-bat'};
  const tight = {football:8, basketball:3, soccer:1, volleyball:2, diamond:1};
  const types = row => row ? row.kinds.map(k => k[0]) : [];
  const onTeam = (row, kind) => row.kinds.some(k => k[0] === kind && k[1] === 0);
  const count = x => Number.isSafeInteger(x) && x >= 0;
  const pair = a => Array.isArray(a) && a.length === 2 && a.every(count);
  const chance = n => Number.isFinite(n) && n >= 0 && n <= 1;
  const label = s => typeof s === 'string' && !!s.trim();
  const sameScore = (a,b) => pair(a) && a[0] === b[0] && a[1] === b[1];
  function same(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => same(a[k], b[k]));
  }
  function check(ok) {
    if (!ok) throw new Error('The saved observations do not match the replay.');
  }
  function ownerOf(game,i) {
    const row = game.tape[i];
    if (row.automatic === true) return row.callIndex === null ? 'staff' : null;
    const call = game.calls[row.callIndex];
    return row.automatic === false && count(row.callIndex) && call && call.eventIndex === i &&
      call.selection === row.play && call.outcome === row.outcome ? 'student' : null;
  }
  function playable(game) {
    return game && game.version === 3 && game.statsVersion === 4 && game.finished && !game.pending &&
      Array.isArray(game.tape) && game.tape.length && Array.isArray(game.calls) && game.calls.length >= 8 &&
      pair(game.tape[game.tape.length-1]?.score) && sameScore(game.score,game.tape[game.tape.length-1].score);
  }
  function matchesSport(game,sport) {
    const d = game.details;
    if (!d) return false;
    switch (sport) {
      case 'baseball': return d.regulationInnings === 9;
      case 'softball': return d.regulationInnings === 7;
      case 'football': return d.quarters === 4;
      case 'mens-basketball': return d.regulationMinutes === 40 && /^1st half/.test(game.tape[0].period);
      case 'womens-basketball': return d.regulationMinutes === 40 && /^Q1/.test(game.tape[0].period);
      case 'mens-soccer': case 'womens-soccer': return d.regulationMinutes === 90;
      case 'mens-volleyball': case 'womens-volleyball': return Array.isArray(d.sets);
      default: return false;
    }
  }
  function scoreOfSet(game,board,row) {
    const number = board[5] + board[6] + 1;
    const final = row.kinds.find(k => k[0] === 'set-end' || k[0] === 'match-end');
    if (!final) return false;
    // The next scoreboard shows either 0–0 or sets won. Verify the actual
    // last point against the archived set score before using it as a cue.
    const points = game.details.sets[number-1];
    check([0,1].includes(final[1]) && sameScore(points,row.scoreBefore.map((v,i) => v + +(i === final[1]))) &&
      points[final[1]] >= (number === 5 ? 15 : 25) && points[final[1]] - points[1-final[1]] >= 2);
    return true;
  }

  // The engine-3 board roles, pre-play grid and decoded shot codes identify
  // each phase. No inference from headlines, gradients or postgame winners.
  function classify(family, board, scene, row, prior) {
    const grid = scene.grid, us = grid.us, role = board[4], events = types(row);
    const has = (...list) => list.some(k => events.includes(k));
    const priorEvents = types(prior);
    if (family === 'diamond') {
      if (!us && has('wild-pitch','passed-ball')) return 'escape';
      if (!us && has('bobble','infield-throw','dropped-fly','outfield-throw')) return 'error';
      if (scene.choices.length === 2) {
        if (us) return 'advance';
        // Engine 3 exposes the intended receiver in the second option.
        return scene.choices[1].name === 'Throw to second' ? 'runners' : 'relay';
      }
      return us ? (grid.strikes === 2 ? 'protect' : 'bat') : (grid.strikes === 2 ? 'finish' : 'pitch');
    }
    if (family === 'basketball') {
      if (onTeam(row,'foul-trouble') || onTeam(row,'foul-out')) return 'fouls';
      if (us && (has('travel','double','held','out','clock','charge','steal'))) return 'handle';
      if (scene.coach.closeLate && scene.choices.length === 3) return us ? 'lead' : 'clock';
      if (has('setup')) return us ? 'create' : 'shape';
      if (priorEvents.includes('fast-break')) return us ? 'break' : 'retreat';
      if (priorEvents.includes('second-chance')) return us ? 'putback' : 'recover';
      return us ? 'shot' : 'help';
    }
    if (family === 'soccer') {
      if (!us && has('soccer-own-goal')) return 'deflect';
      if (has('soccer-penalty','soccer-free-kick')) return us ? 'place' : 'save-kick';
      if (has('soccer-rebound-shot')) return us ? 'follow' : 'clear';
      if (has('soccer-corner','soccer-throw-in')) return us ? 'restart' : 'mark';
      if (!us && has('soccer-foul') && has('soccer-free-setup','soccer-penalty-setup')) return 'foul';
      if (role === 'Shooting' || role === 'Goalkeeper') return us ? 'finish' : 'keeper';
      if (us && prior && priorEvents.includes('soccer-pass') && prior.side === 0) return 'create';
      return us ? 'pass' : 'deny';
    }
    if (family === 'volleyball') {
      const fault = Object.keys(faults).find(k => onTeam(row,k));
      if (fault) return fault;
      if (has('overpass')) return 'loose';
      return {Setting:'set', Receiving:'receive', Serving:'serve', Recovery:'rescue',
        Defending:'defend', Attacking:'attack'}[role];
    }
    if (family === 'football') {
      if (grid.kind === 'penalty') return null;
      if (has('enforcement')) return onTeam(row,'enforcement') ? 'flag' : null;
      if (us && has('pick','fumble','blocked-fg','blocked-punt','blocked-pat')) return 'loose';
      if (grid.kind === 'read') return 'read';
      if (grid.kind === 'kick') return us ? 'kick' : 'return';
      if (grid.kind === 'try') return us ? (grid.ot >= 2 ? 'two' : 'try') : 'try-stop';
      if (grid.kind === 'goal' || grid.kind === 'punt') return grid.kind;
      if (grid.kind === 'snap') {
        if (grid.n === 4) return us ? 'fourth' : 'fourth-stop';
        if (us && has('field-goal','field-goal-miss')) return 'kick-choice';
        return us ? 'snap' : 'stop';
      }
    }
    return null;
  }
  function situation(family, board, scene, row) {
    const g = scene.grid, role = board[4];
    const info = row.clock.replace(/\s+/g,' '), phase = row.period.replace(/\s+•\s+/, ' · ');
    let context = [role,info];
    if (family === 'diamond') {
      const bases = g.bases.map((id,j) => id ? ['1st','2nd','3rd'][j] : '').filter(Boolean);
      context = [role,info,bases.length ? 'On ' + bases.join(', ') : 'Bases empty'];
      // Targeted pitch labels omit the location. The recorded aim restores
      // the original location text in the kicker without changing the call.
      if (row.aim) context.push(scene.kicker.split(' /')[0].split(' · ')[1].trim());
    } else if (family === 'soccer') {
      if (types(row).some(k => ['soccer-corner','soccer-throw-in','soccer-penalty','soccer-free-kick'].includes(k))) {
        context = [info, (g.us ? 'Our ' : 'Their ') + scene.kicker.split('  /')[0].toLowerCase()];
      } else context = [info,role];
    } else if (family === 'volleyball') context = [info,role];
    else if (family === 'football' && g.n) context = [g.us ? 'Our ball' : 'Their ball',info];
    return {phase, context:context.join(' · ')};
  }

  // Identify the exact target separately for each kick or conversion option.
  // In particular a fourth-down pass and a made field goal are different events.
  function optionsAt(family, scene, personal) {
    const grid = scene.grid, metric = scene.metric;
    const football = family === 'football' && grid.us;
    const snap = football && grid.kind === 'snap' && (grid.n === 4 || metric === 'Chance of the stated result');
    const afterSix = football && grid.kind === 'try' && grid.ot < 2;
    const options = scene.choices.map((o,i) => {
      let target = metric;
      if (snap) {
        if (i === 2) target = grid.y <= 40 ? 'Make the field goal' : 'Punt for 30+ net yards';
        else if (grid.n === 4) target = grid.to ? 'Reach the first down' : 'Score a touchdown';
        else {
          const needed = grid.y-grid.to;
          const yards = grid.n === 1 ? Math.min(4,needed) : grid.n === 2 ? Math.ceil(needed/2) : needed;
          target = 'Gain ' + yards + '+ yards';
        }
      } else if (afterSix) target = i === 0 ? 'Kick for one point' : 'Convert for two points';
      else if (family === 'diamond' && scene.choices.length === 2 && grid.us)
        target = i === 0 ? 'Safe at the next base' : 'Safe while holding';
      else if (family === 'diamond' && scene.choices[1].name === 'Throw to second')
        target = i === 0 ? 'Out at home' : 'Out at second';
      else if (family === 'basketball' && metric === 'Chance to score') target = 'Score on this play';
      const description = [o.desc, o.detail].filter(Boolean).join(' ');
      if (personal) {
        const saved = personal.options[i];
        check(saved && saved.id === 'play-'+i && saved.label === o.name && saved.description === description &&
          (saved.display || '') === (o.display || '') && (o.display || saved.chance === o.p) &&
          saved.playerId === (o.playerId || grid.actorId || null));
      }
      return {label:o.name, target, chance:o.display ? null : o.p, display:o.display || '', description};
    });
    const comparable = options.every(o => chance(o.chance) && o.target === options[0].target) &&
      !(family === 'diamond' && options.length === 2 && (grid.us || options[1].label === 'Throw to second'));
    return {options, comparable, metric:comparable ? options[0].target : metric};
  }

  function verified(game,input) {
    const family = familyOf(input.sportKey), film = live().open(input);
    const episodes = [], candidates = [], menus = new Map();
    const start = read => {
      film.start(read); film.stop();
      if (film.s.scene.ceremony) { film.run(0,read); film.stop(); }
    };
    const samples = a => Array.isArray(a) && a.every(x => count(x) && x < 4294967296);
    check(samples(game.opening));
    film.replay(game.opening,start)();
    let previousKey, episode, previousStage;
    for (let i = 0; i < game.tape.length; i++) {
      const row = game.tape[i], prior = game.tape[i-1];
      check(film.s.mode === 'turn' && samples(row.film));
      film.aim(row.aim);
      const {scene,board} = film.s, grid = scene.grid, key = scene.coach && scene.coach.key;
      check(scene.choices[row.choice] && row.play === 'play-'+row.choice &&
        sameScore(row.scoreBefore,board) && board[2] === row.period && (board[3] || board[4]) === row.clock &&
        (!grid || typeof grid.us !== 'boolean' || row.side === +!grid.us) &&
        same(film.active(),row.active));
      const stage = grid && grid.kind;
      const follow = family === 'football' && (stage === 'read' || stage === 'penalty' ||
        (stage === 'punt' || stage === 'goal') && previousStage === 'snap' && prior.side === row.side);
      const breakaway = family === 'basketball' && types(prior).includes('fast-break');
      if (!episode || (!follow && !breakaway && (!key || key !== previousKey))) {
        episode = {start:i,end:i};
        episodes.push(episode);
      }
      episode.end = i;
      previousKey = key;
      previousStage = stage;
      const owner = ownerOf(game,i), call = owner === 'student' ? game.calls[row.callIndex] : null;
      const before = prior || call || input;
      let candidate = null;
      if (key && scene.coach.unit === units[family] && grid && owner && row.title === scene.choices[row.choice].name &&
          label(row.outcome) && label(scene.metric) && scene.choices.length >= 2 && scene.choices.length <= 4 &&
          scene.choices.every(o => label(o.name) && !o.display && chance(o.p))) {
        if (call) check(scene.metric === call.metric && call.options.length === scene.choices.length &&
          call.title === scene.title && call.eventIndex === i && sameScore(call.event.scoreBefore,board));
        const name = classify(family,board,scene,row,prior);
        const skill = family + '-' + name;
        if (catalog[skill]) {
          const comparison = optionsAt(family,scene,call);
          // The denominator describes the opportunities, never the outcome.
          // Keep the same role, participants, legal menu, target and horizon.
          const signature = JSON.stringify([board[4],stage,scene.metric,grid.actorId,grid.n,row.aim,
            scene.choices.map((o,k) => [o.name,o.playerId,comparison.options[k].target])]);
          if (!menus.has(signature)) menus.set(signature,{total:0,n:[0,0,0,0]});
          const menu = menus.get(signature);
          menu.total++; menu.n[row.choice]++;
          const setWon = family === 'volleyball' && scoreOfSet(game,board,row);
          // Use identical graph endpoints for either caller, including the
          // very first choice. A personal snapshot may also contain a more
          // specific pre-call estimate, which remains available in Compare.
          const movement = i === game.tape.length-1 ? 0 : Math.abs(row.win - (prior || input).win);
          const points = family === 'volleyball' ? setWon : row.score.some((v,j) => v > board[j]);
          const close = Math.abs(board[0]-board[1]) <= tight[family];
          const pressure = family === 'football' && grid.n === 4 && (stage === 'snap' || stage === 'read') ||
            family === 'diamond' && grid.bases.slice(1).some(Boolean) ||
            family === 'volleyball' && Math.max(board[0],board[1]) >= (board[5]+board[6] === 4 ? 13 : 23) ||
            family === 'soccer' && (scene.coach.urgent || name === 'place' || name === 'save-kick') ||
            family === 'basketball' && !!scene.coach.closeLate;
          const salient = row.kinds.some(([kind]) => ['soccer-offside','soccer-red','soccer-post','soccer-keeper-spill',
            'soccer-bar','soccer-save','fast-break','second-chance','block','steal','overpass','dig','ace','bad-set',
            'poor-pass','strikeout','walk','force','home-run','fumble','sack','pick'].includes(kind));
          const values = scene.choices.map(o => o.p);
          candidate = {episode, menu, skill, role:board[4], close, points, pressure:!!pressure, salient, movement,
            spread:comparison.comparable ? Math.max(...values) - Math.min(...values) : 0,
            clip:{id:'event-'+i, anchor:i, owner, origin:call ? 'recorded' : 'reconstructed',
              score:row.scoreBefore.slice(), action:row.title, outcome:row.outcome, choice:row.choice,
              win:before.win, draw:before.draw, ...situation(family,board,scene,row), ...comparison}};
        }
      }
      // Replay only what actually happened. The closing callback enforces
      // exact consumption of every sample, even when a turn has no animation.
      film.replay(row.film, read => { film.run(row.choice,read); film.stop(); })();
      check(sameScore(row.score,film.s.board) && same(film.deltas(),row.deltas) && same(film.s.shots,row.kinds));
      const outcome = film.s.text || film.s.cue?.summary || film.s.cue?.detail || film.s.scene.body || film.s.scene.title;
      if (candidate && outcome === row.outcome) {
        // A pending ruling cannot be the end of an official play. Keep it
        // in the range, with the following decision, but do not anchor it.
        if (family === 'football' && film.s.scene.grid?.kind === 'penalty') continue;
        candidates.push(candidate);
      }
    }
    check(film.s.mode === 'end' && sameScore(game.score,film.s.board) && same(film.s.details,game.details));
    return candidates;
  }

  function rank(candidates,length) {
    const chosen = [];
    for (let pass = 0; pass < 3; ++pass) {
      let best, merit = -1, distance = -1;
      for (const c of candidates) {
        if (chosen.some(a => a.episode === c.episode)) continue;
        const different = !chosen.some(a => a.skill === c.skill);
        const unit = !chosen.some(a => a.role === c.role);
        const i = c.clip.anchor;
        const stake = +c.points + .46 * +c.close + .4 * +c.pressure + 4 * Math.min(.2,c.movement);
        const repeated = c.menu.n[c.clip.choice] >= 2 && c.menu.total >= 3;
        const tactical = +c.clip.comparable + Math.min(.08,c.spread) * 2 + .12 * +c.pressure;
        // Small, stable tie variation among similarly useful plays, without
        // any random samples. A new skill always outranks another of the same.
        const salt = Math.imul(i + 379 * length, 2654435761) >>> 0;
        const focus = pass === 0 ? stake : pass === 1 ? tactical + .12 * stake : 2 * +repeated + .14 * stake;
        const score = 10 * +different + focus + .15 * +c.salient + .12 * +unit + (pass ? .72 : .08) * salt / 4294967296;
        const value = Math.round(score * 10);
        const gap = chosen.length ? Math.min(...chosen.map(a => Math.abs(i - a.clip.anchor))) : i;
        if (value > merit || value === merit && gap > distance) {
          best = c; merit = value; distance = gap;
        }
      }
      if (!best) break;
      chosen.push(best);
    }
    return chosen.sort((a,b) => a.clip.anchor-b.clip.anchor).map(c => ({
      ...c.clip, ...catalog[c.skill], start:c.episode.start, end:c.episode.end,
      n:c.menu.n[c.clip.choice], total:c.menu.total
    }));
  }

  // The official result is built from these same committed player deltas.
  // A missing denominator must never become a zero percentage.
  const totals = {
    basketball:[['fgm','fga','shot','Field goals','field goals made','shots from the floor'],
      ['ftm','fta','clock','Free throws','free throws made','attempts']],
    football:[['passCompletions','passAttempts','read','Passing','passes completed','attempts'],
      ['rushTd','rushAttempts','snap','Rushing','rushing touchdowns','rushing attempts']],
    soccer:[['shotsOnTarget','shots','finish','Shot placement','shots on target','shots'],
      ['saves','shotsFaced','keeper','Goalkeeping','saves','shots faced'],
      ['passCompletions','passAttempts','pass','Passing','passes completed','attempts']],
    volleyball:[['kills','attacks','attack','Attacking','kills','attacks'],
      ['aces','serves','serve','Serving','aces','serves']],
    diamond:[['hits','ab','bat','Batting','hits','at-bats'],
      ['strikeouts','battersFaced','finish','Pitching','strikeouts','batters faced']]
  };
  function fallback(game,family,team) {
    const facts = Object.create(null);
    const keys = totals[family].flatMap(t => t.slice(0,2));
    for (const row of game.tape) {
      if (!row || !Array.isArray(row.deltas)) return [];
      for (const delta of row.deltas) {
        if (!Array.isArray(delta)) return [];
        const [side,id,stats] = delta;
        if (side !== 0) continue;
        if (!label(id) || !stats || typeof stats !== 'object') return [];
        for (const key of keys) if (key in stats) {
          if (!count(stats[key])) return [];
          facts[key] = (facts[key] || 0) + stats[key];
        }
      }
    }
    const evidence = totals[family].find(([made,attempts]) => count(facts[attempts]) && facts[attempts] &&
      (facts[made] || 0) <= facts[attempts]);
    if (!evidence) return [];
    const [made,attempts,topic,action,unit,opportunity] = evidence;
    // Official deltas omit unchanged counters. A verified positive number
    // of attempts is necessary before a zero count can be meaningful.
    const n = facts[made] || 0, total = facts[attempts];
    return [{...catalog[family+'-'+topic], id:'totals', phase:'Team totals', context:team,
      start:null, anchor:null, end:null, choice:null, win:null, draw:null, n:null, total:null,
      action, score:game.score.slice(), outcome:n+' '+unit+' in '+total+' '+opportunity+'.',
      owner:null, origin:'totals', metric:'', options:[], comparable:false}];
  }
  function select(game,input) {
    if (!playable(game) || game.home !== input.home || !matchesSport(game,input.sportKey)) return [];
    const family = familyOf(input.sportKey);
    if (!units[family]) return [];
    let clips;
    try {
      clips = rank(verified(game,input),game.tape.length);
    } catch (_) {
      // Old, incomplete or incompatible observations must not supply clips.
      clips = [];
    }
    if (!clips.length) clips = fallback(game,family,input.teams[0].name);
    // The persisted shortlist owns its frozen copy of the menu text.
    return JSON.parse(JSON.stringify(clips));
  }

  // No reconstruction during reads or plan saves. Check immutable references,
  // menu IDs and the actual anchor even for staff rows with no personal index.
  function valid(game,clips,sportKey) {
    if (!playable(game) || sportKey && !matchesSport(game,sportKey) ||
        !Array.isArray(clips) || !clips.length || clips.length > 3) return false;
    let last = -1;
    return clips.every(c => {
      if (!c || !catalog[c.skill]) return false;
      const family = c.skill.split('-')[0], expected = catalog[c.skill];
      if (sportKey && family !== familyOf(sportKey) || Object.keys(expected).some(k => !same(c[k],expected[k])) ||
          !label(c.context) || !label(c.phase) || !label(c.outcome)) return false;
      if (c.origin === 'totals') return clips.length === 1 && same(fallback(game,family,c.context)[0],c);
      if (!count(c.start) || !count(c.end) || !count(c.anchor) || c.start <= last || c.start > c.anchor ||
          c.anchor > c.end || c.end >= game.tape.length || c.id !== 'event-'+c.anchor) return false;
      const row = game.tape[c.anchor], owner = ownerOf(game,c.anchor), prior = game.tape[c.anchor-1];
      const call = owner === 'student' ? game.calls[row.callIndex] : null;
      last = c.end;
      return !!owner && owner === c.owner && c.origin === (call ? 'recorded' : 'reconstructed') &&
        c.action === row.title && c.outcome === row.outcome && c.choice === row.choice &&
        c.phase === row.period.replace(/\s+•\s+/, ' · ') && sameScore(c.score,row.scoreBefore) &&
        count(c.n) && c.n > 0 && count(c.total) && c.n <= c.total && c.total <= game.tape.length &&
        chance(c.win) && chance(c.draw) && (!prior || c.win === prior.win && c.draw === prior.draw) &&
        label(c.metric) && typeof c.comparable === 'boolean' && Array.isArray(c.options) &&
        c.options.length >= 2 && c.options.length <= 4 && c.options[c.choice]?.label === c.action &&
        (!call || call.options.length === c.options.length) && c.options.every((o,i) => o && label(o.label) &&
          label(o.target) && typeof o.description === 'string' && chance(o.chance) && o.display === '' &&
          (!c.comparable || o.target === c.metric) && (!call || call.options[i].label === o.label &&
            call.options[i].chance === o.chance && call.options[i].description === o.description));
    });
  }
  function drill(skill) {
    return typeof skill === 'string' && catalog[skill] ? catalog[skill].drill : null;
  }
  return {select,valid,drill};
}());
if (typeof module !== 'undefined') module.exports = FilmRoom;
