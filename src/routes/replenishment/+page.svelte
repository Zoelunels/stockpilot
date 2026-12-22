<script lang="ts">
  import { ApiError } from "#lib/api/client.ts";
  import { api, newKey } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { qty } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const data = new Resource(async () => {
    const [rules, tasks, bins] = await Promise.all([
      api.replenishment.rules(ctx.id, ctx.wh),
      api.replenishment.tasks(ctx.id, ctx.wh),
      api.warehouses.bins(ctx.id, ctx.wh),
    ]);
    return { rules: rules.items, tasks: tasks.items, bins: bins.items };
  });
  const products = new Resource(() => api.products.list(ctx.id, { limit: 200 }));
  $effect(() => {
    if (ctx.id && ctx.wh) void data.load();
  });
  $effect(() => {
    if (ctx.id && ctx.can("products.manage")) void products.load();
  });
  const code = (id: string) => data.data?.bins.find((b) => b.id === id)?.code ?? "?";
  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  const keys = new Map<string, string>();
  async function run(fn: () => Promise<unknown>, message = "") {
    busy = true;
    error = null;
    notice = "";
    try {
      await fn();
      notice = message;
      await data.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  const plan = () =>
    run(async () => {
      const r = await api.replenishment.plan(ctx.id, ctx.wh);
      const made = r.items.filter((i) => i.task).length;
      notice = `${made} new task(s).`;
    });
  function complete(id: string) {
    const key = keys.get(id) ?? newKey();
    keys.set(id, key);
    return run(async () => {
      try {
        await api.replenishment.complete(ctx.id, id, key);
        keys.delete(id);
      } catch (err) {
        if (!(err instanceof ApiError && err.code === "NETWORK")) keys.delete(id);
        throw err;
      }
    }, "Replenishment done: the stock is in the pick face.");
  }

  let pickBinId = $state("");
  let productId = $state("");
  let minQty = $state(24);
  let maxQty = $state(96);
  async function addRule(e: SubmitEvent) {
    e.preventDefault();
    await run(() => api.replenishment.createRule(ctx.id, ctx.wh, { pickBinId, productId, minQty, maxQty }), "Rule saved.");
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Replenishment" subtitle="Each pick face has a min and max per product. At or below min, a task moves stock from storage (first expiry first) up to max.">
    {#snippet actions()}
      {#if ctx.can("stock.operate")}<button class="btn-secondary" disabled={busy} onclick={plan}>Check all pick faces</button>{/if}
    {/snippet}
  </PageHeader>
  {#if notice}<p class="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{notice}</p>{/if}
  {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
  {#if data.error}<ErrorBanner error={data.error} retry={() => data.load()} />
  {:else if !data.data}<Loading rows={5} />
  {:else}
    <section class="mb-6" aria-labelledby="h-tasks">
      <h2 id="h-tasks" class="mb-2 font-semibold">Open tasks</h2>
      {#if !data.data.tasks.filter((t) => t.status === "open").length}<EmptyState title="No pick face needs topping up" />
      {:else}
        <div class="card overflow-x-auto p-0">
          <table class="w-full text-sm" data-testid="replenishment-tasks">
            <thead class="bg-slate-50"><tr><th class="th">Pick face</th><th class="th">Product</th><th class="th">Take from</th><th class="th num">Qty</th><th class="th"></th></tr></thead>
            <tbody>
              {#each data.data.tasks.filter((t) => t.status === "open") as t (t.id)}
                <tr>
                  <td class="td font-mono font-medium">{t.binCode}</td><td class="td">{t.sku}<span class="block text-xs text-slate-500">{t.name}</span></td>
                  <td class="td font-mono text-xs">{t.moves.map((m) => `${code(m.binId)} × ${qty(m.qty)}`).join(", ")}</td>
                  <td class="td num">{qty(t.qty)}</td>
                  <td class="td text-right whitespace-nowrap">{#if ctx.can("stock.operate")}<button class="btn-primary px-2.5 py-1 text-xs" disabled={busy} onclick={() => complete(t.id)}>Done</button>
                    <button class="btn-ghost px-2 py-1 text-xs" disabled={busy} onclick={() => run(() => api.replenishment.cancel(ctx.id, t.id))}>Cancel</button>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>
    <section aria-labelledby="h-rules">
      <h2 id="h-rules" class="mb-2 font-semibold">Rules</h2>
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="replenishment-rules">
          <thead class="bg-slate-50"><tr><th class="th">Pick face</th><th class="th">Product</th><th class="th num">Min</th><th class="th num">Max</th><th class="th num">On hand</th><th class="th"></th></tr></thead>
          <tbody>
            {#each data.data.rules as r (r.id)}
              <tr>
                <td class="td font-mono">{r.binCode}</td><td class="td">{r.sku}</td><td class="td num">{qty(r.minQty)}</td><td class="td num">{qty(r.maxQty)}</td>
                <td class="td num {r.onHand <= r.minQty ? 'font-medium text-amber-800' : ''}">{qty(r.onHand)}</td>
                <td class="td text-right">{#if ctx.can("products.manage")}<button class="btn-ghost px-2 py-1 text-xs text-red-700" disabled={busy} onclick={() => run(() => api.replenishment.deleteRule(ctx.id, r.id))}>Delete</button>{/if}</td>
              </tr>
            {:else}<tr><td class="td text-slate-500" colspan="6">No rules yet.</td></tr>
            {/each}
          </tbody>
        </table>
        {#if ctx.can("products.manage")}
          <form class="flex flex-wrap items-end gap-2 border-t border-slate-100 p-4" onsubmit={addRule}>
            <label class="block text-sm"><span class="label">Pick face</span><select class="input w-36" bind:value={pickBinId} required><option value="">Bin</option>{#each data.data.bins.filter((b) => b.type === "pick") as b (b.id)}<option value={b.id}>{b.code}</option>{/each}</select></label>
            <label class="block text-sm"><span class="label">Product</span><select class="input w-56" bind:value={productId} required><option value="">Product</option>{#each products.data?.items ?? [] as p (p.id)}<option value={p.id}>{p.sku}</option>{/each}</select></label>
            <label class="block text-sm"><span class="label">Min</span><input class="input w-24" type="number" min="0" step="1" bind:value={minQty} /></label>
            <label class="block text-sm"><span class="label">Max</span><input class="input w-24" type="number" min="1" step="1" bind:value={maxQty} /></label>
            <button class="btn-primary" type="submit" disabled={busy}>Add rule</button>
          </form>
        {/if}
      </div>
    </section>
  {/if}
</RequireOrg>
