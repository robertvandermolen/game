import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { SPORTS, LOGOS, DEFAULT_COLORS } from "../site/assets/catalog.js";
import {
  sanitizeSvg, recolorSvg, renderLogo, renderSportIcon, createAssetLoader,
  normalizeColor, contrastRatio, colorsHaveLowContrast,
} from "../site/assets/branding.js";
import { renderJersey } from "../site/assets/jerseys.js";

const file = (path) => new URL(`../${path}`, import.meta.url);

const originalLogo = (label) => readFile(file(`site/assets/logos/svg/${label.toLowerCase()}.svg`), "utf8");
const loadSvg = (url) => readFile(file(`site/${url.slice(2)}`), "utf8");

function assertSafeSvg(source) {
  assert.match(source, /^<svg\s/);
  assert.match(source, /<\/svg>$/);
  assert.doesNotMatch(source, /<(?:script|style|image|foreignObject)\b|\s(?:style|on\w+|href)\s*=/i);
  const stack = [];
  for (const token of source.matchAll(/<([^>]+)>/g)) {
    if (token[1].startsWith("/")) assert.equal(stack.pop(), token[1].slice(1));
    else if (!token[1].endsWith("/")) stack.push(token[1].match(/^\S+/)[0]);
  }
  assert.deepEqual(stack, []);
}

test("catalog preserves all requested IDs, order, labels, and project-relative paths", () => {
  assert.deepEqual(SPORTS.map(({ id }) => id), [
    "basketball", "soccer", "volleyball", "baseball", "softball", "football",
  ]);
  assert.deepEqual(LOGOS.map(({ id }) => id), [
    "foxes", "comets", "summit", "tempest", "wings", "breakers",
    "royals", "pilots", "mustangs", "anchors", "guardians", "inferno",
  ]);
  for (const item of [...SPORTS, ...LOGOS]) {
    assert.equal(item.label, item.id[0].toUpperCase() + item.id.slice(1));
    assert.ok(new URL(item.url || item.iconUrl, "https://example.github.io/game/").pathname.startsWith("/game/assets/"));
    assert.ok(Object.isFrozen(item));
  }
});

test("deployed SVGs and campus photo match the recorded supplied-original checksums", async () => {
  assert.equal((await readdir(file("site/assets/sports/svg/"))).length, 6);
  assert.equal((await readdir(file("site/assets/logos/svg/"))).length, 12);
  const checksums = JSON.parse(await readFile(file("tests/fixtures/asset-checksums.json"), "utf8"));
  assert.equal(Object.keys(checksums).length, 19);
  for (const [path, expected] of Object.entries(checksums)) {
    const bytes = await readFile(file(path));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), expected, path);
  }
});

test("the restricted SVG loader accepts every supplied original geometry", async () => {
  for (const item of [...SPORTS, ...LOGOS]) {
    const source = await loadSvg(item.iconUrl || item.url);
    assert.equal(sanitizeSvg(source), source.trim());
  }
});

test("active SVG content, foreign resources, malformed XML, and duplicate roots are rejected", () => {
  const attacks = [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><image href="https://example.com/a.svg"/></svg>',
    '<svg><foreignObject/></svg>',
    '<svg style="background:url(https://example.com)"></svg>',
    '<svg><path fill="url(https://example.com/a.svg)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "https://example.com">]><svg/>',
    '<svg><g></svg>', '<svg/><svg/>', '<svg width="10"width="20"></svg>',
    '<svg fill="#FFFFFF"stroke="#FFFFFF"></svg>',
  ];
  for (const source of attacks) assert.throws(() => sanitizeSvg(source), TypeError);
});

test("team palette matches the mockup default and preserves white highlights for all logos", async () => {
  for (const item of LOGOS) {
    const source = await originalLogo(item.label);
    assert.equal(recolorSvg(source, DEFAULT_COLORS), source);
    const recolored = recolorSvg(source, { primaryColor: "#123456", secondaryColor: "#ABCDEF" });
    assert.equal((recolored.match(/#FFFFFF/g) || []).length, (source.match(/#FFFFFF/g) || []).length);
    assert.match(recolored, /#123456/);
    assert.match(recolored, /#ABCDEF/);
    assert.doesNotMatch(recolored, /#61AEE1|#0D2C6C/);
  }
});

test("the literal asset palette is explicit and color replacement never cascades", async () => {
  const source = await originalLogo("Mustangs");
  const recolored = recolorSvg(source, DEFAULT_COLORS, { palette: "asset" });
  assert.match(recolored, /^<svg[^>]*><path fill="#0D2C6C"/);
  assert.match(recolored, /<path fill="#61AEE1"/);
  assert.match(recolored, /fill="#FFFFFF"/);
  assert.throws(() => recolorSvg(source, DEFAULT_COLORS, { palette: "unknown" }), TypeError);
});

test("only strict color values enter SVG attributes", () => {
  assert.equal(normalizeColor("#abcdef"), "#ABCDEF");
  for (const value of ["navy", "#fff", "#000000\" onload=\"bad", null, "url(example.com)"]) {
    assert.throws(() => normalizeColor(value), TypeError);
  }
});

test("asset loading shares in-flight requests and caches the sanitized original", async () => {
  let calls = 0;
  const loader = createAssetLoader({ fetchFn: async () => {
    calls += 1;
    return { ok: true, text: () => originalLogo("Mustangs") };
  } });
  const options = { loadSvg: loader, className: "team-logo", decorative: true };
  const [first, second] = await Promise.all([
    renderLogo("mustangs", DEFAULT_COLORS, options),
    renderLogo("mustangs", { primaryColor: "#FF0000", secondaryColor: "#00FF00" }, options),
  ]);
  assert.equal(calls, 1);
  assert.match(first, /#0D2C6C/);
  assert.match(second, /#FF0000/);
  assert.match(second, /aria-hidden="true"/);
  assertSafeSvg(second);
  await assert.rejects(loader("https://example.com/logo.svg"), TypeError);
});

test("failed artwork requests can be retried and unknown catalog IDs fail before loading", async () => {
  let calls = 0;
  const loader = createAssetLoader({ fetchFn: async () => ({ ok: ++calls > 1, text: () => originalLogo("Foxes") }) });
  await assert.rejects(loader(LOGOS[0].url));
  assert.match(await loader(LOGOS[0].url), /aria-label="Foxes"/);
  await assert.rejects(renderLogo("outside-catalog", DEFAULT_COLORS, { loadSvg: loader }), RangeError);
  await assert.rejects(renderSportIcon("outside-catalog", { loadSvg: loader }), RangeError);
});

test("original sport icons use the selected white state and custom color safely", async () => {
  const selected = await renderSportIcon("basketball", { selected: true, loadSvg });
  const normal = await renderSportIcon("soccer", { color: "#123456", loadSvg });
  assert.match(selected, /stroke="#FFFFFF"/);
  assert.match(normal, /stroke="#123456"/);
  assert.match(normal, /fill="#123456"/);
  assertSafeSvg(selected);
});

test("contrast calculations use WCAG relative luminance and a large-text warning threshold", () => {
  assert.equal(contrastRatio("#000000", "#FFFFFF"), 21);
  assert.equal(contrastRatio("#123456", "#123456"), 1);
  assert.ok(contrastRatio(DEFAULT_COLORS.primaryColor, DEFAULT_COLORS.secondaryColor) > 3);
  assert.equal(colorsHaveLowContrast("#AAAAAA", "#BBBBBB"), true);
  assert.equal(colorsHaveLowContrast("#000000", "#FFFFFF"), false);
});

test("all six jerseys have distinct silhouettes, mesh, trim, stitching, and original crest geometry", async () => {
  const logoSvg = await renderLogo("mustangs", DEFAULT_COLORS, { loadSvg });
  const silhouettes = new Set();
  for (const sport of SPORTS) {
    const svg = renderJersey({ sport: sport.id, logoSvg });
    assertSafeSvg(svg);
    silhouettes.add(svg.match(/<clipPath[^>]*><path d="([^"]+)"/)[1]);
    assert.match(svg, /class="jersey-crest"/);
    assert.match(svg, /<pattern/);
    assert.match(svg, /stroke-dasharray/);
    assert.match(svg, /class="jersey-number" aria-label="40"/);
    assert.match(svg, /#0D2C6C/);
    assert.match(svg, /#61AEE1/);
    assert.match(svg, /#FFFFFF/);
  }
  assert.equal(silhouettes.size, 6);
});

test("team names and colors update with escaped, fitted text and no injected markup", () => {
  const svg = renderJersey({
    sport: "soccer", homeCity: 'West <City> & "Co"', nickname: '<script>alert(1)</script> & AAAAA',
    primaryColor: "#112233", secondaryColor: "#DDEEFF", number: 12,
  });
  assertSafeSvg(svg);
  assert.match(svg, /WEST &lt;CITY&gt; &amp; &quot;CO&quot;/);
  assert.match(svg, /&lt;SCRIPT&gt;/);
  assert.match(svg, /#112233/);
  assert.match(svg, /#DDEEFF/);
  assert.match(svg, /aria-label="12"/);
  for (const match of svg.matchAll(/textLength="([^"]+)"/g)) assert.ok(Number(match[1]) <= 260);
});

test("jersey nicknames use fitted vector varsity glyphs independently of heading CSS", () => {
  const normal = renderJersey({ nickname: "Mustangs" });
  assert.match(normal, /class="jersey-lettering" preserveAspectRatio="xMidYMid meet"/);
  assert.match(normal, /width="260" height="42"/);
  assert.doesNotMatch(normal, /class="athletic-type/);
  assert.match(normal, /<g color="#FFFFFF"><svg/);
  assert.match(normal, /class="jersey-lettering"[^>]*><path/);
  const long = renderJersey({ nickname: "ABCDEFGHIJKLMNOPQRSTUVWXYZABCDEF" });
  assertSafeSvg(long);
  assert.match(long, /viewBox="0 0 702 32"/);
  const light = renderJersey({ primaryColor: "#FFFFFF", secondaryColor: "#0D2C6C" });
  assert.match(light, /<g color="#07152D"><svg/);
});

test("multiple jersey previews do not share any gradient, filter, pattern, clip, or title IDs", () => {
  const first = renderJersey();
  const second = renderJersey();
  const firstIds = new Set([...first.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  const secondIds = [...second.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(firstIds.size >= 6);
  assert.ok(secondIds.every((id) => !firstIds.has(id)));
  for (const match of first.matchAll(/url\(#([^)]*)\)/g)) assert.ok(firstIds.has(match[1]));
});

test("jersey renderer rejects unsupported sports, unsafe crests, and non-numeric jersey numbers", () => {
  assert.throws(() => renderJersey({ sport: "constructor" }), RangeError);
  assert.throws(() => renderJersey({ logoSvg: '<svg onload="bad"></svg>' }), TypeError);
  assert.throws(() => renderJersey({ number: '<script/>' }), TypeError);
  assert.throws(() => renderJersey({ primaryColor: '#fff" bad' }), TypeError);
});
