// Nonplayable student controller checks. No live accounts or remote services.
import {test} from "node:test";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {controllerHarness, controllerRecord, click} from "./fixtures/controller.mjs";
import {nextStep} from "../site/assets/next-step.js";

function record() {
  const r=controllerRecord("USD","womens-soccer");
  const open={week11:true}, done=Object.fromEntries(Array.from({length:10},(_,i)=>["week"+(i+1),true]));
  r.progression={currentWeek:"week11",completedWeeks:{...done,week11:false},availableWeeks:open,unlockedWeeks:open};
  r.features.ticketOffice=true;
  r.league.complete=true;
  const teams=["student","visitor"].map((id,i)=>({id,name:i?"Blue Pilots":"Home Foxes",nickname:i?"Pilots":"Foxes",
    primaryColor:"#104281",secondaryColor:"#65a3ef",logoId:i?"pilots":"foxes"}));
  const gameId="match-19";
  r.league.ticketOffice={results:[],summary:null,history:[],
    context:{gameId,number:1,round:19,opponentId:"visitor",opponentName:teams[1].name,day:"Friday",headline:"A late start.",
      venue:"Home Field",capacity:1000,min:2,max:26,initial:12,familyPercent:50,giveawayCost:1000,
      curves:{none:[1200,50],giveaway:[1310,50],family:[1350,50]}},
    next:{stage:"pregame",gameId,starterIds:[],teams,home:0,practiceMinutes:[5,10,20,25],
      preview:{teams,fixtures:[{homeId:"student",awayId:"visitor",round:19}]}}};
  return r;
}

test("Ticket Office is gated on all ten prior weeks and its own unlock, including direct visits",()=>{
  for(let i=1;i<=11;i++){
    const r=record();
    if(i===11) r.progression.availableWeeks.week11=false;
    else r.progression.completedWeeks["week"+i]=false;
    const e=controllerHarness(r,390,{hash:"#/ticket-office"});
    assert.equal(e.location.hash,"#/home");
    e.navigate("#/fixture-tickets");
    assert.equal(e.location.hash,"#/home");
    e.navigate("#/front-office");
    assert.equal(e.root.querySelector('[data-route="ticket-office"]'),null);
    e.controller.dispose();
  }
});

test("Continue Week, Front Office, price retention, duplicate guard, failed save recovery and completion",async()=>{
  const r=record(), changes=[];
  let reject;
  const e=controllerHarness(r,1100,{hash:"#/home",methods:{
    saveFixture:change=>new Promise((_,no)=>{changes.push(change);reject=no;})
  }});
  const find=s=>e.root.querySelector(s);
  assert.match(find('[data-assignment-week="11"]').textContent,/Fill the Seats/);
  click(e,find("[data-continue]"));
  assert.equal(e.location.hash,"#/ticket-office");
  click(e,find('[data-to="plus"]'));
  click(e,find('[data-to-promo="family"]'));
  e.navigate("#/front-office");
  click(e,find('[data-route="ticket-office"]'));
  assert.equal(changes.length,0);
  const start=find('[data-to="simulate"]');
  click(e,start);click(e,start);
  assert.equal(changes.length,1);
  assert.equal(changes[0].promotion,"family");
  assert.equal(changes[0].price,13);
  assert.match(find('[data-to="simulate"]').textContent,/Simulating the game/);
  reject(new Error("Interrupted"));
  await wait(5);
  assert.match(e.root.textContent,/Interrupted/);
  assert.ok(!find('[data-to="start"]').disabled);
  assert.equal(Number(find("#to-price").value),13);
  e.controller.dispose();
  r.league.ticketOffice.next.game={};
  assert.equal(nextStep(r).task.page,"fixture-tickets");
  r.progression.currentWeek=null;
  r.progression.completedWeeks.week11=true;
  assert.equal(nextStep(r).task,null);
  assert.equal(nextStep(r).latest,11);
});
