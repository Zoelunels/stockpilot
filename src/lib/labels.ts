import type { BinType, CountStatus, MovementKind, OrderStatus, ReceiptStatus } from "./api/schemas.ts";

export interface Look {
  label: string;
  icon: string;
  style: string;
}

/** Status looks. An icon and words always accompany the colour. */
export const ORDER_STATUS: Record<OrderStatus, Look> = {
  draft: { label: "Draft", icon: "✎", style: "bg-slate-200 text-slate-800" },
  released: { label: "Released", icon: "→", style: "bg-sky-100 text-sky-900" },
  allocated: { label: "Allocated", icon: "▣", style: "bg-indigo-100 text-indigo-900" },
  picking: { label: "Picking", icon: "◐", style: "bg-amber-100 text-amber-900" },
  picked: { label: "Picked", icon: "●", style: "bg-teal-100 text-teal-900" },
  packed: { label: "Packed", icon: "▤", style: "bg-violet-100 text-violet-900" },
  shipped: { label: "Shipped", icon: "✓", style: "bg-emerald-100 text-emerald-900" },
  cancelled: { label: "Cancelled", icon: "✕", style: "bg-slate-200 text-slate-800" },
};
export const RECEIPT_STATUS: Record<ReceiptStatus, Look> = {
  open: { label: "Expected", icon: "◷", style: "bg-sky-100 text-sky-900" },
  receiving: { label: "Receiving", icon: "◐", style: "bg-amber-100 text-amber-900" },
  closed: { label: "Closed", icon: "✓", style: "bg-emerald-100 text-emerald-900" },
  cancelled: { label: "Cancelled", icon: "✕", style: "bg-slate-200 text-slate-800" },
};
export const COUNT_STATUS: Record<CountStatus, Look> = {
  planned: { label: "Planned", icon: "◷", style: "bg-sky-100 text-sky-900" },
  counting: { label: "Counting (bin frozen)", icon: "❄", style: "bg-indigo-100 text-indigo-900" },
  recount: { label: "Recount needed (bin frozen)", icon: "↻", style: "bg-amber-100 text-amber-900" },
  review: { label: "Awaiting review (bin frozen)", icon: "…", style: "bg-violet-100 text-violet-900" },
  posted: { label: "Posted", icon: "✓", style: "bg-emerald-100 text-emerald-900" },
  cancelled: { label: "Cancelled", icon: "✕", style: "bg-slate-200 text-slate-800" },
};
export const BIN_TYPE: Record<BinType, string> = {
  receiving: "Receiving",
  storage: "Storage",
  pick: "Pick face",
  staging: "Staging",
  quarantine: "Quarantine",
};
export const MOVEMENT_KIND: Record<MovementKind, string> = {
  receipt: "Received",
  move: "Moved",
  pick: "Picked",
  ship: "Shipped",
  adjust: "Adjusted",
  count: "Count posted",
  replenish: "Replenished",
};
export const ADJUST_REASON = {
  damaged: "Damaged",
  expired: "Expired",
  found: "Found",
  lost: "Lost",
  correction: "Correction",
  other: "Other (explain)",
} as const;

/** Why allocation passed over a balance row (ALLOC-* rules), in words. */
export const SKIP_REASON: Record<string, string> = {
  bin_type: "not a storage or pick bin",
  excluded: "the bin that was just picked short",
  held: "on hold",
  frozen: "bin is being counted",
  expired: "expired",
  shelf_life: "too little shelf life left for this order",
  fully_reserved: "already reserved for other orders",
};
/** Which put-away rule made a suggestion. */
export const PUTAWAY_RULE: Record<string, string> = {
  "PUT-QUARANTINE": "Damaged stock goes to quarantine",
  "PUT-PICKFACE": "The product's pick face has room below its max",
  "PUT-CONSOLIDATE": "A storage bin already holds this product and lot",
  "PUT-EMPTY": "The first empty storage bin on the pick path",
  "PUT-NONE": "No suitable bin: choose one",
};

export const AUDIT_ACTION: Record<string, string> = {
  "org.create": "Created the organization",
  "org.settings": "Changed tolerances",
  "member.add": "Added a member",
  "member.update": "Changed a member",
  "member.remove": "Removed a member",
  "warehouse.create": "Created a warehouse",
  "zone.create": "Created a zone",
  "bin.create": "Created a bin",
  "product.create": "Created a product",
  "product.update": "Changed a product",
  "barcode.add": "Added a barcode",
  "barcode.remove": "Removed a barcode",
  "receipt.create": "Created a receipt",
  "receipt.close": "Closed a receipt",
  "receipt.cancel": "Cancelled a receipt",
  "order.create": "Created an order",
  "order.release": "Released an order",
  "order.allocate": "Allocated an order",
  "order.cancel": "Cancelled an order",
  "order.pack_short": "Packed a short order",
  "order.ship": "Shipped an order",
  "stock.adjust": "Adjusted stock",
  "hold.create": "Put stock on hold",
  "hold.release": "Released a hold",
  "count.plan": "Planned a count",
  "count.approve": "Approved a count",
  "count.reject": "Rejected a count",
  "count.cancel": "Cancelled a count",
  "replenishment_rule.create": "Created a replenishment rule",
  "replenishment_rule.delete": "Deleted a replenishment rule",
};

export const DEMO_NOTE =
  "Everything in this organization is synthetic: the company, people, suppliers, customers and products are invented, and barcodes use the GS1 restricted-circulation prefix 2.";
