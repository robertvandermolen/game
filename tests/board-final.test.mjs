// Fictional records and inert export bytes only. No browser or account.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {controllerHarness,click} from "./fixtures/controller.mjs";
import {ready,sports,combinations} from "./fixtures/offseason.cjs";
import {at,League,Board,Data} from "./fixtures/meetings.cjs";
import {renderMeeting} from "../site/assets/meeting.js";
import {validateRecord} from "../site/assets/api.js";
import {layoutBrief,scaleFor} from "../site/assets/board-brief-layout.js";
import {reportBytes,slideBytes} from "../site/assets/board-brief.js";

const require=createRequire(import.meta.url);
const Offseason=require("../backend/apps_script/Offseason.gs");
const Bracket=require("../site/assets/bracket.js");
const pdf=require("../site/assets/vendor/pdf-lib.min.js");
const inspect=fileURLToPath(new URL("inspect_board_slides.py",import.meta.url));
const restricted=["PracticeModel","StrategyModel","TicketModel","TrainingModel"].every(name=>
  existsSync(new URL("../.local/deployment/"+name+".gs",import.meta.url)));
const image="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const doc=await pdf.PDFDocument.create();
const fonts=["Helvetica","Helvetica-Bold","Times-Italic"].map(name=>doc.embedStandardFont(name));
function measure(str,size,bold=false,italic=false) {
  return [...str].reduce((w,c)=>{
    try { return w+fonts[italic?2:Number(bold)].widthOfTextAtSize(c,size); }
    catch { return w+size; }
  },0);
}
function setupArtwork(t) {
  const original={document:globalThis.document,Image:globalThis.Image,PDFLib:globalThis.PDFLib,fetch:globalThis.fetch};
  t.after(()=>Object.assign(globalThis,original));
  globalThis.PDFLib=pdf;
  globalThis.Image=class {async decode(){}};
  globalThis.fetch=async url=>({ok:true,text:async()=>readFileSync(url,"utf8")});
  globalThis.document={createElement:()=>{
    const canvas={toDataURL:()=>image};
    canvas.getContext=()=>({canvas,drawImage(){},scale(){},save(){},restore(){},translate(){},fillText(){},
      measureText:s=>({width:measure(s,12)})});
    return canvas;
  }};
}
function checkLayout(report) {
  const {pages}=layoutBrief(report,measure);
  assert.equal(pages.length,2);
  for (const page of pages) {
    assert.equal(page.filter(m=>m.kind==="crest").length,1);
    const text=page.filter(m=>m.kind==="text");
    for (const [i,m] of text.entries()) {
      assert.ok(m.x>=24 && m.x+m.w<=588 && m.y>=24 && m.y<=770 && m.size>=8,m.str+" · "+m.size+" pt");
      assert.doesNotMatch(m.str,/undefined|NaN|Infinity/);
      for (const n of text.slice(0,i))
        if (Math.abs(m.y-n.y)<Math.min(m.size,n.size)*.86)
          assert.ok(m.x+m.w<=n.x+.01||n.x+n.w<=m.x+.01,m.str+" overlaps "+n.str);
    }
  }
  for (const panel of report.panels.filter(Boolean)) {
    const c=panel.chart,scale=scaleFor(c);
    if (c.type!=="line") assert.ok(scale.ticks.includes(0));
    assert.ok(c.series.flatMap(s=>s.values).every(v=>v==null || v>=scale.lo && v<=scale.hi));
  }
}
async function checkExports(report) {
  const output=await pdf.PDFDocument.load(await reportBytes(report));
  assert.deepEqual(output.getPages().map(p=>p.getSize()),[{width:612,height:792},{width:612,height:792}]);
  assert.match(output.getTitle(),/Should We Renew Your Contract/);
  const portraits=new Map(report.moves.flatMap(m=>[m.prior,m.next]).map(p=>[p.id,{width:300,height:375,data:image}]));
  const slides=JSON.parse(execFileSync("python3",[inspect,"--brief"],{
    input:await slideBytes(report,{portraits,logo:image}),encoding:"utf8"}));
  assert.equal(slides.length,6);
  assert.equal(slides[4].images,7);
  for (const m of report.moves)
    for (const s of [m.prior.name,m.next.name,m.salary,m.previousSalary]) assert.ok(slides[4].text.includes(s));
  for (const [i,panel] of report.panels.entries()) {
    const slide=slides[[1,2,3,5][i]],chart=panel.chart;
    const divisor=chart.format==="percent1"?100:1;
    assert.deepEqual(slide.charts,[chart.series.map(s=>s.values.map(v=>v===null?null:v/divisor))]);
    for (const c of panel.prep) {
      assert.ok(slide.notes.includes(c.source));
      assert.ok(!slide.text.includes(c.task));
    }
  }
}
const flags={boardFinal:true};
const choicesFor=(bank,i)=>Object.fromEntries(bank.groups.map(g=>[g.key,g.options[i%g.options.length].id]));
function saved(state,world,choices,confirm) {
  const boardReports=Board.save(state,world,{type:"boardReport",meetingId:"meeting4",recordedAt:at,
    selection:{version:2,choices},confirm});
  Board.validate(boardReports,state.sportKey);
  return {...state,boardReports};
}

for (const [i,sport] of sports.entries()) test(sport+" · final board choices, history, draft, revision and native exports",
  {skip:!restricted},async t=>{
    const {world,state:prior}=ready(sport,{generatorVersion:i%4+1,variation:i%2});
    const first=Offseason.project(world,prior);
    assert.equal(Board.project(prior,world,null,flags).meeting4,undefined);
    assert.throws(()=>saved(prior,world,{},false),{code:"VALIDATION"});
    const valid=combinations(first).filter(o=>o.affordable);
    const state=Offseason.apply(world,prior,{step:"confirm",picks:valid[i%valid.length].picks});
    const initial=JSON.stringify(state);
    const meeting=Board.project(state,world,null,flags).meeting4;
    const {bank}=meeting.brief;
    const size=JSON.stringify(bank).length;
    assert.ok(size<150000);
    assert.doesNotMatch(JSON.stringify(bank),/"(?:seed|leagueId|accessCode|tolerance|reserveUse|film|syncId|squads|demand|policy)"/);
    assert.deepEqual(Board.project(state,world,null,flags).meeting4,meeting);
    assert.equal(Board.project(state,world,null,{}).meeting4,undefined);
    const {field}=state.playoffs, recap=Bracket.recap(state.playoffs);
    assert.equal(bank.metrics[0].value,field.teams.student.rec);
    const find=id=>bank.groups.flatMap(g=>g.options).find(o=>o.id===id).panel.chart;
    assert.deepEqual(find("wins").series[0].values,field.standings.map(id=>field.teams[id].wins));
    assert.deepEqual(find("bracket").series[0].values,[recap.original,recap.updated]);
    assert.deepEqual(find("payroll").series[1].values,state.offseason.slots.map((slot,j)=>
      slot.players.find(p=>p.id===state.offseason.picks[j]).salary));
    assert.deepEqual(bank.moves.map(m=>m.next.id),state.offseason.picks);
    assert.ok(bank.moves.every(m=>m.next.portraitId===state.offseason.snapshot.roster.find(p=>p.id===m.next.id).portraitId));
    const markup=renderMeeting(meeting,{},{canVisit:()=>true});
    assert.match(markup,/Should We Renew Your Contract/);
    assert.match(markup,/Prepare for Your Meeting/);
    assert.match(markup,/data-week-complete="15"/);
    assert.doesNotMatch(markup,/data-bm-start|fan mail|<textarea/i);
    assert.doesNotMatch(renderMeeting(meeting,{},{readOnly:true}),/data-save-report|data-bm-visit/);
    assert.throws(()=>saved(state,world,{},true),{code:"VALIDATION"});
    assert.throws(()=>saved(state,world,{results:"unavailable"},false),{code:"VALIDATION"});
    const ids=choicesFor(bank,i);
    assert.throws(()=>saved(state,world,{...ids,fan:"results"},true),{code:"VALIDATION"});
    const draft=saved(state,world,{results:ids.results},false);
    const confirmed=saved(draft,world,ids,true);
    const revised=saved(confirmed,world,choicesFor(bank,i+1),false);
    const archive=Board.project(revised,world,null,flags).meeting4.brief;
    assert.deepEqual(archive.bank,bank);
    assert.deepEqual(archive.confirmed.choices,ids);
    assert.deepEqual(archive.draft.choices,choicesFor(bank,i+1));
    assert.equal(JSON.stringify(state),initial);
    assert.equal(JSON.stringify({...revised,boardReports:state.boardReports}),initial);
    checkLayout(Data.compose(bank,{}));
    for (let j=0;j<Math.max(...bank.groups.map(g=>g.options.length));j++)
      checkLayout(Data.compose(bank,choicesFor(bank,j),true));
    setupArtwork(t);
    await checkExports(Data.compose(bank,ids,true));
    t.diagnostic(bank.groups.reduce((n,g)=>n+g.options.length,0)+" exhibits · "+size+" UTF-16 units · "+bank.metrics[2].value);
  });

test("Preparation opens earlier reports, season sources and the finalized roster, preserving unsaved selections",
  {skip:!restricted},t=>{
    globalThis.LeagueCore=League;
    globalThis.Week2Core=require("../backend/apps_script/Week2.gs");
    const storage=require("../backend/apps_script/Core.gs");
    const {world,state,org}=ready("mens-basketball");
    const {picks}=combinations(Offseason.project(world,state)).find(o=>o.affordable);
    const league=Offseason.apply(world,state,{step:"confirm",picks});
    const weeks=Object.fromEntries(Array.from({length:15},(_,i)=>["week"+(i+1),true]));
    const record=validateRecord(storage.publicRecord({gameId:"league-001",state:{
      version:20,sport:org.sport,updatedAt:at,receipts:[],organization:org,league
    }},storage.normalizeFeatures({weeks}).features));
    const methods={saveBoardReport:()=>assert.fail("Navigation must not save")};
    const e=controllerHarness(record,1280,{hash:"#/board-final",methods});
    t.after(()=>e.controller.dispose());
    Object.defineProperty(e.session,"record",{get:()=>record});
    const find=s=>e.root.querySelector(s);
    const choose=selector=>{find(".bm").isConnected=true; click(e,find(selector));};
    for (let i=0;i<4;i++) {
      if (i) choose('[data-bm-step="'+i+'"]');
      choose("[data-bm-option]");
    }
    const targets=new Set(e.root.querySelectorAll("[data-bm-visit]").map(el=>el.dataset.bmVisit));
    for (const key of ["board-report","board-meeting-2","board-meeting-3","training-room","playoffs","offseason","coach","lineup","playing-time"])
      assert.ok(targets.has(key),key);
    for (const key of targets) {
      find(".bm-sources").open=true;
      choose('[data-bm-visit="'+key+'"]');
      assert.notEqual(e.location.hash,"#/board-final",key);
      click(e,find("[data-return-third]"));
      assert.equal(e.location.hash,"#/board-final",key);
      assert.ok(find(".bm-sources").open);
      assert.ok(find('[data-bm-option][aria-pressed="true"]'));
      assert.equal(find(".br-status").textContent,"Unsaved changes");
    }
    t.diagnostic(targets.size+" distinct return paths");
  });
