// PptxGenJS writes editable shapes, charts and workbooks. Finish its package
// in memory so each card can also be moved or resized as one PowerPoint group.
// Only process the fixed markup emitted by our bundled version, never uploads.
import { JSZip } from "./vendor/pptxgen.bundle.js?v=4.0.1";
import { escapeXml } from "./branding.js?v=20261220-leagues";

function groupCard(xml, { name, x, y, w, h }) {
  const first = xml.indexOf('name="' + name + ' background"');
  const last = xml.indexOf('name="' + name + ' details"');
  if (first < 0 || last <= first) throw new Error("Player card incomplete");
  const start = xml.lastIndexOf("<p:sp>", first);
  const end = xml.indexOf("</p:sp>", last) + "</p:sp>".length;
  const [left, top, width, height] = [x, y, w, h].map(n => Math.round(n * 914400));
  const offset = 'x="' + left + '" y="' + top + '"';
  const size = 'cx="' + width + '" cy="' + height + '"';
  const frame = '<p:grpSp><p:nvGrpSpPr><p:cNvPr id="0" name="' + name +
    '"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off ' + offset +
    '/><a:ext ' + size + '/><a:chOff ' + offset + '/><a:chExt ' + size + '/></a:xfrm></p:grpSpPr>';
  return xml.slice(0, start) + frame + xml.slice(start, end) + '</p:grpSp>' + xml.slice(end);
}

// Give Edit Data a readable category heading and source outside the chart
// range. All numbers stay in their original numeric cells, including zero.
async function labelWorkbook(workbook, { category, source, rows, format }) {
  const book = await JSZip.loadAsync(await workbook.async("uint8array"));
  const sheet = "xl/worksheets/sheet1.xml";
  const shared = "xl/sharedStrings.xml";
  const table = "xl/tables/table1.xml";
  const note = rows + 3;
  const label = escapeXml(category);
  // The library's default worksheet has no cell formats. Match the visible
  // chart precision and display percentage fractions as percentages in Excel.
  const xf = ' fontId="0" fillId="0" borderId="0"';
  book.file("xl/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="' + escapeXml(format) + '"/></numFmts>' +
    '<fonts count="1"><font><sz val="11"/><name val="Arial"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0"' + xf + '/></cellStyleXfs>' +
    '<cellXfs count="2"><xf xfId="0" numFmtId="0"' + xf + '/><xf xfId="0" numFmtId="164"' + xf +
    ' applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  book.file(shared, (await book.file(shared).async("string")).replace(/<si>[\s\S]*?<\/si>/, '<si><t>' + label + '</t></si>'));
  book.file(table, (await book.file(table).async("string")).replace('name="Column1"', 'name="' + label + '"'));
  book.file(sheet, (await book.file(sheet).async("string"))
    .replace(/<dimension ref="A1:([A-Z]+)\d+"\/>/, '<dimension ref="A1:$1' + note + '"/>')
    .replace(/<c r="([BC]\d+)">/g, '<c r="$1" s="1">')
    .replace('<sheetData>', '<cols><col min="1" max="3" width="35" customWidth="1"/></cols><sheetData>')
    .replace('</sheetData>', '<row r="' + note + '"><c r="A' + note + '" t="inlineStr"><is><t>' +
      escapeXml(source) + '</t></is></c></row></sheetData>'));
  return book.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export async function finishSlides(deck, cards, charts) {
  const zip = await JSZip.loadAsync(await deck.write({ outputType: "arraybuffer" }));
  // PptxGenJS can declare one master per slide when they share just one.
  // Keep declarations only for masters that exist in the package.
  const types = "[Content_Types].xml";
  zip.file(types, (await zip.file(types).async("string")).replace(
    /<Override PartName="\/(ppt\/slideMasters\/slideMaster\d+\.xml)"[^>]*\/>/g,
    (tag, path) => zip.file(path) ? tag : ""));
  for (const [index, groups] of cards.entries()) {
    const file = "ppt/slides/slide" + (index + 1) + ".xml";
    let xml = await zip.file(file).async("string");
    for (const card of groups) xml = groupCard(xml, card);
    // Library table IDs can coincide with picture IDs. No animation or
    // connector references use these IDs. Give every object its own ID.
    let id = 0;
    zip.file(file, xml.replace(/<p:cNvPr id="\d+"/g, () => '<p:cNvPr id="' + (++id) + '"'));
  }
  // The vendor's chart counter continues across downloads in the same tab.
  const books = zip.file(/^ppt\/embeddings\/Microsoft_Excel_Worksheet\d+\.xlsx$/)
    .sort((a,b) => a.name.localeCompare(b.name,"en",{ numeric:true }));
  if (books.length !== charts.length) throw new Error("Missing chart data");
  // Each chart uses one category column. Use the matching single-level
  // string reference for editors that cannot read a multi-level cache.
  for (const file of zip.file(/^ppt\/charts\/chart\d+\.xml$/)) {
    const xml = await file.async("string");
    zip.file(file.name, xml.replaceAll("c:multiLvlStr", "c:str").replace(/<\/?c:lvl>/g, ""));
  }
  await Promise.all(books.map(async (book,i) => {
    zip.file(book.name, await labelWorkbook(book, charts[i]));
  }));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
