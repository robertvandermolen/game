import { metricLegend } from "./stat-help.js?v=20261225-analytics";
// Only the selected edition supplies evidence. Roster data can decorate
// its cards but never supply new statistics.
import PptxGenJS from "./vendor/pptxgen.bundle.js?v=4.0.1";
import { finishSlides } from "./board-slide-package.js?v=20261223-slides";
import { meeting1, selectedEvidence } from "./board-data.js?v=20261223-board";
import { teamArt } from "./board-pdf.js?v=20261225-analytics";
import { renderPortrait } from "./portraits/index.mjs?v=20261225-analytics";
import { targetFrequency } from "./season.js?v=20261225-analytics";

const FONT = "Arial", INK = "14283F", MUTED = "465E73", PAPER = "FFFFFF", PALE = "EDF3F8";
const LEFT = 4.60, X = 5.10, W = 7.72, HEIGHT = 7.50;
const finite = Number.isFinite;
const fmt = n => finite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 3 }) : "N/A";
const unit = stat => stat.format === "percent1" ? "%" : "";
const decimals = stat => ({ integer: 0, percent1: 1, decimal3: 3 })[stat.format] ?? 2;
const metric = (stat, value, extra = false) => !finite(value) ? "N/A" :
  value.toFixed(extra ? Math.max(2, decimals(stat)) : decimals(stat)).replace(stat.format === "decimal3" && /^(?:rate:)?(?:battingAverage|onBase|slugging|ops|iso|fieldingPct)$/.test(stat.id) ? /^0\./ : /^$/, ".") + unit(stat);
const amount = (n, currency) => finite(n) ? new Intl.NumberFormat("en-US", {
  style: "currency", currency, maximumFractionDigits: 0,
}).format(n) : "Unavailable";

function opportunityLabel(label) {
  if (label.includes("·") || label.includes("×")) return label;
  const plural = { "shot faced":"Shots faced", carry:"Carries", match:"Matches", "Sets played":"Sets played",
    "on-base opportunity":"On-base opportunities" };
  return plural[label] ?? (label[0].toUpperCase() + label.slice(1) + (label.endsWith("s") ? "" : "s"));
}

function themeColors(team) {
  const rgb = value => value.slice(1).match(/../g).map(v => parseInt(v, 16));
  const hex = values => values.map(v => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
  const light = ([r,g,b]) => .299*r + .587*g + .114*b;
  const primary = rgb(team.primaryColor), secondary = rgb(team.secondaryColor);
  const darken = (color, max) => color.map(c => c * Math.min(1, max / Math.max(1, light(color))));
  const dark = darken(primary, 68);
  const secondaryInk = darken(secondary, 144);
  const distance = Math.hypot(...dark.map((v,i) => v - secondaryInk[i]));
  return { primary: hex(dark), second: distance < 100 ? "617F97" : hex(secondaryInk),
    accent: hex(secondary), paper: light(primary) > 205 && light(secondary) > 205 ? "364859" : PAPER };
}

function text(slide, value, name, x, y, w, h, size, style = {}) {
  slide.addText(String(value), { objectName: name, x, y, w, h, margin: 0, fontFace: FONT,
    fontSize: size, color: INK, align: "left", valign: "middle", paraSpaceAfter: 0,
    paraSpaceBefore: 0, wrap: true, fit: "shrink", ...style });
}
function panel(slide, name, color, x, y, w, h) {
  slide.addShape("rect", { objectName: name, x,y,w,h, fill: { color }, line: { transparency: 100 } });
}
function picture(slide, data, name, altText, x, y, w, h) {
  if (data) slide.addImage({ data, objectName: name, altText, x,y,w,h });
}
function subtitle(slide, value) {
  text(slide, value, "Subtitle", X, 1.08, W, .70, 19, { color: MUTED, valign: "top" });
}
function heading(slide, value, y, size = 17) {
  text(slide, value, "Panel heading", X, y, W, .42, size, { bold: true });
}

function teamTitle(teamName) {
  const width = c => /[MW@%\u3000-\uFFFF]/.test(c) ? 1 : /[iIl .'’]/.test(c) ? .33 : .68;
  const total = Array.from(teamName).reduce((sum, c) => sum + width(c), 0);
  return Math.max(16, Math.min(54, Math.floor(6.25 * 72 * (total > 22 ? 3.4 : 2.25) / total)));
}
function cover(ctx) {
  const { deck, report, logo, colors } = ctx;
  const { team, sportLabel, seasonLabel, record } = report.evidence;
  const slide = deck.addSlide();
  slide.background = { color: colors.primary };
  panel(slide, "Team crest background", colors.paper, 7.48, 0, 13.333333 - 7.48, HEIGHT);
  panel(slide, "Team trim", colors.accent, 7.39, 0, .09, HEIGHT);
  picture(slide, logo, "Team crest", "Team logo", 8.02, 1.37, 4.76, 4.76);
  const white = { color: PAPER };
  text(slide, meeting1.title + (report.confirmed ? "" : "   /   Draft"), "Meeting", .64, .72, 6.34, .50, 19,
    { ...white, charSpacing: 1.2, bold: true });
  text(slide, team.name, "Title", .60, 1.47, 6.27, 3.33, teamTitle(team.name), { ...white, bold: true });
  text(slide, sportLabel + ", " + seasonLabel, "Subtitle", .64, 5.10, 6.37, .58, 21, white);
  const tally = (value, word) => value + " " + (value === 1 ? word : word === "loss" ? "losses" : word + "s");
  const recordText = [tally(record.wins, "win"), tally(record.losses, "loss")];
  if (finite(record.draws)) recordText.push(tally(record.draws, "draw"));
  text(slide, recordText.join(", "), "Opening record", .64, 6.10, 6.16, .57, 24, { ...white, bold: true });
}
function body(ctx, index, name) {
  const { deck, report, colors, logo } = ctx;
  const slide = deck.addSlide();
  slide.background = { color: PAPER };
  panel(slide, "Player column", colors.primary, 0, 0, LEFT, HEIGHT);
  panel(slide, "Team trim", colors.accent, LEFT, 0, .06, HEIGHT);
  text(slide, name, "Title", X, .34, W - 1.40, .64, 34, { bold: true });
  text(slide, "WEEK " + index, "Week", X+W-1.29, .45, 1.29, .36, 14,
    { bold: true, align: "right", charSpacing: 1.3, color: MUTED });
  picture(slide, logo, "Team crest", "Team logo", X, 6.76, .43, .43);
  text(slide, meeting1.title, "Meeting", X + .57, 6.78, 4.63, .40, 13, { color: MUTED, bold: true });
  text(slide, report.confirmed ? "Confirmed" : "Draft", "Edition", X+W-1.87, 6.78, 1.87, .40, 13,
    { align: "right", color: MUTED });
  return slide;
}

// Keep the source photo replaceable inside each group. Preserve its true
// proportions even for the sports with a taller crop.
function card(ctx, slide, week, player, role, index, value = "", detail = "") {
  const art = ctx.portraits.get(player.id);
  const single = week === 1;
  const x = .35, w = LEFT - 2*x, h = single ? 6.32 : 2.96;
  const y = single ? .59 : .56 + index * 3.42;
  const name = "Player card " + (index+1);
  ctx.cards[week].push({ name,x,y,w,h });
  panel(slide, name+" background", PAPER, x,y,w,h);
  panel(slide, name+" trim", PALE, x,y,w,.64);
  text(slide, role.toUpperCase(), name+" role", x+.18,y+.06,2.27,.53,14,
    { color: ctx.colors.primary, bold: true, charSpacing: .7 });
  text(slide, player.position + (art?.number != null ? "  #" + art.number : ""), name+" position",
    x+2.46,y+.06,1.25,.53,14,{ bold: true, align: "right" });
  const slot = single ? [x+.20,y+.82,w-.40,4.03] : [x+.12,y+.78,1.61,2.04];
  if (art?.data) {
    const [px,py,pw,ph] = slot;
    const scale = Math.min(pw/art.width, ph/art.height);
    const iw = art.width*scale, ih = art.height*scale;
    picture(slide, art.data, name+" picture", player.name, px+(pw-iw)/2,py+(ph-ih)/2,iw,ih);
  }
  if (single) {
    text(slide, player.name, name+" name", x+.10,y+4.92,w-.20,.65,24,{ bold: true, align: "center" });
    text(slide, player.positionLabel, name+" details", x+.14,y+5.56,w-.28,.46,17,{ color: MUTED, align: "center" });
  } else {
    const left=x+1.90, width=w-2.02;
    text(slide, player.name, name+" name", left,y+.79,width,.86,19,{ bold: true });
    text(slide, value, name+" value", left,y+1.78,width,.55,24,{ color: ctx.colors.primary, bold: true });
    text(slide, detail, name+" details", left,y+2.32,width,.39,13,{ color: MUTED });
  }
}

function table(slide, headings, rows, widths, top, rowHeight, size = 16) {
  const cells = [headings, ...rows].map((row, i) => row.map((value, j) => ({
    text: String(value), options: { bold: i === 0 || !j, fontSize: i ? size : Math.min(size, 14),
      align: j ? "right" : "left", color: i ? INK : PAPER, fill: { color: i ? i%2 ? PALE : "F7F9FC" : INK } },
  })));
  slide.addTable(cells, { objectName: "Evidence table", x:X, y:top, w:W, h:rowHeight*cells.length,
    colW: widths.map(share => W * share), rowH: rowHeight, valign:"middle", margin: [.025,.105,.025,.105],
    fontFace: FONT, fontSize: size, border: { type:"none" }, autoPage:false, paraSpaceAfter:0, paraSpaceBefore:0 });
}

function chart(ctx, slide, data, area, category, source, options) {
  ctx.charts.push({ category, source, rows: data[0].labels.length, format: options.valAxisLabelFormatCode });
  slide.addChart("bar", data, { objectName: "Comparison chart", ...area, showTitle:false,
    barDir:"col", barGrouping:"clustered", barGapWidthPct:85,
    chartColors:[ctx.colors.primary,ctx.colors.second], catAxisLabelColor: INK,
    catAxisLabelFontFace: FONT, catAxisLabelFontSize:14, catAxisLabelPos:"low",
    catAxisLineShow:true, catAxisLineColor:"ABBCCB", catAxisMajorTickMark:"none",
    valAxisLineShow:false, valAxisLabelColor:MUTED, valAxisLabelFontFace:FONT,
    valAxisLabelFontSize:12, valAxisMajorTickMark:"none", valGridLine:{color:"DFE7EE",size:.75},
    catAxisTitleFontFace:FONT, valAxisTitleFontFace:FONT,
    dataLabelFontFace:FONT, dataLabelFontSize:15, dataLabelFontBold:true, dataLabelColor:INK,
    showLegend:false, legendFontFace:FONT, legendFontSize:14, legendPos:"t",
    showBorder:false, showCatName:false, showMarker:false, showValue:false, valLabelFormatCode:options.valAxisLabelFormatCode,
    ...options });
}

function recruiting(ctx) {
  const slide = body(ctx, 1, "Recruiting");
  const { recruit:r, alternative:a } = ctx.selected;
  const { evidence:e, selection:s } = ctx.report;
  card(ctx, slide, 1, r, "Signed player", 0);
  const cash = n => amount(n, e.currency);
  function entry(y, label, detail) {
    heading(slide, label, y);
    text(slide, detail || "Unavailable", "Recruiting evidence", X, y+.53, W, 1.28, 22, { valign:"top" });
  }
  switch (s.recruiting) {
    case "scouting":
      subtitle(slide, "Scouting report from " + fmt(r.observedGames) + " games");
      entry(2.04, "Strength", r.strength);
      entry(4.22, "Concern", r.concern);
      break;
    case "history":
      subtitle(slide, "Previous season");
      entry(2.04, "Games played", fmt(r.played) + " of " + fmt(r.scheduled));
      entry(4.22, "Season totals", r.history);
      break;
    case "cost":
      subtitle(slide, fmt(r.openings) + " " + r.positionLabel.toLowerCase() +
        (r.openings === 1 ? " opening" : " openings") + " before recruiting");
      table(slide, ["Recruiting costs", e.currency],
        [["Signing cost",cash(r.cost)],["Starting budget",cash(e.startingBudget)]], [.58,.42], 2.10,.72,19);
      entry(4.57, "Share of starting budget", e.startingBudget > 0 && finite(r.cost) ?
        (100*r.cost/e.startingBudget).toFixed(1)+"%" : "Unavailable");
      break;
    case "comparison":
      subtitle(slide, "Signing costs and prior season totals");
      entry(2.04, "Signed", r.name + " (" + cash(r.cost) + ")\n" + r.history);
      entry(4.22, "Available alternative", a.name + " (" + cash(a.cost) + ")\n" + a.history);
  }
}

function lineup(ctx) {
  const slide = body(ctx, 2, "Starting lineup");
  const { lineup:line, rate } = ctx.selected;
  const roles = ["Starter","Alternative"];
  const sides = [rate.starter,rate.alternative];
  const percent = rate.format === "percent1";
  subtitle(slide, line.label + ", prior season");
  heading(slide, rate.label, 1.71, 20);
  [line.starter,line.alternative].forEach((player,i) =>
    card(ctx, slide, 2, player, roles[i], i, sides[i].display, "Prior season"));
  const values = sides.map(side => percent ? side.value/100 : side.value);
  const format = percent ? "0.0%" : "0." + "0".repeat(decimals(rate));
  chart(ctx, slide, [{ name:rate.label, labels:roles.slice(), values }],
    { x:X, y:2.21, w:W, h:1.97 }, "Role", "Source: Board Meeting 1, Week 2 starting lineup. Prior season rates.",
    { barDir:"bar", catAxisOrientation:"maxMin", valAxisLabelFormatCode:format, dataLabelFormatCode:format,
      valAxisMinVal:Math.min(0,...values), ...(Math.max(...values)<=0 ? {valAxisMaxVal:Math.min(...values)<0 ? 0 : 1} : {}),
      barGapWidthPct:60, valAxisLabelPos:"none", valGridLine:{style:"none"} });
  table(slide, ["Role",rate.numeratorLabel,opportunityLabel(rate.opportunityLabel), "Rate"],
    sides.map((side,i) => [roles[i],side.components ? side.components.map(part => fmt(part.numerator)).join(" · ") : fmt(side.numerator),side.components ? side.components.map(part => fmt(part.denominator)).join(" · ") : fmt(side.denominator),side.display]), [.22,.30,.30,.18], 4.22,.52);
  text(slide,metricLegend(rate),"How to read the rate",X,6.34,W,.36,10.5,{color:MUTED});
  sides.forEach((side,i) => {
    text(slide,roles[i],"Role",X,5.79+.28*i,1.29,.33,13,{bold:true});
    text(slide,side.formula,"Rate calculation",X+1.39,5.79+.28*i,W-1.39,.33,13,{color:MUTED});
  });
}

function distribution(ctx, slide, stat, sides) {
  // A frequency chart has one column per observed value at display precision.
  // Multiple equal observations count separately. Missing results stay out.
  const groups = sides.map(side => side.values.filter(finite).map(v => metric(stat,v)));
  const labels = Array.from(new Set(groups.flat())).sort((a,b) => parseFloat(a)-parseFloat(b));
  const data = groups.map((values,i) => ({
    name: i ? "Reserve" : "Starter", labels:labels.slice(),
    values:labels.map(label => values.filter(v => v === label).length),
  }));
  chart(ctx, slide, data, { x:X, y:2.33, w:W, h:2.73 }, stat.label,
    "Source: Board Meeting 1, Week 3. Counts of observed games at each displayed value.",
    { showLegend:true, valAxisMinVal:0, valAxisMajorUnit:1, valAxisLabelFormatCode:"0",
      valAxisMaxVal:Math.max(2,...data.flatMap(d=>d.values)), showValAxisTitle:true, valAxisTitle:"Games",
      valAxisTitleFontSize:13, catAxisLabelFontSize:labels.length>7 ? 11 : 13 });
}

function playingTime(ctx) {
  const slide = body(ctx, 3, "Playing time");
  const { statistic:stat } = ctx.selected;
  const { selection:s, evidence:{decision:d} } = ctx.report;
  const adjust = { more:"Increase", less:"Reduce", same:"Maintain" };
  subtitle(slide, adjust[d.adjustment] + " " + d.reserve.name + "’s playing time in future games");
  const sides = [stat.starter, stat.reserve], roles = ["Starter","Reserve"];
  [d.starter,d.reserve].forEach((player,i) => {
    const side = sides[i];
    card(ctx,slide,3,player,roles[i],i,side.rate?.display ?? fmt(side.total),side.rate?"Overall rate":"Total in games 1–5");
  });
  heading(slide, stat.label + " in games 1–5", 1.77, 18);
  const pp = v => finite(v) && unit(stat) ? v.toFixed(2) + " pp" : metric(stat,v,true);
  let note;
  switch (s.playingTime) {
    case "games": {
      const rows = Array.from({length:5},(_,i) => [i+1,...sides.flatMap(side => side.participated[i]
        ? [metric(stat,side.values[i]),fmt(side.opportunities[i]) + (side.atBats ? " · " + fmt(side.atBats[i]) : "")] : ["DNP","–"])]);
      table(slide,["Game","Starter","Opportunities","Reserve","Opportunities"],rows,[.105,.185,.26,.19,.26],2.34,.44,14);
      note = "Opportunities count " + opportunityLabel(stat.opportunityLabel).toLowerCase() +
        ". DNP means no appearance. N/A means unavailable.";
      break;
    }
    case "spread":
      table(slide,["Consistency",...roles], [
        ["Average", ...sides.map(a => metric(stat,a.average,true))],
        ["Low to high", ...sides.map(a => metric(stat,a.lowest)+" to "+metric(stat,a.highest))],
        ["Range", ...sides.map(a => pp(a.range))],
        ["Sample standard deviation", ...sides.map(a => pp(a.sampleSD))],
      ], [.44,.28,.28], 2.34,.54,15);
      note = "Sample standard deviation needs at least two observations." + (unit(stat) ? " The unit pp means percentage points." : "");
      break;
    case "distribution":
      distribution(ctx,slide,stat,sides);
      note = "Each bar counts games with that result. Only observed values appear.";
      break;
    case "target": {
      const threshold = (stat.lowerIsBetter ? "At or below " : "At or above ") + fmt(s.target) + unit(stat);
      const hits = sides.map(a => targetFrequency(a.values,s.target,stat.lowerIsBetter));
      table(slide,["Role",threshold,"Frequency"],hits.map(({successes,observations},i) =>
        [roles[i],successes+" of "+observations, (100*successes/observations).toFixed(1)+"%"]),
        [.26,.48,.26],2.53,.68,17);
      note = "Frequencies count observed games only. Future results may differ.";
    }
  }
  text(slide,metricLegend(stat),"How to read the statistic",X,6.34,W,.36,10.5,{color:MUTED});
  text(slide,note,"Reading the comparison",X,5.10,W,.47,12.5,{color:MUTED});
  sides.forEach((side,i) => {
    const opportunities = side.opportunities.filter(finite);
    const sample = side.n + (side.n === 1 ? " observation" : " observations");
    const detail = side.rate?.formula ?? (fmt(opportunities.length ? opportunities.reduce((a,b)=>a+b,0) : null)
      + " " + opportunityLabel(stat.opportunityLabel).toLowerCase());
    text(slide,roles[i],"Role",X,5.59+.34*i,1.15,.37,14,{bold:true});
    text(slide,sample + ", " + detail,"Sample and calculation",X+1.21,5.59+.34*i,W-1.21,.37,14,{color:MUTED});
  });
}

function choices(report) {
  const selected = selectedEvidence(report.evidence, report.selection);
  if (!selected.complete) throw new Error("Choose evidence in all three sections before exporting.");
  return selected;
}

export async function slideBytes(report, { logo = null, portraits = new Map() } = {}) {
  const selected = choices(report);
  const deck = new PptxGenJS();
  deck.layout = "LAYOUT_WIDE";
  deck.author = deck.company = "SM 400 Sports Analytics";
  deck.title = meeting1.title;
  deck.subject = report.confirmed ? "Confirmed Board Report" : "Draft Board Report";
  deck.theme = { headFontFace:FONT, bodyFontFace:FONT, lang:"en-US" };
  const ctx = { report, selected, deck, colors:themeColors(report.evidence.team), logo, portraits,
    cards:[[],[],[],[]], charts:[] };
  cover(ctx);
  recruiting(ctx);
  lineup(ctx);
  playingTime(ctx);
  return finishSlides(deck,ctx.cards,ctx.charts);
}

export async function slideArtwork(report, roster) {
  const { recruit, lineup } = choices(report);
  const { team, sportKey, decision } = report.evidence;
  const players = [recruit,lineup.starter,lineup.alternative,decision.starter,decision.reserve];
  const selected = new Map(players.map(player => [player.id,player]));
  const portraits = new Map();
  const crest = await teamArt(team);
  const logo = crest.toDataURL("image/png");
  await Promise.all(Array.from(selected.values(), async player => {
    const match = roster.find(r => r.id === player.id && r.name === player.name);
    // A future roster may no longer include an archived player. Use the
    // stored team mark in that case, never substitute another person's photo.
    if (!match) {
      portraits.set(player.id, { data:logo, width:1, height:1 });
      return;
    }
    const canvas = document.createElement("canvas");
    const args = { sport:sportKey, portraitId:match.portraitId ?? null, number:match.number,
      team:{ name:match.nickname || team.name, primary:team.primaryColor, secondary:team.secondaryColor } };
    await renderPortrait(canvas,args).catch(() => renderPortrait(canvas,{ ...args, portraitId:null }));
    portraits.set(player.id,{ data:canvas.toDataURL("image/png"), width:canvas.width, height:canvas.height,
      number:match.number });
  }));
  return { logo, portraits };
}

export async function downloadSlides(report, isCurrent = () => true, roster = []) {
  const artwork = await slideArtwork(report, roster);
  if (!isCurrent()) return;
  const bytes = await slideBytes(report, artwork);
  if (!isCurrent()) return;
  const blob = new Blob([bytes], { type:"application/vnd.openxmlformats-officedocument.presentationml.presentation" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = "Board-Meeting-1-" + (report.confirmed ? "Confirmed" : "Draft") + ".pptx";
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
