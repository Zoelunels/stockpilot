import { z } from "zod";

/**
 * Response shapes of the StockPilot API, written against responses captured from the real API (tests/fixtures).
 * Every response is parsed with these, so a contract change shows up as a clear error instead of a broken screen.
 */

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string();
const nullableId = z.string().nullable();

export const ApiErrorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
  }),
});

export const User = z.object({ id, email: z.string(), name: z.string() });
export type User = z.infer<typeof User>;
export const LoginResponse = z.object({ token: z.string(), expiresAt: z.string(), user: User });
export const Me = z.object({ user: User });

export const Role = z.enum(["owner", "supervisor", "operator", "viewer"]);
export type Role = z.infer<typeof Role>;
export const OrgSummary = z.object({ id, name: z.string(), role: Role, demo: z.boolean() });
export type OrgSummary = z.infer<typeof OrgSummary>;
export const OrgList = z.object({ items: z.array(OrgSummary) });
export const WarehouseRef = z.object({ id, code: z.string(), name: z.string(), timeZone: z.string() });
export type WarehouseRef = z.infer<typeof WarehouseRef>;
export const OrgDetail = z.object({
  id,
  name: z.string(),
  timeZone: z.string(),
  demo: z.boolean(),
  receiveTolerancePct: z.number(),
  countToleranceUnits: z.number(),
  countTolerancePct: z.number(),
  today: date,
  role: Role,
  permissions: z.array(z.string()),
  allWarehouses: z.boolean(),
  warehouses: z.array(WarehouseRef),
  counts: z.object({ products: z.number(), warehouses: z.number() }),
});
export type OrgDetail = z.infer<typeof OrgDetail>;
export const Created = z.object({ id }).passthrough();

export const Member = z.object({
  userId: id,
  email: z.string(),
  name: z.string(),
  role: Role,
  warehouseIds: z.array(id),
});
export type Member = z.infer<typeof Member>;
export const Members = z.object({ items: z.array(Member) });

// ── Warehouse structure and products ───────────────────────────────────────────────────────────────────────────────

export const BinType = z.enum(["receiving", "storage", "pick", "staging", "quarantine"]);
export type BinType = z.infer<typeof BinType>;
export const Warehouse = WarehouseRef.extend({
  today: date,
  zones: z.array(z.object({ id, code: z.string(), name: z.string() })),
  counts: z.object({
    bins: z.number(),
    openReceipts: z.number(),
    openOrders: z.number(),
    activeCounts: z.number(),
    openReplenishments: z.number(),
  }),
});
export type Warehouse = z.infer<typeof Warehouse>;
export const Bin = z.object({
  id,
  code: z.string(),
  type: BinType,
  pickSeq: z.number(),
  zoneId: id,
  zoneCode: z.string(),
  onHand: z.number(),
  reserved: z.number(),
  frozen: z.boolean(),
  held: z.boolean(),
});
export type Bin = z.infer<typeof Bin>;
export const Bins = z.object({ items: z.array(Bin) });

export const ProductRow = z.object({
  id,
  sku: z.string(),
  name: z.string(),
  baseUom: z.string(),
  lotTracked: z.boolean(),
  expiryTracked: z.boolean(),
  active: z.boolean(),
});
export type ProductRow = z.infer<typeof ProductRow>;
export const Products = z.object({ items: z.array(ProductRow), total: z.number() });
export const Barcode = z.object({ gtin: z.string(), uom: z.string(), packQty: z.number() });
export const Lot = z.object({ id, code: z.string(), expiry: date.nullable() });
export type Lot = z.infer<typeof Lot>;
export const Product = ProductRow.extend({ barcodes: z.array(Barcode), lots: z.array(Lot) });
export type Product = z.infer<typeof Product>;

export const Scan = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("product"),
    product: Product,
    qty: z.number(),
    lot: z.string().nullable(),
    expiry: date.nullable(),
    lotExpiry: date.nullable(),
    gtin: z.string().optional(),
  }),
  z.object({ kind: z.literal("bin"), bin: z.object({ id, code: z.string(), type: BinType }) }),
]);
export type Scan = z.infer<typeof Scan>;

// ── Inbound ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const ReceiptStatus = z.enum(["open", "receiving", "closed", "cancelled"]);
export type ReceiptStatus = z.infer<typeof ReceiptStatus>;
export const ReceiptRow = z.object({
  id,
  number: z.string(),
  supplier: z.string(),
  expectedDate: date.nullable(),
  status: ReceiptStatus,
  createdAt: z.string(),
  expected: z.number(),
  received: z.number(),
});
export type ReceiptRow = z.infer<typeof ReceiptRow>;
export const Receipts = z.object({ items: z.array(ReceiptRow) });
export const ReceiptLine = z.object({
  id,
  productId: id,
  sku: z.string(),
  name: z.string(),
  lotTracked: z.boolean(),
  expiryTracked: z.boolean(),
  expected: z.number(),
  received: z.number(),
  damaged: z.number(),
});
export type ReceiptLine = z.infer<typeof ReceiptLine>;
export const Receipt = z.object({
  id,
  warehouseId: id,
  number: z.string(),
  supplier: z.string(),
  expectedDate: date.nullable(),
  status: ReceiptStatus,
  createdAt: z.string(),
  closedAt: z.string().nullable(),
  lines: z.array(ReceiptLine),
});
export type Receipt = z.infer<typeof Receipt>;
export const Received = z.object({
  receiptId: id,
  productId: id,
  qty: z.number(),
  lotId: nullableId,
  lot: z.string().nullable(),
  expiry: date.nullable(),
  binId: id,
  binCode: z.string(),
  damaged: z.boolean(),
  lineReceived: z.number(),
  lineExpected: z.number(),
});
export type Received = z.infer<typeof Received>;
export const Putaway = z.object({ binId: nullableId, binCode: z.string().nullable(), rule: z.string() });
export type Putaway = z.infer<typeof Putaway>;
export const Moved = z.object({
  fromBinId: id,
  fromCode: z.string(),
  toBinId: id,
  toCode: z.string(),
  productId: id,
  lotId: nullableId,
  qty: z.number(),
});
export type Moved = z.infer<typeof Moved>;

// ── Outbound ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const OrderStatus = z.enum([
  "draft",
  "released",
  "allocated",
  "picking",
  "picked",
  "packed",
  "shipped",
  "cancelled",
]);
export type OrderStatus = z.infer<typeof OrderStatus>;
export const OrderRow = z.object({
  id,
  number: z.string(),
  customer: z.string(),
  shipBy: date.nullable(),
  status: OrderStatus,
  createdAt: z.string(),
  qty: z.number(),
  picked: z.number(),
  openTasks: z.number(),
});
export type OrderRow = z.infer<typeof OrderRow>;
export const Orders = z.object({ items: z.array(OrderRow) });
export const PickTaskStatus = z.enum(["open", "done", "short", "cancelled"]);
export const OrderLine = z.object({
  id,
  productId: id,
  sku: z.string(),
  name: z.string(),
  qty: z.number(),
  picked: z.number(),
  shipped: z.number(),
  open: z.number(),
  short: z.number(),
});
export type OrderLine = z.infer<typeof OrderLine>;
export const OrderTask = z.object({
  id,
  lineId: id,
  binId: id,
  binCode: z.string(),
  pickSeq: z.number(),
  productId: id,
  sku: z.string(),
  lotId: nullableId,
  lotCode: z.string().nullable(),
  expiry: date.nullable(),
  qty: z.number(),
  picked: z.number(),
  status: PickTaskStatus,
  pickedAt: z.string().nullable(),
});
export type OrderTask = z.infer<typeof OrderTask>;
export const Order = z.object({
  id,
  warehouseId: id,
  number: z.string(),
  customer: z.string(),
  shipBy: date.nullable(),
  minShelfLifeDays: z.number().nullable(),
  status: OrderStatus,
  packages: z.number().nullable(),
  createdAt: z.string(),
  shippedAt: z.string().nullable(),
  lines: z.array(OrderLine),
  tasks: z.array(OrderTask),
});
export type Order = z.infer<typeof Order>;
export const Shortage = z.object({
  productId: id,
  short: z.number(),
  skipped: z.array(z.object({ binId: id, lotId: nullableId, reason: z.string() })),
});
export type Shortage = z.infer<typeof Shortage>;
export const Allocation = z.object({ order: Order, shortages: z.array(Shortage) });
export const PickRow = z.object({
  id,
  orderId: id,
  orderNumber: z.string(),
  binId: id,
  binCode: z.string(),
  pickSeq: z.number(),
  productId: id,
  sku: z.string(),
  name: z.string(),
  lotId: nullableId,
  lotCode: z.string().nullable(),
  expiry: date.nullable(),
  remaining: z.number(),
});
export type PickRow = z.infer<typeof PickRow>;
export const Picks = z.object({ items: z.array(PickRow) });
export const PickResult = z.object({
  taskId: id,
  outcome: z.enum(["done", "short"]),
  picked: z.number(),
  orderStatus: OrderStatus,
  countPlanned: z.boolean(),
  reallocated: z.array(z.object({ binId: id, lotId: nullableId, qty: z.number() })),
  replenishmentTaskId: nullableId,
});
export type PickResult = z.infer<typeof PickResult>;
export const Shipped = z.object({
  orderId: id,
  status: z.literal("shipped"),
  shipped: z.array(z.object({ productId: id, lotId: nullableId, qty: z.number() })),
  short: z.number(),
});

// ── Control ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const AdjustReason = z.enum(["damaged", "expired", "found", "lost", "correction", "other"]);
export type AdjustReason = z.infer<typeof AdjustReason>;
export const Adjusted = z.object({
  binId: id,
  productId: id,
  lotId: nullableId,
  binCode: z.string(),
  delta: z.number(),
  onHand: z.number(),
  reason: AdjustReason,
});
export const Hold = z.object({
  id,
  binId: nullableId,
  binCode: z.string().nullable(),
  lotId: nullableId,
  lotCode: z.string().nullable(),
  expiry: date.nullable(),
  sku: z.string().nullable(),
  reason: z.string(),
  status: z.enum(["active", "released"]),
  createdAt: z.string(),
});
export type Hold = z.infer<typeof Hold>;
export const Holds = z.object({ items: z.array(Hold) });
export const HoldCreated = z.object({ id, cancelledTasks: z.number(), affectedOrders: z.array(id) });

export const CountStatus = z.enum(["planned", "counting", "recount", "review", "posted", "cancelled"]);
export type CountStatus = z.infer<typeof CountStatus>;
export const CountRow = z.object({
  id,
  binId: id,
  binCode: z.string(),
  status: CountStatus,
  reason: z.enum(["cycle", "short_pick"]),
  createdAt: z.string(),
  countedByMe: z.boolean(),
});
export type CountRow = z.infer<typeof CountRow>;
export const Counts = z.object({ items: z.array(CountRow) });
export const VarianceLine = z.object({
  productId: id,
  lotId: nullableId,
  sku: z.string().nullable(),
  lotCode: z.string().nullable(),
  expected: z.number(),
  counted: z.number(),
  diff: z.number(),
});
export type VarianceLine = z.infer<typeof VarianceLine>;
export const Count = z.object({
  id,
  warehouseId: id,
  binId: id,
  binCode: z.string(),
  status: CountStatus,
  reason: z.enum(["cycle", "short_pick"]),
  createdAt: z.string(),
  countedByMe: z.boolean(),
  rounds: z.number(),
  variance: z.array(VarianceLine).nullable(),
});
export type Count = z.infer<typeof Count>;
export const CountChanged = z.object({ id, status: CountStatus }).passthrough();

export const ReplenishmentRule = z.object({
  id,
  pickBinId: id,
  binCode: z.string(),
  productId: id,
  sku: z.string(),
  name: z.string(),
  minQty: z.number(),
  maxQty: z.number(),
  onHand: z.number(),
  openTaskId: nullableId,
});
export type ReplenishmentRule = z.infer<typeof ReplenishmentRule>;
export const ReplenishmentRules = z.object({ items: z.array(ReplenishmentRule) });
export const PlannedMove = z.object({ binId: id, lotId: nullableId, qty: z.number() });
export const ReplenishmentTask = z.object({
  id,
  ruleId: id,
  qty: z.number(),
  moves: z.array(PlannedMove),
  status: z.enum(["open", "done", "cancelled"]),
  createdAt: z.string(),
  pickBinId: id,
  binCode: z.string(),
  productId: id,
  sku: z.string(),
  name: z.string(),
});
export type ReplenishmentTask = z.infer<typeof ReplenishmentTask>;
export const ReplenishmentTasks = z.object({ items: z.array(ReplenishmentTask) });
export const Plan = z.object({
  items: z.array(
    z.object({
      ruleId: id,
      task: z.object({ id, qty: z.number(), moves: z.array(PlannedMove) }).nullable(),
      reason: z.string().nullable(),
    }),
  ),
});

// ── Stock views ────────────────────────────────────────────────────────────────────────────────────────────────────

export const Balance = z.object({
  binId: id,
  binCode: z.string(),
  binType: BinType,
  productId: id,
  sku: z.string(),
  name: z.string(),
  lotId: nullableId,
  lotCode: z.string().nullable(),
  expiry: date.nullable(),
  onHand: z.number(),
  reserved: z.number(),
  available: z.number(),
  held: z.boolean(),
});
export type Balance = z.infer<typeof Balance>;
export const Balances = z.object({ items: z.array(Balance) });
export const SummaryRow = z.object({
  productId: id,
  sku: z.string(),
  name: z.string(),
  baseUom: z.string(),
  onHand: z.number(),
  reserved: z.number(),
  inStorage: z.number(),
  quarantined: z.number(),
  receiving: z.number(),
  staged: z.number(),
});
export type SummaryRow = z.infer<typeof SummaryRow>;
export const Summary = z.object({ items: z.array(SummaryRow) });
export const AsOf = z.object({
  date,
  timeZone: z.string(),
  until: z.string(),
  items: z.array(
    z.object({
      binId: id,
      binCode: z.string(),
      productId: id,
      sku: z.string(),
      lotId: nullableId,
      lotCode: z.string().nullable(),
      onHand: z.number(),
    }),
  ),
});
export type AsOf = z.infer<typeof AsOf>;
export const MovementKind = z.enum(["receipt", "move", "pick", "ship", "adjust", "count", "replenish"]);
export type MovementKind = z.infer<typeof MovementKind>;
export const Movement = z.object({
  id: z.number(),
  kind: MovementKind,
  qty: z.number(),
  productId: id,
  sku: z.string(),
  lotId: nullableId,
  lotCode: z.string().nullable(),
  fromBinId: nullableId,
  fromCode: z.string().nullable(),
  toBinId: nullableId,
  toCode: z.string().nullable(),
  reason: z.string().nullable(),
  note: z.string().nullable(),
  refType: z.string().nullable(),
  refId: nullableId,
  actorName: z.string(),
  at: z.string(),
});
export type Movement = z.infer<typeof Movement>;
export const Ledger = z.object({ items: z.array(Movement), nextBefore: z.number().nullable() });

export const AuditEvent = z.object({
  id: z.number(),
  actorName: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  metadata: z.unknown(),
  createdAt: z.string(),
});
export type AuditEvent = z.infer<typeof AuditEvent>;
export const AuditPage = z.object({ items: z.array(AuditEvent), nextBefore: z.number().nullable() });

export const Rule = z.object({
  id: z.string(),
  area: z.string(),
  title: z.string(),
  rule: z.string(),
  example: z.string(),
  verifiedBy: z.enum(["golden", "integration"]),
  test: z.string().optional(),
});
export type Rule = z.infer<typeof Rule>;
export const Rules = z.object({ items: z.array(Rule) });
