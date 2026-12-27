// Nonplayable Ticket Office DOM tests. No accounts, network, live games or
// restricted model inputs. The fixture tests exercise the real engine separately.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {ControllerElement} from "./fixtures/controller.mjs";
import {sports} from "./fixtures/tickets.cjs";
import {renderTicketOffice,bindTicketOffice} from "../site/assets/ticket-office.js";
import {venuePalette,seating,createVenue} from "../site/assets/ticket-venue.js";
import {contrastRatio} from "../site/assets/branding.js";

const require=createRequire(import.meta.url);
let canvas;
try{canvas=require("@napi-rs/canvas");}catch(error){if(error.code!=="MODULE_NOT_FOUND")throw error;}

const team={id:"student",name:"West <Campus>",nickname:"Pumas",primaryColor:"#142242",secondaryColor:"#82ccff",logoId:"mustangs"};
function date(n) {
  const opponent={...team,id:"away-"+n,name:"Opponent "+n,logoId:n===1?"foxes":"pilots"};
  const gameId="trial-"+n,teams=[team,opponent];
  const context={gameId,number:n,round:18+n,opponentName:opponent.name,opponentId:opponent.id,venue:"Home & Away",
    day:"Friday",headline:"An evening game.",capacity:1000,min:2,max:24,initial:12,giveawayCost:1400,familyPercent:55,
    curves:{none:[1400,65],giveaway:[1490,64],family:[1495,63]}};
  const next={stage:"pregame",gameId,teams,starterIds:["1","2"],practiceMinutes:[0,30,30,0],
    preview:{teams,fixtures:[{homeId:"student",awayId:opponent.id,round:context.round}]}};
  return {context,next};
}
function page(sport,count=0) {
  const history=Array.from({length:5},(_,i)=>({opponentName:"Visitor "+i,round:3+i*2,price:8+i*2,promotion:"none",
    attendance:950-90*i,capacity:1000,net:(950-90*i)*(8+i*2)}));
  const results=Array.from({length:count},(_,i)=>{
    const {context,next}=date(i+1),{teams,gameId}=next;
    const price=i?14:24,promotion=i?"family":"giveaway";
    const projected=globalThis.TicketMath.project(context,price,promotion);
    const actual=globalThis.TicketMath.totals(context,price,promotion,i?602:0);
    const ticket={context,price,promotion,projected,actual};
    const game={id:gameId,homeId:"student",awayId:context.opponentId,homeScore:2,awayScore:1};
    return {teams,game,gameId,mode:i?"play":"simulate",ticket};
  });
  const pending=count===2?{next:null,context:null}:date(count+1);
  return {sportKey:sport,ticketOffice:{...pending,history,results,summary:count===2}};
}
function screen(league,opts={},view={}) {
  const root=new ControllerElement({}),saves=[],replays=[];
  let stop;
  function redraw() {
    stop?.();
    const html=renderTicketOffice(league,view,opts);
    assert.doesNotMatch(html,/\bNaN\b|undefined|Infinity|\[object Object\]| style="|<script|<Campus>|\boptimal\b|recommended price/i);
    root.innerHTML=html;
    stop=bindTicketOffice(root,league,view,{...opts,save:body=>saves.push(body),replay:id=>replays.push(id),redraw});
  }
  redraw();
  const find=s=>root.querySelector(s),button=k=>find('[data-to="'+k+'"]');
  return {root,view,find,saves,replays,redraw,button,stop:()=>stop(),click:key=>button(key).trigger("click"),
    set:price=>{const node=find("#to-price");node.value=price;node.trigger("input");},
    offer:key=>find('[data-to-promo="'+key+'"]').trigger("click"),
    value:key=>find('[data-to-value="'+key+'"]').textContent};
}

test("arbitrary team colors keep the field labels and all occupied seats distinct",()=>{
  const colors=["#ffffff","#CCCCCC","#041221","#000000","#344c64","#41cd24","#4100a4","#e61922"];
  for(const primaryColor of colors)for(const secondaryColor of colors){
    const p=venuePalette({primaryColor,secondaryColor});
    for(const c of p.seats)assert.ok(contrastRatio(c,p.empty)>=3);
    assert.ok(contrastRatio(p.paint,"#fffdf0")>=4.5);
    assert.ok(contrastRatio(p.accent,"#fffdf0")>=3);
  }
});

for(const sport of sports) {
  test(sport+" · seats stay outside the surface, counts and paint reverse correctly",()=>{
    const {width,height,radius,seats}=seating(sport);
    assert.ok(seats.length>1000);
    assert.equal(new Set(seats.map(({x,y})=>x+","+y)).size,seats.length);
    for(const {x,y} of seats) {
      // Distance from the rounded surface rectangle, including the corners.
      const dx=Math.max(0,Math.abs(x-375)-width/2+radius);
      const dy=Math.max(0,Math.abs(y-210)-height/2+radius);
      assert.ok(Math.hypot(dx,dy)-radius>4);
      assert.ok(x>=4&&y>=4&&x<=746&&y<=416);
    }
    if(canvas) {
      const surface=canvas.createCanvas(1500,840);
      const venue=createVenue(surface,sport,team);
      const ctx=surface.getContext("2d");
      const color=i=>ctx.getImageData(Math.floor(seats[i].x*2),Math.floor(seats[i].y*2),1,1).data;
      const before=color(0);
      for(const ratio of [0,.5,.1,.999,1,.25,0]){
        const filled=venue.paint(ratio);
        assert.equal(filled,Math.round(seats.length*ratio));
        if(filled>0)assert.notDeepEqual(color(filled-1),before);
        if(filled<seats.length)assert.deepEqual(color(filled),before);
      }
    }
  });
  test(sport+" · prices, promotions and historical chart stay local until one game action",()=>{
    const league=page(sport),ui=screen(league),{context,next}=league.ticketOffice;
    assert.equal(ui.root.querySelectorAll("[data-to-promo]").length,3);
    assert.ok(ui.find("[data-simulation]"));assert.ok(ui.find("[data-stat-help]"));
    assert.equal(ui.root.querySelectorAll("[data-to-point]").length,5);
    const point=ui.find('[data-to-point="2"]');
    for(const event of ["click","pointerenter","focus","keydown"])point.trigger(event,{key:"Enter"});
    assert.match(ui.find(".to-detail").textContent,/Visitor 2/);
    for(const promo of ["none","giveaway","family"]){
      ui.offer(promo);
      for(const price of [context.min,context.initial,context.max,context.min+1,context.initial-1]){
        ui.set(price);
        const s=globalThis.TicketMath.project(context,price,promo);
        assert.equal(ui.value("attendance"),s.attendance.toLocaleString("en-US"));
        assert.equal(ui.value("net"),(s.net<0?"−":"")+"$"+Math.abs(s.net).toLocaleString("en-US"));
        assert.equal(ui.value("fill")==="SOLD OUT",s.attendance===context.capacity);
        assert.equal(ui.value("open"),(context.capacity-s.attendance).toLocaleString("en-US"));
      }
    }
    ui.click("plus");ui.click("minus");
    ui.redraw();
    assert.equal(ui.value("price"),"$11");
    assert.equal(ui.find('[data-to-promo="family"]').getAttribute("aria-pressed"),"true");
    assert.deepEqual(ui.saves,[]);
    ui.click("start");ui.click("simulate");
    assert.deepEqual(ui.saves,[{stage:"pregame",step:"start",price:11,promotion:"family",gameId:next.gameId,starterIds:next.starterIds}]);
    ui.stop();
    const read=screen(league,{readOnly:true});
    assert.equal(read.find("#to-price").disabled,true);
    assert.equal(read.button("start"),null);assert.equal(read.button("simulate"),null);
    read.offer("giveaway");assert.deepEqual(read.saves,[]);read.stop();
  });
  test(sport+" · receipts, draft recovery, frozen pricing and both completed dates",()=>{
    const league=page(sport,1),ui=screen(league);
    assert.ok(ui.find(".to-receipt"));assert.equal(ui.value("net"),"−$1,400");
    assert.equal(ui.find("#to-price"),null);ui.click("prepare");
    ui.offer("giveaway");ui.set(7);ui.click("back");ui.click("prepare");
    assert.equal(ui.value("price"),"$7");ui.click("simulate");assert.equal(ui.saves.length,1);
    assert.equal(ui.saves[0].promotion,"giveaway");ui.stop();
    const {next,context}=league.ticketOffice;
    Object.assign(next,{game:{},stage:"call"});
    Object.assign(context,{price:6,promotion:"none",projected:globalThis.TicketMath.project(context,6,"none")});
    const locked=screen(league,{readOnly:true},ui.view);
    assert.equal(locked.value("price"),"$6");assert.ok(locked.find("#to-price").disabled);
    assert.ok(locked.button("inspect"));assert.deepEqual(locked.saves,[]);locked.stop();
    const done=screen(page(sport,2),{completedWeeks:{week11:true},readOnly:true});
    assert.ok(done.find('[data-week-complete="11"]'));
    assert.equal(done.root.querySelectorAll(".to-track").length,10);
    assert.equal(done.find("#to-price"),null);assert.equal(done.find("[data-simulation]"),null);
    done.click("recording/trial-2");assert.deepEqual(done.replays,["trial-2"]);
    done.click("result/0");assert.equal(done.value("net"),"−$1,400");
    done.click("result/1");assert.equal(done.value("attendance"),"602");
    assert.deepEqual(done.saves,[]);done.stop();
  });
}
