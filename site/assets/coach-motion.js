// Game Day camera. Playback time and recorded events come from the caller.
// No separate clock, game logic, animation queue or storage exists here.
import {WIDTH, HEIGHT, paintSurface, downMarker, mix} from "./coach-surface.js?v=20261225-sideline";
import {samplePlay} from "./coach-routes.js?v=20261225-sideline";

const TAU = 2 * Math.PI;
const BLUE = "#83d5ff", NAVY = "#0a2142", WHITE = "#ffffff";

function circle(c,x,y,r,fill,stroke,width=1) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
}

function route(c,{path,dashed,target},time) {
  const [x,y] = path[path.length-1], [ax,ay] = path[path.length-2];
  const angle = Math.atan2(y-ay,x-ax);
  const gap = target ? 15 : 0;
  const tx = x - Math.cos(angle) * gap, ty = y - Math.sin(angle) * gap;
  const end = [tx-Math.cos(angle)*11,ty-Math.sin(angle)*11];
  c.save(); c.strokeStyle = c.fillStyle = BLUE;
  c.lineWidth = dashed ? 4.5 : 4.7; c.lineCap = "round";
  if (dashed) { c.setLineDash([11,10]); c.lineDashOffset = -time * 36; }
  c.beginPath(); c.moveTo(...path[0]);
  if (path.length===3) c.quadraticCurveTo(...path[1],...end);
  else c.lineTo(...end);
  c.stroke(); c.setLineDash([]);
  if (target) circle(c,x,y,13,null,BLUE,2.6);
  c.translate(tx,ty); c.rotate(angle);
  c.beginPath(); c.moveTo(0,0); c.lineTo(-22,-10); c.lineTo(-17,0); c.lineTo(-22,10);
  c.closePath(); c.fill(); c.restore();
}

// Keep light team colors identifiable as a trim while preserving the
// distinction between the student's filled markers and the visitors' whites.
function darkInk(color) {
  const [r,g,b] = [1,3,5].map(i=>parseInt(color.substring(i,i+2),16));
  const tone = .213*r + .715*g + .072*b;
  return tone < 110 ? color : mix(color,NAVY,1 - 78 / tone);
}

function disc(c,p,colors,number,tactical) {
  const {x,y,r,special,focus,side} = p;
  const team = colors[side], ink = team.ink;
  const rim = side ? ink : tactical ? "#b2ddff" : WHITE;
  const border = tactical ? BLUE : NAVY;
  c.save();
  if (focus || special) {
    const thickness = focus ? r*.3 : 5;
    const color = special ? "#ffcd68" : border;
    circle(c,x,y,r+thickness,null,special ? "#0b192ab8" : color+"2b",focus ? 10 : 5);
    circle(c,x,y,r+thickness,null,color,2.9);
  }
  c.shadowColor = "#04101e87"; c.shadowBlur = r*.34; c.shadowOffsetY = -r*.16;
  circle(c,x,y,r,side ? WHITE : ink);
  c.shadowBlur = 0; c.shadowColor = "transparent";
  circle(c,x,y,r-1.15,null,rim,r*.095);
  if (!side) circle(c,x,y,r-4.7,null,team.trim+"6b",1.2);
  c.fillStyle = side ? ink : WHITE;
  const fontSize = Math.round(r*.94);
  c.font = '900 '+fontSize+'px "Arial Black", Arial, sans-serif';
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  const label = String(number);
  c.fillText(label,x,y+fontSize*.35,r*1.62);
  c.lineWidth = .75; c.strokeStyle = c.fillStyle; c.strokeText(label,x,y+fontSize*.35,r*1.62);
  c.restore();
}

function ball(c, family, {x,y,height,angle}) {
  const h = height || 0, scale = 1 + h * (family==="volleyball" || family==="soccer" ? .55 : .25);
  c.save(); c.translate(x,y);
  c.fillStyle = "#0711234c";
  c.beginPath(); c.ellipse(3+h*4,4+h*31,10-h*2,8-h*2,0,0,TAU); c.fill();
  c.rotate(angle); c.scale(scale,scale); c.lineWidth = 1.45;
  const line = (color, ...points) => {
    c.beginPath(); c.moveTo(...points[0]);
    for (const p of points.slice(1)) {
      if (p.length===4) c.quadraticCurveTo(...p); else c.lineTo(...p);
    }
    c.strokeStyle = color; c.stroke();
  };
  if (family === "football") {
    c.beginPath(); c.moveTo(0,-16); c.bezierCurveTo(13,-9,13,9,0,16);
    c.bezierCurveTo(-13,9,-13,-9,0,-16); c.closePath();
    c.fillStyle = "#824125"; c.fill(); c.strokeStyle = "#402215"; c.stroke();
    line(WHITE,[0,-5],[0,5]);
    for (const y of [-10,-4,0,4,10]) {
      const w = Math.abs(y)===10 ? 6 : 3;
      line(WHITE,[-w,y],[w,y]);
    }
  } else if (family === "basketball") {
    const shade = c.createRadialGradient(-4,-6,1,0,0,12);
    shade.addColorStop(0,"#ffbd66"); shade.addColorStop(1,"#e67921");
    circle(c,0,0,12,shade,"#472719",1.55);
    line("#4c2917",[-12,0],[12,0]); line("#4c2917",[0,-12],[0,12]);
    for (const d of [1,-1]) line("#4c2917",[8*d,-9],[1*d,0,8*d,9]);
  } else if (family === "soccer") {
    circle(c,0,0,11,WHITE,NAVY,1.6);
    c.fillStyle = "#0b1627"; c.beginPath(); c.moveTo(4.2,0);
    for (let j = 1; j <= 5; j++) c.lineTo(4.2*Math.cos(j*TAU/5),4.2*Math.sin(j*TAU/5));
    c.fill(); c.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      line(NAVY,[4,0],[9,0]); circle(c,10,0,2.65,NAVY); c.rotate(TAU/5);
    }
  } else if (family === "volleyball") {
    circle(c,0,0,12,"#ffdf4b",NAVY,1.3);
    c.fillStyle = "#163a74";
    for (let i = 0; i < 3; i++) {
      c.beginPath(); c.moveTo(0,0); c.quadraticCurveTo(8,-1,12,0);
      c.arc(0,0,12,0,Math.PI/3); c.quadraticCurveTo(6,4,0,0); c.fill(); c.rotate(TAU/3);
    }
  } else {
    circle(c,0,0,12,family==="softball" ? "#fff837" : "#fffcf4","#583729",1.3);
    c.lineWidth = 1.1;
    for (const d of [-1,1]) {
      line("#bb3426",[-9,8*d],[0,0,9,8*d]);
      for (let i = -7; i <= 7; i+=2) line("#c8412d",[i-1,d*(3+i*i/21)],[i+1,d*(5+i*i/21)]);
    }
  }
  c.restore();
}

export function createField(canvas,{sportKey,teams,home,players,logos}) {
  const family = sportKey.replace(/^(?:mens|womens)-/,"");
  const numbers = players.map(list => new Map(list.map(player => [player.id,player.number])));
  const colors = teams.map(team => ({ink:darkInk(team.primaryColor),trim:team.secondaryColor}));
  const ratio = Math.max(1,Math.min(2,Math.ceil(globalThis.devicePixelRatio || 1)));
  canvas.width = WIDTH * ratio; canvas.height = HEIGHT * ratio;
  const c = canvas.getContext("2d",{alpha:false});
  c.scale(ratio,ratio);
  const cache = new Map();
  function surface(event,tactical) {
    const key = family==="football" ? [event.yard,event.toGo].join("/") : family;
    const cached = cache.get(tactical);
    if (cached && cached.key===key) return cached.layer;
    const layer = cached?.layer || document.createElement("canvas");
    layer.width = WIDTH * ratio; layer.height = HEIGHT * ratio;
    const texture = layer.getContext("2d",{alpha:false});
    texture.scale(ratio,ratio);
    paintSurface(texture,family,teams[home],logos?.[home],event,tactical);
    cache.set(tactical,{key,layer});
    return layer;
  }
  function draw(event,phase,t,selection=null) {
    const paused = phase==="preview", wipe = phase==="wipe";
    const elapsed = paused || wipe ? 0 : phase==="result" ? 1 : Math.min(1,Math.max(0,t));
    const frame = samplePlay(family,event,paused || wipe ? selection : null,elapsed);
    c.drawImage(surface(event,paused || wipe),0,0,WIDTH,HEIGHT);
    if (wipe) {
      c.save(); c.beginPath(); c.rect(0,0,WIDTH*t,HEIGHT); c.clip();
      c.drawImage(surface(event,false),0,0,WIDTH,HEIGHT); c.restore();
    }
    if (family==="football") downMarker(c,event,phase==="result");
    if ((paused || wipe) && selection) {
      c.save(); c.globalAlpha = wipe ? Math.max(0,1-2*t) : 1;
      for (const a of frame.arrows) route(c,a,paused ? t : 0);
      c.restore();
    }
    for (const p of frame.players) {
      if (phase==="live" || phase==="result" && event.callIndex===null) p.focus = false;
      disc(c,p,colors,numbers[p.side].get(p.id),paused || wipe && p.x>WIDTH*t);
    }
    if (frame.ball) ball(c,family,frame.ball);
    return frame.players;
  }
  function destroy() {
    for (const {layer} of cache.values()) layer.width = layer.height = 0;
    cache.clear();
  }
  return {draw,destroy};
}
