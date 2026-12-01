#!/usr/bin/env node
/**
 * Clear out the old "email the report card as a PDF" records.
 *
 * That feature has been removed. Every time it was used it left a row in
 * `schools/{id}/notifications` with the whole PDF stored inside it, and those
 * rows were never deleted. This removes them, school by school:
 *
 *   · rows with `kind: 'report-card'` (the PDF emails) are deleted outright;
 *   · any other row still carrying an `attachments` field has it stripped.
 *
 * The "report card is ready" notices sent on publish (`kind: 'result-published'`)
 * are left alone. They carry no PDF.
 *
 *   node scripts/purge-report-card-emails.mjs            # dry run: counts only
 *   node scripts/purge-report-card-emails.mjs --apply    # actually delete
 *
 * Credentials: GOOGLE_APPLICATION_CREDENTIALS pointing at a service-account
 * file (this is what the GitHub Action sets), or `service-account.json` in the
 * project root.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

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
let deleted = 0;
let stripped = 0;

console.log(`\n  ${apply ? 'APPLYING' : 'DRY RUN (add --apply to delete)'} on ${account.project_id}\n`);

const schools = await db.collection('schools').select().get();
for (const school of schools.docs) {
  const rows = await db.collection(`schools/${school.id}/notifications`).get();
  const pdfRows = rows.docs.filter((d) => d.get('kind') === 'report-card');
  const withAttachment = rows.docs.filter((d) => d.get('kind') !== 'report-card' && d.get('attachments') != null);

  if (pdfRows.length || withAttachment.length) {
    console.log(`  ${school.id}: ${pdfRows.length} PDF email row(s), ${withAttachment.length} with a leftover attachment`);
  }
  if (!apply) {
    deleted += pdfRows.length;
    stripped += withAttachment.length;
    continue;
  }

  const writes = [
    ...pdfRows.map((d) => (batch) => batch.delete(d.ref)),
    ...withAttachment.map((d) => (batch) => batch.update(d.ref, { attachments: FieldValue.delete() })),
  ];
  for (let i = 0; i < writes.length; i += CHUNK) {
    const batch = db.batch();
    for (const write of writes.slice(i, i + CHUNK)) write(batch);
    await batch.commit();
  }
  deleted += pdfRows.length;
  stripped += withAttachment.length;
}

console.log(`\n  ${apply ? 'Deleted' : 'Would delete'} ${deleted} PDF email row(s); ${apply ? 'stripped' : 'would strip'} ${stripped} attachment(s).\n`);
