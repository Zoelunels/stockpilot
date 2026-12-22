<script lang="ts">
  import { page } from "$app/state";
  import { ApiError } from "#lib/api/client.ts";
  import { api, newKey, type Shortage } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, dateTime, qty } from "#lib/format.ts";
  import { SKIP_REASON } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const order = new Resource(() => api.outbound.order(ctx.id, id));
  $effect(() => {
    if (ctx.id && id) void order.load();
  });
  let busy = $state(false);
  let error = $state<unknown>(null);
  let shortages = $state<Shortage[]>([]);
  let packages = $state(1);
  let shipKey = $state(newKey());
  const sku = (pid: string) => order.data?.lines.find((l) => l.productId === pid)?.sku ?? pid;
  const short = $derived((order.data?.lines ?? []).reduce((s, l) => s + Math.max(0, l.qty - l.picked), 0));
  // SHIP-SHORT: anyone who works the floor packs and ships a complete order; only orders.manage sends one short.
  const mayFinish = $derived(ctx.can("stock.operate") && (short === 0 || ctx.can("orders.manage")));

  async function run(fn: () => Promise<unknown>) {
    busy = true;
    error = null;
    try {
      await fn();
      await order.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  const release = () => run(() => api.outbound.release(ctx.id, id));
  const allocate = () =>
    run(async () => {
      shortages = (await api.outbound.allocate(ctx.id, id)).shortages;
    });
  const pack = () => run(() => api.outbound.pack(ctx.id, id, packages));
  const ship = () =>
    run(async () => {
      try {
        await api.outbound.ship(ctx.id, id, shipKey);
        shipKey = newKey();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === "NETWORK")) shipKey = newKey();
        throw err;
      }
    });
  let cancelOpen = $state(false);
  let reason = $state("");
  const cancel = () =>
    run(async () => {
      await api.outbound.cancel(ctx.id, id, reason);
      cancelOpen = false;
    });
</script>

<RequireOrg warehouse>
  {#if order.error}<ErrorBanner error={order.error} retry={() => order.load()} />
  {:else if !order.data}<Loading rows={5} />
  {:else}
    {@const o = order.data}
    <PageHeader title="Order {o.number}" subtitle="{o.customer} · ship by {date(o.shipBy)}{o.minShelfLifeDays ? ` · at least ${o.minShelfLifeDays} days shelf life` : ''}">
      {#snippet actions()}
        <StatusChip kind="order" status={o.status} />
        {#if ctx.can("orders.manage")}
          {#if o.status === "draft"}<button class="btn-primary" disabled={busy} onclick={release}>Release</button>{/if}
          {#if ["released", "allocated", "picking"].includes(o.status) && o.lines.some((l) => l.open + l.picked < l.qty)}
            <button class="btn-primary" disabled={busy} onclick={allocate}>{o.status === "released" ? "Allocate" : "Allocate the rest"}</button>
          {/if}
          {#if !["shipped", "cancelled"].includes(o.status) && o.lines.every((l) => l.picked === 0)}<button class="btn-secondary" disabled={busy} onclick={() => { reason = ""; error = null; cancelOpen = true; }}>Cancel order</button>{/if}
        {/if}
      {/snippet}
    </PageHeader>
    {#if error && !cancelOpen}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if shortages.length}
      <div class="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status" data-testid="shortages">
        <p class="font-medium">Not enough usable stock to allocate everything:</p>
        <ul class="mt-1 list-disc pl-5">
          {#each shortages as s (s.productId)}
            <li>{sku(s.productId)}: {qty(s.short)} short{#if s.skipped.length}. Passed over: {[...new Set(s.skipped.map((k) => SKIP_REASON[k.reason] ?? k.reason))].join("; ")}{/if}</li>
          {/each}
        </ul>
      </div>
    {/if}

    <div class="grid gap-5 lg:grid-cols-5">
      <section class="card overflow-x-auto p-0 lg:col-span-2" aria-labelledby="h-lines">
        <h2 id="h-lines" class="px-5 pt-4 font-semibold">Lines</h2>
        <table class="mt-2 w-full text-sm" data-testid="order-lines">
          <thead class="bg-slate-50"><tr><th class="th">Product</th><th class="th num">Ordered</th><th class="th num">To pick</th><th class="th num">Picked</th><th class="th num">Short</th></tr></thead>
          <tbody>
            {#each o.lines as l (l.id)}
              <tr data-sku={l.sku}>
                <td class="td"><span class="font-medium">{l.sku}</span><span class="block text-xs text-slate-500">{l.name}</span></td>
                <td class="td num">{qty(l.qty)}</td><td class="td num">{qty(l.open)}</td>
                <td class="td num">{qty(l.picked)}</td>
                <td class="td num {l.short ? 'font-medium text-red-700' : ''}">{l.short ? qty(l.short) : "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if o.status === "picked" || o.status === "picking" || o.status === "packed"}
          <div class="space-y-3 border-t border-slate-100 p-5">
            {#if short > 0 && o.status !== "packed"}
              <p class="text-sm text-amber-900">{qty(short)} units are not picked. {ctx.can("orders.manage") ? "Packing now sends the order short (recorded in the audit log)." : "Only a supervisor can pack or ship it short (rule SHIP-SHORT)."}</p>
            {/if}
            {#if mayFinish && o.status !== "packed" && o.lines.every((l) => l.open === 0)}
              <form class="flex items-end gap-3" onsubmit={(e) => { e.preventDefault(); void pack(); }}>
                <Field label="Packages"><input class="input w-24" type="number" min="1" max="1000" bind:value={packages} /></Field>
                <button class="btn-primary" type="submit" disabled={busy}>Pack</button>
              </form>
            {/if}
            {#if mayFinish && o.status === "packed"}
              <p class="text-sm">{o.packages} package{o.packages === 1 ? "" : "s"} packed.</p>
              <button class="btn-primary" disabled={busy} onclick={ship}>Ship: remove {qty(o.lines.reduce((s, l) => s + l.picked, 0))} units from staging</button>
            {/if}
          </div>
        {/if}
        {#if o.shippedAt}<p class="border-t border-slate-100 px-5 py-3 text-sm text-emerald-800">✓ Shipped {dateTime(o.shippedAt, ctx.warehouse?.timeZone)}</p>{/if}
      </section>

      <section class="card overflow-x-auto p-0 lg:col-span-3" aria-labelledby="h-tasks">
        <h2 id="h-tasks" class="px-5 pt-4 font-semibold">Pick tasks <span class="text-sm font-normal text-slate-500">(an open task reserves its stock)</span></h2>
        {#if !o.tasks.length}<p class="px-5 py-4 text-sm text-slate-500">No pick tasks yet. Allocation picks lots first-expiry-first-out from storage and pick bins that are not held or frozen.</p>
        {:else}
          <table class="mt-2 w-full text-sm" data-testid="order-tasks">
            <thead class="bg-slate-50"><tr><th class="th">Bin</th><th class="th">Product</th><th class="th">Lot</th><th class="th num">Qty</th><th class="th num">Picked</th><th class="th">State</th></tr></thead>
            <tbody>
              {#each o.tasks as t (t.id)}
                <tr data-status={t.status}>
                  <td class="td font-mono">{t.binCode}</td><td class="td">{t.sku}</td>
                  <td class="td">{t.lotCode ?? "—"}{#if t.expiry}<span class="block text-xs text-slate-500">exp {date(t.expiry)}</span>{/if}</td>
                  <td class="td num">{qty(t.qty)}</td><td class="td num">{qty(t.picked)}</td>
                  <td class="td">{{ open: "Open", done: "Done", short: "Short pick", cancelled: "Cancelled" }[t.status]}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        {#if o.tasks.some((t) => t.status === "open")}<p class="px-5 py-3 text-sm"><a class="text-brand-700 hover:underline" href="/pick">Go to picking →</a></p>{/if}
      </section>
    </div>
  {/if}
</RequireOrg>

<ConfirmDialog bind:open={cancelOpen} title="Cancel this order?" confirmLabel="Cancel order" danger {busy} onconfirm={cancel}>
  <p>Open pick tasks are cancelled and their reservations released. An order can be cancelled only before anything is picked (rule ORD-CANCEL).</p>
  <label class="block"><span class="label">Reason</span><input class="input" bind:value={reason} required minlength="3" /></label>
  {#if error}<ErrorBanner {error} />{/if}
</ConfirmDialog>
