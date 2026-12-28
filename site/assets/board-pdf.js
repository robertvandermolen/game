// All rendering is local. Load the bundled MIT pdf-lib only for report users.
import { renderLogo } from "./branding.js?v=20261220-leagues";
import { layoutReport } from "./board-layout.js?v=20261228-training";

const previews = new WeakMap();
const cssFont = (size,bold,italic) => (italic?"italic ":"")+(bold?"bold ":"")+size+(italic?"px 'Times New Roman', serif":"px Arial, sans-serif");
function canvas(width,height,scale) {
  const node=document.createElement("canvas");
  node.width=Math.ceil(width*scale);
  node.height=Math.ceil(height*scale);
  const ctx=node.getContext("2d");
  ctx.scale(scale,scale);
  return ctx;
}
async function crest(team) {
  const svg=await renderLogo(team.logoId,team,{loadSvg:async path=>{
    const response=await fetch(new URL(path.slice("./assets/".length),import.meta.url));
    if (!response.ok) throw new Error("Team artwork unavailable. Please retry.");
    return response.text();
  }});
  const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    const ctx=canvas(58,58,6);
    // A white or very pale team palette needs contrast behind the crest.
    if ([team.primaryColor,team.secondaryColor].every(color=>color.slice(1).match(/../g).every(c=>parseInt(c,16)>205))) {
      ctx.fillStyle="#364859";
      ctx.fillRect(0,0,58,58);
    }
    ctx.drawImage(img,0,0,58,58);
    return ctx.canvas;
  } finally { URL.revokeObjectURL(url); }
}
// A third meeting reuses two opposing crests on every preview change.
const artwork = new Map();
export function teamArt(team) {
  const id=[team.logoId,team.primaryColor,team.secondaryColor].join(":");
  if (!artwork.has(id)) {
    const image=crest(team);
    if (artwork.size>=3) artwork.delete(artwork.keys().next().value);
    artwork.set(id,image);
    image.catch(()=>{ if (artwork.get(id)===image) artwork.delete(id); });
  }
  return artwork.get(id);
}

async function prepare(report, layout=layoutReport) {
  const [logo,opponents]=await Promise.all([teamArt(report.team || report.evidence.team),
    Promise.all((report.opponents || []).map(teamArt)), import("./vendor/pdf-lib.min.js")]);
  const lib=globalThis.PDFLib;
  const doc=await lib.PDFDocument.create({updateMetadata:false});
  const fonts=[doc.embedStandardFont(lib.StandardFonts.Helvetica),doc.embedStandardFont(lib.StandardFonts.HelveticaBold)];
  if (layout!==layoutReport) fonts.push(doc.embedStandardFont(lib.StandardFonts.TimesRomanItalic));
  const widths=fonts.map(()=>new Map());
  const glyphs=new Set(fonts[0].getCharacterSet());
  const native=str=>Array.from(str).every(char=>glyphs.has(char.codePointAt(0)));
  const context=canvas(1,1,1);
  function measure(str,size,bold,italic) {
    if (!native(str)) {
      context.font=cssFont(size,bold,italic);
      return context.measureText(str).width;
    }
    // PDF standard fonts are drawn without pair kerning. Measure the same
    // advances here and fit the corresponding preview line to that width.
    const i=italic?2:Number(!!bold);
    let width=0;
    for (const c of str) {
      if (!widths[i].has(c)) widths[i].set(c,fonts[i].widthOfTextAtSize(c,1));
      width+=widths[i].get(c);
    }
    return width*size;
  }
  return {...layout(report,measure),lib,doc,fonts,logo,opponents,native};
}

function drawText(ctx,m) {
  ctx.save();
  ctx.fillStyle=m.color;
  ctx.font=cssFont(m.size,m.bold,m.italic);
  ctx.translate(m.x,m.y);
  ctx.scale(m.w/Math.max(.01,ctx.measureText(m.str).width),1);
  ctx.fillText(m.str,0,0);
  ctx.restore();
}
function pageCanvas({width,height,pages,logo,opponents,title},page,scale) {
  const ctx=canvas(width,height,scale);
  ctx.fillStyle="#FFFFFF";
  ctx.fillRect(0,0,width,height);
  const marks=pages[page-1];
  for (const m of marks) {
    ctx.fillStyle=m.color;
    ctx.strokeStyle=m.color;
    switch(m.kind) {
      case "crest":ctx.drawImage(logo,m.x,m.y,m.w,m.h);break;
      case "opponent":ctx.drawImage(opponents[m.index],m.x,m.y,m.w,m.h);break;
      case "rect":ctx.fillRect(m.x,m.y,m.w,m.h);break;
      case "line":
        ctx.lineWidth=m.width;
        ctx.beginPath();ctx.moveTo(m.x,m.y);ctx.lineTo(m.x2,m.y2);ctx.stroke();
        break;
      case "dot":
        ctx.beginPath();ctx.arc(m.x,m.y,m.r,0,2*Math.PI);
        if (m.open) ctx.fillStyle="#FFFFFF";
        ctx.fill();ctx.lineWidth=1.4;ctx.stroke();
        break;
      case "text":drawText(ctx,m);break;
    }
  }
  ctx.canvas.className="board-paper";
  ctx.canvas.setAttribute("role","img");
  ctx.canvas.setAttribute("aria-label",title+", page "+page+". "+marks.filter(m=>m.kind==="text").map(m=>m.str).join(". "));
  return ctx.canvas;
}

export async function previewReport(container,report,page=1,layoutReportFn) {
  const request=prepare(report,layoutReportFn);
  previews.set(container,request);
  const layout=await request;
  if (previews.get(container)===request) container.replaceChildren(pageCanvas(layout,page,2));
}

export async function reportBytes(report,layoutReportFn) {
  const {pages,width,height,lib,doc,fonts,logo,opponents,native,title}=await prepare(report,layoutReportFn);
  doc.setTitle(title+" - "+(report.confirmed?"Confirmed":"Draft"));
  const image=await doc.embedPng(logo.toDataURL());
  const visitors=[];
  for (const crest of opponents) visitors.push(await doc.embedPng(crest.toDataURL()));
  const rgb=hex=>lib.rgb(...hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255));
  for (const marks of pages) {
    const page=doc.addPage([width,height]);
    for (const m of marks) {
      const {x}=m,y=height-m.y,color=m.color&&rgb(m.color);
      switch (m.kind) {
        case "crest":page.drawImage(image,{x,y:y-m.h,width:m.w,height:m.h});break;
        case "opponent":page.drawImage(visitors[m.index],{x,y:y-m.h,width:m.w,height:m.h});break;
        case "rect":if(m.w&&m.h) page.drawRectangle({x,y:y-m.h,width:m.w,height:m.h,color});break;
        case "line":page.drawLine({start:{x,y},end:{x:m.x2,y:height-m.y2},thickness:m.width,color});break;
        case "dot":page.drawCircle({x,y,size:m.r,color:m.open?lib.rgb(1,1,1):color,borderColor:color,borderWidth:1.4});break;
        case "text":
          if (native(m.str)) {
            // Display headings use a condensed width, shared with the canvas.
            if (m.squeeze) page.pushOperators(lib.pushGraphicsState(),lib.concatTransformationMatrix(m.squeeze,0,0,1,x,0));
            page.drawText(m.str,{x:m.squeeze?0:x,y,size:m.size,font:fonts[m.italic?2:Number(m.bold)],color});
            if (m.squeeze) page.pushOperators(lib.popGraphicsState());
          }
          else {
            // Preserve non-WinAnsi team names in the browser's own script font.
            const w=m.w+8,h=m.size*2;
            const ctx=canvas(w,h,5);
            drawText(ctx,{...m,x:4,y:m.size*1.3});
            const text=await doc.embedPng(ctx.canvas.toDataURL());
            page.drawImage(text,{x:x-4,y:y-m.size*.7,width:w,height:h});
          }
          break;
      }
    }
  }
  return doc.save();
}
export async function downloadReport(report) {
  const bytes=await reportBytes(report);
  const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
  const a=document.createElement("a");
  a.href=url;
  a.download="Board-Meeting-1-"+(report.confirmed?"Confirmed":"Draft")+".pdf";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function printReport(report,layoutReportFn,isCurrent=()=>true) {
  const layout=await prepare(report,layoutReportFn);
  if (!isCurrent()) return;
  const root=document.createElement("div");
  root.id="board-print";
  root.setAttribute("aria-hidden","true");
  layout.pages.forEach((_,i)=>root.append(pageCanvas(layout,i+1,4)));
  document.getElementById(root.id)?.remove();
  document.body.append(root);
  const cleanup=()=>root.remove();
  window.addEventListener("afterprint",cleanup,{once:true});
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
