// Short chalkboard illustrations. These use the broadcast's uniforms,
// player markers and equipment. There are no play draws or simulated results.
import "./live-film.js?v=20261228-training";
import { liveArt } from "./live-art.js";
import { sportFamily } from "./catalog.js?v=20261221-week2";

const W=320,H=176;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const mix=([x,y],[a,b],t)=>[x+(a-x)*t,y+(b-y)*t];
const quadratic=(start,control,end,t)=>mix(mix(start,control,t),mix(control,end,t),t);
function board(c,art,family) {
  const {line,rect,circle}=art;
  const white="#f5ffffbd", dim="#ffffff19";
  const wood=family==="basketball"||family==="volleyball";
  rect(c,0,0,W,H,wood?"#b9814c":"#1b6653");
  if (wood) {
    for (let j=0;j<H;j+=8) {
      rect(c,0,j,W,7,j%16?dim:"#451a0e14");
      for (let x=(j*13)%84;x<W;x+=84) line(c,x,j,x,j+8,"#51241026",1);
    }
  } else {
    for(let x=0;x<W;x+=80)rect(c,x,0,40,H,"#49a55935");
  }
  if(family==="basketball"){
    rect(c,14,7,292,162,null,0,white,2);
    rect(c,222,57,84,62,"#6d3d2e8c",0,white,2);
    circle(c,222,88,30,null,white,2);
    circle(c,14,88,34,null,white,2);
    c.beginPath();c.moveTo(306,21);c.lineTo(228,21);c.bezierCurveTo(141,21,141,155,228,155);c.lineTo(306,155);
    c.strokeStyle=white;c.lineWidth=2;c.stroke();
    line(c,288,72,288,104,"#fff",5);circle(c,279,88,7,"#fff4","#75260d",4);
  } else if(family==="volleyball"){
    rect(c,0,0,W,H,"#06767f");
    rect(c,12,14,296,148,"#cd8751",0,white,2);
    for(const x of [109,211])line(c,x,14,x,162,white,2);
    rect(c,157,10,6,156,"#162334");
    for(let y=10;y<=168;y+=5)line(c,157,y,163,y,white,1);
    line(c,157,9,157,167,"#fff",2);
    for(const y of [8,168])circle(c,160,y,4,"#ffbe5b");
  } else if(family==="soccer"){
    rect(c,12,6,286,164,null,0,white,2);circle(c,12,88,43,null,white,2);
    circle(c,250,88,26,null,white,2);rect(c,231,35,67,106,"#1c6750",0,white,2);
    rect(c,273,61,25,54,null,0,white,2);rect(c,298,71,13,34,"#ffffff59",0,white,2);
    circle(c,254,88,2,white);
  } else if(family==="football"){
    for(let i=0;i<8;i++) {
      const x=i*40+10;
      line(c,x,0,x,H,white,1.4);
      for(const y of [56,120])for(let j=1;j<5;j++)line(c,x+8*j,y,x+8*j,y+5,white,1);
      for(const y of [14,166])art.label(c,String(20+i*5>50?45:20+i*5),x,y,13,white);
    }
    line(c,106,0,106,H,"#6ec9ff",3);line(c,186,0,186,H,"#ffce65",3);
  } else {
    const soft=family==="softball";
    rect(c,0,0,W,H,soft?"#b67749":"#936444");
    for(let i=0;i<8;i++)line(c,0,i*25,W,i*25-16,"#ffdcaf14",8);
    for(const y of [50,126])rect(c,220,y-14,57,28,null,0,white,2);
    line(c,250,88,144,-18,white,2);line(c,250,88,144,194,white,2);
    const x=soft?83:57;
    circle(c,x,88,soft?38:34,"#a35936",soft?white:"#77472a",2);
    rect(c,x-5,69,5,38,white);
    c.beginPath(); c.moveTo(238,79); c.lineTo(248,79);c.lineTo(257,88);c.lineTo(248,97);c.lineTo(238,97);
    c.closePath();c.fillStyle="white";c.fill();
  }
  // Vignette keeps the route legible on a bright floor.
  rect(c,0,0,W,H,"#04172a30");
}

export function paintTactic(canvas,coach,second,percent,t) {
  const ctx=canvas.getContext("2d"), sport=sportFamily(coach.sportKey);
  const art=liveArt(coach,null);
  const {marker,ball,line}=art;
  const players=coach.players.map((roster,i)=>coach.starters[i].map(id=>roster.find(p=>p.id===id)).filter(Boolean));
  const ink=second?"#ffcf68":"#93efff";
  function player(point,role,ours=true,active=false,n=0) {
    const lineup=players[+!ours];
    const athlete=lineup.filter(p=>p.position===role)[n]||lineup[n];
    marker(ctx,...point,athlete?.number||"",ours,active?13:11,active);
  }
  function route(a,b,d,weight=1) {
    function draw(color,width){
      ctx.beginPath();ctx.moveTo(...a);ctx.quadraticCurveTo(...b,...d);
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    const width=(2+percent*.04)*weight;
    draw("#02142394",width+2);ctx.setLineDash([6,6]);draw(ink,width);ctx.setLineDash([]);
  }
  function send(point,size=6,angle=0) { ball(ctx,...point,sport,size,angle); }
  ctx.save();ctx.scale(canvas.width/W,canvas.height/H);ctx.lineCap=ctx.lineJoin="round";
  board(ctx,art,sport);
  const a=ease(t/.68),b=ease((t-.59)/.41);
  if(sport==="basketball") {
    const start=[60,92],control=second?[103,36]:[158,62],end=second?[139,31]:[249,82];
    route(start,control,end);
    if(second)route(end,[226,23],[279,88],.6);
    player([246,130],"PF",false);player([255,51],"C",false);player([131,103],"PG",false);
    player([118,147],"SF");player([191,129],"PF");player([277,139],"C");
    player(mix([109,51],second?[112,87]:[164,30],a),"SG");
    const point=quadratic(start,control,end,a);
    player(point,"PG",true,true);
    send(quadratic([point[0]+14,point[1]-2],second?[226,23]:[267,75],[279,88],b),6+Math.sin(Math.PI*b)*2,t*10);
  } else if(sport==="football") {
    const start=[34,115],control=[134,120],end=[223,74];
    const snap=[55,74],target=[263,43];
    if(second)route(snap,[161,15],target);
    else route(start,control,end);
    for(let i=0;i<4;i++){
      player([90,43+i*25],"OL",true,false,i);
      player([121,43+i*25],"DL",false,false,i);
    }
    player([224,115],"DB",false);
    player(mix([171,46],second?[210,66]:[176,67],a),"LB",false);
    const qb=mix([71,80],snap,a), rb=quadratic(start,control,end,a);
    player(qb,"QB",true,second);
    player(second?mix(start,[64,134],a):rb,"RB",true,!second);
    player(mix([88,15],target,ease(t)),"WR",true,second);
    send(second?quadratic(qb,[161,15],target,ease((t-.28)/.72)):
      mix(qb,[rb[0]+10,rb[1]-7],ease(t/.18)),6,t*7);
  } else if(sport==="soccer") {
    const start=[46,92],end=second?[263,22]:[247,91],control=second?[135,12]:[152,95];
    route(start,control,end);
    player([287,89],"GK",false);player([213,56],"DEF",false);player([202,121],"DEF",false, false,1);
    player(mix([118,43],second?[187,35]:[156,69],a),"MID",false);
    player([41,92],"MID");player([102,141],"MID",true,false,1);
    player(mix([156,119],second?[242,106]:[269,140],a),"FWD");
    player(mix([118,62],end,ease(t)),"FWD",true,true,1);
    send(quadratic(start,control,end,ease(t)),6,t*13);
  } else if(sport==="volleyball"){
    const start=[118,116],end=second?[146,76]:[142,30];
    const control=second?[136,101]:[96,42];
    route(start,control,end);route(end,[210,92],[278,128],.68);
    player([121,122],"S");player([43,81],"L");player([50,132],"OPP");
    player(mix([81,37],[138,30],second ? .35 : a),"OH",true,!second);
    player(mix([99,80],[139,77],second?a:.28),"MB",true,second);
    player([184,47],"OH",false);player([182,102],"MB",false);player([254,75],"L",false);
    const set=quadratic(start,control,end,a);
    send(quadratic(set,[210,92],[278,128],b),6+Math.sin(a*Math.PI)*(second?2:4),t*12);
  } else {
    const soft=sport==="softball",x=soft?83:57;
    const start=[x+17,88],end=second?[252,105]:[252,83],control=second?[209,soft?78:45]:[162,84];
    route(start,control,end);
    player([x,88],"P",true,true);player([288,91],"C");
    player([249,48],"IF",false);
    const theta=-2.5+ease((t-.55)/.4)*4;
    line(ctx,242,56,242+38*Math.cos(theta),56+38*Math.sin(theta),"#523218",6);
    line(ctx,242,56,242+38*Math.cos(theta),56+38*Math.sin(theta),"#ffdc95",4);
    const progress=ease((t-.08)/(second ? .89 : .67));
    send(quadratic(start,control,end,progress),7,t*24);
  }
  ctx.restore();
}

export function previewTactics(root,coach) {
  const surfaces=[...root.querySelectorAll("[data-gp-tactic]")];
  if(!surfaces[0]?.getContext)return {update(){},dispose(){}};
  let animation;
  return {
    update(value) {
      cancelAnimationFrame(animation);
      const start=performance.now();
      const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
      function paint(ms) {
        const elapsed=ms-start,rest=reduced||elapsed>=4400;
        surfaces.forEach((canvas,i)=>{
          const share=i?100-value:value;
          const progress=rest||!share ? .58 : clamp((elapsed%2200-95)/1760);
          paintTactic(canvas,coach,!!i,share,progress);
          canvas.style.opacity=String(.45+.55*share/100);
        });
        if(!rest)animation=requestAnimationFrame(paint);
      }
      paint(start);
    },
    dispose(){cancelAnimationFrame(animation);}
  };
}
