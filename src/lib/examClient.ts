/**
 * The pupil's side of `api/exam.ts`.
 *
 * Plain `fetch`, on purpose. The exam page is the one screen in the app used
 * by somebody with no account, on a lab computer that may be seeing the site
 * for the first time; it does not need the Firebase SDK and should not wait
 * to download it.
 */

export interface PupilOption {
  /** The option's original index — what is sent back as the answer. */
  i: number;
  text: string;
}

export type PupilQuestion =
  | { qi: number; kind: 'objective'; text: string; imageUrl: string | null; options: PupilOption[] }
  | { qi: number; kind: 'theory'; text: string; imageUrl: string | null; marks: number };

export interface ExamResult {
  answered: number;
  questions: number;
  showScore: boolean;
  score?: number;
  objectiveMarks?: number;
  theoryCount?: number;
  autoSubmitted: boolean;
}

export interface ExamView {
  token: string;
  school: { name: string; shortName: string; logoURL: string; interfaceColour?: string };
  sitting: {
    subjectName: string;
    className: string;
    termName: string;
    topic: string;
    durationMinutes: number;
    objectiveCount: number;
    theoryCount: number;
  };
  pupil: { name: string; admissionNo: string };
  attemptId: string;
  startedAt: string;
  deadline: string;
  serverNow: string;
  finished: boolean;
  result?: ExamResult;
  questions?: PupilQuestion[];
  answers?: Record<string, number | string>;
}

export interface SaveReply {
  saved: boolean;
  finished: boolean;
  late?: boolean;
  savedAt?: string;
  deadline?: string;
  serverNow: string;
  result?: ExamResult;
}

export class ExamError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
  /** Worth trying again: the network, or a server hiccup. Never a refusal. */
  get retryable(): boolean {
    return this.code === 'offline' || this.status >= 500;
  }
}

async function call<T>(action: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/api/exam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...body }),
      cache: 'no-store',
    });
  } catch {
    throw new ExamError('offline', 0, 'No connection to the school’s server. Your answers are kept on this computer.');
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    /* an HTML error page from a proxy — treated as a server fault below */
  }
  if (!res.ok) {
    throw new ExamError(
      String(data.code ?? (res.status >= 500 ? 'server' : 'error')),
      res.status,
      String(data.error ?? 'The server did not answer properly. Try again.'),
    );
  }
  return data as T;
}

export const examApi = {
  school: (school: string) =>
    call<{ name: string; shortName: string; logoURL: string; interfaceColour?: string }>('school', { school }),
  signin: (school: string, admissionNo: string, pin: string) => call<ExamView>('signin', { school, admissionNo, pin }),
  resume: (token: string) => call<ExamView>('resume', { token }),
  save: (token: string, answers: Record<string, number | string | null>) => call<SaveReply>('save', { token, answers }),
  submit: (token: string, answers: Record<string, number | string | null>) => call<SaveReply>('submit', { token, answers }),
};
