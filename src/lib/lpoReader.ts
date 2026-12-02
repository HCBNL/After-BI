/**
 * Reads an order photo into text for the Smart LPO.
 *
 * Today this runs in the browser with Tesseract: free, nothing leaves the
 * device, good on screenshots and printed text, weaker on handwriting. The
 * language model and engine are fetched once on first use and cached by the
 * browser.
 *
 * To move to an AI reader later (better on handwriting), replace the body of
 * `readImage` with a call to an API route that sends the photo to the model
 * and returns the text it reads. Nothing else in the Smart LPO changes.
 */

export async function readImage(file: Blob, onProgress?: (share: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') onProgress?.(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text ?? '';
  } finally {
    await worker.terminate();
  }
}
