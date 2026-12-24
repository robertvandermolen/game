import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile, lstat, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const site = fileURLToPath(new URL("../site/", import.meta.url));
async function publishedFiles(directory = site, relative = "") {
  const result = [];
  for (const name of await readdir(directory)) {
    const absolute = path.join(directory, name);
    const info = await lstat(absolute);
    assert.equal(info.isSymbolicLink(), false, "Publication must not follow a private-file symlink");
    const part = relative ? relative + "/" + name : name;
    if (info.isDirectory()) result.push(...await publishedFiles(absolute, part));
    else result.push(part);
  }
  return result;
}

test("publication output excludes source archives, unapproved portraits, private data and reference collections", async () => {
  const files = await publishedFiles();
  for (const name of files) {
    assert.doesNotMatch(name, /(^|\/)(?:\.local|mockups|sources|references|review-only|SM400-Portraits-v3|Uniform-Review|fitting|Varsity|Pinstripe)(\/|$)/i, name);
    assert.doesNotMatch(name, /\.(?:zip|tar|gz|tgz|csv|xlsx|sqlite|env|pdf|cjs)$/i, name);
    assert.doesNotMatch(name, /(?:access[-_]codes|credentials|snapshot-|store\.json|inventory|preview\.html)/i, name);
    assert.ok((await realpath(path.join(site, name))).startsWith(await realpath(site) + path.sep));
  }
  const approved = [
    ...Array.from({ length: 20 }, (_, i) => "ws" + (40 + i)),
    ..."00 01 02 03 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 23 24 25 28 29 35 50 51 52 53".split(" ").map(id => "sb" + id),
    ..."02 03 04 05 06 07 08 09 10 11 13 14 15 16 17 19 20 21 22 23 24 26 27 28 30 31 33 34 35 36 37 38 39 46 47 48 50 51 52 53".split(" ").map(id => "ba" + id),
  ];
  for (const directory of ["photos", "masks"]) {
    const folder = "assets/portraits/" + directory + "/";
    const assets = files.filter(name => name.startsWith(folder)).map(name => name.slice(folder.length));
    assert.equal(assets.length, 339);
    assert.ok(assets.every(name => /^[a-z]{2}\d{2}\.png$/.test(name)));
    assert.deepEqual(assets.filter(name => /^(?:ba|sb|ws[4-9])/.test(name)).sort(), approved.map(id => id + ".png").sort());
  }
  assert.ok(files.includes("assets/portraits/OFL.txt"));
});

test("public configuration retains only the existing Google endpoint and the project site base", async () => {
  const config = JSON.parse(await readFile(path.join(site, "assets/config.json"), "utf8"));
  assert.deepEqual(Object.keys(config), ["apiUrl"]);
  assert.match(config.apiUrl, /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/);
  const html = await readFile(path.join(site, "index.html"), "utf8");
  assert.match(html, /<base href="\/game\/">/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /https:\/\/(?:cdn|fonts)\./);
});
