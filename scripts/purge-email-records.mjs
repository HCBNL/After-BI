#!/usr/bin/env node
/**
 * Delete the old report-card email records.
 *
 * GetSchool no longer emails families about report cards (neither the PDF
 * copy nor the "report card is ready" notice). Both used to leave a row in
 * `schools/{id}/notifications`, some with the whole PDF stored inside, and
 * nothing ever deleted them. Nothing reads or writes that collection any more,
 * so this removes every row in it, school by school.
 *
 *   node scripts/purge-email-records.mjs            # dry run: counts only
 *   node scripts/purge-email-records.mjs --apply    # actually delete
 *
 * Credentials: GOOGLE_APPLICATION_CREDENTIALS pointing at a service-account
 * file (this is what the GitHub Action sets), or `service-account.json` in the
 * project root.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apply = process.argv.includes('--apply');

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || resolve(root, 'service-account.json');
if (!existsSync(keyPath)) {
  console.error('\n  No service account. Set GOOGLE_APPLICATION_CREDENTIALS or add service-account.json.\n');
  process.exit(1);
}
const account = JSON.parse(readFileSync(keyPath, 'utf8'));
initializeApp({ credential: cert(account) });
const db = getFirestore();

const CHUNK = 400;
let total = 0;

console.log(`\n  ${apply ? 'APPLYING' : 'DRY RUN (tick "apply" to delete)'} on ${account.project_id}\n`);

const schools = await db.collection('schools').select().get();
for (const school of schools.docs) {
  const rows = await db.collection(`schools/${school.id}/notifications`).select().get();
  if (!rows.size) continue;
  console.log(`  ${school.id}: ${rows.size} email record(s)`);
  total += rows.size;
  if (!apply) continue;
  for (let i = 0; i < rows.docs.length; i += CHUNK) {
    const batch = db.batch();
    for (const row of rows.docs.slice(i, i + CHUNK)) batch.delete(row.ref);
    await batch.commit();
  }
}

console.log(`\n  ${apply ? 'Deleted' : 'Would delete'} ${total} email record(s).\n`);
