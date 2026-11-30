import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { pricingWarnings } from '@tint/shared-types';
import type { QuotationLineEstimate, QuotationVersion } from '@tint/shared-types';

export type QuotationAudience = 'customer' | 'owner';

const regularFont = readFileSync(fileURLToPath(import.meta.resolve('@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf')));
const boldFont = readFileSync(fileURLToPath(import.meta.resolve('@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf')));
const ink = '#152b25';
const muted = '#526761';
const accent = '#126650';
const rule = '#c9d9d3';
const edge = 48;
const foot = 56;
const integers = new Intl.NumberFormat('en-PH');
const ratio = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 2 });
const dates = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

function pesos(cents: number) {
  const absolute = BigInt(Math.abs(cents));
  return (cents < 0 ? '-' : '') + '₱' + integers.format(absolute / 100n) + '.' + String(absolute % 100n).padStart(2, '0');
}

function percent(basisPoints: number | null) {
  return basisPoints === null ? 'Unavailable' : ratio.format(basisPoints / 10_000);
}

function date(value: string) {
  return dates.format(new Date(value + 'T00:00:00Z'));
}

function clean(value: string) {
  return value.normalize('NFC').replace(/\p{Cc}/gu, (character) => '\n\r\t'.includes(character) ? character : '');
}

type Document = InstanceType<typeof PDFDocument>;

function layout(doc: Document, dense: boolean) {
  const width = doc.page.width - edge * 2;
  function ensure(height: number) {
    if (doc.y + height > doc.page.height - foot) doc.addPage();
  }
  function text(value: string, options: { size?: number; color?: string; bold?: boolean } = {}) {
    doc.font(options.bold ? 'Bold' : 'Regular').fontSize(options.size ?? 10).fillColor(options.color ?? ink);
    doc.text(clean(value), edge, doc.y, { width, lineGap: 2.5 });
  }
  function section(title: string, followingHeight = 42) {
    ensure(20 + followingHeight);
    doc.moveDown(0.75);
    text(title, { size: 12, bold: true, color: accent });
    doc.moveDown(0.25);
  }
  function line(label: string, value: string, emphasis = false) {
    const valueWidth = 150;
    const labelWidth = width - valueWidth - 18;
    doc.font(emphasis ? 'Bold' : 'Regular').fontSize(emphasis ? 12 : 10);
    const height = doc.heightOfString(clean(label), { width: labelWidth, lineGap: 2 }) + (dense ? 8 : 12);
    ensure(height);
    const y = doc.y;
    doc.fillColor(emphasis ? accent : ink).text(clean(label), edge, y + 3, { width: labelWidth, lineGap: 2 });
    doc.text(clean(value), edge + width - valueWidth, y + 3, { width: valueWidth, align: 'right' });
    doc.y = y + height;
    doc.moveTo(edge, doc.y).lineTo(edge + width, doc.y).lineWidth(0.5).strokeColor(rule).stroke();
    doc.y += 3;
  }
  return { text, section, line };
}

function ownerDetails(out: ReturnType<typeof layout>, item: QuotationLineEstimate) {
  const { estimate, plan, windows, service, materials, labor } = item;
  out.section(service.name + ' | Internal costs', 275);
  out.line('Film', pesos(estimate.cost.filmCentavos));
  out.line('Supplies', pesos(estimate.cost.supplyCentavos));
  out.line('Labor', pesos(estimate.cost.laborCentavos));
  out.line('Overhead', pesos(estimate.cost.overheadCentavos));
  out.line('Equipment', pesos(estimate.cost.equipmentCentavos));
  out.line('Additional costs', pesos(estimate.cost.additionalCentavos));
  out.line('Service cost', pesos(estimate.cost.totalCentavos), true);
  out.line('Estimated service profit', pesos(estimate.price.profitCentavos));
  out.line('Markup', percent(estimate.price.markupBasisPoints));
  out.line('Margin', percent(estimate.price.marginBasisPoints));
  if (labor) out.text(labor.name + ' | ' + service.laborMinutes + ' min at ' + pesos(labor.hourlyCentavos) + ' per hour', { color: muted });
  for (const warning of estimate.price.warnings) out.text(pricingWarnings[warning], { color: '#89430e' });

  if (materials.length) {
    out.section('Catalog purchase costs and suppliers');
    for (const material of materials) {
      const size = (material.rollWidthMm === null ? '' : integers.format(material.rollWidthMm) + ' mm x ')
        + integers.format(material.purchaseQuantityBase) + ' ' + material.stockUnit;
      out.text(material.code + ' | ' + material.name + ' | ' + pesos(material.purchaseCostCentavos) + ' per ' + size);
      out.text('Supplier  ' + (material.supplier ?? 'Unassigned'), { color: muted });
    }
  }

  if (windows.length) {
    out.section('Required film cuts');
    for (const window of windows) {
      const width = window.widthMm + 2 * window.allowanceMm;
      const length = window.heightMm + 2 * window.allowanceMm;
      const film = materials.find(({ id }) => id === window.filmId)?.name ?? '';
      out.text(window.quantity + ' x ' + window.name + ' | ' + width + ' x ' + length + ' mm | ' + film
        + (window.allowRotation ? ' | Rotation allowed' : ''));
    }
    out.text('Film waste allowance  ' + percent(service.wasteBasisPoints), { color: muted });
  }

  out.section('Stock availability at issue');
  out.text(plan.stockCostCentavos === null ? 'Incomplete stock coverage' : 'Estimated stock material cost  ' + pesos(plan.stockCostCentavos));
  for (const film of plan.films) {
    for (const part of film.plans) {
      const source = part.type === 'roll' ? 'Roll #' : 'Remnant #';
      out.text(film.name + ' | ' + source + part.id + ' | ' + part.stockWidthMm + ' x ' + part.drawLengthMm
        + ' mm draw | ' + part.pieces.length + ' cuts | ' + pesos(part.costCentavos));
    }
    if (film.unplaced.length) out.text(film.name + ' | ' + film.unplaced.length + ' unplaced cuts', { color: '#89430e' });
  }
  for (const supply of plan.supplies) {
    const covered = supply.lots.reduce((total, lot) => total + lot.quantityBase, 0);
    out.text(supply.name + ' | ' + integers.format(covered) + ' of ' + integers.format(supply.quantityBase)
      + ' ' + supply.stockUnit + ' covered' + (supply.stockCostCentavos === null ? ' | Short stock' : ''));
  }
}

async function collect(doc: Document) {
  const chunks: Buffer[] = [];
  for await (const chunk of doc) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

export async function renderQuotationPdf(version: QuotationVersion, audience: QuotationAudience): Promise<Buffer> {
  const { number, snapshot } = version;
  const owner = audience === 'owner';
  const heading = owner ? 'Owner quotation' : 'Customer quotation';
  const identifier = number + ' | Version ' + version.version;
  const creation = new Date(version.issuedAt);
  const doc = new PDFDocument({
    autoFirstPage: false, bufferPages: true, size: 'A4',
    margins: { top: 57, bottom: foot, left: edge, right: edge },
    info: { Title: heading + ' ' + number, Author: snapshot.offer.shopName, CreationDate: creation, ModDate: creation },
  });
  doc.registerFont('Regular', regularFont);
  doc.registerFont('Bold', boldFont);
  doc.addPage();
  const out = layout(doc, owner);

  out.text(snapshot.offer.shopName, { size: 25, bold: true });
  if (snapshot.offer.shopContact) out.text(snapshot.offer.shopContact, { color: muted });
  out.section('Prepared for');
  out.text(snapshot.customer.name, { size: 13, bold: true });
  if (snapshot.vehicle) {
    out.text(snapshot.vehicle.label + (snapshot.vehicle.plate ? ' | Plate ' + snapshot.vehicle.plate : ''));
  }
  out.text('Issued ' + date(version.issuedOn) + '   |   Valid through ' + date(version.validUntil), { color: muted });

  out.section('Services');
  for (const { service, coverage, estimate } of snapshot.lines) {
    out.line(service.name, pesos(estimate.price.listCentavos));
    out.text(coverage + (estimate.windowPieces ? ' | ' + estimate.windowPieces + ' window pieces' : ''), { color: muted });
    if (estimate.price.discountCentavos) out.line('Service discount', '-' + pesos(estimate.price.discountCentavos));
  }
  out.section('Quotation total', 100);
  out.line('Package subtotal', pesos(snapshot.totals.listCentavos));
  out.line('Total discount', pesos(snapshot.totals.discountCentavos));
  out.line('Total payable', pesos(snapshot.totals.sellingCentavos), true);

  out.section('Warranty');
  out.text(snapshot.offer.warranty);
  out.section('Terms');
  out.text(snapshot.offer.terms);
  if (owner) {
    out.section('Internal totals', 130);
    out.line('Total service cost', pesos(snapshot.totals.costCentavos));
    out.line('Estimated profit', pesos(snapshot.totals.profitCentavos), true);
    out.line('Actual markup', percent(snapshot.totals.markupBasisPoints));
    out.line('Actual margin', percent(snapshot.totals.marginBasisPoints));
    out.text('Combined stock coverage  ' + (snapshot.totals.stockMaterialCentavos === null
      ? 'Incomplete' : pesos(snapshot.totals.stockMaterialCentavos)));
    for (const item of snapshot.lines) ownerDetails(out, item);
  } else {
    out.section('Customer acceptance', 70);
    out.text('I accept this quotation and its terms.');
    doc.moveDown(1.1);
    out.text('Signature __________________________________    Date ________________', { color: muted });
  }

  const pages = doc.bufferedPageRange();
  for (let index = pages.start; index < pages.start + pages.count; index++) {
    doc.switchToPage(index);
    const width = doc.page.width - edge * 2;
    doc.rect(0, 0, doc.page.width, 7).fill(accent);
    doc.font('Bold').fontSize(9).fillColor(accent).text(heading.toUpperCase(), edge, 28, { width });
    doc.font('Regular').fontSize(9).fillColor(muted).text(identifier, edge, 28, { width, align: 'right' });
    const y = doc.page.height - 38;
    doc.page.margins.bottom = 18;
    doc.moveTo(edge, y - 7).lineTo(edge + width, y - 7).lineWidth(0.5).strokeColor(rule).stroke();
    doc.font('Regular').fontSize(8).fillColor(muted).text(
      (owner ? 'Internal copy' : 'Customer copy') + '  |  ' + (index + 1) + ' of ' + pages.count,
      edge, y, { width, align: 'right' },
    );
  }
  const result = collect(doc);
  doc.end();
  return await result;
}
