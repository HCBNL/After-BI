/**
 * Read a document as the person calling, through Firestore's REST API with
 * their own token.
 *
 * This is how the file functions decide who may open a file: they ask
 * Firestore for the file's record *as that person*, so the security rules
 * answer. There is one permission system, the rules, and the server never
 * keeps a second copy of it that could drift.
 */
import { Problem } from './http.js';
import { projectId } from './admin.js';

type Value =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { mapValue: { fields?: Record<string, Value> } }
  | { arrayValue: { values?: Value[] } };

function decode(v: Value): unknown {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) return decodeFields(v.mapValue.fields ?? {});
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(decode);
  return undefined;
}

function decodeFields(fields: Record<string, Value>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) out[k] = decode(v);
  return out;
}

/** The document if the rules let this person read it; null if they do not or it is absent. */
export async function readAsUser(idToken: string, path: string): Promise<Record<string, unknown> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${idToken}` } });
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Problem(502, 'The database did not answer. Try again.');
  const body = (await res.json()) as { fields?: Record<string, Value> };
  return decodeFields(body.fields ?? {});
}
