// Fixed overhead playing surfaces. All field dimensions are in the 864 × 838
// camera window. Paint each texture once, then composite under the live routes.
export const WIDTH = 864, HEIGHT = 838;
const WHITE = "#f8fcff", BLUE = "#84d5ff", INK = "#0b1e37";
const PI = Math.PI;

export function mix(a, b, amount) {
  const channel = (color, index) => parseInt(color.slice(index, index + 2), 16);
  return "#" + [1,3,5].map(i => Math.round(channel(a,i) * (1 - amount) + channel(b,i) * amount).toString(16).padStart(2, "0")).join("");
}

function gradient(c, x, y, x2, y2, ...colors) {
  const g = c.createLinearGradient(x, y, x2, y2);
  colors.forEach((color,i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function rect(c, x, y, w, h, fill, stroke, weight = 2) {
  if (fill) { c.fillStyle = fill; c.fillRect(x,y,w,h); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.strokeRect(x,y,w,h); }
}

function line(c, color, weight, ...points) {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
  c.strokeStyle = color; c.lineWidth = weight; c.stroke();
}

function arc(c, x, y, r, fill, color, weight = 2, start = 0, end = 2 * PI) {
  c.beginPath(); c.arc(x,y,r,start,end);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (color) { c.lineWidth = weight; c.strokeStyle = color; c.stroke(); }
}

function wordmark(c, text, x, y, height, maxWidth, color, spacing = 0, rotation = 0) {
  c.save(); c.translate(x,y); c.rotate(rotation);
  c.font = '700 80px SM400Condensed, Impact, "Arial Narrow", sans-serif';
  const letters = [...text.toUpperCase()];
  const widths = letters.map(letter => c.measureText(letter).width);
  const cap = c.measureText("H").actualBoundingBoxAscent || 56;
  const width = widths.reduce((sum, w) => sum + w,0) + spacing * (letters.length - 1) * cap / height;
  c.scale(Math.min(height * 1.18 / cap, maxWidth / width), height / cap);
  c.fillStyle = color; c.strokeStyle = color; c.lineJoin = "round"; c.lineWidth = 4.5;
  let dx = -width / 2;
  letters.forEach((letter,i) => {
    c.fillText(letter,dx,cap / 2); c.strokeText(letter,dx,cap / 2);
    dx += widths[i] + spacing * cap / height;
  });
  c.restore();
}

function logo(c, image, x, y, size, opacity, angle = 0) {
  if (!image || image.complete === false || !image.width) return;
  c.save(); c.translate(x,y); c.rotate(angle); c.globalAlpha = opacity;
  c.drawImage(image,-size / 2,-size / 2,size,size); c.restore();
}

function randomTexture() {
  // Fixed cosmetic seed keeps the wood and turf stable between possessions.
  let state = 8472;
  return () => ((state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 4294967296);
}

function grain(c, scale, alpha) {
  const seed = randomTexture(), tile = document.createElement("canvas");
  tile.width = tile.height = 147;
  const ctx = tile.getContext("2d");
  const pixels = ctx.createImageData(147,147), d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i+1] = d[i+2] = seed() < .6 ? 0 : 255;
    d[i+3] = alpha * Math.pow(seed(),4);
  }
  ctx.putImageData(pixels,0,0);
  c.save(); c.scale(scale,scale);
  c.fillStyle = c.createPattern(tile, "repeat"); c.fillRect(0,0,WIDTH / scale,HEIGHT / scale); c.restore();
}

function grid(c) {
  rect(c,0,0,WIDTH,HEIGHT,gradient(c,0,0,0,HEIGHT,"#122c46","#0c1d31"));
  for (let i = 0; i < WIDTH; i += 16) {
    const color = i % 80 ? "#95c7fc09" : "#95c7fc13";
    line(c,color,1,i+.5,0,i+.5,HEIGHT);
    line(c,color,1,0,i+.5,WIDTH,i+.5);
  }
}

function ribbon(c, s, h = 56) {
  rect(c,0,0,864,h,s.tactical ? "#12283f" : s.border);
  rect(c,0,0,864,3,s.tactical ? "#3b5a78" : s.trim);
  const halves = Math.min(304, Math.max(170, s.name.length * 16));
  for (const sign of [-1,1]) line(c,s.tactical ? "#395774" : s.trim + "88",1.4,432+sign*halves,h/2,432+sign*399,h/2);
  wordmark(c,s.name,432,h/2-2,24,halves*2-34,s.tactical ? "#93afcc" : WHITE,8);
}

function maple(c) {
  const rand = randomTexture();
  c.save(); c.beginPath(); c.rect(32,56,800,752); c.clip();
  rect(c,32,56,800,752,"#e9c99e");
  for (let x = 32; x < 832; x += 5) {
    for (let y = 56 - rand()*150; y < 808;) {
      const length = 92 + rand()*210;
      rect(c,x,y,5,length,rand() < .62 ? "rgba(255,250,215," + rand()*.29 + ")" : "rgba(148,82,25," + rand()*.14 + ")");
      rect(c,x,y,5,.85,"#744a2737"); rect(c,x,y,.65,length,"#72462118");
      rect(c,x+1.2,y,.6,length,"#fffce427");
      for (let i = 0; i < 4; i++) rect(c,x+rand()*4,y+rand()*length,.65,rand()*42,"#a76c3514");
      y += length;
    }
  }
  rect(c,32,56,800,752,gradient(c,32,0,832,0,"#9b531517","#fff3d042","#9b531511"));
  c.restore();
}

function basketball(c, s) {
  const { tactical, brand, ink, chalk, image, trim } = s;
  if (tactical) grid(c); else maple(c);
  ribbon(c,s);
  const stripe = tactical ? "#7494b2" : "#202d3f";
  // Three-point arc terminates at the straight corner sections.
  line(c,stripe,3,85,56,85,214);
  line(c,stripe,3,779,56,779,214);
  const angle = Math.atan2(74,347);
  arc(c,432,140,Math.hypot(347,74),null,stripe,3,angle,PI-angle);
  for (const side of [-1,1]) {
    const x = 432 + side*96;
    rect(c,x,168,side*16,17,stripe);
    for (const y of [184,232,280,328]) line(c,stripe,2.4,x,y,x+side*14,y);
    line(c,stripe,2.4,432+side*400,504,432+side*383,504);
    line(c,chalk,2,432+side*400,664,432+side*413,664);
  }
  rect(c,336,56,192,304,tactical ? "#18406999" : gradient(c,0,56,0,360,brand,mix(brand,"#4180bc",.25)),chalk,2.5);
  arc(c,432,360,96,null,stripe,2.5,0,PI); c.setLineDash([9,6]);
  arc(c,432,360,96,null,chalk,2.5,PI,2*PI); c.setLineDash([]);
  arc(c,432,808,96,tactical ? "#12365799" : brand,tactical ? chalk : brand,3,PI,2*PI);
  arc(c,432,808,91,null,tactical ? "#3f6186" : trim,1.6,PI,2*PI);
  c.save(); c.beginPath(); c.rect(32,56,800,752); c.clip();
  logo(c,image,432,769,104,tactical ? .53 : 1); c.restore();
  rect(c,32,56,800,752,null,tactical ? stripe : WHITE,3);
  rect(c,422,57,20,60,"#030f2388"); line(c,"#90aecaaa",2,390,91,416,117,448,117,474,91,390,91);
  rect(c,383,116,98,6,WHITE,ink,1); rect(c,425,122,14,8,"#b26c51");
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6;
    line(c,"#fff9",.9,432+13*Math.cos(a),140+13*Math.sin(a),432+8*Math.cos(a+.5),140+8*Math.sin(a+.5));
  }
  arc(c,432,140,13,null,"#ff8444",3); arc(c,432,140,8,ink,"#eff8ffac",1);
}

function soccer(c, s) {
  const {tactical, chalk, image} = s;
  if (tactical) grid(c);
  else {
    rect(c,0,0,864,838,gradient(c,0,49,0,838,"#2a7a4c","#1d7150"));
    for (let y = 7; y < 838; y += 157.25) rect(c,0,y,864,78.625,"#acda8e25");
    grain(c,1.8,16);
  }
  ribbon(c,s,49);
  rect(c,24,86,816,1260,null,chalk,3);
  rect(c,190,86,484,198,null,chalk,3);
  rect(c,322,86,220,66,null,chalk,3);
  arc(c,432,218,109,null,chalk,3,.65,PI-.65);
  line(c,chalk,3,24,716,840,716); arc(c,432,716,110,null,chalk,3);
  for (const y of [218,716]) arc(c,432,y,3.6,chalk);
  logo(c,image,432,716,150,tactical ? .31 : .77);
  rect(c,388,56,88,30,"#06132777",chalk,1.5);
  for (let x = 390; x < 476; x += 5.5) line(c,chalk, .6,x,56,x,86);
  for (let y = 61; y < 86; y += 5) line(c,chalk,.6,388,y,476,y);
  for (const side of [-1,1]) {
    arc(c,432+side*44,86,4.5,chalk);
    const x = 432 + side*408;
    arc(c,x,86,12,null,chalk,2.6,side===1 ? PI/2 : 0,side===1 ? PI : PI/2);
    c.beginPath(); c.moveTo(x,86); c.lineTo(x+side*6,74); c.lineTo(x+side*11,85);
    c.fillStyle = tactical ? BLUE : "#ffdc81"; c.fill(); arc(c,x,86,4,c.fillStyle);
  }
}

function volleyball(c, s) {
  const {tactical, chalk, name, image} = s;
  if (tactical) grid(c);
  else {
    rect(c,0,0,864,838,gradient(c,0,0,864,0,"#03848c","#14a5a4","#1da9aa","#13a5a6","#03848c"));
    rect(c,0,0,864,838,gradient(c,0,0,0,838,"#16406b00","#00346356"));
  }
  rect(c,245,45,374,748,tactical ? "#2b53854a" : gradient(c,0,45,0,793,"#fbb375","#f3975b","#f69b64"));
  rect(c,245,294,374,250,tactical ? "#36649921" : "#f382453d");
  if (!tactical) {
    rect(c,245,45,374,748,gradient(c,245,0,619,0,"#ed6a1710","#fff5cd1b","#f5770d13"));
    for (let x = 0; x < 864; x += 30) rect(c,x,0,1,838,"#2c415007");
  }
  rect(c,245,45,374,748,null,chalk,3);
  for (const x of [245,619]) { line(c,chalk,2,x,30,x,37); line(c,chalk,2,x,801,x,808); }
  for (const y of [294.3,543.7]) {
    line(c,chalk,3,245,y,619,y); c.setLineDash([6,9]);
    line(c,chalk,2.5,172,y,241,y); line(c,chalk,2.5,627,y,696,y); c.setLineDash([]);
  }
  for (const side of [-1,1]) {
    const x = 432 + side * 324;
    for (const y of [195,642]) wordmark(c,name,x,y,27,244,tactical ? "#537ba2" : "#a6f1e9",6,side*PI/2);
    logo(c,image,x,419,107,tactical ? .45 : 1,side*PI/2);
  }
  c.save(); c.shadowColor = "#041629a1"; c.shadowOffsetY = -4; c.shadowBlur = 6;
  line(c,"#132035",11,203,419,661,419); c.restore();
  line(c,chalk,5,203,419,661,419);
  for (const x of [203,661]) {
    arc(c,x,419,15,"#0b2452",INK,1); arc(c,x,419,13,null,"#73addb",1.5); arc(c,x,419,6,"#285698");
  }
  for (const x of [245,619]) {
    rect(c,x-2.5,406,5,25,WHITE,INK,1);
    for (let i = 406; i < 431; i += 10) rect(c,x-2.5,i,5,5,"#cd3d44");
  }
}

export function footballSpot(event) {
  const yard = event.yard ?? 18;
  return { yard, scrimmage:443, goal:443 - yard * 15, gainLine:443 - Math.min(yard,event.toGo ?? 3) * 15 };
}

function football(c,s,event) {
  const { tactical, image, name, chalk, brand, trim } = s;
  const { goal, scrimmage, gainLine } = footballSpot(event);
  const zone = Math.max(goal,-1600);
  if (tactical) grid(c);
  else {
    rect(c,0,0,864,838,"#19385e");
    rect(c,32,Math.max(0,zone),800,838,gradient(c,0,0,0,838,"#3c8758","#246e4b"));
    c.save(); c.beginPath(); c.rect(32,Math.max(0,zone),800,838); c.clip(); grain(c,2,19); c.restore();
  }
  if (zone > 0) {
    rect(c,32,zone-150,800,150,tactical ? "#193b5cb8" : gradient(c,0,zone-150,0,zone,mix(brand,"#28679a",.18),brand));
    c.save(); c.beginPath(); c.rect(32,zone-150,800,150); c.clip();
    for (const side of [-1,1]) for (let j = 0; j < 4; j++) {
      const x = 432 + side * (390 + 17*j);
      line(c,tactical ? "#74a0c521" : trim+"26",9,x,zone-150,x-side*85,zone);
    }
    logo(c,image,178,zone-76,111,tactical ? .52 : 1);
    wordmark(c,name,482,zone-78,54,447,tactical ? "#8baec9" : WHITE,7);
    c.restore();
  }
  for (let n = 1; n < 100; n++) {
    const y = goal + 15*n;
    if (y < 0 || y > 850) continue;
    const color = tactical ? "#5b7c99" : "#eff9ee";
    if (n % 5 === 0) line(c,color,2,32,y,832,y);
    else for (const x of [44,326,538,820]) line(c,color,1.9,x-6,y,x+6,y);
    if (n % 10 === 0) for (const x of [149,715]) {
      const yardMarker = Math.min(n,100-n);
      wordmark(c,String(yardMarker),x,y,29,54,tactical ? "#7797b3" : WHITE,9,(x<432 ? 1 : -1)*PI/2);
      if (n !== 50) {
        const direction = n < 50 ? -1 : 1;
        c.beginPath(); c.moveTo(x-6,y+40*direction); c.lineTo(x+6,y+40*direction); c.lineTo(x,y+49*direction);
        c.fillStyle = color; c.fill();
      }
    }
  }
  line(c,chalk,tactical ? 3 : 6,32,zone,832,zone);
  line(c,chalk,tactical ? 3 : 7,32,838,32,zone-150,832,zone-150,832,838);
  for (const x of [26,838]) if (!tactical) {
    arc(c,x,zone,5,"#ff8739",INK,1); arc(c,x,zone-150,5,"#ff8739",INK,1);
  }
  if (zone < 86) {
    // Midfield possessions retain the home mark outside the routes.
    logo(c,image,432,813,63,tactical ? .43 : .67);
    wordmark(c,name,432,30,24,320,tactical ? "#97bbda" : WHITE,7);
  }
  line(c,tactical ? "#4798e9" : "#1763e5",5.5,32,scrimmage,832,scrimmage);
  line(c,"#ffd65a",5.5,32,gainLine,832,gainLine);
  const down = event.down || 1;
  for (const x of [19,845]) {
    rect(c,x-9,gainLine-11,18,22,"#ffd65a",INK,1);
    rect(c,x-10,scrimmage-13,20,26,"#0d2342","#80bee9",1.4);
    wordmark(c,String(down),x,scrimmage+1,13,12,WHITE);
  }
}

export function downMarker(c,event,finished) {
  const {yard} = footballSpot(event);
  const gain = event.gain || 0, toGo = event.toGo ?? 3;
  const reset = finished && gain >= toGo, remaining = yard - (finished ? gain : 0);
  const down = reset ? 1 : (event.down || 1) + (finished ? 1 : 0);
  const distance = reset ? 10 : toGo - (finished ? gain : 0);
  const label = event.tryPoint && event.route!=="extra" ?
    (finished ? (event.gain===3 ? "TWO" : "NO GOOD") : "TRY") :
    event.play==="two" ? (finished ? (event.success ? "TWO" : "NO GOOD") : "TRY") :
    finished && ["interception","fumble"].includes(event.result) ? "TURNOVER" :
    finished && ["kick","miss","td","punt"].includes(event.result) ?
    ({kick:"GOOD",miss:"NO GOOD",td:"TD",punt:"PUNT"})[event.result] :
    down > 4 ? "ON DOWNS" : ["","1ST","2ND","3RD","4TH"][down] + " & " + (distance >= remaining ? "GOAL" : distance);
  c.beginPath(); c.moveTo(344,657); c.lineTo(432,633); c.lineTo(520,657);
  c.lineTo(520,711); c.lineTo(344,711); c.fillStyle = "#071d3acb"; c.fill();
  line(c,BLUE,3,344,657,432,633,520,657);
  wordmark(c,label,432,679,22,150,WHITE,1);
}

export function basePositions(soft) {
  const d = soft ? 211 : 182;
  return [[432+d,724-d], [432,724-2*d], [432-d,724-d], [432,731]];
}

function diamond(c,s,soft) {
  const { tactical, chalk, image, brand, trim } = s;
  ribbon(c,s); c.save(); c.beginPath(); c.rect(12,56,840,770); c.clip();
  if (tactical) grid(c);
  else {
    rect(c,12,56,840,770,gradient(c,0,56,0,826,soft ? "#2d8357" : "#24774a",soft ? "#1e6c4b" : "#125d43"));
    if (soft) {
      for (let x = 74; x < 852; x += 110) rect(c,x,56,55,770,"#d0df8322");
    } else {
      for (const sign of [-1,1]) for (let x = -924; x < 1770; x += 156)
        line(c,"#a0dc7619",55,x,0,x+sign*838,838);
    }
    grain(c,1.85,21);
  }
  const bases = basePositions(soft), d = bases[0][0]-432;
  const mound = soft ? 514 : 556;
  const soil = tactical ? "#214669a3" : gradient(c,0,270,0,800,soft ? "#d88f5c" : "#d49665",soft ? "#bf7044" : "#c07a4d");
  c.save();
  if (!soft) {
    // Clip the dirt to preserve the rounded grass core in a baseball infield.
    c.beginPath();
    c.rect(0,0,864,838); c.moveTo(418,399);
    c.quadraticCurveTo(432,385,446,399); c.lineTo(580,533);
    c.quadraticCurveTo(592,546,580,559); c.lineTo(446,693); c.quadraticCurveTo(432,706,418,693);
    c.lineTo(284,559); c.quadraticCurveTo(272,546,284,533); c.closePath();
    c.clip("evenodd");
  }
  c.beginPath(); c.moveTo(432,752);
  c.lineTo(432-d-82,724-d-57);
  c.bezierCurveTo(432-d-60,soft ? 322 : 381,310,soft ? 212 : 282,432,soft ? 212 : 282);
  c.bezierCurveTo(554,soft ? 212 : 282,432+d+60,soft ? 322 : 381,432+d+82,724-d-57);
  c.closePath();
  for (const [x,y,r] of [[426-d,730-d,32],[438+d,730-d,32],[432,731,57]]) {
    c.moveTo(x+r,y); c.arc(x,y,r,0,2*PI);
  }
  c.fillStyle = soil;
  c.fill(); c.clip();
  if (!tactical) {
    grain(c,1.65,22);
    for (let d = 0; d < 105; d += 3) arc(c,432,soft ? 513 : 555,(soft ? 301 : 273)-d,null,d%2 ? "#76382013" : "#fee7c519",.85,PI*1.13,PI*1.87);
  }
  c.restore();
  if (soft) arc(c,432,mound,41,null,chalk,2.8);
  else {
    arc(c,432,mound,32,tactical ? "#1d3f60" : "#d49257");
    if (!tactical) arc(c,432,mound,23,"#c27648");
  }
  rect(c,423,mound-2,18,4,tactical ? "#a9cee7" : "#fff5da");
  for (const sign of [-1,1]) {
    line(c,chalk,3.4,432+sign*35,697,432+sign*420,312);
    const x = 432+sign*(d+64), y = 763-d;
    line(c,chalk,2.4,x+sign*14,y+14,x,y,x-sign*55,y+55,x-sign*41,y+69);
    rect(c,432+sign*11,712,sign*18,38,null,chalk,2.3);
    arc(c,432+sign*301,708,47,tactical ? "#113253" : brand,chalk,2);
    arc(c,432+sign*301,708,43,null,tactical ? "#3a5376" : trim,1.4);
    logo(c,image,432+sign*301,709,74,tactical ? .55 : 1);
  }
  line(c,chalk,2,537,651,432+d+13,724-d+19);
  for (const [x,y] of bases.slice(0,3)) {
    c.save(); c.translate(x,y); c.rotate(PI/4); c.shadowColor = "#361808bd"; c.shadowOffsetY = -2; c.shadowBlur = 4;
    rect(c,-8.5,-8.5,17,17,tactical ? "#bdd6ed" : "#fffaf2",tactical ? "#7799b6" : "#85583b",.7); c.restore();
  }
  c.beginPath(); c.moveTo(423,722); c.lineTo(441,722); c.lineTo(441,731); c.lineTo(432,739); c.lineTo(423,731);
  c.fillStyle = tactical ? "#bfd7ed" : WHITE; c.fill(); c.restore();
}

export function paintSurface(c, family, team, image, event, tactical) {
  const brand = mix(team.primaryColor, "#051432",.26), trim = mix(team.secondaryColor,BLUE,.4);
  const s = {tactical,brand,trim,ink:INK,image,name:team.nickname || team.name,
    chalk:tactical ? "#84a3bf" : "#f5fff8",
    border:gradient(c,0,0,0,838,mix(brand,"#315a99",.2),mix(brand,"#000d1e",.29))};
  rect(c,0,0,864,838,tactical ? "#132841" : s.border);
  if (family === "basketball") basketball(c,s);
  else if (family === "soccer") soccer(c,s);
  else if (family === "volleyball") volleyball(c,s);
  else if (family === "football") football(c,s,event);
  else diamond(c,s,family==="softball");
}
