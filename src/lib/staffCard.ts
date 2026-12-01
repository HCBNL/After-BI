/**
 * GetSchool's own details for the staff ID card, and the staff number.
 * The card itself is drawn by components/cards/CardFaces and printed by
 * lib/cardExport.
 */

export const COMPANY = {
  name: 'GETSCHOOL TECHNOLOGY LTD',
  rc: 'RC 9844441',
  address: '12 Market Street, Shomolu, Lagos',
  phone: '+234 915 957 6184',
  phone2: '+234 817 974 8650',
  email: 'info@getschool.app',
  website: 'www.getschool.app',
  ceo: 'Collins C. Nwobodo',
  ceoTitle: 'CEO & Founder',
};

/** A short staff number from the account id: GS-XXXXXX. */
export function staffNumber(uid: string): string {
  let h = 0;
  for (const c of uid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `GS-${(h % 1_000_000).toString().padStart(6, '0')}`;
}
