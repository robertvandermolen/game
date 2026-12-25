/* Week 7 • A scheduled, student-coached contest. One recorded event stream
 * drives the broadcast, scoreboard, player box scores and decision archive.
 * The cursor advances only inside accepted start/choose mutations. */
var CoachEngine = (function () {
  'use strict';

  function fail(message) {
    var error = new Error(message);
    error.leagueCode = error.code = 'VALIDATION';
    throw error;
  }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function round(n) { return Math.round(n * 1000000) / 1000000; }
  function rng(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    return function () {
      h = (h + 0x6D2B79F5) >>> 0;
      var t = Math.imul(h ^ (h >>> 15), h | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clock(seconds) { return Math.floor(seconds / 60) + ':' + ('0' + seconds % 60).slice(-2); }
  function ord(n) { return n + (n > 10 && n < 14 ? 'TH' : ['TH','ST','ND','RD'][n % 10] || 'TH'); }
  function diff(s) { return s.score[0] - s.score[1]; }
  function margin(s) {
    var n = diff(s);
    return n ? (n > 0 ? 'Ahead by ' : 'Down ') + Math.abs(n) : 'Tied ' + s.score.join('–');
  }
  function context(input) {
    var f = input.sportKey.replace(/^(mens|womens)-/, ''), home = input.home, starters = input.starters;
    var count = {basketball:5, soccer:11, volleyball:7, football:24, baseball:9, softball:9}[f];
    if (!count || (home !== 0 && home !== 1) || !input.seed || !Array.isArray(starters) || starters.length !== 2) fail('A scheduled game and two lineups are required.');
    var people = input.players.map(function (players, i) {
      var dict = {};
      players.forEach(function (p) { dict[p.id] = p; });
      if (!Array.isArray(starters[i]) || starters[i].length !== count || starters[i].some(function (id,j,a) {
        return !dict[id] || a.indexOf(id) !== j;
      })) fail('Use a complete starting lineup.');
      return dict;
    });
    var plan = input.usageAdjustment;
    if (plan && (starters[0].indexOf(plan.starterId) === -1 || starters[0].indexOf(plan.reserveId) !== -1)) plan = null;
    var expectation = clamp((typeof input.win === 'number' ? input.win : 0.5) + (input.draw || 0) / 2, 0.1, 0.9);
    function player(side, id) { return people[side][id]; }
    function sub(side, id, used) {
      var pos = player(side, id).position, available = input.players[side].filter(function (p) {
        return p.position === pos && starters[side].indexOf(p.id) === -1 && (!used || used.indexOf(p.id) === -1);
      });
      if (!side && plan && plan.starterId === id && plan.direction === 'more') return plan.reserveId;
      var pick = available.find(function (p) { return side || !plan || p.id !== plan.reserveId || plan.direction !== 'less'; });
      return pick && pick.id;
    }
    return {
      input: input, f: f, home: home, plan: plan, starters: starters, player: player, sub: sub, prior: expectation,
      num: function (side, id) { return '#' + player(side, id).number; },
      edge: function (side) { return (expectation - 0.5) * (side ? -1 : 1); },
      // Shrink noisy rates toward a sport baseline in proportion to opportunities.
      rate: function (side, id, key, base, prior, count) {
        var a = player(side, id).stats || {}, n = a[base];
        return n > 0 && typeof a[key] === 'number' ? (a[key] + prior * count) / (n + count) : prior;
      }
    };
  }

  // Each continuation estimate is evaluated on the actual state produced by
  // ONE possible outcome. No future play is sampled for a forecast or read.
  function forecast(c, s) {
    var d = diff(s);
    if (s.finished) return {win:d > 0 ? 1 : 0, draw:d === 0 ? 1 : 0};
    var bias = Math.log(c.prior / (1 - c.prior)), time, lift = 0, spread;
    if (c.f === 'volleyball') return matchOdds(c, s);
    if (c.f === 'soccer') {
      // Independent scoring hazards for the remaining minutes. Sum the
      // joint distribution for wins and draws rather than counting half a draw.
      var chance = [0, 1].map(function (side) {
        var mean = (90 - s.n) / 90 * 1.46 * Math.exp(c.edge(side) * 1.48);
        if (side && s.counter) mean = Math.max(0.01, mean + s.counter);
        var probabilities = [Math.exp(-mean)];
        for (var i = 1; i <= 24; i++) probabilities.push(probabilities[i-1] * mean / i);
        return probabilities;
      });
      var w = 0, tie = 0;
      chance[0].forEach(function (p, i) {
        chance[1].forEach(function (q,j) { if (d+i > j) w += p*q; else if (d+i === j) tie += p*q; });
      });
      return {win:Math.min(round(w),1-round(tie)),draw:round(tie)};
    }
    if (c.f === 'basketball') {
      time = (s.limit - s.n) / 144;
      spread = 7.2 * Math.sqrt(Math.max(time, 1 / 144));
      lift = (s.limit - s.n) % 2 ? (s.side ? -0.98 : 0.98) : 0;
      if (s.limit - s.n === 1 && Math.abs(d) > 3) return {win:d > 0 ? 1 : 0,draw:0};
    } else if (c.f === 'football') {
      time = s.ot ? 0.09 : (3600 - s.elapsed) / 3600;
      spread = 8.5 * Math.sqrt(time + 0.025);
      var possession = s.tryPoint ? 0.96 : (100 - s.yard) / 100 * 5.6 - (s.down - 1) * 0.6;
      if (s.ot && s.turn === 0) possession -= 4;
      lift = (s.side ? -1 : 1) * possession;
    } else {
      var half = s.side === c.home ? 1 : 0;
      var remaining = (s.reg - s.inning) * 6 + (half ? 3 : 6) - s.outs;
      time = Math.max(0, remaining / (s.reg * 6));
      var onBase = s.bases.reduce(function (n, id, i) { return n + (id ? [0.42,0.65,0.84][i] : 0); },0);
      lift = (s.side ? -1 : 1) * ((onBase + 0.51) * [1,0.65,0.33][s.outs] - (half ? 0 : 0.51));
      spread = 1.9 * Math.sqrt(time + 0.038);
    }
    var logit = (d + lift) / spread + bias * Math.sqrt(time);
    return {win:clamp(round(1 / (1 + Math.exp(-logit))),0.000001,0.999999),draw:0};
  }
  function table(c,s,side,active,period,state,seconds) {
    return {side:side,active:active,period:period,clock:state,clockEnd:state,
      scoreBefore:s.score.slice(),seconds:seconds,targets:{},callIndex:null};
  }
  function add(e,side,id,values) {
    var row = e.deltas.find(function (a) { return a[0] === side && a[1] === id; });
    if (!row) { row = [side,id,{}]; e.deltas.push(row); }
    Object.keys(values).forEach(function (key) { if (values[key]) row[2][key] = (row[2][key] || 0) + values[key]; });
  }
  function creditTime(e,n) {
    if (n) e.active.forEach(function (ids, side) { ids.forEach(function (id) { add(e,side,id,{minutes:n}); }); });
  }
  function option(e,play,side,id,label,description,branches) {
    e.targets[play] = id;
    var total = 0, chance = 0;
    var items = branches.map(function (b,i) {
      var p = i === branches.length-1 ? round(1 - total) : round(b[1]);
      total += p; if (b[2]) chance += p;
      if (!(p >= 0 && p <= 1)) fail('A branch estimate is outside the model range.');
      return {label:b[0],chance:p,success:b[2],result:b[3]};
    });
    return {id:play,play:play,side:side,playerId:id,passerId:e.passerId,defenderId:e.defenderId,
      label:label,description:description,chance:round(chance),branches:items};
  }
  function plan(e,options,resolve,title,situation,metric,label,value) {
    if (!e.playerId) e.playerId = options[0].playerId;
    // A neutral formation, without an initial option or a route.
    return {event:e,options:options,resolve:resolve,title:title,situation:situation,
      metric:metric,contextLabel:label,contextValue:String(value)};
  }

  function basketball(c,s,r,index) {
    var a = s.side, b = 1-a, n = s.n, half = c.input.sportKey === 'mens-basketball';
    var size = n >= 144 ? 18 : half ? 72 : 36;
    var period = n >= 144 ? 'OT ' + (1 + Math.floor((n-144)/18)) : ord(1+Math.floor(n/size));
    var duration = size / 18 * 300, left = duration - Math.floor((n % size) * duration / size);
    var end = duration - Math.floor((n % size + 1) * duration / size);
    var active = c.starters.map(function (line,i) {
      var used = [];
      return line.map(function (id,j) {
        var reserve = c.sub(i,id,used);
        var direction = !i && c.plan && c.plan.starterId === id ? c.plan.direction : 'same';
        var stint = (n + j*6) % 72;
        if (!i && j === 2 && n >= 77 && n < 104) return s.wing || id;
        if (n < 10 || n >= 133 || n === 77 || !reserve || stint < 35 || stint >= 35 + ({more:27,less:6,same:15}[direction])) return id;
        used.push(reserve);
        return reserve;
      });
    });
    var e = table(c,s,a,active,period,clock(left),4.4);
    e.clockEnd = clock(end);
    var team = active[a], def = active[b], guard = team[0], three = team[1], jump = team[2];
    e.targets = {drive:guard,jumper:jump,three:three};
    e.playerId = guard;
    e.passerId = guard; e.defenderId = def[4];
    var pressure = index === 0 && n >= 27 && a === 1;
    var rotation = index === 1 && n === 77;
    // Keep a close game's last call for the final possession. A wider gap
    // calls for a shot earlier, while several possessions can still follow.
    var shot = index === 2 && !a && (n===143 || n>=125 && Math.abs(diff(s))>(n>=141?3:6));
    var wall = clamp(c.rate(b,def[4],'blocks','minutes',0.03,120),0.01,0.13);
    function attempt(play,id,label,description,points,change) {
      var pct = points === 3 ? c.rate(a,id,'threePm','threePa',0.33,32) : c.rate(a,id,'fgm','fga',0.44,50);
      var p = clamp(pct + c.edge(a)*0.13 - wall*0.48 + change,0.18,0.74);
      var o = option(e,play,a,id,label,description,[
        ['Make for '+points+' points',p,true,'made'],['Miss',0,false,'miss']
      ]);
      o.points = points;
      return o;
    }
    var options, title, situation, metric = 'Chance to make', key = 'Possession', val = c.num(a,guard);
    if (pressure) {
      title = 'How much pressure?'; metric = 'Chance of a stop';
      situation = margin(s) + '. Close the lane or chase a turnover.';
      key = 'Their ball handler';
      options = ['press','zone'].map(function (play) {
        var press = play === 'press';
        var steal = clamp(c.rate(b,def[0],'steals','minutes',0.05,150) * (press ? 3 : 0.65),0.02,0.32);
        var made = clamp(c.rate(a,guard,'fgm','fga',0.44,50) + (press ? 0.06 : -0.09) - wall,0.23,0.53);
        var o = option(e,play,b,def[0],press?'Trap the ball':'Pack the paint',
          press?'Two defenders step out. A split opens the lane.':'Force the guard to try a three.',[
            ['Steal',steal,true,'steal'],['Miss',1-steal-made,true,'miss'],['Allow '+(press?2:3)+' points',0,false,'made']
          ]);
        o.points = press ? 2 : 3;
        return o;
      });
    } else if (rotation) {
      title = 'Fresh legs?'; situation = margin(s) + '. Choose a wing for this shot and the next shift.';
      key = 'Shift length'; val = '7½ min';
      var fresh = c.sub(0,jump) || c.input.players[0].find(function(p) { return p.position === 'SF' && team.indexOf(p.id) < 0; }).id;
      options = [attempt('jumper',jump,'Keep the starter','A pull-up from the wing for two.',2,-0.025),
        attempt('three',fresh,'Bring in the reserve','The reserve checks in and spots up for three.',3,0.02)];
    } else {
      title = 'Two or three?';
      situation = n === 143 && diff(s) === -2 ? 'A two ties it. A three wins it.' : margin(s) + '. Choose the shot.';
      if (n === 143 && diff(s) < 0 && diff(s) >= -3) {
        key = 'Chance to win in overtime'; val = Math.round(100 * forecast(c,{score:[0,0],n:144,limit:162,side:1}).win) + '%';
      }
      if (!shot) {
        var x = r();
        if (x < 0.38) jump = team[r() < 0.5 ? 3 : 4];
        if (x > 0.68 && r() < 0.4) three = team[2];
      }
      options = [attempt('drive',guard,'Drive to the basket','The guard attacks the right side for two.',2,0.135),
        attempt('jumper',jump,'Pull-up jumper','The ball goes inside the arc for two.',2,0.015),
        attempt('three',three,'Corner three','A drive draws help before the kick to the corner.',3,0.015)];
      if (!shot) options = [options[Math.floor(r()*options.length)]];
    }
    return plan(e,options,function (q,v,o,t) {
      var id = pressure ? guard : o.playerId;
      if (rotation) { q.wing = id; v.active[0][2] = id; }
      v.playerId = id; var name = c.num(a,id), g = c.num(a,guard);
      v.title = n === 143 ? 'Last possession' : pressure ? 'Defensive stand' : o.label;
      v.description = pressure ? o.description : margin(s) + '. ' + o.description;
      v.beats = [[0,g+' sets up at the top.'],[0.38,g+(pressure?' faces the defense.':' drives right.')]];
      if (id !== guard) v.beats.push([0.64,g+' passes to '+name+'.']);
      var isThree = o.points === 3;
      if (t.result === 'steal') {
        add(v,a,id,{turnovers:1}); add(v,b,def[0],{steals:1});
        v.headline = 'Ball stripped'; v.outcome = c.num(b,def[0])+' steals the ball.';
      } else {
        var hit = t.result === 'made';
        v.beats.push([0.84,name+' releases the shot.']);
        add(v,a,id,{fga:1,threePa:+isThree,fgm:+hit,threePm:+(hit && isThree),points:hit?o.points:0});
        if (hit) {
          q.score[a] += o.points;
          if (id !== guard) add(v,a,guard,{assists:1});
          v.headline = isThree ? 'Three points!' : 'Two points!';
          v.outcome = name + (isThree ? ' hits from deep.' : ' scores inside the arc.');
        } else {
          if (end) add(v,b,def[4],{rebounds:1,defensiveRebounds:1});
          v.headline = 'Off the rim'; v.outcome = name + ' misses.' + (end ? ' '+c.num(b,def[4])+' grabs the rebound.' : '');
        }
      }
      creditTime(v,Math.floor((n+1)*5/18)-Math.floor(n*5/18));
      q.side = b;
      if (q.n === q.limit) {
        if (diff(q)) q.finished = true;
        else q.limit += 18;
      }
    },title,situation,metric,key,val);
  }

  function soccer(c,s,r,index) {
    var n=s.n, corner = index === 0 && n === 17 || index === 2 && n === 86;
    var shape = index === 1 && n === 55, call = corner || shape;
    var a = call ? 0 : s.counter ? 1 : s.side, b = 1-a;
    // Up to five irreversible, like-for-like changes. The coach can spend
    // one on the forward at minute 55. Later rotations respect that slot.
    var active = c.starters.map(function (line,i) {
      var used = [], ids = line.slice(), plan = !i && c.plan;
      function swap(slot,id) {
        if (id && used.length<5 && ids[slot]===line[slot] && !used.includes(id)) {
          ids[slot]=id; used.push(id);
        }
      }
      if (plan && plan.direction==='more' && n>=48) swap(line.indexOf(plan.starterId),plan.reserveId);
      if (s.fwd && !i) swap(9,s.fwd);
      [5,1,8,6,10].forEach(function (slot,j) {
        if (n>=60+j*6) swap(slot,c.sub(i,line[slot],used));
      });
      return ids;
    });
    var e = table(c,s,a,active,n<45?'1ST':'2ND',clock((45-n%45)*60),6.95);
    e.clockEnd = clock((44-n%45)*60);
    var team = active[a], keeper = active[b][0], gk = c.player(b,keeper).stats || {};
    var save = (18 + (gk.saves||0)) / (25 + (gk.saves||0) + (gk.goalsAllowed||0));
    e.defenderId = keeper; e.passerId = team[5]; e.playerId = team[9];
    e.targets = {near:team[8],spot:team[9],far:team[10],break:team[9],shape:team[8]};
    function attack(play,id,label,description,base) {
      var finishing = clamp(c.rate(a,id,'goals','shots',0.12,30),0.04,0.25);
      var p = clamp(base * (1+(finishing-0.12)*3 + (0.72-save)*1.4 + c.edge(a)*0.5),0.02,0.28);
      return option(e,play,a,id,label,description,[
        ['Goal',p,true,'goal'],['Keeper saves',0.35,false,'save'],['Wide of goal',0,false,'wide']
      ]);
    }
    var options, isCorner = corner || !call && r() < 0.10;
    e.isCorner=isCorner; if (isCorner) {
      options = [attack('near',team[8],'Near post','A short run across the first defender.',0.066),
        attack('spot',team[9],'Penalty spot','A late run meets the cross in traffic.',0.091),
        attack('far',team[10],'Far post','A deep delivery beyond the pack.',0.073)];
      if (!corner) options = [options[Math.floor(r()*3)]];
    } else {
      options = [attack('break',team[9],'Push forward','Add a runner and risk a counterattack.',0.145),
        attack('shape',team[8],'Keep shape','Shoot from distance with cover behind.',0.075)];
      if (shape) {
        var fresh = team[9]===c.starters[0][9] && c.sub(0,team[9],active[0]);
        if (fresh) options.push(attack('fresh',fresh,'New forward','A fresh runner replaces the center forward.',0.10));
      } else {
        var chosen = options[r()<0.5?0:1];
        if (r() > 0.245 + (s.counter || 0)) chosen.branches = [{chance:1,result:'clear',success:false}];
        options = [chosen];
      }
    }
    return plan(e,options,function(q,v,o,t){
      if (o.play === 'fresh') { q.fwd=o.playerId; v.active[0][9]=o.playerId; }
      var id = o.playerId, who = c.num(a,id), taker = c.num(a,e.passerId), goalie = c.num(b,keeper);
      v.playerId=id;
      v.title = isCorner ? 'Corner kick' : o.play==='shape' ? 'Build-up' : 'On the break';
      v.description = isCorner ? who+' makes a run into the box.' : 'One minute of play · '+taker+' moves the ball forward.';
      v.beats = [[0,taker+(isCorner?' lines up the corner.':' collects the ball.')],
        [isCorner?0.09:0.25,taker+(isCorner?' swings it into the box.':' looks for space.')],[isCorner?0.26:0.49,who+' breaks free.']];
      var goal = t.result==='goal', stopped = t.result==='save';
      if (t.result!=='clear') {
        v.beats.push([isCorner?0.5:0.68,who+(isCorner?' heads toward goal.':' takes the shot.')]);
        add(v,a,id,{shots:1,shotsOnTarget:+(goal||stopped),goals:+goal});
        if (goal || stopped) add(v,b,keeper,{shotsFaced:1,goalsAllowed:+goal,saves:+stopped});
      }
      if (goal) {
        q.score[a]++; add(v,a,e.passerId,{assists:1});
        v.headline='Goal!'; v.outcome=who+' scores from '+taker+'’s delivery.';
      } else if (stopped) { v.headline='Keeper saves!'; v.outcome=goalie+' gathers the shot.'; }
      else if (t.result==='clear') { v.headline='Cleared'; v.outcome='The defense cuts out the pass.'; }
      else { v.headline='Just wide'; v.outcome=who+' misses the target.'; }
      creditTime(v,1);
      q.counter=shape && !goal ? (o.play==='break'?0.45:o.play==='shape'?-0.18:0.1) : 0;
      q.side = b;
      if (q.n===90) {
        q.finished=true;
        [0,1].forEach(function(i){if (!q.score[1-i]) add(v,i,v.active[i][0],{cleanSheets:1});});
      }
    },isCorner?'Where to aim?':'Change shape?',margin(s)+(isCorner?'. A corner from the left.':'. Balance chances at both ends.'),
      'Chance of a goal',isCorner?'Taking the corner':'On the ball',c.num(a,e.passerId));
  }

  // Exact race-to-N, win-by-two continuation with a constant independent
  // rally estimate. At deuce the next two rallies either settle it or reset.
  function matchOdds(c,s) {
    var p = 0.5 + 0.055*(c.prior-0.5), q = 1-p;
    var memo = c.rallyMemo || (c.rallyMemo = {});
    function race(a,b,limit) {
      if (Math.max(a,b)>=limit && Math.abs(a-b)>1) return +(a>b);
      if (Math.min(a,b)>=limit-1) {
        var deuce = p*p/(p*p+q*q);
        return a===b ? deuce : a>b ? p+q*deuce : p*deuce;
      }
      var k = a+'/'+b+'/'+limit;
      if (memo[k] === undefined) memo[k] = p*race(a+1,b,limit) + q*race(a,b+1,limit);
      return memo[k];
    }
    function match(a,b,x,y) {
      if (a===3 || b===3) return +(a===3);
      var win = race(x,y,a+b===4?15:25);
      return win*match(a+1,b,0,0)+(1-win)*match(a,b+1,0,0);
    }
    return {win:round(match(s.score[0],s.score[1],s.points[0],s.points[1])),draw:0};
  }
  function volleyball(c,s,r,index) {
    var set = s.sets.length+1, limit = set===5?15:25, x = s.points[0], y = s.points[1], n = x+y;
    var clinch = (x>=limit-1 && x>y && s.score[0]===2) || (y>=limit-1 && y>x && s.score[1]===2);
    var serve = index===0 && set===1 && n>=7 && (!s.side || n>=22);
    // If the student has yet to regain the serve, make a receiving call instead.
    var rotate = index===1 && set===2 && n>=12;
    var late = index===2 && set>=3 && (clinch || set===5 && Math.max(x,y)>=10);
    var call = serve || rotate || late, isServe = serve && !s.side;
    var a = call ? 0 : r()<0.5 ? 1 : 0, b=1-a;
    var active = c.starters.map(function (ids,i) {
      var v = [ids[0],ids[1],ids[2],ids[3],ids[4+s.rotation[i]%2],ids[6]];
      var plan = !i && c.plan;
      if (plan && v.includes(plan.starterId) && set===3 &&
          (plan.direction==='more' || plan.direction==='same' && n>=16)) v[v.indexOf(plan.starterId)]=plan.reserveId;
      if (s.sub && !i && set===2) v[1]=s.sub;
      return v;
    });
    var team=active[a], opp=active[b], setter = team[0], blocker=opp[4];
    // With a quick sweep, hold rallies a little longer. A deciding set
    // uses a faster pace between calls. These choices affect playback only.
    var average=set>1?s.n-n:0;
    var duration=set<=3 ? clamp(4.65+(45*(set-1)-average)*0.054,4.1,5.9) : 3.08;
    var e=table(c,s,a,active,'SET '+set,s.score.join('–'),round(duration));
    e.scoreBefore=s.points.slice(); e.defenderId=blocker; e.passerId=setter; e.playerId=team[3];
    e.targets={outside:team[1],middle:team[4],right:team[3]};
    var edge = c.edge(a)*0.10 + (c.rate(a,setter,'assists','sets',9,25)-9)*0.012 -
      (c.rate(b,blocker,'blocks','sets',0.7,30)-0.7)*0.04;
    function hit(play,id,label,desc,boost) {
      var p=clamp(c.rate(a,id,'kills','attacks',0.39,55)+edge+boost,0.22,0.61);
      var err=clamp(c.rate(a,id,'attackErrors','attacks',0.14,65)+boost*0.65,0.06,0.25);
      return option(e,play,a,id,label,desc,[['Kill',p,true,'kill'],['Attack error',err,false,'error'],
        ['Blocked',0.09,false,'block'],['Counterattack scores',0,false,'return']]);
    }
    var opts;
    if (isServe || !call && a===s.side && r()<0.35) {
      var server = team[[0,1,3,2][s.rotation[a]%4]];
      e.playerId=server;
      opts=['serve','power'].map(function(play){
        var power=play==='power', ace=clamp(c.rate(a,server,'aces','sets',0.25,40)/7,0.02,0.08)+(power?0.08:0);
        return option(e,play,a,server,power?'Jump serve':'Float serve',
          power?'Aim deep with pace. More risk of a fault.':'Send a controlled float down the seam.',
          [['Ace',ace,true,'ace'],['Fault',power?0.16:0.05,false,'fault'],
            ['Win after return',0.38+edge+(power?0.025:0),false,'kill'],['Lose after return',0,false,'return']]);
      });
      if (!call) opts=[opts[r()<0.5?0:1]];
    } else {
      opts=[hit('outside',team[1],'Outside hitter','Set high to the left pin.',0),
        hit('middle',team[4],'Quick middle','A short set races the middle block.',-0.025),
        hit('right',team[3],'Right side','Draw the middle block and back-set to the right.',0.045)];
      if (rotate) {
        var fresh=c.sub(0,team[1],team);
        if (fresh) opts=[opts[0],hit('fresh',fresh,'New outside','A substitute takes the left pin for the set.',0.045)];
      }
      if (!call) opts=[opts[Math.floor(r()*opts.length)]];
    }
    return plan(e,opts,function(q,v,o,t) {
      var service=o.play==='serve'||o.play==='power', id=o.playerId;
      if (o.play==='fresh') { q.sub=id; v.active[a][1]=id; }
      var who=c.num(a,id), kill=t.result==='kill', ace=t.result==='ace', winner=kill||ace?a:b;
      v.playerId=id;
      v.title=clinch?'Match point':service?'At the line':'Rally';
      v.description=service?who+' prepares to serve.':who+' approaches the net.';
      v.beats=service?[[0,who+' lines up the serve.'],[0.3,who+' serves.']]:
        [[0,c.num(a,team[5])+' passes up.'],[0.35,c.num(a,setter)+' sets to '+who+'.'],[0.75,who+' attacks.']];
      if (!service) add(v,a,id,{attacks:1,attackErrors:+(t.result==='error')});
      if (ace) {
        add(v,a,id,{aces:1}); v.headline='Service ace!'; v.outcome=who+' finds open floor.';
      } else if (t.result==='fault') {
        add(v,a,id,{serviceErrors:1}); v.headline='Serve out'; v.outcome=who+' misses long.';
      } else if (kill || t.result==='return') {
        var striker=kill?(service?team[3]:id):opp[3];
        if (t.result==='return') add(v,b,opp[5],{digs:1});
        add(v,winner,striker,{kills:1,attacks:+(!kill||service)});
        add(v,winner,v.active[winner][0],{assists:1});
        v.headline=kill?'In for a kill!':'Counterattack';
        v.outcome=c.num(winner,striker)+' puts the ball away.';
      } else if (t.result==='block') {
        add(v,b,blocker,{blocks:1}); v.headline='Stuff block'; v.outcome=c.num(b,blocker)+' shuts down the attack.';
      } else { v.headline='Attack error'; v.outcome=who+' hits outside the line.'; }
      v.active.forEach(function (ids,i){
        ids.forEach(function (player) {
          if (!q.used[i].includes(player)) { q.used[i].push(player); add(v,i,player,{sets:1}); }
        });
      });
      if (winner!==q.side) q.rotation[winner]++;
      q.side=winner;
      q.points[winner]++;
      v.score=q.points.slice();
      if (q.points[winner]>=limit && q.points[winner]-q.points[1-winner]>=2) {
        q.sets.push(q.points); q.score[winner]++; q.finished=q.score[winner]===3;
        v.clockEnd=q.score.join('–');
        v.outcome+=' Set '+set+' ends '+q.points.join('–')+'.';
        q.points=[0,0]; q.used=[[],[]]; q.side=set%2; q.rotation=[0,0];
      }
    },isServe?'How much pace?':rotate?'Change hitters?':'Who gets the set?',
      clinch?'The next point could decide the match.':isServe?'Balance ace potential against a service error.':'Find an opening against the block.',
      isServe?'Chance of an ace':'Kill chance','Sets so far',s.score.join('–'));
  }

  function newDrive(s,side,yard) {
    s.side=side; s.yard=yard; s.toGo=Math.min(yard,10);
    s.down=1; s.tryPoint=false;
  }
  function changePossession(s,yard) {
    if (!s.ot) { newDrive(s,1-s.side,yard); return; }
    // Both sides receive a possession, starting at the 25. From the
    // third overtime onward, alternate two-point tries instead of drives.
    if (s.turn && diff(s)) { s.finished=true; return; }
    if (s.turn) s.ot++;
    newDrive(s,s.turn?s.side:1-s.side,s.ot>=3?3:25);
    s.turn=1-s.turn;
    s.tryPoint=s.ot>=3;
  }
  function football(c,s,r,index) {
    var a=s.side, b=1-a, quarter=1+Math.floor(s.elapsed/900), left=900-s.elapsed%900;
    if (s.elapsed && !s.ot && s.tryPoint && left===900) { left=0; quarter--; }
    var active=c.starters.map(function(ids,side){
      var list=ids.slice(), used=[];
      [1,3,11,15,18].forEach(function(slot){
        var sub=c.sub(side,ids[slot],used);
        if (sub && s.n>=8 && (s.n+slot*3)%19<4) { list[slot]=sub;used.push(sub); }
      });
      if (!side && c.plan) {
        var k=ids.indexOf(c.plan.starterId), reserve=c.plan.reserveId;
        var length={more:11,same:6,less:2}[c.plan.direction];
        var other=list.indexOf(reserve);
        if (other>=0) list[other]=ids[other];
        list[k]=s.n>6 && s.n%23<length ? reserve : ids[k];
      }
      return list;
    });
    var team=active[a], opp=active[b], qb=team[0], rb=team[1], wr=team[2+Math.floor(r()*3)], te=team[5], kicker=team[22];
    var e=table(c,s,a,active,s.ot?'OT '+s.ot:ord(quarter),s.ot?'TRY '+(s.turn+1):clock(left),4.4);
    var seconds=s.tryPoint||s.ot?0:Math.min(left,Math.floor(18+r()*15));
    e.clockEnd=s.ot?e.clock:clock(left-seconds);
    e.playerId=qb;e.passerId=qb;
    // The original selection omitted all four defensive linemen.
    e.defenderId=c.statsVersion === 2 ? opp[11+Math.floor(r()*11)] : opp[15+Math.floor(r()*7)];
    e.down=s.down; e.toGo=s.toGo; e.yard=s.yard;
    e.targets={run:rb,slant:wr,corner:te,fieldGoal:kicker,extra:kicker,two:wr,punt:team[23]};
    var fourth=s.down===4, callsAt=[200,1125,2340], wait=[650,1650,2990];
    var call=!a && index<3 && s.elapsed>=callsAt[index] && (s.tryPoint || fourth || s.elapsed>=wait[index]);
    var pressure=clamp(c.rate(b,e.defenderId,'tackles','gp',5,8)*0.008,0.01,0.09);
    var passing=clamp(c.rate(a,qb,'passCompletions','passAttempts',0.6,80)+c.edge(a)*0.16-pressure+0.04,0.44,0.76);
    var kick=clamp(c.rate(a,kicker,'fgMade','fgAttempts',0.7,15)+0.12-(s.yard-20)*0.016,0.2,0.95);
    var fieldGoal=s.yard<=39, down=ord(s.down)+' & '+(s.toGo===s.yard?'GOAL':s.toGo);
    var options, title=s.tryPoint?'One or two?':fourth?'Fourth and '+(s.toGo===s.yard?'goal':s.toGo):'Take a shot?';
    var situation=margin(s)+'. '+down+'.', metric='Chance to convert';
    if (s.tryPoint) {
      situation=margin(s)+'. The touchdown stands.';
      options=[option(e,'extra',a,kicker,'Kick the point','A kick from the three for one.',[
        ['Add one',0.955,true,'kick'],['Miss',0,false,'miss']]),
        option(e,'two',a,wr,'Go for two','A quick throw into the end zone.',[
          ['Add two',passing*0.76,true,'caught'],['Incomplete',0,false,'incomplete']])];
      if (!call) options=[options[s.ot>=2 || (s.elapsed>3200 && s.score[b]-s.score[a]===2)?1:0]];
    } else {
      function scrimmage(play,id,label,description,yards,p) {
        var gain=Math.min(s.yard,yards), shortGain=play==='run'?Math.max(0,Math.min(s.toGo-1,2)):0;
        var opt=option(e,play,a,id,label,description,[
          [gain===s.yard?'Touchdown':'Gain '+gain+' yards',p,true,gain===s.yard?'td':play==='run'?'run':'caught'],
          [play==='run'?'Stopped at '+shortGain+' yards':'Incomplete',0,false,play==='run'?'run':'incomplete']
        ]);
        opt.gain=gain; opt.shortGain=shortGain; return opt;
      }
      var runYards=call?Math.max(4,s.toGo):2+Math.floor(9*r());
      var runChance=clamp(0.67-(runYards-3)*0.055 + (c.rate(a,rb,'rushYards','rushAttempts',4,50)-4)*0.04-pressure,0.16,0.78);
      var run=scrimmage('run',rb,'Inside run','Follow the guard through the middle.',runYards,runChance);
      var shortRate=clamp(c.rate(a,wr,'receptions','gp',3,6)-3,-2,3);
      var deepRate=clamp(c.rate(a,te,'receivingYards','receptions',11,12)-11,-4,6);
      var slant=scrimmage('slant',wr,'Quick slant','Cut inside behind the linebackers.',call?Math.max(9,s.toGo):5+Math.floor(r()*10),passing+shortRate*0.022);
      var deep=scrimmage('corner',te,'Corner route','Break toward the sideline over the safety.',call?Math.max(18,s.toGo):14+Math.floor(23*r()),passing*0.62+deepRate*0.012);
      var fg=option(e,'fieldGoal',a,kicker,'Field goal','Try from '+(s.yard+17)+' yards for three.',[
        ['Add three',kick,true,'kick'],['Miss and lose possession',0,false,'miss']]);
      var punt=option(e,'punt',a,team[23],'Punt','Trade the possession for field position.',[
        ['Net 42 yards',0.69,true,'punt'],['Net 24 yards',0,false,'punt']]);
      if (call) {
        options=[run,slant,deep];
        if (fourth && (s.toGo>3 || s.yard>25)) {
          metric='Play success'; options[2]=fieldGoal?fg:punt;
          situation=margin(s)+'. Convert or '+(fieldGoal?'try for three.':'punt for distance.');
        }
      } else {
        var roll=r(), selected=roll<0.42?run:roll<0.81?slant:deep;
        if (fourth || ((quarter===2 || quarter===4) && !s.ot && left<=20)) {
          if (fieldGoal && !(quarter===4 && left<60 && s.score[b]-s.score[a]>3)) selected=fg;
          else if (fourth && s.toGo>2 && !s.ot && s.yard>39 && (s.elapsed<3400 || s.score[a]>=s.score[b])) selected=punt;
        }
        options=[selected];
      }
    }
    return plan(e,options,function(q,v,o,t){
      var play=o.play, id=o.playerId, name=c.num(a,id), passer=c.num(a,qb);
      var kickPlay=play==='extra'||play==='fieldGoal'||play==='punt';
      var touchdown=t.result==='td';
      var yards=play==='punt'?(t.success?42:24):s.tryPoint?3:t.success?o.gain||0:o.shortGain||0;
      v.gain=yards; v.playerId=id; q.elapsed+=seconds;
      v.title=s.tryPoint?'After the score':fourth?'Fourth down':o.label;
      v.description=s.tryPoint?o.description:down+' · '+s.yard+' yards from goal';
      v.beats=[[0,kickPlay?'The snap is down.':passer+' takes the snap.']];
      var offense=team.slice(0,11);
      if (kickPlay) offense[4]=id;
      offense.forEach(function(p){add(v,a,p,{snaps:1});});
      opp.slice(11,22).forEach(function(p){add(v,b,p,{snaps:1});});
      if (s.tryPoint) {
        var two=play==='two';
        v.beats.push([0.48,two?passer+' throws to '+name+'.':name+' kicks.']);
        if (!two) add(v,a,id,{extraPointAttempts:1,extraPoints:+t.success});
        if (t.success) {
          q.score[a]+=two?2:1;
          if (two) q.twoPoints[a]++;
        }
        v.headline=t.success?(two?'Two points!':'Kick is good'):'No conversion';
        v.outcome=name+(t.success?(two?' adds two.':' adds one.'):(two?' cannot complete the catch.':' misses the kick.'));
        changePossession(q,75);
      } else if (play==='punt') {
        v.beats.push([0.42,name+' punts downfield.']);
        add(v,a,id,{punts:1,puntYards:Math.min(yards,s.yard)});
        var touchback=yards>=s.yard;
        v.headline=touchback?'Touchback':'Change of possession';
        v.outcome=touchback?'The ball rolls into the end zone.':name+' punts '+yards+' yards.';
        changePossession(q,touchback?80:100-s.yard+yards);
      } else if (play==='fieldGoal') {
        v.beats.push([0.35,name+' kicks for three.']);
        add(v,a,id,{fgAttempts:1,fgMade:+t.success});
        if (t.success) q.score[a]+=3;
        v.headline=t.success?'Kick is good':'Kick missed';
        v.outcome=name+(t.success?' hits from ':' misses from ')+(s.yard+17)+' yards.';
        changePossession(q,t.success?75:Math.min(80,100-s.yard));
      } else {
        if (play==='run') {
          add(v,a,id,{rushAttempts:1,rushYards:yards,rushTd:+touchdown});
          v.beats.push([0.34,passer+' hands off to '+name+'.']);
        } else {
          add(v,a,qb,{passAttempts:1,passCompletions:+t.success,passYards:yards,passTd:+touchdown});
          if (t.success) add(v,a,id,{receptions:1,receivingYards:yards,receivingTd:+touchdown});
          v.beats.push([0.32,name+' makes the cut.'],[0.56,passer+' fires toward '+name+'.']);
        }
        v.outcome=t.result==='incomplete'?'The pass falls incomplete.':name+' gains '+yards+' yards.';
        if (touchdown) {
          q.score[a]+=6; q.tryPoint=true; q.yard=3; q.toGo=3; q.down=1;
          v.headline='Touchdown!'; v.outcome=name+' reaches the end zone.';
          if (q.ot && q.turn && q.score[a]>q.score[b]) q.finished=true;
        } else {
          if (t.result!=='incomplete') add(v,b,v.defenderId,{tackles:1});
          q.yard-=yards;
          if (yards>=s.toGo) {
            newDrive(q,a,q.yard); v.headline=q.yard<=10?'First and goal':'First down';
          } else if (fourth) {
            v.headline='Turnover on downs'; changePossession(q,100-q.yard);
          } else {
            q.toGo-=yards;q.down++;
            v.headline=t.result==='incomplete'?'Incomplete':yards?'Short gain':'No gain';
          }
        }
      }
      if (!s.ot && !q.tryPoint) {
        if (q.elapsed===1800) newDrive(q,c.home,75);
        if (q.elapsed===3600) {
          if (diff(q)) q.finished=true;
          else { q.ot=1; q.turn=0; newDrive(q,c.home,25); }
        }
      }
    },title,situation,metric,s.tryPoint?'From goal':'Ball on',s.tryPoint?'3 yards':s.yard>50?'Own '+(100-s.yard):'Their '+s.yard);
  }

  function diamond(c,s,r,index) {
    var a=s.side, b=1-a, bottom=a===c.home, active=copy(s.field), field=active[b];
    var batter=active[a][(s.atBat[a] + 1) % 9 || (c.f==='baseball'?9:0)];
    var pitcher=field[0], substitute=c.sub(b,pitcher,field);
    var nominal=c.f==='baseball'?8.7:11.1;
    var pace=nominal*clamp(1+((s.inning-1)*9+(bottom?4.5:0)-s.n)*0.018,0.77,1.25);
    var e=table(c,s,a,active,(bottom?'BOT ':'TOP ')+s.inning,s.outs+' OUT',s.inning>s.reg?4.6:pace);
    e.bases=s.bases.slice(); e.outs=s.outs; e.batterId=batter; e.playerId=batter; e.passerId=batter; e.defenderId=pitcher;
    e.hit=0;
    var change=index===1 && b===0 && s.inning===Math.ceil(s.reg/2) && !s.outs && !s.bases.some(Boolean);
    var early=!a && index===0 && s.inning>=2;
    var late=!a && index===2 && s.inning>=s.reg-2;
    var first=s.bases[0], second=s.bases[1], target=s.bases[2];
    var lead=c.num(a,batter), arm=c.num(b,pitcher), fresh;
    function hitChance(pitch) {
      var bat = c.rate(a,batter,'hits','ab',0.265,60);
      var p = c.rate(b,pitch,'earnedRuns','outs',0.13,75);
      return clamp(bat + (p-0.13)*0.38 + c.edge(a)*0.11 + (s.inning>5 && pitch===c.starters[b][0]?0.018:0),0.18,0.405);
    }
    var base=hitChance(pitcher), walk=clamp(c.rate(a,batter,'walks','ab',0.08,60),0.035,0.14);
    var single = (early || late) && second && !target && r()<base*0.75;
    var advance = (early || late) && first && !second && !target &&
      (c.f==='softball' || s.inning===s.reg-1 || early && s.inning===3);
    var fallback = !single && !advance && (early && s.inning===3 || late && s.inning===s.reg-1) && s.outs===2;
    var opts, title, situation, metric, contextLabel, contextValue;
    if (single) {
      title='Send the runner?'; situation=margin(s)+'. A single to left.'; metric='Runner stays safe';
      e.playerId=second;
      contextLabel='Rounding third'; contextValue=c.num(a,second);
      var chance=clamp(0.58+(s.outs===2?0.08:0)+c.edge(a)*0.22+(c.rate(a,second,'hits','ab',0.26,45)-0.26),0.41,0.82);
      opts=[option(e,'send',a,second,'Send home','Challenge the throw from left field.',[
          ['Score a run',chance,true,'safe'],['Tagged out at home',0,false,'out']]),
        option(e,'hold',a,second,'Hold at third','Keep the runner at third for the next batter.',[
          ['Safe at third, no run yet',1,true,'hold']])];
    } else if (advance) {
      title='Move the runner?'; situation=margin(s)+'. '+c.num(a,first)+' on first.';
      e.playerId=first; metric='Reach second';
      contextLabel='At the plate'; contextValue=lead;
      var steal=clamp(0.71+(c.rate(a,first,'hits','ab',0.26,50)-0.26)*0.8+c.edge(a)*0.18,0.52,0.88);
      opts=[option(e,'steal',a,first,'Steal second','Break for second on the pitch.',[
        ['Safe at second',steal,true,'safe'],['Caught stealing',0,false,'out']])];
      if (s.outs<2) opts.push(option(e,'bunt',a,batter,'Sacrifice bunt','Trade an out to move the runner.',[
        ['Runner advances, batter out',0.52+base*0.6,true,'safe'],['Runner forced out',0,false,'out']]));
      opts.push(option(e,'swing',a,batter,'Swing away','Look for a hit with the runner going.',[
        ['Single, runner advances',base,true,'hit'],['Walk, runner advances',walk,true,'walk'],['Batter out',0,false,'out']]));
    } else if (change) {
      title='Make a change?'; situation=margin(s)+'. Who faces the next hitters?';
      metric='Chance of an out';contextLabel='Next batter';contextValue=lead;
      fresh=substitute || c.input.players[b].find(function(p){return p.position==='P'&&p.id!==pitcher;}).id;
      opts=[pitcher,fresh].map(function(id,i){
        var p=hitChance(id), command=clamp(c.rate(b,id,'walksAllowed','outs',0.1,50),0.05,0.17);
        if (i) { p-=0.018; command+=0.04; }
        var o=option(e,i?'relief':'pitch',b,id,i?'Go to the bullpen':'Keep the starter',
          i?'Bring in a rested arm with less command.':'The starter stays in to work the corners.',[
            ['Single',p,false,'hit'],['Double',p*0.15,false,'double'],['Walk',command,false,'walk'],['Batter retired',0,true,'out']]);
        o.defenderId=id;
        return o;
      });
    } else if (fallback) {
      title='Contact or power?'; situation=margin(s)+'. Two outs.';
      metric='Chance of a hit';contextLabel='On the mound';contextValue=arm;
      opts=[option(e,'contact',a,batter,'Shorten up','Go the other way for a single.',[
        ['Single',base+0.07,true,'hit'],['Batter out',0,false,'out']]),
        option(e,'slug',a,batter,'Swing for power','Pull the ball deep to left.',[
          ['Double',base*0.55,true,'double'],['Home run',base*0.17,true,'hr'],['Batter out',0,false,'out']])];
    } else {
      var hr=clamp(c.rate(a,batter,'hr','hits',0.07,35),0.02,0.23), strike=clamp(c.rate(b,pitcher,'strikeouts','outs',0.27,80),0.14,0.48);
      var h=base*(1-walk);
      opts=[option(e,'swing',a,batter,'At the plate','The pitcher works from the stretch.',[
        ['Walk',walk,true,'walk'],['Single',h*(0.75-hr),true,'hit'],['Double',h*0.23,true,'double'],
        ['Triple',h*0.02,true,'triple'],['Home run',h*hr,true,'hr'],['Strikeout',strike*(1-h-walk),false,'strikeout'],['Out',0,false,'out']])];
    }
    return plan(e,opts,function(q,v,o,t) {
      var play=o.play, p=change?o.playerId:pitcher, runner=play==='steal'||single;
      if (play==='relief') { q.field[b][0]=p; v.active[b][0]=p; }
      v.defenderId=p; v.playerId=runner?o.playerId:batter;
      v.headline=''; v.title=single?'Rounding third':play==='steal'?'Steal attempt':play==='bunt'?'Bunt':change?'On the mound':'At the plate';
      v.description=single?'A single gets through to left.':lead+' faces '+c.num(b,p)+'.';
      v.beats=[[0,c.num(b,p)+' starts the windup.'],[play==='steal'?0.12:0.36,c.num(b,p)+' delivers the pitch.']];
      var bases=q.bases, result=t.result;
      function out() { q.outs++; add(v,b,p,{outs:1}); }
      function run(id) {
        q.score[a]++; q.lines[a][q.inning-1]++;
        add(v,a,id,{runs:1}); add(v,a,batter,{rbi:1}); add(v,b,p,{earnedRuns:1});
      }
      if (play!=='steal') {
        q.atBat[a]++;
        add(v,a,batter,{plateAppearances:1,ab:+(result!=='walk' && !(play==='bunt' && t.success))});
      }
      if (play==='steal') {
        v.beats.push([0.16,c.num(a,first)+' breaks for second.'],[0.49,c.num(b,field[1])+' throws to second.']);
        bases[0]=null;
        if (t.success) { bases[1]=first; add(v,a,first,{steals:1}); }
        else out();
        v.headline=t.success?'Safe at second!':'Caught stealing';
        v.outcome=c.num(a,first)+(t.success?' beats the throw.':' is tagged out.');
      } else if (play==='bunt') {
        out();
        v.beats.push([0.49,lead+' squares to bunt.']);
        if (t.success) { bases[0]=null; bases[1]=first; q.sacHits[a]++; add(v,a,batter,{sacHits:1}); }
        else bases[0]=batter;
        v.headline=t.success?'Sacrifice bunt':'Force at second';
        v.outcome=t.success?lead+' moves the runner to second.':c.num(a,first)+' is forced out.';
      } else if (single) {
        v.hit=1;
        add(v,a,batter,{hits:1}); add(v,b,p,{hitsAllowed:1});
        bases[0]=batter;bases[1]=first;
        v.beats=[[0,lead+' singles to left.'],[0.23,c.num(a,second)+' rounds third.'],[0.38,c.num(b,field[6])+' fields it.']];
        if (play==='hold') {
          bases[2]=second;
          v.headline='Held at third'; v.outcome=c.num(a,second)+' stays at third.';
        } else {
          v.beats.push([0.5,c.num(b,field[6])+' throws home.']);
          if (t.success) run(second); else out();
          v.headline=t.success?'Safe at home!':'Out at the plate!';
          v.outcome=c.num(a,second)+(t.success?' slides in ahead of the tag.':' is tagged out.');
        }
      } else if (result==='walk') {
        add(v,a,batter,{walks:1}); add(v,b,p,{walksAllowed:1});
        if (first) { if (second) { if (target) run(target); bases[2]=second; } bases[1]=first; }
        bases[0]=batter;
        v.headline='Ball four'; v.outcome=lead+' draws a walk.';
      } else if (result==='strikeout'||result==='out') {
        out();
        if (result==='strikeout') add(v,b,p,{strikeouts:1});
        v.headline=result==='strikeout'?'Strike three':'Ground out';
        v.outcome=lead+(result==='strikeout'?' strikes out.':' grounds out.');
      } else {
        var hit={hit:1,double:2,triple:3,hr:4}[result];
        v.hit=hit;v.result='hit';
        v.beats.push([0.53,lead+' puts the ball in play.']);
        var walkOff=false;
        for (var k=2;k>=0;k--) if (bases[k]) {
          var id=bases[k]; bases[k]=null;
          if (k+hit>=3) {
            if (!walkOff || hit===4) {
              run(id);
              if (hit<4 && bottom && q.inning>=q.reg && q.score[a]>q.score[b]) { walkOff=true; v.hit=3-k; }
            }
          } else bases[k+hit]=id;
        }
        if (hit===4) run(batter); else bases[hit-1]=batter;
        add(v,a,batter,{hits:1,doubles:+(v.hit===2),triples:+(v.hit===3),hr:+(hit===4)});
        add(v,b,p,{hitsAllowed:1});
        v.headline=['','Single','Double','Triple','Home run!'][v.hit]; v.outcome=lead+' connects for a '+v.headline.toLowerCase().replace('!','')+'.';
      }
      var scored=q.score[a]-s.score[a];
      if (scored && !single) v.outcome+=' '+scored+(scored===1?' run.':' runs.');
      v.clockEnd=q.outs+' OUT';
      if (q.inning>=q.reg && bottom && q.score[a]>q.score[b]) q.finished=true;
      if (q.outs===3) {
        if (q.inning>=q.reg && (bottom ? diff(q)!==0 : q.score[b]>q.score[a])) {
          if (!bottom) q.lines[b][q.inning-1]=null;
          q.finished=true;
        } else {
          q.side=b; q.outs=0; q.bases=[null,null,null];
          if (bottom) {
            q.inning++;
            q.lines.forEach(function(line){line.push(0);});
          }
          // A mid-game reliever takes the same defensive and batting slot.
          var latePitch=c.plan && c.plan.position==='P' && c.plan.starterId===q.field[0][0];
          if (q.side && q.inning===(latePitch&&c.plan.direction==='more'?q.reg-2:q.reg) && (!latePitch||c.plan.direction!=='less') &&
              q.field[0][0]===c.starters[0][0]) q.field[0][0]=c.sub(0,q.field[0][0])||q.field[0][0];
          if (!q.side && q.inning===q.reg-1) q.field[1][0]=c.sub(1,q.field[1][0])||q.field[1][0];
          if (q.inning===Math.ceil(q.reg/2)+1 && !q.side && c.plan && c.plan.position!=='P' && c.plan.direction==='more') {
            var j=q.field[0].indexOf(c.plan.starterId);
            if (j>0 && !q.field[0].includes(c.plan.reserveId)) q.field[0][j]=c.plan.reserveId;
          }
        }
      }
    },title,situation,metric,contextLabel,contextValue);
  }

  // A versioned tape, not a replay seed. Repeated formations and stat names
  // are stored once. Deltas are roster index + count + key/value pairs in
  // the same compact printable range as the season's completed box scores.
  var fields = ['side','period','clock','clockEnd','scoreBefore','score','seconds','callIndex',
    'playerId','passerId','defenderId','play','result','success','title','description',
    'beats','headline','outcome','win','draw','targets'];
  var extras = ['isCorner','yard','gain','down','toGo','batterId','outs','bases','hit'];
  function record(c,g,e) {
    var row=fields.map(function(k){return e[k];});
    var lineup = g.formations.findIndex(function (line) {
      return [0,1].every(function(i){return line[i].every(function(id,j){return id===e.active[i][j];});});
    });
    if (lineup<0) { lineup=g.formations.length; g.formations.push(e.active); }
    var stream='';
    e.deltas.forEach(function(d) {
      var roster=c.input.players[d[0]], i=roster.indexOf(c.player(d[0],d[1])), names=Object.keys(d[2]);
      if (i<0 || i>=50) fail('Unknown player in the broadcast.');
      stream+=String.fromCharCode(256+d[0]*50+i,256+names.length);
      names.forEach(function(k){
        var key=g.stats.indexOf(k);
        if (key<0) { key=g.stats.length; g.stats.push(k); }
        stream+=String.fromCharCode(256+key,256+d[2][k]);
      });
    });
    var more={};
    extras.forEach(function(k){ if (e[k]!==undefined) more[k]=e[k]; });
    row.push(lineup,stream,more);
    g.tape.push(row);
  }
  function decode(c,g,row) {
    if (!Array.isArray(row) || row.length!==fields.length+3 || !g.formations[row[fields.length]]) fail('Incomplete saved event.');
    var e={active:g.formations[row[fields.length]],deltas:[]};
    fields.forEach(function(k,i){e[k]=row[i];});
    var more=row[fields.length+2];
    extras.forEach(function(k){ if (more[k]!==undefined) e[k]=more[k]; });
    var stream=row[fields.length+1], p=0;
    function number() {
      var value=stream.charCodeAt(p++)-256;
      if (!(value>=0 && value<256)) fail('Corrupt game statistic.');
      return value;
    }
    while (p<stream.length) {
      var code=number(), side=code<50?0:1, player=c.input.players[side][code-side*50], count=number(), stats={};
      if (!player) fail('Unknown player in the saved game.');
      for (var j=0;j<count;j++) {
        var key=g.stats[number()];
        if (!key || !/^[a-z][A-Za-z0-9]+$/.test(key) || key==='constructor') fail('Unknown saved statistic.');
        stats[key]=number();
      }
      e.deltas.push([side,player.id,stats]);
    }
    return e;
  }
  function initial(c) {
    var state={score:[0,0],n:0,finished:false,side:1};
    if (c.f==='basketball') state.limit=144;
    if (c.f==='volleyball') Object.assign(state,{sets:[],points:[0,0],rotation:[0,0],used:[[],[]],side:0});
    if (c.f==='football') {
      Object.assign(state,{elapsed:0,ot:0,twoPoints:[0,0]});
      newDrive(state,1-c.home,75);
    }
    if (c.f==='baseball'||c.f==='softball') {
      Object.assign(state,{field:copy(c.starters),lines:[[0],[0]],atBat:[0,0],outs:0,bases:[null,null,null],
        sacHits:[0,0],inning:1,reg:c.f==='baseball'?9:7,side:1-c.home});
      if (c.f==='baseball') state.field.forEach(function(ids,i){
        var plan=!i&&c.plan;
        var hitter=plan && plan.direction==='more' && plan.position!=='P' ? c.player(i,plan.reserveId) :
          c.input.players[i].find(function(p){return p.position!=='P' && ids.indexOf(p.id)<0 && (!plan||p.id!==plan.reserveId||plan.direction!=='less');});
        ids.push(hitter.id);
      });
    }
    return state;
  }
  function branch(c,s,move,o,t) {
    var next=copy(s), e=copy(move.event);
    next.n++;
    e.deltas=[]; e.play=o.play; e.success=t.success; e.result=t.result;
    move.resolve(next,e,o,t);
    e.score=e.score||next.score.slice();
    Object.assign(e,forecast(c,next));
    return {state:next,event:e};
  }
  function checkpoint(c,s,move) {
    var choices=copy(move.options);
    choices.forEach(function(o) {
      var w=0, d=0;
      o.branches.forEach(function(t){
        var e=branch(c,s,move,o,t).event;
        t.win=e.win; t.draw=e.draw;
        w+=t.chance*e.win; d+=t.chance*e.draw;
      });
      o.win=round(w);o.draw=round(d);
    });
    return Object.assign({eventIndex:s.n,event:move.event,options:choices,title:move.title,
      situation:move.situation,metric:move.metric,contextLabel:move.contextLabel,contextValue:move.contextValue},forecast(c,s));
  }
  var adapters={basketball:basketball,soccer:soccer,volleyball:volleyball,football:football,baseball:diamond,softball:diamond};
  // Add observations only to a committed play. Never add a delta to a
  // forecast branch or to an event from a tape already in progress.
  function observations(c,s,e) {
    var a = e.side, b = 1-a, field = e.active[b], defender = e.defenderId;
    function pick(ids, r) { return ids[Math.floor(r()*ids.length)]; }
    if (c.f === 'soccer') {
      var r = rng(c.input.seed+'|possession|'+s.n);
      // The minute leading up to the recorded attack includes both teams'
      // buildup. Credit the final pass and the resulting shot only once.
      [0,1].forEach(function (side) {
        var team = e.active[side], opp = e.active[1-side];
        var n = 2 + Math.floor(6*r());
        for (var i=0; i<n; i++) {
          var player=pick(team.slice(1), r), marker=pick(opp.slice(1,8), r);
          var complete=r() < c.rate(side,player,'passCompletions','passAttempts',0.77,50);
          add(e,side,player,{passAttempts:1,passCompletions:+complete});
          if (!complete && r()<0.19) add(e,1-side,marker,{interceptions:1});
          if (complete && r()<0.085) add(e,1-side,marker,{tackles:1,
            tacklesWon:+(r()<c.rate(1-side,marker,'tacklesWon','tackles',0.6,12))});
        }
      });
      var shot = e.result !== 'clear';
      add(e,a,e.passerId,{passAttempts:1,passCompletions:+shot,keyPasses:+(shot && e.result!=='goal')});
      if (!shot) add(e,b,pick(field.slice(1,5),r),{clearances:1});
    } else if (c.f === 'volleyball') {
      if (e.result !== 'fault') {
        var receiving = 1-s.side;
        var receiver = e.active[receiving][[5,1,2,5,3][s.n%5]];
        add(e,receiving,receiver,{receptions:1,receptionErrors:+(e.result==='ace')});
      }
      if (e.result === 'block') add(e,a,e.playerId,{attackErrors:1});
    } else if (c.f === 'football') {
      if (e.play === 'slant' || e.play === 'corner') {
        add(e,a,e.playerId,{targets:1});
        e.active[a].slice(6,11).forEach(function (id) { add(e,a,id,{passBlockSnaps:1}); });
      }
      if (e.play === 'punt' && e.gain < e.yard && e.yard - e.gain < 20) add(e,a,e.playerId,{inside20:1});
    } else if (c.f === 'baseball' || c.f === 'softball') {
      var catcher = field[1];
      if (e.play === 'steal') {
        if (e.success) add(e,b,catcher,{stealsAllowed:1});
        else {
          add(e,a,e.playerId,{caughtStealing:1});
          add(e,b,catcher,{runnersCaught:1,fieldingAssists:1});
          add(e,b,field[3],{putouts:1});
        }
        return;
      }
      add(e,b,defender,{battersFaced:1});
      if (e.result === 'strikeout') {
        add(e,a,e.batterId,{battingStrikeouts:1});
        add(e,b,catcher,{putouts:1});
      } else if (e.play === 'send' && !e.success) {
        add(e,b,field[6],{fieldingAssists:1}); add(e,b,catcher,{putouts:1});
      } else if (e.play === 'bunt' || e.result === 'out') {
        add(e,b,field[5],{fieldingAssists:1});
        add(e,b,field[e.play === 'bunt' && !e.success ? 3 : 2],{putouts:1});
      }
    }
  }
  function advance(c,g,selection) {
    c.statsVersion = g.statsVersion;
    while (!g.cursor.finished) {
      var s=g.cursor, index=g.calls.length;
      if (s.n>=1000) fail('The game exceeds the available recording capacity.');
      var move=adapters[c.f](c,s,rng(c.input.seed+'|formation|'+s.n),index), call=move.options.length>1;
      var option=move.options[0];
      if (call) {
        if (index>=3) fail('This contest has already recorded three coaching decisions.');
        move.event.callIndex=index;
        move.event.seconds=6.35;
        if (!g.pending) { g.pending=checkpoint(c,s,move); return g; }
        if (g.pending.eventIndex!==s.n || !selection) fail('Select an available play.');
        option=g.pending.options.find(function(o){return o.id===selection;});
        if (!option) fail('That play is unavailable.');
      } else if (g.pending) fail('This decision no longer matches the recorded game.');
      // Select exactly one outcome, and only now. Existing events are never
      // re-simulated. Each unresolved checkpoint ends the request above.
      var roll=rng(c.input.seed+'|outcome|'+s.n+'|'+option.play)();
      var t=option.branches.find(function(t){roll-=t.chance;return roll<0;}) || option.branches[option.branches.length-1];
      var result=branch(c,s,move,option,t), e=result.event;
      if (call) {
        g.calls.push(Object.assign(g.pending,{selection:option.id,outcome:e.outcome,afterWin:e.win,afterDraw:e.draw}));
        g.pending=null; selection=null;
      }
      if (g.statsVersion === 2) observations(c,s,e);
      record(c,g,e);
      g.cursor=result.state;
    }
    if (g.calls.length!==3) fail('An incomplete sequence of coaching decisions cannot be posted.');
    g.finished=true;
    return g;
  }
  function start(input) {
    var c=context(input);
    return advance(c,{version:1,statsVersion:2,sportKey:input.sportKey,home:c.home,finished:false,calls:[],pending:null,
      cursor:initial(c),formations:[],stats:[],tape:[]});
  }
  function choose(input,saved,optionId) {
    validate(input,saved);
    if (saved.finished || typeof optionId!=='string') fail('Select a play at an open checkpoint.');
    return advance(context(input),copy(saved),optionId);
  }
  function validate(input,g) {
    var c=context(input), invalid='The saved coaching record is incomplete.';
    if (!g || g.version!==1 || (g.statsVersion!==undefined && g.statsVersion!==2) || g.sportKey!==input.sportKey || g.home!==c.home || !Array.isArray(g.calls) ||
        g.calls.length>3 || !g.cursor || !Array.isArray(g.tape) || !g.tape.length || g.tape.length>1000 ||
        g.tape.length!==g.cursor.n || !Array.isArray(g.formations) || !Array.isArray(g.stats) ||
        typeof g.finished!=='boolean' || g.finished!==g.cursor.finished || g.finished!==!g.pending ||
        g.finished!==(g.calls.length===3) || g.pending && g.pending.eventIndex!==g.tape.length) fail(invalid);
    g.formations.forEach(function(pair){
      if (!Array.isArray(pair) || pair.length!==2 || pair.some(function(ids,i){
        var count=c.starters[i].length+(c.f==='volleyball'?-1:c.f==='baseball'?1:0);
        return !Array.isArray(ids) || ids.length!==count || ids.some(function(id,j){return !c.player(i,id)||ids.indexOf(id)!==j;});
      })) fail(invalid);
    });
    var previous=-1;
    g.calls.concat(g.pending?[g.pending]:[]).forEach(function(call,i){
      if (!call || !Number.isInteger(call.eventIndex) || call.eventIndex<=previous || !call.event ||
          call.event.callIndex!==i || !Array.isArray(call.options) || call.options.length<2 || call.options.length>3) fail(invalid);
      previous=call.eventIndex;
      call.options.forEach(function(o){
        if (!o || !Array.isArray(o.branches) || !o.branches.length ||
            Math.abs(o.branches.reduce(function(n,t){return n+t.chance;},0)-1)>0.00001 ||
            o.branches.some(function(t){return !(t.chance>=0 && t.chance<=1 && t.win>=0 && t.draw>=0 && t.win+t.draw<=1.000001);})) fail(invalid);
      });
      if (call!==g.pending) {
        var e=decode(c,g,g.tape[call.eventIndex]);
        if (e.callIndex!==i || e.play!==call.selection || !call.options.some(function(o){return o.id===call.selection;}) ||
            e.outcome!==call.outcome || e.win!==call.afterWin || e.draw!==call.afterDraw) fail(invalid);
      }
    });
    var last=decode(c,g,g.tape[g.tape.length-1]);
    if (c.f!=='volleyball' && last.score.join()!==g.cursor.score.join()) fail(invalid);
    return g;
  }
  function project(input,g) {
    var c=context(input);
    validate(input,g);
    var events=g.tape.map(function(row){return decode(c,g,row);}), last=events[events.length-1];
    return copy({statsVersion:g.statsVersion || 1,events:events,calls:g.calls,pending:g.pending,score:g.cursor.score,finished:g.finished,
      win:last.win,draw:last.draw,segmentStart:g.calls.length?g.calls[g.calls.length-1].eventIndex:0});
  }
  function result(input,g) {
    validate(input,g);
    if (!g.finished) fail('The game still has a coaching decision.');
    var c=context(input),s=g.cursor,h=c.home,other=1-h,details;
    function orient(pair) { return [pair[h],pair[other]]; }
    if (c.f==='basketball') details={regulationMinutes:40,overtimes:(s.limit-144)/18};
    if (c.f==='soccer') details={regulationMinutes:90,substitutions:5};
    if (c.f==='volleyball') details={sets:s.sets.map(orient),format:'Best of five, 25 points, fifth set 15, win by two'};
    if (c.f==='football') details={quarters:4,overtimes:s.ot,twoPoints:orient(s.twoPoints),scoring:'Touchdowns, extra points, two-point conversions and field goals'};
    if (c.f==='softball'||c.f==='baseball') details={regulationInnings:s.reg,innings:s.inning,
      lineScore:{home:s.lines[h].slice(),away:s.lines[other].slice()},designatedHitter:c.f==='baseball',sacHits:orient(s.sacHits)};
    if (g.statsVersion === 2) details.statsVersion = 2;
    var boxes=input.players.map(function(roster){return roster.map(function(player){return {player:player,stats:{gp:0}};});});
    g.tape.forEach(function(row){
      var e=decode(c,g,row);
      e.deltas.forEach(function(d) {
        var p=c.player(d[0],d[1]), stats=boxes[d[0]][input.players[d[0]].indexOf(p)].stats;
        stats.gp=1;
        Object.keys(d[2]).forEach(function(k){stats[k]=(stats[k]||0)+d[2][k];});
      });
      if (c.f==='baseball'||c.f==='softball') e.active.forEach(function(ids,i) {
        ids.forEach(function(id){boxes[i][input.players[i].indexOf(c.player(i,id))].stats.gp=1;});
      });
    });
    return {home:boxes[h],away:boxes[other],homeScore:s.score[h],awayScore:s.score[other],details:details};
  }
  return {start:start,choose:choose,validate:validate,project:project,result:result};
}());
if (typeof module!=='undefined' && module.exports) module.exports=CoachEngine;
