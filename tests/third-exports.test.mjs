// No application or transport. Generate real PDF/PPTX bytes and compare
// each edited chart's workbook with its selected, frozen evidence.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {layoutBrief, scaleFor, chartNumber} from "../site/assets/board-brief-layout.js";
import {reportBytes, slideBytes} from "../site/assets/board-brief.js";
import {JSZip} from "../site/assets/vendor/pptxgen.bundle.js?v=4.0.1";
import {ready, sports} from "./fixtures/third.cjs";

const require=createRequire(import.meta.url);
const pdf=require("../site/assets/vendor/pdf-lib.min.js");
const {Data,pick}=require("./fixtures/meetings.cjs");
const models=["PracticeModel","StrategyModel","TicketModel"].every(name=>
  existsSync(new URL("../.local/deployment/"+name+".gs",import.meta.url)));
const file=fileURLToPath(new URL("inspect_board_slides.py",import.meta.url));
const sample="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const doc=await pdf.PDFDocument.create();
const fonts=["Helvetica","Helvetica-Bold","Times-Italic"].map(name=>doc.embedStandardFont(name));
function measure(str,size,bold=false,italic=false) {
  return [...String(str)].reduce((w,c)=>{
    try { return w+fonts[italic?2:Number(bold)].widthOfTextAtSize(c,size); }
    catch { return w+size; }
  },0);
}
function bounds(report) {
  const {pages}=layoutBrief(report,measure);
  assert.equal(pages.length,2);
  assert.equal(pages.flat().filter(m=>m.kind==="opponent").length,2);
  for (const page of pages) {
    const text=page.filter(m=>m.kind==="text");
    assert.equal(page.filter(m=>m.kind==="crest").length,1);
    for (const [i,m] of text.entries()) {
      assert.ok(m.x>=24 && m.x+m.w<=588 && m.y>=24 && m.y<=770 && m.size>=8,m.str+" at "+m.size+" pt");
      assert.doesNotMatch(m.str,/undefined|NaN|Infinity/);
      for(const other of text.slice(0,i)) {
        if(Math.abs(m.y-other.y)<Math.min(m.size,other.size)*.86) {
          assert.ok(m.x+m.w<=other.x+.01||other.x+other.w<=m.x+.01,m.str+" overlaps "+other.str);
        }
      }
    }
  }
  return pages.flat().filter(m=>m.kind==="text").map(m=>m.str).join(" ").replace(/\s+/g," ");
}
function mockArtwork(t) {
  const saved={document:globalThis.document,Image:globalThis.Image,PDFLib:globalThis.PDFLib,fetch:globalThis.fetch};
  t.after(()=>Object.assign(globalThis,saved));
  globalThis.PDFLib=pdf;
  globalThis.fetch=async url=>({ok:true,text:async()=>readFileSync(url,"utf8")});
  globalThis.Image=class {async decode(){}};
  globalThis.document={createElement:()=>{
    const canvas={toDataURL:()=>sample};
    canvas.getContext=()=>({canvas,drawImage(){},scale(){},save(){},restore(){},translate(){},fillText(){},
      measureText:s=>({width:measure(s,12)})});
    return canvas;
  }};
}
test("line scales preserve endpoints, bars keep zero and dollar units remain explicit",()=>{
  const series=[{name:"Attendance",values:[72,76]}],scale={lo:65,hi:85,step:5};
  const c={type:"line",series,format:"percent1",categories:["One","Two"],scale};
  assert.deepEqual(scaleFor(c).ticks,[65,70,75,80,85]);
  assert.ok(scaleFor({...c,type:"column"}).ticks.includes(0));
  assert.ok(scaleFor({...c,type:"bar"}).ticks.includes(0));
  assert.equal(chartNumber({format:"money"},-15000),"-$15,000");
  assert.equal(chartNumber(c,null),"–");
  assert.equal(chartNumber(c,0),"0.0%");
});
test("Week 12 · every sport and graph fits a duplex sheet, nine editable slides with authentic chart data",
  {skip:!models},async t=>{
  mockArtwork(t);
  const Third=require("../backend/apps_script/BoardThird.gs");
  let count=0;
  for (const [i,sport] of sports.entries()) {
    const {state,league}=ready(sport,{variation:i%2,revised:i%2?[25,20,10,5]:undefined});
    const bank=Third.build(state,league);
    Data.validate(bank,12,sport);
    const draft=Data.compose(bank,{});
    assert.match(bounds(draft),/Draft/);
    await assert.rejects(slideBytes(draft),/Choose evidence/);
    for (let n=0;n<Math.max(...bank.groups.map(g=>g.options.length));n++) {
      const ids=pick(bank,n);
      const extra=Data.additionalPlans(bank,ids);
      assert.ok(extra.length);
      assert.throws(()=>Data.compose(bank,{...ids,secondPlan:ids.plan},true));
      const report=Data.compose(bank,{...ids,secondPlan:extra[n%extra.length].id},true);
      const handout=bounds(report);
      for (const str of [report.plan,report.secondPlan,report.story,report.fan,...report.panels.map(p=>p.chart.title)]) {
        assert.ok(handout.includes(str.replace(/\s+/g," ")),str);
      }
      for (const {chart:c} of report.panels) {
        const scale=scaleFor(c);
        if (c.type!=="line") assert.ok(scale.ticks.includes(0));
        assert.ok(c.series.flatMap(s=>s.values).every(v=>v==null || (v>=scale.lo && v<=scale.hi)));
      }
    }
    const choices=pick(bank,i);
    if (i%2===0) {
      choices.secondPlan=Data.additionalPlans(bank,choices)[0].id;
      const cost=bank.groups.find(g=>g.key==="finance");
      choices.finance=cost.options.find(o=>Number.isInteger(o.panel.chart.marker)).id;
    }
    const report=Data.compose(bank,choices,true), pdfBytes=await reportBytes(report);
    const loaded=await pdf.PDFDocument.load(pdfBytes);
    assert.deepEqual(loaded.getPages().map(p=>p.getSize()),[{width:612,height:792},{width:612,height:792}]);
    const crests=[sample,sample];
    const bytes=await slideBytes(report,{logo:sample,rivals:crests,opponents:crests});
    const slides=JSON.parse(execFileSync("python3",[file,"--brief"],{input:bytes,encoding:"utf8"}));
    assert.equal(slides.length,9);
    assert.equal(slides[3].images,3);
    assert.equal(slides[5].images,3);
    assert.ok(slides[0].text.includes(report.story));
    assert.ok(slides[8].text.includes(report.plan));
    assert.ok(slides[8].text.includes(report.fan));
    if(report.secondPlan) assert.ok(slides[8].text.includes(report.secondPlan));
    for(const [j,table] of [[3,report.tactics],[5,report.sales]]) {
      for(const v of table.rows.flat()) assert.ok(slides[j].text.includes(String(v)),String(v));
    }
    const zip=await JSZip.loadAsync(bytes);
    const xml=await Promise.all(zip.file(/^ppt\/charts\/chart\d+\.xml$/)
      .sort((a,b)=>a.name.localeCompare(b.name,"en",{numeric:true})).map(f=>f.async("string")));
    assert.equal(xml.length,5);
    for(const [k,panel] of report.panels.entries()) {
      const slide=slides[[1,2,4,6,7][k]], c=panel.chart;
      const scale=c.format==="percent1"?100:1;
      const values=c.series.map(s=>s.values.map(v=>v===null?null:v/scale));
      if(Number.isInteger(c.marker)) values.push(values[0].map((v,index)=>index===c.marker?v:null));
      assert.deepEqual(slide.charts,[values]);
      if(c.scale) for (const [key,n] of [["min",c.scale.lo],["max",c.scale.hi]]) {
        assert.ok(xml[k].includes('<c:'+key+' val="'+n/scale+'"/>'));
      }
      for(const item of panel.prep) {
        assert.ok(slide.notes.includes(item.source));
        assert.ok(!slide.text.includes(item.task));
      }
      count++;
    }
  }
  t.diagnostic(count+" editable chart caches reconciled to embedded workbooks across "+sports.length+" sports");
});
