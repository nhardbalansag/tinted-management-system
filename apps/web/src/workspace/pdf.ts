import PDFDocument from 'pdfkit';
import regular from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import bold from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
import { makeQuotationDocument } from '../../../api/src/quotations/pdf.js';
import type { PdfRenderer } from '../../../api/src/quotations/pdf.js';

async function font(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Couldn’t load the quotation font.');
  return await response.arrayBuffer();
}

export const renderQuotationPdf: PdfRenderer = async (version, audience) => {
  const [regularFont, boldFont] = await Promise.all([font(regular), font(bold)]);
  const doc = makeQuotationDocument(version, audience, PDFDocument, { regular: regularFont, bold: boldFont });
  return await new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    doc.on('data', (chunk: Uint8Array) => { chunks.push(new Uint8Array(chunk)); });
    doc.on('error', reject);
    doc.on('end', () => { void new Blob(chunks).arrayBuffer().then((bytes) => resolve(new Uint8Array(bytes)), reject); });
    doc.end();
  });
};
