// Meetings 1 and 2 use four exhibits. Meeting 3 adds the selected story,
// two matchup ledgers and the recommendation. All data comes from the report.
import PptxGenJS from "./vendor/pptxgen.bundle.js?v=4.0.1";
import { finishSlides } from "./board-slide-package.js?v=20261226-room1";
import { teamArt } from "./board-pdf.js?v=20261228-training";
import { palette, meetingTitle, subheading, fanQuote, scaleFor, columnWidths } from "./board-brief-layout.js?v=20261228-offseason";

const L=.56, W=13.333333-2*L, MUTED="50637B", WHITE="FFFFFF", FONT="Arial";
const hex=value=>value.slice(1);
const fmt={integer:"0",decimal1:"0.0",decimal2:"0.00",decimal3:".000",percent1:"0.0%",money:"$#,##0"};
const half=n=>Math.floor(n*2)/2;

function text(ctx, value, name, x, y, w, h, size, style={}) {
  if (!value) return;
  // Measure single-line headings before export. Fit handles a different
  // installed font on the presenting computer.
  if (!style.wrap) size=half(Math.min(size,w*71/Math.max(.01,ctx.measure(value,1,style.bold))));
  ctx.slide.addText(value,{objectName:name,x,y,w,h,margin:0,fontFace:FONT,fontSize:size,
    color:ctx.ink,align:"left",valign:"middle",paraSpaceAfter:0,paraSpaceBefore:0,
    wrap:false,fit:"shrink",...style});
}
function paragraph(ctx, value, name, x, y, w, h, size, style={}) {
  // Allow short context lines to use the space when the slide has no fan
  // or closing plan, while keeping two- and three-line samples legible.
  let lines=1;
  for (;size>=12;size-=.5) {
    let row="";
    lines=1;
    for (const word of value.split(/\s+/)) {
      const next=(row+" "+word).trim();
      if (row && ctx.measure(next,size,style.bold)>w*69) { lines++; row=word; }
      else row=next;
    }
    if (lines*size*1.22<=h*72) break;
  }
  text(ctx,value,name,x,y,w,h,size,{...style,wrap:true});
}

function banner(ctx, index, panel) {
  const {report,art} = ctx;
  if (art.logo) ctx.slide.addImage({data:art.logo,objectName:"Team crest",altText:report.team.name,x:L,y:.12,w:.61,h:.61});
  const title=[report.team.name,report.sportLabel,"Week "+report.week+" Board Report"];
  if (report.week===15 && index>=0) title.push(["Results","Decisions","Lessons","Next season"][index]);
  if (report.week===12 && index>=0) title.push(["Team update","Practice","Game Plan","Attendance","Revenue"][index]);
  if (!report.confirmed) title.push("Draft");
  text(ctx,title.join("    /    ").toUpperCase(),"Team and meeting",L+.75,.22,W-.75,.45,15,
    {bold:true,color:ctx.accent});
  text(ctx,panel.title,"Title",L,.87,W,.63,32,{bold:true});
  const margin=report.metrics[3];
  const description=index===0 && report.week===4 ?
    panel.subtitle+"    /    "+margin.label+"   "+margin.value : subheading(panel);
  const double=ctx.measure(description,18,false)>W*69;
  const longFilm=report.variant==="film-v1" && index>=2 && ctx.measure(description,18,false)>W*130;
  const top=longFilm?2.8:double?2.46:2.12;
  paragraph(ctx,description,"Subtitle",L,1.53,W,top-1.62,18.5,{color:MUTED});
  if (index===0 && report.week===8) {
    // Keep cumulative and period records visible even when the chart
    // compares a selected per-game statistic.
    const summary=report.metrics.map(m=>m.label+"   "+m.value).join("      /      ");
    text(ctx,summary,"Team totals",L,top+.02,W,.4,16,{bold:true,color:ctx.accent});
    return top+.55;
  }
  return top;
}

function chart(ctx,c,area) {
  const percent=c.format==="percent1", stacked=c.type==="stacked", horizontal=c.type==="bar" || stacked;
  const line=c.type==="line", many=c.series.length>1, scale=scaleFor(c);
  const unit=percent?100:1;
  const format=c.format==="integer" && ctx.report.week===12 ? "#,##0" : fmt[c.format] || "0";
  const data=c.series.map(s=>({name:s.name || c.title,labels:c.categories.map(String),
    values:s.values.map(v=>v==null?null:v/unit)}));
  const price=line && !c.timeline && Number.isInteger(c.marker);
  // As in the Film Room, use a real one-point series so a resized chart
  // keeps the marker attached to the original observation.
  if (price) data.push({name:"Selected price "+c.categories[c.marker],labels:c.categories.map(String),
    values:data[0].values.map((v,i)=>i===c.marker?v:null)});
  const {x,y,w,h}=area;
  // A fluctuating line can cross a neighboring point's label. Its exact
  // samples stay available in Edit Data, including the selected price.
  const labels=!c.timeline && (!line || ctx.report.week!==12 && !many);
  const note=ctx.report.week===15?"Final season review":ctx.report.week===12?"Through Week 11":ctx.report.week===4?"Through Game 5":"Through the coached final";
  ctx.charts.push({category:c.title || "Comparison",source:"Source: SM 400, "+meetingTitle(ctx.report)+
    ". "+note+". "+ctx.panel.title+".",rows:c.categories.length,format,percent,
    timeline:!!c.timeline || price,markerSeries:(c.timeline || price) && c.marker!==null ? data.length-1 : null});
  text(ctx,c.title,"Chart measure",x,y,w,.34,15.5,{color:ctx.accent,bold:true,align:"center"});
  const categoryFont=c.categories.length>=7 ? 12 : w<8 ? 13 : 14;
  const padding=scale.step*(horizontal ? .68 : .53);
  // Keep the major ticks anchored on zero in signed margin plots.
  const hi=(scale.hi+(c.scale?0:padding))/unit;
  const lo=(c.scale?scale.lo:scale.lo<0?scale.lo-scale.step:0)/unit;
  ctx.slide.addChart(line?"line":"bar",data,{
    x,y:y+.37,w,h:h-.37,objectName:"Editable "+(c.title || "comparison"),
    showTitle:false,showBorder:false,barDir:horizontal?"bar":"col",barGrouping:stacked?"stacked":"clustered",
    barOverlapPct:stacked?100:0,barGapWidthPct:80,
    chartColors:many?[ctx.accent,stacked?"C5CDD5":"8B9DB2","55677C"]:
      data[0].values.map(value=>!line && !horizontal && value<0?"53697F":ctx.accent),
    catAxisLabelColor:ctx.ink,catAxisLabelFontFace:FONT,catAxisLabelFontSize:categoryFont,
    catAxisLineShow:true,catAxisLineColor:"A7B7C7",catAxisMajorTickMark:"none",
    catAxisOrientation:horizontal?"maxMin":"minMax",catAxisLabelPos:"low",catAxisLabelRotate:0,
    valAxisLineShow:false,valAxisLabelFontFace:FONT,valAxisLabelFontSize:12.5,
    valAxisLabelColor:MUTED,valAxisMajorTickMark:"none",valAxisLabelPos:"low",
    valAxisMinVal:lo,valAxisMaxVal:hi,valAxisMajorUnit:scale.step/unit,
    valAxisLabelFormatCode:format,valLabelFormatCode:format,valGridLine:{color:"D7E0EA",size:.7},
    dataLabelColor:stacked?WHITE:ctx.ink,dataLabelFontFace:FONT,dataLabelFontSize:14.5,
    dataLabelPosition:stacked?"ctr":line?"t":"outEnd",dataLabelFontBold:true,
    dataLabelFormatCode:stacked?format+";-"+format+";;":format,showValue:labels,
    lineDataSymbol:"circle",lineDataSymbolSize:7,lineSize:2.8,showMarker:line,
    showLegend:many || price,legendPos:"b",legendFontFace:FONT,legendColor:ctx.ink,legendFontSize:14,
    showCatName:false,showPercent:false,showSerName:false,showLeaderLines:false,
    ...(price ? {
      chartColors:[ctx.accent,"A24C00"],catAxisLabelFrequency:Math.ceil(c.categories.length/12),
      lineDataSymbol:"none",showMarker:false
    } : c.timeline ? {
      chartColors:[ctx.accent,...(data[1]?.name==="Draw"?["72869B"]:[]),"A24C00"],
      valAxisMinVal:0,valAxisMaxVal:1,valAxisMajorUnit:.25,valAxisLabelFormatCode:"0%",
      catAxisLabelFrequency:Math.ceil(data[0].values.length / 6),
      lineDataSymbol:"none",lineSize:2,showMarker:false
    } : {})
  });
}
function tables(ctx, list, {x,y,w,h}) {
  const rows=list.reduce((sum,t)=>sum+t.rows.length+1,0);
  const gap=.14, headings=list.filter(t=>t.title).length, cap=.37;
  const rowH=Math.min(.82,(h-gap*(list.length-1)-cap*headings)/rows);
  let pos=y+(h-gap*(list.length-1)-cap*headings-rowH*rows)/2;
  for (const [index,t] of list.entries()) {
    if (t.title) {
      text(ctx,t.title,"Exhibit heading",x,pos,w,.32,15,{bold:true,color:ctx.accent});
      pos+=cap;
    }
    const colW=columnWidths(t,w*46,ctx.measure).map(v=>v/46);
    const cells=[t.headers,...t.rows].map((r,i)=>r.map((v,j)=>{
      const bold=i===0||!j;
      const size=half(Math.min(i?17.5:16,rowH*49,(colW[j]-.19)*70/Math.max(1,ctx.measure(String(v),1,bold))));
      return {text:String(v??"–"),options:{bold,align:j?"center":"left",fontSize:Math.max(10.5,size),
        color:i?ctx.ink:WHITE,fill:{color:i?i%2?ctx.pale:"F6F8FA":index?ctx.ink:ctx.accent}}};
    }));
    ctx.slide.addTable(cells,{objectName:t.title || "Evidence",x,y:pos,w,h:rowH*cells.length,
      colW,rowH,valign:"middle",margin:[0,.08,0,.08],fontFace:FONT,fontSize:16,
      border:{type:"solid",pt:.7,color:WHITE},autoPage:false,paraSpaceAfter:0,paraSpaceBefore:0});
    pos+=rowH*cells.length+gap;
  }
}

function portrait(ctx,player,x,y,w,h) {
  const picture=ctx.art.portraits.get(player.id);
  if (!picture) return;
  const scale=Math.min((h-.84)/picture.height,(w-.08)/picture.width);
  const pw=picture.width*scale,ph=picture.height*scale, top=y+(h-ph-.84)/2;
  ctx.slide.addImage({data:picture.data,objectName:"Roster portrait",altText:player.name,x:x+(w-pw)/2,y:top,w:pw,h:ph});
  text(ctx,player.name,"Player",x,top+ph+.07,w,.36,15.5,{align:"center",bold:true});
  text(ctx,player.role,"Role",x,top+ph+.44,w,.34,14.5,{align:"center",color:MUTED});
}

function exhibit(ctx,panel,area,index) {
  const {x,y,w,h}=area, list=panel.tables||[], art=ctx.art.fields.get(index);
  const people=ctx.report.week===15 || index===(ctx.report.week===12?1:2) ?
    (panel.portraits||[]).filter(p=>ctx.art.portraits.has(p.id)).slice(0,2) : [];
  if (art && list.length) {
    const size=Math.min(4.6,h*864/838);
    ctx.slide.addImage({data:art,objectName:"Recorded formation",altText:"Pre-play overhead for the chosen call",
      x,y:y+(h-size*838/864)/2,w:size,h:size*838/864});
    tables(ctx,list,{x:x+size+.31,y,w:w-size-.31,h});
  } else if (panel.chart && list.length) {
    chart(ctx,panel.chart,{x,y,w:w*.52,h});
    tables(ctx,list,{x:x+w*.55,y,w:w*.45,h});
  } else if (panel.chart && people.length) {
    const margin=Math.min(2.45,h*.65);
    people.forEach((player,i)=>portrait(ctx,player,i?x+w-margin+.10:x,y,margin-.10,h));
    chart(ctx,panel.chart,{x:x+margin,y,w:w-margin*people.length,h});
  } else if (panel.chart) chart(ctx,panel.chart,area);
  else if (list.length) tables(ctx,list,area);
}

function contents(ctx,index) {
  const report=ctx.report, panel=report.panels[index];
  ctx.panel=panel;
  ctx.slide=ctx.deck.addSlide();
  ctx.slide.background={color:WHITE};
  const start=banner(ctx,index,panel), fan=report.fanPanel===index, last=index===3;
  const fanAside=fan && panel.chart && !panel.chart.timeline && (last || !panel.portraits?.length) && !panel.tables?.length;
  const bodyW=fanAside?W*.605:W;
  let end=7.24;
  if (last) {
    const height=ctx.measure(report.plan,17.5,true)>W*69 ? .68 : .49;
    end-=height;
    paragraph(ctx,report.plan,"Plan",L,end,W,height,17.5,{bold:true,color:ctx.accent});
    end-=.07;
  }
  if (fan && !fanAside) {
    end-=.96;
    text(ctx,"Fictional fan mail","Fan label",L,end,W,.28,14,{bold:true,color:ctx.accent});
    paragraph(ctx,fanQuote(report),"Fan comment",L,end+.28,W,.64,17.5,{italic:true});
    end-=.09;
  }
  if (panel.caption && !fanAside) {
    const height=ctx.measure(panel.caption,16.5,true)>W*69 ? .64 : .45;
    end-=height;
    paragraph(ctx,panel.caption,"Context",L,end,W,height,16.5,
      {bold:!last&&!fan,color:last||fan?MUTED:ctx.accent});
    end-=.10;
  }
  if (fanAside) {
    const x=L+bodyW+.35, w=W-bodyW-.35;
    text(ctx,"Fictional fan mail","Fan label",x,start+.08,w,.35,15,{bold:true,color:ctx.accent});
    paragraph(ctx,fanQuote(report),"Fan comment",x,start+.54,w,(end-start)*.42,18.5,{italic:true});
    paragraph(ctx,panel.caption,"Context",x,start+(end-start)*.59,w,(end-start)*.4,17,{color:MUTED});
  }
  exhibit(ctx,panel,{x:L,y:start,w:bodyW,h:end-start},index);
  const cues=panel.prep.map(item=>item.task+" "+item.question);
  const sources=panel.prep.map(item=>item.source);
  if (fan) cues.push("Which fact beyond the handout would help you respond to this fan? What is still unknown?");
  if (last) cues.push(report.variant==="film-v1" ?
    "Our staff had 30 minutes. Why did this part of the game deserve that time?" : "What further evidence would change your plan?");
  ctx.notes.push({cues,sources:[...new Set(sources)]});
}

function extendedMeeting(ctx) {
  const {report,art,accent,ink}=ctx;
  const {team,panels}=report;
  function slide(indices) {
    ctx.slide=ctx.deck.addSlide();
    ctx.slide.background={color:WHITE};
    // Links and rehearsal directions stay off the projected slides.
    const prep=indices.flatMap(i=>panels[i].prep);
    ctx.notes.push({cues:[...new Set(prep.map(c=>c.task))],sources:[...new Set(prep.map(c=>c.source))]});
  }
  function metrics(list,y) {
    const w=W/list.length;
    list.forEach(({label,value},i)=>{
      const x=L+i*w;
      text(ctx,String(value),"Total",x,y,w-.15,.74,37,{color:accent,bold:true});
      text(ctx,label,"Measure",x,y+.8,w-.15,.46,17,{color:MUTED,bold:true});
    });
  }
  function selected(index) {
    const panel=panels[index];
    ctx.panel=panel;
    slide([index]);
    const top=banner(ctx,index,panel);
    const height=ctx.measure(panel.caption,17,true)>W*69 ? .78 : .5;
    const bottom=7.22-height;
    exhibit(ctx,panel,{x:L,y:top,w:W,h:bottom-top-.16},index);
    paragraph(ctx,panel.caption,"Context",L,bottom,W,height,17,{color:accent,bold:true});
  }
  function dates(t,teams,logos,indices,description) {
    slide(indices);
    const top=banner(ctx,-1,{title:t.title,subtitle:description});
    teams.forEach((team,i)=>{
      const x=L+i*(W/2), data=logos?.[i];
      if (data) ctx.slide.addImage({data,objectName:"Opponent "+(i+1),altText:team.name,x,y:top,w:.82,h:.82});
      text(ctx,team.name,"Opponent name",x+1,top+.12,W/2-1.25,.56,20,{bold:true,color:ink});
    });
    const end=t.caption ? 6.23 : 5.71;
    tables(ctx,[{...t,title:""}],{x:L,y:top+1,w:W,h:end-top-1});
    if (t.caption) paragraph(ctx,t.caption,"Context",L,end,W,.9,17.5,{color:accent,bold:true});
    else metrics(report.totals,5.73);
  }
  slide([0]);
  if (art.logo) ctx.slide.addImage({data:art.logo,objectName:"Team crest",altText:team.name,x:9.45,y:.9,w:3.3,h:3.3});
  const label="SM 400    /    WEEK "+report.week+"    /    "+report.sportLabel.toUpperCase()+(report.confirmed?"":"    /    DRAFT");
  text(ctx,label,"Course and sport",L,.45,W,.4,16,{bold:true,color:accent});
  if (report.week===15) {
    text(ctx,"Final board meeting","Meeting",L,1.2,8.62,.49,23,{bold:true,color:accent});
    paragraph(ctx,team.name,"Club",L,1.8,8.62,1.35,39,{bold:true});
    paragraph(ctx,meetingTitle(report),"Renewal question",L,3.25,8.62,1.28,32,{color:accent,bold:true});
    metrics(report.metrics,5.61);
    selected(0);
    selected(1);
    selected(2);
    // Each pair uses the same approved roster artwork as the game. A
    // renewal deliberately shows the returning player on both sides.
    slide([3]);
    banner(ctx,-1,{title:"Next season’s roster",subtitle:"Last season and the three confirmed contracts · annual salaries in USD"});
    const width=W/3;
    report.moves.forEach((move,i)=>{
      const x=L+i*width;
      text(ctx,move.position+"   /   "+move.next.role,"Position",x,2.11,width,.37,16,{bold:true,color:accent,align:"center"});
      if (i) ctx.slide.addShape("line",{x,y:2.1,w:0,h:3.57,line:{color:"CAD4DF",width:1.2}});
      for (const [j,person] of [move.prior,move.next].entries()) {
        const left=x+.07+j*width/2,w=width/2-.14;
        text(ctx,j?"Next":"Prior","Season",left,2.53,w,.29,14.5,{color:MUTED,align:"center"});
        const player={...person,role:j?move.salary:move.previousSalary};
        portrait(ctx,player,left,2.89,w,2.72);
        if (!art.portraits.has(person.id)) {
          text(ctx,person.name,"Player",left,3.52,w,.48,16,{bold:true,align:"center"});
          text(ctx,player.role,"Salary",left,4.03,w,.45,15,{color:MUTED,align:"center"});
        }
      }
    });
    metrics(report.totals,5.89);
    selected(3);
    return;
  }
  text(ctx,"The Third Board Meeting","Meeting",L,1.19,8.62,.53,24,{bold:true,color:accent});
  paragraph(ctx,team.name,"Club",L,1.83,8.62,1.42,43,{bold:true});
  paragraph(ctx,report.story,"Selected development",L,3.39,8.62,1.46,23,{color:MUTED});
  metrics(report.metrics,5.61);
  selected(0);
  selected(1);
  dates(report.tactics,report.rivals,art.rivals,[2],"Week 10   /   Game Plan");
  selected(2);
  dates({...report.sales,title:"Two home dates"},report.opponents,art.opponents,[3,4],
    "Week 11   /   Net ticket revenue equals gross sales less discounts and promotion costs.");
  selected(3);
  selected(4);
  slide([report.fanPanel]);
  banner(ctx,-1,{title:report.secondPlan?"Our recommendations":"Our recommendation",subtitle:panels[report.fanPanel].title});
  text(ctx,"BOARD QUESTION","Question label",L,2.53,W,.32,15,{bold:true,color:accent});
  paragraph(ctx,fanQuote(report),"Board question",L,2.9,W,1.45,27,{italic:true});
  if (report.secondPlan) {
    [report.plan,report.secondPlan].forEach((proposal,i)=>{
      const x=L+i*(W+.5)/2, width=(W-.5)/2;
      text(ctx,"PROPOSED ACTION "+(i+1),"Recommendation label "+i,x,4.5,width,.32,15,{bold:true,color:accent});
      paragraph(ctx,proposal,"Recommendation "+i,x,4.93,width,2.24,19.5,{bold:true});
    });
  } else {
    text(ctx,"PROPOSED ACTION","Recommendation label",L,4.97,W,.32,15,{bold:true,color:accent});
    paragraph(ctx,report.plan,"Recommendation",L,5.38,W,1.64,25,{bold:true});
  }
}

export async function slideBytes(report, art={}) {
  if (report.week!==15 && (!report.fan || !report.plan) || report.week===12 && !report.story || report.panels.some(p=>!p || (!p.tables?.length&&!p.chart))) {
    throw new Error("Choose evidence for each slide before downloading.");
  }
  const deck=new PptxGenJS();
  deck.layout="LAYOUT_WIDE";
  deck.author=deck.company="SM 400 Sports Analytics";
  deck.title=meetingTitle(report);
  deck.subject=(report.confirmed?"Confirmed":"Draft")+" Board Report";
  deck.theme={headFontFace:FONT,bodyFontFace:FONT,lang:"en-US"};
  const colors=palette(report.team);
  let g;
  function measure(str,size,bold=false) {
    if (globalThis.document?.createElement) {
      g??=document.createElement("canvas").getContext("2d");
      if (g.measureText) {
        g.font=(bold?"bold ":"")+"48px Arial";
        return g.measureText(str).width * size / 48;
      }
    }
    // Non-browser fixture export.
    return [...str].reduce((sum,c)=>sum+(/[iIl .'’]/.test(c) ? .3 : /[A-ZMW@%]/.test(c) ? .73 : .54)*size,0);
  }
  const ctx={deck,report,art:{portraits:new Map(),fields:new Map(),...art},notes:[],charts:[],measure,
    accent:hex(colors.accent),ink:hex(colors.title),pale:hex(colors.pale)};
  if (report.week===12 || report.week===15) extendedMeeting(ctx);
  else report.panels.forEach((_,i)=>contents(ctx,i));
  return finishSlides(deck,ctx.notes.map(()=>[]),ctx.charts,ctx.notes);
}

export async function slideArtwork(report) {
  const {team,sportKey,panels}=report;
  const crest=await teamArt(team);
  const logo=crest.toDataURL("image/png"), portraits=new Map(), fields=new Map();
  // Only rostered players selected in an archived exhibit can have a photo.
  // No headshots from later roster data or unsigned comparison players.
  const roster=report.week===15 ? panels.flatMap(p=>p?.portraits||[]).concat(report.moves.flatMap(m=>[m.prior,m.next])) :
    panels[report.week===12?1:2]?.portraits||[];
  const people=new Map(roster.map(player=>[player.id,player]));
  if (people.size) {
    const {renderPortrait}=await import("./portraits/index.mjs?v=20261225-analytics");
    await Promise.all(Array.from(people.values(),async player=>{
      if (!/^\d{1,2}$/.test(player.number)) return;
      const canvas=document.createElement("canvas");
      const kit={sport:sportKey,portraitId:player.portraitId??null,number:player.number,
        team:{name:team.nickname||team.name,primary:team.primaryColor,secondary:team.secondaryColor}};
      await renderPortrait(canvas,kit).catch(()=>renderPortrait(canvas,{...kit,portraitId:null}));
      portraits.set(player.id,{data:canvas.toDataURL("image/png"),width:canvas.width,height:canvas.height});
    }));
  }
  for (const [index,panel] of panels.entries()) {
    const d=panel?.diagram;
    if (!d) continue;
    // Draw only the stationary tactical frame for this actual recorded call.
    const {createField}=await import("./coach-motion.js?v=20261225-sideline");
    const canvas=document.createElement("canvas");
    const field=createField(canvas,{...d,sportKey,logos:[crest,null]});
    try {
      field.draw(d.event,"preview",0,d.selection);
      fields.set(index,canvas.toDataURL("image/png"));
    } finally { field.destroy(); }
  }
  const crests=teams=>Promise.all(teams.map(async team=>(await teamArt(team)).toDataURL("image/png")));
  const extra=report.week===12?{opponents:await crests(report.opponents),rivals:await crests(report.rivals)}:{};
  return {logo,portraits,fields,...extra};
}
