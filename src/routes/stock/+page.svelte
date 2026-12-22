<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { type AdjustReason, api, type Balance, newKey } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { addDays, date, daysUntil, expiryText, qty } from "#lib/format.ts";
  import { ADJUST_REASON, BIN_TYPE } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  let view = $state<"summary" | "bins" | "asof">("summary");
  let productId = $state("");
  let asOfDate = $state("");
  const summary = new Resource(() => api.stock.summary(ctx.id, ctx.wh));
  const balances = new Resource(() => api.stock.balances(ctx.id, ctx.wh, { productId: productId || undefined }));
  const asOf = new Resource(() => api.stock.asOf(ctx.id, ctx.wh, asOfDate, productId || undefined));
  $effect(() => {
    if (!ctx.id || !ctx.wh) return;
    if (view === "summary") void summary.load();
    if (view === "bins") {
      void productId;
      void balances.load();
    }
    if (view === "asof" && asOfDate) {
      void productId;
      void asOf.load();
    }
  });
  $effect(() => {
    if (!asOfDate) asOfDate = addDays(ctx.today, -1);
  });
  const products = $derived(summary.data?.items ?? []);
  $effect(() => {
    if (ctx.id && ctx.wh && !summary.data) void summary.load();
  });

  // Adjustments: a supervisor's correction with a reason code, posted to the ledger like every other movement.
  let adjusting = $state<Balance | null>(null);
  let open = $state(false);
  let delta = $state(0);
  let reason = $state<AdjustReason>("damaged");
  let note = $state("");
  let key = $state(newKey());
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  function startAdjust(b: Balance) {
    adjusting = b;
    delta = -1;
    reason = "damaged";
    note = "";
    key = newKey();
    error = null;
    open = true;
  }
  async function adjust(e: SubmitEvent) {
    e.preventDefault();
    if (!adjusting) return;
    busy = true;
    error = null;
    try {
      await api.control.adjust(ctx.id, ctx.wh, key, { binId: adjusting.binId, productId: adjusting.productId, lotId: adjusting.lotId, delta, reason, note: note || null });
      open = false;
      await Promise.all([balances.load({ keepData: true }), summary.load({ keepData: true })]);
    } catch (err) {
      error = err;
      key = newKey();
    } finally {
      busy = false;
    }
  }
  const TABS = [["summary", "By product"], ["bins", "By bin and lot"], ["asof", "As of a date"]] as const;
</script>

<RequireOrg warehouse>
  <PageHeader title="Stock" subtitle="Balances are derived from the append-only ledger. Reserved means held for an open pick task." />
  <div class="mb-4 flex flex-wrap items-end gap-3">
    <div role="tablist" class="flex gap-1 rounded-lg bg-slate-100 p-1">
      {#each TABS as [v, l] (v)}
        <button role="tab" aria-selected={view === v} class="rounded-md px-3 py-1.5 text-sm font-medium {view === v ? 'bg-white shadow-sm' : 'text-slate-600'}" onclick={() => (view = v)}>{l}</button>
      {/each}
    </div>
    {#if view !== "summary"}
      <label class="text-sm"><span class="label">Product</span>
        <select class="input w-64" bind:value={productId}><option value="">All products</option>{#each products as p (p.productId)}<option value={p.productId}>{p.sku} · {p.name}</option>{/each}</select>
      </label>
    {/if}
    {#if view === "asof"}
      <label class="text-sm"><span class="label">End of</span><input class="input w-44" type="date" max={ctx.today} bind:value={asOfDate} /></label>
    {/if}
  </div>

  {#if view === "summary"}
    {#if summary.error}<ErrorBanner error={summary.error} retry={() => summary.load()} />
    {:else if !summary.data}<Loading rows={5} />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="stock-summary">
          <thead class="bg-slate-50"><tr><th class="th">Product</th><th class="th num">On hand</th><th class="th num">Reserved</th><th class="th num">In storage</th><th class="th num">Receiving</th><th class="th num">Staged</th><th class="th num">Quarantine</th></tr></thead>
          <tbody>
            {#each summary.data.items as s (s.productId)}
              <tr data-sku={s.sku}>
                <td class="td"><span class="font-medium">{s.sku}</span><span class="block text-xs text-slate-500">{s.name} · {s.baseUom}</span></td>
                <td class="td num font-medium">{qty(s.onHand)}</td><td class="td num">{qty(s.reserved)}</td><td class="td num">{qty(s.inStorage)}</td>
                <td class="td num">{qty(s.receiving)}</td><td class="td num">{qty(s.staged)}</td><td class="td num">{s.quarantined ? qty(s.quarantined) : "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {:else if view === "bins"}
    {#if balances.error}<ErrorBanner error={balances.error} retry={() => balances.load()} />
    {:else if !balances.data}<Loading rows={6} />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="stock-bins">
          <thead class="bg-slate-50"><tr><th class="th">Bin</th><th class="th">Product</th><th class="th">Lot</th><th class="th num">On hand</th><th class="th num">Reserved</th><th class="th num">Available</th><th class="th"></th></tr></thead>
          <tbody>
            {#each balances.data.items as b (`${b.binId}:${b.productId}:${b.lotId}`)}
              <tr>
                <td class="td"><span class="font-mono">{b.binCode}</span><span class="block text-xs text-slate-500">{BIN_TYPE[b.binType]}{b.held ? " · on hold" : ""}</span></td>
                <td class="td">{b.sku}</td>
                <td class="td">{b.lotCode ?? "—"}{#if b.expiry}<span class="block text-xs {daysUntil(b.expiry, ctx.today) <= 0 ? 'font-medium text-red-700' : 'text-slate-500'}">{expiryText(b.expiry, ctx.today)}</span>{/if}</td>
                <td class="td num">{qty(b.onHand)}</td><td class="td num">{b.reserved ? qty(b.reserved) : "—"}</td><td class="td num font-medium">{qty(b.available)}</td>
                <td class="td text-right">{#if ctx.can("stock.adjust")}<button class="btn-ghost px-2 py-1 text-xs" onclick={() => startAdjust(b)}>Adjust</button>{/if}</td>
              </tr>
            {:else}<tr><td class="td text-slate-500" colspan="7">No stock.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {:else}
    {#if asOf.error}<ErrorBanner error={asOf.error} retry={() => asOf.load()} />
    {:else if !asOf.data}<Loading rows={6} />
    {:else}
      <p class="mb-2 text-sm text-slate-600" data-testid="asof-note">Replayed from the ledger up to the end of {date(asOf.data.date)} in {asOf.data.timeZone}.</p>
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="stock-asof">
          <thead class="bg-slate-50"><tr><th class="th">Bin</th><th class="th">Product</th><th class="th">Lot</th><th class="th num">On hand</th></tr></thead>
          <tbody>
            {#each asOf.data.items as a (`${a.binId}:${a.productId}:${a.lotId}`)}
              <tr><td class="td font-mono">{a.binCode}</td><td class="td">{a.sku}</td><td class="td">{a.lotCode ?? "—"}</td><td class="td num">{qty(a.onHand)}</td></tr>
            {:else}<tr><td class="td text-slate-500" colspan="4">Nothing was in stock then.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</RequireOrg>

<Modal bind:open title="Adjust {adjusting?.sku ?? ''} in {adjusting?.binCode ?? ''}">
  <form class="space-y-3" id="adjust-form" onsubmit={adjust}>
    <p class="text-sm text-slate-600">On hand {qty(adjusting?.onHand)}{adjusting?.lotCode ? `, lot ${adjusting.lotCode}` : ""}. A negative change cannot take stock below zero or below what is reserved.</p>
    <Field label="Change (+ found, − removed)" error={fields.delta}><input class="input w-40" type="number" step="1" bind:value={delta} required /></Field>
    <Field label="Reason"><select class="input" bind:value={reason}>{#each Object.entries(ADJUST_REASON) as [v, l] (v)}<option value={v}>{l}</option>{/each}</select></Field>
    <Field label="Note" hint={reason === "other" ? "Required for Other (rule ADJ-REASON)." : ""} error={fields.note}><input class="input" bind:value={note} required={reason === "other"} /></Field>
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="adjust-form" disabled={busy || delta === 0}>{busy ? "Posting…" : "Post adjustment"}</button>
  {/snippet}
</Modal>
