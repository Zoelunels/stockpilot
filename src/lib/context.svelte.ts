import { api } from "./api/index.ts";
import type { OrgDetail, OrgSummary, WarehouseRef } from "./api/schemas.ts";
import { can, type Permission } from "./permissions.ts";

const PREFS = "stockpilot.prefs";

function readPrefs(): { orgId?: string; warehouseId?: string } {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? "{}") as { orgId?: string; warehouseId?: string };
  } catch {
    return {};
  }
}

/** Picks the remembered id if it still exists, otherwise the first available one. */
export function pick<T>(items: T[], id: string | undefined, idOf: (t: T) => string): T | null {
  return items.find((i) => idOf(i) === id) ?? items[0] ?? null;
}

/**
 * The current organization and warehouse. Only their ids are remembered (localStorage, no secrets); everything else
 * comes from the API. The warehouse list is the caller's own: the API lists only warehouses they are assigned to.
 * Permissions only decide which controls are shown, never what is allowed: the API checks every request.
 */
class AppContext {
  list = $state<OrgSummary[]>([]);
  org = $state<OrgDetail | null>(null);
  warehouse = $state<WarehouseRef | null>(null);
  loading = $state(false);
  error = $state<unknown>(null);
  loaded = $state(false);

  readonly id = $derived(this.org?.id ?? "");
  readonly wh = $derived(this.warehouse?.id ?? "");
  readonly role = $derived(this.org?.role ?? null);

  can(p: Permission) {
    return can(this.org, p);
  }
  /** The organization's date today (its own time zone), as the API computed it when the organization was loaded. */
  get today() {
    return this.org?.today ?? new Date().toISOString().slice(0, 10);
  }

  async load(preferId?: string) {
    this.loading = true;
    this.error = null;
    try {
      this.list = (await api.orgs.list()).items;
      const prefs = readPrefs();
      const chosen = pick(this.list, preferId ?? prefs.orgId, (o) => o.id);
      this.org = chosen ? await api.orgs.get(chosen.id) : null;
      this.warehouse = this.org ? pick(this.org.warehouses, prefs.warehouseId, (w) => w.id) : null;
      this.save();
      this.loaded = true;
    } catch (err) {
      this.error = err;
    } finally {
      this.loading = false;
    }
  }

  /** Re-reads the current organization (warehouses, counts) after a change. */
  async refresh() {
    if (!this.org) return;
    try {
      this.org = await api.orgs.get(this.org.id);
      this.warehouse = pick(this.org.warehouses, this.warehouse?.id, (w) => w.id);
    } catch {
      /* the page that made the change shows its own error */
    }
  }

  async select(id: string) {
    await this.load(id);
  }

  selectWarehouse(id: string) {
    this.warehouse = this.org?.warehouses.find((w) => w.id === id) ?? this.warehouse;
    this.save();
  }

  save() {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ orgId: this.org?.id, warehouseId: this.warehouse?.id }));
    } catch {
      /* storage unavailable: the preference is optional */
    }
  }

  reset() {
    this.list = [];
    this.org = null;
    this.warehouse = null;
    this.loaded = false;
    this.error = null;
  }
}

export const ctx = new AppContext();
