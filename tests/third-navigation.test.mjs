// Nonplayable student controller. Use public projections from fictional,
// completed seasons. Never initialize an account or serve a browser app.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {createRequire} from "node:module";
import {controllerHarness, controllerRecord, click} from "./fixtures/controller.mjs";
import {validateRecord} from "../site/assets/api.js";
import {nextStep} from "../site/assets/next-step.js";
import {routeAllowed} from "../site/assets/management.js";
import {ready} from "./fixtures/third.cjs";
import {pick, League, at} from "./fixtures/meetings.cjs";
const require=createRequire(import.meta.url);
globalThis.LeagueCore=League;
globalThis.Week2Core=require("../backend/apps_script/Week2.gs");
const storage=require("../backend/apps_script/Core.gs");
const restricted=["PracticeModel","StrategyModel","TicketModel"].every(name=>existsSync(
  new URL("../.local/deployment/"+name+".gs",import.meta.url)));
const page="board-meeting-3";
const entry="#/"+page;
const weeks=Object.fromEntries(Array.from({length:12},(_,i)=>["week"+(i+1),true]));
function project(f,locks={}) {
  const flags=storage.normalizeFeatures({weeks:{...weeks,...locks}}).features;
  return validateRecord(storage.publicRecord({gameId:"league-001",state:{
    version:20,sport:f.org.sport,updatedAt:at,receipts:[],organization:f.org,league:f.state
  }},flags));
}
function access(r) { return routeAllowed({page},r.features,r.league,r.progression); }

test("Week 12 requires its own unlock and every earlier completion, even at the direct route",()=>{
  for(let i=1;i<=12;i++){
    const r=controllerRecord();
    r.features.boardThird=true;
    r.league.complete=true;
    r.league.boardReports={meeting3:{brief:{bank:{groups:[]}}}};
    r.progression={currentWeek:"week12",unlockedWeeks:{...weeks},availableWeeks:{...weeks},completedWeeks:{...weeks,week12:false}};
    assert.equal(access(r),true);
    if(i===12)r.progression.unlockedWeeks.week12=false;
    else r.progression.completedWeeks["week"+i]=false;
    assert.equal(access(r),false);
    const e=controllerHarness(r,390,{hash:entry});
    assert.equal(e.location.hash,"#/home");
    assert.equal(e.root.querySelector('[data-assignment-week="12"]'),null);
    e.navigate("#/front-office");
    assert.equal(e.root.querySelector('[data-route="board-meeting-3"]'),null);
    e.controller.dispose();
  }
});

test("Week 12 Continue, Front Office and reprints keep the third meeting independent",{skip:!restricted},()=>{
  const f=ready("womens-basketball");
  const r=project(f),bank=r.league.boardReports.meeting3.brief.bank;
  assert.equal(nextStep(r).task.page,page);
  const methods={saveBoardReport:()=>assert.fail("Navigation must not save")};
  const e=controllerHarness(r,1280,{hash:"#/home",methods}), find=s=>e.root.querySelector(s);
  assert.match(find('[data-assignment-week="12"]').textContent,/The Third Board Meeting/);
  click(e,find("[data-continue]"));
  assert.equal(e.location.hash,entry);
  assert.ok(find("[data-bm-editor]"));
  assert.equal(find("[data-bm-start]"),null);
  assert.equal(find('[data-save-report="confirm"]').disabled,true);
  const choose=find("[data-bm-option]");
  find(".bm").isConnected=true;
  click(e,choose);
  assert.ok(find('[data-bm-option][aria-pressed="true"]'));
  e.navigate("#/front-office");
  const tile=find('[data-route="board-meeting-3"]');
  assert.ok(tile);
  assert.equal(tile.dataset.bmStart,undefined);
  click(e,tile);
  assert.ok(find('[data-bm-option][aria-pressed="true"]'));
  assert.match(e.root.textContent,/Unsaved changes/);
  e.navigate("#/home");
  click(e,find("[data-continue]"));
  assert.match(e.root.textContent,/Unsaved changes/);
  assert.ok(find('[data-bm-step="1"][aria-pressed="true"]'));
  e.controller.dispose();
  f.state=League.apply(f.state,f.org,{type:"boardReport",meetingId:"meeting3",recordedAt:at,
    selection:{version:2,choices:pick(bank)},confirm:true});
  const confirmed=project(f);
  assert.equal(nextStep(confirmed).task,null);
  const done=controllerHarness(confirmed,390,{hash:"#/home",methods});
  assert.equal(done.root.querySelector("[data-assignment-week]"),null);
  for(const name of ["board-report","board-meeting-2","board-meeting-3"]){
    const link=done.root.querySelector('[data-route="'+name+'"]');
    assert.ok(link,name);
  }
  click(done,done.root.querySelector('[data-route="board-meeting-3"]'));
  assert.ok(done.root.querySelector('[data-week-complete="12"]'));
  assert.ok(done.root.querySelector('[data-bm-export="downloadReport"]'));
  assert.ok(!done.root.querySelector('[data-bm-export="downloadSlides"]').disabled);
  done.controller.dispose();
});

test("Week 12 editing stays local and completion waits for the confirmed save",{skip:!restricted},async()=>{
  const f=ready("football"), sent=[];
  let saved=project(f), acknowledge;
  const methods={saveBoardReport(meetingId,selection,confirm) {
    sent.push({meetingId,selection,confirm});
    return new Promise(resolve=>{
      acknowledge=()=>{
        f.state=League.apply(f.state,f.org,{type:"boardReport",meetingId,selection,confirm,recordedAt:at});
        saved=project(f);
        resolve(saved);
      };
    });
  }};
  const e=controllerHarness(saved,390,{hash:entry,methods}), find=s=>e.root.querySelector(s);
  Object.defineProperty(e.session,"record",{get:()=>structuredClone(saved)});
  const act=selector=>{
    find(".bm").isConnected=true;
    click(e,find(selector));
  };
  for(let i=0;i<8;i++) {
    if(i)act('[data-bm-step="'+i+'"]');
    act("[data-bm-option]");
    if(i===0) {
      assert.equal(sent.length,0);
      act('[data-save-report="draft"]');
      assert.equal(sent[0].meetingId,"meeting3");
      assert.equal(sent[0].confirm,false);
      assert.equal(sent[0].selection.version,2);
      assert.deepEqual(Object.keys(sent[0].selection.choices),["team"]);
      assert.match(find(".working-notice").textContent,/Saving report draft/);
      assert.ok(find('[data-save-report="draft"].is-working'));
      assert.equal(find('[data-bm-option]').disabled,true);
      acknowledge();
      await new Promise(setImmediate);
      assert.match(find(".br-status").textContent,/Saved draft/);
      assert.ok(!find(".working-notice"));
    }
  }
  assert.equal(sent.length,1);
  assert.equal(find('[data-save-report="confirm"]').disabled,false);
  act('[data-save-report="confirm"]');
  assert.equal(find(".br-dialog").open,true);
  assert.equal(sent.length,1);
  const commit=find("[data-commit]");
  commit.onclick({currentTarget:commit});
  assert.equal(sent.length,2);
  assert.equal(sent[1].confirm,true);
  assert.equal(Object.keys(sent[1].selection.choices).length,8);
  assert.ok(!find('[data-week-complete="12"]'));
  assert.equal(find('[data-save-report="confirm"]').getAttribute("aria-busy"),"true");
  assert.match(find(".working-notice").textContent,/Confirming your Board Report/);
  acknowledge();
  await new Promise(setImmediate);
  assert.ok(find('[data-week-complete="12"]'));
  assert.ok(e.document.activeElement===find(".week-status"));
  assert.ok(!find(".working-notice"));
  assert.ok(!find("[data-save-report]"));
  act("[data-bm-switch]");
  assert.ok(find('[data-week-complete="12"]'));
  assert.ok(find('[data-save-report="draft"]'));
  act('[data-bm-option][aria-pressed="false"]');
  const revision=find('[data-bm-option][aria-pressed="true"]').dataset.bmOption;
  for (const previous of ["Unsaved changes","Saved draft"]) {
    if(previous==="Saved draft") {
      act('[data-save-report="draft"]');
      acknowledge();
      await new Promise(setImmediate);
    }
    e.navigate("#/home");
    assert.ok(!find("[data-assignment-week]"));
    assert.match(e.root.textContent,/Week 12 complete/);
    click(e,find('[data-route="board-meeting-3"]'));
    assert.match(find(".br-status").textContent,/Confirmed/);
    assert.match(find("[data-bm-switch]").textContent,/Continue draft/);
    act("[data-bm-switch]");
    assert.equal(find(".br-status").textContent,previous);
    assert.equal(find('[data-bm-option][aria-pressed="true"]').dataset.bmOption,revision);
    assert.ok(find('[data-week-complete="12"]'));
  }
  e.controller.dispose();
});

test("Every preparation destination opens the chosen evidence and returns to unsaved graph selections",{skip:!restricted},t=>{
  const f=ready("womens-soccer");
  const r=project(f),bank=r.league.boardReports.meeting3.brief.bank;
  const group=bank.groups.find(g=>g.key==="practice");
  const athlete=group.options.find(o=>o.panel.portraits?.length);
  assert.ok(athlete);
  const choices={...pick(bank),practice:athlete.id,fan:"practice"};
  f.state=League.apply(f.state,f.org,{type:"boardReport",meetingId:"meeting3",recordedAt:at,
    selection:{version:2,choices},confirm:false});
  const full=project(f);
  const methods={saveBoardReport:()=>assert.fail("Visiting a source must not save")};
  const e=controllerHarness(full,1280,{hash:entry,methods}), find=s=>e.root.querySelector(s);
  const pickOption=selector=>{
    find(".bm").isConnected=true;
    click(e,find(selector));
  };
  pickOption('[data-bm-step="0"]');
  const team=bank.groups[0].options;
  const changed=team[0].id===choices.team ? 1 : 0;
  pickOption('[data-bm-option="'+changed+'"]');
  const profile=athlete.panel.prep.find(c=>c.page.startsWith("player/")).page;
  const measure=athlete.panel.prep.find(c=>c.page.startsWith("practice-report/")).page;
  const targets=new Set(e.root.querySelectorAll("[data-bm-visit]").map(el=>el.dataset.bmVisit));
  assert.deepEqual(targets,new Set(["results","standings","rankings","coaches-poll","player-totals","roster",
    "season-analysis","facility","practice-report","practice-proposal/0","practice-proposal/1",
    "practice-proposal/2","game-plan","scouting/0","scouting/1","ticket-office","ticket-history",
    "ticket/0","ticket/1","ticket-comparison",profile,measure]));
  const destinations={
    results:["results",".final-score"],standings:["home",".season-standings"],
    "player-totals":["home",".season-history"],
    rankings:["game-day?section=elo",".game-day"],"coaches-poll":["coaches-poll",".coaches-poll"],
    roster:["roster",".roster-layout"],"season-analysis":["season-analysis",".season-comparison-controls"],
    facility:["facility",".pf-quote"], "practice-report":["facility",".pf-report"],
    "practice-proposal":["facility",".pf-evidence"],"game-plan":["game-plan",".gp-results"],
    scouting:["game-plan",".gp-review"],"ticket-office":["ticket-office",".ticket-office"],
    "ticket-history":["ticket-office",".to-history"],ticket:["ticket-office",".to-receipt"],
    "ticket-comparison":["ticket-office",".to-report"],
    player:["roster/player/"+profile.split("/")[1]+"?tab=statistics",".profile-sections"]
  };
  for(const key of targets) {
    const [source,id]=key.split("/");
    const [hash,section]=destinations[source];
    find(".bm-sources").open=true;
    pickOption('[data-bm-visit="'+key+'"]');
    assert.equal(e.location.hash,"#/"+hash,key);
    assert.ok(find(section),key+" destination");
    if(source==="scouting")assert.ok(e.root.querySelectorAll(".gp-review")[+id].open);
    if(key==="player-totals") {
      assert.ok(find(section).querySelector("details").open);
      assert.match(find(section).textContent,/Player totals · Through round 20/);
    }
    if(key==="ticket-history")assert.ok(find(".to-history").open);
    if(source==="ticket")assert.ok(find(".to-receipt").textContent.includes("Game "+(+id+1)+" final"));
    if(key===measure) {
      assert.equal(find('[data-pf-field="official"]').value,id);
      assert.ok(find(".pf-panel").querySelector("details").open);
    }
    if(source==="practice-proposal")assert.equal(find('[data-pf-field="proposal"]').value,full.league.practice.proposals[+id].id);
    if(source==="player")assert.ok(e.root.textContent.includes(athlete.panel.portraits[0].name));
    click(e,find("[data-return-third]"));
    assert.equal(e.location.hash,entry);
    assert.ok(find(".bm-sources").open);
    assert.ok(find('[data-bm-option="'+changed+'"][aria-pressed="true"]'));
    assert.match(e.root.textContent,/Unsaved changes/);
  }
  t.diagnostic(targets.size+" distinct source links and return paths");
  e.controller.dispose();
  const restricted=project(f,{week3:false,week5:false,week6:false,week9:false,week10:false,week11:false});
  const after=controllerHarness(restricted,390,{hash:entry,methods});
  assert.equal(after.location.hash,entry);
  assert.ok(after.root.querySelector("[data-bm-cue]"));
  for (const btn of after.root.querySelectorAll("[data-bm-visit]"))assert.match(btn.dataset.bmVisit,/^(roster|player\/)/);
  after.controller.dispose();
});
