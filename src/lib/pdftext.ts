// Liest die Textzeilen eines PDFs im Browser. Das PDF verlässt das Gerät nicht.
// pdf.js wird erst beim ersten PDF geladen, damit die App schnell startet.
// Die „legacy“-Version läuft auch auf älteren iPhones.

type Item = { str: string; transform: number[] };

export async function readLines(file: Blob): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { default: workerUrl } = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  const lines: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    lines.push(...groupLines(content.items.filter((it) => 'str' in it) as Item[]));
  }
  await task.destroy();
  return lines;
}

/** Fasst Textstücke mit (fast) gleicher Höhe zu Zeilen zusammen, von oben nach unten, links nach rechts. */
export function groupLines(items: Item[]): string[] {
  const its = items.filter((it) => it.str.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
  const lines: string[] = [];
  let grp: Item[] = [];
  let ref: number | null = null;
  const flush = () => {
    if (grp.length) lines.push(grp.sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str.trim()).join(' '));
    grp = [];
    ref = null;
  };
  for (const it of its) {
    if (ref !== null && ref - it.transform[5] > 4) flush();
    if (ref === null) ref = it.transform[5];
    grp.push(it);
  }
  flush();
  return lines;
}
