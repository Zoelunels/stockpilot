/**
 * Where to go after signing in. Only a same-origin path is accepted ("/orders/…"), never "//host" or a full
 * URL, so a crafted link cannot send someone to another site.
 */
export function safeNext(next: string | null | undefined, fallback = "/home"): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
