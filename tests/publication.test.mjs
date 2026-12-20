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
    assert.doesNotMatch(name, /(^|\/)(?:\.local|mockups|sources|references|review-only|SM400-Portraits-v3)(\/|$)/i, name);
    assert.doesNotMatch(name, /\.(?:zip|tar|gz|tgz|csv|xlsx|sqlite|env)$/i, name);
    assert.doesNotMatch(name, /(?:access[-_]codes|credentials|snapshot-|store\.json|inventory|preview\.html)/i, name);
    assert.ok((await realpath(path.join(site, name))).startsWith(await realpath(site) + path.sep));
  }
  assert.equal(files.filter((name) => /^assets\/portraits\/photos\/.+\.png$/.test(name)).length, 247);
  assert.equal(files.filter((name) => /^assets\/portraits\/masks\/.+\.png$/.test(name)).length, 247);
  assert.equal(files.some((name) => /assets\/portraits\/(?:photos|masks)\/(?:ba|sb)[0-9]/.test(name)), false);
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
