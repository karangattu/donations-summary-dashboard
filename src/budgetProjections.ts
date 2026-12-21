/**
 * Reads the monthly "Indiv/business contribution" line out of an annual budget (PDF or Excel).
 * Everything runs in the browser: the OCR engine and its language data ship with the app.
 */

export type MonthlyProjections = Record<number, number>;
export type Grid = string[][];

export interface PageWord {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** An error whose message is safe and useful to show to the user. */
export class ProjectionsError extends Error {}

const ROW_NAME = '"Indiv/business contribution"';
const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_HEADER = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?([\s'/-]*(\d{2}|\d{4}))?$/i;
const INDIVIDUAL_ROW = /^(?!\s*total\b).*\bindiv[a-z]*\b.*\b(contrib|donat|donor|giving|gift)/i;

const monthOf = (cell: string): number | null => {
  const text = cell.trim();
  return MONTH_HEADER.test(text) ? MONTH_KEYS.indexOf(text.slice(0, 3).toLowerCase()) : null;
};

const parseAmount = (cell: string): number => {
  const text = cell.replace(/[$\s]/g, '');
  if (/^[-–—]$/.test(text)) return 0;
  const match = /^(\(|-)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\)?$/.exec(text);
  if (!match) return Number.NaN;
  const amount = Number(match[2].replace(/,/g, ''));
  return match[1] ? -amount : amount;
};

interface MonthHeader {
  months: Map<number, number>; // month index -> column
  firstColumn: number;
  totalColumn: number;
}

const readMonthHeader = (row: string[]): MonthHeader | null => {
  const months = new Map<number, number>();
  row.forEach((cell, column) => {
    const month = monthOf(cell);
    if (month !== null && !months.has(month)) months.set(month, column);
  });
  if (months.size < 3) return null;
  const columns = [...months.values()];
  const lastColumn = Math.max(...columns);
  return {
    months,
    firstColumn: Math.min(...columns),
    totalColumn: row.findIndex((cell, column) => column > lastColumn && /total/i.test(cell)),
  };
};

export const hasMonthHeader = (row: string[]) => readMonthHeader(row) !== null;

/** Finds the individual contributions row beneath a row of month headings. */
export const findIndividualContributions = (grid: Grid): { projections: MonthlyProjections; total: number | null } | null => {
  let header: MonthHeader | null = null;
  for (const row of grid) {
    header = readMonthHeader(row) ?? header;
    if (!header || !INDIVIDUAL_ROW.test(row.slice(0, header.firstColumn).join(' '))) continue;

    const projections: MonthlyProjections = {};
    for (const [month, column] of header.months) {
      const cell = (row[column] ?? '').trim();
      if (!cell) continue;
      const amount = parseAmount(cell);
      if (Number.isNaN(amount)) {
        throw new ProjectionsError(`Could not read the ${MONTH_KEYS[month]} amount ("${cell}") in the ${ROW_NAME} row.`);
      }
      projections[month] = amount;
    }
    if (Object.keys(projections).length === 0) continue;

    const total = header.totalColumn >= 0 ? parseAmount(row[header.totalColumn] ?? '') : Number.NaN;
    return { projections, total: Number.isNaN(total) ? null : total };
  }
  return null;
};

/** Rebuilds table rows from positioned words, using the month headings as the columns. */
export const wordsToGrid = (words: PageWord[]): Grid => {
  const middle = (w: PageWord) => (w.y0 + w.y1) / 2;
  const lines: PageWord[][] = [];
  for (const word of words.filter(w => w.text.trim()).sort((a, b) => middle(a) - middle(b))) {
    const line = lines.at(-1);
    if (line && middle(word) - middle(line[0]) < (line[0].y1 - line[0].y0) * 0.6) line.push(word);
    else lines.push([word]);
  }
  for (const line of lines) line.sort((a, b) => a.x0 - b.x0);

  let centers: number[] = [];
  return lines.map(line => {
    const isHeader = hasMonthHeader(line.map(w => w.text));
    if (isHeader) {
      centers = line
        .filter(w => monthOf(w.text) !== null || /^total$/i.test(w.text.trim()))
        .map(w => (w.x0 + w.x1) / 2);
    }
    if (centers.length === 0) return line.map(w => w.text);

    const labelEdge = centers[0] - (centers[1] - centers[0]) / 2;
    const cells: string[] = ['', ...centers.map(() => '')];
    for (const word of line) {
      const center = (word.x0 + word.x1) / 2;
      if (center < labelEdge) {
        cells[0] = `${cells[0]} ${word.text}`.trim();
        continue;
      }
      const distances = centers.map(c => Math.abs(c - center));
      cells[distances.indexOf(Math.min(...distances)) + 1] += word.text;
    }
    return cells;
  });
};

/** Extracts projections from one PDF page, checking the months against the budget's own Total. */
export const projectionsFromPage = (words: PageWord[], isOcr: boolean): MonthlyProjections | null => {
  const found = findIndividualContributions(wordsToGrid(words));
  if (!found) return null;

  const sum = Object.values(found.projections).reduce((a, b) => a + b, 0);
  // Budgets print whole dollars, so twelve rounded months can differ from the total by up to $6.
  const matchesTotal = found.total !== null && Math.abs(sum - found.total) <= 6;
  if (!matchesTotal && (isOcr || found.total !== null)) {
    throw new ProjectionsError(
      `The monthly amounts read from the ${ROW_NAME} row could not be confirmed against its Total column, so they were not used. Please upload the Excel version of this budget instead.`
    );
  }
  return found.projections;
};

const createOcr = async () => {
  const [{ createWorker, PSM }, workerUrl, coreUrl, languageUrl] = await Promise.all([
    import('tesseract.js'),
    import('tesseract.js/dist/worker.min.js?url'),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'),
    import('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'),
  ]);
  const absolute = (url: string) => new URL(url, location.href).href;

  // createWorker never settles when language setup fails, so surface that through errorHandler.
  const worker = await new Promise<Awaited<ReturnType<typeof createWorker>>>((resolve, reject) => {
    createWorker('eng', 1, {
      workerPath: absolute(workerUrl.default),
      corePath: absolute(coreUrl.default),
      // tesseract.js appends "/eng.traineddata.gz"; the "#" keeps that out of the request,
      // so our bundled (hashed) file is fetched instead of the library's default CDN copy.
      langPath: `${absolute(languageUrl.default)}#`,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: reject,
    }).then(resolve, reject);
  });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  return worker;
};

export const readPdfProjections = async (file: File): Promise<MonthlyProjections> => {
  const [pdfjs, pdfWorkerUrl] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl.default;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let ocr: Awaited<ReturnType<typeof createOcr>> | null = null;
  try {
    const pdf = await loadingTask.promise;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const textWords = items.flatMap((item): PageWord[] => {
        if (!('str' in item) || !item.str.trim()) return [];
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        // One text item can span several cells; place each word by its share of the item's width.
        const charWidth = item.width / item.str.length;
        return [...item.str.matchAll(/\S+/g)].map(match => ({
          text: match[0],
          x0: x + match.index * charWidth,
          x1: x + (match.index + match[0].length) * charWidth,
          y0: y - item.height,
          y1: y,
        }));
      });

      if (textWords.length > 0) {
        const projections = projectionsFromPage(textWords, false);
        if (projections) return projections;
        continue;
      }

      // No text layer (scans, "Print to PDF" outlines): render the page and OCR it.
      const canvas = document.createElement('canvas');
      const renderViewport = page.getViewport({ scale: 3 });
      canvas.width = Math.ceil(renderViewport.width);
      canvas.height = Math.ceil(renderViewport.height);
      await page.render({ canvas, viewport: renderViewport }).promise;
      ocr ??= await createOcr();
      const { data } = await ocr.recognize(canvas, {}, { blocks: true });
      const ocrWords = (data.blocks ?? []).flatMap(block =>
        block.paragraphs.flatMap(paragraph =>
          paragraph.lines.flatMap(line => line.words.map(word => ({ text: word.text, ...word.bbox })))
        )
      );
      const projections = projectionsFromPage(ocrWords, true);
      if (projections) return projections;
    }
  } finally {
    await ocr?.terminate();
    await loadingTask.destroy();
  }
  throw new ProjectionsError(`No ${ROW_NAME} row with monthly columns was found in this PDF.`);
};

/** Returns every sheet as rows of text, without blank rows. */
export const readExcelSheets = async (file: File): Promise<Grid[]> => {
  const { default: readExcelFile } = await import('read-excel-file/browser');
  const sheets = await readExcelFile(file);
  return sheets.map(({ data }) =>
    data
      .map(row => row.map(cell => {
        if (cell === null || cell === undefined) return '';
        // Month headings are often real dates formatted to show only the month.
        if (cell instanceof Date) return `${MONTH_KEYS[cell.getUTCMonth()]} ${cell.getUTCFullYear()}`;
        return String(cell).trim();
      }))
      .filter(row => row.some(Boolean))
  );
};
