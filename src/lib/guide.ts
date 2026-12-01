/**
 * GetSchool AI — Guide. The browser half.
 *
 * Sends the question plus a few plain facts about the school (so the answer
 * can say what is actually wrong), and gets back numbered steps. One AI
 * credit per question, metered in `api/lesson-note.ts` like every other use.
 */

import { requireAuth } from './firebase';

export interface GuideStep {
  text: string;
  path: string;
}

export interface GuideAnswer {
  title: string;
  answer: string;
  diagnosis: string;
  steps: GuideStep[];
  tips: string[];
}

export async function askGuide(
  input: { question: string; facts: string; history: { q: string; a: string }[] },
  options: { signal?: AbortSignal } = {},
): Promise<GuideAnswer> {
  const user = requireAuth().currentUser;
  if (!user) throw new Error('Please sign in again.');

  let response: Response;
  try {
    response = await fetch('/api/lesson-note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ kind: 'guide', ...input }),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new Error('Could not reach GetSchool AI. Check the connection and try again.');
  }

  const body = (await response.json().catch(() => ({}))) as Partial<GuideAnswer> & { error?: string };
  if (!response.ok || body.error) throw new Error(body.error || 'GetSchool AI could not answer that. Try again.');
  return {
    title: body.title ?? 'Here is how',
    answer: body.answer ?? '',
    diagnosis: body.diagnosis ?? '',
    steps: body.steps ?? [],
    tips: body.tips ?? [],
  };
}
