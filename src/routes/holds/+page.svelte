<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { dateTime, expiryText } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const holds = new Resource(() => api.control.holds(ctx.id, ctx.wh));
  const bins = new Resource(() => api.warehouses.bins(ctx.id, ctx.wh));
  const products = new Resource(() => api.products.list(ctx.id, { limit: 200 }));
  $effect(() => {
    if (ctx.id && ctx.wh) void holds.load();
  });

  let open = $state(false);
  let target = $state<"bin" | "lot">("lot");
  let binId = $state("");
  let productId = $state("");
  let lotId = $state("");
  let reason = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  const product = new Resource(() => api.products.get(ctx.id, productId));
  $effect(() => {
    if (productId) void product.load();
  });
  function start() {
    error = null;
    reason = "";
    binId = "";
    productId = "";
    lotId = "";
    open = true;
    if (!bins.data) void bins.load();
    if (!products.data) void products.load();
  }
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const r = await api.control.hold(ctx.id, ctx.wh, target === "bin" ? { binId, reason } : { lotId, reason });
      open = false;
      notice = r.cancelledTasks
        ? `Hold placed. ${r.cancelledTasks} open pick task(s) on that stock were cancelled; ${r.affectedOrders.length} order(s) need allocating again.`
        : "Hold placed.";
      await holds.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function release(id: string) {
    error = null;
    try {
      await api.control.releaseHold(ctx.id, id);
      notice = "Hold released.";
      await holds.load({ keepData: true });
    } catch (err) {
      error = err;
    }
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Holds" subtitle="Held bins and lots are never allocated. Placing a hold cancels open pick tasks on that stock, so their orders can be allocated from elsewhere.">
    {#snippet actions()}
      {#if ctx.can("holds.manage")}<button class="btn-primary" onclick={start}>Place a hold</button>{/if}
    {/snippet}
  </PageHeader>
  {#if notice}<p class="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{notice}</p>{/if}
  {#if error && !open}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
  {#if holds.error}<ErrorBanner error={holds.error} retry={() => holds.load()} />
  {:else if !holds.data}<Loading rows={3} />
  {:else if !holds.data.items.length}<EmptyState title="Nothing on hold" />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="holds">
        <thead class="bg-slate-50"><tr><th class="th">On hold</th><th class="th">Reason</th><th class="th">Since</th><th class="th"></th></tr></thead>
        <tbody>
          {#each holds.data.items as h (h.id)}
            <tr>
              <td class="td">{#if h.binCode}Bin <span class="font-mono">{h.binCode}</span>{:else}{h.sku} lot <span class="font-mono">{h.lotCode}</span>{#if h.expiry}<span class="block text-xs text-slate-500">{expiryText(h.expiry, ctx.today)}</span>{/if}{/if}</td>
              <td class="td">{h.reason}</td>
              <td class="td text-xs text-slate-500">{dateTime(h.createdAt, ctx.warehouse?.timeZone)}</td>
              <td class="td text-right">{#if ctx.can("holds.manage")}<button class="btn-secondary px-2.5 py-1 text-xs" onclick={() => release(h.id)}>Release</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>

<Modal bind:open title="Place a hold">
  <form class="space-y-3" id="hold-form" onsubmit={create}>
    <fieldset class="flex gap-4 text-sm">
      <legend class="label">Hold</legend>
      <label class="flex items-center gap-1.5"><input type="radio" value="lot" bind:group={target} /> A lot (everywhere)</label>
      <label class="flex items-center gap-1.5"><input type="radio" value="bin" bind:group={target} /> A whole bin</label>
    </fieldset>
    {#if target === "bin"}
      <label class="block"><span class="label">Bin</span>
        <select class="input" bind:value={binId} required><option value="">Choose a bin</option>{#each (bins.data?.items ?? []).filter((b) => b.type === "storage" || b.type === "pick") as b (b.id)}<option value={b.id}>{b.code}</option>{/each}</select>
      </label>
    {:else}
      <label class="block"><span class="label">Product</span>
        <select class="input" bind:value={productId} required><option value="">Choose a product</option>{#each (products.data?.items ?? []).filter((p) => p.lotTracked) as p (p.id)}<option value={p.id}>{p.sku} · {p.name}</option>{/each}</select>
      </label>
      <label class="block"><span class="label">Lot</span>
        <select class="input" bind:value={lotId} required disabled={!product.data}><option value="">Choose a lot</option>{#each product.data?.lots ?? [] as l (l.id)}<option value={l.id}>{l.code}{l.expiry ? ` · ${expiryText(l.expiry, ctx.today)}` : ""}</option>{/each}</select>
      </label>
    {/if}
    <label class="block"><span class="label">Reason</span><input class="input" bind:value={reason} minlength="3" required placeholder="Supplier recall notice" /></label>
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="hold-form" disabled={busy}>{busy ? "Placing…" : "Place hold"}</button>
  {/snippet}
</Modal>
