const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 2027-03-15 → "15 Mar 2027". Pure string work: a calendar date has no time zone to shift it. */
export function date(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}
/** An instant shown in a given IANA time zone (the warehouse's), so every screen agrees with the ledger's dates. */
export function dateTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone });
}
/** Whole base units, grouped: 1,200. */
export const qty = (n: number | null | undefined): string =>
  n === null || n === undefined ? "—" : n.toLocaleString("en-US");
/** Signed quantity for the ledger and adjustments: +12, −3. */
export const signed = (n: number): string => (n > 0 ? `+${qty(n)}` : n < 0 ? `−${qty(-n)}` : "0");

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Whole days from `today` to `iso` (negative when past). */
export function daysUntil(iso: string, today: string): number {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}
/** "expires in 6 days", "expires today", "expired 2 days ago". A lot expiring today is already expired (FEFO rules). */
export function expiryText(iso: string | null, today: string): string {
  if (!iso) return "no expiry";
  const n = daysUntil(iso, today);
  if (n > 1) return `expires in ${n} days`;
  if (n === 1) return "expires tomorrow";
  if (n === 0) return "expires today (unusable)";
  return `expired ${-n} day${n === -1 ? "" : "s"} ago`;
}
