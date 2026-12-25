import { metricLegend } from "./stat-help.js?v=20261225-analytics";
// Fixed point-space pages shared by preview, print and PDF.
import {meeting1, selectedEvidence} from "./board-data.js?v=20261223-board";
const ink="#122335", muted="#465563", rule="#BEC9D1", light="#F0F3F5";
const L=38, R=574, W=R-L, finite=Number.isFinite;
const whole=n=>finite(n)?n.toLocaleString("en-US"):"N/A";
const precision=s=>s.format==="integer"?0:s.format==="decimal3"?3:s.format==="percent1"?1:2;
function num(s,value,average=false) {
  if (!finite(value)) return "N/A";
  const places=average&&s.format==="integer"?2:precision(s);
  const text = value.toFixed(places);
  return (s.format === "decimal3" && /^(?:rate:)?(?:battingAverage|onBase|slugging|ops|iso|fieldingPct)$/.test(s.id) ? text.replace(/^0\./, ".") : text)+(s.format==="percent1"?"%":"");
}
function accent(color) {
  // Keep chart marks dark on white paper even for a white or yellow jersey.
  const rgb=color.match(/[a-f\d]{2}/ig).map(c=>parseInt(c,16));
  const luminance=rgb[0]*.299+rgb[1]*.587+rgb[2]*.114;
  return "#"+rgb.map(v=>Math.round(v*Math.min(1,92/Math.max(1,luminance))).toString(16).padStart(2,"0")).join("");
}
function sheet(measure,team) {
  const marks=[], main=accent(team.primaryColor);
  function rect(x,y,w,h,color) { marks.push({kind:"rect",x,y,w,h,color}); }
  function line(x,y,x2,y2,width=.7,color=rule) { marks.push({kind:"line",x,y,x2,y2,width,color}); }
  function dot(x,y,r,open=false) { marks.push({kind:"dot",x,y,r,open,color:main}); }
  function text(value,x,y,size,width,bold=false,color=ink,align="left") {
    const str=String(value??"Unavailable"), extent=measure(str,size,bold);
    const scale=Math.min(1,width/Math.max(extent,.01)), w=extent*scale;
    marks.push({kind:"text",str,x:x-(align==="right"?w:align==="center"?w/2:0),y,size:size*scale,w,bold,color});
  }
  function label(value,x,y,width,align="left") { text(value.toUpperCase(),x,y,9,width,true,muted,align); }
  function paragraph(value,x,y,width,lines=3,size=11) {
    let rows;
    do {
      rows=[""];
      for (const word of (value||"Unavailable").split(/\s+/)) {
        const next=(rows.at(-1)+" "+word).trim();
        if (measure(next,size,false)>width&&rows.at(-1)) rows.push(word);
        else rows[rows.length-1]=next;
      }
      if (rows.length<=lines) break;
      size-=.25;
    } while (size>7);
    rows.forEach((row,i)=>text(row,x,y+i*(size+4),size,width));
  }
  function section(y,no,title,context) {
    text(no,L,y,21,30,true,main);
    line(L+38,y-16,L+38,y+2,1.5,main);
    text(title,L+51,y,21,260,true);
    label(context,R,y-2,210,"right");
    line(L,y+13,R,y+13,.9,ink);
  }
  function pending(y,description) {
    rect(L,y-19,W,54,light);
    label("Draft   /   Selection pending",L+14,y,480);
    text(description,L+14,y+19,12,500);
  }
  return {marks,main,rect,line,dot,text,label,paragraph,section,pending,measure};
}
function furniture(p,{evidence:e,confirmed},def,page) {
  const {team,record}=e;
  p.rect(L,31,W,4,ink);
  p.rect(L,31,148,4,team.primaryColor);
  p.rect(L+148,31,50,4,team.secondaryColor);
  p.marks.push({kind:"crest",x:L,y:48,w:58,h:58});
  p.label(def.title+"    /    "+e.sportLabel+"    /    "+e.seasonLabel,108,60,350);
  if (p.measure(team.name,17,true)<=352) p.text(team.name,108,91,25,352,true);
  else {
    const chars=Array.from(team.name);
    let split=Math.ceil(chars.length/2);
    const space=chars.findIndex((c,i)=>c===" "&&i>=split-3&&i<=split+3);
    if (space>0) split=space;
    const lines=[chars.slice(0,split),chars.slice(split)].map(part=>part.join("").trim());
    const size=Math.min(16,...lines.map(row=>352/p.measure(row,1,true)));
    lines.forEach((row,i)=>p.text(row,108,90+(i-.5)*(size+3),size,352,true));
  }
  const draws=record.draws!=null;
  p.line(476,52,476,99);
  p.label(draws?"Record  /  W-L-D":"Record  /  W-L",R,61,91,"right");
  p.text([record.wins,record.losses,...(draws?[record.draws]:[])].join(" – "),R,91,24,87,true,p.main,"right");
  p.line(L,118,R,118);
  p.line(L,737,R,737,.9,ink);
  p.text(confirmed?"CONFIRMED":"DRAFT",L,756,9,72,true,p.main);
  p.label(def.title+"    /    Management report",L+82,756,325);
  p.text(String(page).padStart(2,"0")+"   /   "+String(def.pages).padStart(2,"0"),R,756,10,78,true,ink,"right");
}

function recruiting(p,{evidence:e,selection:s},{recruit:r,alternative:a}) {
  p.section(154,"01","Recruiting","Week 1   /   Signing");
  if (!r) return p.pending(219,"Signed player and recruiting evidence");
  p.label("Player signed",L,194,235);
  p.text(r.name,L,218,18,245,true);
  p.label("Roster opening",310,194,230);
  p.text(r.positionLabel+"  /  "+r.position,310,218,15,258,true);
  const money=n=>finite(n)?new Intl.NumberFormat("en-US",{style:"currency",currency:e.currency,maximumFractionDigits:0}).format(n):"Unavailable";
  if (s.recruiting==="scouting") {
    p.rect(L,241,W,101,light);
    p.line(305,254,305,330);
    [["Strength",r.strength],["Concern",r.concern]].forEach(([label,note],i)=>{
      const x=52+i*268;
      p.label("Scout’s report   /   "+label,x,262,240);
      p.paragraph(note,x,284,239,4,11);
    });
    p.text("Scouting sample    /    "+whole(r.observedGames)+" games observed",L,364,10.5,W,false,muted);
  } else if (s.recruiting==="comparison") {
    if (!a) return p.pending(265,"Same-position alternative");
    [r,a].forEach((v,i)=>{
      const x=L+i*278;
      p.label(i?"Available alternative":"Signed",x,259,245);
      p.text(v.name,x,280,13,151,true);
      p.text(money(v.cost),x+252,280,12,95,true,p.main,"right");
      p.paragraph(v.history,x,302,251,3,10.5);
    });
    p.line(305,245,305,340);
    p.text("Prior season   /   Recruiting costs in "+e.currency+"   /   Both players were eligible for this opening.",L,364,10,W,false,muted);
  } else if (s.recruiting==="history"||s.recruiting==="cost") {
    const cost=s.recruiting==="cost";
    const part=cost?r.cost:r.played,base=cost?e.startingBudget:r.scheduled;
    const share=finite(part)&&base>0?part/base:null;
    p.label(cost?"Signing cost   /   "+e.currency:"Games played",L,256,215);
    p.text(cost?money(part):whole(part)+" of "+whole(base),L,288,26,211,true,p.main);
    p.label(cost?"Original recruiting budget":"Prior season   /   Production",267,256,305);
    if (cost) p.text(money(base),267,288,26,301,true);
    else p.paragraph(r.history,267,278,305,3,11);
    p.rect(L,324,W,7,"#DDE3E8");
    if (share!=null) p.rect(L,324,W*Math.min(1,share),7,p.main);
    p.text((share==null?"Unavailable":(100*share).toFixed(1)+"%")+(cost?" of the original budget committed to this signing":" of scheduled games played"),L,355,11,W,true);
  } else p.pending(268,"Recruiting evidence");
}

function rateBars(p,y,entries) {
  const values=entries.map(([,c])=>c.value).filter(finite);
  const low=Math.min(0,...values),high=Math.max(0,...values);
  const start=177,end=480,at=v=>start+(end-start)*(v-low)/(high-low||1);
  entries.forEach(([name,c],i)=>{
    const top=y+i*36;
    p.text(name,L,top+10,11,133,true);
    p.line(start,top+6,end,top+6,.75,rule);
    if (finite(c.value)) p.rect(Math.min(at(0),at(c.value)),top,Math.abs(at(c.value)-at(0)),12,i?"#788793":p.main);
    p.text(c.display,R,top+11,14,84,true,ink,"right");
  });
  p.line(at(0),y-5,at(0),y+53,.9,ink);
}

function lineup(p,report,{lineup:d,rate}) {
  p.section(410,"02","Starting lineup","Week 2   /   Prior season");
  if (!d) return p.pending(469,"Starting assignment and statistical comparison");
  p.label(d.label,L,449,196);
  p.text(rate?.label||"Comparison pending",R,449,13,329,true,p.main,"right");
  const entries=[["Starter",d.starter,rate?.starter],["Alternative",d.alternative,rate?.alternative]];
  p.rect(L,469,W,26,light);
  p.label("Role",L+8,486,79);
  p.label("Player",130,486,144);
  p.label(rate?.numeratorLabel||"Total",404,486,127,"right");
  p.label(rate?opportunities(rate.opportunityLabel):"Opportunities",R-8,486,151,"right");
  entries.forEach(([label,player,c],i)=>{
    const y=517+i*36;
    p.text(label,L+8,y,10.5,78,false,muted);
    p.text(player.name,130,y,11.5,143,true);
    if (c) {
      p.text(c.components ? c.components.map(part=>whole(part.numerator)).join(" · ") : whole(c.numerator),404,y,12,96,true,ink,"right");
      p.text(c.components ? c.components.map(part=>whole(part.denominator)).join(" · ") : whole(c.denominator),R-8,y,12,130,true,ink,"right");
    }
    p.line(L,y+12,R,y+12);
  });
  if (!rate) return p.pending(620,"Comparison rate");
  p.label("Rate comparison",L,591,220);
  p.label("Same scale   /   Zero baseline",R,591,210,"right");
  rateBars(p,609,entries.map(([label,player,c])=>[player.name,c]));
  entries.forEach(([label,player,c],i)=>{
    p.text(label,L,687+i*18,10,100,true,muted);
    p.text(c.formula,132,687+i*18,10.5,438,false,muted);
  });
  p.text(metricLegend(rate),L,724,9,W,true,muted);
}

function opportunities(label) {
  if (label.includes("·") || label.includes("×")) return label;
  if (label==="carry") return "Carries";
  if (label==="match") return "Matches";
  if (label==="shot faced") return "Shots faced";
  if (label.endsWith("s")||label==="Sets played") return label;
  return label.endsWith("y")?label.slice(0,-1)+"ies":label+"s";
}
function observations(p,stat,rows) {
  p.rect(L,435,W,28,light);
  p.label("Game",L+10,453,78);
  const columns=[173,295,430,553];
  ["Starter",opportunities(stat.opportunityLabel),"Reserve",opportunities(stat.opportunityLabel)].forEach((value,i)=>p.label(value,columns[i],453,i%2?113:82,"right"));
  for (let g=0;g<5;g++) {
    const y=488+g*33;
    p.text("0"+(g+1),L+10,y,11,49,true,muted);
    rows.forEach(([role,a],i)=>{
      const played=a.participated[g];
      p.text(played?num(stat,a.values[g]):"DNP",columns[i*2],y,12,92,true,ink,"right");
      p.text(played ? whole(a.opportunities[g]) + (a.atBats ? " · " + whole(a.atBats[g]) : "") : "–",columns[i*2+1],y,11,104,false,muted,"right");
    });
    p.line(L,y+10,R,y+10);
  }
  p.text("DNP = no appearance. N/A = unavailable for this statistic. A recorded zero counts.",L,654,10,W,false,muted);
}
function distribution(p,stat,rows,mode,target) {
  const threshold=mode==="target",spread=mode==="spread";
  if (threshold&&!finite(target)) return p.pending(479,"Threshold");
  const values=rows.flatMap(([,a])=>a.values.filter(finite));
  const low=Math.min(...values),high=Math.max(...values);
  // Keep the observed range legible even if the chosen target is far outside it.
  // Tick marks use the same precision as their printed labels. Round the
  // bounds outward, leaving each observation and target at its original value.
  const start=175,end=548,units=10**precision(stat);
  const first=Math.floor(low*units+1e-8),last=Math.ceil(high*units-1e-8);
  const at=v=>low===high||last<=first?(start+end)/2:start+(end-start)*(v*units-first)/(last-first);
  const targetText=threshold?(stat.lowerIsBetter?"At or below ":"At or above ")+whole(target)+(stat.format==="percent1"?"%":""):"";
  p.text(spread?"Range and average":threshold?targetText:"Performance distribution",L,452,14,317,true);
  p.label(spread?"Sample standard deviation":threshold?"Target frequency":"One dot per observation",R,452,213,"right");
  const steps=Math.min(stat.format==="integer"?5:4,last-first);
  const ticks=low===high||steps<=0?[low]:Array.from({length:steps+1},(_,i)=>
    (first+Math.round((last-first)*i/steps))/units);
  for (const v of ticks) {
    const label=num(stat,v);
    p.line(at(v),471,at(v),603,.5,"#D7DFE4");
    p.text(label,at(v),620,10,52,true,muted,"center");
  }
  if (threshold&&target>=low&&target<=high) {
    for (let y=470;y<=594;y+=7) p.line(at(target),y,at(target),y+4,1,muted);
  }
  rows.forEach(([role,a],i)=>{
    const y=518+i*76;
    p.text(role,L,y-17,12,120,true);
    p.line(start,y,end,y,1,rule);
    if (spread) {
      p.line(at(a.lowest),y,at(a.highest),y,4,p.main);
      for (const v of [a.lowest,a.highest]) p.line(at(v),y-7,at(v),y+7,1.4,p.main);
      p.dot(at(a.average),y,5,true);
      const sd=stat.format==="percent1"&&finite(a.sampleSD)?a.sampleSD.toFixed(2)+" pp":num(stat,a.sampleSD,true);
      p.text("SD   "+sd,L,y+2,11,122,true,p.main);
    } else {
      const levels=[];
      for (const v of a.values.filter(finite).sort((a,b)=>a-b)) {
        const x=at(v);
        let level=0;
        while (levels[level]!=null && x-levels[level]<11) level++;
        levels[level]=x;
        p.dot(x,y-level*10,4,i===1);
      }
      const met=a.values.filter(v=>finite(v)&&(stat.lowerIsBetter?v<=target:v>=target)).length;
      p.text(threshold?met+" of "+a.n+(a.n===1?" game":" games"):"Average   "+num(stat,a.average,true),L,y+2,11,124,true,p.main);
    }
  });

  const note=spread?"Lines span the lowest to highest value. Circles mark the average. Sample SD uses n - 1.":
    threshold?"Counts use recorded observations only. Historical frequency does not guarantee future results.":
    "Dots share a scale. Stacked dots show repeated or closely spaced values.";
  p.text(note,L,655,10.5,W,false,muted);
  if (spread) p.text("SD is unavailable below two observations."+(stat.format==="percent1"?"  pp = percentage points.":""),L,672,10,W,false,muted);
  if (threshold) p.text(target<low||target>high?"The selected threshold falls outside the observed range.":"The dashed line marks the selected threshold.",L,672,10,W,false,muted);
}
function decision(p,{evidence:e,selection:s},{statistic:stat}) {
  const d=e.decision;
  p.section(154,"03","Playing time","Week 3   /   Games 1–5");
  p.label("Confirmed decision   /   Future games",L,195,350);
  p.text(({more:"Increase reserve playing time",less:"Reduce reserve playing time",same:"Keep reserve playing time unchanged"})[d.adjustment],L,221,19,W,true,p.main);
  p.text("The opening five games preceded this decision.",L,243,11,W,false,muted);
  p.line(L,263,R,263);
  [d.starter,d.reserve].forEach((player,i)=>{
    const x=L+i*276;
    p.label((i?"Reserve":"Opening starter")+"   /   "+player.position,x,286,250);
    p.text(player.name,x,308,15,252,true);
  });
  if (!stat) return p.pending(365,"Performance statistic and comparison");
  const rows=[["Starter",stat.starter],["Reserve",stat.reserve]];
  rows.forEach(([,a],i)=>{
    const x=L+i*276;
    p.text((a.rate?a.rate.display:whole(a.total))+"   "+stat.label,x,338,12,250,true,p.main);
    p.text(whole(a.n)+(a.n===1?" observation":" observations")+" in 5 games",x,358,10.5,249,false,muted);
    const opp=a.opportunities.filter(finite);
    p.text(a.rate?a.rate.formula:stat.opportunityLabel+"   /   "+(opp.length?whole(opp.reduce((a,b)=>a+b,0)):"N/A"),x,378,10.5,252,false,muted);
  });
  p.line(303,279,303,382);
  p.line(L,401,R,401,1,ink);
  if (!s.playingTime) return p.pending(456,"Performance comparison");
  if (s.playingTime==="games") observations(p,stat,rows);
  else distribution(p,stat,rows,s.playingTime,s.target);
  const unit = metricLegend(stat);
  p.line(L,690,R,690);
  p.text(unit,L,706,9.5,W,true,muted);
  p.text(stat.kind==="rate"?"Overall rate uses pooled opportunities. The average gives each observed game equal weight.":"Only observed performances count.",L,722,9.5,W,false,muted);
}

const layouts={meeting1:{definition:meeting1,resolve:selectedEvidence,sections:{recruiting,lineup,decision}}};
export function layoutReport(report,measure) {
  const {definition,resolve,sections}=layouts[report.meeting||"meeting1"];
  const facts=resolve(report.evidence,report.selection);
  const pages=Array.from({length:definition.pages},(_,i)=>{
    const p=sheet(measure,report.evidence.team);
    furniture(p,report,definition,i+1);
    for (const entry of definition.sections) if (entry.page===i+1) sections[entry.id](p,report,facts);
    return p.marks;
  });
  return {pages,title:definition.title,width:612,height:792};
}
