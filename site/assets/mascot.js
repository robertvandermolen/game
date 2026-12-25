// Team creation only. Measurements are in the original 560-unit drawing space.
// Each entry is [atlas x, y, width, height, displayed height, horizontal offset].
import { sportFamily } from "./catalog.js?v=20261221-week2";
import { athleticGlyph } from "./athletic-type.js?v=20261225-mascots";
import { contrastRatio } from "./branding.js?v=20261221-week2";

const heads = {
  foxes:     [51, 29, 302, 325, 295, -5],
  comets:    [407, 52, 278, 282, 280, 5],
  summit:    [725, 54, 341, 288, 269, 0],
  tempest:   [1096, 32, 308, 320, 288, 0],
  wings:     [40, 401, 294, 290, 274, -8],
  breakers:  [382, 390, 322, 301, 281, -5],
  royals:    [730, 370, 323, 339, 297, 0],
  pilots:    [1091, 389, 323, 316, 287, 0],
  mustangs:  [42, 735, 296, 333, 307, 2],
  anchors:   [407, 733, 276, 328, 298, 0],
  guardians: [758, 734, 254, 329, 305, -4],
  inferno:   [1125, 730, 265, 333, 302, 0],
};

const paper = "#FFFFFF", night = "#041327";
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const lum = hex => rgb(hex).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
function mix(a, b, t) {
  const end = rgb(b);
  return "#" + rgb(a).map((v, i) => Math.round(v + (end[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

function tones(p, b) {
  const ink = mix(night, p, .11);
  let mid = lum(p) < 102 ? mix(p, paper, .075) : mix(p, night, clamp((lum(p) - 85) / 160, .22, .6));
  let light = lum(b) < 139 ? mix(b, paper, clamp((160 - lum(b)) / 210, .10, .60)) : b;
  // Separate the inks even when both swatches are near black or near white.
  if (lum(mid) - lum(ink) < 28) mid = mix(mid, paper, (28 + lum(ink) - lum(mid)) / (255 - lum(mid)));
  if (lum(light) - lum(mid) < 42) light = mix(light, paper, (42 + lum(mid) - lum(light)) / (255 - lum(light)));
  return [ink, mid, light];
}

// Preserve the original alpha, white highlights and dark linework. Compute
// the ramp once per pair of colors, never in the animation loop.
function colorRamp(p, b) {
  const [ink, mid, light] = tones(p, b);
  const anchors = [
    [0, night], [27, ink], [45, mix(ink, mid, .3)], [79, mid],
    [102, mix(mid, light, .14)], [156, light], [181, mix(light, paper, .10)],
    [224, mix("#E7EFFA", paper, .35)], [246, paper], [255, paper],
  ];
  const ramp = [];
  for (let i = 1; i < anchors.length; i++) {
    const [lo, start] = anchors[i - 1], [hi, end] = anchors[i];
    const from = rgb(start), to = rgb(end);
    for (let value = lo; value <= hi; value++) {
      ramp[value] = from.map((v, j) => Math.round(v + (to[j] - v) * (value - lo) / (hi - lo)));
    }
  }
  return ramp;
}

function headLayers(atlas, surface) {
  const cache = new Map();
  return function layer(id, p, b) {
    const key = id + p + b;
    if (cache.has(key)) return cache.get(key);
    const [x, y, w, h] = heads[id];
    const pad = 5, width = w + 2 * pad, height = h + 2 * pad;
    const canvas = surface(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(atlas, x - pad, y - pad, width, height, 0, 0, width, height);
    const image = ctx.getImageData(0, 0, width, height), pixels = image.data;
    const ramp = colorRamp(p, b);
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      const level = Math.round(pixels[i] * .26 + pixels[i + 1] * .60 + pixels[i + 2] * .14);
      const color = ramp[level];
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
    }
    ctx.putImageData(image, 0, 0);
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    cache.set(key, canvas);
    return canvas;
  };
}

// Only fixed uniform geometry, catalog crest paths and athletic glyphs enter this cache.
const paths = new Map();
function shape(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
}
function trace(c, d, fill, edge, width = 1, rule = "nonzero") {
  const path = shape(d);
  if (fill) { c.fillStyle = fill; c.fill(path, rule); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(path); }
}
function patch(c, logoPaths, x, y) {
  c.save();
  c.translate(x - 20, y - 20);
  c.scale(.4, .4);
  for (const { fill, d } of logoPaths) trace(c, d, fill, null, 0, "evenodd");
  c.restore();
}

function varsity(c, text, cx, y, maxWidth, height, fill, border, stroke, arch = 0, spacing = 2, expand = 1) {
  const letters = Array.from(text);
  const measure = letters.length * (20 + spacing) - spacing;
  const width = Math.min(maxWidth, measure * height / 32 * expand);
  // Keep scripts that require joining or combining marks together for shaping.
  if (/[^A-Z0-9 .'’&-]/u.test(text)) {
    c.save();
    c.font = 'bold ' + height + 'px Arial, sans-serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = fill;
    c.fillText(text, cx, y + height / 2, maxWidth);
    c.restore();
    return;
  }
  letters.forEach((letter, i) => {
    if (letter === " ") return;
    const x = (i - (letters.length - 1) / 2) * (20 + spacing);
    c.save();
    c.translate(cx + x * width / measure, y + arch * (2 * x / measure) ** 2);
    c.scale(width / measure, height / 32);
    c.transform(1, 8 * arch * x / measure ** 2 * 32 / height, 0, 1, 0, 0);
    c.translate(-10, 0);
    const d = athleticGlyph(letter);
    if (d) {
      trace(c, d, null, border, stroke);
      trace(c, d, fill, null, 0, "evenodd");
    } else {
      c.font = "bold 30px Arial";
      c.fillStyle = fill;
      c.textAlign = "center";
      c.fillText(letter, 10, 28, 20);
    }
    c.restore();
  });
}

const segmenter = typeof Intl.Segmenter === "function" && new Intl.Segmenter();
export function jerseyLines(name) {
  const text = name.trim().replace(/\s+/gu, " ").normalize("NFC").toUpperCase();
  const letters = segmenter ? Array.from(segmenter.segment(text), item => item.segment) : Array.from(text);
  if (letters.length <= 15) return [text];
  // Split very long names at a nearby word boundary when possible.
  const middle = Math.ceil(letters.length / 2);
  let split = middle;
  for (let n = 0; n <= 3; n++) {
    const gap = [middle - n, middle + n].find(i => letters[i] === " " || letters[i - 1] === "-");
    if (gap !== undefined) { split = gap; break; }
  }
  return [letters.slice(0, split).join("").trimEnd(), letters.slice(split).join("").trimStart()];
}

function lettering(c, lines, label, edge, numberColor, numberEdge) {
  if (lines.length === 1) {
    varsity(c, lines[0], 280, 352, 247, 34, label, edge, 3, 10, 2.15, 1.25);
    varsity(c, "40", 280, 407, 138, 99, numberColor, numberEdge, 1.4, 0, 5.4);
  } else {
    lines.forEach((line, i) => varsity(c, line, 280, 346 + i * 31, 254, 25, label, edge, 2, 4, 3.5, 1.25));
    varsity(c, "40", 280, 416, 138, 90, numberColor, numberEdge, 1.4, 0, 5.4);
  }
}

// Mirror one side of each approved sleeve and shoulder about the center seam.
function torso(c, { primaryColor: p, secondaryColor: b, logoPaths }, sport, lines) {
  const bb = sport === "basketball", fb = sport === "football";
  const ball = sport === "baseball" || sport === "softball";
  const vb = sport === "volleyball", soc = sport === "soccer";
  const [, fur, accent] = tones(p, b);
  const ink = night, edge = mix(p, night, .54), shade = mix(p, night, .32);
  const bright = mix(p, paper, .135);
  const label = contrastRatio(p, paper) >= contrastRatio(p, night) ? paper : night;
  const distinct = Math.abs(lum(p) - lum(b)) >= 40 && contrastRatio(p, b) >= 1.65;
  const piping = distinct ? b : contrastRatio(p, accent) > 1.6 ? accent : mix(b, label, .55);

  c.save();
  c.lineJoin = "round";
  c.lineCap = "round";
  const path = (...args) => trace(c, ...args);
  function both(fn) {
    c.save();
    fn();
    c.translate(560, 0);
    c.scale(-1, 1);
    fn();
    c.restore();
  }
  const outer = fb ? 'M280 197L216 208L202 225L108 236Q64 242 44 285L16 366L41 396L33 451L77 486L119 501L128 523L216 553L280 568L344 553L432 523L441 501L483 486L527 451L519 396L544 366L516 285Q496 242 452 236L358 225L344 208Z' :
    'M280 194L222 209L206 226L151 244L112 256Q70 270 56 319L37 395L43 405L30 448L61 474L120 501L128 521Q190 550 280 568Q370 550 432 521L440 501L499 474L530 448L517 405L523 395L504 319Q490 270 448 256L409 244L354 226L338 209Z';
  c.save();
  c.clip(shape(outer));
  path(outer, p);
  // Underlying shoulders and arms.
  both(() => {
    path('M-12 254L123 245Q105 324 171 373L144 555H-12Z', ink);
    path('M27 265L130 247Q115 326 137 370L127 502L42 463L13 432Z', fur);
    path('M58 369L83 425L99 404L119 482L44 452Z', mix(fur, ink, .65));
    path('M44 414L58 317Q65 281 115 267L108 284Q85 292 76 323L57 391Z', accent);
    path('M36 451L126 484L134 526L36 476Z', ink);
    path('M41 428L59 453L104 472L61 464Z', mix(fur, paper, .18));
  });
  // Torso tapered through the waist.
  const front = 'M130 229L213 203L345 203L430 229L437 353L440 392L426 464L444 572H123L134 464L120 392L123 353Z';
  path(front, p, ink, 7);
  both(() => {
    path('M119 286Q133 341 174 384L155 380L194 429L162 416L186 487L168 471L196 553L108 536Z', shade);
    path('M117 348L161 413L148 409L168 450L154 449L166 538L125 511Z', edge);
    path('M128 412L144 449L144 464L153 470L157 501L171 538L137 524Z', piping);
    path('M160 252L218 232L202 247L160 269L184 269L144 294Z', bright);
    path('M171 531L226 543L193 529L245 538L280 561L195 554Z', edge);
  });
  if (!bb) {
    both(() => {
      const sleeve = fb ? 'M196 208Q185 259 156 287L136 344L142 409L61 419L21 403L4 357L42 234Z' : 'M186 212Q170 251 156 277L134 312L141 392L98 415L30 401L24 336L60 250Z';
      path(sleeve, p, ink, 7);
      c.save();
      c.clip(shape(sleeve));
      if (soc || vb || fb) path('M3 211H213L149 299L107 329L54 388L8 400Z', vb ? piping : fb ? shade : mix(p, b, .19));
      path('M102 255L167 234L151 250L94 277L76 294L53 354L46 348L46 252Z', soc || vb ? mix(b, paper, .18) : bright);
      path('M120 282Q106 341 117 372L89 350L102 386L75 367L63 427L145 432L155 306Z', shade);
      if (vb) path('M169 235L121 294L61 343L115 282L126 251Z', paper);
      if (soc) path('M66 283L171 236L161 256L76 295Z', piping);
      path('M23 382L110 360L146 345L153 423L40 433Z', edge);
      const d = fb ? 'M24 345L89 333L139 323' : 'M32 366L95 353L137 339';
      path(d, null, piping, fb ? 17 : 11);
      c.translate(0, fb ? 18 : 12);
      path(d, null, label, fb ? 6 : 3.8);
      c.restore();
      path('M114 315L124 367L149 410L141 392L134 348Z', ink);
    });
    if (fb) {
      for (const side of [-1, 1]) {
        c.save();
        c.translate(280 + 186 * side, 282);
        c.rotate(.19 * side);
        varsity(c, "40", 0, -13, 52, 31, paper, edge, 3);
        c.restore();
      }
    }
  } else {
    both(() => {
      path('M123 247Q112 340 152 387L127 483L84 460L53 454L47 416L51 366L65 311L86 273Z', fur);
      path('M69 379L71 348Q85 296 107 286L96 321L105 309L94 351L108 341L82 408L75 384L61 417Z', mix(fur, paper, .14));
      path('M42 422L59 350L72 301L96 274L121 261L116 277Q83 288 73 338L65 392Z', accent);
      path('M59 451L84 395L89 405L101 355L112 387L114 370L135 429L125 487Z', mix(fur, ink, .44));
      path('M133 234Q116 323 159 378L133 457L122 393Q100 302 119 238Z', ink);
      path('M141 237Q126 327 165 375', null, piping, 15);
      path('M152 240Q137 326 174 370', null, label, 4);
    });
  }
  if (ball) {
    if (sport === "baseball") {
      c.save();
      c.clip(shape(front));
      const stripe = mix(p, paper, .23);
      for (let x = 156; x <= 404; x += 18) path(`M${x} 225L${x + (x - 280) * .08} 577`, null, stripe, 2);
      c.restore();
    }
    path('M280 297V554', null, edge, 14);
    path('M280 297V554', null, piping, 7);
    for (const y of [338, 403, 462, 520, 546]) {
      c.beginPath();
      c.arc(280, y, 3, 0, 2 * Math.PI);
      c.fillStyle = label;
      c.fill();
    }
  }
  // Chest shadows, v-neck, trim and lettering.
  path('M139 503Q280 573 421 503L426 540L280 586L134 541Z', shade);
  path('M124 509Q280 586 436 509', null, piping, 12);
  path('M124 498Q280 577 436 498', null, label, 3);
  path('M187 224Q196 290 280 335Q364 290 373 224L352 197H213Z', ink);
  path('M193 214Q210 286 280 322Q350 286 367 214', null, piping, 12);
  path('M184 222Q195 290 280 336Q365 290 376 222', null, label, 4);
  path('M223 207Q207 263 280 307Q353 263 337 207Z', fur);
  path('M207 200L208 244L280 305L345 244L355 200Z', ink);
  if (!ball) {
    path('M184 358L208 334L241 337L215 342Z', bright);
    path('M376 358L352 334L319 337L345 342Z', bright);
  }
  lettering(c, lines, label, edge, distinct ? b : label, label);
  patch(c, logoPaths, bb ? 381 : 393, 313);
  c.restore();
  path(outer, null, ink, 10);
  path(outer, null, mix(b, paper, .55), 2);
  c.restore();
}

// Milliseconds, head nod and shoulder movement, with smoothstep between poses.
const gesture = [[0, 0, 0], [110, -.18, .5], [290, 1, -.8], [490, -.12, .3], [690, 0, 0]];
const duration = gesture[gesture.length - 1][0];
export function poseAt(ms) {
  if (ms <= 0 || ms >= duration) return [0, 0];
  const i = gesture.findIndex(([time]) => time >= ms);
  if (gesture[i][0] === ms) return gesture[i].slice(1);
  const [a, head, shoulders] = gesture[i - 1];
  const [b, nextHead, nextShoulders] = gesture[i];
  const t = (ms - a) / (b - a), smooth = t * t * (3 - 2 * t);
  return [head + (nextHead - head) * smooth, shoulders + (nextShoulders - shoulders) * smooth];
}

export function createMascotRenderer(atlas, createSurface) {
  const headLayer = headLayers(atlas, createSurface);
  return function draw(c, team, elapsed = duration) {
    const { logoId, primaryColor, secondaryColor, nickname, sport } = team;
    const texture = headLayer(logoId, primaryColor, secondaryColor);
    const [, , , h, displayHeight, dx] = heads[logoId];
    const height = displayHeight * texture.height / h, width = height * texture.width / texture.height;
    const [nod, pose] = poseAt(elapsed);
    const lines = jerseyLines(nickname);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.save();
    c.scale(c.canvas.width / 560, c.canvas.height / 620);
    c.translate(0, 26); // Extra clearance above the ears and below the hem.
    c.translate(0, 568);
    c.scale(1, 1 + pose * .009);
    c.translate(0, -568);
    torso(c, team, sportFamily(sport), lines);
    c.translate(280 + dx, 258 + 9 * nod);
    c.rotate(.07 * nod);
    c.drawImage(texture, -width / 2, 38 - height, width, height);
    c.restore();
  };
}

// Keep the crest's three inks distinct on the preview, including a white-on-white kit.
// This does not alter the swatches saved with the team or the logo used elsewhere.
export function previewColors({ primaryColor, secondaryColor }) {
  if (contrastRatio(primaryColor, paper) < 2) primaryColor = mix(primaryColor, night, .55);
  if (contrastRatio(primaryColor, secondaryColor) < 1.8 || contrastRatio(secondaryColor, "#102D4A") < 1.5) {
    secondaryColor = mix(secondaryColor, paper, .65);
    if (contrastRatio(primaryColor, secondaryColor) < 1.8) primaryColor = mix(primaryColor, night, .5);
  }
  return { primaryColor, secondaryColor };
}

function surface(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function mountMascot(canvas, atlas, onError) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !atlas.naturalWidth) throw new Error("Mascot artwork unavailable");
  const resolution = window.devicePixelRatio > 1 ? 2 : 1.5;
  canvas.width = 560 * resolution;
  canvas.height = 620 * resolution;
  const draw = createMascotRenderer(atlas, surface);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let team, frame, started;

  function paint(now) {
    if (!canvas.isConnected) return;
    const elapsed = motion.matches || started == null ? duration : now - started;
    try {
      draw(ctx, team, elapsed);
    } catch {
      onError();
      return;
    }
    if (elapsed < duration) frame = requestAnimationFrame(paint);
    else started = null;
  }
  return function update(next) {
    if (team && next.logoId !== team.logoId) started = performance.now();
    if (frame !== undefined) cancelAnimationFrame(frame);
    team = next;
    paint(performance.now());
  };
}
