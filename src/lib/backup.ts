/**
 * The backup: every pupil's record, as one spreadsheet.
 *
 * Only pupils. Marks, report cards and registers belong to terms, and a closed
 * term's report cards stay readable in the portal; staff can be re-added in
 * minutes. What a school cannot rebuild is its roll: who each child is, their
 * class, their parents and how to reach them. That is what this file holds.
 *
 * Read with the signed-in administrator's own access, a thousand records per
 * request, so a school of 5,000 pupils is about ten requests, not 5,000.
 */

import { listAllStudentsEver, listClasses, listEveryGuardian } from './db';
import { downloadCsv, datedFilename, type CsvCell } from './download';

export async function exportStudents(): Promise<void> {
  const [students, classes, guardians] = await Promise.all([
    listAllStudentsEver(),
    listClasses(),
    listEveryGuardian().catch(() => []),
  ]);
  const byId = new Map(classes.map((c) => [c.id, c]));
  const contacts = new Map(guardians.map((g) => [g.id, g]));

  const rows: CsvCell[][] = [
    [
      'Admission No', 'Surname', 'First name', 'Middle name', 'Gender', 'Date of birth',
      'Class', 'Section', 'Stream', 'House', 'Guardian', 'Guardian phone', 'Guardian email',
      'Address', 'State of origin', 'Blood group', 'Genotype', 'Allergies', 'Admitted on', 'Status',
    ],
    ...students
      .sort((a, b) => (a.className ?? '').localeCompare(b.className ?? '') || a.lastName.localeCompare(b.lastName))
      .map((s) => [
        s.admissionNo, s.lastName, s.firstName, s.middleName ?? '', s.gender, s.dateOfBirth,
        s.className, byId.get(s.classId)?.section ?? s.section, s.stream ?? '', s.house ?? '',
        s.guardianName,
        contacts.get(s.id)?.guardianPhone ?? '',
        contacts.get(s.id)?.guardianEmail ?? '',
        contacts.get(s.id)?.address ?? '',
        s.stateOfOrigin ?? '',
        s.bloodGroup ?? '', s.genotype ?? '', s.allergies ?? '', s.admittedOn, s.status,
      ]),
  ];

  await downloadCsv(datedFilename('pupils'), rows);
}
