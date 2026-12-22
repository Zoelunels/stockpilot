<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Kpi from "#lib/components/Kpi.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, expiryText, qty } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const today = new Resource(async () => {
    const [warehouse, orders, counts, holds, picks] = await Promise.all([
      api.warehouses.get(ctx.id, ctx.wh),
      api.outbound.orders(ctx.id, ctx.wh),
      api.control.counts(ctx.id, ctx.wh),
      api.control.holds(ctx.id, ctx.wh),
      api.outbound.picks(ctx.id, ctx.wh),
    ]);
    return { warehouse, orders: orders.items, counts: counts.items, holds: holds.items, picks: picks.items };
  });
  $effect(() => {
    if (ctx.id && ctx.wh) void today.load();
  });
  const reviewer = $derived(ctx.can("counts.approve"));
</script>

<RequireOrg warehouse>
  <PageHeader title="Today in {ctx.warehouse?.code}" subtitle={today.data ? `${date(today.data.warehouse.today)} in ${today.data.warehouse.timeZone}: what is waiting on the floor.` : ""} />
  {#if today.error}<ErrorBanner error={today.error} retry={() => today.load()} />
  {:else if !today.data}<Loading rows={5} />
  {:else}
    {@const d = today.data}
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi label="Pick tasks" value={d.picks.length} hint="{qty(d.picks.reduce((s, p) => s + p.remaining, 0))} units to pick" />
      <Kpi label="Open orders" value={d.warehouse.counts.openOrders} />
      <Kpi label="Receipts" value={d.warehouse.counts.openReceipts} hint="expected or receiving" />
      <Kpi label="Counts" value={d.warehouse.counts.activeCounts} hint="planned or in progress" tone={d.counts.some((c) => c.status === "review") ? "warn" : ""} />
      <Kpi label="Replenishments" value={d.warehouse.counts.openReplenishments} hint="pick faces to top up" />
    </div>

    <div class="mt-6 grid gap-5 lg:grid-cols-2">
      <section class="card p-0" aria-labelledby="h-orders">
        <div class="flex items-center justify-between px-5 pt-4"><h2 id="h-orders" class="font-semibold">Orders to ship</h2><a class="text-sm text-brand-700 hover:underline" href="/orders">All orders</a></div>
        {#if !d.orders.length}<p class="px-5 py-4 text-sm text-slate-500">No open orders.</p>
        {:else}
          <table class="mt-2 w-full text-sm">
            <thead class="bg-slate-50"><tr><th class="th">Order</th><th class="th">Ship by</th><th class="th">Status</th><th class="th num">Picked</th></tr></thead>
            <tbody>
              {#each d.orders.slice(0, 8) as o (o.id)}
                <tr><td class="td"><a class="font-medium text-brand-700 hover:underline" href="/orders/{o.id}">{o.number}</a><span class="block text-xs text-slate-500">{o.customer}</span></td><td class="td">{date(o.shipBy)}</td><td class="td"><StatusChip kind="order" status={o.status} /></td><td class="td num">{qty(o.picked)} / {qty(o.qty)}</td></tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </section>

      <section class="card p-0" aria-labelledby="h-counts">
        <div class="flex items-center justify-between px-5 pt-4"><h2 id="h-counts" class="font-semibold">Counts</h2><a class="text-sm text-brand-700 hover:underline" href="/counts">All counts</a></div>
        {#if !d.counts.length}<p class="px-5 py-4 text-sm text-slate-500">No counts in progress.</p>
        {:else}
          <ul class="mt-2 divide-y divide-slate-100">
            {#each d.counts as c (c.id)}
              <li class="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <a class="font-mono font-medium text-brand-700 hover:underline" href="/counts/{c.id}">{c.binCode}</a>
                <span class="text-xs text-slate-500">{c.reason === "short_pick" ? "after a short pick" : "cycle count"}</span>
                <StatusChip kind="count" status={c.status} />
                {#if c.status === "review" && reviewer && !c.countedByMe}<span class="text-xs font-medium text-violet-800">needs your review</span>{/if}
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <section class="card lg:col-span-2" aria-labelledby="h-holds">
        <h2 id="h-holds" class="font-semibold">Stock on hold</h2>
        {#if !d.holds.length}<EmptyState title="Nothing on hold" text="Held bins and lots are never allocated." />
        {:else}
          <ul class="mt-2 space-y-1 text-sm">
            {#each d.holds as h (h.id)}
              <li><span class="font-mono">{h.binCode ? `Bin ${h.binCode}` : `${h.sku} lot ${h.lotCode}`}</span> — {h.reason}{#if h.expiry}<span class="text-slate-500"> · {expiryText(h.expiry, d.warehouse.today)}</span>{/if}</li>
            {/each}
          </ul>
        {/if}
      </section>
    </div>
  {/if}
</RequireOrg>
