// Keep new output versioned independently of the original meeting renderer.
// The heavy chart package and portrait kit are only needed for a slide export.
import { layoutBrief, meetingTitle } from "./board-brief-layout.js?v=20261228-offseason";
import * as paper from "./board-pdf.js?v=20261228-training";

export const previewReport = (container, report, page=1) => paper.previewReport(container,report,page,layoutBrief);
export const reportBytes = report => paper.reportBytes(report,layoutBrief);
export const printReport = (report, isCurrent) => paper.printReport(report,layoutBrief,isCurrent);
const slides = () => import("./board-brief-slides.js?v=20261228-offseason");
export const slideBytes = async (report, art) => (await slides()).slideBytes(report,art);
export const slideArtwork = async report => (await slides()).slideArtwork(report);

function save(report, data, extension, type) {
  const url=URL.createObjectURL(new Blob([data],{type}));
  const link=document.createElement("a");
  try {
    link.download=meetingTitle(report).replace("?","").replaceAll(" ","-")+"-"+(report.confirmed?"Confirmed":"Draft")+"."+extension;
    link.href=url;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
}
export async function downloadReport(report, isCurrent=()=>true) {
  const bytes=await reportBytes(report);
  if (isCurrent()) save(report,bytes,"pdf","application/pdf");
}
export async function downloadSlides(report, isCurrent=()=>true) {
  const art=await slideArtwork(report);
  if (!isCurrent()) return;
  const bytes=await slideBytes(report,art);
  if (isCurrent()) save(report,bytes,"pptx","application/vnd.openxmlformats-officedocument.presentationml.presentation");
}
