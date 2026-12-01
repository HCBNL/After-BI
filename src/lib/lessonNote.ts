/**
 * The browser half of lesson-note drafting.
 *
 * Two jobs, and neither of them knows anything about a language model: this
 * file posts to `/api/lesson-note` and reads plain text back. Which provider is
 * behind that endpoint, what it costs and how it streams are all decided in
 * `api/lesson-note.ts`, where the key lives — because a key in a `VITE_`
 * variable is a key in the bundle, and that is the one rule this codebase does
 * not bend.
 *
 * The text arrives a sentence at a time. That is not decoration: a lesson note
 * takes ten to twenty seconds to write, and twenty seconds of a spinner on a
 * Nigerian mobile connection is indistinguishable from a page that has hung.
 * Words appearing are the only honest progress bar there is.
 */

import { requireAuth } from './firebase';

export interface DraftRequest {
  /**
   * What to write.
   *
   * `note` is the class note and is what almost every call asks for. `brief`
   * is the short "what will you cover" paragraph the wizard offers to draft
   * from the topic, and it is the objectives the note is then built from.
   * `plan` is the old separate lesson plan, kept so an existing note that has
   * one can still be regenerated against it; nothing new asks for it.
   */
  kind: 'plan' | 'note' | 'brief';
  /** How much to write. */
  level?: 'basic' | 'standard' | 'professional';
  /**
   * The school's scheme of work for this subject this term, in teaching order.
   *
   * THE MOST IMPORTANT FIELD ON THIS OBJECT, and the newest.
   *
   * Without it the model decides for itself how far a topic goes, and it is
   * generous: a note on Energy grows a paragraph on nuclear fission because
   * fission is energy. Two weeks later a test is generated from the scheme and
   * a class is asked about something no teacher taught. The teacher gets the
   * blame and the marks mean nothing.
   *
   * With it, the entry matching the topic is the ceiling and the entries
   * around it are the walls. The server does the constraining, in `boundsFor`;
   * this side's only job is to send the list whenever the school has filed
   * one.
   */
  scheme?: string[];
  /** The teacher's own description of the lesson, for the plan. */
  brief?: string;
  /** The plan, required to write a note from it. */
  plan?: string;
  /** A note the teacher already has, when the plan is being worked out of it. */
  note?: string;
  /** Photographs of a note, already shrunk. Base64, no data: prefix. */
  images?: { media_type: string; data: string }[];
  mode: 'generate' | 'improve';
  /**
   * The section, and nothing narrower.
   *
   * There is no class and no year group. A note is written for Primary, or for
   * Junior, and it is the same piece of teaching in every room of
   * that section — which is what the model needs to know to pitch the language
   * and pick the examples.
   */
  section: string;
  subjectName: string;
  topic: string;
  subTopic?: string;
  duration?: string;
  periods?: string;
  existing?: string;
}

/**
 * Ask for a note and receive it as it is written.
 *
 * `onText` is called with the note so far, not with each fragment — a caller
 * that only ever renders the latest value cannot get the order wrong or drop a
 * chunk, which is the classic bug in streaming UIs.
 *
 * Returns the finished note. Throws with a sentence a teacher can act on.
 */
export async function draftLessonNote(
  input: DraftRequest,
  options: { onText?: (soFar: string) => void; signal?: AbortSignal } = {},
): Promise<string> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');

  const token = await user.getIdToken();

  const response = await fetch('/api/lesson-note', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
    signal: options.signal,
  });

  if (!response.ok) {
    /*
     * The endpoint answers failures as JSON and successes as a text stream, so
     * a JSON body here is a message written for this exact situation — the
     * daily limit, an expired sign-in, a model name gone stale. Anything else
     * means the request never reached the function at all.
     */
    let message = `The drafting service is not answering (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      if (response.status === 404) {
        message =
          'The drafting endpoint is not deployed. Push the api/ folder and redeploy on Vercel.';
      }
    }
    throw new Error(message);
  }

  if (!response.body) throw new Error('The drafting service returned nothing.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    options.onText?.(text);
  }

  const finished = text.trim();
  if (!finished) throw new Error('The draft came back empty. Please try again.');
  return finished;
}

/* ------------------------------------------------------------- photographs */

/** The longest edge a photographed page is shrunk to before it is sent. */
const PHOTO_EDGE = 1600;

/**
 * Shrink a photograph in the browser, before it goes anywhere.
 *
 * A phone camera hands back a four megabyte picture. Four of those is a
 * request body no serverless function will accept, and on a Nigerian mobile
 * connection it is also a two minute upload. Shrinking to 1600px on the long
 * edge costs nothing a model needs to read handwriting and turns four
 * megabytes into roughly three hundred kilobytes.
 *
 * Returns base64 with no `data:` prefix, which is the shape the API wants.
 */
export async function shrinkPhoto(file: File): Promise<{ media_type: string; data: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot read photographs. Try Chrome.');
  // White underneath, because a PNG with transparency turns black on a JPEG.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const url = canvas.toDataURL('image/jpeg', 0.82);
  return { media_type: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}

/*
 * The markdown parser lives in `noteMarkdown.ts`, free of every import so it
 * can be run on its own by `npm run check:note`. Re-exported here because that
 * is where the rest of the app already looks for it.
 */
export { parseNote, inlineRuns, objectivesOf, sectionOf, type NoteBlock } from './noteMarkdown';


/**
 * Draft the "what will you cover?" paragraph from the topic alone.
 *
 * Called from inside the wizard, before a note document exists, which is why
 * it takes the few facts directly rather than a `LessonNote`. It costs one AI
 * credit like any other generation — the teacher pressed a button and the
 * model ran — and it returns three or four sentences they can edit.
 *
 * Not streamed: it is short, and it lands in a text box rather than on a page
 * somebody is watching fill up.
 */
export async function draftBrief(
  input: {
    section: string;
    subjectName: string;
    topic: string;
    subTopic?: string;
    duration?: string;
  },
  options: { signal?: AbortSignal } = {},
): Promise<string> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');

  const response = await fetch('/api/lesson-note', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await user.getIdToken()}`,
    },
    body: JSON.stringify({ ...input, kind: 'brief', mode: 'generate' }),
    signal: options.signal,
  });

  const body = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!response.ok || !body.text) {
    throw new Error(body.error || 'Could not write that. Type it in yourself.');
  }
  return body.text;
}
