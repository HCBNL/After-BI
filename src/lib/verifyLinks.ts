/**
 * The addresses printed as QR squares on everything GetSchool issues.
 *
 * One page, `/verify`, checks them all: report cards, GetSchool staff ID
 * cards, school student ID cards and the sample documents field staff show.
 * `api/verify.ts` answers each one.
 */

export const VERIFY_ORIGIN = 'https://getschool.app';

/** A GetSchool field staff ID card. The uid makes it one read; the number alone also works. */
export function staffVerifyUrl(staffNo: string, uid?: string): string {
  const q = uid ? `?u=${encodeURIComponent(uid)}` : '';
  return `${VERIFY_ORIGIN}/verify/staff/${encodeURIComponent(staffNo)}${q}`;
}

/** A school's student ID card. */
export function studentVerifyUrl(schoolId: string, studentId: string): string {
  return `${VERIFY_ORIGIN}/verify/student?s=${encodeURIComponent(schoolId)}&id=${encodeURIComponent(studentId)}`;
}

/** The sample documents in the field staff demo. Always answers "sample". */
export const DEMO_VERIFY_URL = `${VERIFY_ORIGIN}/verify/demo`;

/**
 * Whatever a camera read from a QR square, as a path inside this app, or
 * null if it is not one of ours. Accepts getschool.app (and www.) links and a
 * bare staff number or report card reference typed into a scanner app.
 */
export function verifyPathFrom(text: string): string | null {
  const value = text.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!/(^|\.)getschool\.app$/i.test(url.hostname) && url.hostname !== window.location.hostname) return null;
    if (!url.pathname.startsWith('/verify')) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    /* not a URL */
  }
  if (/^GS-?\d{6}$/i.test(value)) return `/verify/staff/${value.toUpperCase().replace(/^GS(?!-)/, 'GS-')}`;
  if (/^[A-Za-z0-9_\-]{6,120}$/.test(value)) return `/verify/${encodeURIComponent(value)}`;
  return null;
}
