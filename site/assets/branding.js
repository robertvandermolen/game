import { SPORTS, SPORT_IDS, LOGOS, DEFAULT_COLORS, sportFamily, sportLabel } from "./catalog.js?v=20261220-leagues";

export { SPORTS, LOGOS, DEFAULT_COLORS } from "./catalog.js?v=20261220-leagues";

export function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  })[character]);
}

export function normalizeColor(value) {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new TypeError("Choose a six-digit hexadecimal color.");
  }
  return value.toUpperCase();
}

const SVG_ELEMENTS = new Set([
  "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon",
]);
const SVG_ATTRIBUTES = new Set([
  "xmlns", "viewBox", "width", "height", "role", "aria-label", "aria-hidden",
  "class", "focusable", "preserveAspectRatio", "fill", "fill-rule", "fill-opacity",
  "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
  "stroke-opacity", "opacity", "d", "transform", "cx", "cy", "r", "rx", "ry",
  "x", "y", "x1", "y1", "x2", "y2", "points",
]);

// The supplied originals use only geometry and presentation attributes. Reject
// every other SVG feature instead of attempting to repair arbitrary SVG/HTML.
export function sanitizeSvg(source) {
  if (typeof source !== "string" || source.length > 100000 || /<!|<\?/.test(source)) {
    throw new TypeError("The logo is not a supported SVG asset.");
  }
  const stack = [];
  let rootSeen = false;
  let end = 0;
  const tags = /<[^>]*>/g;
  let token;
  while ((token = tags.exec(source))) {
    if (source.slice(end, token.index).trim()) throw new TypeError("SVG text is not supported.");
    end = tags.lastIndex;
    const parsed = /^<(\/)?([A-Za-z][A-Za-z0-9]*)([\s\S]*?)(\/?)>$/.exec(token[0]);
    if (!parsed || !SVG_ELEMENTS.has(parsed[2])) throw new TypeError("Unsupported SVG element.");
    const [, closing, name, rawAttributes, selfClosing] = parsed;
    if (closing) {
      if (rawAttributes.trim() || selfClosing || stack.pop() !== name) {
        throw new TypeError("SVG elements are not balanced.");
      }
      continue;
    }
    if (!rootSeen) {
      if (name !== "svg") throw new TypeError("The asset must have an SVG root.");
      rootSeen = true;
    } else if (stack.length === 0 || name === "svg") {
      throw new TypeError("The asset must have exactly one SVG root.");
    }
    const attributes = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*("[^"]*"|'[^']*')/g;
    const seen = new Set();
    let attribute;
    let attributeEnd = 0;
    while ((attribute = attributes.exec(rawAttributes))) {
      if (!/^\s+$/.test(rawAttributes.slice(attributeEnd, attribute.index))) {
        throw new TypeError("Invalid SVG attributes.");
      }
      attributeEnd = attributes.lastIndex;
      const key = attribute[1];
      const value = attribute[2].slice(1, -1);
      if (!SVG_ATTRIBUTES.has(key) || seen.has(key) || /[<>]/.test(value) ||
          /&(?!(?:amp|lt|gt|quot|apos);)/.test(value)) {
        throw new TypeError("Unsupported SVG attribute.");
      }
      seen.add(key);
      if (["fill", "stroke"].includes(key) &&
          !/^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|none|currentColor)$/i.test(value)) {
        throw new TypeError("External SVG paints are not supported.");
      }
      if (key === "xmlns" && value !== "http://www.w3.org/2000/svg") {
        throw new TypeError("Invalid SVG namespace.");
      }
    }
    if (rawAttributes.slice(attributeEnd).trim()) throw new TypeError("Invalid SVG attributes.");
    if (!selfClosing) stack.push(name);
  }
  if (!rootSeen || stack.length || source.slice(end).trim()) throw new TypeError("Invalid SVG document.");
  return source.trim();
}

function rootAttributes(source, { label, className = "", decorative = false } = {}) {
  if (!/^[A-Za-z0-9 _-]*$/.test(className)) throw new TypeError("Invalid SVG class name.");
  return source.replace(/^<svg\b([^>]*)>/, (_tag, attributes) => {
    const clean = attributes.replace(/\s(?:width|height|role|aria-label|aria-hidden|class|focusable)\s*=\s*(?:"[^"]*"|'[^']*')/g, "");
    const accessibility = decorative ? 'role="presentation" aria-hidden="true"' :
      `role="img" aria-label="${escapeXml(label || "Team logo")}"`;
    return `<svg${clean} class="${className}" ${accessibility} focusable="false">`;
  });
}

export function recolorSvg(source, {
  primaryColor = DEFAULT_COLORS.primaryColor,
  secondaryColor = DEFAULT_COLORS.secondaryColor,
} = {}, { palette = "team" } = {}) {
  const primary = normalizeColor(primaryColor);
  const secondary = normalizeColor(secondaryColor);
  if (palette !== "team" && palette !== "asset") throw new TypeError("Unknown logo palette mapping.");
  // Team mapping matches the mockup: the dark interior follows jersey primary;
  // the light outline follows secondary. Asset mapping follows README.txt's
  // literal primary/secondary naming. One pass prevents replacement collisions.
  const light = palette === "team" ? secondary : primary;
  const dark = palette === "team" ? primary : secondary;
  return sanitizeSvg(source).replace(/#61AEE1|#0D2C6C/gi,
    (color) => color.toUpperCase() === "#61AEE1" ? light : dark);
}

export function createAssetLoader({ fetchFn = (...args) => globalThis.fetch(...args) } = {}) {
  const cache = new Map();
  return async function loadSvg(url) {
    if (!/^\.\/assets\/(?:logos|sports)\/svg\/[a-z]+\.svg$/.test(url)) {
      throw new TypeError("The SVG must be a local catalog asset.");
    }
    if (!cache.has(url)) {
      const pending = (async () => {
        const response = await fetchFn(url, { credentials: "same-origin" });
        if (!response.ok) throw new Error("The team artwork could not be loaded.");
        return sanitizeSvg(await response.text());
      })();
      cache.set(url, pending);
      pending.catch(() => { if (cache.get(url) === pending) cache.delete(url); });
    }
    return cache.get(url);
  };
}

const loadOriginal = createAssetLoader();

export async function renderLogo(id, colors = DEFAULT_COLORS, options = {}) {
  const entry = LOGOS.find((logo) => logo.id === id);
  if (!entry) throw new RangeError("Choose a logo from the catalog.");
  const source = await (options.loadSvg || loadOriginal)(entry.url);
  return rootAttributes(recolorSvg(source, colors, options), {
    ...options, label: options.label || `${entry.label} team logo`,
  });
}

export async function renderSportIcon(id, { color = "#85C4EE", selected = false, ...options } = {}) {
  const entry = SPORT_IDS.includes(id) && SPORTS.find((sport) => sport.id === sportFamily(id));
  if (!entry) throw new RangeError("Choose a sport from the catalog.");
  const paint = normalizeColor(selected ? "#FFFFFF" : color);
  const source = sanitizeSvg(await (options.loadSvg || loadOriginal)(entry.iconUrl))
    .replace(/#85C4EE/gi, paint);
  return rootAttributes(source, { ...options, label: options.label || sportLabel(id) });
}

function luminance(color) {
  const channels = normalizeColor(color).slice(1).match(/../g).map((part) => {
    const channel = parseInt(part, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(firstColor, secondColor) {
  const first = luminance(firstColor);
  const second = luminance(secondColor);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function colorsHaveLowContrast(primaryColor, secondaryColor, threshold = 3) {
  return contrastRatio(primaryColor, secondaryColor) < threshold;
}

export function colorContrast(primaryColor, secondaryColor) {
  const ratio = contrastRatio(primaryColor, secondaryColor);
  return Object.freeze({ ratio, lowContrast: ratio < 3 });
}
