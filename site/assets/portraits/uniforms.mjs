// Draw at proof resolution and downsample to the native 300px cloth mask.
// The caller combines only the masked fabric with the fitted photo.
const W = 300, scale = 4, navy = '#0a214a', white = '#ffffff';
const boldFont = '900 100px "Arial Black", Arial, sans-serif';
const kitFont = '700 100px SM400Kit, sans-serif';

function stroke(g, path, color, width, dy = 0, dx = 0) {
  g.save();
  g.translate(dx, dy);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(new Path2D(path));
  g.restore();
}

function fill(g, path, color) {
  g.fillStyle = color;
  g.fill(new Path2D(path));
}

function dot(g, x, y, radius, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fill();
}
const mix = (a, b, t) => a + (b - a) * t;

function blend(a, b, fraction) {
  const channels = hex => hex.slice(1).match(/../g).map(x => parseInt(x, 16));
  const end = channels(b);
  return '#' + channels(a).map((v, i) => Math.round(mix(v, end[i], fraction)).toString(16).padStart(2, '0')).join('');
}
// Stitch the 10px center stripe over the lettering, then add 7.2px buttons.

function placket(g, t, sx, cy, start, H) {
  const { primary: main, secondary: trim } = t;
  const line = 'M ' + sx(start) + ' ' + start + ' L ' + sx(H + 2) + ' ' + (H + 2);
  const width = 10, half = width / 2;
  stroke(g, line, 'rgba(6,16,32,.27)', width + 2.45, .65, .18);
  stroke(g, line, main, width + 1.25);
  stroke(g, line, trim, width);
  stroke(g, line, 'rgba(255,255,255,.41)', .62, 0, -half + .39);
  stroke(g, line, 'rgba(1,13,37,.36)', .8, 0, half - .4);
  stroke(g, line, 'rgba(0,13,33,.23)', .66, 0, .28);
  stroke(g, line, 'rgba(255,255,255,.19)', .50, 0, -.33);
  g.setLineDash([1.45, 1.03]);
  for (const side of [-1, 1])
    stroke(g, line, t.light ? 'rgba(205,229,248,.42)' : 'rgba(10,43,90,.46)', .53, 0, side * (half - 1.45));
  g.setLineDash([]);
  for (let y = cy + 17; y <= H - 5; y += 37) {
    const x = sx(y);
    dot(g, x + .39, y + 1.245, 4.26, 'rgba(0,10,28,.46)');
    dot(g, x, y, 3.6, t.light ? '#c9d3e2' : '#91a6c6');
    dot(g, x - .375, y - .42, 3.075, t.light ? '#fafafa' : '#e7eef8');
    dot(g, x - 1.11, y - .075, .72, '#28354e');
    dot(g, x + .735, y + .12, .72, '#28354e');
  }
}

function nameLines(name) {
  const chars = Array.from(name.trim().toUpperCase().replace(/\s+/g, ' '));
  if (chars.length <= 11)
    return [chars.join('')];
  const mid = Math.floor(chars.length / 2);
  const breaks = chars.map((c, i) => c === ' ' ? i : -1).filter(i => Math.abs(i - mid) <= chars.length / 4);
  const cut = breaks.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? mid;
  return [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()];
}
// Athletic block numerals and capitals, with cut corners.
const marks = {
  R: 'M0 0H42L51 9V42L42 51L54 80H36L24 52H16V80H0Z M16 14V38H32L35 35V17L32 14Z',
  I: 'M0 0H32V13H24V67H32V80H0V67H8V13H0Z',
  V: 'M0 0H17L28 57L39 0H56L38 80H18Z',
  E: 'M0 0H47V14H16V33H42V47H16V66H47V80H0Z',
  M: 'M0 0H20L31 42L42 0H62V80H47V33L36 66H26L15 33V80H0Z',
  U: 'M0 0H16V62L20 66H33L37 62V0H53V70L43 80H10L0 70Z',
  S: 'M10 0H42L52 10V25H36V17L33 14H19L16 17V28L20 32H42L52 42V70L42 80H10L0 70V55H16V63L19 66H33L36 63V50L32 46H10L0 36V10Z',
  T: 'M0 0H52V14H34V80H18V14H0Z',
  A: 'M0 80L17 0H40L57 80H40L37 63H20L17 80Z M22 49H35L28.5 15Z',
  N: 'M0 0H16L38 48V0H54V80H38L16 32V80H0Z',
  G: 'M10 0H44L54 10V25H38V18L34 14H20L16 18V62L20 66H34L38 62V49H28V35H54V70L44 80H10L0 70V10Z',
  '8': 'M11 0H44L55 11V32L47 40L55 48V69L44 80H11L0 69V48L8 40L0 32V11Z M17 16V30L20 33H35L38 30V16L35 13H20Z M17 50V64L20 67H35L38 64V50L35 47H20Z',
  '1': 'M0 10L14 0H30V67H42V80H0V67H13V19L0 26Z',
  '2': 'M0 11L11 0H44L55 11V34L17 61V66H55V80H0V54L38 27V17L35 14H20L17 17V26H0Z',
  B: 'M0 0H43L53 10V33L46 40L54 48V70L44 80H0Z M16 14V33H34L37 30V17L34 14Z M16 47V66H35L38 63V50L35 47Z',
  C: 'M10 0H42L52 10V27H36V17L33 14H19L16 17V63L19 66H33L36 63V53H52V70L42 80H10L0 70V10Z',
  D: 'M0 0H41L54 13V67L41 80H0Z M16 14V66H33L38 61V19L33 14Z',
  F: 'M0 0H47V14H16V33H42V47H16V80H0Z',
  H: 'M0 0H16V32H38V0H54V80H38V47H16V80H0Z',
  J: 'M18 0H50V70L40 80H10L0 70V51H16V63L19 66H31L34 63V14H18Z',
  K: 'M0 0H16V32L36 0H54L30 37L55 80H36L19 49L16 54V80H0Z',
  L: 'M0 0H16V66H47V80H0Z',
  O: 'M10 0H44L54 10V70L44 80H10L0 70V10Z M16 17V63L19 66H35L38 63V17L35 14H19Z',
  P: 'M0 0H42L52 10V42L42 52H16V80H0Z M16 14V38H33L36 35V17L33 14Z',
  Q: 'M10 0H44L54 10V65L61 75L49 80L45 75L40 80H10L0 70V10Z M16 17V63L19 66H33L26 55L37 49L38 51V17L35 14H19Z',
  W: 'M0 0H16L23 50L31 0H45L53 50L60 0H76L63 80H45L38 38L31 80H13Z',
  X: 'M0 0H18L28 23L38 0H56L37 39L57 80H39L28 55L17 80H0L19 39Z',
  Y: 'M0 0H17L28 32L39 0H56L36 49V80H20V49Z',
  Z: 'M0 0H51V13L18 66H51V80H0V67L33 14H0Z',
  '0': 'M11 0H44L55 11V69L44 80H11L0 69V11Z M17 17V63L20 66H35L38 63V17L35 14H20Z',
  '3': 'M0 11L11 0H44L55 11V32L47 40L55 48V69L44 80H11L0 69V54H17V63L20 66H35L38 63V50L35 47H21V33H35L38 30V17L35 14H20L17 17V26H0Z',
  '4': 'M0 45L25 0H47V45H55V59H47V80H30V59H0Z M15 45H30V18Z',
  '5': 'M0 0H54V14H17V31H44L55 42V69L44 80H11L0 69V55H17V63L20 66H35L38 63V48L35 45H0Z',
  '6': 'M11 0H44L55 11V24H38V17L35 14H20L17 17V33H44L55 44V69L44 80H11L0 69V11Z M17 47V63L20 66H35L38 63V50L35 47Z',
  '7': 'M0 0H55V15L29 80H11L38 14H16V26H0Z',
  '9': 'M11 0H44L55 11V69L44 80H11L0 69V56H17V63L20 66H35L38 63V47H11L0 36V11Z M17 17V30L20 33H38V17L35 14H20Z'
};
const widths = { A: 57, B: 54, C: 52, D: 54, E: 47, F: 47, G: 54, H: 54, I: 32, J: 50, K: 55, L: 47,
  M: 62, N: 54, O: 54, P: 52, Q: 61, R: 54, S: 52, T: 52, U: 53, V: 56, W: 76, X: 57, Y: 56, Z: 51,
  ' ': 22, 0: 55, 1: 42, 2: 55, 3: 55, 4: 55, 5: 55, 6: 55, 7: 55, 8: 55, 9: 55 };

function block(g, text, x, top, w, h, arc, ink, edge, outer) {
  const letters = Array.from(text);
  if (letters.some(c => c !== ' ' && !marks[c]))
    return type(g, kitFont, text, x, top + h, w, h, ink, edge, outer);
  const space = letters.length > 5 ? 12 : 13;
  // Leave space for the button band on condensed, multi-line lettering.
  const gap = letters.length > 9 ? 11 : 0;
  const total = letters.reduce((a, c) => a + widths[c] + space, 0) - space;
  const inner = w - gap;
  for (let pass = 0; pass < 3; pass++) {
    let u = 0;
    for (const c of letters) {
      if (c === ' ') {
        u += widths[c] + space;
        continue;
      }
      const offset = (u + widths[c] / 2) / total - .5;
      g.save();
      g.translate(x + offset * inner + (offset >= 0 ? 1 : -1) * gap / 2, top + 4 * arc * offset * offset + h / 2);
      g.rotate(Math.atan(8 * arc * offset / w) * .7);
      g.scale(inner / total, h / 80);
      g.translate(-widths[c] / 2, -40);
      const p = new Path2D(marks[c]);
      g.lineJoin = 'round';
      if (pass < 2) {
        g.lineWidth = pass === 0 ? 10 : 6;
        g.strokeStyle = pass === 0 ? outer : edge;
        g.stroke(p);
      } else {
        g.fillStyle = ink;
        g.fill(p, 'evenodd');
      }
      g.restore();
      u += widths[c] + space;
    }
  }
}

function type(g, font, txt, x, base, width, height, ink, edge, outer, angle = 0, st = 3) {
  g.save();
  g.font = font;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const m = g.measureText(txt);
  const left = -m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight;
  g.translate(x, base);
  g.rotate(angle);
  g.scale(width / Math.max(1, right - left), height / (m.actualBoundingBoxAscent || 75));
  g.lineJoin = 'round';
  g.lineWidth = st * 1.9;
  g.strokeStyle = outer;
  g.strokeText(txt, -(right + left) * .5, 0);
  g.lineWidth = st;
  g.strokeStyle = edge;
  g.strokeText(txt, -(right + left) * .5, 0);
  g.fillStyle = ink;
  g.fillText(txt, -(right + left) * .5, 0);
  g.restore();
}

function varsity(g, t, shape) {
  const fit = shape.fit;
  const { primary: main, secondary: trim, lettering: ink } = t;
  const [cx, cy, l, lt, r, rt, a, b, c, d, x, y, j, v, m, z, w, q, h, n] = fit;
  const H = shape.h;
  const sx = yy => cx + (yy - cy) * (.65 * ((m + n) / 2 - cx)) / (H + 2 - cy);
  const seams = [
    'M ' + (a + 11) + ' ' + (b - 13) + ' Q ' + (j + 17) + ' ' + Math.round(b + (v - b) * .252) + ' ' + (j - 1) + ' ' + (v + 7),
    'M ' + (c - 18) + ' ' + (d - 17) + ' Q ' + (q - 31) + ' ' + Math.round(d + (h - d) * .275) + ' ' + (q + 1) + ' ' + (h + 3)
  ];
  g.fillStyle = main;
  g.fillRect(0, 0, W, H);
  for (const p of seams) {
    stroke(g, p, 'rgba(3,13,33,.23)', 1.6);
    stroke(g, p, 'rgba(255,255,255,.20)', .7, 0, 1);
  }
  for (const [i, edge] of [shape.edgeL, shape.edgeR].entries()) {
    const dx = i ? -.18 : .13;
    const band = (y, w, color) => stroke(g, edge, color, w, -y, y * dx);
    band(5, 11, trim);
    band(13.5, 4, ink);
    band(20.5, 3, trim);
    band(1, 1.5, 'rgba(0,10,45,.36)');
    band(2.3, .7, 'rgba(255,255,255,.54)');
  }
  stroke(g, shape.collar, 'rgba(7,20,48,.37)', 16);
  stroke(g, shape.collar, trim, 14.1);
  stroke(g, shape.collar, t.light ? white : main, 5.2);
  const names = nameLines(t.name), num = t.number;
  const border = t.light ? '#ffffff' : trim, outer = t.light ? navy : '#071d46';
  const available = H - cy, factor = Math.min(1, available / 194);
  const nameTop = cy + Math.round(34 * available / 207);
  const numTop = cy + Math.round(111 * available / 207);
  const labelWidth = Math.min(166, q - j + 4, 2 * (Math.min(cx, 300 - cx) - 47));
  const stacked = names.length > 1;
  names.forEach((line, i) => {
    const top = nameTop + i * 29 * factor, x = Math.round(sx(top + (stacked ? 11 : 26)) + 1.5);
    const height = Math.round((stacked ? 22 : line.length > 6 ? 33 : 38) * factor);
    block(g, line, x, top, Math.min(labelWidth, line.length * 41), height, Math.round((stacked ? 6 : 17) * factor), ink, border, outer);
  });
  const single = num.length === 1;
  const numCenter = Math.round(sx(numTop + 30) + (single ? 30 : 1.5));
  block(g, num, numCenter, numTop, Math.round((single ? 38 : 82) * factor), Math.round(62 * factor), 0, ink, border, outer);
  placket(g, t, sx, cy, cy + 4.25, H);
}

function pinstripe(g, t, shape) {
  const fit = shape.fit, H = shape.h;
  const { primary: main, secondary: trim, lettering: ink } = t;
  const [cx, cy, l, lt, r, rt, x, y, j, v, m, z, w, q, h, n] = fit;
  const drift = Math.max(-10, Math.min(10, ((m + n) * .5 - cx) * .65));
  const sx = yy => cx + drift * (yy - cy) / (H - cy);
  g.fillStyle = main;
  g.fillRect(0, 0, W, H);
  const stripes = blend(main, trim, t.light ? .48 : .53);
  const xpos = (i, yy) => sx(yy) + i * (13.5 + (yy - cy) * .006);
  for (let i = -13; i <= 13; i++) {
    if (i === 0)
      continue;
    const p = 'M ' + xpos(i, 110) + ' 110 Q ' + (xpos(i, 245) - i * .19) + ' 245 ' + xpos(i, 383) + ' 383';
    stroke(g, p, stripes, 1.1);
  }
  const sleeve = (left) => {
    let a = left ? l : r, b = left ? lt : rt, k = left ? j : q, o = left ? v : h, s = left ? -1 : 1;
    let end = k + s * 1, side = left ? -24 : 324;
    const p = 'M ' + (a + s * 7) + ' ' + (b - 6) + ' C ' + (a + s * 42) + ' ' + (b + 19) + ' ' + (k + s * 14) + ' ' + mix(b, o, .50) + ' ' + (k + s * 10) + ' ' + mix(b, o, .69) + ' Q ' + (k + s * 8) + ' ' + mix(b, o, .88) + ' ' + end + ' ' + (o + 1);
    fill(g, p + ' L ' + side + ' ' + (o + 50) + ' L ' + side + ' 99 Z', trim);
    stroke(g, p, blend(trim, navy, .26), 4.6);
    stroke(g, p, main, 2.1);
    g.save();
    g.clip(new Path2D(p + ' L ' + side + ' ' + (o + 50) + ' L ' + side + ' 99 Z'));
    const edge = left ? shape.edgeL.replace(/^M [^Q]+Q/, "M " + (x - 5) + " " + (y - 1) + " Q") : shape.edgeR.replace(/^M [^Q]+Q/, "M " + (z + 5) + " " + (w - 1) + " Q");
    const band = (y, w, color) => stroke(g, edge, color, w, -y, y * (left ? .12 : -.12));
    band(8, 5.5, main);
    band(15.3, 2.5, main);
    band(1, 1.5, 'rgba(0,10,45,.36)');
    band(2.3, .7, 'rgba(255,255,255,.54)');
    g.restore();
  };
  sleeve(true);
  sleeve(false);
  stroke(g, shape.collar, 'rgba(7,20,48,.37)', 16);
  stroke(g, shape.collar, trim, 14.1);
  stroke(g, shape.collar, main, 3.1);
  const names = nameLines(t.name), num = t.number;
  const border = t.light ? '#ffffff' : trim, outer = t.light ? navy : '#071d46';
  const room = H - cy, lh = Math.min(32, room * .183), nh = Math.min(68, room * .373);
  const baseline = cy + room * .362, base2 = H - room * .10;
  const lw = Math.min(167, q - j + 1, 2 * (Math.min(sx(baseline) - j, q - sx(baseline))) + 6);
  const mid = sx(baseline - lh / 2);
  // Split even-length words at the stripe. Center the middle letter of
  // shorter odd-length nicknames across it.
  names.forEach((name, i) => {
    const chars = Array.from(name), count = chars.length, half = Math.floor(count / 2);
    const y = baseline + (names.length === 1 ? 0 : (i - .5) * lh * .69);
    const height = names.length === 1 ? lh : lh * .56;
    const width = Math.min(lw, count * 38);
    const part = (str, x, len) => type(g, boldFont, str, x, y, len, height, ink, border, outer, 0, 3.9);
    if (count > 9) {
      const a = chars.slice(0, half).join('').trim(), b = chars.slice(half).join('').trim();
      const side = (width - 12) / 2;
      part(a, mid - 6 - side / 2, side);
      part(b, mid + 6 + side / 2, side);
    } else if (count < 3 || name.includes(' '))
      part(name, mid, width);
    else if (count % 2) {
      const centerWidth = width * 1.2 / count;
      const side = (width - centerWidth) / 2 - 4;
      part(chars.slice(0, half).join(''), mid - (width - side) / 2, side);
      part(chars[half], mid, centerWidth);
      part(chars.slice(half + 1).join(''), mid + (width - side) / 2, side);
    } else {
      part(chars.slice(0, half).join(''), mid - width * .257, width * .458);
      part(chars.slice(half).join(''), mid + width * .257, width * .458);
    }
  });
  for (let i = 0; i < num.length; i++) {
    const nw = (num[i] === '1' ? 27 : 35) * Math.min(1, nh / 60);
    const center = sx(base2 - nh / 2) + (num.length === 1 || i ? 1 : -1) * (nw / 2 + 8.6);
    type(g, kitFont, num[i], center, base2, nw, nh, t.light ? white : trim, t.light ? navy : ink, outer, 0, 4.8);
  }
  placket(g, t, sx, cy, cy + 3.6, H);
}
// Drawing and blending are synchronous. Reuse one work surface even when
// several visible thumbnails decode at once. No portrait pixels are cached.
let surface;
export function paintUniform(target, sport, record, team, number, light) {
  if (!surface)
    surface = document.createElement('canvas');
  if (surface.width !== W * scale)
    surface.width = W * scale;
  if (surface.height !== record.h * scale)
    surface.height = record.h * scale;
  const g = surface.getContext('2d');
  const draw = sport === 'softball' ? varsity : pinstripe;
  g.save();
  try {
    g.scale(scale, scale);
    draw(g, { ...team, light, number, lettering: team.lettering || (light ? '#102750' : white) }, record);
  }
  finally {
    g.restore();
  }
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = 'high';
  target.drawImage(surface, 0, 0, W, record.h);
}
