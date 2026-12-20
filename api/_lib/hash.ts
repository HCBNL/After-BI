/**
 * Password history, so an old password cannot be used again.
 *
 * Firebase keeps the real password; FounderBell never sees it again after a
 * change. What it keeps is a scrypt hash of the last few, with a random salt
 * each, which can answer "was this used before" and nothing else.
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 32);
  return `s1$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function matchesHash(password: string, stored: string): Promise<boolean> {
  const [version, salt64, key64] = stored.split('$');
  if (version !== 's1' || !salt64 || !key64) return false;
  const expected = Buffer.from(key64, 'base64');
  const actual = await scrypt(password, Buffer.from(salt64, 'base64'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function usedBefore(password: string, history: readonly string[]): Promise<boolean> {
  for (const stored of history) if (await matchesHash(password, stored)) return true;
  return false;
}
