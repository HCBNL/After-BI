/**
 * The plumbing every server function shares: reading the request, checking
 * who is calling, and answering in one consistent shape.
 *
 * Errors meant for the person are thrown as `Problem`, with a sentence the
 * screen can show as it is. Anything else is logged and answered with a
 * generic message, so a stack trace never reaches a browser.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { passwordAge } from '../../src/shared/password.js';
import { readClaims, type Claims } from '../../src/shared/claims.js';
import type { Role } from '../../src/types/index.js';
import { adminAuth } from './admin.js';

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'problem',
  ) {
    super(message);
  }
}

export type Req = IncomingMessage & { body?: unknown };
export type Res = ServerResponse;

export function send(res: Res, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

const MAX_BODY = 4 * 1024 * 1024;

/** Vercel usually parses JSON already; otherwise read it here, with a size limit. */
export async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') return parse(req.body);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Problem(413, 'That request is too large.');
    chunks.push(chunk as Buffer);
  }
  return parse(Buffer.concat(chunks).toString('utf8'));
}

function parse(text: string): Record<string, unknown> {
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    /* fall through */
  }
  throw new Problem(400, 'That request was not understood.');
}

export interface Caller {
  uid: string;
  email: string;
  token: DecodedIdToken;
  claims: Claims | null;
  idToken: string;
}

/** Who is calling. Revoked tokens are refused, so a suspended account stops at once. */
export async function caller(req: Req): Promise<Caller> {
  const header = req.headers.authorization ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!idToken) throw new Problem(401, 'Sign in to continue.', 'signed_out');
  const auth = adminAuth();
  let token: DecodedIdToken;
  try {
    token = await auth.verifyIdToken(idToken, true);
  } catch {
    throw new Problem(401, 'Your session has ended. Sign in again.', 'signed_out');
  }
  return { uid: token.uid, email: token.email ?? '', token, claims: readClaims(token as never), idToken };
}

/** A caller who may work: a role, and a password younger than 30 days. */
export async function worker(req: Req, roles?: readonly Role[]): Promise<Caller & { claims: Claims }> {
  const who = await caller(req);
  if (!who.claims) throw new Problem(403, 'Your account is not set up for FounderBell.', 'no_role');
  if (passwordAge(who.claims.pw).expired) {
    throw new Problem(403, 'Your password has expired. Change it to continue.', 'password_expired');
  }
  if (roles && !roles.includes(who.claims.r)) {
    throw new Problem(403, 'Your role does not allow this.', 'forbidden');
  }
  return who as Caller & { claims: Claims };
}

type Handler = (req: Req, res: Res) => Promise<unknown>;

/** Wrap a function: method check, errors in one shape, JSON out. */
export function endpoint(methods: string[], handle: Handler) {
  return async (req: Req, res: Res) => {
    if (!methods.includes(req.method ?? '')) {
      res.setHeader('allow', methods.join(', '));
      return send(res, 405, { error: 'That method is not allowed here.' });
    }
    try {
      const out = await handle(req, res);
      if (!res.writableEnded) send(res, 200, out ?? { ok: true });
    } catch (e) {
      if (e instanceof Problem) return send(res, e.status, { error: e.message, code: e.code });
      console.error(e);
      return send(res, 500, { error: 'Something went wrong on our side. Try again.' });
    }
  };
}

/* small validators, so every function checks input the same way */

export function text(value: unknown, field: string, { min = 1, max = 500 } = {}): string {
  const out = typeof value === 'string' ? value.trim() : '';
  if (out.length < min) throw new Problem(400, `${field} is required.`);
  if (out.length > max) throw new Problem(400, `${field} is too long.`);
  return out;
}

export function optionalText(value: unknown, max = 500): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') throw new Problem(400, 'A text field was not text.');
  const out = value.trim();
  if (out.length > max) throw new Problem(400, 'A text field is too long.');
  return out || undefined;
}

export function ids(value: unknown, field: string, max = 50): string[] {
  if (!Array.isArray(value)) throw new Problem(400, `${field} must be a list.`);
  const out = [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length < 200))];
  if (out.length > max) throw new Problem(400, `${field} has too many entries.`);
  return out;
}

export function isoDate(value: unknown, field: string): string {
  const d = typeof value === 'string' ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw new Problem(400, `${field} is not a valid date.`);
  return d.toISOString();
}
