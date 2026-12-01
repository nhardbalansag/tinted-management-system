import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { makeQuotationDocument } from './pdf.js';
import type { PdfRenderer } from './pdf.js';

const fonts = {
  regular: readFileSync(fileURLToPath(import.meta.resolve('@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf'))),
  bold: readFileSync(fileURLToPath(import.meta.resolve('@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf'))),
};

async function collect(doc: ReturnType<typeof makeQuotationDocument>) {
  const chunks: Buffer[] = [];
  for await (const chunk of doc) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

export const renderQuotationPdf: PdfRenderer = async (version, audience) => {
  const doc = makeQuotationDocument(version, audience, PDFDocument, fonts);
  const result = collect(doc);
  doc.end();
  return await result;
};
