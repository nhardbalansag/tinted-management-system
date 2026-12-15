import regular from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import bold from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
import type { Inspection } from './inspection-data.js';
import { makeInspectionDocument } from './inspection-pdf-layout.js';

async function loadFont(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Couldn’t load the checklist font.');
  return await response.arrayBuffer();
}

export async function inspectionPdf(inspection: Inspection) {
  const [regularFont, boldFont] = await Promise.all([loadFont(regular), loadFont(bold)]);
  const doc = makeInspectionDocument(inspection, { regular: regularFont, bold: boldFont });
  return await new Promise<Blob>((resolve, reject) => {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    doc.on('data', (chunk: Uint8Array) => { chunks.push(new Uint8Array(chunk)); });
    doc.on('error', reject);
    doc.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
    doc.end();
  });
}
