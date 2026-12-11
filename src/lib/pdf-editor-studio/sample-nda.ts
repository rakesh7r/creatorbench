import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function makeSampleNda() {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Sample NDA");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const form = pdf.getForm();
  const [first, second] = [pdf.addPage([612, 792]), pdf.addPage([612, 792])];
  const ink = rgb(0.1, 0.14, 0.21);
  for (const [index, page] of [first, second].entries()) {
    page.drawText("NORTHSTAR DESIGN / SAMPLE AGREEMENT", { x: 52, y: 742, size: 10, color: ink, font: bold });
    page.drawLine({ start: { x: 52, y: 725 }, end: { x: 560, y: 725 }, color: ink });
    page.drawText(`LOCAL EDITING DEMO   /   ${index + 1} OF 2`, { x: 52, y: 45, size: 9, color: ink, font: regular });
  }
  first.drawText("Mutual Non-Disclosure Agreement", { x: 52, y: 674, size: 26, color: ink, font: bold });
  first.drawText([
    "This sample agreement concerns the evaluation of a potential design partnership.",
    "Both parties agree to use disclosed materials only for that evaluation.",
    "",
    "1. Confidential information",
    "Unreleased work, project budgets, and written disclosures are confidential.",
    "",
    "Confidential project code: NORTHSTAR-4817",
    "Private contact: sample.private@example.com",
    "",
    "2. Exceptions",
    "Information already public or independently developed is excluded.",
  ].join("\n"), { x: 52, y: 632, size: 12, lineHeight: 23, color: ink, font: regular });
  second.drawText("Acceptance", { x: 52, y: 674, size: 26, color: ink, font: bold });
  second.drawText("Recipient name", { x: 52, y: 619, size: 12, color: ink, font: regular });
  form.createTextField("Recipient name").addToPage(second, { x: 52, y: 583, width: 320, height: 26 });
  form.createCheckBox("I acknowledge the terms").addToPage(second, { x: 52, y: 534, width: 17, height: 17 });
  second.drawText("I acknowledge the terms", { x: 80, y: 537, size: 12, color: ink, font: regular });
  second.drawLine({ start: { x: 52, y: 438 }, end: { x: 362, y: 438 }, color: ink });
  second.drawText("Signature", { x: 52, y: 418, size: 11, color: ink, font: regular });
  second.drawText("Initials", { x: 439, y: 418, size: 11, color: ink, font: regular });
  second.drawLine({ start: { x: 439, y: 438 }, end: { x: 560, y: 438 }, color: ink });
  return new File([new Uint8Array(await pdf.save())], "Sample NDA.pdf", { type: "application/pdf" });
}
