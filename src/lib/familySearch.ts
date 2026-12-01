/**
 * The fields that let the office find a family without loading every family.
 *
 * WHY THESE EXIST
 *
 * The Families screen and the admission form's family picker used to read
 * every parent account in the school and filter in the browser. At a few
 * hundred families that is invisible; at 20,000 pupils it is fifteen thousand
 * documents — several megabytes, and fifteen thousand billed reads — every
 * time either screen opens. Firestore cannot search inside a string, so the
 * searchable forms are stored on the account and queried by prefix:
 *
 *   searchName      "okafor ngozi"   — surname first, the way a register reads
 *   searchNameAlt   "ngozi okafor"   — how a parent introduces herself
 *   phoneDigits     "8031234567"     — the last ten digits, so 0803…, +234 803…
 *                                       and 234803… are all the same number
 *
 * Written on family accounts only; a staff account has none, so staff never
 * turn up in a family search. MIRRORED IN `functions/index.js`
 * (`familySearchFields`), which keeps them right on every write whatever the
 * client did. `npm run check:families` compares the two.
 */

export interface FamilySearchFields {
  searchName: string;
  searchNameAlt: string;
  phoneDigits: string | null;
}

export function phoneKey(raw: string | null | undefined): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

export function familySearchFields(p: { firstName?: string; lastName?: string; phone?: string | null }): FamilySearchFields {
  const clean = (s?: string) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const first = clean(p.firstName);
  const last = clean(p.lastName);
  return {
    searchName: `${last} ${first}`.trim(),
    searchNameAlt: `${first} ${last}`.trim(),
    phoneDigits: phoneKey(p.phone),
  };
}
