<script lang="ts">
  import type { CountStatus, OrderStatus, ReceiptStatus } from "#lib/api/schemas.ts";
  import { COUNT_STATUS, ORDER_STATUS, RECEIPT_STATUS } from "#lib/labels.ts";
  import Chip from "./Chip.svelte";

  let {
    status,
    kind,
  }: { status: OrderStatus | ReceiptStatus | CountStatus; kind: "order" | "receipt" | "count" } = $props();
  const look = $derived(
    kind === "order"
      ? ORDER_STATUS[status as OrderStatus]
      : kind === "receipt"
        ? RECEIPT_STATUS[status as ReceiptStatus]
        : COUNT_STATUS[status as CountStatus],
  );
</script>

<Chip {look} value={status} />
