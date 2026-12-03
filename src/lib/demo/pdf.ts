/** Small, dependency-free PDF for the demo's original study content. */
export function demoPdf(title: string, paragraphs: string[]): Uint8Array<ArrayBuffer> {
  const hex = (s: string) => [...s].map((c) => {
    const extra: Record<string, number> = { '•': 149, '–': 150, '—': 151, '’': 146, '“': 147, '”': 148 };
    return (extra[c] ?? (c.charCodeAt(0) <= 255 ? c.charCodeAt(0) : 63)).toString(16).padStart(2, '0');
  }).join('');
  const lines = paragraphs.flatMap((p) => {
    const out: string[] = []; let line = '';
    for (const word of p.split(/\s+/)) {
      if (line.length + word.length > 83) { out.push(line); line = ''; }
      line += `${line ? ' ' : ''}${word}`;
    }
    return [...out, line, ''];
  });
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 42) pages.push(lines.slice(i, i + 42));
  if (!pages.length) pages.push([]);
  const objects = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  const pageIds: number[] = [];
  for (const [index, page] of pages.entries()) {
    const pageId = objects.length + 1; const contentId = pageId + 1; pageIds.push(pageId);
    const stream = [
      '0.388 0.400 0.945 rg 0 792 595 50 re f',
      `BT /F1 12 Tf 1 1 1 rg 42 812 Td <${hex('STUDY TRACK / MARKETING')}> Tj ET`,
      `BT /F1 17 Tf 0.12 0.14 0.24 rg 42 758 Td <${hex(title)}> Tj ET`,
      'BT /F1 11 Tf 0.20 0.23 0.30 rg 42 718 Td 15 TL',
      ...page.map((line) => `<${hex(line)}> Tj T*`), 'ET',
      `BT /F1 9 Tf 0.45 0.45 0.5 rg 42 35 Td <${hex(`Material autoral • preparação ENEM e vestibulares | ${index + 1}/${pages.length}`)}> Tj ET`,
    ].join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
