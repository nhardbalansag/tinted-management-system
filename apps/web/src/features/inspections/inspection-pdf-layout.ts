import PDFDocument from 'pdfkit';
import {
  conditionInstructions, inspectionAcknowledgement, inspectionColumns, inspectionMetadata, inspectionSectionOrder,
  inspectionSections, inspectionTitle, inspectionTypes, installerRole, ownerRole,
} from './inspection-data.js';
import type { Inspection } from './inspection-data.js';

type Font = Parameters<InstanceType<typeof PDFDocument>['registerFont']>[1];
const margin = 38;
const rule = '#75827e';
const ink = '#172522';
const sectionHeaderHeight = 20;
const clean = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').replace(/\p{Cc}/gu, '').trim();

export function makeInspectionDocument(inspection: Inspection, fonts: { regular: Font; bold: Font }) {
  const { type, details, areas } = inspection;
  const doc = new PDFDocument({ size: 'A4', margin, font: '', info: { Title: inspectionTitle } });
  doc.registerFont('Regular', fonts.regular);
  doc.registerFont('Bold', fonts.bold);
  const width = doc.page.width - 2 * margin;
  const left = 134;
  const center = 123;
  const right = width - left - center;
  const column = (width - 14) / 2;
  let y = margin;

  function text(value: string, x: number, top: number, span: number, size = 9.5, bold = false) {
    doc.font(bold ? 'Bold' : 'Regular').fontSize(size).fillColor(ink).text(value, x, top, { width: span });
  }

  function height(value: string, span: number, size = 9.5, bold = false) {
    return doc.font(bold ? 'Bold' : 'Regular').fontSize(size).heightOfString(value, { width: span });
  }

  function line(x1: number, top: number, x2: number, bottom = top) {
    doc.lineWidth(0.6).strokeColor(rule).moveTo(x1, top).lineTo(x2, bottom).stroke();
  }

  function startPage(continuation: boolean) {
    if (continuation) doc.addPage();
    y = margin;
    text(inspectionTitle + (continuation ? ' (continued)' : ''), margin, y, width, continuation ? 14 : 20, true);
    y += continuation ? 22 : 28;
    const reference = clean(details.reference) || clean(details.property);
    const label = inspectionTypes[type].label + (continuation && reference ? ' · ' + reference : '');
    text(label, margin, y, width, 10);
    y += height(label, width, 10) + 7;
    line(margin, y, margin + width);
    y += 12;
  }

  function tableHeader() {
    doc.rect(margin, y, width, 24).fillAndStroke('#eef3f1', rule);
    text(inspectionColumns[0], margin + 6, y + 6, left - 12, 9, true);
    text(inspectionColumns[1], margin + left + 6, y + 6, center - 12, 9, true);
    text(inspectionColumns[2], margin + left + center + 6, y + 6, right - 12, 9, true);
    y += 24;
  }

  function signature(role: string, name: string, x: number, boxHeight: number) {
    doc.rect(x, y, column, boxHeight).lineWidth(0.6).strokeColor(rule).stroke();
    text(role, x + 7, y + 6, column - 14, 9, true);
    text('Printed name', x + 7, y + 24, 61, 8.5);
    text(name, x + 70, y + 23, column - 77, 8.5);
    line(x + 70, y + boxHeight - 44, x + column - 7);
    line(x + 7, y + boxHeight - 28, x + column - 7);
    text('Signature', x + 7, y + boxHeight - 25, 70, 8.5);
    text('Date', x + 7, y + boxHeight - 13, 24, 8.5);
    line(x + 30, y + boxHeight - 6, x + column - 7);
  }

  startPage(false);
  const metadata = inspectionMetadata(inspection);
  for (let index = 0; index < metadata.length; index += 2) {
    const pair = metadata.slice(index, index + 2);
    const fieldHeight = Math.max(15, ...pair.map(([, value]) => height(clean(value), column)));
    for (const [slot, [label, value]] of pair.entries()) {
      const x = margin + slot * (column + 14);
      text(label, x, y, column, 9, true);
      text(clean(value), x, y + 13, column);
      line(x, y + 13 + fieldHeight, x + column);
    }
    y += fieldHeight + 20;
  }

  text('Checks before work', margin, y, width, 11, true);
  y += 17;
  text(conditionInstructions, margin, y, width, 9);
  y += height(conditionInstructions, width, 9) + 5;
  tableHeader();
  const notes = clean(details.notes);
  const notesHeight = Math.max(24, height(notes, width));
  const names = [clean(details.owner), clean(details.installer)];
  const boxHeight = 80 + Math.max(0, ...names.map((name) => height(name, column - 77, 8.5) - 12));
  const acknowledgementHeight = height(inspectionAcknowledgement, width, 9);
  const signoffHeight = 23 + acknowledgementHeight + boxHeight;
  const footerHeight = notesHeight + 41 + signoffHeight;
  const lastArea = areas.findLast((area) => area.section === 'operation') ?? areas.at(-1);
  for (const section of inspectionSectionOrder) {
    const { title, item, results } = inspectionSections[section];
    const options = Object.entries(results);
    let showSectionHeader = true;
    for (const area of areas.filter((area) => area.section === section)) {
      const name = clean(area.name) || 'Other ' + item.toLowerCase();
      const notes = clean(area.notes);
      const rowHeight = Math.max(37, height(name, left - 12, 9.5, true) + 10, height(notes, right - 12) + 10);
      const required = rowHeight + (showSectionHeader ? sectionHeaderHeight : 0) + (area === lastArea ? footerHeight : 0);
      if (y + required > doc.page.height - margin) {
        startPage(true);
        tableHeader();
        showSectionHeader = true;
      }
      if (showSectionHeader) {
        doc.rect(margin, y, width, sectionHeaderHeight).fillAndStroke('#f6f8f7', rule);
        text(title, margin + 6, y + 4, width - 12, 9, true);
        y += sectionHeaderHeight;
        showSectionHeader = false;
      }
      doc.rect(margin, y, width, rowHeight).lineWidth(0.6).strokeColor(rule).stroke();
      line(margin + left, y, margin + left, y + rowHeight);
      line(margin + left + center, y, margin + left + center, y + rowHeight);
      text(name, margin + 6, y + 5, left - 12, 9.5, true);
      options.forEach(([value, label], index) => {
        const boxX = margin + left + 7;
        const top = y + 5 + 10 * index;
        doc.rect(boxX, top + 1, 7, 7).lineWidth(0.6).strokeColor(rule).stroke();
        if (value === area.result) text('X', boxX + 0.8, top - 0.2, 8, 6.5, true);
        text(label, boxX + 12, top - 1, center - 23, 8.5);
      });
      text(notes, margin + left + center + 6, y + 5, right - 12);
      y += rowHeight;
    }
  }

  if (y + notesHeight + 27 > doc.page.height - margin) startPage(true);
  y += 13;
  text('Additional notes and photo references', margin, y, width, 10, true);
  y += 15;
  text(notes, margin, y, width);
  y += notesHeight;
  line(margin, y, margin + width);
  y += 13;

  if (y + signoffHeight > doc.page.height - margin) startPage(true);
  text('Sign-off before installation', margin, y, width, 11, true);
  y += 16;
  text(inspectionAcknowledgement, margin, y, width, 9);
  y += acknowledgementHeight + 7;
  signature(ownerRole, names[0] ?? '', margin, boxHeight);
  signature(installerRole, names[1] ?? '', margin + column + 14, boxHeight);
  return doc;
}
