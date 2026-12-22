<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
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

  let show = $state<"open" | "shipped" | "cancelled">("open");
  const orders = new Resource(() =>
    api.outbound.orders(ctx.id, ctx.wh, show === "open" ? {} : { status: show, open: false }),
  );
  const products = new Resource(() => api.products.list(ctx.id, { limit: 200 }));
  $effect(() => {
    void show;
    if (ctx.id && ctx.wh) void orders.load();
  });

  let open = $state(false);
  let number = $state("");
  let customer = $state("");
  let shipBy = $state("");
  let minShelfLifeDays = $state<number | null>(null);
  let lines = $state<{ productId: string; qty: number }[]>([]);
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  function start() {
    error = null;
    number = "";
    customer = "";
    shipBy = ctx.today;
    minShelfLifeDays = null;
    lines = [{ productId: "", qty: 1 }];
    open = true;
    if (!products.data) void products.load();
  }
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const o = await api.outbound.createOrder(ctx.id, ctx.wh, {
        number,
        customer,
        shipBy: shipBy || null,
        minShelfLifeDays: minShelfLifeDays || null,
        lines: lines.filter((l) => l.productId),
      });
      open = false;
      await goto(`/orders/${o.id}`);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Orders" subtitle="Outbound orders: draft → released → allocated (FEFO) → picking → picked → packed → shipped.">
    {#snippet actions()}
      {#if ctx.can("orders.manage")}<button class="btn-primary" onclick={start}>New order</button>{/if}
    {/snippet}
  </PageHeader>
  <label class="mb-3 block text-sm"><span class="label">Show</span>
    <select class="input w-48" bind:value={show}><option value="open">Open</option><option value="shipped">Shipped</option><option value="cancelled">Cancelled</option></select>
  </label>
  {#if orders.error}<ErrorBanner error={orders.error} retry={() => orders.load()} />
  {:else if !orders.data}<Loading rows={4} />
  {:else if !orders.data.items.length}<EmptyState title="No orders here" />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="orders">
        <thead class="bg-slate-50"><tr><th class="th">Order</th><th class="th">Customer</th><th class="th">Ship by</th><th class="th">Status</th><th class="th num">Picked</th><th class="th num">Open picks</th></tr></thead>
        <tbody>
          {#each orders.data.items as o (o.id)}
            <tr>
              <td class="td"><a class="font-medium text-brand-700 hover:underline" href="/orders/{o.id}">{o.number}</a></td>
              <td class="td">{o.customer}</td>
              <td class="td">{date(o.shipBy)}</td>
              <td class="td"><StatusChip kind="order" status={o.status} /></td>
              <td class="td num">{qty(o.picked)} / {qty(o.qty)}</td>
              <td class="td num">{o.openTasks || "—"}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>

<Modal bind:open title="New order" wide>
  <form class="space-y-3" id="order-form" onsubmit={create}>
    <div class="grid gap-3 sm:grid-cols-2">
      <Field label="Number" error={fields.number}><input class="input" required bind:value={number} placeholder="SO-5010" /></Field>
      <Field label="Customer" error={fields.customer}><input class="input" required bind:value={customer} /></Field>
      <Field label="Ship by"><input class="input" type="date" bind:value={shipBy} /></Field>
      <Field label="Minimum shelf life (days)" hint="Lots expiring sooner than this after the ship date are not allocated.">
        <input class="input" type="number" min="0" max="3650" step="1" bind:value={minShelfLifeDays} />
      </Field>
    </div>
    <fieldset class="space-y-2">
      <legend class="label">Lines (base units)</legend>
      {#each lines as line, i (i)}
        <div class="flex gap-2">
          <select class="input" aria-label="Product of line {i + 1}" bind:value={line.productId} required>
            <option value="">Choose a product</option>
            {#each products.data?.items ?? [] as p (p.id)}<option value={p.id}>{p.sku} · {p.name}</option>{/each}
          </select>
          <input class="input w-32" type="number" min="1" step="1" aria-label="Quantity of line {i + 1}" bind:value={line.qty} required />
          {#if lines.length > 1}<button type="button" class="btn-ghost" aria-label="Remove line {i + 1}" onclick={() => (lines = lines.filter((_, j) => j !== i))}>✕</button>{/if}
        </div>
      {/each}
      <button type="button" class="btn-secondary" onclick={() => (lines = [...lines, { productId: "", qty: 1 }])}>Add line</button>
    </fieldset>
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="order-form" disabled={busy}>{busy ? "Creating…" : "Create draft"}</button>
  {/snippet}
</Modal>
