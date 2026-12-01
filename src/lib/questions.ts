/**
 * The browser half of question setting.
 *
 * Posts to the same `/api/lesson-note` endpoint the notes use, with
 * `kind: 'questions'`. One endpoint means one token check, one quota and one
 * set of environment variables — a second function would be a second thing to
 * configure and a second thing to forget.
 *
 * Unlike a note, this does not stream. A test paper is a structured object
 * that has to be marked and laid out, and half a JSON object is worth nothing,
 * so it arrives whole. The wait is ten to twenty seconds; the caller shows a
 * spinner.
 *
 * Everything is validated server-side before it gets here — four options, a
 * legal answer index, sane marks — so a set that arrives is a set that can be
 * printed and marked.
 */

import { requireAuth } from './firebase';
import type { Question } from '@/types';

export interface QuestionRequest {
  section: string;
  subjectName: string;
  topic: string;
  subTopic?: string;
  objectives: number;
  theory: number;
  /**
   * The teacher's scheme of work, in teaching order, for a paper that spans
   * the whole term rather than one topic.
   *
   * When it is set the server ignores `topic` and instructs the model to work
   * across these, at most one question per topic until each has one. Pass the
   * topics themselves, not week labels — a pupil sitting the paper never sees
   * a week number and a question that mentions one has leaked the scheme.
   */
  scheme?: string[];
}

export async function generateQuestions(
  input: QuestionRequest,
  options: { signal?: AbortSignal } = {},
): Promise<Question[]> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');

  const response = await fetch('/api/lesson-note', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await user.getIdToken()}`,
    },
    body: JSON.stringify({ ...input, kind: 'questions', mode: 'generate' }),
    signal: options.signal,
  });

  if (!response.ok) {
    let message = `The question service is not answering (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      if (response.status === 404) {
        message = 'The question endpoint is not deployed. Push the api/ folder and redeploy.';
      }
    }
    throw new Error(message);
  }

  const body = (await response.json()) as {
    objectives?: { text: string; options: string[]; answer: number }[];
    theory?: { text: string; answer: string; marks: number }[];
  };

  // Objectives first, then theory — Section A then Section B, the order a
  // Nigerian paper is always in.
  return [
    ...(body.objectives ?? []).map<Question>((q) => ({ kind: 'objective', ...q })),
    ...(body.theory ?? []).map<Question>((q) => ({ kind: 'theory', ...q })),
  ];
}

/** A–D, for display and for the marking scheme. */
export const LETTERS = ['A', 'B', 'C', 'D'] as const;
