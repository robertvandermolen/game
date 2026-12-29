// Version 2 uses the same Letter page instructions for the canvas, PDF and
// print dialog. Only the selected public exhibits enter these instructions.
const ink = "#172535", muted = "#4A5867", rule = "#B8C4CF", grid = "#D4DDE5";
const L = 36, R = 576, W = R - L;
const finite = Number.isFinite;
export const meetingTitle = report => report.week===15 ? "Should We Renew Your Contract?" : "Board Meeting " + report.week / 4;
export const fanQuote = report => report.fan ? "“" + report.fan.replace(/^[“"]|[”"]$/g, "") + "”" : "";
export const subheading = panel => [panel.intro, panel.subtitle].filter(Boolean).join(" ");

export function palette(team) {
  // Preserve hue but maintain value contrast on pale jerseys and in grayscale.
  const channels = color => color.slice(1).match(/../g).map(c => parseInt(c, 16));
  const mix = values => "#" + values.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const primary = channels(team.primaryColor), secondary = channels(team.secondaryColor);
  const tone = ([r,g,b]) => .299*r + .587*g + .114*b;
  const base = tone(primary) > 207 && tone(secondary) < 137 ? secondary : primary;
  const factor = Math.min(1, 82 / Math.max(1, tone(base)));
  const dark = base.map(c => c * factor);
  return { accent: mix(dark), title: mix(dark.map((v,i) => v * .46 + [9,17,28][i])),
    pale: mix(dark.map(v => 234 + v * .08)), series: ["#C5CDD5", "#718396"] };
}

// Pick a common zero-based scale, including negative observations. Stacks
// share a baseline and count a category's total just once.
export function scaleFor(chart) {
  // Only a line may use a nonzero lower bound. Keep the exact range the
  // student saw, including its endpoints, in both downloadable formats.
  if (chart.scale && (chart.type==="line" || chart.scale.lo<=0 && chart.scale.hi>=0)) {
    const {lo,hi,step} = chart.scale;
    const count = Math.round((hi-lo)/step);
    return {lo,hi,step,ticks:Array.from({length:count+1},(_,i)=>Number((lo+i*step).toFixed(8)))};
  }
  const stacked = chart.type === "stacked";
  const values = stacked ? chart.categories.map((_, i) =>
    chart.series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0)) :
    chart.series.flatMap(s => s.values.filter(finite));
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const unit = chart.format === "decimal3" ? .001 : chart.format === "decimal2" ? .01 :
    ["decimal1","percent1"].includes(chart.format) ? .1 : 1;
  const raw = (hi - lo || 1) / 5;
  const place = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(unit, [1,2,2.5,5,10].find(n => n * place >= raw) * place);
  const increment = Math.ceil(step / unit - 1e-8) * unit;
  const min = Math.floor(lo / increment + 1e-8);
  const max = Math.ceil(hi / increment - 1e-8) || (lo < 0 ? 0 : 1);
  const value = n => Number((n * increment).toFixed(6));
  return { lo:value(min), hi:value(max), step:increment, ticks:Array.from({length:max-min+1},(_,i)=>value(i+min)) };
}

export function chartNumber(chart, n) {
  if (!finite(n)) return "–";
  const { format } = chart;
  if (format === "money") return n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
  if (format === "integer" && Math.abs(n)>=1000) return n.toLocaleString("en-US");
  if (format === "percent1" && n>0 && n<.05) return "<0.1%";
  if (format === "percent1" && n>=99.95 && n<100) return ">99.9%";
  const digits = ({ decimal3:3, decimal2:2, decimal1:1, percent1:1 })[format] ?? 0;
  const str = n.toFixed(digits);
  return (format === "decimal3" ? str.replace(/^(-?)0\./, "$1.") : str) + (format === "percent1" ? "%" : "");
}
const number=chartNumber;

function page(report, measure) {
  const marks = [], {accent,pale,series} = palette(report.team);
  function line(x, y, x2, y2, width = .7, color = rule) {
    marks.push({kind:"line",x,y,x2,y2,width,color});
  }
  function rect(x, y, w, h, color) {
    marks.push({kind:"rect", x,y,w,h,color});
  }
  function text(value, x, y, size, width, bold = false, color = ink, align = "left", squeeze = 1, italic = false) {
    const str = String(value ?? "–");
    if (!str) return;
    const extent = measure(str,size,bold,italic) * squeeze;
    const scale = Math.min(1, width/Math.max(extent,.01)), w = extent*scale;
    marks.push({kind:"text",str,x:x-(align==="right"?w:align==="center"?w/2:0),y,size:size*scale,
      w,bold,color,italic,squeeze:squeeze===1 ? undefined : squeeze});
  }
  function prose(value, size, maxLines, color = ink, italic = false) {
    if (!value) return {height:0, draw(){}};
    let rows;
    while (true) {
      rows = [""];
      for (const word of value.split(/\s+/)) {
        const test = (rows.at(-1) + " " + word).trim();
        if (rows.at(-1) && measure(test,size,false,italic)>W) rows.push(word);
        else rows[rows.length-1]=test;
      }
      if (rows.length <= maxLines || size <= 10) break;
      size -= .25;
    }
    const leading = size * 1.29;
    return { height:rows.length*leading, draw(top) {
      rows.forEach((row,i)=>text(row,L,top+size+i*leading,size,W,false,color,"left",1,italic));
    }};
  }
  return {marks,measure,line,rect,text,prose,accent,pale,colors:[accent,...series]};
}

function masthead(p, report, n) {
  const {team, sportLabel, week} = report;
  const film = report.variant === "film-v1";
  const title = week === 15 ? ["Season review","Looking ahead"] : week === 12 ? ["Since Meeting 2","Ticket Office"] :
    week === 4 ? ["First five games","Personnel decisions"] : ["Since Meeting 1",film?"Film Room":"Coaching review"];
  const topic = week === 15 ? ["Final board meeting","Final board meeting"] : week === 12 ? ["The Third Board Meeting","Home dates and outlook"] :
    week === 4 ? ["Team performance","Roster report"] : ["Team development",film?"Practice plan":"Game decisions"];
  p.text("SM 400     /     WEEK " + week + " BOARD REPORT", L,36,10,243,true,p.accent);
  p.text((sportLabel + "     /     " + topic[n-1]).toUpperCase(),R,36,10,290,true,muted,"right");
  p.line(L,47,R,47,1.7,p.accent);
  p.marks.push({kind:"crest",x:L,y:52,w:43,h:43});
  const name=team.name.toUpperCase(), width=336;
  if (p.measure(name,24,true) * .62 < width) {
    p.text(name,87,85,30,width,true,ink,"left",.62);
  } else {
    const chars=Array.from(name), mid=Math.round(chars.length/2);
    const space=chars.findIndex((c,i)=>i>=mid-8&&i<=mid+8&&c===" ");
    const cut=space<0?mid:space+1;
    [chars.slice(0,cut),chars.slice(cut)].forEach((line,i)=>
      p.text(line.join("").trim(),87,71+19*i,19,width,true,ink,"left",.69));
  }
  p.text(title[n-1],R,82,15,147,true,p.accent,"right",.91);
  p.line(L,752,R,752);
  p.text("SM 400 Sports Analytics     /     " + team.name,L,769,9.3,373,true,muted);
  p.text((report.confirmed ? "Confirmed" : "Draft") + "     /     " + n + "   /   2",R,769,9.3,157,true,muted,"right");
}

function chartLegend(p, chart, y, left, width) {
  const multiple = chart.series.length>1;
  const label = chart.title || (!multiple ? chart.series[0].name : "");
  const sizes = multiple ? chart.series.map(s=>p.measure(s.name,10.2,false)+27) : [];
  const total = sizes.reduce((s,n)=>s+n,0), space = Math.min(label ? width*.55 : width,total);
  p.text(label,left,y+10,11.2,width-space-5,true,p.accent);
  let x=left+width-space;
  sizes.forEach((size,i)=>{
    const w=space*size/total;
    if (chart.type==="line" && !chart.timeline) {
      const color=i?muted:p.accent;
      p.line(x,y+6,x+11,y+6,1.5,color);
      p.marks.push({kind:"dot",x:x+5.5,y:y+6,r:3,open:!!i,color});
    } else p.rect(x,y+2,11,8,p.colors[i]);
    p.text(chart.series[i].name,x+16,y+10,10.2,w-20,false,muted);
    x+=w;
  });
}
function columns(p, c, area, scale) {
  const {x,y,w,h}=area, n=c.categories.length, count=c.series.length;
  const labels=c.categories.map(label=>String(label).split("\n"));
  const multi=labels.some(parts=>parts.length>1);
  const line=c.type==="line", dense=line && (n>8 || c.statKey==="ticketAttendance");
  const marked=line && Number.isInteger(c.marker);
  const offset=Math.max(...scale.ticks.map(t=>p.measure(number(c,t),9.5,false)))+10;
  const edge=marked?10:0;
  const left=x+offset+edge, top=y+(dense?6:15), bottom=y+h-(multi?32:19)-(scale.lo<0?13:0);
  const gap=(w-offset-2*edge)/n, bar=Math.min(62,gap*.71/count);
  const point=v=>bottom-(bottom-top)*(v-scale.lo)/(scale.hi-scale.lo);
  const baseline=point(0);
  const tickGap=(bottom-top)/(scale.ticks.length-1);
  scale.ticks.forEach((t,i)=>{
    if (tickGap<10 && i!==0 && i!==scale.ticks.length-1 &&
        (i%2 || i===scale.ticks.length-2)) return;
    const yy=point(t);
    p.line(left,yy,x+w,yy,t===0 ? .8 : .6,t===0?muted:grid);
    p.text(number(c,t),left-7,yy+3.3,9.5,offset-7,false,muted,"right");
  });
  labels.forEach(([first,second],i)=>{
    const mid=left+gap*(i+.5), base=y+h-(multi?17:4);
    if (marked) {
      // Every price remains a point at its true spacing. Reserve room for
      // the selected price even when it falls close to another tick.
      const stride=Math.ceil(38/gap);
      if (i!==c.marker && (i%stride || Math.abs(i-c.marker)<stride)) return;
    }
    p.text(first,mid,base,10.3,marked?34:gap-3,true,marked && i===c.marker?p.accent:ink,"center");
    if(second) p.text(second,mid,base+13,9.8,gap-3,false,muted,"center");
  });
  c.series.forEach((s,j)=>{
    s.values.forEach((value,i)=>{
      const mid=left+gap*(i+.5), yy=point(value??0), isLine=c.type==="line";
      const center=mid+(isLine?0:(j-(count-1)/2)*bar);
      const negative=value<0, color=p.colors[j];
      if (isLine && finite(value)) {
        if(i && finite(s.values[i-1])) p.line(mid-gap,point(s.values[i-1]),mid,yy,2.1,j?muted:p.accent);
        if (!marked) p.marks.push({kind:"dot",x:mid,y:yy,r:3.3,open:!!j,color:j?muted:p.accent});
      } else if (finite(value) && value!==0) {
        p.rect(center-bar*.48,Math.min(yy,baseline),bar*.96,Math.abs(yy-baseline),negative&&count===1?muted:color);
      }
      // For two lines the marks and exact axis provide the comparison. Do
      // not place labels from two nearly identical values on top of each other.
      if (!isLine || count===1 && !dense && !marked) p.text(s.labels?.[i] || number(c,value),center,
        yy+(isLine ? (negative?14:-7) : (negative?11:-4)),10.6,count>1?bar-1:gap-4,true,j||negative?muted:p.accent,"center");
    });
  });
  if (marked) {
    const xx=left+gap*(c.marker+.5), yy=point(c.series[0].values[c.marker]);
    p.line(xx,yy,xx,bottom,1.3,muted);
    p.marks.push({kind:"dot",x:xx,y:yy,r:4.8,open:true,color:p.accent});
  }
}
function bars(p, c, area, scale) {
  const {x,y,w,h}=area, stacked=c.type==="stacked", rows=c.categories.length, count=c.series.length;
  const label=(s,i)=>s.labels?.[i] || number(c,s.values[i]);
  const maxLabel=Math.max(...c.series.flatMap(s=>c.categories.map((_,i)=>p.measure(label(s,i),10.5,true))));
  const margin=Math.min(w*.30,Math.max(72,...c.categories.map(v=>p.measure(String(v),11,true)+16)));
  const left=x+margin+(scale.lo<0?Math.min(maxLabel+6,80):0);
  const right=x+w-(stacked?19:Math.min(w*.29,maxLabel+5));
  const bottom=y+h-19, row=(bottom-y)/rows;
  const point=v=>left+(right-left)*(v-scale.lo)/(scale.hi-scale.lo);
  scale.ticks.forEach(t=>{
    p.line(point(t),y,point(t),bottom,.7,t===0?rule:grid);
    p.text(number(c,t),point(t),bottom+13,9.5,(right-left)/scale.ticks.length,false,muted,"center");
  });
  c.categories.forEach((name,i)=>{
    const cy=y+row*(i+.5), bh=Math.min(29,row*.76/(stacked?1:count));
    p.text(String(name).replaceAll("\n"," "),x,cy+3.7,11.4,margin-7,true);
    let start=0;
    c.series.forEach((s,j)=>{
      const value=s.values[i], yy=cy+(stacked?0:bh*(j-(count-1)/2));
      const a=point(start), b=point(start+(value??0)), width=Math.abs(b-a);
      if(width) p.rect(Math.min(a,b),yy-bh*.42,width,bh*.84,p.colors[j]);
      const size=Math.min(10.7,bh*.75);
      if (stacked) {
        if (width>8) p.text(label(s,i),(a+b)/2,yy+.34*size,size,width-3,true,j?ink:"#FFFFFF","center");
        start+=value??0;
      } else {
        const neg=value<0;
        p.text(label(s,i),b+(neg?-4:4),yy+.34*size,size,neg?b-x-margin-4:x+w-b-4,true,ink,neg?"right":"left");
      }
    });
  });
}
// The timeline has many more observations than our comparison charts.
// Keep them all, labeling only the scale and the practice marker.
function timeline(p,c,{x,y,w,h}) {
  const end=c.categories.length-1, high=y+27, bottom=y+h-18;
  const xx=i=>x+36+(w-51)*i/end, yy=v=>bottom-(bottom-high)*v/100;
  const colors=[p.accent,"#72869B"], marker="#A24C00";
  const lines=c.series.slice(0,c.marker===null ? undefined : -1);
  chartLegend({...p,colors:c.marker===null?colors:[...colors.slice(0,lines.length),marker]},c,y,x,w);
  [0,50,100].forEach(t=>{
    p.line(xx(0),yy(t),xx(end),yy(t),.7,grid);
    p.text(t+"%",xx(0)-6,yy(t)+3.2,9.5,30,false,muted,"right");
  });
  [0,.25,.5,.75,1].forEach(portion=>{
    const i=Math.round(end*portion);
    p.text(i||"Start",xx(i),bottom+14,9.8,34,false,muted,"center");
  });
  lines.forEach(({values},j)=>{
    for(let i=1;i<=end;i++) p.line(xx(i-1),yy(values[i-1]),xx(i),yy(values[i]),j?1.2:1.7,colors[j]);
  });
  if (c.marker!==null) {
    const i=c.marker, dot={kind:"dot",x:xx(i),y:yy(lines[0].values[i]),r:5.3};
    p.marks.push({...dot,color:"#FFFFFF"},{...dot,color:marker,r:3.9});
  }
}
function plot(p, chart, area) {
  if (chart.timeline) return timeline(p,chart,area);
  chartLegend(p,chart,area.y,area.x,area.w);
  const draw=["bar","stacked"].includes(chart.type)?bars:columns;
  draw(p,chart,{...area,y:area.y+20,h:area.h-20},scaleFor(chart));
}

// Header and body widths follow the actual values. A line score can have
// extra innings. A forecast comparison may have long, named alternatives.
export function columnWidths(table, width, measure) {
  const widths=table.headers.map((label,i)=>Math.max(18,measure(String(label),10.4,true)+12,
    ...table.rows.map(row=>measure(String(row[i]??"–"),11,i===0)+12)));
  const total=widths.reduce((a,b)=>a+b,0);
  const extra=Math.max(0,width-total);
  return widths.map((v,i)=>v*Math.min(1,width/total)+extra*((i===0 ? .18 : 0)+.82/widths.length));
}
function tables(p, list, {x,y,w,h}) {
  const rows=list.reduce((n,t)=>n+t.rows.length+1,0);
  const captions=list.filter(t=>t.title).length;
  const gap=list.length>1?9:0;
  const rowH=Math.min(list.length>1?25:34,(h-gap*(list.length-1)-captions*19)/rows);
  let top=y+(h-rowH*rows-captions*19-gap*(list.length-1))/2;
  for(const t of list) {
    const widths=columnWidths(t,w,p.measure);
    if (t.title) {
      p.text(t.title.toUpperCase(),x,top+11,10,w,true,p.accent);
      top+=19;
    }
    [t.headers,...t.rows].forEach((row,i)=>{
      if(!i) p.rect(x,top,w,rowH,p.pale);
      let col=x;
      row.forEach((v,j)=>{
        const size=Math.min(i?11.4:10.5,rowH*.65);
        p.text(v,col+(j?widths[j]/2:6),top+rowH/2+size*.34,size,widths[j]-9,!i||!j,i?ink:p.accent,j?"center":"left");
        col+=widths[j];
      });
      top+=rowH;
      p.line(x,top,x+w,top,.6);
    });
    top+=gap;
  }
}

function panel(p, data, index, top, end, opening=false, placeholder="Choose evidence") {
  p.line(L,top,R,top);
  p.text("0"+(index+1),L,top+28,21,23,true,p.accent,"left",.72);
  if (opening && data?.chart) {
    // The score and record already appear immediately above the graph.
    const c=data.chart, caption=p.prose(data.caption,10.7,2,muted);
    const legend=c.series.length>1?222:0;
    p.text(c.title,L+31,top+28,18.9,W-31-legend,true,ink,"left",.90);
    if (legend) chartLegend(p,{...c,title:""},top+16,R-legend,legend);
    columns(p,c,{x:L,y:top+42,w:W,h:end-top-caption.height-65},scaleFor(c));
    caption.draw(end-caption.height-10);
    return;
  }
  p.text(data?.title || placeholder,L+31,top+28,18.9,W-31,true,ink,"left",.90);
  if (!data) return;
  const summary=p.prose(subheading(data),12.1,3), caption=p.prose(data.caption,10.7,3,muted);
  summary.draw(top+36);
  caption.draw(end-caption.height-10);
  const area={x:L,y:top+36+summary.height+8,w:W,h:end-top-36-summary.height-caption.height-29};
  const list=data.tables||[];
  if(data.chart && list.length) {
    plot(p,data.chart,{...area,w:W*.5});
    tables(p,list,{...area,x:L+W*.53,w:W*.47});
  } else if(data.chart) plot(p,data.chart,area);
  else if(list.length) tables(p,list,area);
}

// The reader can follow the executive questions across a single duplex
// sheet. Keep all six salary figures visible even on a statistical exhibit.
function finalMeeting(report,a,b) {
  const heading=(page,label,top)=>{
    page.rect(L,top,W,23,page.pale);
    page.text(label.toUpperCase(),L+8,top+16,11.4,W-16,true,page.accent);
  };
  function metrics(page,list,y) {
    list.forEach(({label,value},i)=>{
      const x=L+i*W/4;
      page.text(value,x,y,20,W/4-6,true,page.accent,"left",.88);
      page.text(label,x,y+15,10.5,W/4-6,true,muted);
    });
  }
  metrics(a,report.metrics,122);
  heading(a,"What did you accomplish?",151);
  panel(a,report.panels[0],0,174,462,false,"Select a season result");
  panel(a,report.panels[1],1,462,752,false,"Select a decision");
  heading(b,"What did you learn?",100);
  panel(b,report.panels[2],2,123,370,false,"Select a comparison");
  heading(b,"Why should we renew your contract?",370);
  panel(b,report.panels[3],3,393,617,false,"Select next season’s evidence");
  b.line(L,617,R,617);
  tables(b,[{...report.contracts,title:""}],{x:L,y:622,w:W,h:78});
  metrics(b,report.totals,725);
}

// Five selected exhibits share a duplex sheet. The financial ledger is
// fixed so the audience can always see price, costs and both actual nets.
function thirdMeeting(report,a,b) {
  function exhibit(p,index,top,end) {
    const data=report.panels[index];
    const sections=["Team update","Week 9 practice","Week 10 Game Plan","Week 11 attendance","Week 11 revenue"];
    p.line(L,top,R,top);
    p.text("0"+(index+1),L,top+21,18.5,23,true,p.accent,"left",.72);
    p.text(data?.title || sections[index],L+28,top+21,17,W-160,true,ink,"left",.9);
    if (!data) {
      p.text("Choose a graph for this section.",L+28,top+43,11,W-28,false,muted);
      return;
    }
    p.text(sections[index].toUpperCase(),R,top+20,9.6,128,true,muted,"right");
    const summary=p.prose(data.subtitle,10.7,2);
    const note=p.prose(data.caption,10,2,muted);
    summary.draw(top+26);
    note.draw(end-note.height-6);
    const y=top+30+summary.height;
    const c=data.chart,h=end-y-note.height-9;
    if (c.type==="bar" && c.series.length===2) {
      // A revised schedule needs eight bars. Small multiples keep the
      // minute labels legible while giving both games the same scale.
      const scale=scaleFor(c), w=(W-20)/2;
      c.series.forEach((s,i)=>{
        const x=L+i*(w+20);
        p.text(c.title+" · "+s.name,x,y+10,11.2,w,true,p.accent);
        bars(p,{...c,series:[s]},{x,y:y+20,w,h:h-20},scale);
      });
    } else plot(p,c,{x:L,y,w:W,h});
  }
  report.metrics.forEach(({label,value},i)=>{
    const x=L+i*W/4;
    a.text(value,x,122,24,W/4-6,true,a.accent,"left",.8);
    a.text(label,x,138,10.5,W/4-6,true,muted);
  });
  const headline=a.prose(report.story || "Select the development to highlight.",12.6,2,a.accent,true);
  headline.draw(146);
  const start=154+headline.height;
  const height=(752-start)/3;
  for(let i=0;i<3;i++) exhibit(a,i,start+i*height,start+(i+1)*height);

  const ledger=report.sales;
  b.text("TWO HOME DATES",L,113,10.2,125,true,b.accent);
  b.text(report.totals.map(m=>m.label+"  "+m.value).join("      /      "),R,113,11.5,W-126,true,b.accent,"right");
  const widths=columnWidths(ledger,W-25,b.measure);
  const rowH=24;
  [ledger.headers,...ledger.rows].forEach((row,i)=>{
    const y=122+rowH*i;
    if (!i) b.rect(L,y,W,rowH,b.pale);
    else b.marks.push({kind:"opponent",index:i-1,x:L+2,y:y+2,w:20,h:20});
    let x=L+25;
    row.forEach((value,j)=>{
      b.text(value,x+(j?widths[j]/2:0),y+16,10.9,widths[j]-6,!i||!j,i?ink:b.accent,j?"center":"left");
      x+=widths[j];
    });
    b.line(L,y+rowH,R,y+rowH,.6);
  });
  const question=b.prose(fanQuote(report) || "Choose a board question.",14,2,b.accent,true);
  const plan=b.prose(report.plan || "Choose a recommendation.",11.8,3);
  const extra=b.prose(report.secondPlan,11.8,3);
  const planTop=752-plan.height-32-extra.height-(report.secondPlan?5:0);
  const fanTop=planTop-question.height-30;
  const split=(200+fanTop)/2;
  exhibit(b,3,200,split);
  exhibit(b,4,split,fanTop);
  b.line(L,fanTop,R,fanTop);
  b.text("BOARD QUESTION",L,fanTop+15,10,W,true,b.accent);
  question.draw(fanTop+19);
  b.line(L,planTop,R,planTop,.9,b.accent);
  b.text(report.secondPlan?"OUR RECOMMENDATIONS":"OUR RECOMMENDATION",L,planTop+16,10,W,true,b.accent);
  plan.draw(planTop+21);
  extra.draw(planTop+26+plan.height);
}

export function layoutBrief(report, measure) {
  const a=page(report,measure), b=page(report,measure), panels=report.panels;
  masthead(a,report,1);
  masthead(b,report,2);
  if (report.week===12 || report.week===15) {
    if (report.week===15) finalMeeting(report,a,b);
    else thirdMeeting(report,a,b);
    return {pages:[a.marks,b.marks],title:meetingTitle(report),width:612,height:792};
  }
  report.metrics.forEach(({label,value},i)=>{
    const x=L+i*W/4;
    a.text(value,x,134,32,W/4-6,true,a.accent,"left",.74);
    a.text(label,x,155,10.8,W/4-6,true,muted);
  });
  const middle=panels[1]?.tables?.length>1 ? 425 : 445;
  panel(a,panels[0],0,172,middle,report.week===4);
  panel(a,panels[1],1,middle,752);
  const quote=b.prose(fanQuote(report) || "Select a fan question.",16.8,2,b.accent,true);
  const plan=b.prose(report.plan || "Choose a plan.",12.2,3);
  const planTop=752-38-plan.height, fanH=quote.height+41;
  const third=100, before=report.fanPanel!==3;
  const split=third+(planTop-third-fanH)*.51;
  const fanTop=before?third:split;
  if (!before) b.line(L,fanTop,R,fanTop);
  b.text("FROM THE FAN MAILBAG",L,fanTop+17,10.2,275,true,b.accent);
  b.text("Fictional fan comment",R,fanTop+17,10.2,200,false,muted,"right");
  quote.draw(fanTop+25);
  panel(b,panels[2],2,third+(before?fanH:0),split+(before?fanH:0));
  panel(b,panels[3],3,split+fanH,planTop);
  b.line(L,planTop,R,planTop,.8,b.accent);
  b.text(report.week===4?"PLAYING TIME AFTER GAME 5":report.variant==="film-v1"?"SCHEDULED PRACTICE":"WHAT WE’LL WATCH NEXT",L,planTop+19,10.4,W,true,b.accent);
  plan.draw(planTop+26);
  return {pages:[a.marks,b.marks],title:meetingTitle(report),width:612,height:792};
}
