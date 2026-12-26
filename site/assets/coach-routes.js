// Motion plans are sampled from the recorded participants and play, never
// rolled by the renderer. Poses use the approved 1600 × 960 broadcast grid.
// t is the fraction of live action, excluding the wipe and the result hold.
import {basePositions, footballSpot} from "./coach-surface.js?v=20261225-sideline";

const X = 33, Y = 109;
const clamp = x => Math.max(0, Math.min(x, 1));
const lerp = (from,to,t) => from + (to-from)*t;
const ease = t => t*t*(3 - 2*t);
const range = (t,start,end) => clamp((t-start)/(end-start));
const progress = (t,start,end) => ease(range(t,start,end));
const offset = (p,x,y) => [p[0]+x,p[1]+y];
const toward = (a,b,p) => [lerp(a[0],b[0],p),lerp(a[1],b[1],p)];
function bend(a,control,b,p) {
  return toward(toward(a,control,p),toward(control,b,p),p);
}
function flight(a,b,t,from,to,height=0,bow=0) {
  const u = range(t,from,to), z = u*(1-u)*4;
  return [lerp(a[0],b[0],u)+bow*z,lerp(a[1],b[1],u)-height*z, z];
}

// Starting and turning points are assigned to lineup slots. Substitutions
// adopt the same slot before the wipe. No identities depend on the result.
function scene(e,selection,t,r) {
  const side = e.side, other = 1-side, active = e.active;
  const players = [], arrows = [], targets = e.targets || {};
  function mark(team,id,pos,focus=false,special=false,radius=r) {
    if (!id) return;
    players.push({id,side:team,x:pos[0]-X,y:pos[1]-Y,r:radius,focus,special});
  }
  function arrow(path,dashed=false,target=false) {
    arrows.push({path:path.map(([x,y])=>[x-X,y-Y]),dashed,target});
  }
  function finish(pos,height=0,angle=0) {
    return {players,arrows,ball:pos ? {x:pos[0]-X,y:pos[1]-Y,height,angle} : null};
  }
  return {side,other,attack:active[side],defense:active[other],targets,mark,arrow,finish,
    play:selection?.play || e.play || "",result:e.result,t};
}

// The attacking team always occupies the near half in the tactical camera.
// Defensive diagrams focus the student defender and trace their assignment.
// A recorded defensive tactic and its opposing attack have separate routes.
function possession(e,o,t) {
  const {side,other,attack,defense,mark,arrow,finish,play,result} = scene(e,o,t,27);
  const route = !side && o ? play : ({press:"drive",zone:"three",perimeter:"post"})[play] || e.route;
  const starters = attack.slice();
  if (play==="wing" && o) starters[2]=o.playerId;
  const start = [[314.6,677],[821.8,285],[386.6,419.4],[109.8,270.6],[684.2,545.8]];
  const base = [[332.2,585.8],[721,283.4],[204.2,317],[625,509],[439.4,368.2]];
  const target = {drive:0,delay:0,three:1,wing:2,jumper:2,runout:2,roll:3,post:4}[route] ?? 0;
  const pass = target !== 0, trap=play==="press", foul=play==="foul";
  const short=[332,393], roll=[353,303], paint=[550,317], arc=[210,535];
  const cut = {three:[824,313],jumper:short,wing:arc,runout:roll,roll,post:paint,drive:paint,delay:[480,509]}[route] || paint;
  const pace = route==="delay" ? .32 : route==="runout" ? .01 : .09;
  const positions = start.map((p,i)=>toward(p,[[480,512],[821,373],[308,422],[166,366],[688,560]][i],progress(t,0,.72)));
  const turn=route==="delay"?[277,708]:[460,655], release=[544,562];
  positions[0]=bend(start[0],turn,pass ? release : cut,progress(t,pace,pass ? .44 : .7));
  if (pass) positions[target]=bend(start[target],route==="roll"?[283,557]:route==="post"?[679,346]:toward(start[target],cut,.6),cut,progress(t,.065,.57));
  if (target===0 && !foul) positions[4]=toward(start[4],[641,404],progress(t,.14,.72));
  if (route==="post") positions[3]=toward(start[3],[371,278],progress(t,.22,.73));
  const defenseEnd = [[423,514],[726,338],[253,365],[630,440],[431,293]];
  if (trap) { defenseEnd[0]=[399,558]; defenseEnd[3]=[525,520]; }
  if (play==="zone") { defenseEnd[0]=[402,463]; defenseEnd[1]=[590,323]; defenseEnd[3]=[536,441]; }
  if (play==="perimeter") { defenseEnd[1]=[759,383]; defenseEnd[2]=[192,372]; defenseEnd[4]=[493,290]; }
  if (route==="roll" || route==="runout") defenseEnd[4]=[425,333];
  if (route==="jumper") defenseEnd[2]=[264,402];
  const def=base.map((p,i)=>toward(p,defenseEnd[i],progress(t,.035,.64)));
  const handle=p=>offset(p,24+4*Math.sin(72*t),6+8*Math.cos(69*t));
  let ball=handle(positions[0]), height=.1+.09*Math.cos(69*t);
  const rim=[465,249];
  if (foul) {
    const lane=[[462,473],[760,327],[318,386],[298,253],[604,363]];
    positions.forEach((p,i)=>positions[i]=toward(p,lane[i],progress(t,.22,.46)));
    def.forEach((p,i)=>def[i]=toward(p,[[562,558],[756,456],[329,309],[596,428],[602,275]][i],progress(t,.22,.46)));
    ball=handle(positions[0]);
    if (t>.45) {
      const second=t>=.72, made=result==="both" || second && result==="one";
      const from=offset(lane[0],10,-24), end=made?rim:offset(rim,17,0);
      const u=(t-(second ? .72 : .45))/.27;
      ball=flight(from,end,u,0,.77,28);
      if (u>.77) ball=flight(end,second?offset(def[4],-17,0):from,u,.77,1,10);
      if (made && second && u>.77) ball=null;
      height=ball?.[2]||0;
    }
  } else if (result==="steal") {
    def[0]=toward(def[0],[480,536],progress(t,.3,.5));
    ball=toward(ball,offset(def[0],-19,17),progress(t,.31,.5));
  } else {
    if (pass && t>.43) {
      ball=flight(offset(release,22,7),offset(positions[target],-11,-20),t,.43,.58,10);
      height=ball[2]*.4;
    }
    if (t>.72) {
      const made=result==="made", bounce=offset(rim,17,2);
      ball=flight(ball,made?rim:bounce,t,.72,.917,route==="three"||route==="wing"?66:36);
      height=ball[2];
      if (made && t>.937) ball=null;
      if (!made && t>.917 && e.clockEnd!=="0:00") {
        if (result==="board") positions[4]=toward(positions[4],[531,289],progress(t,.917,1));
        ball=flight(bounce,result==="board"?offset(positions[4],-20,9):offset(def[4],20,5),t,.917,1,9);
        height=ball[2]*.32;
      }
    }
  }
  if (play && side) {
    const indices=trap?[0,3]:play==="zone"?[0,1,3]:foul?[0]:[1,2];
    for (const i of indices) arrow([base[i],foul?[481,534]:defenseEnd[i]]);
  } else if (play) {
    arrow([start[0],turn,pass?release:cut]);
    if (pass) {
      if (route!=="three") arrow([start[target],route==="roll"?[283,557]:toward(start[target],cut,.55),cut]);
      arrow([offset(release,0,-12),cut],true,true);
    }
  }
  const actor=o?.playerId || e.targets[play];
  def.forEach((p,i)=>mark(other,defense[i],p,!!play && !!side && defense[i]===actor));
  positions.forEach((p,i)=>mark(side,starters[i],p,!!play && !side && starters[i]===actor));
  return finish(ball,height,.4+t*23);
}

function hoops(e, o, t) {
  if (e.route) return possession(e,o,t);
  const {side,other,attack,defense,targets,mark,arrow,finish,play,result} = scene(e,o,t,27);
  const three = play === "three", jumper = play === "jumper";
  const press = play === "press", zone = play === "zone";
  const wingSwap = !attack.includes(targets.three) || targets.three === targets.jumper;
  const assigned = attack.slice();
  if (wingSwap && o && three) assigned[2] = o.playerId;
  const shooter = o?.playerId || e.playerId;
  const corner = assigned.includes(targets.three) && !(jumper && targets.three === targets.jumper) ? targets.three : assigned[1];
  const inside = targets.jumper && assigned.includes(targets.jumper) && targets.jumper !== corner ? targets.jumper :
    assigned.find(id => id !== corner && id !== assigned[0] && id !== assigned[1]);
  const wings = assigned.filter(id => id !== corner && id !== inside && id !== assigned[0]);
  // In the wing substitution call, the corner role remains at the same spot
  // for both choices. The reserve takes over that spot before play resumes.
  const rotation = targets.three && targets.jumper && (!e.active[side].includes(targets.jumper) || !e.active[side].includes(targets.three));
  const slots = rotation ? [assigned[0],assigned[2],assigned[1],assigned[3],assigned[4]] :
    [assigned[0],corner,inside,...wings];
  const starts = [[314.6,677],[821.8,285],[386.6,419.4],[109.8,270.6],[684.2,545.8]];
  // Vary ordinary spacing with possession and clock. The player still goes
  // to the same selected part of the floor on a coaching possession.
  const swing = e.callIndex === null && e.clock ? ((parseInt(e.clock,10) % 3) - 1)*42 : 0;
  starts[0][0] += swing;
  starts[3][1] -= swing;
  starts[4][1] += swing;
  const drive = [556+swing*.3,466], drop = [382+swing*.8,661];
  const kick = t < .35 ? toward(starts[0],drop,progress(t,0,.35)) :
    bend(drop,[487,655],drive,progress(t,.35,.62));
  let guard = toward(kick,[545,421],progress(t,.62,1));
  if (!three && !jumper) {
    if (zone) guard = toward(starts[0],[453,644],progress(t,0,.72));
    else guard = toward(kick,[532,300],progress(t,.62,.84));
  }
  const positions = [
    guard,
    toward(starts[1],rotation && jumper ? [694,395] : [825,313],progress(t,.24,.68)),
    toward(toward(starts[2],[303,367],progress(t,.06,.48)),jumper ? [334,358] : [377,295],progress(t,.52,1)),
    toward(toward(starts[3],[118,416],progress(t,.03,.5)),[145,467],progress(t,.61,1)),
    toward(toward(starts[4],[795,576],progress(t,.03,.5)),[766,536],progress(t,.61,1)),
  ];
  const def = [
    toward(toward([332.2,585.8],[386,578],progress(t,0,.36)),[482,506],progress(t,.36,.62)),
    toward(toward(toward([721,283.4],[673,299],progress(t,.07,.35)),[598,304],progress(t,.35,.62)),three ? [756,309] : [614,363],progress(t,.66,.89)),
    toward(toward([204.2,317],[220,400],progress(t,.08,.43)),[257,378],progress(t,.62,1)),
    toward(toward([625,509],[674,526],progress(t,.08,.37)),[619,443],progress(t,.37,1)),
    toward(toward([439.4,368.2],[396,344],progress(t,.08,.47)),[441,290],progress(t,.55,1))
  ];
  if (press) {
    def[0] = toward([332.2,585.8],[457,480],progress(t,.08,.56));
    def[3] = toward([625,509],[566,544],progress(t,.08,.56));
  } else if (zone) {
    def[0] = toward([332.2,585.8],[440,492],progress(t,.08,.55));
    def[3] = toward([625,509],[570,423],progress(t,0,.6));
  } else def[0] = toward(def[0],[475,450],progress(t,.62,1));
  const shotIndex = three ? 1 : jumper ? rotation ? 1 : 2 : 0;
  let ball = offset(guard,24+5*Math.sin(72*t),6+8*Math.cos(69*t)), z = .1 + .09*Math.cos(69*t);
  if (shotIndex && t > .62) {
    const target = offset(positions[shotIndex],three ? -19 : 23,-8);
    ball = flight([580+swing*.3,480],target,t,.62,.73,11); z = ball[2]*.47;
  }
  if (result === "steal" && t > .52) {
    ball = toward(ball,offset(def[0],-22,13),progress(t,.52,.68));
  } else if (t > .825) {
    const rim = [465,249], hit = result === "made";
    ball = flight(ball,hit ? rim : [477,252],t,.825,.985,three ? 55 : 35);
    z = ball[2];
    if (!hit && t > .985) {
      ball = flight(ball,offset(def[4],25,-7),t,.985,1,6); z = ball[2]*.23;
    } else if (hit && t > .995) ball = null;
  }
  if (press) {
    arrow([[332,586],[457,480]]); arrow([[625,509],[566,544]]);
  } else if (zone) {
    arrow([[332,586],[440,492]]); arrow([[625,509],[570,423]]); arrow([[721,283],[614,363]]);
  } else if (play) {
    arrow([[315,677],[503,659],shotIndex ? drive : [532,300]]);
    if (shotIndex) arrow([[585,445],rotation && jumper ? [694,395] : three ? [785,307] : [343,371]],true);
    if (rotation && jumper) arrow([starts[1],[695,394]]);
  }
  def.forEach((pos,i)=>mark(other,defense[i],pos,(press || zone) && i === 0));
  positions.forEach((pos,i)=>mark(side,slots[i],pos,!!play && !press && !zone && slots[i]===shooter));
  return finish(ball,z,.4 + t*23);
}

const SOCCER_RUNS = [
  // Nine outfield attackers and ten defenders are in the attacking-half crop.
  [62,233,125,219,149,251], [602,401,517,317,500,298], [397,363,385,247,364,236],
  [661,278,630,281,614,330], [420,488,481,447,540,449], [347,399,395,344,382,346],
  [182,310,211,280,238,334], [231,691,293,615,270,672], [672,698,615,620,602,648],
  [463,222,469,224,436,217], [564,239,541,252,515,250], [620,340,570,320,552,300],
  [450,279,445,292,446,293], [304,246,295,251,276,265], [198,252,219,223,216,250],
  [351,302,313,299,339,292], [478,452,407,413,413,410], [287,360,308,380,323,389],
  [519,658,450,605,438,682]
];

function soccer(e,o,t) {
  const {side,other,attack,defense,targets,mark,arrow,finish,play,result} = scene(e,o,t,20.8);
  const defending = e.route && side===1;
  const route = defending ? e.route : play;
  const open = e.isCorner === false || ["break","shape","fresh"].includes(play);
  const goal = result === "goal", save = result === "save";
  const runner = defending ? e.playerId : o?.playerId || e.playerId;
  const taker = e.passerId || attack[5];
  const assigned = [taker,targets.spot || attack[9],targets.near || attack[8],targets.far || attack[10]];
  if (play === "fresh") assigned[1] = runner;
  const slots = [...new Set([...assigned,...attack.slice(5,8),...attack.slice(1,5)])].slice(0,9);
  const pos = SOCCER_RUNS.map(([x,y,px,py,ex,ey],i)=>{
    const u = progress(t,i ? .11 : .04,.5);
    return toward(toward([x,y],[px,py],u),[ex,ey],progress(t,.5,i===9 ? .65 : .997));
  });
  const targetIndex = Math.max(0,slots.indexOf(runner));
  let ball, height, goalX;
  const marker = o?.playerId || targets[play];
  if (open) {
    const protect = route === "shape", cross=route==="cross", build=route==="build";
    const flank = e.callIndex===null && e.clock ? Number(e.clock.split(":")[0])%3 - 1 : 0;
    const begin = [344+flank*54,704], end = protect ? [354+flank*24,484] : cross ? [584,237] :
      e.route && route==="fresh" ? [385,285] : build ? [466,365] : [517+flank*19,317];
    pos[5] = toward([283,414],[251,392],progress(t,0,.64));
    pos[4] = toward([404,564],[436,535],progress(t,.15,.68));
    pos[1] = toward([533,526],[516,292],progress(t,.08,.65));
    const start = protect ? [397,363] : cross ? [661,278] : [533,526];
    const receiver = toward(start,end,progress(t,.08,.65));
    pos[0] = toward(begin,cross?[150,383]:build?[384,490]:[302,565],progress(t,0,.6));
    pos[targetIndex || 1] = receiver;
    pos[11] = toward([620,340],protect ? [612,382] : offset(end,53,0),progress(t,.08,.7));
    pos[16] = toward([478,452],protect ? [434,393] : offset(end,-54,3),progress(t,.08,.65));
    pos[7] = toward([231,691],protect ? [213,685] : [246,502],progress(t,0,.68));
    pos[8] = toward([672,698],protect ? [718,724] : [664,454],progress(t,0,.68));
    ball = flight(offset(pos[0],19,-20),offset(receiver,-13,19),t,cross || build ? .39 : .2,.59,cross?57:18);
    height = ball[2]*(cross ? .9 : .28); goalX = 497;
    if (t > .59) {
      ball = flight(offset(receiver,-13,19),goal ? [goalX,181] : save ? [482,231] : result === "clear" ? [218,493] : [557,163],t,.59,.98,20);
      height = ball[2]*.6;
      pos[9] = toward(pos[9],goal ? [436,219] : [461,216],progress(t,.6,.96));
    }
    if (play && !defending) {
      arrow([start,end]);
      if (cross || build) arrow([begin,cross?[150,383]:[384,490]]);
      arrow([cross?[150,383]:build?[384,490]:offset(begin,15,-37),offset(end,-10,22)],true);
    }
  } else {
    const contact = play === "near" ? [391,225] : play === "far" ? [557,235] : play==="short"?[162,341]:[504,305];
    if (play === "far") pos[3] = toward(pos[3],[573,254],progress(t,.11,.46));
    if (play === "short") pos[2]=toward([397,363],[182,352],progress(t,.06,.48));
    if (play && !defending) {
      const [x,y] = SOCCER_RUNS[targetIndex];
      arrow([[x,y],contact],false,true);
      arrow([[64,201],play==="short"?[88,300]:[244,401],offset(contact,-17,3)],true);
    }
    const u = range(t,.086,.496);
    ball = bend([64,201],play==="short"?[88,300]:[237,401],contact,u); height = (play==="short" ? .25 : 4)*u*(1-u);
    if (t >= .5) {
      goalX = play === "near" ? 484 : 433;
      const end = goal ? [goalX,181] : save ? [414,234] : result === "clear" ? [645,584] : [378,161];
      pos[9] = toward([469,224],goal ? [goalX < 465 ? 500 : 427,212] : [436,217],progress(t,.5,.65));
      ball = flight(contact,end,t,.5,result === "clear" ? .98 : .65,3); height = ball[2]*.36;
    }
  }
  const adjustments = {
    high:[[15,289,540],[16,365,570]],compact:[[11,551,315],[12,442,337],[13,354,307]],
    cover:[[10,158,405],[14,221,352]],mark:[[11,537,300],[12,428,316]],
    six:[[12,460,242],[11,551,242],[13,373,242]],claim:[[9,486,286]]
  };
  if (defending && play) for (const [i,x,y] of adjustments[play]||[]) {
    const from=SOCCER_RUNS[i].slice(0,2), target=[x,y];
    pos[i]=toward(from,target,progress(t,.05,.45));
    if (i===9 && t>.5) pos[i]=toward(pos[i],save?[436,217]:[483,232],progress(t,.5,.69));
    arrow([from,target]);
  }
  pos.forEach((p,i) => {
    if (i < 9) mark(side,slots[i],p,!!play && !defending && slots[i]===runner);
    else mark(other,defense[i-9],p,!!play && defending && defense[i-9]===marker,i===9);
  });
  return finish(ball,height,t*18);
}

const VOLLEY_RUNS = [
  [324,636,309,615,343,583,380,658], [410,672,421,622,435,563,464,586],
  [612,680,638,692,620,568,607,598], [507,591,519,587,523,620,528,654],
  [446,785,435,762,448,747,462,731], [581,825,579,793,577,751,576,733],
  [348,459,352,475,357,422,358,415], [472,443,458,474,436,489,483,487],
  [603,457,593,465,617,493,617,493], [341,318,366,335,397,351,324,259],
  [466,242,471,280,468,216,376,209], [575,313,557,329,597,298,606,291],
];

function volleyball(e,o,t) {
  const {side,other,attack,defense,targets,mark,arrow,finish,play,result} = scene(e,o,t,25.5);
  const defending = e.route && side===1;
  const route = defending ? e.route : play;
  const serve = targets.serve || targets.power || play === "serve" || play === "power";
  const focus = o?.playerId || (defending ? targets[play] : e.playerId);
  const slots = [play==="fresh" ? focus : attack[1],targets.middle || attack[4],targets.right || attack[3],attack[0],attack[5],attack[2]];
  const opposition = [defense[1],defense[4],defense[3],defense[2],defense[5],defense[0]];
  const pos = VOLLEY_RUNS.map(([x,y,ax,ay,bx,by,cx,cy],i)=>{
    const b = [.62,.51,.74,.65,.62,.74,.75,.52,.75,.73,.74,.75][i];
    const a = toward([x,y],[ax,ay],progress(t,0,.36));
    return toward(toward(a,[bx,by],progress(t,.36,b)),[cx,cy],progress(t,i===9 || i===10 ? .815 : b,i===9 || i===10 ? 1 : .99));
  });
  let ball;
  if (serve) {
    const power = play === "power" || play==="seam", behind = [599,e.route?911:921];
    const land = power ? [331,183] : play==="target" || play==="stepUp" ? [342,414] : [476,283];
    const server = Math.max(0,slots.indexOf(defending?e.playerId:focus));
    pos[server] = toward(behind,[555,809],progress(t,.18,.69));
    if (server!==5) pos[5] = toward([499,695],[478,663],progress(t,.22,.68));
    const from = offset(pos[server],-15,-24);
    if (play && defending) {
      const idx=6+opposition.indexOf(focus);
      arrow([VOLLEY_RUNS[idx].slice(0,2),land],false,true);
      arrow([land,[547,356]],true);
      pos[idx]=toward(pos[idx],offset(land,12,31),progress(t,.22,.54));
    } else if (play) arrow([[587,902],land],true,true);
    if (result==="kill" || result==="return") {
      const receive = power ? [369,257] : land;
      const receiver = e.route ? 6+opposition.indexOf(e.receiver) : 10;
      pos[receiver] = toward(pos[receiver],offset(receive,27,10),progress(t,.31,.58));
      pos[11] = toward(pos[11],[547,356],progress(t,.39,.69));
      const struck=e.route?6:8, returned=e.route?0:2;
      const set = [527,376], counter = [e.route?357:589,514], spike = [e.route?373:605,572];
      pos[struck] = toward(pos[struck],offset(counter,3,-20),e.route ? progress(t,.59,.75) : progress(t,.4,.72));
      if (result==="kill") pos[returned] = toward(pos[returned],offset(spike,13,21),progress(t,.6,.82));
      if (t < .57) ball = flight(from,receive,t,.25,.57,9);
      else if (t < .68) ball = flight(receive,set,t,.57,.68,6);
      else if (t < .76) ball = flight(set,counter,t,.68,.76,9);
      else if (result==="return") ball = flight(counter,[350,771],t,.76,1,9);
      else {
        ball = t<.83 ? flight(counter,spike,t,.76,.83) : flight(spike,[432,203],t,.83,1,6);
      }
    } else ball = flight(from,result==="fault" ? [423,128] : land,t,.29,.992,7);
  } else {
    const idx = ["outside","fresh","line"].includes(route) ? 0 : route === "middle" ? 1 : 2;
    const hit = [[322,541],[444,540],[617,targets.backRight?664:540]][idx];
    const end = route==="line"?[294,194]:[[631,201],[360,214],[300,179]][idx];
    if (e.callIndex===null && e.scoreBefore) end[0] += ((e.scoreBefore[0] + e.scoreBefore[1])%3)*27 - 13;
    const counter = result==="return" || result==="recycle";
    if (counter) {
      end[0] = idx===0 ? 535 : 391; end[1] = 300;
      const dig=e.route?9:10;
      pos[dig] = toward(pos[dig],offset(end,24,24),progress(t,.39,.81));
      pos[11] = toward(pos[11],[541,391],progress(t,.45,.88));
    }
    if (result==="block") {
      pos[7] = toward(pos[7],offset(hit,idx===1 ? 0 : idx ? -46 : 46,-42),progress(t,.46,.75));
    }
    if (idx !== 2 || targets.backRight) {
      pos[idx] = toward(pos[idx],offset(hit,0,29),progress(t,.42,.74));
      pos[idx+6] = toward(pos[idx+6],offset(hit,0,-49),progress(t,.34,.72));
    }
    const source = e.route && e.receiver===attack[2]?[563,801]:[463,760];
    if (play && !defending) {
      arrow([source,[507,611]],true); arrow([[535,577],offset(hit,-10,6)],true);
      arrow([VOLLEY_RUNS[idx].slice(0,2),offset(hit,0,24)]); arrow([hit,end],false,true);
    }
    if (defending && play) {
      const blockX=idx===0?356:455;
      const adjustments={
        doubleBlock:[[7,blockX,489],[idx===0?6:8,blockX+(idx===0?-52:52),489]],
        deepCover:[[9,393,235],[10,514,264]], read:[[7,blockX,484]]
      };
      for (const [i,x,y] of adjustments[play]) {
        const anchor=VOLLEY_RUNS[i].slice(0,2);
        const move=toward(anchor,[x,y],progress(t,play==="read" ? .34 : .12,.7));
        pos[i]=counter && i===9?toward(move,offset(end,24,24),progress(t,.7,.825)):move;
        arrow([anchor,[x,y]]);
      }
    }
    const set = [515,560];
    if (t < .36) ball = flight(source,set,t,0,.36);
    else if (t < .75) ball = flight(set,hit,t,.36,.75);
    else if (result === "block") {
      const block = offset(hit,idx===1 ? 0 : idx ? -23 : 23,-29);
      ball = t < .808 ? flight(hit,block,t,.75,.808) : flight(block,[493,697],t,.808,.994);
    }
    else if (result === "return") {
      const power=e.route?[352,504]:[599,504];
      if (e.route) pos[6]=toward(pos[6],offset(power,5,-26),progress(t,.78,.932));
      ball = t < .839 ? flight(hit,end,t,.75,.839) : t < .886 ? flight(end,[517,375],t,.839,.886) :
        t < .929 ? flight([517,375],power,t,.886,.929) : flight(power,[476,725],t,.929,1);
    } else if (result==="recycle") {
      pos[idx]=toward(pos[idx],offset(hit,3,26),progress(t,.73,.87));
      ball=t<.816 ? flight(hit,end,t,.75,.816) : t<.912 ? flight(end,hit,t,.816,.912,25) :
        flight(hit,[568,190],t,.912,1,7);
    } else if (result === "error") ball = flight(hit,[end[0],126],t,.75,1);
    else ball = flight(hit,end,t,.75,.999);
  }
  pos.forEach((p,i)=>{
    if (i<6) mark(side,slots[i],p,!!play && !defending && slots[i]===focus,i===4 && !targets.secondMiddle);
    else mark(other,opposition[i-6],p,!!play && defending && opposition[i-6]===focus,i===10 && !targets.otherMiddle);
  });
  return finish(ball,ball[2],t*20);
}

// 4–3 defense, three wide receivers and a single back. First turn after
// release, then the catch window. The last leg follows the actual gain.
const GRIDIRON = [
  [654,344,666,313,655,288,649,278], [335,355,301,326,246,322,192,284],
  [789,454,787,413,699,430,599,395], [124,470,126,430,165,406,201,389],
  [541,448,522,440,547,418,521,397], [415,440,414,452,454,464,466,442],
  [305,456,319,427,313,435,378,447], [588,529,614,560,644,607,652,627],
  [494,529,498,541,492,560,495,573], [432,529,417,544,404,558,397,570],
  [342,529,311,570,283,607,271,624],
  [800,576,793,506,636,462,559,417], [664,606,669,488,607,353,581,277],
  [262,605,254,483,199,366,135,307], [128,576,154,511,267,474,327,476],
  [391,650,345,683,258,674,185,603], [465,640,482,677,508,669,514,656],
  [565,576,582,596,599,620,604,632], [515,576,523,583,518,599,524,611],
  [465,576,463,584,456,596,457,609], [415,576,407,590,401,605,392,615],
  [365,576,343,602,326,624,316,636],
];

function football(e,o,t) {
  const {side,other,attack,defense,targets,mark,arrow,finish,play,result} = scene(e,o,t,21.4);
  const defending = !!e.route && side===1;
  const route=defending?e.route:play;
  const run = ["run","sweep","sneak"].includes(route), deep = ["corner","action"].includes(route);
  const kick = ["fieldGoal","extra","punt"].includes(route);
  const wr = targets.slant || attack[2], rest = attack.slice(2,5).filter(id => id!==wr);
  const hitter = defending?e.playerId:o?.playerId || e.playerId;
  const offense = [wr,rest[0],attack[5],rest[1],attack[1],attack[0],...attack.slice(6,11).reverse()];
  if (kick) {
    // The kicking specialist replaces the third wideout. A short motion to
    // the holder follows confirmation, keeping the same formation at t=0.
    const removed = offense.indexOf(attack[4]);
    offense[removed] = hitter;
  }
  const coverage = [...defense.slice(18,22),...defense.slice(15,18),...defense.slice(11,15)];
  // Respect the recorded tackler and maintain their initial assignment
  // through the save and wipe.
  const tackler = coverage.indexOf(e.defenderId);
  const cover = e.callIndex == null ? deep ? 1 : run ? 5 : 2 : 5;
  if (!e.route && tackler >= 0) [coverage[cover],coverage[tackler]] = [coverage[tackler],coverage[cover]];
  const pos = GRIDIRON.map(([x,y,ax,ay,bx,by,cx,cy]) => {
    const a = toward([x,y],[ax,ay],progress(t,0,.355));
    return toward(toward(a,[bx,by],progress(t,.355,.71)),[cx,cy],progress(t,.71,.988));
  });
  const {yard} = footballSpot(e);
  const goal = 552 - 15 * yard;
  const intended = o?.gain || (result==="incomplete" ? Math.min(yard, deep ? 18 : 9) : e.gain ?? (deep ? 18 : 9));
  const finishY = Math.max(165,552 - 15*intended - (intended >= yard ? 25 : 0));
  const endpoint = [({sweep:178,sneak:506,out:826,action:308,screen:739})[route] || (deep ? 135 : run ? 414 : 559),finishY];
  let ball = flight([465,549],offset(pos[16],23,-11),t,0,.1);
  if (kick) {
    const punt = route==="punt";
    const foot = punt ? [391,717] : [448,673];
    const kickerIndex = 11+offense.indexOf(hitter);
    pos[kickerIndex] = bend(GRIDIRON[kickerIndex].slice(0,2),[496,825],foot,progress(t,0,.42));
    pos[16] = toward([465,640],punt ? [561,672] : [489,649],progress(t,0,.33));
    const snap = offset(foot,14,-20);
    ball = t < .42 ? flight([465,549],snap,t,0,.29) :
      flight(snap,punt ? [624,Math.max(112,552-15*(e.gain||42))] : [result==="miss" ? 708 : 470, Math.max(112,goal-146)],t,.42,.985,22,28);
    arrow([GRIDIRON[kickerIndex].slice(0,2),[496,825],foot]);
    arrow([snap,punt ? [603,148] : [470,Math.max(125,goal-134)]],true,true);
  } else if (run) {
    const outside=route==="sweep", hand=outside?[352,680]:[445,686], lane=outside?[139,661]:[423,575];
    const carrier = t < .35 ? toward([391,650],hand,progress(t,0,.35)) :
      bend(hand,lane,endpoint,progress(t,.35,1));
    pos[15] = carrier;
    pos[19] = toward(pos[19],[483,596],progress(t,.26,.82));
    pos[20] = toward(pos[20],[350,532],progress(t,.26,.82));
    pos[9] = toward(pos[9],[355,490],progress(t,.25,.84));
    pos[5] = toward(pos[5],offset(endpoint,-9,-43),progress(t,.41,.95));
    pos[8] = toward(pos[8],[510,547],progress(t,.32,.86));
    if (t>.21) ball = toward(ball,offset(carrier,21,9),progress(t,.21,.35));
    if (!defending) arrow([[391,650],outside?lane:[406,545],endpoint]);
  } else {
    const i = deep ? 13 : 11;
    const catchPoint = route==="screen"?[693,529]:route==="out"?[790,finishY+12]:
      [route==="action"?367:deep ? 199 : 636,finishY + (route==="two" ? 10 : 45)];
    const cut = route==="action"?[278,501]:route==="out"?[709,479]:deep ? [254,483] : [793,506];
    pos[i] = toward(toward(toward(GRIDIRON[i].slice(0,2),cut,progress(t,0,.355)),catchPoint,progress(t,.355,.71)),endpoint,progress(t,.71,.988));
    if (deep) {
      pos[1] = toward(pos[1],offset(endpoint,44,-19),progress(t,.32,.95));
      pos[14] = toward(pos[14],[150,571],progress(t,.32,.77));
      if (cover===5) pos[5] = toward(pos[5],offset(endpoint,22,38),progress(t,.41,.99));
    } else {
      pos[2] = toward(pos[2],offset(endpoint,40,-22),progress(t,.71,.988));
      if (cover===5) pos[5] = toward(pos[5],offset(endpoint,-32,26),progress(t,.68,.99));
    }
    if (route==="action" && t<.5) {
      pos[15]=toward(pos[15],[437,683],Math.sin(t*Math.PI*2));
      ball=toward(ball,[460,684],Math.sin(Math.PI*range(t,.11,.46)));
    }
    if (t>.51) {
      const target = result==="incomplete" ? offset(catchPoint,deep ? -60 : e.route ? 68 : 85,-76) : offset(pos[i],2,23);
      ball = flight(offset(pos[16],23,-11),target,t,.51,result==="incomplete" ? .88 : .695,17);
    }
    if (play && !defending) {
      if (route==="action") arrow([[391,650],[467,697]]);
      const cutY = Math.max(265,finishY+45);
      arrow([GRIDIRON[i].slice(0,2),cut]);
      arrow([cut,e.route ? endpoint : [deep ? 147 : 634,cutY]]);
      arrow([[492,638],deep ? [240,645] : [613,636],e.route?catchPoint:[deep ? 190 : 630,cutY+8]],true);
    }
  }
  const marker=o?.playerId || targets[play];
  if (defending && play && !kick) {
    const i=coverage.indexOf(marker);
    const target=({blitz:[448,611],man:[715,427],shell:[545,228],zone:[485,375],goalLine:[460,527]})[play];
    if (target && i>=0) {
      pos[i]=toward(GRIDIRON[i].slice(0,2),target,progress(t,0,.57));
      arrow([GRIDIRON[i].slice(0,2),target]);
      if (play==="shell") arrow([[335,355],[240,211]]);
      if (play==="goalLine") arrow([[305,456],[362,529]]);
    }
  }
  if (e.route && tackler>=0 && !kick && result && result!=="incomplete" && result!=="td") {
    const turnover=["interception","fumble"].includes(result);
    const end=offset(endpoint,endpoint[0]>780?-32:34,-31);
    pos[tackler]=toward(pos[tackler],end,progress(t,.56,turnover ? .78 : .99));
    if (turnover) ball=toward(ball,offset(pos[tackler],-12,17),progress(t,.68,.81));
  }
  coverage.forEach((id,i)=>mark(other,id,pos[i],!!play && defending && id===marker));
  offense.forEach((id,i)=>mark(side,id,pos[i+11],!!play && !defending && id===hitter));
  return finish(ball,ball[2],t<.12 ? 0 : kick ? t*18 : run ? .39 : deep ? -.68 : .65);
}

const BASEBALL = [[446,646],[465,888],[682,594],[590,483],[218,550],[335,459],[117,266],[440,251],[770,299]];
const SOFTBALL = [[465,613],[465,888],[725,572],[616,437],[223,574],[342,445],[167,320],[458,241],[750,318]];
const AT_PLATE = [[397,877],[530,839],[696,595],[491,452],[225,646],[228,441],[164,337],[317,270],[692,411]];
const AT_SECOND = [[399,653],[490,868],[692,612],[525,390],[243,600],[401,375],[192,352],[457,322],[683,276]];

function runBases(start,base,count,p,bags) {
  const travel = p*count, step = Math.min(count-1,Math.floor(travel));
  return toward(step===0 ? start : bags[base+step-1], bags[base+step], travel-step);
}

function diamond(e,o,t,soft) {
  const {side,other,defense,targets,mark,arrow,finish,play,result} = scene(e,o,t,24.2);
  const starts = soft ? SOFTBALL : BASEBALL;
  const bags = basePositions(soft).map(p=>offset(p,X,Y));
  const [first,second,third,plate] = bags, [one,two,three] = e.bases;
  const atPlate = !e.route && (targets.send || play==="send" || play==="hold");
  const steal = play==="steal", bunt = play==="bunt";
  const focus = o?.playerId || e.playerId, pitchCall = e.route ? side===1 && !!play : play==="pitch" || play==="relief";
  const pitch = play==="relief" && o ? o.playerId : o?.defenderId || e.defenderId || defense[0];
  const hitter = play==="pinch" && o ? o.playerId : e.batterId;
  const defenders = starts.map(p=>p.slice());
  const startBall = soft ? [490,628] : [471,661], startBat = [426,838];
  let ball, height=0;
  const addRunner = (id,p,r=25) => mark(side,id,p,!!play && id===focus,false,r);
  if (atPlate) {
    const start = offset(third,66,-66), turn = offset(third,-6,9);
    const cutoff = offset(starts[6],47,71), tagged = result === "out";
    const hold = play === "hold";
    starts.forEach((p,i)=>{
      const end = AT_PLATE[i];
      defenders[i] = toward(p,end,progress(t,.03,[.94,.47,.44,.73,.54,.54,.49,.76,.96][i]));
    });
    defenders[0] = toward(toward(starts[0],[371,720],progress(t,0,.39)),AT_PLATE[0],progress(t,.39,.98));
    defenders[6] = toward(starts[6],cutoff,progress(t,.01,.46));
    if (tagged) defenders[1] = toward(defenders[1],[488,816],progress(t,.75,.96));
    const baseRunner = t < .23 ? toward(start,turn,t/.23) : hold ? toward(turn,third,progress(t,.23,.36)) :
      toward(turn,tagged ? [447,838] : [469,853],range(t,.23,.98));
    const field = offset(cutoff,9,4), release = offset(cutoff,29,25);
    if (t < .38) ball = toward([308,519],field,t/.38);
    else if (t < .5) ball = toward(field,release,progress(t,.38,.5));
    else {
      ball = flight(release,hold ? offset(defenders[5],20,12) : tagged ? [465,828] : [499,831],t,.5,tagged ? .91 : 1,12);
      height = ball[2]*.8;
    }
    if (play) {
      arrow([start,turn]);
      if (!hold) arrow([turn,[450,825]]);
    }
    if (one) addRunner(one,toward(first,second,progress(t,0,.88)));
    addRunner(e.batterId,toward([521,794],offset(first,24,0),range(t,0,.88)));
    addRunner(two,baseRunner,26);
  } else if (steal) {
    const tagged = result==="out", release = [486,841];
    starts.forEach((p,i)=>{
      const end = AT_SECOND[i];
      defenders[i] = toward(p,end,progress(t,i===0 ? 0 : .17,i===1 ? .49 : i===0 ? .52 : .92));
    });
    defenders[0] = toward(toward(starts[0],[447,638],progress(t,0,.32)),[399,653],progress(t,.32,.55));
    defenders[3] = toward(starts[3],offset(second,tagged ? 29 : 60,-21),progress(t,.17,.9));
    defenders[5] = toward(starts[5],offset(second,-64,-36),progress(t,.17,.9));
    if (t < .32) ball = flight(startBall,[474,849],t,.12,.32);
    else if (t < .475) ball = toward([474,849],release,progress(t,.32,.475));
    else ball = flight(release,offset(second,tagged ? 13 : 24,-5),t,.475,tagged ? .9 : .977,0,1);
    height = (ball[2] || 0)*.58;
    const runner = toward(first,tagged ? offset(second,17,19) : second,Math.pow(range(t,.16,.952),1.49));
    arrow([first,offset(second,13,13)]);
    addRunner(one,runner,26);
    addRunner(e.batterId,toward(startBat,[415,852],progress(t,.18,.43)));
  } else {
    const hit = e.hit || 0, walk = result==="walk", strikeout = result==="strikeout";
    const ground = hit===0 && !walk && !strikeout;
    const right = play==="contact" || !["slug","send","hold"].includes(play) && Number(String(hitter).match(/\d+$/)?.[0] || 0)%2;
    const outfield = right ? [745,245] : [172,234];
    const target = bunt ? [538,727] : play==="drag" ? [316,703] : ground ? [336,485] :
      hit===4 ? [125,98] : hit > 1 ? outfield : right ? [758,343] : [171,361];
    const cover = 2, field = bunt ? 0 : play==="drag" ? 4 : ground ? 5 : right ? 8 : 6;
    const outAtSecond = bunt && result==="out";
    const relay = outAtSecond ? second : first;
    const softPitch = pitchCall && (play==="relief" || play==="around" || play==="chase");
    const contact = play==="around"?[438,851]:play==="chase"?[490,864]:softPitch ? [455,834] : [476,834];
    const pitchTime = range(t,.34,.52);
    const path=softPitch ? [418,712] : [509,737];
    ball = bend(startBall,path,contact,pitchTime);
    height = Math.sin(Math.PI*pitchTime)*.27;
    defenders[0] = toward(starts[0],offset(starts[0],softPitch ? -25 : 11,26),progress(t,.07,.36));
    if (play==="shift" || play==="guardLines") {
      const align=play==="shift"?[[6,224,217],[7,463,171],[8,694,204]]:[[2,741,634],[4,171,638]];
      for (const [i,x,y] of align) {
        defenders[i]=toward(starts[i],[x,y],progress(t,0,.34));
        arrow([starts[i],[x,y]]);
      }
    }
    if (walk || strikeout) {
      defenders[1] = toward(starts[1],[487,876],progress(t,.35,.6));
      if (t>.52) ball = toward(contact,[473,851],progress(t,.52,.57));
    } else if (t>.52) {
      const plateThrow=play==="send" && hit===1 && e.route;
      const arrive = ground || plateThrow ? .77 : .98;
      ball = flight(contact,target,t,.52,arrive,ground ? 2 : hit===1 ? 14 : 61);
      height = ball[2]*(ground ? .09 : hit===1 ? .42 : 1);
      if (ground && t>arrive) {
        ball = flight(target,relay,t,arrive,.976,9);
        height = ball[2]*.55;
      }
      if (plateThrow && t>arrive) {
        ball=flight(target,result==="tag"?plate:offset(plate,33,-28),t,arrive,result==="tag" ? .95 : 1,10);
        height=ball[2]*.6;
        defenders[1]=toward(starts[1],offset(plate,25,13),progress(t,.76,.94));
      }
      defenders.forEach((pos,i)=>{
        const watch = toward(pos,target,i>5 ? .14 : .095);
        defenders[i] = toward(pos,watch,progress(t,.52,.96));
      });
      defenders[field] = toward(defenders[field],offset(hit===4 ? outfield : target,-21,-16),progress(t,.52,arrive));
      defenders[cover] = toward(starts[cover],offset(first,38,-23),progress(t,.52,.86));
      if (outAtSecond) defenders[3] = toward(starts[3],offset(second,42,-17),progress(t,.52,.9));
    }
    if (pitchCall) arrow([startBall,path,contact],true);
    else if (play==="send" || play==="hold") {
      arrow([[449,824],[166,362]],true);
      arrow([second,third]);
      if (play==="send") arrow([third,plate]);
    }
    else if (play) {
      arrow([[459,815],bunt ? [538,727] : play==="drag"?[316,703]:play==="slug" ? [175,230] :
        play==="patient"?[616,371]:play==="contact" ? [757,343] : [440,314]],false,true);
      if (one && (bunt || targets.steal)) arrow([first,offset(second,12,12)]);
      if (play==="hitRun") arrow([second,third]);
      if (play==="drag") arrow([startBat,first]);
    }
    const pace = range(t,.52,1);
    [one,two,three].forEach((id,i)=>{
      if (!id) return;
      const forced = walk && (i===0 || i===1 && one || i===2 && one && two);
      const extra = (i===0 && play==="hitRun" || i===1 && play==="send") && hit===1;
      const count = Math.min(3-i,extra?2:hit || (forced || bunt ? 1 : 0));
      const speed = Math.max(1,extra?2:hit);
      const startEarly=play==="hitRun" && i===0;
      const runnerPace = count ? Math.min(1,(startEarly ? range(t,.36,1) : pace)*speed/count) : 0;
      let pos = count ? runBases(bags[i],i+1,count,runnerPace,bags) : bags[i];
      if (startEarly && !count) pos=toward(first,second,.35*Math.sin(Math.PI*range(t,.36,.81)));
      if (count && count+i===3) {
        const crossing = count/speed;
        pos = toward(pos,offset(plate,-(i+1)*52,56),progress(pace,crossing,crossing+.18));
      }
      addRunner(id,pos,26);
    });
    const count = hit || (strikeout ? 0 : 1);
    const batter = count ? runBases(startBat,0,count,ground && !outAtSecond ? pace*.77 : pace,bags) : toward(startBat,[409,865],progress(t,.5,.94));
    addRunner(hitter,batter);
  }
  defenders.forEach((p,i)=>mark(other,i===0 ? pitch : defense[i],p,pitchCall && i===0));
  return finish(ball,height,.6+t*28);
}

export function samplePlay(family, event, selection, t) {
  if (family==="basketball") return hoops(event,selection,t);
  if (family==="soccer") return soccer(event,selection,t);
  if (family==="volleyball") return volleyball(event,selection,t);
  if (family==="football") return football(event,selection,t);
  return diamond(event,selection,t,family==="softball");
}
