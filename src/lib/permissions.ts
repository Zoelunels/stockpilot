import type { OrgDetail, Role } from "./api/schemas.ts";

/** Organization-level actions, exactly as the API reports them in `permissions` on GET /orgs/{org}. */
export type Permission =
  | "org.read"
  | "org.manage"
  | "members.manage"
  | "warehouses.manage"
  | "products.manage"
  | "receipts.manage"
  | "orders.manage"
  | "stock.operate"
  | "stock.adjust"
  | "holds.manage"
  | "counts.approve"
  | "audit.read";

/** Whether to show a control. Convenience only: the API checks every request (403/404) whatever is shown. */
export function can(org: Pick<OrgDetail, "permissions"> | null | undefined, p: Permission): boolean {
  return !!org && org.permissions.includes(p);
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  supervisor: "Supervisor",
  operator: "Operator",
  viewer: "Viewer",
};
export const ROLE_HELP: Record<Role, string> = {
  owner: "Every warehouse. Members, warehouses and bins, tolerances, the audit log, and everything supervisors do.",
  supervisor:
    "Their warehouses: receipts, orders, products, adjustments, holds, count approval (not their own counts), and the floor work.",
  operator: "Their warehouses: receive, put away, move, pick, pack and ship complete orders, count bins.",
  viewer: "Their warehouses: read stock, documents and the ledger. Changes nothing.",
};
