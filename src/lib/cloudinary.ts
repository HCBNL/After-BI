/**
 * Image hosting.
 *
 * Crests, staff photos and the principal's signature go to Cloudinary rather
 * than Firebase Storage. Two reasons, both practical: a new Firebase project
 * cannot create a Storage bucket without a billing card attached, and
 * Cloudinary resizes and re-encodes on delivery, so a head teacher who uploads
 * a 4 MB phone photo of the school crest still gets a 20 KB WebP in the
 * navigation bar.
 *
 * Uploads are **unsigned**. The browser posts straight to Cloudinary with an
 * upload preset name — a public identifier, not a key — so no secret is
 * inlined into the bundle. The preset is what constrains the upload: set it to
 * images only, cap the file size, and point it at a folder. Anyone who reads
 * the bundle can upload to that folder and nothing else, which is the same
 * exposure a public form has.
 *
 * Set up once, in Cloudinary → Settings → Upload → Upload presets:
 *   Signing mode      Unsigned
 *   Folder            getschool
 *   Allowed formats   jpg, png, webp, svg
 *   Max file size     2000000
 */

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;

/** True when uploads are possible. The app still runs without it; nothing can be uploaded. */
export const cloudinaryConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET);

/** 2 MB. Anything above this is a photograph nobody meant to upload. */
export const MAX_UPLOAD_BYTES = 2_000_000;

/**
 * 100 MB for a video. Far above an image, far below what would knock a phone
 * over — a minute of walkthrough footage is a few megabytes, and a preset that
 * accepts video at all almost always caps it lower than this anyway.
 */
export const MAX_VIDEO_BYTES = 100_000_000;

export type UploadKind = 'logo' | 'signature' | 'photo' | 'banner' | 'site' | 'question' | 'notice';

interface CloudinaryResponse {
  secure_url?: string;
  public_id?: string;
  error?: { message?: string };
}

/**
 * Send one image to Cloudinary and get back the URL to store.
 *
 * The returned URL is a plain delivery URL. Ask for a sized version with
 * `imageUrl()` at the point of display rather than storing a transformed URL —
 * the same crest is a 40 px favicon, a 34 px navigation mark and a 16 mm block
 * on a PDF, and only the caller knows which.
 */
export async function uploadImage(file: File, kind: UploadKind): Promise<string> {
  if (!cloudinaryConfigured) {
    throw new Error(
      'Image uploads are not set up. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET, then redeploy.',
    );
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('That is not an image. Use a PNG, JPG, WebP or SVG file.');
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `That file is ${(file.size / 1_000_000).toFixed(1)} MB. Please use one under 2 MB. A crest rarely needs more.`,
    );
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', UPLOAD_PRESET!);
  // Grouped so a school's files are easy to find, and easy to delete.
  form.append('folder', `getschool/${kind}`);

  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('Could not reach Cloudinary. Check the connection and try again.');
  }

  const body = (await response.json().catch(() => ({}))) as CloudinaryResponse;

  if (!response.ok || !body.secure_url) {
    // Cloudinary's own message is specific and worth passing through —
    // "Upload preset not found" tells you exactly what to fix.
    throw new Error(body.error?.message ?? `Cloudinary refused the upload (${response.status}).`);
  }

  return body.secure_url;
}

/** A birth certificate scan is bigger than a crest. */
export const MAX_DOCUMENT_BYTES = 8_000_000;

const DOCUMENT_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
];

/**
 * Send one student document to Cloudinary and get back the URL to store.
 *
 * Posted to `auto/upload`, not `image/upload`. A birth certificate arrives as
 * a PDF about as often as a photograph, and the image endpoint rejects a PDF
 * outright — `auto` lets Cloudinary decide the resource type from the file it
 * is given, so one function handles both.
 *
 * HEIC is in the accepted list because it is what an iPhone produces by
 * default, and a parent photographing a certificate on an iPhone is the single
 * most likely way a document reaches this school. Cloudinary converts it on
 * the way in.
 *
 * 8 MB rather than the 2 MB a crest gets: a phone photograph of an A4 page is
 * routinely 4 or 5, and rejecting it would send the parent away to find a
 * compression tool.
 */
export async function uploadDocument(file: File): Promise<{ url: string; mime: string }> {
  if (!cloudinaryConfigured) {
    throw new Error(
      'File uploads are not set up. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET, then redeploy.',
    );
  }

  if (!DOCUMENT_TYPES.includes(file.type)) {
    throw new Error('Use a PDF or a photograph (PNG, JPG, WebP or HEIC).');
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error(
      `That file is ${(file.size / 1_000_000).toFixed(1)} MB. Please use one under 8 MB.`,
    );
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', UPLOAD_PRESET!);
  form.append('folder', 'getschool/documents');

  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('Could not reach Cloudinary. Check the connection and try again.');
  }

  const body = (await response.json().catch(() => ({}))) as CloudinaryResponse;

  if (!response.ok || !body.secure_url) {
    /*
     * Cloudinary's own message is worth passing through. The one a school will
     * actually meet here is about the upload preset refusing PDFs — the
     * shipped preset allows images only, and the fix is to add `pdf` to its
     * allowed formats, which is exactly what the message says.
     */
    throw new Error(body.error?.message ?? `Cloudinary refused the upload (${response.status}).`);
  }

  return { url: body.secure_url, mime: file.type };
}

interface SignedUpload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
}

/** A signature for one video upload from `/api/cloudinary-sign`, or null. */
async function signVideoUpload(): Promise<SignedUpload | null> {
  try {
    const { requireAuth } = await import('./firebase');
    const user = requireAuth().currentUser;
    if (!user) return null;
    const response = await fetch('/api/cloudinary-sign', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await user.getIdToken()}` },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<SignedUpload>;
    return body.cloudName && body.apiKey && body.signature && body.timestamp && body.folder
      ? (body as SignedUpload)
      : null;
  } catch {
    return null;
  }
}

/**
 * Send one video to Cloudinary and get back the URL to store.
 *
 * The same unsigned preset as an image, posted to the `video/upload` endpoint
 * rather than `image/upload`. Whether it succeeds depends on the preset: the
 * setup this project ships allows images only, so a school that wants to upload
 * video adds `mp4` (and a larger max file size) to the preset's allowed formats
 * first. When the preset refuses, Cloudinary's own message — "Video uploads are
 * not allowed", say — is passed straight through, which tells the owner exactly
 * what to change. A pasted YouTube or Vimeo link needs none of this and is the
 * path most schools will take; this is here for the one that would rather host
 * its own.
 */
export async function uploadVideo(file: File): Promise<string> {
  if (!cloudinaryConfigured) {
    throw new Error(
      'Uploads are not set up. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET, then redeploy.',
    );
  }

  if (!file.type.startsWith('video/')) {
    throw new Error('That is not a video. Use an MP4, or paste a YouTube or Vimeo link instead.');
  }

  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(
      `That file is ${(file.size / 1_000_000).toFixed(0)} MB. Please use one under 100 MB, or paste a YouTube or Vimeo link instead.`,
    );
  }

  const form = new FormData();
  form.append('file', file);

  /*
   * Signed first. `/api/cloudinary-sign` signs the upload with the account's
   * own key, so the preset's images-only setting does not apply and nothing
   * has to be loosened for everybody who can read the bundle. The unsigned
   * preset is used only when the signing function is not available.
   */
  const signed = await signVideoUpload();
  if (signed) {
    form.append('api_key', signed.apiKey);
    form.append('timestamp', String(signed.timestamp));
    form.append('signature', signed.signature);
    form.append('folder', signed.folder);
  } else {
    form.append('upload_preset', UPLOAD_PRESET!);
    form.append('folder', 'getschool/video');
  }

  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${signed?.cloudName ?? CLOUD_NAME}/video/upload`, {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error('Could not reach Cloudinary. Check the connection and try again.');
  }

  const body = (await response.json().catch(() => ({}))) as CloudinaryResponse;

  if (!response.ok || !body.secure_url) {
    throw new Error(
      body.error?.message ??
        `Cloudinary refused the upload (${response.status}). The upload preset may not allow video.`,
    );
  }

  return body.secure_url;
}

/**
 * Take an image off Cloudinary for good.
 *
 * Deleting needs the account's API secret to sign the request, and a secret in
 * a `VITE_` variable is a secret in the bundle, so the signature is made by
 * `api/cloudinary-delete.ts` and this only names the file. See the note at the
 * top of that file.
 *
 * NEVER THROWS
 *
 * Called when a photograph is replaced or removed, and by then the change the
 * person asked for has already been made. Failing here would mean telling
 * somebody their photograph could not be removed when it plainly has been. A
 * file that outlives its record is a tidiness problem; an error message that
 * contradicts the screen is a trust problem.
 */
export async function deleteImage(url: string | undefined): Promise<void> {
  if (!url || !url.includes('res.cloudinary.com')) return;

  try {
    const { requireAuth } = await import('./firebase');
    const user = requireAuth().currentUser;
    if (!user) return;

    await fetch('/api/cloudinary-delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
      body: JSON.stringify({ url }),
    });
  } catch {
    // The endpoint is not deployed, the network is down, the account has no
    // secret set. None of that is the person's problem right now.
  }
}

/**
 * A delivery URL sized for where it is going.
 *
 * Cloudinary transformations are path segments, so this rewrites the URL rather
 * than calling anything. `f_auto` picks WebP or AVIF per browser and `q_auto`
 * picks a quality that still looks right — together they are usually an
 * order of magnitude off the original.
 *
 * A URL that is not Cloudinary's is returned untouched, so a school that pasted
 * a link to their existing crest still works.
 */
export function imageUrl(url: string | undefined, options?: { width?: number; height?: number }): string {
  if (!url || !url.includes('/upload/')) return url ?? '';

  const parts = ['f_auto', 'q_auto'];
  if (options?.width) parts.push(`w_${Math.round(options.width * 2)}`); // 2× for retina
  if (options?.height) parts.push(`h_${Math.round(options.height * 2)}`);
  if (options?.width || options?.height) parts.push('c_limit');

  return url.replace('/upload/', `/upload/${parts.join(',')}/`);
}

/**
 * Cloudinary needs an image as data before it can go into a PDF.
 *
 * jsPDF cannot fetch; it needs the bytes. Cloudinary sends
 * `Access-Control-Allow-Origin: *` on delivery URLs, so this works from the
 * browser — but it is still a network call that can fail, and the report card
 * falls back to the drawn crest when it does.
 */
export async function toDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * The first frame of a Cloudinary video, as a picture: what shows before the
 * video starts, and instead of it for a visitor who asked for less motion.
 * Empty for any other kind of link, which has no still to ask for.
 */
export function videoStill(url: string | undefined, width: number): string {
  if (!url || !url.includes('/video/upload/')) return '';
  return url
    .replace('/video/upload/', `/video/upload/so_0,q_auto,w_${width},c_limit/`)
    .replace(/\.[a-z0-9]+(\?.*)?$/i, '.jpg');
}
