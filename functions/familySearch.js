/**
 * Family search fields, kept right on the server.
 *
 * See `src/lib/familySearch.ts` for what they are and why. This is the same
 * rule in the functions runtime (`npm run check:families` compares them), used
 * two ways:
 *
 *   · by `onUserWritten`, on every write to a family account, so a rename or a
 *     new phone number is findable whatever screen made the change;
 *   · by `prepareFamilySearch`, once per school, to fill in every account made
 *     before the fields existed.
 */

const FAMILY_ROLES = ['pg', 'parent', 'student'];

function phoneKey(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

function familySearchFields(p) {
  const clean = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const first = clean(p.firstName);
  const last = clean(p.lastName);
  return {
    searchName: `${last} ${first}`.trim(),
    searchNameAlt: `${first} ${last}`.trim(),
    phoneDigits: phoneKey(p.phone),
  };
}

/** The fields this account should carry, or null if it already carries them (or is not a family). */
function searchPatch(user) {
  if (!user || !FAMILY_ROLES.includes(user.role)) return null;
  const want = familySearchFields(user);
  const same =
    user.searchName === want.searchName &&
    user.searchNameAlt === want.searchNameAlt &&
    (user.phoneDigits ?? null) === want.phoneDigits;
  return same ? null : want;
}

/**
 * Every family account in one school, brought up to date.
 *
 * Walks the school's accounts by document id, a page at a time, so the
 * memory used is one page whatever the size of the school.
 */
async function prepareSchool(db, schoolId, { FieldPath }) {
  let last = null;
  let families = 0;
  let updated = 0;
  for (;;) {
    let q = db.collection('users').where('schoolId', '==', schoolId).orderBy(FieldPath.documentId()).limit(400);
    if (last) q = q.startAfter(last);
    const page = await q.get();
    if (page.empty) break;
    const batch = db.batch();
    let writes = 0;
    for (const doc of page.docs) {
      const user = doc.data();
      if (!FAMILY_ROLES.includes(user.role)) continue;
      families += 1;
      const patch = searchPatch(user);
      if (patch) {
        batch.update(doc.ref, patch);
        writes += 1;
      }
    }
    if (writes) await batch.commit();
    updated += writes;
    last = page.docs[page.docs.length - 1].id;
    if (page.size < 400) break;
  }
  await db.doc(`schools/${schoolId}/settings/familySearch`).set({
    ready: true,
    families,
    preparedAt: new Date().toISOString(),
  });
  return { updated, families };
}

module.exports = { familySearchFields, phoneKey, searchPatch, prepareSchool, FAMILY_ROLES };
