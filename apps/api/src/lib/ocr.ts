import path from 'node:path';
import { createRequire } from 'node:module';
import Tesseract from 'tesseract.js';
import { logger } from './logger';

// ─────────────────────────────────────────────────────────────────────────────
// Reading text from a bill photo with Tesseract (free, open source).
// Runs entirely on this computer: the photo is never sent anywhere.
//
// IMPORTANT: tesseract.js downloads its language file from the internet unless
// `langPath` points to a local folder. We always pass the local copy that comes
// with the @tesseract.js-data/eng package, and turn its cache off so it does not
// write files into the project. The engine itself is loaded from node_modules.
// ─────────────────────────────────────────────────────────────────────────────

const require = createRequire(import.meta.url);
const LANG_DIR = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');

const OCR_TIMEOUT_MS = 90_000;

let workerPromise: Promise<Tesseract.Worker> | null = null;

/** One worker for the whole server, started on first use (takes a second or two). */
function getWorker(): Promise<Tesseract.Worker> {
  workerPromise ??= (async () => {
    const worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
      langPath: LANG_DIR, // local folder, never a URL
      cacheMethod: 'none', // do not write a copy of the language file to disk
      gzip: true,
      logger: () => {}, // no progress spam in the server log
      errorHandler: (err: unknown) => logger.error({ err }, 'OCR worker error'),
    });
    await worker.setParameters({
      tessedit_pageseg_mode: Tesseract.PSM.AUTO,
      preserve_interword_spaces: '1', // keep the gaps between bill columns
    });
    return worker;
  })().catch((err) => {
    workerPromise = null; // try again next time
    throw err;
  });
  return workerPromise;
}

/** How Tesseract splits the page. Bills differ, so the scanner may try more than one. */
export const LAYOUTS = {
  auto: Tesseract.PSM.AUTO, // finds blocks and columns itself: best for bordered tables
  column: Tesseract.PSM.SINGLE_COLUMN, // one column of lines of different sizes
  block: Tesseract.PSM.SINGLE_BLOCK, // one block of text: best for plain shop receipts
} as const;
export type Layout = keyof typeof LAYOUTS;

// One scan at a time: the worker is shared, and the layout setting must not change in the middle of
// someone else's scan. Bills are scanned now and then, so a short queue is fine.
let queue: Promise<unknown> = Promise.resolve();

/** Returns the text Tesseract reads from an image (JPG, PNG or WEBP bytes). */
export function readTextFromImage(image: Buffer, layout: Layout = 'auto'): Promise<{ text: string; confidence: number }> {
  const run = queue.then(() => recognize(image, layout));
  queue = run.catch(() => {});
  return run;
}

async function recognize(image: Buffer, layout: Layout): Promise<{ text: string; confidence: number }> {
  const worker = await getWorker();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('OCR timed out')), OCR_TIMEOUT_MS);
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: LAYOUTS[layout] });
    // rotateAuto straightens photos taken at a slight angle.
    const result = await Promise.race([worker.recognize(image, { rotateAuto: true }), timeout]);
    return { text: result.data.text ?? '', confidence: result.data.confidence ?? 0 };
  } catch (err) {
    // A stuck or crashed worker is thrown away; the next scan starts a fresh one.
    workerPromise = null;
    void worker.terminate().catch(() => {});
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
