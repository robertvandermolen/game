// Original, upright block lettering. Each glyph is a vector, not a raster title.
const glyphs = {
  A: "M3 0H17L20 3V32H14V21H6V32H0V3ZM6 6V15H14V6Z",
  B: "M0 0H16L20 4V13L17 16L20 19V28L16 32H0ZM6 6V13H13V6ZM6 19V26H14V19Z",
  C: "M3 0H17L20 3V10H14V6H6V26H14V22H20V29L17 32H3L0 29V3Z",
  D: "M0 0H15L20 5V27L15 32H0ZM6 6V26H13L14 25V7L13 6Z",
  E: "M0 0H20V6H6V13H17V19H6V26H20V32H0Z",
  F: "M0 0H20V6H6V13H17V19H6V32H0Z",
  G: "M3 0H17L20 3V10H14V6H6V26H14V20H10V14H20V29L17 32H3L0 29V3Z",
  H: "M0 0H6V13H14V0H20V32H14V19H6V32H0Z",
  I: "M0 0H20V6H13V26H20V32H0V26H7V6H0Z",
  J: "M0 0H20V28L16 32H4L0 28V21H6V26H14V6H0Z",
  K: "M0 0H6V13H9L14 0H20L13 16L20 32H13L8 19H6V32H0Z",
  L: "M0 0H6V26H20V32H0Z",
  M: "M0 0H6L10 12L14 0H20V32H14V13L10 24L6 13V32H0Z",
  N: "M0 0H6L14 20V0H20V32H14L6 12V32H0Z",
  O: "M3 0H17L20 3V29L17 32H3L0 29V3ZM6 6V26H14V6Z",
  P: "M0 0H16L20 4V17L16 21H6V32H0ZM6 6V15H14V6Z",
  Q: "M3 0H17L20 3V26L17 29L20 32H13L11 30H3L0 27V3ZM6 6V24H10L7 20H13L14 21V6Z",
  R: "M0 0H16L20 4V16L16 20L21 32H14L10 21H6V32H0ZM6 6V15H14V6Z",
  S: "M3 0H17L20 3V10H14V6H6V12L17 14L20 17V29L17 32H3L0 29V22H6V26H14V20L3 18L0 15V3Z",
  T: "M0 0H20V6H13V32H7V6H0Z",
  U: "M0 0H6V26H14V0H20V29L17 32H3L0 29Z",
  V: "M0 0H6L10 24L14 0H20L14 32H6Z",
  W: "M0 0H6V20L10 12L14 20V0H20V32H14L10 23L6 32H0Z",
  X: "M0 0H7L10 10L13 0H20L14 16L20 32H13L10 22L7 32H0L6 16Z",
  Y: "M0 0H7L10 12L13 0H20L13 20V32H7V20Z",
  Z: "M0 0H20V6L7 26H20V32H0V26L13 6H0Z",
  "0": "M3 0H17L20 3V29L17 32H3L0 29V3ZM6 6V26H14V6Z",
  "1": "M3 0H13V26H20V32H0V26H7V6H3Z",
  "2": "M3 0H17L20 3V15L6 24V26H20V32H0V21L14 12V6H6V10H0V3Z",
  "3": "M0 0H17L20 3V13L17 16L20 19V29L17 32H0V26H14V19H5V13H14V6H0Z",
  "4": "M0 0H6V17H12V0H18V17H21V23H18V32H12V23H0Z",
  "5": "M0 0H20V6H6V13H17L20 16V29L17 32H0V26H14V19H0Z",
  "6": "M3 0H20V6H6V13H17L20 16V29L17 32H3L0 29V3ZM6 19V26H14V19Z",
  "7": "M0 0H20V6L10 32H3L13 6H0Z",
  "8": "M3 0H17L20 3V13L17 16L20 19V29L17 32H3L0 29V19L3 16L0 13V3ZM6 6V13H14V6ZM6 19V26H14V19Z",
  "9": "M3 0H17L20 3V29L17 32H0V26H14V19H3L0 16V3ZM6 6V13H14V6Z",
};

export function athleticGlyph(letter) { return glyphs[letter]; }

export function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export function athleticText(value, { className = "", label = value, stretch = false } = {}) {
  let x = 0;
  let paths = "";
  for (const letter of String(value).toUpperCase()) {
    if (letter === " ") { x += 11; continue; }
    const shape = glyphs[letter];
    if (shape) paths += `<path transform="translate(${x} 0)" d="${shape}"/>`;
    else paths += `<text x="${x + 10}" y="29" text-anchor="middle" textLength="20" lengthAdjust="spacingAndGlyphs" font-family="Impact, Arial Narrow, sans-serif" font-size="32" font-weight="900">${escapeText(letter)}</text>`;
    x += 22;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="athletic-type ${escapeText(className)}" viewBox="0 0 ${Math.max(20, x - 2)} 32" preserveAspectRatio="${stretch ? "none" : "xMinYMid meet"}" role="img" aria-label="${escapeText(label)}" fill="currentColor" fill-rule="evenodd">${paths}</svg>`;
}
