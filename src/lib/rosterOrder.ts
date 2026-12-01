/**
 * The order a class is listed in on the score-entry sheet.
 *
 * ONE FUNCTION, BECAUSE TWO SCREENS MUST AGREE ON IT
 *
 * A teacher types a CBT score sheet into the score-entry grid by going straight
 * down a column. That only works if the printed sheet and the grid list the
 * children in exactly the same order; one child out of place and every mark
 * below it lands on the wrong name. So the grid (`TeacherScores`) and every CBT
 * sheet sort with this, and nothing else.
 *
 * Surname, then first name, using the browser's own collation — the grid has
 * always done this, and changing it here changes both screens together.
 */

export interface RosterName {
  firstName: string;
  lastName: string;
}

export function broadsheetKey(row: RosterName): string {
  return `${row.lastName} ${row.firstName}`;
}

export function broadsheetOrder(a: RosterName, b: RosterName): number {
  return broadsheetKey(a).localeCompare(broadsheetKey(b));
}

/** A name the way the grid prints it: surname first, "Okafor Chidinma". */
export function broadsheetName(row: RosterName): string {
  return `${row.lastName} ${row.firstName}`.trim();
}

export function sortForBroadsheet<T extends RosterName>(rows: readonly T[]): T[] {
  return [...rows].sort(broadsheetOrder);
}
