import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DEFAULT_COLORS, LOGOS, SPORT_IDS, sportFamily } from "../site/assets/catalog.js";
import { contrastRatio } from "../site/assets/branding.js";
import { jerseyLines, poseAt, previewColors, createMascotRenderer } from "../site/assets/mascot.js";

test("the selection gesture has a single dip, a small rebound and a stationary finish", () => {
  for (const [ms, head, shoulders] of [[0, 0, 0], [110, -.18, .5], [290, 1, -.8], [490, -.12, .3], [690, 0, 0], [5000, 0, 0]]) {
    assert.deepEqual(poseAt(ms), [head, shoulders]);
  }
  assert.ok(Math.abs(poseAt(200)[0] - .41) < 1e-8);
});

test("chest lettering retains punctuation and the entire longest nickname", () => {
  assert.deepEqual(jerseyLines("A"), ["A"]);
  assert.deepEqual(jerseyLines("O’Neal & Co.-40"), ["O’NEAL & CO.-40"]);
  assert.deepEqual(jerseyLines("W".repeat(32)), ["W".repeat(16), "W".repeat(16)]);
  assert.deepEqual(jerseyLines("Étoiles du Nord 40"), ["ÉTOILES DU", "NORD 40"]);
});

test("preview crest inks stay distinct without changing team choices", () => {
  assert.deepEqual(previewColors(DEFAULT_COLORS), DEFAULT_COLORS);
  for (const [primaryColor, secondaryColor] of [
    ["#FFFFFF", "#FFFFFF"], ["#000000", "#000000"], ["#FCFAFF", "#F5FAF9"],
    ["#060606", "#050506"], ["#737373", "#717070"], ["#7C3AED", "#7C3AED"],
  ]) {
    const choice = Object.freeze({ primaryColor, secondaryColor });
    const colors = previewColors(choice);
    assert.ok(contrastRatio(colors.primaryColor, colors.secondaryColor) >= 1.8);
  }
});

test("all 108 choices use bounded head crops and six shared, distinct uniform designs", async t => {
  const png = await readFile(new URL("../site/assets/images/mascot-heads.png", import.meta.url));
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const crops = new Set(), uniforms = new Map();
  // Record the actual drawing commands without requiring a browser or a server.
  const canvas = { width: 560, height: 620 };
  const events = [];
  const ctx = new Proxy({ canvas }, {
    get: (target, key) => target[key] ?? ((...args) => events.push([key, ...args])),
  });
  globalThis.Path2D = class { constructor(d) { this.d = d; } };
  t.after(() => { delete globalThis.Path2D; });
  const draw = createMascotRenderer({}, (w, h) => ({
    width: w, height: h,
    getContext: () => ({
      drawImage(_, x, y) {
        assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
        crops.add([x, y, w, h].join(","));
      },
      getImageData: () => ({ data: new Uint8ClampedArray([45, 85, 120, 255]) }),
      putImageData() {},
    }),
  }));
  const variants = SPORT_IDS.filter(id => id.includes("-") || ["football", "baseball", "softball"].includes(id));
  assert.equal(variants.length, 9);
  for (const { id: logoId } of LOGOS) {
    for (const sport of variants) {
      events.length = 0;
      draw(ctx, { ...DEFAULT_COLORS, logoId, nickname: "Storm", sport, logoPaths: [] });
      const family = sportFamily(sport);
      const uniform = JSON.stringify(events.filter(([op]) => op === "fill" || op === "stroke"));
      if (uniforms.has(family)) assert.equal(uniform, uniforms.get(family));
      else uniforms.set(family, uniform);
    }
  }
  assert.equal(crops.size, 12);
  assert.equal(new Set(uniforms.values()).size, 6);
});
