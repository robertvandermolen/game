"""Inspect a generated PPTX and its embedded XLSX data using only the stdlib."""
import io
import json
import posixpath
import re
import sys
import xml.etree.ElementTree as ET
import zipfile


RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def parts(archive, brief=False):
    """Check internal links and all XML, including metadata and hidden sheets."""
    xml, links = {}, {}
    names = set(archive.namelist())
    for path in names:
        assert not path.endswith(".bin"), path
        if not path.endswith((".xml", ".rels")):
            continue
        data = archive.read(path)
        assert not re.search(rb"PRIVATE_FIXTURE|accessCode|leagueId|organizationId|requestId|sessionHash", data), path
        xml[path] = ET.fromstring(data)
        if path == "[Content_Types].xml":
            for part in xml[path].findall("{*}Override"):
                assert part.get("PartName").lstrip("/") in names, part.attrib
        if not brief and path.startswith("ppt/notesSlides/notesSlide"):
            # Keep the slide number, never generate a presentation script.
            assert all(not t.text or t.text.isdigit() for t in xml[path].findall(".//{*}t")), path
        if path.endswith(".rels"):
            folder, filename = posixpath.split(path)
            base = posixpath.dirname(folder)
            owner = posixpath.join(base, filename[:-5])
            links[owner] = {}
            for rel in xml[path]:
                assert rel.get("TargetMode") != "External", path
                target = posixpath.normpath(posixpath.join(base, rel.get("Target"))).lstrip("/")
                assert target in names, (path, target)
                links[owner][rel.get("Id")] = target
    return xml, links


def chart_values(package, xml, links, path):
    # A native chart must refer to an editable worksheet whose values match
    # the displayed cache. An observed zero and a blank are different cells.
    chart = xml[path]
    book = links[path][chart.find("{*}externalData").get(RID)]
    with zipfile.ZipFile(io.BytesIO(package.read(book))) as archive:
        xlsx, _ = parts(archive)
    sheet = xlsx["xl/worksheets/sheet1.xml"]
    # The table ends before the source note at the bottom of the sheet.
    table = xlsx["xl/tables/table1.xml"].get("ref")
    bounds = re.fullmatch(r"A1:[A-Z]+(\d+)", table)
    assert bounds and int(bounds[1]) < int(sheet.findall(".//{*}row")[-1].get("r")), table
    cells = {cell.get("r"): cell.findtext("{*}v") for cell in sheet.findall(".//{*}c")}
    series = []
    for ref in chart.findall(".//{*}numRef"):
        formula = ref.findtext("{*}f")
        col, start, end = re.fullmatch(r"Sheet1!\$([A-Z]+)\$(\d+):\$\1\$(\d+)", formula).groups()
        values = [cells.get(f"{col}{i}") for i in range(int(start), int(end) + 1)]
        cached = [None] * len(values)
        for point in ref.findall("{*}numCache/{*}pt"):
            cached[int(point.get("idx"))] = point.findtext("{*}v") or None
        assert cached == [v or None for v in values], (path, formula, cached, values)
        series.append([float(v) if v else None for v in cached])
    assert series, path
    return series


def inspect(stream, brief=False):
    with zipfile.ZipFile(stream) as package:
        xml, links = parts(package, brief)
        main = "ppt/presentation.xml"
        size = xml[main].find("{*}sldSz")
        slides = []
        for item in xml[main].find("{*}sldIdLst"):
            path = links[main][item.get(RID)]
            slide = xml[path]
            ids = [node.get("id") for node in slide.findall(".//{*}cNvPr")]
            assert len(set(ids)) == len(ids), (path, "duplicate object ID")
            # Player groups preserve the slide's coordinate system. Allow one
            # unit of rounding from converting inches to PowerPoint's EMUs.
            for frame in slide.findall(".//{*}xfrm"):
                for axis in ("x", "y"):
                    start = int(frame.find("{*}off").get(axis))
                    length = int(frame.find("{*}ext").get("c" + axis))
                    assert 0 <= start <= start + length <= int(size.get("c" + axis)) + 1, (path, axis, start, length)
            slides.append({
                "text": " ".join(node.text or "" for node in slide.findall(".//{*}t")),
                "tables": len(slide.findall(".//{*}tbl")),
                "images": len(slide.findall(".//{*}pic")),
                "cards": len(slide.findall(".//{*}grpSp")),
                "charts": [chart_values(package, xml, links, links[path][ref.get(RID)])
                           for ref in slide.findall(".//{*}chart")],
            })
            if brief:
                note = next(v for v in links[path].values() if v.startswith("ppt/notesSlides/notesSlide"))
                slides[-1]["notes"] = " ".join(node.text or "" for node in xml[note].findall(".//{*}t"))
                assert len(xml[note].findall(".//{*}buChar")) >= 2
                assert not re.search(r"https?://|accessCode|leagueId|requestId|sessionHash", slides[-1]["notes"])
        return slides


if __name__ == "__main__":
    print(json.dumps(inspect(io.BytesIO(sys.stdin.buffer.read()), "--brief" in sys.argv), allow_nan=False))
