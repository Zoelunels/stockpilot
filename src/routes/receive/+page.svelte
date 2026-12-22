<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type ReceiptStatus } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, qty } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  let status = $state<ReceiptStatus | "">("");
  const receipts = new Resource(() => api.inbound.receipts(ctx.id, ctx.wh, { status: status || undefined }));
  const products = new Resource(() => api.products.list(ctx.id, { limit: 200 }));
  $effect(() => {
    void status;
    if (ctx.id && ctx.wh) void receipts.load();
  });

  let open = $state(false);
  let number = $state("");
  let supplier = $state("");
  let expectedDate = $state("");
  let lines = $state<{ productId: string; expected: number }[]>([]);
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  function start() {
    error = null;
    number = "";
    supplier = "";
    expectedDate = ctx.today;
    lines = [{ productId: "", expected: 1 }];
    open = true;
    if (!products.data) void products.load();
  }
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const r = await api.inbound.createReceipt(ctx.id, ctx.wh, {
        number,
        supplier,
        expectedDate: expectedDate || null,
        lines: lines.filter((l) => l.productId),
      });
      open = false;
      await goto(`/receive/${r.id}`);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Receive" subtitle="Expected deliveries. Open one to receive it by scanning; differences stay on the receipt when it is closed.">
    {#snippet actions()}
      {#if ctx.can("receipts.manage")}<button class="btn-primary" onclick={start}>New receipt</button>{/if}
    {/snippet}
  </PageHeader>
  <label class="mb-3 block text-sm"><span class="label">Show</span>
    <select class="input w-56" bind:value={status}>
      <option value="">Expected and receiving</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option>
    </select>
  </label>
  {#if receipts.error}<ErrorBanner error={receipts.error} retry={() => receipts.load()} />
  {:else if !receipts.data}<Loading rows={4} />
  {:else if !receipts.data.items.length}<EmptyState title="No receipts here" text="A supervisor creates a receipt for each expected delivery." />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="receipts">
        <thead class="bg-slate-50"><tr><th class="th">Receipt</th><th class="th">Supplier</th><th class="th">Expected</th><th class="th">Status</th><th class="th num">Received</th></tr></thead>
        <tbody>
          {#each receipts.data.items as r (r.id)}
            <tr>
              <td class="td"><a class="font-medium text-brand-700 hover:underline" href="/receive/{r.id}">{r.number}</a></td>
              <td class="td">{r.supplier}</td>
              <td class="td">{date(r.expectedDate)}</td>
              <td class="td"><StatusChip kind="receipt" status={r.status} /></td>
              <td class="td num">{qty(r.received)} / {qty(r.expected)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>

<Modal bind:open title="New receipt" wide>
  <form class="space-y-3" id="receipt-form" onsubmit={create}>
    <div class="grid gap-3 sm:grid-cols-3">
      <Field label="Number" error={fields.number}><input class="input" required bind:value={number} placeholder="PO-24003" /></Field>
      <Field label="Supplier" error={fields.supplier}><input class="input" required bind:value={supplier} /></Field>
      <Field label="Expected on"><input class="input" type="date" bind:value={expectedDate} /></Field>
    </div>
    <fieldset class="space-y-2">
      <legend class="label">Lines (quantities in each product's base unit)</legend>
      {#each lines as line, i (i)}
        <div class="flex gap-2">
          <select class="input" aria-label="Product of line {i + 1}" bind:value={line.productId} required>
            <option value="">Choose a product</option>
            {#each products.data?.items ?? [] as p (p.id)}<option value={p.id}>{p.sku} · {p.name}</option>{/each}
          </select>
          <input class="input w-32" type="number" min="1" step="1" aria-label="Expected quantity of line {i + 1}" bind:value={line.expected} required />
          {#if lines.length > 1}<button type="button" class="btn-ghost" aria-label="Remove line {i + 1}" onclick={() => (lines = lines.filter((_, j) => j !== i))}>✕</button>{/if}
        </div>
      {/each}
      <button type="button" class="btn-secondary" onclick={() => (lines = [...lines, { productId: "", expected: 1 }])}>Add line</button>
    </fieldset>
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="receipt-form" disabled={busy}>{busy ? "Creating…" : "Create receipt"}</button>
  {/snippet}
</Modal>
