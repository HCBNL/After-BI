/**
 * Take the paper out of a signature.
 *
 * People photograph a signature on white (or grey, or cream) paper, or scan
 * it, and the box of background then shows on every ID card and document.
 * This runs in the browser before upload: it reads the paper colour from the
 * picture's edges, makes everything close to it see through, keeps the ink
 * with soft edges, darkens faint ink a little, trims the empty margin and
 * returns a PNG. A picture that already has a see through background is
 * left as it is.
 */

const MAX_SIDE = 1200;

function load(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That image could not be opened. Try a JPG or PNG.'));
    };
    img.src = url;
  });
}

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

export async function cleanSignature(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file;
  const img = await load(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(img.src);
  const frame = ctx.getImageData(0, 0, w, h);
  const px = frame.data;

  /* Already see through at the edges: someone has done this for us. */
  let clearEdge = 0;
  let edgeCount = 0;
  const edge: number[] = [];
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x >= band && x < w - band && y >= band && y < h - band) continue;
      const i = (y * w + x) * 4;
      edgeCount++;
      if (px[i + 3] < 40) clearEdge++;
      else edge.push(lum(px[i], px[i + 1], px[i + 2]));
    }
  }
  if (clearEdge > edgeCount * 0.6) return file;

  /* The paper: the typical brightness of the edges. The ink: the darkest few percent. */
  edge.sort((a, b) => a - b);
  const paper = edge.length ? edge[Math.floor(edge.length * 0.6)] : 255;
  const all: number[] = [];
  for (let i = 0; i < px.length; i += 4 * 7) all.push(lum(px[i], px[i + 1], px[i + 2]));
  all.sort((a, b) => a - b);
  const ink = Math.min(all[Math.floor(all.length * 0.01)] ?? 0, paper - 40);
  /* Anything within this of the paper is paper (shadows and grain included). */
  const clearAbove = paper - Math.max(18, (paper - ink) * 0.22);
  const solidBelow = ink + (clearAbove - ink) * 0.45;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = lum(px[i], px[i + 1], px[i + 2]);
      let a: number;
      if (l >= clearAbove) a = 0;
      else if (l <= solidBelow) a = 255;
      else a = Math.round(((clearAbove - l) / (clearAbove - solidBelow)) * 255);
      a = Math.min(a, px[i + 3]);
      px[i + 3] = a;
      if (a > 0) {
        /* Faint ink comes out a little darker, so a pencil signature still reads. */
        px[i] = Math.round(px[i] * 0.7);
        px[i + 1] = Math.round(px[i + 1] * 0.7);
        px[i + 2] = Math.round(px[i + 2] * 0.7);
      }
      if (a > 60) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(frame, 0, 0);
  if (maxX < 0) return file;

  /* Trim to the ink, with a little room around it. */
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04) + 4;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w, maxX + pad + 1) - sx;
  const sh = Math.min(h, maxY + pad + 1) - sy;
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  out.getContext('2d')?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '-clean.png', { type: 'image/png' });
}
