// A practice replay consumes a recorded attempt. Its clock changes only the
// drawing. The surface, uniforms, ball and announcer band reuse Week 7 art.
import "./live-film.js?v=20261226-facility";
import { liveArt } from "./live-art.js";
import { WIDTH, HEIGHT, paintSurface, basePositions } from "./coach-surface.js";
import { sportFamily } from "./catalog.js?v=20261221-week2";

const target = (w,h) => {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  return canvas;
};
const between = (t, a, b) => Math.max(0, Math.min(1, (t-a)/(b-a)));

// A leg is [arrival time, x, y, flight height]. Horizontal speed is linear
// in flight and eased at each player's cut. The ground shadow stays put.
function trace(points, time, player) {
  let from = points[0];
  for (const to of points.slice(1)) {
    if (time < to[0]) {
      const t = between(time,from[0],to[0]);
      const u = player ? t*t*(3-2*t) : t;
      return [from[1]+(to[1]-from[1])*u, from[2]+(to[2]-from[2])*u,
        (to[3] || 0)*4*t*(1-t)];
    }
    from = to;
  }
  return [from[1],from[2],0];
}

function basketball({mode,a,b,hard,focus,mate,rival,fly}) {
  const rim=[432,140], loose=[543,222], corner=[71,240];
  if (mode === "free") {
    focus([0,432,386]);
    for (const x of [310,554]) { rival([0,x,183],[1,x,170]); mate([0,x,234],[1,x,215]); }
    return fly([0,432,361],[.26,432,355],[.67,431,137,85],
      [.79,b ? 432 : a ? 444 : 418,b ? 140 : 146,9],[1,...(a?rim:loose),a?0:18]);
  }
  if (mode === "rebound") {
    mate([0,155,380],[1,244,326]);
    if (hard) rival([0,316,227],[1,383,249]);
    const board = a ? [521,202] : [557,206];
    focus([0,594,313],[.53,511,222],[1,...(a?[477,190]:[531,245])]);
    rival([0,hard ? 521 : 631,181],[.55,571,206],[1,...(a?[552,169]:[569,208])]);
    return fly([0,163,362],[.32,437,137,77],[.54,...board,25],[.74,...(a?[489,193]:board)],
      [1,...(b?rim:a?[482,184]:board),b?36:0]);
  }
  const press = mode === "defend", drive = mode === "handle" || press;
  const actor = press ? rival : focus, guard = press ? focus : rival;
  const feeder = press ? rival : mate;
  const receiver = drive ? [223,348] : b ? corner : [221,319];
  feeder([0,418,593],[.6,535,410],[1,472,176]);
  actor([0,151,501],[.32,...receiver],[.76,...(drive?[295,242]:receiver)]);
  const strip = press ? b : drive && !a;
  const defense = strip ? [317,238] : hard ? [328,194] : [356,149];
  guard([0,263,374],[.32,receiver[0]+(hard?37:96),receiver[1]-27],[.67,...defense]);
  if (mode==="handle" && hard) rival([0,318,260],[.36,201,284],[.8,276,203]);
  else rival([0,598,251],[1,516,145]);
  mate([0,680,474],[1,705,310]);
  const start = [[0,397,570],[.32,receiver[0]+10,receiver[1]-12,21]];
  if (!drive) return fly(...start,[.5,receiver[0]+14,receiver[1]-24],[.83,...rim,98],
    [1,...(a?rim:loose),a?0:24]);
  const assist = !press && b, hit = press ? !a : assist;
  const end = strip ? defense : hit ? rim : press ? loose : [318,228];
  return fly(...start,[.5,258,307,6],[.65,306,245,4],
    [.8,...(strip ? defense : assist ? [508,224] : [318,228]),assist?11:0],
    [.94,...(hit || (press && !strip) ? rim : end),hit || (press && !strip) ? 41 : 0],[1,...end]);
}

function soccer({mode,a,b,hard,focus,mate,rival,fly}) {
  const defending = mode === "save" || mode === "mark";
  const striker = mode === "finish" ? focus : defending ? rival : mate;
  const keeper = mode === "save" ? focus : defending ? mate : rival;
  const marker = mode === "mark" ? focus : defending ? mate : rival;
  const feeder = mode === "pass" ? focus : defending ? rival : mate;
  const picked = mode === "mark" ? b : mode === "pass" && !a;
  const goal = mode === "save" || mode === "mark" ? !a : b;
  const miss = mode === "finish" && !a;
  const shotX = hard && !defending ? 307 : 355;
  const shotY = mode==="finish" ? (hard?326:201) : mode==="save" ? (hard?173:348) : 226;
  const intercept = [419,310], shot = [shotX,shotY], net = [463,68];
  const caught = [455,115];
  feeder([0,599,578],[.23,565,451],[1,521,223]);
  striker([0,222,432],[.53,...shot],[1,357,182]);
  marker([0,450,309],[.45,...(picked ? intercept : [shotX+(hard?44:88),shotY+25])],[1,...(picked ? intercept : [383,178])]);
  keeper([0,432,112],[.51,412,132],[.8,...(goal||miss?[409,105]:caught)]);
  rival([0,603,308],[1,594,173]); mate([0,244,571],[1,209,342]);
  const rebound = mode === "save" && a && !b;
  const finish = miss ? [520,61] : goal ? net : rebound ? [556,188] : caught;
  const continuation = [[.54,...shot,9],[.63,shotX+10,shotY-13],[.87,...(rebound ? caught : finish),15],[1,...finish,5]];
  if (picked) return fly([0,580,566],[.25,551,441],[.45,...intercept,9],[1,...intercept]);
  if (mode==="mark" && a) return fly([0,580,566],[.25,551,441],[.54,...shot,11],[.77,385,209],[1,143,314,26]);
  return fly([0,580,566],[.25,551,441],...continuation);
}

function volleyball({mode,a,b,hard,focus,mate,rival,fly}) {
  const block = mode === "block", receive = mode === "receive";
  const upper = [[288,234],[452,151],[563,202],[304,366],[440,365],[558,366]];
  const lower = [[307,636],[443,704],[552,637],[305,477],[437,497],[558,476]];
  const slot = {serve:1,receive:0,attack:5,block:3,set:4}[mode];
  if (mode==="serve") lower[1]=[445,812];
  if (receive) upper[1]=[442,22];
  for (let i=0;i<6;i++) {
    const pos=lower[i], top=upper[i];
    const gap=hard?10:40;
    const to = [[319,623],[421,670],[512,590],[317,447],[473,482],[553,447]][i];
    const theirs = [[309,210],[427,156],[527,199],[319,389],[456,376],[556-gap,392]][i];
    (i===slot?focus:mate)([0,...pos],[.69,...to],[1,to[0]-8,to[1]+23]);
    rival([0,...top],[.67,...theirs],[1,theirs[0]+16,theirs[1]-8]);
  }
  if (block) return fly([0,427,160],[.31,454,368,55],[.55,316,381,76],
    [.69,a?319:371,418],[1,...(b?[392,253]:a?[489,603]:[367,736]),a ? 30:0]);
  if (mode==="serve") {
    if (!a) return fly([0,442,792],[.61,480,415,35],[1,469,452,6]);
    return fly([0,442,792],[.43,522,hard?144:220,72],[.63,455,356,40],[.75,322,383,43],
      [.9,b?316:381,420],[1,...(b?[382,337]:[395,607]),7]);
  }
  const start = receive ? [[0,441,39],[hard?.21:.3,318,640,hard?39:78]] : [[0,288,611]];
  if (receive && !a) return fly(...start,[.69,168,746,34],[1,156,775]);
  if (mode==="set" && !a) return fly(...start,[.35,467,479,41],[.89,670,405,57],[1,683,407]);
  return fly(...start,[.44,470,486,48],[.68,553,441,65],
    [.79,a?503:525,416,10],[1,...(a?b?[404,103]:[305,210]:[523,564]),13]);
}

function football({mode,a,b,hard,focus,mate,rival,fly,art,context,position}) {
  const defend = mode==="cover" || mode==="tackle" || mode==="rush";
  const offense = defend ? rival : mate, defense = defend ? mate : rival;
  const running = mode==="run" || mode==="tackle";
  const kick = mode==="kick" || mode==="rush", sack = mode==="protect" && !a;
  if (mode==="kickoff") {
    const y=b?278:a?397:531;
    focus([0,357,768],[.18,432,691],[1,470,566]);
    rival([0,585,99],[.57,627,147],[1,552,y]);
    for(let i=0;i<6;i++) {
      const x=104+i*126;
      mate([0,x,684],[.52,x,538],[1,i===4?568:x,y+33]);
      rival([0,x,275],[1,x+12,y+63]);
    }
    return fly([0,433,675],[.19,433,675],[.57,626,142,103],[1,551,y+5]);
  }
  if (kick) {
    for (const x of [378,486]) art.line(context,x,42,x,113,"#ffdd65",8);
    art.line(context,378,101,486,101,"#ffdd65",7);
  }
  if (mode==="return") {
    const endY = b ? 320 : a ? 502 : 638;
    focus([0,470,779],[.35,428,726],[.65,542,607],[1,556,endY]);
    for (let i=0;i<6;i++) {
      const x=108+i*128;
      rival([0,x,145],[.62,x+(hard?45:11),375],[1,i===4?581:x,endY-30]);
      mate([0,x,500],[1,x+30,451]);
    }
    return fly([0,425,108],[.34,422,718,85],[.65,551,601],[1,565,endY]);
  }
  for (let i=-2;i<=2;i++) {
    const x=432+i*48;
    (i===1 && mode==="protect" ? focus : offense)([0,x,470],[.4,x+6,442],[1,x+7,sack?480:435]);
    if (i!==-2 || hard) defense([0,x,411],[.4,x+4,402],[1,...(i===1 && sack?[450,525]:[x+7,395])]);
  }
  const pass = mode==="throw", receiver=pass && position!=="QB", pick = mode==="cover" && b;
  const completion = mode==="cover" ? !a : mode==="protect" ? b : a;
  (pass && !receiver ? focus : offense)([0,432,510],[.35,432,553],[1,439,539]);
  const gain = running ? a ? b?235:370 : 465 : 265;
  const finishY = mode==="tackle" ? a ? b?477:433 : 244 : gain;
  (mode==="run" ? focus : offense)([0,359,585],[.41,390,541],[.74,297,456],[1,284,finishY]);
  (mode==="tackle" ? focus : defense)([0,244,302],[.6,265,363],[1,...(mode==="tackle"&&!a?[221,351]:[259,finishY-21])]);
  const y = b && pass ? 143 : 338;
  (receiver ? focus : offense)([0,678,486],[.53,685,368],[1,631,y]);
  (mode==="cover" ? focus : defense)([0,684,hard?406:321],[.44,707,310],[1,...(defend&&a?[593,y-12]:[690,y-41])]);
  offense([0,99,480],[1,147,183]); defense([0,135,396],[1,182,118]);
  if (kick) {
    if (mode==="rush") {
      focus([0,262,394],[.35,275,475],[.62,a?401:321,510],[1,405,595]);
      rival([0,363,654],[.52,419,553]);
      return fly([0,432,460],[.38,432,553],[.52,432,553],[.63,426,508,6],
        [1,...(b?[298,632]:[445,24]),b?38:103]);
    }
    focus([0,363,654],[.45,419,553]);
    return fly([0,432,460],[.36,432,553],[.45,432,553],[1,b?432:a?469:541,25,112]);
  }
  const snap=[[0,432,457],[.26,432,545]];
  if (running) return fly(...snap,[.41,390,538],[.74,304,448],[1,292,finishY]);
  if (sack) return fly(...snap,[1,437,531]);
  return fly(...snap,[.52,453,527],[.94,completion?634:592,y,62],
    [1,completion?633:pick?594:558,completion?y:pick?y-18:y-73]);
}

function diamond({mode,a,b,hard,focus,mate,rival,fly,family}) {
  const soft = family==="softball", bases=basePositions(soft);
  const [first,second,third]=bases;
  const mound=[432,soft?514:556], plate=[432,726];
  const pitching = mode==="pitch", fielding = mode==="field", catching = mode==="catch";
  const defense = pitching || fielding || catching ? mate : rival;
  const offense = pitching || fielding || catching ? rival : mate;
  (pitching ? focus : defense)([0,...mound],[.26,428,mound[1]+23],[1,404,mound[1]+12]);
  (catching ? focus : defense)([0,430,773],[.48,443,763],[1,431,746]);
  const field = [fielding && hard ? 261 : 307,soft?412:467];
  (fielding ? focus : defense)([0,347,field[1]-61],[.58,...field],[1,298,field[1]+16]);
  defense([0,first[0]+12,first[1]-37],[1,first[0]-15,first[1]-6]);
  defense([0,553,second[1]+42],[1,second[0]+24,second[1]+12]);
  defense([0,third[0]-7,third[1]-57],[1,third[0]+20,third[1]-31]);
  for (const x of [165,448,688]) defense([0,x,179],[1,x+21,222]);
  const pitch = [[0,...mound],[.18,427,mound[1]+23],[.4,hard?441:433,727,7]];
  if (mode==="steal" || catching) {
    offense([0,388,727]);
    const extra=mode==="steal" && b, out = catching ? b : !a;
    (catching ? rival : focus)([0,...first],[extra?.68:.94,...second],[1,...(extra?third:second)]);
    return fly(...pitch,[.47,431,758],[out?.82:1,...(catching&&!a?[511,810]:second),31]);
  }
  const strikeout = pitching && b, hit = pitching ? !a : fielding ? !b : a;
  const extra = mode==="bat" && b;
  const batter = mode==="bat" ? focus : offense;
  if (strikeout) {
    batter([0,389,734],[.44,386,717],[1,395,741]);
    return fly(...pitch,[.49,436,767],[1,...plate]);
  }
  batter([0,387,727],[.4,396,721],[hit?.77:1,...first],[1,...(extra?second:first)]);
  if (fielding && a && !b) return fly(...pitch,[.61,...field,14],[1,first[0]+38,first[1]+46,21]);
  if (!hit) return fly(...pitch,[.62,...field,13],[.87,...first,34],[1,...first]);
  return fly(...pitch,[.63,field[0]-46,field[1]+8,21],[1,...(extra?[123,193]:[203,296]),21]);
}

const ROUTES = { basketball, soccer, volleyball, football, softball:diamond, baseball:diamond };
export function practiceCamera({ sportKey, roster }, proposal, createCanvas = target) {
  const family = sportFamily(sportKey), team = roster[0].team;
  const art = liveArt({sportKey,teams:[team,{nickname:"Scout team",primaryColor:"#893456",secondaryColor:"#ffd770"}]},createCanvas);
  const surface = createCanvas(WIDTH*2,HEIGHT*2), base=surface.getContext("2d");
  base.scale(2,2);
  paintSurface(base,family,team,null,{
    yard:["kick","rush"].includes(proposal.mode)?18:30,
    down:/fourth[- ]down/i.test(proposal.drill)?4:1,toGo:10
  },false);
  return (canvas,attempt,progress,reduced=false) => {
    const player=proposal.players.find(p=>p.id===attempt.playerId);
    const context = canvas.getContext("2d");
    context.save(); context.scale(canvas.width/WIDTH,canvas.height/HEIGHT);
    context.drawImage(surface,0,0,WIDTH,HEIGHT);
    const time = reduced ? 1 : art.clamp((progress-.06)/.71);
    let active;
    const run=(ours,number,...path)=>{
      const [x,y] = trace(path,time,true);
      art.marker(context,x,y,number,ours,number==="·"?18:24,number!=="·");
    };
    const track = ROUTES[family]({
      art,context,family,position:player.position,mode:proposal.mode,a:attempt.a,b:attempt.b,hard:attempt.condition,
      focus:(...path)=>{active=path;},mate:(...path)=>run(true,"·",...path),rival:(...path)=>run(false,"·",...path),
      fly:(...path)=>path
    });
    run(true,player.number,...active);
    const [x,y,z] = trace(track,time,false);
    context.save();
    context.translate(x,y+6);
    context.scale(1,.6);
    art.circle(context,0,0,12+z*.04,"#0a11354d");
    context.restore();
    for(let i=6;i>0;i--) {
      const [tx,ty,tz]=trace(track,Math.max(0,time-i*.009),false);
      art.circle(context,tx,ty-tz*.56,9-i,"#ffffff66");
    }
    art.ball(context,x,y-z*.56,family,12+z*.045,9*time);
    if (progress>=.77 || reduced) {
      context.save();
      context.scale(WIDTH/824,WIDTH/824);
      const top = y>HEIGHT*.6;
      if (!top) context.translate(0,HEIGHT*824/WIDTH-640);
      art.banner(context,{tag:attempt.group?"Comparison":"New drill",headline:attempt.outcome,
        detail:"#"+player.number+"  "+player.name+"  •  "+proposal.conditions[attempt.condition],top},
        reduced?1:(progress-.77)/.23);
      context.restore();
    }
    context.restore();
  };
}
