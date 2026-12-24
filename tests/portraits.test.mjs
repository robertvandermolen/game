import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import catalog from "../site/assets/portraits/catalog.mjs";
import { createKit } from "../site/assets/portraits/core.mjs";
import { pools, allocatePortraits } from "../site/assets/portraits/index.mjs";

const base = new URL("../site/assets/portraits/", import.meta.url);
const team = { name: "Mustangs", primary: "#183D82", secondary: "#78C5FC" };
const expectedCounts = { "mens-basketball": 28, "womens-basketball": 28, "mens-soccer": 40, "womens-soccer": 46, "mens-volleyball": 28, "womens-volleyball": 31, football: 66, softball: 32, baseball: 40 };
const keeperPortraits = ["ws28", "ws29", "ws40", "ws41", "ws42", "ws43", "ws44"];
const tick = () => new Promise(resolve => setImmediate(resolve));

async function filesAt(folder, prefix = "") {
  const files = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const key = prefix + entry.name;
    if (entry.isDirectory()) files.push(...await filesAt(new URL(entry.name + "/", folder), key + "/"));
    else files.push(key);
  }
  return files.sort();
}

test("publication matches the 339 approved mask/photo pairs, preserves all original entries, local font and OFL", async () => {
  const files = await filesAt(base);
  const fixture = JSON.parse(await readFile(new URL("./fixtures/portrait-runtime.json", import.meta.url), "utf8"));
  assert.equal(files.length, 684);
  assert.equal(fixture.files, files.length);
  assert.deepEqual((await readdir(base)).sort(), ["OFL.txt", "catalog.mjs", "core.mjs", "index.mjs", "masks", "photos", "sport.ttf", "uniforms.mjs"]);
  const { baseball, softball, ...original } = catalog;
  original["womens-soccer"] = Object.fromEntries(Object.entries(original["womens-soccer"]).filter(([id]) => id < "ws40"));
  const originalAssets = new Set(Object.values(original).flatMap(rows => Object.values(rows).map(row => row.asset + ".png")));
  assert.equal(originalAssets.size, 247);
  const originalDigest = createHash("sha256").update(JSON.stringify(original));
  const digest = createHash("sha256");
  let size = 0;
  for (const key of files) {
    const bytes = await readFile(new URL(key, base));
    size += bytes.length;
    digest.update(key + "\0").update(bytes);
    if (originalAssets.has(key.split("/")[1])) originalDigest.update(key + "\0").update(bytes);
  }
  assert.equal(originalDigest.digest("hex"), fixture.originalCatalogAndLayersSha256);
  assert.equal(digest.digest("hex"), fixture.sha256);
  assert.equal(fixture.bytes, size);
  assert.equal(fixture.photos, 339);
  assert.equal(fixture.masks, 339);
  assert.deepEqual(Object.keys(baseball).map(id => id.replace(/^ba/, "ms")), Object.keys(original["mens-soccer"]));
  assert.ok(["sb51", "sb52", "sb53"].every(id => Object.hasOwn(softball, id)));
  assert.deepEqual(Object.fromEntries(Object.entries(pools).map(([sport, ids]) => [sport, ids.length])), expectedCounts);
  const assets = new Set();
  for (const [sport, rows] of Object.entries(catalog)) for (const [id, record] of Object.entries(rows)) {
    assert.ok(pools[sport].includes(id));
    assert.equal(id, record.asset);
    assert.equal(assets.has(record.asset), false);
    assets.add(record.asset);
    if (sport === "baseball" || sport === "softball") {
      assert.equal(record.fit.length, sport === "baseball" ? 16 : 20);
      assert.ok(record.fit.every(Number.isFinite));
      for (const key of ["collar", "edgeL", "edgeR"]) {
        assert.match(record[key], /^M/);
        assert.doesNotMatch(record[key], /NaN|undefined|Infinity/);
      }
    } else {
      assert.equal(record.box.length, 2);
      for (const box of record.box) {
        for (const key of ["x", "y", "h", "w"]) assert.ok(Number.isFinite(box[key]) && box[key] > 0);
        assert.ok(box.stroke === undefined || box.stroke === false || Number.isFinite(box.stroke) && box.stroke >= 0);
      }
    }
    for (const directory of ["photos", "masks"]) {
      const image = await readFile(new URL(`${directory}/${record.asset}.png`, base));
      assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(image.readUInt32BE(16), 300, `${id} ${directory} width`);
      assert.equal(image.readUInt32BE(20), record.h, `${id} ${directory} height`);
      assert.equal(image[24], 8, "8-bit channels");
      assert.equal(image[25], 6, "lossless RGBA PNG");
    }
  }
  assert.equal(assets.size, 339);
  assert.deepEqual(Object.entries(catalog["womens-soccer"]).filter(([, row]) => row.keeper).map(([id]) => id), keeperPortraits);
  assert.match(await readFile(new URL("OFL.txt", base), "utf8"), /SIL OPEN FONT LICENSE/);
  for (const forbidden of ["review-only", "sources", "references", "preview.html", "qa/", ".zip"]) assert.equal(files.some(file => file.includes(forbidden)), false);
});

test("all approved pools allocate reproducibly, retain saved faces, and reserve goalkeeper portraits", () => {
  for (const [sport, pool] of Object.entries(pools)) {
    const ids = Array.from({ length: pool.length + 2 }, (_, i) => `fictional-${i}`);
    const keepers = sport === "womens-soccer" ? ids.slice(0, keeperPortraits.length) : [];
    const a = allocatePortraits(sport, "private-cosmetic-fixture", ids, {}, keepers);
    assert.deepEqual(a, allocatePortraits(sport, "private-cosmetic-fixture", [...ids].reverse(), {}, keepers));
    assert.deepEqual(a, allocatePortraits(sport, "other-seed", ids, a, keepers));
    for (const id of ids) assert.equal(keeperPortraits.includes(a[id]), keepers.includes(id));
    const assigned = Object.values(a).filter(id => id !== null);
    assert.equal(new Set(assigned).size, pool.length);
    assert.equal(Object.values(a).filter(id => id === null).length, 2);
    const extended = allocatePortraits(sport, "other-seed", [...ids, "new-player"], a, keepers);
    for (const id of ids) assert.equal(extended[id], a[id]);
    assert.equal(extended["new-player"], null);
    assert.throws(() => allocatePortraits(sport, "fixture", ids, { a: pool[0], b: pool[0] }), /repeated/);
  }
  const saved = { first: "ws28", second: "ws29", third: null, field: null };
  const a = allocatePortraits("womens-soccer", "fixture", ["third", "field"], saved, ["first", "second", "third"]);
  assert.equal(a.first, "ws28");
  assert.equal(a.second, "ws29");
  assert.ok(keeperPortraits.slice(2).includes(a.third));
  assert.ok(a.field && !keeperPortraits.includes(a.field));
  assert.throws(() => allocatePortraits("unknown", "fixture", ["p1"]), /Unknown/);
});

class FakeContext {
  constructor(canvas) { this.canvas = canvas; this.calls = []; this.frame = null; }
  drawImage(image) { this.calls.push(["drawImage", image]); this.frame = image.pixels || image.getContext?.("2d").frame || null; }
  getImageData(_x, _y, width, height) { const data = new Uint8ClampedArray(width * height * 4); if (this.frame) data.set(this.frame.subarray(0, data.length)); return { data }; }
  putImageData(frame) { this.frame = new Uint8ClampedArray(frame.data); }
  measureText(text) { return { width: text.length * 50, actualBoundingBoxAscent: 75, actualBoundingBoxLeft: 0, actualBoundingBoxRight: text.length * 50 }; }
  strokeText(text) { this.calls.push(["strokeText", text]); }
  fillText(text) { this.calls.push(["fillText", text]); }
  fillRect() {
    // Each uniform starts by replacing the entire reusable work surface.
    this.calls.length = 0;
    this.frame = Uint8ClampedArray.from([...this.fillStyle.slice(1).match(/../g).map(hex => parseInt(hex, 16)), 255]);
  }
  stroke() { this.calls.push(["stroke", this.strokeStyle, this.lineWidth]); }
  arc(x, y, radius) { this.calls.push(["arc", radius]); }
  save() {} restore() {} translate() {} scale() {} clearRect() {} beginPath() {} lineTo() {} closePath() {}
  fill(path, rule) { this.calls.push(["fill", rule]); }
  rotate() {} clip() {} setLineDash() {}
}
class FakeCanvas {
  constructor() { this.width = 300; this.height = 375; this.dataset = {}; this.attributes = {}; this.isConnected = true; this.context = new FakeContext(this); this.box = { width: 100, height: 125, top: 0, right: 100, bottom: 125, left: 0 }; }
  getContext() { return this.context; }
  setAttribute(key, value) { this.attributes[key] = value; }
  getBoundingClientRect() { return this.box; }
}

function installDOM({ fail = false, pending = null } = {}) {
  const originals = { Image: globalThis.Image, FontFace: globalThis.FontFace, document: globalThis.document, Path2D: globalThis.Path2D };
  const requests = [];
  globalThis.Image = class {
    set src(url) { this.url = String(url); requests.push(String(url)); }
    async decode() {
      if (pending) await pending;
      if (fail) throw Error("missing local photo");
      // Recolor one fabric pixel while preserving the next pixel's face/arm data.
      this.pixels = new Uint8ClampedArray(this.url.includes("/masks/") ? [168, 0, 0, 255, 0, 0, 0, 255] : [0, 0, 0, 255, 56, 78, 90, 255]);
    }
  };
  globalThis.FontFace = class { async load() { return this; } };
  globalThis.Path2D = class {};
  globalThis.document = { fonts: { add() {} }, createElement: () => new FakeCanvas() };
  return { requests, restore() { Object.assign(globalThis, originals); } };
}

test("runtime renders all 339 catalog records under /game/, preserves unmasked pixels and fits long names with leading zeros", async () => {
  const dom = installDOM();
  try {
    const kit = createKit(catalog, "https://robertvandermolen.github.io/game/assets/portraits/index.mjs");
    const canvas = new FakeCanvas();
    for (const [sport, ids] of Object.entries(kit.pools)) for (const portraitId of ids) {
      assert.equal(await kit.renderPortrait(canvas, { sport, portraitId, team: { ...team, name: "A VERY LONG FICTIONAL TEAM NICKNAME" }, number: "02" }), "photo");
      assert.equal(canvas.width, 300);
      assert.equal(canvas.height, catalog[sport][portraitId].h);
      assert.deepEqual([...canvas.context.frame.subarray(4, 8)], [56, 78, 90, 255], "unmasked faces/arms/shoulders remain untouched");
    }
    assert.equal(dom.requests.length, 678);
    assert.equal(new Set(dom.requests).size, 678);
    assert.ok(dom.requests.every(url => url.startsWith("https://robertvandermolen.github.io/game/assets/portraits/")));
    assert.ok(canvas.context.calls.some(([kind, text]) => kind === "fillText" && text === "02"));
    assert.ok(canvas.context.calls.some(([kind, text]) => kind === "fillText" && text === "A VERY LONG FICTIONAL"));
    const normal = catalog["womens-basketball"].wb00;
    await kit.renderPortrait(canvas, { sport: "womens-basketball", portraitId: "wb00", team: { ...team, primary: "#FFFFFF", secondary: "#000000" }, number: "00" });
    assert.equal(canvas.height, normal.h);
    assert.deepEqual([...canvas.context.frame.subarray(0, 3)], [255, 255, 255]);
  } finally { dom.restore(); }
});

test("Varsity and Pinstripe apply the player's colors, lettering, 10px stripe and 7.2px buttons in order", async () => {
  const dom = installDOM();
  try {
    const kit = createKit(catalog, base);
    for (const [sport, portraitId] of [["softball", "sb53"], ["baseball", "ba27"]]) {
      for (const [primary, secondary, number] of [["#69378F", "#EFBB23", "7"], ["#eeeeee", "#224477", "02"]]) {
        const canvas = new FakeCanvas();
        const name = "Emerald Lightning Thunderbolts";
        assert.equal(await kit.renderPortrait(canvas, { sport, portraitId, number, team: { name, primary, secondary } }), "photo");
        assert.deepEqual([...canvas.context.frame.slice(0, 3)], primary.slice(1).match(/../g).map(v => parseInt(v, 16)));
        const work = canvas.context.calls.at(-1)[1].context;
        const stripe = work.calls.findLastIndex(([op, color, width]) => op === "stroke" && color === secondary && width === 10);
        const letters = work.calls.findLastIndex(([op, value]) => sport === "softball" ? op === "fill" && value === "evenodd" : op === "fillText");
        const buttons = work.calls.findLastIndex(([op, radius]) => op === "arc" && radius === 3.6);
        assert.ok(letters >= 0 && letters < stripe && stripe < buttons);
        assert.equal(work.calls.some(([op, , width]) => op === "stroke" && width === 1.1), sport === "baseball");
        if (sport === "baseball") {
          const text = work.calls.filter(([op]) => op === "fillText").map(([, value]) => value).join("");
          assert.equal(text, name.toUpperCase().replaceAll(" ", "") + number);
        }
      }
    }
  } finally { dom.restore(); }
});

test("all seven women's soccer keeper kits contrast with light and dark field uniforms", async () => {
  const dom = installDOM();
  try {
    const kit = createKit(catalog, base);
    for (const portraitId of keeperPortraits) for (const [primary, expected] of [["#101010", [14, 189, 169]], ["#ffffff", [255, 183, 53]]]) {
      const canvas = new FakeCanvas();
      await kit.renderPortrait(canvas, { sport: "womens-soccer", portraitId, number: 1, team: { ...team, primary } });
      assert.deepEqual([...canvas.context.frame.slice(0, 3)], expected);
    }
  } finally { dom.restore(); }
});

test("missing photos and opponents use the jersey fallback, invalid IDs and colors are rejected", async () => {
  const dom = installDOM({ fail: true });
  try {
    const kit = createKit(catalog, "https://robertvandermolen.github.io/game/assets/portraits/index.mjs");
    const canvas = new FakeCanvas();
    assert.equal(await kit.renderPortrait(canvas, { sport: "football", portraitId: "fb00", team, number: "00" }), "jersey");
    const before = dom.requests.length;
    for (const sport of Object.keys(pools)) assert.equal(await kit.renderPortrait(canvas, { sport, portraitId: null, team, number: "02" }), "jersey");
    assert.equal(dom.requests.length, before);
    assert.equal(canvas.height, 375);
    await assert.rejects(kit.renderPortrait(canvas, { sport: "football", portraitId: "wb00", team, number: 1 }), /does not belong/);
    await assert.rejects(kit.renderPortrait(canvas, { sport: "football", portraitId: null, team: { ...team, primary: "red" }, number: 1 }), /colors/);
    await assert.rejects(kit.renderPortrait(canvas, { sport: "football", portraitId: null, team, number: 100 }), /jersey number/);
  } finally { dom.restore(); }
});

test("a superseded runtime decode cannot repaint a canvas after its newer fallback", async () => {
  let finish;
  const dom = installDOM({ pending: new Promise(resolve => { finish = resolve; }) });
  try {
    const kit = createKit(catalog, "https://robertvandermolen.github.io/game/assets/portraits/index.mjs");
    const canvas = new FakeCanvas();
    const old = kit.renderPortrait(canvas, { sport: "football", portraitId: "fb00", team, number: 12 });
    assert.equal(await kit.renderPortrait(canvas, { sport: "baseball", portraitId: null, team, number: "00" }), "jersey");
    finish();
    assert.equal(await old, "superseded");
    assert.equal(canvas.attributes["aria-label"], "Mustangs jersey 00");
    assert.equal(canvas.context.calls.filter(([kind]) => kind === "drawImage").length, 0);
  } finally { dom.restore(); }
});

let wrapperImport = 0;
async function wrapper(renderer) {
  globalThis.__testPortraitRenderer = renderer;
  const source = (await readFile(new URL("../site/assets/player-portraits.js", import.meta.url), "utf8")).replace(/import \{ renderPortrait \} from "\.\/portraits\/index\.mjs(?:\?[^"]+)?";/, "const renderPortrait = globalThis.__testPortraitRenderer;");
  return import(`data:text/javascript;base64,${Buffer.from(source + `\n// ${++wrapperImport}`).toString("base64")}`);
}
function fakeView(canvases, intersection = true) {
  const listeners = new Map();
  const view = { innerWidth: 800, innerHeight: 600, addEventListener: (key, value) => listeners.set(key, value), removeEventListener: key => listeners.delete(key), requestAnimationFrame: fn => { fn(); return 1; }, cancelAnimationFrame() {} };
  let io;
  if (intersection) view.IntersectionObserver = class {
    constructor(callback, options) { this.callback = callback; this.options = options; this.observed = []; io = this; }
    observe(canvas) { this.observed.push(canvas); }
    disconnect() { this.disconnected = true; }
  };
  const root = { ownerDocument: { defaultView: view, createElement: () => new FakeCanvas() }, querySelectorAll: () => canvases, contains: canvas => canvases.includes(canvas) };
  return { root, get io() { return io; }, listeners };
}

test("the app maps saved keys explicitly and exposes all nine approved variants", async () => {
  const { portraitSportFor } = await wrapper(async () => "photo");
  assert.equal(portraitSportFor("basketball"), "womens-basketball");
  assert.equal(portraitSportFor("soccer"), "womens-soccer");
  assert.equal(portraitSportFor("volleyball"), "womens-volleyball");
  for (const sport of Object.keys(pools)) assert.equal(portraitSportFor(sport), sport);
  for (const sport of ["toString", "unknown"]) assert.equal(portraitSportFor(sport), null);
});

test("only intersecting portraits decode, labels use fictional names, and a visible portrait renders once", async () => {
  const calls = [];
  const { createPortraitObserver } = await wrapper(async (staging, args) => { calls.push(args); staging.height = 453; return "photo"; });
  const canvases = [new FakeCanvas(), new FakeCanvas()];
  const env = fakeView(canvases);
  const dispose = createPortraitObserver(env.root, () => ({ sport: "football", portraitId: "fb00", team, number: "02", playerName: "Morgan Vale" }));
  assert.equal(calls.length, 0);
  assert.deepEqual(env.io.options, { root: null, rootMargin: "0px", threshold: 0 });
  env.io.callback([{ target: canvases[0], isIntersecting: true, intersectionRatio: 1 }, { target: canvases[1], isIntersecting: false, intersectionRatio: 0 }]);
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(canvases[0].height, 453);
  assert.equal(canvases[0].attributes["aria-label"], "Fictional player Morgan Vale, Mustangs jersey 02");
  assert.equal(canvases[0].dataset.portraitStatus, "photo");
  env.io.callback([{ target: canvases[0], isIntersecting: true, intersectionRatio: 1 }]);
  await tick();
  assert.equal(calls.length, 1);
  dispose();
  assert.equal(env.io.disconnected, true);
});

test("disposing a view blocks late images even when the same canvas is reused by a later session", async () => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  let count = 0;
  const { createPortraitObserver } = await wrapper(async staging => { const n = ++count; if (n === 1) await pending; staging.height = n === 1 ? 453 : 375; return "photo"; });
  const canvas = new FakeCanvas();
  const oldView = fakeView([canvas]);
  const dispose = createPortraitObserver(oldView.root, () => ({ sport: "football", portraitId: "fb00", team, number: 1 }));
  oldView.io.callback([{ target: canvas, isIntersecting: true, intersectionRatio: 1 }]);
  dispose();
  const newView = fakeView([canvas]);
  const disposeNew = createPortraitObserver(newView.root, () => ({ sport: "football", portraitId: "fb01", team, number: "02" }));
  newView.io.callback([{ target: canvas, isIntersecting: true, intersectionRatio: 1 }]);
  await tick();
  finish();
  await tick();
  assert.equal(canvas.height, 375);
  assert.equal(canvas.context.calls.length, 1);
  assert.match(canvas.attributes["aria-label"], /jersey 02$/);
  disposeNew();
});

test("unexpected rendering errors fall back safely without changing the saved player", async () => {
  const calls = [];
  const { createPortraitObserver } = await wrapper(async (_canvas, args) => { calls.push(args); if (args.portraitId !== null) throw Error("bad ID"); return "jersey"; });
  const canvas = new FakeCanvas();
  const env = fakeView([canvas]);
  const args = { sport: "football", portraitId: "bad-id", team, number: "02" };
  const dispose = createPortraitObserver(env.root, () => args);
  env.io.callback([{ target: canvas, isIntersecting: true, intersectionRatio: 1 }]);
  await tick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].portraitId, null);
  assert.equal(args.portraitId, "bad-id");
  assert.equal(canvas.dataset.portraitStatus, "jersey");
  dispose();
});

test("viewport fallback does not decode offscreen photos and removes listeners on dispose", async () => {
  const calls = [];
  const { createPortraitObserver } = await wrapper(async (_canvas, args) => { calls.push(args); return "photo"; });
  const visible = new FakeCanvas(), below = new FakeCanvas();
  below.box = { width: 100, height: 125, top: 900, bottom: 1025, right: 100, left: 0 };
  const env = fakeView([visible, below], false);
  const dispose = createPortraitObserver(env.root, () => ({ sport: "football", portraitId: "fb00", team, number: "02" }));
  await tick();
  assert.equal(calls.length, 1);
  assert.equal(env.listeners.size, 2);
  dispose();
  assert.equal(env.listeners.size, 0);
});
