import { SPORT_IDS, DEFAULT_COLORS, sportFamily, sportLabel } from "./catalog.js?v=20261220-leagues";
import { escapeXml, normalizeColor, sanitizeSvg, contrastRatio } from "./branding.js?v=20261220-leagues";
import { athleticText } from "./athletic-type.js?v=20261220-leagues";

let drawingSequence = 0;

const TEMPLATES = Object.freeze({
  basketball: {
    body: "M90 52L130 32Q154 115 210 115Q266 115 290 32L330 52C329 131 342 185 373 204L378 477Q210 496 42 477L47 204C78 185 91 131 90 52Z",
    collar: "M130 32Q154 115 210 115Q266 115 290 32",
    details: (p, s) => `<path d="M90 52C91 131 78 185 47 204L43 475L77 479L82 220C109 184 111 113 111 45Z M330 52C329 131 342 185 373 204L377 475L343 479L338 220C311 184 309 113 309 45Z" fill="${s}"/>
      <path d="M111 45C111 126 103 189 82 220L77 477M309 45C309 126 317 189 338 220L343 477" stroke="#FFFFFF" stroke-width="3" fill="none"/>
      <path d="M47 205C82 187 96 118 96 51M373 205C338 187 324 118 324 51" fill="none" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="3"/>`,
    hem: "M44 456Q210 477 376 456",
    labelY: 230, cityY: 188, chestWidth: 260, numberY: 263, numberScale: 1.76, logo: [289, 120, 45],
  },
  soccer: {
    body: "M145 36Q210 68 275 36L332 58L394 150L340 183L310 136L325 474Q210 495 95 474L110 136L80 183L26 150L88 58Z",
    collar: "M145 36Q164 70 210 91Q256 70 275 36",
    details: (p, s) => `<path d="M88 58L145 36L125 83L67 126L47 114Z M332 58L275 36L295 83L353 126L373 114Z" fill="${s}"/>
      <path d="M48 128L85 158M372 128L335 158" stroke="#FFFFFF" stroke-width="3"/>
      <path d="M110 136L95 474L123 478L134 172Z M310 136L325 474L297 478L286 172Z" fill="${s}" fill-opacity=".8"/>
      <path d="M132 172L123 472M288 172L297 472" stroke="#FFFFFF" stroke-opacity=".35" fill="none"/>`,
    hem: "M97 456Q210 475 323 456",
    labelY: 222, cityY: 182, chestWidth: 190, numberY: 255, numberScale: 1.8, logo: [272, 111, 43],
  },
  volleyball: {
    body: "M152 40Q210 65 268 40L321 60L367 146L322 168L298 126L310 262L328 462Q210 491 92 462L110 262L122 126L98 168L53 146L99 60Z",
    collar: "M152 40Q166 89 210 89Q254 89 268 40",
    details: (p, s) => `<path d="M99 60L122 126L110 262L92 462L124 468L143 271L145 102Z M321 60L298 126L310 262L328 462L296 468L277 271L275 102Z" fill="${s}"/>
      <path d="M56 139L98 159M364 139L322 159" stroke="${s}" stroke-width="12"/>
      <path d="M58 144L97 163M362 144L323 163M145 102L143 271L124 466M275 102L277 271L296 466" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-opacity=".8"/>`,
    hem: "M94 445Q210 474 326 445",
    labelY: 222, cityY: 185, chestWidth: 182, numberY: 251, numberScale: 1.8, logo: [266, 113, 40],
  },
  baseball: {
    body: "M155 32L210 54L265 32L330 60L392 151L341 184L312 137L323 470Q210 493 97 470L108 137L79 184L28 151L90 60Z",
    collar: "M155 32L210 103L265 32",
    details: (p, s) => `<path d="M90 60L155 32L132 104L79 174L32 147Z M330 60L265 32L288 104L341 174L388 147Z" fill="${s}" fill-opacity=".87"/>
      <path d="M48 148L85 170M372 148L335 170" stroke="${p}" stroke-width="8"/>
      <path d="M48 153L83 175M372 153L337 175" stroke="#FFFFFF" stroke-width="2.2"/>
      <path d="M204 104L204 480M216 104L216 480" stroke="${s}" stroke-width="2.2"/>
      ${[133, 174, 239, 301, 363, 427].map((y) => `<circle cx="210" cy="${y}" r="3" fill="#FFFFFF" stroke="${p}" stroke-width="1"/>`).join("")}`,
    hem: "M99 452Q210 475 321 452",
    labelY: 222, cityY: 185, chestWidth: 190, numberY: 270, numberScale: 1.65, logo: [272, 111, 43],
  },
  softball: {
    body: "M153 38L210 65L267 38L320 58L368 133L326 166L299 126L306 254L326 462Q210 489 94 462L114 254L121 126L94 166L52 133L100 58Z",
    collar: "M153 38L210 104L267 38",
    details: (p, s) => `<path d="M100 58L153 38L137 106L94 166L52 133Z M320 58L267 38L283 106L326 166L368 133Z" fill="${s}"/>
      <path d="M121 126L114 254L94 462L124 468L144 256L143 153Z M299 126L306 254L326 462L296 468L276 256L277 153Z" fill="${s}" fill-opacity=".65"/>
      <path d="M62 136L98 158M358 136L322 158M144 153L144 256L124 465M276 153L276 256L296 465" stroke="#FFFFFF" stroke-width="2" fill="none"/>
      <path d="M204 104V476M216 104V476" stroke="${s}" stroke-width="2"/>
      ${[135, 174, 241, 303, 365, 425].map((y) => `<circle cx="210" cy="${y}" r="2.6" fill="#FFFFFF" stroke="${p}"/>`).join("")}`,
    hem: "M96 445Q210 474 324 445",
    labelY: 222, cityY: 184, chestWidth: 182, numberY: 264, numberScale: 1.69, logo: [266, 109, 41],
  },
  football: {
    body: "M145 43Q210 82 275 43L335 53L407 121L384 210L331 198L318 159L325 457Q210 482 95 457L102 159L89 198L36 210L13 121L85 53Z",
    collar: "M145 43L210 101L275 43",
    details: (p, s) => `<path d="M85 53L145 43L152 92L103 122L28 135L13 121Z M335 53L275 43L268 92L317 122L392 135L407 121Z" fill="${s}"/>
      <path d="M24 160L93 145M396 160L327 145" stroke="${s}" stroke-width="17"/>
      <path d="M26 175L89 161M394 175L331 161" stroke="#FFFFFF" stroke-width="5"/>
      <path d="M103 162L116 450M317 162L304 450" stroke="${s}" stroke-opacity=".65" stroke-width="6" fill="none"/>
      <path d="M103 122L152 92M317 122L268 92" stroke="#FFFFFF" stroke-width="2" fill="none"/>`,
    hem: "M97 440Q210 465 323 440",
    labelY: 231, cityY: 190, chestWidth: 190, numberY: 266, numberScale: 1.7, logo: [273, 118, 43],
  },
});

function teamText(value, fallback) {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return Array.from(text || fallback).slice(0, 32).join("").toUpperCase();
}

function lettering(text, y, { size, width, fill, letterSpacing = 0.6 }) {
  const fit = Math.min(width, Array.from(text).length * size * 0.61);
  return `<text x="210" y="${y}" text-anchor="middle" fill="${fill}" font-family="'Arial Narrow', Impact, 'Arial Black', sans-serif" font-size="${size}" font-weight="900" font-stretch="condensed" letter-spacing="${letterSpacing}" textLength="${fit}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function varsityLettering(text, y, fill, width) {
  const artwork = athleticText(text, { label: text, stretch: false });
  // The outer application gives heading SVGs a 100% width/height class. The
  // garment wordmark has its own fixed viewport and keeps the glyph proportions.
  const fitted = artwork.replace(/^<svg\b([^>]*)>/, (_root, attributes) => {
    const clean = attributes.replace(/\s(?:class|preserveAspectRatio|role|aria-label)="[^"]*"/g, "");
    return `<svg${clean} x="${210 - width / 2}" y="${y - 34}" width="${width}" height="42" class="jersey-lettering" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">`;
  });
  return `<g color="${fill}">${fitted}</g>`;
}

// Original angular varsity numerals. Paths keep the central preview consistent
// across devices without downloading a font or relying on a system typeface.
const DIGITS = Object.freeze({
  "0": "M10 0H42L52 10V76L42 86H10L0 76V10ZM17 16V70H35V16Z",
  "1": "M12 0H34V70H47V86H3V70H17V20H3V10Z",
  "2": "M0 10L10 0H42L52 10V37L17 66V70H52V86H0V59L35 30V16H17V29H0Z",
  "3": "M0 0H42L52 10V34L43 43L52 52V76L42 86H0V70H35V51H13V35H35V16H0Z",
  "4": "M27 0H44V48H52V64H44V86H27V64H0V47ZM16 48H27V22Z",
  "5": "M0 0H52V16H17V35H42L52 45V76L42 86H0V70H35V51H0Z",
  "6": "M10 0H49V16H17V35H42L52 45V76L42 86H10L0 76V10ZM17 51V70H35V51Z",
  "7": "M0 0H52V17L26 86H8L35 17H0Z",
  "8": "M10 0H42L52 10V34L43 43L52 52V76L42 86H10L0 76V52L9 43L0 34V10ZM17 16V35H35V16ZM17 51V70H35V51Z",
  "9": "M10 0H42L52 10V76L42 86H3V70H35V51H10L0 41V10ZM17 16V35H35V16Z",
});

function numberArtwork(value, y, scale, color) {
  const number = String(value);
  if (!/^\d{1,3}$/.test(number)) throw new TypeError("Use a one to three digit jersey number.");
  const drawingScale = number.length > 2 ? Math.min(scale, 1.42) : scale;
  const width = number.length * 52 + (number.length - 1) * 9;
  const x = 210 - (width * drawingScale) / 2;
  return `<g class="jersey-number" aria-label="${number}" transform="translate(${x} ${y}) scale(${drawingScale})" fill="${color}" fill-rule="evenodd">${Array.from(number).map((digit, index) =>
    `<path transform="translate(${index * 61} 0)" d="${DIGITS[digit]}"/>`).join("")}</g>`;
}

function crestArtwork(source, [x, y, size]) {
  if (!source) return "";
  const safe = sanitizeSvg(source);
  const root = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(safe);
  if (!root) throw new TypeError("The crest must be a complete SVG.");
  // All supplied originals have a 0 0 100 100 viewBox. Keep that coordinate
  // space when placing their original, sanitized geometry on the garment.
  if (!/\bviewBox\s*=\s*["']0 0 100 100["']/.test(root[1])) {
    throw new TypeError("The crest must use a catalog SVG viewBox.");
  }
  return `<g class="jersey-crest" transform="translate(${x} ${y}) scale(${size / 100})">${root[2]}</g>`;
}

export function renderJersey({
  sport = "basketball", homeCity = "Terre Haute", nickname = "Mustangs",
  primaryColor = DEFAULT_COLORS.primaryColor,
  secondaryColor = DEFAULT_COLORS.secondaryColor,
  logoSvg = "", number = 40,
} = {}) {
  const family = sportFamily(sport);
  const template = SPORT_IDS.includes(sport) && Object.prototype.hasOwnProperty.call(TEMPLATES, family) ? TEMPLATES[family] : null;
  if (!template) throw new RangeError("Choose a sport from the catalog.");
  const primary = normalizeColor(primaryColor);
  const secondary = normalizeColor(secondaryColor);
  const city = teamText(homeCity, "Your city");
  const name = teamText(nickname, "Your team");
  const label = `${city} ${name} ${sportLabel(sport)} jersey`;
  const prefix = `jersey-${++drawingSequence}`;
  const body = template.body;
  const textColor = contrastRatio(primary, "#FFFFFF") >= contrastRatio(primary, "#07152D") ?
    "#FFFFFF" : "#07152D";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 520" class="jersey-art jersey-${family}" role="img" aria-labelledby="${prefix}-title" focusable="false">
    <title id="${prefix}-title">${escapeXml(label)}</title>
    <defs>
      <clipPath id="${prefix}-cut"><path d="${body}"/></clipPath>
      <linearGradient id="${prefix}-shade" x1="0" x2="1">
        <stop offset="0" stop-color="#000000" stop-opacity=".24"/>
        <stop offset=".22" stop-color="#FFFFFF" stop-opacity=".035"/>
        <stop offset=".46" stop-color="#FFFFFF" stop-opacity=".105"/>
        <stop offset=".73" stop-color="#000000" stop-opacity=".04"/>
        <stop offset="1" stop-color="#000000" stop-opacity=".28"/>
      </linearGradient>
      <linearGradient id="${prefix}-vertical" x2="0" y2="1">
        <stop offset="0" stop-color="#000000" stop-opacity=".08"/>
        <stop offset=".5" stop-color="#000000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000000" stop-opacity=".2"/>
      </linearGradient>
      <pattern id="${prefix}-mesh" width="5.3" height="7" patternUnits="userSpaceOnUse">
        <ellipse cx="2.65" cy="2.1" rx=".62" ry="1.12" fill="#000000" fill-opacity=".24"/>
        <path d="M1 5.2H4.2" stroke="#FFFFFF" stroke-opacity=".025" stroke-width=".6"/>
      </pattern>
      <filter id="${prefix}-shadow" x="-20%" y="-15%" width="140%" height="145%">
        <feDropShadow dx="0" dy="12" stdDeviation="9" flood-color="#020B1A" flood-opacity=".38"/>
      </filter>
    </defs>
    <g filter="url(#${prefix}-shadow)">
      <path d="${body}" fill="${primary}" stroke="#061A35" stroke-opacity=".65" stroke-width="1.4"/>
      <g clip-path="url(#${prefix}-cut)">
        ${template.details(primary, secondary)}
        <path d="${body}" fill="url(#${prefix}-mesh)"/>
        <path d="${template.hem}" stroke="${secondary}" stroke-width="11" fill="none"/>
        <path d="${template.hem}" stroke="#FFFFFF" stroke-width="2.5" fill="none"/>
        <path d="${body}" fill="url(#${prefix}-shade)"/>
        <path d="${body}" fill="url(#${prefix}-vertical)"/>
        <path d="M108 247Q119 321 110 410M312 247Q301 321 310 410" stroke="#FFFFFF" stroke-opacity=".035" stroke-width="5" fill="none"/>
        ${varsityLettering(name, template.labelY, textColor, template.chestWidth)}
        ${numberArtwork(number, template.numberY, template.numberScale, secondary)}
        ${crestArtwork(logoSvg, template.logo)}
      </g>
      <path d="${template.collar}" fill="none" stroke="${secondary}" stroke-width="12" stroke-linejoin="round"/>
      <path d="${template.collar}" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round" stroke-opacity=".88"/>
      <path d="${template.collar}" fill="none" stroke="#061A35" stroke-width=".7" stroke-dasharray="1 2.7" stroke-opacity=".5"/>
    </g>
  </svg>`;
}
