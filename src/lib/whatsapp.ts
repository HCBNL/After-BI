/**
 * Opening a WhatsApp chat with a parent, from a phone number as the office
 * typed it.
 *
 * A `wa.me` link needs the number in international form with no plus, no
 * spaces and no leading zero: 0803 123 4567 is 2348031234567. Nigerian
 * numbers are entered every way there is — 0803…, +234 803…, 234803…,
 * 803… — so all four are brought to the same shape here.
 *
 * A link can carry a message but never a file: WhatsApp does not allow a web
 * page to attach one. So on a computer the office saves the PDF and drops it
 * into the chat the link opens; on a phone the share sheet (`navigator.share`)
 * attaches it directly, and this link is not needed.
 */

export function whatsappNumber(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('234')) {
    // "+234 0803…" happens: drop the stray trunk zero.
    if (digits[3] === '0') digits = `234${digits.slice(4)}`;
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    digits = `234${digits}`;
  }
  // Anything else is taken as already international (a parent abroad).
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function whatsappLink(phone: string | null, message: string): string {
  const text = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

