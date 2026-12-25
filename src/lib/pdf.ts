/**
 * Minimal zero-dependency PDF-1.4 generator for text documents.
 * Produces valid PDF bytes conforming to standard PDF specifications
 * with magic bytes %PDF-1.4, xref table, and %%EOF.
 */

function escapePdfText(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function generateSimplePdf(_title: string, textContent: string): Uint8Array {
  const lines = textContent.split('\n');
  const maxLinesPerPage = 42;
  const pages: string[][] = [];

  let currentLineChunk: string[] = [];
  for (const line of lines) {
    // Word wrap long lines (~80 chars)
    if (line.length > 80) {
      const words = line.split(' ');
      let cur = '';
      for (const w of words) {
        if ((cur + ' ' + w).trim().length <= 80) {
          cur = (cur + ' ' + w).trim();
        } else {
          currentLineChunk.push(cur);
          cur = w;
          if (currentLineChunk.length >= maxLinesPerPage) {
            pages.push(currentLineChunk);
            currentLineChunk = [];
          }
        }
      }
      if (cur) currentLineChunk.push(cur);
    } else {
      currentLineChunk.push(line);
    }

    if (currentLineChunk.length >= maxLinesPerPage) {
      pages.push(currentLineChunk);
      currentLineChunk = [];
    }
  }

  if (currentLineChunk.length > 0 || pages.length === 0) {
    pages.push(currentLineChunk);
  }

  // Construct PDF Objects
  const objects: string[] = [];
  // 1: Catalog
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  // 2: Pages placeholder (will fill in kids)
  const pageObjIds: number[] = [];
  // We'll populate pages starting at obj 4
  let nextObjId = 4;

  const contentStreams: { pageObjId: number; streamObjId: number; content: string }[] = [];

  for (const pageLines of pages) {
    const pageId = nextObjId++;
    const streamId = nextObjId++;
    pageObjIds.push(pageId);

    let stream = 'BT\n/F1 9 Tf\n40 780 Td\n13 TL\n';
    for (const l of pageLines) {
      stream += `(${escapePdfText(l)}) '\n`;
    }
    stream += 'ET';

    contentStreams.push({
      pageObjId: pageId,
      streamObjId: streamId,
      content: stream,
    });
  }

  // 2: Pages
  const kidsStr = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  objects.push(`<< /Type /Pages /Kids [${kidsStr}] /Count ${pageObjIds.length} >>`);

  // 3: Font (Helvetica)
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  // Page and Stream objects
  for (const item of contentStreams) {
    // Page obj
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${item.streamObjId} 0 R >>`
    );
    // Stream obj
    const streamBytes = new TextEncoder().encode(item.content);
    objects.push(
      `<< /Length ${streamBytes.length} >>\nstream\n${item.content}\nendstream`
    );
  }

  // Build the complete file buffer
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    const objNum = i + 1;
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${objNum} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${offsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
