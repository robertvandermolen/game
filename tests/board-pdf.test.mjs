// Pure output checks. Use the same PDF writer as the live game with a
// one-pixel image stand-in. No interactive application or server is started.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { layoutReport } from "../site/assets/board-layout.js";
import { reportBytes } from "../site/assets/board-pdf.js";
const require = createRequire(import.meta.url);
const { fixture, selection, sports } = require("./fixtures/board.cjs");
const pdf = require("../site/assets/vendor/pdf-lib.min.js");
const sample = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const doc = await pdf.PDFDocument.create();
const fonts = [doc.embedStandardFont("Helvetica"), doc.embedStandardFont("Helvetica-Bold")];
const measure = (str, size, bold) => Array.from(str).reduce((total, c) =>
  total + fonts[Number(bold)].widthOfTextAtSize(c, size), 0);

function checkPages(report) {
  const layout = layoutReport(report, measure);
  assert.deepEqual([layout.pages.length, layout.width, layout.height], [2, 612, 792]);
  for (const page of layout.pages) {
    const text = page.filter(mark => mark.kind === "text");
    assert.equal(page.filter(mark => mark.kind === "crest").length, 1);
    assert.ok(text.some(mark => mark.str === (report.confirmed ? "CONFIRMED" : "DRAFT")));
    for (const [i,m] of text.entries()) {
      assert.doesNotMatch(m.str, /undefined|NaN|Infinity|league-|organizationId|accessCode|requestId/);
      assert.ok(m.x >= 28 && m.x + m.w <= 584 && m.y >= 28 && m.y <= 764, m.str);
      for (const other of text.slice(0,i)) {
        if (Math.abs(m.y-other.y) < Math.min(m.size,other.size)*.9) {
          assert.ok(other.x >= m.x + m.w || m.x >= other.x + other.w, m.str+" overlaps "+other.str);
        }
      }
    }
  }
  return layout;
}

test("two Letter pages across all four evidence formats, every eligible rate and all sports", async t => {
  const saved = { document:globalThis.document, Image:globalThis.Image, PDFLib:globalThis.PDFLib, fetch:globalThis.fetch };
  t.after(() => Object.assign(globalThis,saved));
  globalThis.PDFLib = pdf;
  globalThis.fetch = async url => ({ ok: true, text: async () => readFileSync(url,"utf8") });
  globalThis.Image = class { async decode() {} };
  globalThis.document = { createElement: () => {
    const canvas = { toDataURL: () => sample };
    canvas.getContext = () => ({ canvas, drawImage(){}, scale(){} });
    return canvas;
  }};
  for (const sport of sports) {
    const { evidence } = fixture(sport, { branding:{ homeCity:"W".repeat(48), nickname:"M".repeat(32) } });
    checkPages({evidence,selection:{},confirmed:false});
    const formats = ["games","distribution","spread","target"];
    for (const [index,source] of ["scouting","history","cost","comparison"].entries()) {
      const choice = selection(evidence,source,formats[index]);
      const report = {evidence,selection:choice,confirmed:true};
      checkPages(report);
      const bytes = await reportBytes(report);
      const loaded = await pdf.PDFDocument.load(bytes);
      assert.deepEqual(loaded.getPages().map(page=>page.getSize()), [{width:612,height:792},{width:612,height:792}]);
      if (!index) assert.deepEqual(await reportBytes(report),bytes);
    }
    const choice=selection(evidence);
    for (const d of evidence.lineups) for (const rate of d.rates)
      checkPages({evidence,selection:{...choice,slotId:d.slotId,rateId:rate.id},confirmed:true});
    for (const stat of evidence.decision.statistics) for (const playingTime of formats)
      checkPages({evidence,selection:{...choice,statisticId:stat.id,playingTime,target:-999999.999},confirmed:true});
  }
});

test("shared scales keep zeros and repeated negatives distinct from missing observations", () => {
  const {evidence} = fixture("womens-volleyball");
  const choice = selection(evidence,"cost","target");
  const stat = evidence.decision.statistics[0];
  choice.statisticId = stat.id;
  choice.target = 0;
  stat.format = "decimal3";
  stat.lowerIsBetter = true;
  stat.starter.values = [-.3,0,0,null,1000000];
  stat.starter.n = 4;
  stat.reserve.values = [null,null,0,null,null];
  stat.reserve.n = 1;
  const report = {evidence,selection:choice,confirmed:true};
  const back = checkPages(report).pages[1];
  assert.ok(back.some(mark=>mark.str==="3 of 4 games"));
  assert.ok(back.some(mark=>mark.str==="1 of 1 game"));
  const dots = back.filter(m=>m.kind==="dot");
  assert.equal(dots.length,5);
  assert.equal(dots[1].x,dots[2].x);
  assert.notEqual(dots[1].y,dots[2].y);
});

test("narrow decimal ranges place each tick and observation at the value it represents", () => {
  const {evidence} = fixture("womens-volleyball");
  const choice = selection(evidence,"history","distribution");
  const stat = evidence.decision.statistics[0];
  choice.statisticId=stat.id;
  stat.format="decimal3";
  stat.starter.values=[.121,.122,.123,.124,.122];
  stat.reserve.values=[.1215,.122,.123,.124,.122];
  const marks=checkPages({evidence,selection:choice,confirmed:true}).pages[1];
  const ticks=marks.filter(m=>m.kind==="text"&&m.y===620);
  assert.deepEqual(ticks.map(t=>t.str),["0.121","0.122","0.123","0.124"]);
  const positions=ticks.map(t=>t.x+t.w/2);
  const dots=marks.filter(m=>m.kind==="dot");
  for (const [i,x] of positions.entries()) {
    assert.ok(dots.some(d=>!d.open&&Math.abs(d.x-x)<1e-6),ticks[i].str);
  }
  assert.ok(dots.some(d=>d.open&&Math.abs(d.x-(positions[0]+positions[1])/2)<1e-6));
});
