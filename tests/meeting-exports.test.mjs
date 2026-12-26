// Nonplayable output checks. Load only fictional completed reports and a
// stand-in raster for the browser artwork. Read the final Office ZIPs.
import {test} from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {reportBytes, slideBytes} from "../site/assets/board-brief.js";
import {layoutBrief, scaleFor} from "../site/assets/board-brief-layout.js";
const require=createRequire(import.meta.url);
const {sample,sports,ready,save,Data,pick,League}=require("./fixtures/meetings.cjs");
const {legacy}=require("./fixtures/legacy-poll.cjs");
const {posted,schedule}=require("./fixtures/film.cjs");
const pdf=require("../site/assets/vendor/pdf-lib.min.js");
const one="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const doc=await pdf.PDFDocument.create();
const fonts=["Helvetica","Helvetica-Bold","Times-Italic"].map(name=>doc.embedStandardFont(name));
function measure(str,size,bold=false,italic=false) {
  return [...String(str)].reduce((s,c)=>{
    try { return s+fonts[italic?2:Number(bold)].widthOfTextAtSize(c,size); }
    catch { return s+size; }
  },0);
}
function chars(value) { return value.replace(/\s+/g," ").trim(); }
function included(haystack, needle) {
  assert.ok(chars(haystack).includes(chars(needle)), "Missing "+needle);
}
function checkPages(report) {
  const layout=layoutBrief(report,measure);
  assert.equal(layout.pages.length,2);
  for(const page of layout.pages) {
    assert.equal(page.filter(mark=>mark.kind==="crest").length,1);
    const labels=page.filter(mark=>mark.kind==="text");
    for(const [i,m] of labels.entries()) {
      assert.ok(m.x>=24 && m.x+m.w<=588 && m.y>=24 && m.y<=770, m.str);
      assert.ok(m.size>0 && Number.isFinite(m.size),m.str);
      for(const other of labels.slice(0,i)) {
        if(Math.abs(m.y-other.y)<Math.min(m.size,other.size)*.82) {
          assert.ok(m.x+m.w<=other.x+.01 || other.x+other.w<=m.x+.01, m.str+" overlaps "+other.str);
        }
      }
    }
  }
  return layout.pages.flat().filter(mark=>mark.kind==="text").map(m=>m.str).join(" ");
}
function slides(bytes) {
  const path=fileURLToPath(new URL("./inspect_board_slides.py", import.meta.url));
  return JSON.parse(execFileSync("python3",[path,"--brief"],{input:bytes,encoding:"utf8"}));
}
function mockArtwork(t) {
  const saved={document:globalThis.document,Image:globalThis.Image,PDFLib:globalThis.PDFLib,fetch:globalThis.fetch};
  t.after(()=>Object.assign(globalThis,saved));
  globalThis.PDFLib=pdf;
  globalThis.fetch=async url=>({ok:true,text:async()=>readFileSync(url,"utf8")});
  globalThis.Image=class {async decode(){}};
  globalThis.document={createElement:()=>{
    const canvas={toDataURL:()=>one};
    canvas.getContext=()=>({canvas,drawImage(){},scale(){},save(){},restore(){},translate(){},fillText(){},
      measureText:s=>({width:measure(s,12)})});
    return canvas;
  }};
}
test("new meetings retain two Letter pages, four editable slides, accurate workbook data and private presenter cues",async t=>{
  mockArtwork(t);
  for(const week of [4,8]) for(const [variation,sport] of sports.entries()) {
    const report=sample(sport,week,{variation});
    report.private="PRIVATE_FIXTURE";
    const handout=checkPages(report);
    const bytes=await reportBytes(report);
    const loaded=await pdf.PDFDocument.load(bytes);
    assert.deepEqual(loaded.getPages().map(p=>p.getSize()),[{width:612,height:792},{width:612,height:792}]);
    const portraits=new Map(report.panels[2].portraits?.map(p=>[p.id,{data:one,width:300,height:375}]));
    const fields=new Map(week===8?[[3,one]]:[]);
    const deck=slides(await slideBytes(report,{logo:one,portraits,fields}));
    assert.equal(deck.length,4);
    assert.ok(deck.every(slide=>slide.images>=1));
    if (report.panels[3].diagram) assert.equal(deck[3].images,2);
    const body=deck.map(s=>s.text).join(" ");
    const notes=deck.map(s=>s.notes).join(" ");
    for (const str of [handout,body,notes]) {
      assert.doesNotMatch(str,/PRIVATE_FIXTURE|NaN|undefined|Infinity|accessCode|sessionHash/);
      if (week===4) assert.doesNotMatch(str,/\b(?:poll|rankings?|standings|Elo|Week [5-8])\b/i);
    }
    for (const str of [handout,body]) {
      included(str,report.fan);
      included(str,report.plan);
    }
    report.panels.forEach((panel,i)=>{
      const slide=deck[i];
      included(slide.text,panel.title);
      for(const cue of panel.prep) {
        included(slide.notes,cue.source);
        included(slide.notes,cue.task);
        included(slide.notes,cue.question);
        assert.equal(handout.includes(cue.task)||body.includes(cue.task),false);
      }
      assert.equal(slide.tables,panel.tables?.length || 0);
      for (const table of panel.tables||[]) for (const row of table.rows) for (const cell of row) {
        included(handout,String(cell));
        included(slide.text,String(cell));
      }
      const c=panel.chart;
      const data=c?[c.series.map(s=>s.values.map(v=>v==null?null:v/(c.format==="percent1"?100:1)))]:[];
      assert.deepEqual(slide.charts,data);
    });
  }
  // Check a previously submitted second vote and the replacement exhibit
  // from a league with a standing ballot, including the exact frozen order.
  for (const submitted of [false,true]) {
    const f = submitted ? legacy("womens-basketball","confirmed") : ready("baseball",8);
    if (submitted) {
      const coach = change => { f.state = League.apply(f.state,f.org,{type:"coach",change}); };
      require("./fixtures/coach.cjs").historicalStart(f);
      for (let index=0;index< 8;index++) coach({stage:"call",step:"choose",index,
        optionId:f.state.coach.game.pending.options[0].id});
      coach({ stage: 'call', step: 'simulate', index: 8, frequency: 0, returnClose: false });
      coach({stage:"finish",step:"finish"});
      coach({stage:"review",step:"review",defend:0,reconsider:2});
    }
    const {bank} = save(f,8);
    const choices = {...pick(bank),ranking:submitted?"votes":"systems",fan:"ranking"};
    save(f,8,choices,true);
    const original=structuredClone(f.state);
    const confirmed=League.validate(f.state,f.org).boardReports.meeting2;
    const report=Data.compose(confirmed.bank,confirmed.confirmed.choices,true);
    const handout=checkPages(report), bytes=await reportBytes(report);
    assert.equal((await pdf.PDFDocument.load(bytes)).getPageCount(),2);
    const deck=slides(await slideBytes(report,{logo:one,fields:new Map([[3,one]])}));
    assert.equal(deck.length,4);
    assert.equal(deck[1].tables,1);
    const panel=report.panels[1];
    for (const text of [handout,deck[1].text]) {
      included(text,panel.title);
      for (const row of panel.tables[0].rows) for (const cell of row) included(text,String(cell));
    }
    for (const cue of panel.prep) included(deck[1].notes,cue.task);
    assert.deepEqual(f.state,original);
  }
});
test("Film Room · nine staff calls through two Letter pages and four editable slides with the full probability history",async t=>{
  mockArtwork(t);
  for (const [i,sport] of sports.entries()) {
    const f = posted(sport,sport==="womens-basketball"?{seed:"film-room-staff-only-basketball-2"}:{});
    const clips = f.state.coach.film.clips;
    assert.ok(clips.length===3 && clips.every(c=>c.owner==="staff"),sport);
    const clip = clips[i%3];
    schedule(f,clip,i%2);
    const {bank}=save(f,8);
    const choices={...pick(bank,i),fan:i%2?"tradeoff":"film"};
    save(f,8,choices,true);
    const saved=League.validate(f.state,f.org).boardReports.meeting2;
    const report=Data.compose(saved.bank,saved.confirmed.choices,true);
    const layout=checkPages(report), handout=await pdf.PDFDocument.load(await reportBytes(report));
    assert.deepEqual(handout.getPages().map(p=>p.getSize()),[{width:612,height:792},{width:612,height:792}]);
    const bytes=await slideBytes(report,{logo:one});
    const deck=slides(bytes);
    assert.equal(deck.length,4);
    const body=deck.map(s=>s.text).join(" ");
    for (const text of [layout,body]) {
      included(text,report.plan);
      included(text,clip.outcome);
      included(text,"Staff call");
      included(text,clips.find(c=>c.id===choices.tradeoff).drill);
      assert.doesNotMatch(text,/NaN|undefined|Infinity|Reconsider|defend call/i);
    }
    report.panels.forEach((panel,index)=>{
      for(const cue of panel.prep) {
        included(deck[index].notes,cue.task);
        included(deck[index].notes,cue.question);
        included(deck[index].notes,cue.source);
        assert.ok(!body.includes(cue.task) && !layout.includes(cue.task));
      }
      const c=panel.chart;
      assert.deepEqual(deck[index].charts,c?[c.series.map(s=>s.values.map(v=>v==null?null:v/(c.format==="percent1"?100:1)))]:[]);
    });
    const series=deck[2].charts[0], rows=f.state.coach.game.tape;
    assert.equal(series[0].length,1+rows.length);
    assert.equal(series.at(-1).filter(x=>x!==null).length,1);
    assert.equal(series.at(-1)[clip.anchor+1],series[0][clip.anchor+1]);
    const { JSZip } = await import("../site/assets/vendor/pptxgen.bundle.js?v=4.0.1");
    const zip=await JSZip.loadAsync(bytes);
    const charts=await Promise.all(zip.file(/^ppt\/charts\/chart\d+\.xml$/).map(file=>file.async("string")));
    const xml=charts.find(text=>text.includes("Play "+(clip.anchor+1)+"<"));
    assert.ok(xml);
    assert.equal(xml.match(/<c:symbol val="circle"/g)?.length,1);
    assert.match(xml,/<c:tickLblSkip val="\d{2,}"/);
    assert.doesNotMatch(xml,/<c:showVal val="1"/);
    t.diagnostic(sport+" · "+rows.length+" events · "+JSON.stringify(bank).length+" chars · "+bytes.length+" PPTX bytes");
  }
});
test("draft previews and extreme team names stay in bounds without publishing prep",async()=>{
  for(const week of [4,8]) {
    const {bank}=save(ready("football",week),week);
    const draft=Data.compose(bank,{});
    const text=checkPages(draft);
    assert.match(text,/Draft/);
    await assert.rejects(slideBytes(draft),/Choose evidence/);
    const r=sample("softball",week,{branding:{homeCity:"W".repeat(48),nickname:"M".repeat(32)}});
    checkPages(r);
  }
});
test("shared charts handle gaps, negative values and near-certain chances",async()=>{
  const report=sample("softball",8);
  const chart={title:"Win chance",type:"bar",format:"percent1",categories:["A","B","C","D"],
    series:[{name:"Win",values:[0,null,.003,99.99]}]};
  report.panels[2].chart=chart;
  const output=checkPages(report);
  included(output,"<0.1%");
  included(output,">99.9%");
  assert.deepEqual(slides(await slideBytes(report))[2].charts,[[[0,null,.003/100,99.99/100]]]);
  const scale=scaleFor({...chart,format:"integer",series:[{values:[-3,0,4]}]});
  assert.ok(scale.ticks.includes(0)&&scale.lo<=-3&&scale.hi>=4);
});
