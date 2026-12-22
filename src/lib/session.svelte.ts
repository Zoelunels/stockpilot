import type { User } from "./api/schemas.ts";

const KEY = "stockpilot.session";

interface Stored {
  token: string;
  user: User;
}

function storage(): Storage | null {
  return typeof sessionStorage === "undefined" ? null : sessionStorage;
}

function read(): Stored | null {
  try {
    const raw = storage()?.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

/**
 * The signed-in user. The token lives in sessionStorage: scoped to the tab and gone when the tab closes. Signing out
 * also revokes the session on the server, so a copied token stops working. Any script on this origin could still read
 * it (docs/LIMITATIONS.md).
 */
class Session {
  current = $state<Stored | null>(read());

  get token() {
    return this.current?.token ?? null;
  }
  get user() {
    return this.current?.user ?? null;
  }
  set(token: string, user: User) {
    this.current = { token, user };
    storage()?.setItem(KEY, JSON.stringify(this.current));
  }
  clear() {
    this.current = null;
    storage()?.removeItem(KEY);
  }
}

export const session = new Session();
