/* Week 7 • A scheduled, student-coached contest. One recorded event stream
 * drives the broadcast, scoreboard, player box scores and decision archive.
 * The cursor advances only inside accepted student coaching mutations. */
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
        if ((c.modern ? side === s.side : side) && s.counter) mean = Math.max(0.01, mean + s.counter);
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
      var remainingSeconds = Math.round(s.limit*50/3) - (s.hoopElapsed || 0);
      time = c.modern ? Math.max(0,remainingSeconds/2400) : (s.limit - s.n) / 144;
      spread = 7.2 * Math.sqrt(Math.max(time, 1 / 144));
      lift = (c.modern ? remainingSeconds <= 30 : (s.limit - s.n) % 2) ? (s.side ? -0.98 : 0.98) : 0;
      if (!c.modern && s.limit - s.n === 1 && Math.abs(d) > 3) return {win:d > 0 ? 1 : 0,draw:0};
    } else if (c.f === 'football') {
      time = s.ot ? 0.09 : (3600 - s.elapsed) / 3600;
      spread = 8.5 * Math.sqrt(time + 0.025);
      var possession = s.tryPoint ? 0.96 : (100 - s.yard) / 100 * 5.6 - (s.down - 1) * 0.6;
      // A regulation conversion is followed by the opponent taking over
      // at its own 25. Include that possession on both sides of the try.
      if (c.modern && s.tryPoint && !s.ot && s.elapsed<3600) possession -= 1.4;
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
    if (c.modern) return possession(c,s,r);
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

  // Version 2. The clock belongs to the possession, not to the choice
  // counter. Keep the original regulation and overtime units in s.limit.
  function possession(c,s,r) {
    var a=s.side, b=1-a, elapsed=s.hoopElapsed || 0, overtime=elapsed>=2400;
    var length=overtime?300:c.input.sportKey==='mens-basketball'?1200:600;
    var left=length-elapsed%length, remaining=Math.round(s.limit*50/3)-elapsed;
    var period=overtime?'OT '+(1+Math.floor((elapsed-2400)/300)):ord(1+Math.floor(elapsed/length));
    var active=c.starters.map(function (line,i) {
      return line.map(function (id,j) {
        var reserve=c.sub(i,id);
        var direction=!i && c.plan && c.plan.starterId===id ? c.plan.direction : 'same';
        var stint=(elapsed+100*j)%1200;
        if (!i && j===2 && s.wing && elapsed<s.wingUntil) return s.wing;
        return reserve && remaining>150 && elapsed>130 && stint>=530 &&
          stint<530+{more:435,less:90,same:245}[direction] ? reserve : id;
      });
    });
    var team=active[a], def=active[b], guard=team[0], rim=def[4];
    var e=table(c,s,a,active,period,clock(left),4.4);
    e.passerId=guard; e.playerId=guard; e.defenderId=rim; e.route='attack';
    var wall=clamp(c.rate(b,rim,'blocks','minutes',0.035,180),0.01,0.1);
    var strip=clamp(c.rate(b,def[0],'steals','minutes',0.05,150),0.01,0.11);
    var loose=clamp(c.rate(a,guard,'turnovers','minutes',0.075,150),0.025,0.16);
    var glass=clamp(0.205+c.rate(a,team[4],'offensiveRebounds','minutes',0.05,125)-
      0.5*c.rate(b,rim,'defensiveRebounds','minutes',0.12,125),0.11,0.31);
    var last=remaining<=30, hurry=remaining<=65 && s.score[a]<s.score[b];
    var base=14+Math.floor(r()*9), choice=Math.floor(r()*3);
    var options=[], title, situation=margin(s)+'. ', metric=a?'Clean stop':'Score', key, value;
    // Make, lose possession, miss with a new shot clock, miss and lose
    // control. A rebound is unavailable on a shot taken at the horn.
    function shot(play,label,desc,route,id,seconds,bonus,risk,crash,defender) {
      var deep=route==='three'||route==='wing', points=deep?3:2;
      var skill=deep?c.rate(a,id,'threePm','threePa',0.335,60):c.rate(a,id,'fgm','fga',0.45,95);
      var make=clamp(skill+c.edge(a)*0.10+bonus-(deep?0.13:0.6)*wall-(left<5?0.06:0),0.17,0.72);
      var steal=clamp((strip+loose)*risk,0.025,0.30), p=make*(1-steal);
      var time=Math.min(left,s.offBoard?20:30,seconds), miss=1-steal-p;
      var board=time===left?0:miss*glass*crash;
      var results=[[(a?'Allow ':'Make ')+points+' points',p,!a,'made'],[a?'Steal':'Turnover',steal,!!a,'steal']];
      if (board) results.push([a?'They rebound':'Offensive rebound',board,false,'board']);
      results.push([time===left?'Miss at horn':a?'Defensive rebound':'They rebound',0,!!a,'miss']);
      var o=option(e,play,0,defender||id,label,desc,results);
      o.route=route; o.shooter=id; o.points=points; o.time=time;
      options.push(o);
    }
    if (a) {
      title=remaining<=60?'Get the ball back':'Set the defense';
      key='Their guard'; value=c.num(a,guard);
      situation+='They have the ball. A clean stop ends their possession without a score.';
      shot('press','Trap the ball','Two defenders chase a steal, leaving space behind.','drive',guard,
        hurry?7:12,0.161,1.78,1.2,def[0]);
      shot('zone','Pack the paint','Protect the lane and concede a corner look.','three',team[1],
        hurry?9:base+2,0.014,0.58,0.75,rim);
      shot('perimeter','Deny the three','Crowd their shooter and leave a one-on-one inside.','post',team[4],
        hurry?8:base,0.099,0.82,1.03,def[1]);
      if (remaining<=49 && remaining>3 && diff(s)<0 && diff(s)>=-6) {
        var ft=clamp(c.rate(a,guard,'ftm','fta',0.74,28),0.48,0.94);
        options.push(option(e,'foul',0,def[0],'Foul on the drive','Stop the clock in two seconds. Their guard shoots two.',[
          ['Two made',ft*ft,false,'both'],['One made',2*ft*(1-ft),false,'one'],['Both missed',0,true,'none']
        ]));
      }
    } else {
      var shooter=c.player(a,team[1]).stats || {};
      key='Corner shooter'; value=c.num(a,team[1])+(shooter.threePa?' · '+shooter.threePm+'/'+shooter.threePa+' from deep':'');
      title=last?'Last shot?':s.offBoard?'Second chance':choice===0?'Use a screen?':choice===1?'Inside or out?':'Set the tempo';
      situation+=last && diff(s)===-2?'A two can tie it. A three can put you ahead.':
        s.offBoard?'Your rebound resets the shot clock.':'Your ball. Balance shot quality and time.';
      var quick=last && !hurry ? left : hurry ? 7 : base;
      shot('drive','Drive to the basket','Attack the rim for two. Help can strip the ball.','drive',guard,quick,0.14,1.12,0.81);
      if (choice===0 && !last) shot('roll','Pick and roll','Screen high and slip the big into the lane.','roll',team[3],quick+2,0.158,1.27,0.95);
      else if (choice===1 && !last) shot('post','Feed the post','Get a close look with a second rebounder near the rim.','post',team[4],quick+2,0.136,1.17,1.25);
      else shot('jumper','Pull up','Take a quick midrange shot before help arrives.','jumper',team[2],Math.min(11,quick),0.037,0.58,0.87);
      shot('three','Corner three','Draw help and kick to the corner for three.','three',team[1],quick,0.014,0.74,1);
      var reserve=c.sub(0,c.starters[0][2]);
      if (elapsed>=770 && remaining>240 && !s.wing && reserve && reserve!==team[2]) {
        shot('wing','Sub a fresh wing','Bring in '+c.num(a,reserve)+' for three minutes and run a wing three.','wing',reserve,base,0.023,0.91,0.9);
      } else if (s.fast && !last) {
        shot('runout','Push in transition','Race downcourt before the defense can set.','runout',team[2],7,0.20,1.56,0.72);
      } else if (left>9 && !hurry) {
        shot('delay','Slow it down','Use up to '+(s.offBoard?19:29)+' seconds before a late pull-up.','delay',team[0],s.offBoard?19:29,0.054,0.89,0.9);
      }
    }
    return plan(e,options,function(q,v,o,t) {
      var foul=o.play==='foul', id=o.shooter||guard, name=c.num(a,id), handler=c.num(a,guard);
      var seconds=foul?2:t.result==='steal'?Math.min(6,o.time):o.time;
      if (s.offBoard) seconds=Math.min(20,seconds);
      if (o.play==='wing') { q.wing=id; q.wingUntil=elapsed+180; v.active[a][2]=id; }
      v.route=o.route||o.play; v.playerId=id; v.title=o.label; v.description=o.description;
      v.beats=[[0,handler+' brings the ball up.']];
      q.hoopElapsed=elapsed+seconds; v.clockEnd=clock(left-seconds);
      creditTime(v,Math.floor(q.hoopElapsed/60)-Math.floor(elapsed/60));
      q.fast=false; q.offBoard=false; q.side=b;
      if (foul) {
        var ftm=t.result==='both'?2:t.result==='one'?1:0;
        v.beats.push([0.26,c.num(b,def[0])+' fouls the shooter.'],[0.48,name+' steps to the line.']);
        add(v,a,id,{fta:2,ftm:ftm,points:ftm});
        q.score[a]+=ftm;
        v.headline=ftm+' of 2'; v.outcome=name+' makes '+ftm+' of two free throws.';
        if (ftm===0) { add(v,b,rim,{rebounds:1,defensiveRebounds:1}); v.outcome+=' '+c.num(b,rim)+' rebounds.'; }
      } else if (t.result==='steal') {
        add(v,a,guard,{turnovers:1}); add(v,b,def[0],{steals:1});
        v.headline='Turnover'; v.outcome=c.num(b,def[0])+' steals the ball from '+handler+'.'; q.fast=true;
      } else {
        var made=t.result==='made', deep=o.points===3;
        if (id!==guard) v.beats.push([0.47,handler+' finds '+name+'.']);
        v.beats.push([0.71,name+' shoots for '+o.points+'.']);
        add(v,a,id,{fga:1,fgm:+made,threePa:+deep,threePm:+(made&&deep),points:made?o.points:0});
        if (made) {
          q.score[a]+=o.points; if (id!==guard) add(v,a,guard,{assists:1});
          v.headline=deep?'Three points!':'Two points!'; v.outcome=name+' scores '+o.points+' points.';
        } else if (t.result==='board') {
          var big=team[4];
          add(v,a,big,{offensiveRebounds:1,rebounds:1}); q.side=a; q.offBoard=true;
          v.headline='Offensive rebound'; v.outcome=name+' misses. '+c.num(a,big)+' keeps the ball alive.';
        } else {
          v.headline='Off the rim'; v.outcome=name+' misses.';
          if (seconds<left) {
            add(v,b,rim,{defensiveRebounds:1,rebounds:1}); v.outcome+=' '+c.num(b,rim)+' rebounds.'; q.fast=true;
          }
        }
      }
      if (seconds===left) {
        q.fast=false; q.offBoard=false;
        if (left===remaining) { if (diff(q)) q.finished=true; else q.limit+=18; }
      }
    },title,situation,metric,key,value);
  }

  function soccer(c,s,r,index) {
    if (c.modern) return attackMinute(c,s,r);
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

  // One attack minute models both teams' build-up and a single final move.
  // The next side's danger is also used by its continuation forecast.
  function attackMinute(c,s,r) {
    var a=s.side,b=1-a,n=s.n, counter=s.counter>0, corner=!counter && r()<0.136;
    var active=c.starters.map(function (line,i) {
      var ids=line.slice(), used=[];
      function change(slot,id) {
        if (!id || used.length>=5 || ids[slot]!==line[slot] || ids.includes(id)) return;
        used.push(id); ids[slot]=id;
      }
      if (!i && c.plan && c.plan.direction==='more' && n>=48) change(line.indexOf(c.plan.starterId),c.plan.reserveId);
      if (!i && s.fwd) change(9,s.fwd);
      [5,1,8,6,10,3,7].forEach(function (slot,j) {
        if (n>=60+j*5) change(slot,c.sub(i,line[slot],used));
      });
      return ids;
    });
    var team=active[a],def=active[b],keeper=def[0],passer=team[5], late=n>=75;
    var e=table(c,s,a,active,n<45?'1ST':'2ND',clock((45-n%45)*60),5);
    e.clockEnd=clock((44-n%45)*60); e.isCorner=corner;
    e.playerId=team[9]; e.passerId=passer; e.defenderId=keeper;
    e.route=corner?'corner':'attack';
    var goalie=c.player(b,keeper).stats || {};
    var saves=(18+(goalie.saves||0))/(25+(goalie.saves||0)+(goalie.goalsAllowed||0));
    var pass=clamp(c.rate(a,passer,'passCompletions','passAttempts',0.77,90),0.60,0.93);
    var guard=clamp(c.rate(b,def[2],'tacklesWon','tackles',0.65,30),0.44,0.83);
    var title=corner?(a?'Defend a corner':'Corner from the left'):a?(counter?'Stop the counter':'Off the ball'):
      counter?'Counterattack':late && diff(s)<0?'Chase a goal':'Create a chance';
    var options=[], key=a?'Your keeper':corner?'Corner taker':'On the ball', value=a?c.num(b,keeper):c.num(a,passer);
    var situation=margin(s)+'. '+(a?'Their attack. Choose where to defend.':
      late && !diff(s)?'A draw is possible. How many players go forward?':'Balance the chance to score against a break the other way.');
    function tactic(play,label,description,route,id,attempt,quality,risk,marker) {
      var finish=clamp(c.rate(a,id,'goals','shots',0.116,34),0.047,0.205);
      var shoot=clamp(attempt+(pass-0.77)*0.18-(guard-0.65)*0.22,0.105,0.64);
      var convert=clamp(quality*(1+(finish-0.116)*2.6+(0.72-saves)*1.4+c.edge(a)*0.47),0.045,0.24);
      var goal=shoot*convert*0.86;
      if (s.counter) {
        goal=clamp(goal+s.counter,0.004,0.17);
        shoot=Math.max(shoot,goal/0.32);
      }
      var save=(shoot-goal)*clamp(0.33+(saves-0.72)*0.28,0.26,0.4);
      var o=option(e,play,0,marker||id,label,description,[
        [a?'Concede':'Goal',goal,!a,'goal'],['Keeper saves',save,!!a,'save'],
        ['Off target',shoot-goal-save,!!a,'wide'],['Pass cut out',0,!!a,'clear']
      ]);
      o.route=route; o.shooter=id; o.risk=risk;
      options.push(o);
    }
    if (corner && !a) {
      tactic('near','Near post','A low cross beats the first defender or gets cut out.','near',team[8],0.28,0.162,0.009);
      tactic('spot','Penalty spot','Meet a lofted cross in traffic with numbers forward.','spot',team[9],0.36,0.149,0.027);
      tactic('short','Short corner','Roll it short and shoot from the edge with cover back.','short',team[8],0.425,0.072,-0.012);
      tactic('far','Far post','Float the ball over the pack to a late runner.','far',team[10],0.31,0.159,0.018);
    } else if (corner) {
      e.route='spot';
      tactic('mark','Man marking','Track runners into the box. Leave one outlet upfield.','spot',team[9],0.30,0.164,0.025,def[2]);
      tactic('six','Guard the six','Keep the central defenders deep to protect the keeper.','spot',team[9],0.405,0.100,-0.006,def[3]);
      tactic('claim','Keeper comes out','Try to claim the cross early. A miss leaves the goal exposed.','spot',team[9],0.224,0.204,0.014,keeper);
    } else if (a) {
      e.route=counter?'break':r()<0.52?'cross':'build';
      var forward=e.route==='cross'?team[10]:team[9]; e.playerId=forward;
      tactic('high','High press','Step up for a turnover and a quick break. Space opens behind you.',e.route,forward,0.215,0.189,0.039,def[6]);
      tactic('compact','Stay compact','Protect the middle and allow a more distant shot.',e.route,forward,0.325,0.086,0,def[2]);
      tactic('cover','Cover the flank','Close the wide lane and keep an outlet ready.',e.route,forward,e.route==='cross'?0.24:0.31,0.126,0.016,def[1]);
    } else {
      tactic('break',counter?'Race forward':'Commit runners','Flood the box. A turnover can launch a counter.','break',team[9],0.308,0.152,0.049);
      if (counter || n%4<2) tactic('cross','Cross early','Find the far winger before the back line settles.','cross',team[10],0.245,0.144,0.012);
      else tactic('build','Work it inside','Wait for a through ball. The defense may intercept it.','build',team[9],0.256,0.141,0.006);
      tactic('shape','Shoot from range','Keep the backs home and shoot from outside the area.','shape',team[8],0.35,0.057,-0.013);
      var fresh=n>=48 && n<75 && !s.fwd && team[9]===c.starters[0][9] && c.sub(0,team[9],team);
      if (fresh && !team.includes(fresh) && team.filter(function(id){return !c.starters[0].includes(id);}).length<5) {
        tactic('fresh','Change forwards',c.num(0,fresh)+' replaces '+c.num(0,team[9])+' for a run behind the line.','fresh',fresh,0.29,0.13,0.009);
      }
    }
    return plan(e,options,function(q,v,o,t) {
      var id=o.shooter, who=c.num(a,id), taker=c.num(a,passer);
      var goal=t.result==='goal', stopped=t.result==='save', shot=t.result!=='clear';
      if (o.play==='fresh') { q.fwd=id; v.active[0][9]=id; }
      v.playerId=id; v.route=o.route; v.title=o.label; v.description=o.description;
      v.beats=[[0,taker+(corner?' sets up the corner.':' looks upfield.')],
        [corner?0.10:0.24,taker+(o.route==='short'?' plays it short.':o.route==='cross' || corner?' delivers the cross.':' plays it forward.')]];
      if (shot) {
        v.beats.push([corner?0.5:0.63,who+' shoots.']);
        add(v,a,id,{shots:1,shotsOnTarget:+(goal||stopped),goals:+goal});
        if (goal || stopped) add(v,b,keeper,{shotsFaced:1,goalsAllowed:+goal,saves:+stopped});
      }
      if (goal) {
        q.score[a]++; add(v,a,passer,{assists:1}); v.headline='Goal!'; v.outcome=who+' scores from '+taker+'’s delivery.';
      } else if (stopped) { v.headline='Saved'; v.outcome=c.num(b,keeper)+' gathers the shot.'; }
      else if (!shot) { v.headline='Cleared'; v.outcome='The defense cuts out the pass.'; }
      else { v.headline='Off target'; v.outcome=who+' shoots wide.'; }
      creditTime(v,1); q.side=b;
      q.counter=!goal && q.n!==45 && q.n!==90 && (!shot || stopped) ? o.risk*0.53 : 0;
      if (q.counter>0) v.outcome+=' A counter is on.';
      if (q.n===90) {
        q.finished=true;
        [0,1].forEach(function(i){if (!q.score[1-i]) add(v,i,v.active[i][0],{cleanSheets:1});});
      }
    },title,situation,a?'Prevent a goal':'Score a goal',key,value);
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
    if (c.modern) return rally(c,s,r);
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

  // Rotate only on side-out. The two middles are opposite in the service
  // order. The libero replaces the back-row middle except on that middle's
  // own serve. Active slots 1 and 4 are always the front outside and middle.
  function rally(c,s,r) {
    var set=s.sets.length+1, limit=set===5?15:25, x=s.points[0], y=s.points[1], n=x+y;
    var point=(x>=limit-1 && x>y)||(y>=limit-1 && y>x);
    var match=point && s.score[+(x<y)]===2, server=s.side;
    var service=n===0 || r()<0.48, a=service?server:1-server, b=1-a;
    var order=[0,1,4,3,2,5], launch=[], servers=[], middleServing=[], frontOutside=[];
    var active=c.starters.map(function (ids,i) {
      var line=ids.slice(), turn=s.rotation[i]%6, front=[1,2,3].map(function(j){return order[(turn+j)%6];});
      var outside=front.includes(1)?1:2, middle=front.includes(4)?4:5;
      if (!i && c.plan && set===3 && (c.plan.direction==='more'||c.plan.direction==='same' && n>=16))
        line[ids.indexOf(c.plan.starterId)]=c.plan.reserveId;
      if (!i && s.sub && s.subSet===set) line[s.subSlot]=s.sub;
      servers[i]=line[order[turn]];
      launch[i]=front.includes(3);
      middleServing[i]=server===i && order[turn]===9-middle;
      frontOutside[i]=outside;
      return [line[0],line[outside],line[3-outside],line[3],line[middle],middleServing[i]?servers[i]:line[6]];
    });
    var team=active[a],def=active[b],setter=team[0],blocker=def[4], receiver=active[1-server][r()<0.62?5:2];
    var e=table(c,s,a,active,'SET '+set,s.score.join('–'),4.3);
    e.scoreBefore=s.points.slice(); e.server=server; e.receiver=receiver;
    e.defenderId=blocker; e.passerId=setter; e.playerId=service?servers[a]:team[1];
    e.targets={outside:team[1],middle:team[4],right:team[3],server:servers[server],back:team[2]};
    if (!launch[a]) e.targets.backRight=team[3];
    if (middleServing[a]) e.targets.secondMiddle=team[5];
    if (middleServing[b]) e.targets.otherMiddle=def[5];
    var edge=c.edge(a)*0.075;
    var setSkill=clamp((c.rate(a,setter,'assists','sets',9,32)-9)*0.009,-0.04,0.04);
    var block=clamp(c.rate(b,blocker,'blocks','sets',0.76,35),0.25,1.44);
    function errorRisk(id) { return clamp(c.rate(1-server,id,'receptionErrors','receptions',0.068,42),0.025,0.145); }
    var options=[], title, key='Serving', value=(server?'Their ':'Your ')+c.num(server,servers[server])+' · rotation '+(1+s.rotation[server]%6);
    var situation=(match?'Match point. ':point?'Set point. ':'')+'Sets '+s.score.join('–')+'. ';
    if (service) {
      e.route='serve';
      var id=servers[a];
      e.targets.serve=id;
      title=a?'Organize reception':'Serve placement';
      situation+=a?'Set your passing formation.':'Choose pace and target.';
      function serve(play,label,desc,who,aceBoost,faultBoost,returnBoost) {
        var error=errorRisk(who);
        var ace=clamp(0.028+c.rate(a,id,'aces','sets',0.21,40)*0.09+(error-0.068)*0.61+aceBoost,0.018,0.17);
        var fault=clamp(c.rate(a,id,'serviceErrors','sets',0.32,40)*0.17+faultBoost,0.025,0.22);
        var win=clamp(0.429+edge+(error-0.068)*0.42+returnBoost,0.34,0.58);
        var o=option(e,play,0,a?who:id,label,desc,[
          [a?'Their ace':'Ace',ace,!a,'ace'],[a?'Their fault':'Service error',fault,!!a,'fault'],
          [a?'Lose after return':'Win after return',(1-ace-fault)*win,!a,'kill'],[a?'Side out':'Lose rally',0,!!a,'return']
        ]);
        o.receiver=who; options.push(o);
      }
      if (a) {
        serve('receive','Libero takes it','Give the libero the seam. Keep the pin hitters free.',def[5],-0.006,0.032,0.008);
        serve('seam','Pass from deep','Drop an outside hitter back to take the deep serve.',def[2],0.017,0.032,-0.012);
        serve('stepUp','Step up short','Move a hitter forward to take a short ball early.',def[1],0.036,0.032,-0.031);
      } else {
        serve('serve','Float serve','Serve into the seam with less risk of a miss.',receiver,-0.017,-0.019,-0.021);
        serve('power','Jump serve','Aim deep for an ace. Extra pace risks a fault.',def[2],0.056,0.097,0.022);
        serve('target','Target '+c.num(1,def[1]),'Serve short to pull their outside hitter off the net.',def[1],0.005,0.036,0.006);
      }
    } else {
      var received=errorRisk(receiver), quality=clamp((0.068-received)*0.8,-0.07,0.04);
      var pressure=clamp((c.rate(server,servers[server],'aces','sets',0.23,35)-0.23)*0.05,-0.012,0.018);
      function hit(play,label,desc,route,id,boost,risk,wall,defender) {
        var kills=c.rate(a,id,'kills','attacks',0.39,65), errors=c.rate(a,id,'attackErrors','attacks',0.15,80);
        var p=clamp(0.415+(kills-0.39)*0.46+edge+setSkill+quality-pressure+boost,0.27,0.556);
        var err=clamp(0.094+(errors-0.15)*0.44+risk-quality*0.5,0.045,0.162);
        var stuff=clamp(0.069+(block-0.76)*0.045+wall,0.03,0.144);
        var rallyWin=clamp(0.43+edge+0.28*(kills-errors-0.24),0.33,0.56);
        var o=option(e,play,0,defender||id,label,desc,[
          ['First attack scores',p,!a,'kill'],['Attack error',err,!!a,'error'],['Blocked',stuff,!!a,'block'],
          ['Second attack scores',(1-p-err-stuff)*rallyWin,!a,'recycle'],['Counterattack scores',0,!!a,'return']
        ]);
        o.route=route; o.hitter=id; options.push(o);
      }
      if (a) {
        e.route=r()<0.5?'outside':'middle'; e.playerId=team[e.route==='outside'?1:4];
        title='Defend the net'; situation+='Your serve. Set the defense for their first attack.';
        hit('doubleBlock','Double block','Close two blockers on their first hitter. Leave a seam behind.',e.route,e.playerId,0.014,0,0.069,blocker);
        hit('deepCover','Defend deep','Drop a defender back to dig the hard swing.',e.route,e.playerId,-0.047,-0.008,-0.03,def[2]);
        hit('read','Read the setter','Hold the middle until the set leaves the hands.',e.route,e.playerId,e.route==='middle'?0.01:-0.026,0.012,0.009,blocker);
      } else {
        e.route='attack';
        title='Choose the attack'; situation+='On serve receive. '+c.num(0,receiver)+' takes the pass.';
        hit('outside','Set the outside','Send a high ball to the left pin.','outside',team[1],-0.022,-0.019,0.009);
        hit('middle','Quick middle','Race the block with a fast set that needs a clean pass.','middle',team[4],0.012+quality,0.017,-0.014);
        hit('right',launch[a]?'Right side':'Back-row attack',launch[a]?'Back-set to the opposite hitter.':'Launch from behind the attack line.','right',team[3],launch[a]?0.006:-0.016,0.003,-0.008);
        var sub=set===2 && n>=9 && !s.sub && c.sub(0,team[1],team);
        if (sub) hit('fresh','Change hitters',c.num(0,sub)+' takes the outside slot for the rest of this set.','outside',sub,0.017,0.015,0.003);
        else if (point || n>=limit) hit('line','Rip the line','Aim down the sideline for a narrow opening.','line',team[1],0.063,0.055,0.017);
      }
    }
    return plan(e,options,function(q,v,o,t) {
      if (o.play==='fresh') { q.subSlot=frontOutside[0]; q.subSet=set; q.sub=o.hitter; v.active[0][1]=o.hitter; }
      var id=service?servers[a]:o.hitter, result=t.result, win=['kill','ace','recycle'].includes(result), winner=win?a:b;
      var who=c.num(a,id), recv=o.receiver||receiver;
      v.route=service?o.play:o.route; v.receiver=recv; v.playerId=id;
      v.title=match?'Match point':point?'Set point':o.label; v.description=o.description;
      v.beats=service?[[0,who+' gets ready.'],[0.30,who+' serves.']]:
        [[0,c.num(a,recv)+' passes.'],[0.34,c.num(a,setter)+' sets to '+who+'.'],[0.68,who+' attacks.']];
      if (result!=='fault') add(v,1-server,recv,{receptions:1,receptionErrors:+(result==='ace')});
      if (!service) add(v,a,id,{attacks:1,attackErrors:+(result==='error'||result==='block')});
      if (result==='ace') {
        add(v,a,id,{aces:1}); v.headline='Service ace!'; v.outcome=who+' beats '+c.num(b,recv)+' with the serve.';
      } else if (result==='fault') {
        add(v,a,id,{serviceErrors:1}); v.headline='Serve long'; v.outcome=who+' misses the end line.';
      } else if (result==='block') {
        add(v,b,blocker,{blocks:1}); v.headline='Stuff block'; v.outcome=c.num(b,blocker)+' blocks '+who+' for the point.';
      } else if (result==='error') {
        v.headline='Attack error'; v.outcome=who+' hits long.';
      } else {
        var striker=service || result==='return'?v.active[winner][1]:id;
        if (result==='return'||result==='recycle') add(v,b,def[2],{digs:1});
        add(v,winner,striker,{kills:1,attacks:+(service||result!=='kill')});
        add(v,winner,v.active[winner][0],{assists:1});
        v.headline=result==='return'?'Counterattack':result==='recycle'?'Second swing':'Kill!';
        v.outcome=c.num(winner,striker)+(result==='recycle'?' wins it on the second attack.':' puts it away.');
      }
      v.active.forEach(function(ids,i) {
        ids.forEach(function(player) {
          if (!q.used[i].includes(player)) { q.used[i].push(player); add(v,i,player,{sets:1}); }
        });
      });
      if (winner!==server) q.rotation[winner]++;
      q.side=winner; q.points[winner]++; v.score=q.points.slice();
      if (q.points[winner]>=limit && q.points[winner]-q.points[1-winner]>=2) {
        q.sets.push(q.points); q.score[winner]++; q.finished=q.score[winner]===3;
        v.clockEnd=q.score.join('–'); v.outcome+=' Set '+set+' ends '+q.points.join('–')+'.';
        q.points=[0,0]; q.used=[[],[]]; q.side=set%2; q.rotation=[0,0];
      }
    },title,situation,'Win the point',key,value);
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
    if (c.modern) return snap(c,s,r,active,wr,quarter,left);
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

  function snap(c,s,r,active,wr,quarter,left) {
    var a=s.side,b=1-a,team=active[a],def=active[b],qb=team[0],back=team[1],kicker=team[22],punter=team[23];
    var e=table(c,s,a,active,s.ot?'OT '+s.ot:ord(quarter),s.ot?'TRY '+(s.turn+1):clock(left),4.4);
    var fourth=s.down===4, late=!s.ot && (quarter===2 || quarter===4) && left<=65;
    var lead=s.score[a]-s.score[b], needTD=lead<-3 && (quarter===4 && left<100 || s.ot && s.turn);
    var down=ord(s.down)+' & '+(s.toGo===s.yard?'GOAL':s.toGo);
    var title=s.tryPoint?'After the touchdown':fourth?'Fourth down':a?'Call the coverage':'Call the snap';
    var situation=margin(s)+'. '+(s.tryPoint?'Try from the three.':down+'. ')+(a?' Their ball.':' Your ball.');
    var metric='Play succeeds', options=[], safety=def[18+Math.floor(r()*4)], lb=def[15+Math.floor(r()*3)];
    e.down=s.down; e.yard=s.yard; e.toGo=s.toGo; e.tryPoint=s.tryPoint;
    e.playerId=qb; e.passerId=qb; e.defenderId=lb; e.route='attack'; e.targets={slant:wr};
    var pressure=clamp(c.rate(b,lb,'tackles','gp',5,8)*0.008,0.015,0.09);
    var pass=clamp(c.rate(a,qb,'passCompletions','passAttempts',0.60,80)+c.edge(a)*0.12-pressure+0.04,0.43,0.74);
    var pick=clamp(c.rate(a,qb,'interceptionsThrown','passAttempts',0.026,110),0.014,0.05);
    var run=clamp((c.rate(a,back,'rushYards','rushAttempts',4,60)-4)*0.046+c.edge(a)*0.115-pressure+0.04,-0.12,0.1);
    function addPlay(play,route,actor,label,desc,branches,handler,gain) {
      var o=option(e,play,a && actor===handler?1:0,actor,label,desc,branches);
      o.route=route; o.handler=handler;
      if (gain) o.gain=gain;
      options.push(o); return o;
    }
    var fieldGoal=s.yard<=40 && !needTD && (fourth || late && left<=17 || s.ot && s.turn && lead>=-2);
    var punt=fourth && !s.ot && s.yard>40 && !(s.elapsed>=3350 && lead<0);
    var kickChance=clamp(c.rate(a,kicker,'fgMade','fgAttempts',0.72,17)+0.11-(s.yard-20)*0.015,0.25,0.965);
    function fg() {
      addPlay('fieldGoal','fieldGoal',kicker,'Field goal','Try from '+(s.yard+17)+' yards for three.',[
        ['Add three',kickChance,true,'kick'],['Miss',0,false,'miss']
      ],kicker);
    }
    function kickAway() {
      var yards=Math.round(clamp(c.rate(a,punter,'puntYards','punts',40,18),33,49));
      var full=Math.min(yards,s.yard-6), short=Math.max(15,full-17);
      addPlay('punt','punt',punter,'Punt','Trade the ball for field position. Aim for '+full+' yards.',[
        [full+' yards',0.71,true,full+'punt'],[short+' yards',0,false,short+'punt']
      ],punter,full);
    }
    var routes={
      run:[back,'Inside run','Follow the guard between the tackles.',6,0.59+run,0.009],
      sweep:[back,'Outside run','Race to the edge behind a pulling guard.',9,0.416+run,0.015],
      slant:[wr,'Quick slant','Throw behind the linebackers.',9,pass+0.047,0.93*pick],
      screen:[wr,'Receiver screen','Catch it outside and turn upfield.',7,pass+0.118,0.56*pick],
      out:[wr,'Sideline out','Break to the sideline and stop the clock.',11,pass-0.077,1.1*pick],
      action:[team[5],'Play action','Fake the handoff and find the tight end.',15,pass-0.107,1.26*pick],
      corner:[team[5],'Deep corner','Look over the safety for a big gain.',21+Math.floor(r()*11),pass*0.55,1.76*pick]
    };
    var normal=28+Math.floor(r()*12);
    if (s.tryPoint) {
      metric=a?'Deny conversion':'Convert';
      var twoRequired=s.ot>=2;
      if (!a) {
        title=twoRequired?'Two-point try':'One or two?';
        if (!twoRequired) addPlay('extra','extra',kicker,'Kick for one','Kick from the three for one point.',[
          ['Add one',clamp(c.rate(a,kicker,'extraPoints','extraPointAttempts',0.957,22),0.83,0.99),true,'kick'],['Miss',0,false,'miss']
        ],kicker);
        addPlay('two','two',wr,'Throw for two','Run a short crossing route into the end zone.',[
          ['Add two',pass*0.80,true,'caught'],['Incomplete',0,false,'incomplete']
        ],wr,3);
        addPlay('sneak','sneak',back,'Run for two','Power through the line from the three.',[
          ['Add two',0.468+run,true,'run'],['Stuffed',0,false,'run']
        ],back,3);
      } else if (!twoRequired && !(late && (lead===-2 || lead===1 || lead===-5))) {
        addPlay('extra','extra',kicker,'Extra point','A kick from the three for one.',[
          ['Add one',clamp(c.rate(a,kicker,'extraPoints','extraPointAttempts',0.957,22),0.83,0.99),true,'kick'],['Miss',0,false,'miss']
        ],kicker);
      } else {
        e.route='two'; e.playerId=wr;
        title='Defend the two'; situation+=' They line up to go for two.';
        addPlay('blitz','two',lb,'Rush the gap','Force a fast throw before the receiver breaks.',[
          ['They convert',pass*0.80+0.018,false,'caught'],['Forced miss',0,true,'incomplete']
        ],wr,3);
        addPlay('man','two',safety,'Press the receiver','Jam the crossing route at the goal line.',[
          ['They convert',pass*0.8+pressure-0.048,false,'caught'],['Covered',0,true,'incomplete']
        ],wr,3);
      }
    } else if (a && fieldGoal && (s.toGo>2 || late || s.ot && s.turn)) fg();
    else if (a && punt && s.toGo>2) kickAway();
    else {
      var seek=s.down>=3, goal=s.yard<=5, short=s.toGo<=3;
      var ground=short || goal || r()<0.54?'run':'sweep';
      var air=late && lead<=0?'out':s.toGo<=7 && !fourth && r()<0.42?'screen':'slant';
      var third=goal?'sweep':short?'action':s.yard>16 && r()<0.55?'corner':'action';
      function scrimmage(route,scheme,marker,label,desc) {
        var row=routes[route], id=row[0], rush=route==='run'||route==='sweep';
        var p=row[4], turnover=row[5], gain=Math.min(s.yard,row[3]);
        var small=rush?Math.min(2,Math.max(0,s.toGo-1)):0;
        if (rush && short) { p+=route==='run'?0.105:0.069; gain=Math.min(gain,4); }
        if (!rush) {
          p+=clamp(c.rate(a,id,'receptions','targets',0.655,35)-0.655,-0.11,0.11)*0.52;
          if (s.yard<=6) p-=0.105;
          if (seek && gain<s.toGo && route!=='screen') { p-=0.024*(s.toGo-gain); gain=s.toGo; }
        }
        if (scheme==='blitz') {
          p-=rush?0.062:route==='screen'? -0.125:0.082;
          turnover*=1.28; gain=Math.min(s.yard,gain+(rush?2:5));
        } else if (scheme==='shell') {
          if (gain>13) p-=0.093; else p+=0.09;
          gain=Math.min(gain,13); turnover*=0.92;
        } else if (scheme==='man') { p+=rush?0.046:-0.037; turnover*=1.37; }
        else if (scheme==='zone') { p+=rush?0.03:0.016; turnover*=1.58; gain=Math.min(gain,14); }
        else if (scheme==='goalLine') { p+=rush?-0.091:0.056; turnover*=0.89; }
        p=clamp(p,0.15,0.85);
        var big=Math.min(s.yard, gain+(rush?9:6));
        var event=gain===s.yard?'Touchdown':'Gain '+gain+' yards';
        var branches=[], breakaway=gain<big?p*(rush?0.136:0.127):0;
        if (breakaway) branches.push([big===s.yard?'Touchdown':'Gain '+big+' yards',breakaway,!a,'long']);
        branches.push([event,p-breakaway,!a,'gain'],[rush?'Fumble lost':'Interception',turnover,!!a,rush?'fumble':'interception'],
          [rush?'Held to '+small+' yards':'Incomplete',0,!!a,rush?'short':'incomplete']);
        var o=addPlay(scheme||route,route,marker||id,label||row[1],(desc||row[2])+(a?'':' Aim for '+gain+' yards.'),branches,id,gain);
        o.shortGain=small; o.longGain=big;
      }
      if (!a) {
        if (fourth) { metric='Convert or kick'; situation+=' Reach the line or choose a kick if available.'; }
        var needLong=fourth && s.toGo>6;
        if (!needLong) scrimmage(ground);
        scrimmage(air);
        scrimmage(third);
        if (fieldGoal) fg();
        else if (punt) kickAway();
        else if (!fourth && options.length<4 && (late || s.n%3===0)) scrimmage(air==='screen'?'slant':'screen');
      } else {
        metric='Stop or short gain';
        var pickRoute=r(), route=pickRoute<(short?0.58:seek?0.16:0.43)?ground:pickRoute<0.77?air:third;
        e.route=route; e.playerId=routes[route][0];
        scrimmage(route,'blitz',lb,'Blitz','Send a linebacker. A clean escape leaves open turf.');
        if (goal || short) scrimmage(route,'goalLine',lb,'Stack the box','Crowd the line at the risk of a quick throw.');
        else scrimmage(route,'shell',safety,'Protect deep','Keep the safety high and concede space underneath.');
        scrimmage(route,s.n%3===1?'man':'zone',safety,s.n%3===1?'Man coverage':'Zone coverage',
          s.n%3===1?'Follow each receiver through the break.':'Read the quarterback and jump passing lanes.');
      }
    }
    return plan(e,options,function(q,v,o,t) {
      var route=o.route,id=o.handler, name=c.num(a,id), passer=c.num(a,qb);
      var special=route==='punt'||route==='fieldGoal'||route==='extra', rush=['run','sweep','sneak'].includes(route);
      var gain=t.result==='long'?o.longGain:t.result==='gain'?o.gain:t.result==='short'?o.shortGain:0;
      var vSeconds=s.ot || s.tryPoint?0:Math.min(left,special?6:
        t.result==='incomplete'||route==='out'||gain===s.yard||t.result==='interception'||t.result==='fumble'?8:
        late && lead<=0?16:normal);
      q.elapsed+=vSeconds; v.clockEnd=s.ot?e.clock:clock(left-vSeconds);
      v.gain=gain; v.route=route; v.playerId=id; v.title=o.label; v.description=o.description;
      v.defenderId=rush?lb:safety; v.beats=[[0,special?'The snap is down.':passer+' takes the snap.']];
      var offense=team.slice(0,11);
      if (special) offense[4]=id;
      offense.forEach(function(p){add(v,a,p,{snaps:1});});
      def.slice(11,22).forEach(function(p){add(v,b,p,{snaps:1});});
      if (s.tryPoint) {
        var kick=route==='extra', good=t.result==='kick'||t.result==='caught'||rush && t.success;
        v.gain=good && !kick?3:0;
        v.beats.push([0.42,kick?name+' kicks.':rush?name+' takes the handoff.':passer+' throws to '+name+'.']);
        if (kick) add(v,a,id,{extraPointAttempts:1,extraPoints:+good});
        if (good) { q.score[a]+=kick?1:2; if (!kick) q.twoPoints[a]++; }
        v.headline=good?kick?'Kick is good':'Two points!':'No conversion';
        v.outcome=name+(good?kick?' adds one.':' adds two.':kick?' misses the kick.':rush?' is stopped short.':' cannot complete the catch.');
        changePossession(q,75);
      } else if (route==='punt') {
        v.gain=parseInt(t.result,10); v.result='punt';
        v.beats.push([0.42,name+' punts.']);
        add(v,a,id,{punts:1,puntYards:v.gain,inside20:+(s.yard-v.gain<20)});
        v.headline='Punt'; v.outcome=name+' punts '+v.gain+' yards.';
        changePossession(q,100-s.yard+v.gain);
      } else if (route==='fieldGoal') {
        v.beats.push([0.35,name+' kicks for three.']);
        add(v,a,id,{fgAttempts:1,fgMade:+t.success});
        if (t.success) q.score[a]+=3;
        v.headline=t.success?'Kick is good':'Kick missed'; v.outcome=name+(t.success?' hits from ':' misses from ')+(s.yard+17)+' yards.';
        changePossession(q,t.success?75:Math.min(80,100-s.yard));
      } else {
        var td=gain===s.yard, caught=gain>0 && !rush, turnover=t.result==='fumble'||t.result==='interception';
        if (rush) {
          v.beats.push([0.34,passer+' hands off to '+name+'.']);
          add(v,a,id,{rushAttempts:1,rushYards:gain,rushTd:+td});
        } else {
          if (route==='action') v.beats.push([0.24,passer+' fakes the handoff.']);
          v.beats.push([0.51,passer+' targets '+name+'.']);
          add(v,a,qb,{passAttempts:1,passCompletions:+caught,passYards:gain,passTd:+td,interceptionsThrown:+turnover});
          add(v,a,id,{targets:1,receptions:+caught,receivingYards:gain,receivingTd:+td});
          team.slice(6,11).forEach(function(p){add(v,a,p,{passBlockSnaps:1});});
          if (turnover) add(v,b,safety,{interceptions:1});
        }
        v.outcome=t.result==='incomplete'?'The pass falls incomplete.':name+' gains '+gain+' yards.';
        if (!turnover && t.result!=='incomplete') v.result=td?'td':rush?'run':'caught';
        if (turnover) {
          var returnSpot=t.result==='fumble'?0:Math.min(s.yard,o.gain);
          v.gain=returnSpot;
          v.headline=rush?'Fumble lost':'Intercepted!';
          v.outcome=rush?name+' fumbles. '+c.num(b,lb)+' recovers.':c.num(b,safety)+' intercepts the pass.';
          changePossession(q,returnSpot===s.yard?80:100-s.yard+returnSpot);
        } else if (td) {
          q.score[a]+=6; q.tryPoint=true; q.yard=3; q.toGo=3; q.down=1;
          v.headline='Touchdown!'; v.outcome=name+' reaches the end zone.';
          var after=q.score[a]-q.score[b];
          if (q.ot && q.turn && after>0 || !q.ot && q.elapsed===3600 && (after>0 || after < -2)) {
            q.finished=true; q.tryPoint=false;
          }
        } else {
          if (t.result!=='incomplete') add(v,b,v.defenderId,{tackles:1});
          q.yard-=gain;
          if (gain>=s.toGo) {
            newDrive(q,a,q.yard); v.headline=q.yard<=10?'First and goal':'First down';
          } else if (fourth) {
            v.headline='Turnover on downs'; v.outcome+=' Turnover on downs.'; changePossession(q,100-q.yard);
          } else { q.toGo-=gain; q.down++; v.headline=t.result==='incomplete'?'Incomplete':gain?'Short gain':'No gain'; }
        }
      }
      if (!s.ot && !q.tryPoint && !q.finished) {
        if (q.elapsed===1800) newDrive(q,c.home,75);
        if (q.elapsed===3600) {
          if (diff(q)) q.finished=true;
          else { q.ot=1; q.turn=0; newDrive(q,c.home,25); }
        }
      }
    },title,situation,metric,s.tryPoint?'From goal':'Ball on',s.tryPoint?'3 yards':s.yard>50?'Own '+(100-s.yard):'Their '+s.yard);
  }

  // Baseball uses a dedicated ninth hitter. Softball keeps the pitcher in
  // that batting slot. A replacement inherits the slot and never re-enters.
  function plate(c,s,r) {
    var a=s.side,b=1-a,bottom=a===c.home,soft=c.f==='softball',active=copy(s.field),field=active[b];
    var slot=(s.atBat[a]+1)%9 || (soft?0:9);
    var batter=active[a][slot], pitcher=field[0], first=s.bases[0],second=s.bases[1],third=s.bases[2];
    var occupied=s.bases.map(function(id,i){return id?['1st','2nd','3rd'][i]:'';}).filter(Boolean);
    var e=table(c,s,a,active,(bottom?'BOT ':'TOP ')+s.inning,s.outs+' OUT',soft?5.4:5.1);
    e.route='plate'; e.batterId=batter; e.playerId=batter; e.passerId=batter; e.defenderId=pitcher;
    e.hit=0; e.outs=s.outs; e.bases=s.bases.slice();
    var title=a?'Work the hitter':'Approach at the plate', metric=a?'Record an out':'Reach base', key=a?'Their batter':'Their pitcher';
    var situation=margin(s)+'. '+(occupied.length?'On '+occupied.join(' and ')+'.':'Bases empty.');
    var context=a?c.num(a,batter):c.num(b,pitcher), options=[];
    var late=s.inning>=s.reg-1, used=s.replaced || [];
    function available(side,id) {
      var p=c.sub(side,id,active[side].concat(used));
      return p && !used.includes(p) && !active[side].includes(p)?p:null;
    }
    function running(id) {
      var stats=c.player(a,id).stats || {}, success=stats.steals||0, caught=stats.caughtStealing||0;
      return (success+7)/(success+caught+10);
    }
    function approach(play,label,description,hitter,pitch,contact,power,patience,action) {
      var actor=action==='send'||action==='hold'?second:a?pitch:hitter;
      var bat=c.rate(a,hitter,'hits','ab',soft?0.286:0.263,65);
      var runs=c.rate(b,pitch,'earnedRuns','outs',soft?0.16:0.14,105);
      var fatigue=pitch===pitcher?Math.max(0,(s.load||[0,0])[b]-(soft?15:19))*0.003:0;
      var base=clamp(bat+(runs-0.14)*0.32+c.edge(a)*0.091+contact+Math.min(0.057,fatigue),0.145,0.418);
      var walk=clamp(c.rate(a,hitter,'walks','ab',0.091,70)*0.6+
        c.rate(b,pitch,'walksAllowed','battersFaced',0.08,85)*0.4+patience,0.03,0.235);
      var hr=clamp(c.rate(a,hitter,'hr','hits',0.085,30)*power,0.012,0.31);
      var strike=clamp(c.rate(b,pitch,'strikeouts','outs',0.28,75)*0.64+
        c.rate(a,hitter,'battingStrikeouts','plateAppearances',0.207,52)*0.43-contact,0.11,0.44);
      var hit=(1-walk)*base, doubles=hit*clamp(0.21*Math.sqrt(power),0.06,0.34);
      var triple=hit*0.024, single=hit*(1-hr)-doubles-triple, out=1-walk-hit;
      var safe=clamp(0.64+(running(second||batter)-0.7)*0.87+(s.outs===2?0.076:0),0.44,0.87);
      var branches=[['Walk',walk,!a,'walk']];
      if (action==='drag') {
        branches.push(['Bunt single',hit,!a,'hit']);
      } else {
        if (action==='send') branches.push(['Single, runner scores',single*safe,true,'score'],['Out at home',single*(1-safe),false,'tag']);
        else branches.push([action==='hold'?'Single, hold at third':action==='hitRun'?'Single, first to third':'Single',single,!a,'hit']);
        branches.push(['Double',doubles,!a,'double'],['Triple',triple,!a,'triple'],['Home run',hit*hr,!a,'hr']);
      }
      branches.push(['Strikeout',strike*out,!!a,'strikeout'],['Ground out',0,!!a,'out']);
      var o=option(e,play,0,actor,label,description,branches);
      o.batter=hitter; o.defenderId=pitch; options.push(o);
    }
    if (a) {
      var fresh=available(0,pitcher);
      approach('pitch','Challenge inside','Attack the strike zone. Reduce walks but risk hard contact.',batter,pitcher,0.021,1.34,-0.038);
      approach('around','Work the corners','Stay away from the barrel and risk ball four.',batter,pitcher,-0.038,0.69,0.052);
      if (third || second || late) {
        approach('guardLines','Guard the lines','Protect against extra bases and leave room up the middle.',batter,pitcher,0.012,0.50,0.005);
      } else if (s.outs===1 || s.atBat[a]%3===2) {
        approach('chase','Go for a chase','Change speeds and finish below the zone. A patient hitter may walk.',batter,pitcher,-0.051,1.18,0.027);
      } else approach('shift','Shade the gaps','Move the outfield deeper to take away drives.',batter,pitcher,0.007,0.61,0.009);
      if (fresh && s.inning>=Math.ceil(s.reg/2) && (s.load||[0,0])[b]>=(soft?8:11)) {
        title='Stay with the pitcher?';
        approach('relief','Go to the bullpen','Bring in '+c.num(b,fresh)+(soft?' to pitch and bat ninth.':' to face this hitter and the next.'),batter,fresh,-0.013,0.94,0.021);
      }
    } else if (second && !third && (s.outs===2 || late || r()<0.53)) {
      title='On a single to left'; metric='Reach without a tag';
      approach('send','Send home','On a single, wave '+c.num(a,second)+' around third and test the throw.',batter,pitcher,0.008,0.85,0,'send');
      approach('hold','Hold at third','Keep '+c.num(a,second)+' at third on a single. A double can score the run.',batter,pitcher,0.008,0.85,0,'hold');
    } else if (first && !second && !third) {
      title='Move the runner'; metric='Reach second';
      var catcher=c.player(b,field[1]).stats||{};
      var caught=(4+(catcher.runnersCaught||0))/(13+(catcher.runnersCaught||0)+(catcher.stealsAllowed||0));
      var steal=clamp(running(first)-0.44*(caught-0.3)+(soft?0.032:0),0.40,0.92);
      e.playerId=first;
      options.push(option(e,'steal',0,first,'Steal second',soft?'Break as the ball leaves the pitcher’s hand.':'Take a lead and run on the pitch.',[
        ['Safe at second',steal,true,'safe'],['Caught stealing',0,false,'out']
      ]));
      if (s.outs<2) {
        var bunt=clamp((soft?0.69:0.59)+c.rate(0,batter,'sacHits','plateAppearances',0.025,50)*1.9,0.52,0.88);
        options.push(option(e,'bunt',0,batter,'Sacrifice bunt','Give up the batter to advance '+c.num(a,first)+'.',[
          ['Runner advances',bunt,true,'safe'],['Force at second',0,false,'out']
        ]));
      }
      approach('swing','Swing away','Let the hitter seek a gap. A walk also moves the runner.',batter,pitcher,0,1,0);
      approach('hitRun','Hit and run','Start the runner early. A single can take them to third.',batter,pitcher,0.042,0.47,-0.034,'hitRun');
    } else {
      approach('swing','Swing away','Drive a strike to the gaps.',batter,pitcher,0,1,0);
      if (s.outs<2 && s.atBat[a]%3!==2) approach('patient','Wait for a pitch','Take close pitches to draw a walk, at the risk of a strikeout.',batter,pitcher,-0.036,0.71,0.067);
      else approach('contact','Shorten up','Look for a single to the opposite field.',batter,pitcher,0.038,0.4,-0.025);
      approach('slug','Swing for power','Try to pull a deep fly. Harder swings cost contact.',batter,pitcher,-0.047,2.3,-0.038);
      var pinch=slot>0 && available(0,batter);
      if (soft && !first && !third && running(batter)>=0.66) {
        approach('drag','Drag bunt','Tap it softly toward third and race the throw.',batter,pitcher,0.064,0.1,-0.041,'drag');
      } else if (pinch && late && !s.pinch && (!c.plan || batter!==c.plan.starterId)) {
        approach('pinch','Pinch hitter',c.num(0,pinch)+' takes this batting and fielding slot for the rest of the game.',pinch,pitcher,0.007,1.09,0);
      }
    }
    return plan(e,options,function(q,v,o,t) {
      var play=o.play,p=o.defenderId||pitcher, hitter=o.batter||batter, result=t.result;
      var lead=c.num(a,hitter), bases=q.bases;
      q.replaced=q.replaced||[]; q.load=q.load||[0,0]; q.responsible=q.responsible||{};
      if (play==='relief') { q.replaced.push(pitcher); q.load[b]=0; q.field[b][0]=p; v.active[b][0]=p; }
      if (play==='pinch') { q.replaced.push(batter); q.field[a][slot]=hitter; v.active[a][slot]=hitter; q.pinch=true; }
      v.playerId=play==='steal'?first:play==='send'||play==='hold'?second:hitter;
      v.route=play; v.batterId=hitter; v.passerId=hitter; v.defenderId=p;
      v.title=o.label; v.description=o.description;
      v.beats=[[0,c.num(b,p)+(soft?' starts the windmill.':' starts the windup.')],
        [play==='steal'?0.12:0.36,c.num(b,p)+' delivers the pitch.']];
      function out() { q.outs++; add(v,b,p,{outs:1}); }
      function run(id) {
        q.score[a]++; q.lines[a][q.inning-1]++;
        add(v,a,id,{runs:1}); add(v,a,hitter,{rbi:1}); add(v,b,q.responsible[id]||p,{earnedRuns:1});
      }
      if (play!=='steal') {
        q.atBat[a]++; q.load[b]++; q.responsible[hitter]=p;
        add(v,a,hitter,{plateAppearances:1,ab:+(result!=='walk' && !(play==='bunt' && t.success))});
      }
      if (play==='steal') {
        v.beats.push([0.18,c.num(a,first)+' breaks for second.'],[0.49,c.num(b,field[1])+' throws.']);
        bases[0]=null;
        if (t.success) { bases[1]=first; add(v,a,first,{steals:1}); }
        else out();
        v.headline=t.success?'Safe at second!':'Caught stealing';
        v.outcome=c.num(a,first)+(t.success?' beats the throw.':' is tagged out.');
      } else if (play==='bunt') {
        out(); v.beats.push([0.49,lead+' squares to bunt.']);
        if (t.success) { bases[0]=null; bases[1]=first; q.sacHits[a]++; add(v,a,hitter,{sacHits:1}); }
        else bases[0]=hitter;
        v.headline=t.success?'Sacrifice bunt':'Force at second';
        v.outcome=t.success?lead+' moves the runner to second.':c.num(a,first)+' is forced out.';
      } else if (result==='walk') {
        add(v,a,hitter,{walks:1}); add(v,b,p,{walksAllowed:1});
        if (first) { if (second) { if (third) run(third); bases[2]=second; } bases[1]=first; }
        bases[0]=hitter;
        v.headline='Ball four'; v.outcome=lead+' draws a walk.';
      } else if (result==='strikeout'||result==='out') {
        out(); if (result==='strikeout') add(v,b,p,{strikeouts:1});
        v.headline=result==='strikeout'?'Strike three':'Ground out';
        v.outcome=lead+(result==='strikeout'?' strikes out.':' grounds out.');
      } else {
        var hit={hit:1,double:2,triple:3,hr:4,score:1,tag:1}[result];
        v.hit=hit; v.result=result==='tag'?'tag':'hit';
        v.beats.push([0.53,lead+' puts the ball in play.']);
        var walkOff=false;
        for (var k=2;k>=0;k--) if (bases[k]) {
          var id=bases[k], destination=k+hit; bases[k]=null;
          if (k===0 && hit===1 && play==='hitRun') destination++;
          if (k===1 && play==='send' && hit===1) {
            if (result==='tag') out(); else run(id);
          } else if (destination>=3) {
            if (!walkOff || hit===4) {
              run(id);
              if (hit<4 && bottom && q.inning>=q.reg && q.score[a]>q.score[b]) { walkOff=true; v.hit=3-k; }
            }
          } else bases[destination]=id;
        }
        if (hit===4) run(hitter); else bases[hit-1]=hitter;
        add(v,a,hitter,{hits:1,doubles:+(v.hit===2),triples:+(v.hit===3),hr:+(hit===4)});
        add(v,b,p,{hitsAllowed:1});
        v.headline=['','Single','Double','Triple','Home run!'][v.hit];
        v.outcome=lead+' connects for a '+v.headline.toLowerCase().replace('!','')+'.';
        if (result==='tag') { v.headline='Out at home'; v.outcome+=' '+c.num(a,second)+' is tagged out at home.'; }
        if (hit===1 && play==='hold') v.outcome+=' '+c.num(a,second)+' holds at third.';
      }
      var scored=q.score[a]-s.score[a];
      if (scored) v.outcome+=' '+scored+(scored===1?' run.':' runs.');
      v.clockEnd=q.outs+' OUT';
      if (q.inning>=q.reg && bottom && q.score[a]>q.score[b]) q.finished=true;
      if (q.outs===3) {
        if (q.inning>=q.reg && (bottom?diff(q)!==0:q.score[b]>q.score[a])) {
          if (!bottom) q.lines[b][q.inning-1]=null;
          q.finished=true;
        } else {
          q.side=b; q.outs=0; q.bases=[null,null,null]; q.responsible={};
          if (bottom) { q.inning++; q.lines.forEach(function(line){line.push(0);}); }
          var latePitch=c.plan && c.plan.position==='P' && c.plan.starterId===q.field[0][0];
          var shouldRelieve=q.inning===(b?q.reg-(latePitch && c.plan.direction==='more'?2:0):q.reg-1);
          if (shouldRelieve && (!b || !latePitch || c.plan.direction!=='less') && q.field[a][0]===c.starters[a][0]) {
            var relief=c.sub(a,q.field[a][0],q.field[a].concat(q.replaced));
            if (relief && !q.replaced.includes(relief)) {
              q.replaced.push(q.field[a][0]); q.field[a][0]=relief; q.load[a]=0;
            }
          }
          if (!b && q.inning===Math.ceil(q.reg/2)+1 && c.plan && c.plan.position!=='P' && c.plan.direction==='more') {
            var j=q.field[0].indexOf(c.plan.starterId);
            if (j>0 && !q.field[0].includes(c.plan.reserveId)) {
              q.replaced.push(c.plan.starterId); q.field[0][j]=c.plan.reserveId;
            }
          }
        }
      }
    },title,situation,metric,key,context);
  }

  function diamond(c,s,r,index) {
    if (c.modern) return plate(c,s,r);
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
  var extras = ['isCorner','yard','gain','down','toGo','batterId','outs','bases','hit','automatic','route','server','receiver','tryPoint'];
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
      } else if (e.play === 'send' && (c.modern ? e.result==='tag' : !e.success)) {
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
  function startLegacy(input) {
    var c=context(input);
    return advance(c,{version:1,statsVersion:2,sportKey:input.sportKey,home:c.home,finished:false,calls:[],pending:null,
      cursor:initial(c),formations:[],stats:[],tape:[]});
  }
  // Each threshold is reached on real elapsed time or outs. No outcome or
  // later event is inspected to find the next call. Prefer alternating sides
  // within a short window so a long drive cannot starve the next assignment.
  var MAX_EVENTS = 2400, MINIMUM = 8, FREQUENCIES = [0,25,50,75,100];
  function scheduled(c,s,i,m) {
    var clock, target, grace;
    if (c.f === 'basketball') {
      clock = s.hoopElapsed || 0;
      target = [0,165,370,560,770,995,1210,1440][i]; grace = 42;
    } else if (c.f === 'football') {
      clock = s.elapsed;
      target = [0,290,560,890,1180,1510,1820,2150][i]; grace = 110;
      if (clock >= target - 100 && (s.down === 4 || s.tryPoint)) return true;
    } else if (c.f === 'soccer') {
      clock = s.n;
      target = [0,7,14,22,30,38,47,55][i]; grace = 3;
      if (clock >= target-2 && m.event.isCorner) return true;
    } else if (c.f === 'volleyball') {
      // A set can end at 25–0. The seventh and eighth calls are guaranteed
      // before even the shortest possible second set ends.
      clock = 25 * s.sets.length + Math.max(s.points[0],s.points[1]);
      target = [0,6,12,19,25,31,38,45][i]; grace = 2;
    } else {
      var half = (s.inning-1)*2 + Number(s.side === c.home);
      var start = (s.reg===7 ? [0,1,2,3,5,6,7,8] : [0,1,3,4,6,7,9,10])[i];
      // A runner opens up a choice, but a clean inning still has its own
      // decision. Never assume anyone has reached base.
      return half>start || half===start && (i===0 || s.outs || s.bases.some(Boolean) ||
        m.options.some(function(o){return o.id==='change' || o.id==='relief';}));
    }
    if (clock < target) return false;
    var personnel = m.options.some(function(o){return /sub|wing|fresh|relief|change/i.test(o.id);});
    return !i || personnel || clock >= target+grace || m.event.side !== c.previousSide;
  }
  function keyPlay(c,s,m) {
    if (c.f==='football') return s.tryPoint || s.down>=3 || s.yard<=20;
    if (c.f==='soccer') return m.event.isCorner || s.counter>0 || s.n>=78;
    if (c.f==='basketball') return !!(m.options.some(function(o){return o.play==='runout';}) || Math.abs(diff(s))<=3 && s.hoopElapsed>=1800);
    if (c.f==='volleyball') return Math.max.apply(null,s.points)>=(s.sets.length===4?11:20);
    return s.bases[1] || s.bases[2] || s.inning>=s.reg;
  }
  // One deterministic priority per opportunity. Key situations are more
  // likely at low settings. This draw is independent of formation, tactics
  // and resolution. Calling the same play always uses the same outcome draw.
  function requested(c,s,m,frequency) {
    if (frequency===0 || frequency===100) return frequency===100;
    var priority=rng(c.input.seed+'|involvement|'+s.n)();
    var bonus=keyPlay(c,s,m)?0.15:-0.045;
    return priority<frequency/100+bonus;
  }
  function critical(c,s,m,last) {
    var d=Math.abs(diff(s)), gap=last===undefined?Infinity:s.n-last;
    if (s.finished || m.options.length<2) return false;
    if (c.f==='basketball') {
      var seconds=Math.round(s.limit*50/3)-(s.hoopElapsed||0);
      if (seconds>120 || seconds<=0 || d>5 || seconds<=25 && d>3) return false;
      var behind=s.score[s.side]<s.score[1-s.side];
      return (d<=3 && (gap>=4 || seconds<=22 && (behind || !d))) ||
        (gap>=3 && m.options.some(function(o){return o.play==='foul';}));
    }
    if (c.f==='football') {
      if (!s.ot && (s.elapsed<3300 || d>8)) return false;
      var lead=s.score[s.side]-s.score[1-s.side];
      if (s.tryPoint) return lead<=0 && lead>=-2 || lead===1 || s.ot>=3;
      if (!s.ot && (lead>0 && s.elapsed>=3540 && s.down<4 || s.elapsed>=3580 && lead < -8)) return false;
      return s.down===4 || gap>=4 && (s.ot || s.yard<=32 || s.down===3 || s.elapsed>=3540);
    }
    if (c.f==='soccer') {
      if (s.n<75 || d>1 || gap<7 || s.score[s.side]>s.score[1-s.side]) return false;
      return m.event.isCorner || s.counter>0.01 || s.n>=85;
    }
    if (c.f==='volleyball') {
      var high=Math.max.apply(null,s.points), goal=s.sets.length===4?15:25;
      var spread=Math.abs(s.points[0]-s.points[1]);
      if (high<goal-4 || spread>3) return false;
      var point=high>=goal-1 && spread>0;
      var match=point && s.score[s.points.indexOf(high)]===2;
      return gap>=(high>goal?9:match?4:7) && (point || s.sets.length===4 && spread<=2);
    }
    if (s.inning<s.reg-1 || gap<4) return false;
    var runners=s.bases.filter(Boolean).length, leadAtBat=s.score[s.side]-s.score[1-s.side];
    if (leadAtBat>0 || -leadAtBat>runners+1) return false;
    var lastHalf=s.inning>=s.reg && s.side===c.home;
    return !!(s.bases[1] || s.bases[2] || lastHalf && (runners || s.outs===2) ||
      s.inning>=s.reg && runners);
  }
  // A conservative situational policy with variation. It does not query
  // win forecasts or future outcomes, and never depends on the slider.
  function assistant(c,s,options) {
    if (options.length===1) return options[0];
    var r=rng(c.input.seed+'|assistant|'+s.n), lead=s.score[s.side]-s.score[1-s.side];
    function find(id) { return options.find(function(o){return o.play===id;}); }
    if (c.f==='football') {
      if (s.tryPoint && find('extra') && (lead!==-2 && lead!==1)) return find('extra');
      if (s.tryPoint && find('two') && lead===-2) return find('two');
      if (s.down===4 && !(s.elapsed>3310 && lead < -3 && !s.ot)) {
        if (find('fieldGoal') && s.yard<=34 && (s.toGo>2 || s.elapsed>3500 || s.ot && s.turn)) return find('fieldGoal');
        if (find('punt') && s.toGo>2 && !s.ot && !(lead<0 && s.elapsed>3300)) return find('punt');
      }
    }
    if (c.f==='basketball' && (s.hoopElapsed||0)>=s.limit*50/3-30 && lead===-3 && find('three')) return find('three');
    var pool=options.filter(function(o){return ['foul','punt','fieldGoal'].indexOf(o.play)<0;});
    if (!pool.length) pool=options;
    return pool[Math.floor(r()*pool.length)];
  }
  function modernAdvance(c,g,selection,mode) {
    c.modern=true; c.statsVersion=3;
    while (!g.cursor.finished) {
      var s=g.cursor, index=g.calls.length;
      if (s.n>=MAX_EVENTS) fail('The game exceeds recording capacity.');
      var move=adapters[c.f](c,s,rng(c.input.seed+'|formation|'+s.n),index);
      var eligible=move.options.length>1, personal=!!selection, o;
      if (eligible) {
        var required=index<MINIMUM;
        var controls=!required && g.awaitingControls;
        var returning=!required && !controls && g.returnClose && g.frequency<100 &&
          critical(c,s,move,g.lastReturn);
        c.previousSide=index?g.calls[index-1].event.side:null;
        var handOff=mode==='simulate';
        // Compare possible branches only. A late clock alone cannot return
        // control for a play whose outcomes all leave the result unchanged.
        var probe=null;
        if (returning && !personal && !handOff) {
          probe=checkpoint(c,s,move);
          var low=1, high=0;
          probe.options.forEach(function(option) {
            option.branches.forEach(function(b) {
              if (b.chance<=0) return;
              var value=b.win+b.draw/2;
              low=Math.min(low,value); high=Math.max(high,value);
            });
          });
          returning=high-low>=0.025;
        }
        var stop=required ? scheduled(c,s,index,move) :
          controls || returning || requested(c,s,move,g.frequency);
        if (!personal && stop && !handOff) {
          move.event.callIndex=index;
          move.event.seconds=6.35;
          g.pending=probe || checkpoint(c,s,move);
          g.pending.closeReturn=!!returning;
          return g;
        }
        if (personal) {
          if (!g.pending || g.pending.eventIndex!==s.n || controls) fail('Select the coaching frequency before the next play.');
          o=g.pending.options.find(function(item){return item.id===selection;});
          if (!o) fail('That play is unavailable.');
          move.event.callIndex=index; move.event.seconds=6.35;
          if (g.pending.closeReturn) g.lastReturn=s.n;
        } else {
          o=assistant(c,s,move.options);
          move.event.automatic=true;
          g.automaticCount++;
        }
      } else {
        if (personal || g.pending) fail('This play is no longer available.');
        o=move.options[0];
      }
      var roll=rng(c.input.seed+'|outcome|'+s.n+'|'+o.play)();
      var t=o.branches.find(function(t){roll-=t.chance;return roll<0;}) || o.branches[o.branches.length-1];
      var result=branch(c,s,move,o,t),e=result.event;
      if (personal) {
        g.calls.push(Object.assign(g.pending,{selection:o.id,outcome:e.outcome,afterWin:e.win,afterDraw:e.draw}));
        if (g.calls.length===MINIMUM) g.awaitingControls=true;
      }
      g.pending=null; selection=null; mode=null;
      if (c.f!=='football' && c.f!=='volleyball') observations(c,s,e);
      record(c,g,e);
      g.cursor=result.state;
    }
    if (g.calls.length<MINIMUM) fail('The game ended before the required decisions.');
    g.awaitingControls=false;g.finished=true;
    return g;
  }
  function start(input) {
    var c=context(input);
    return modernAdvance(c,{version:2,statsVersion:3,sportKey:input.sportKey,home:c.home,finished:false,calls:[],pending:null,
      frequency:50,returnClose:true,awaitingControls:false,automaticCount:0,
      cursor:initial(c),formations:[],stats:[],tape:[]});
  }
  function setControls(g,settings) {
    if (!settings || FREQUENCIES.indexOf(settings.frequency)<0 || typeof settings.returnClose!=='boolean')
      fail('Choose a coaching frequency and a close-game preference.');
    g.frequency=settings.frequency; g.returnClose=settings.returnClose;
  }
  function control(input,saved,settings) {
    validate(input,saved);
    if (saved.version!==2 || saved.finished || saved.calls.length<MINIMUM ||
        !saved.awaitingControls && settings.frequency!==0) fail('Coaching controls are unavailable.');
    var g=copy(saved);
    setControls(g,settings);
    if (g.pending.closeReturn) g.lastReturn=g.cursor.n;
    var pass=!g.awaitingControls && g.frequency===0;
    g.awaitingControls=false;
    g.pending=null;
    return modernAdvance(context(input),g,null,pass?'simulate':'continue');
  }
  function choose(input,saved,optionId,settings) {
    validate(input,saved);
    if (saved.finished || typeof optionId!=='string') fail('Select a play at an open checkpoint.');
    if (saved.version===1) return advance(context(input),copy(saved),optionId);
    if (saved.awaitingControls) fail('Choose how much to coach first.');
    // Append to the immutable archive. Only the cursor and pending call can
    // change. Previously saved arrays are never rewritten or re-simulated.
    var g=Object.assign({},saved,{tape:saved.tape.slice(),formations:saved.formations.slice(),
      stats:saved.stats.slice(),calls:saved.calls.slice(),pending:copy(saved.pending),cursor:copy(saved.cursor)});
    if (settings!==undefined) {
      if (saved.calls.length<MINIMUM) fail('Complete eight personal calls first.');
      setControls(g,settings);
    }
    return modernAdvance(context(input),g,optionId);
  }
  function validate(input,g) {
    var c=context(input), invalid='The saved coaching record is incomplete.';
    var modern=g && g.version===2;
    if (!g || (modern ? g.statsVersion!==3 : g.version!==1 || (g.statsVersion!==undefined && g.statsVersion!==2)) || g.sportKey!==input.sportKey || g.home!==c.home || !Array.isArray(g.calls) ||
        !g.cursor || !Array.isArray(g.tape) || g.calls.length>g.tape.length ||
        (modern ? g.tape.length>MAX_EVENTS : g.calls.length>3 || !g.tape.length || g.tape.length>1000) ||
        g.tape.length!==g.cursor.n || !Array.isArray(g.formations) || !Array.isArray(g.stats) ||
        typeof g.finished!=='boolean' || g.finished!==g.cursor.finished || g.finished!==!g.pending ||
        (modern ? g.finished && g.calls.length<MINIMUM : g.finished!==(g.calls.length===3)) || g.pending && g.pending.eventIndex!==g.tape.length) fail(invalid);
    if (modern) {
      if (FREQUENCIES.indexOf(g.frequency)<0 || typeof g.returnClose!=='boolean' ||
          typeof g.awaitingControls!=='boolean' || g.awaitingControls && (g.calls.length!==MINIMUM || g.finished) ||
          (g.calls.length<MINIMUM || g.awaitingControls) && (g.frequency!==50 || !g.returnClose) ||
          !Number.isInteger(g.automaticCount) || g.automaticCount<0 ||
          g.pending && g.pending.closeReturn && (!g.returnClose || g.awaitingControls || g.frequency===100)) fail(invalid);
      var automatic=0, personal=0;
      g.tape.forEach(function(row,index) {
        if (!Array.isArray(row) || row.length!==fields.length+3 || !row[fields.length+2]) fail(invalid);
        if (row[fields.length+2].automatic===true) {
          if (row[7]!=null) fail(invalid);
          automatic++;
        }
        if (row[7]!=null && (row[7]!==personal || !g.calls[personal] || g.calls[personal++].eventIndex!==index)) fail(invalid);
      });
      if (automatic!==g.automaticCount || personal!==g.calls.length) fail(invalid);
    }
    g.formations.forEach(function(pair){
      if (!Array.isArray(pair) || pair.length!==2 || pair.some(function(ids,i){
        var count=c.starters[i].length+(c.f==='volleyball'?-1:c.f==='baseball'?1:0);
        return !Array.isArray(ids) || ids.length!==count || ids.some(function(id,j){return !c.player(i,id)||ids.indexOf(id)!==j;});
      })) fail(invalid);
    });
    var previous=-1;
    g.calls.concat(g.pending?[g.pending]:[]).forEach(function(call,i){
      if (!call || !Number.isInteger(call.eventIndex) || call.eventIndex<=previous || !call.event ||
          call.event.callIndex!==i || !Array.isArray(call.options) || call.options.length<2 || call.options.length>(modern?4:3) ||
          modern && (typeof call.closeReturn!=='boolean' || call.closeReturn && i<MINIMUM ||
            call===g.pending && (call.selection!==undefined || call.outcome!==undefined))) fail(invalid);
      previous=call.eventIndex;
      call.options.forEach(function(o){
        if (!o || !Array.isArray(o.branches) || !o.branches.length ||
            Math.abs(o.branches.reduce(function(n,t){return n+t.chance;},0)-1)>0.00001 ||
            o.branches.some(function(t){return !(t.chance>=0 && t.chance<=1 && t.win>=0 && t.draw>=0 && t.win+t.draw<=1.000001);})) fail(invalid);
      });
      if (modern) {
        call.options.forEach(function(o){
          function check(key, fn) {
            var sum=o.branches.reduce(function(n,t){return n+fn(t)*t.chance;},0);
            if (!Number.isFinite(o[key]) || Math.abs(o[key]-sum)>0.000002) fail(invalid);
          }
          check('win',function(t){return t.win;});
          check('draw',function(t){return t.draw;});
          check('chance',function(t){return Number(t.success);});
        });
      }
      if (call!==g.pending) {
        var e=decode(c,g,g.tape[call.eventIndex]);
        if (e.callIndex!==i || e.play!==call.selection || !call.options.some(function(o){return o.id===call.selection;}) ||
            e.outcome!==call.outcome || e.win!==call.afterWin || e.draw!==call.afterDraw) fail(invalid);
      }
    });
    if (!g.tape.length) {
      if (!modern || !g.pending || g.finished || g.cursor.score.join()!=='0,0') fail(invalid);
      return g;
    }
    var last=decode(c,g,g.tape[g.tape.length-1]);
    if (c.f!=='volleyball' && last.score.join()!==g.cursor.score.join()) fail(invalid);
    return g;
  }
  function project(input,g,fromEvent,fromCall) {
    var c=context(input);
    validate(input,g);
    var events=g.tape.slice(fromEvent||0).map(function(row){return decode(c,g,row);});
    var last=events[events.length-1] || (g.tape.length ? decode(c,g,g.tape[g.tape.length-1]) : g.pending);
    var view={statsVersion:g.statsVersion || 1,events:events,calls:g.calls.slice(fromCall||0),pending:g.pending,score:g.cursor.score,
      finished:g.finished,win:last.win,draw:last.draw,segmentStart:g.calls.length?g.calls[g.calls.length-1].eventIndex:0};
    if (g.version===2) Object.assign(view,{version:2,frequency:g.frequency,returnClose:g.returnClose,
      awaitingControls:g.awaitingControls,automaticCount:g.automaticCount});
    return copy(view);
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
    if (g.statsVersion >= 2) details.statsVersion = g.statsVersion;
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
  return {start:start,startLegacy:startLegacy,choose:choose,control:control,validate:validate,project:project,result:result};
}());
if (typeof module!=='undefined' && module.exports) module.exports=CoachEngine;
