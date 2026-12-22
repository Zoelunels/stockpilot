<script lang="ts">
  import { page } from "$app/state";
  import { ApiError } from "#lib/api/client.ts";
  import { api, newKey } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import ScanInput from "#lib/components/ScanInput.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { qty, signed } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const count = new Resource(() => api.control.count(ctx.id, id));
  $effect(() => {
    if (ctx.id && id) void count.load();
  });
  let busy = $state(false);
  let error = $state<unknown>(null);
  let key = $state(newKey());

  // Blind entry: what the counter found, line by line. Nothing about the expected quantity is shown or sent here.
  interface Line {
    productId: string;
    sku: string;
    lotId: string | null;
    lotCode: string | null;
    qty: number;
  }
  let lines = $state<Line[]>([]);
  async function onscan(code: string) {
    busy = true;
    error = null;
    try {
      const s = await api.warehouses.scan(ctx.id, ctx.wh, code);
      if (s.kind === "bin") {
        if (s.bin.id !== count.data?.binId) throw new ApiError(422, "WRONG_BIN", `That is ${s.bin.code}. This count is for ${count.data?.binCode}.`);
        return;
      }
      let lot: { id: string; code: string } | null = null;
      if (s.product.lotTracked) {
        if (!s.lot) throw new ApiError(422, "LOT_REQUIRED", `${s.product.sku} is lot-tracked: scan the GS1 label with the lot.`, { rule: "RCV-LOT" });
        const found = s.product.lots.find((l) => l.code === s.lot);
        if (!found) throw new ApiError(422, "UNKNOWN_LOT", `Lot ${s.lot} of ${s.product.sku} was never received. Tell a supervisor.`);
        lot = found;
      }
      const existing = lines.find((l) => l.productId === s.product.id && l.lotId === (lot?.id ?? null));
      if (existing) existing.qty += s.qty;
      else lines.push({ productId: s.product.id, sku: s.product.sku, lotId: lot?.id ?? null, lotCode: lot?.code ?? null, qty: s.qty });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function run(fn: () => Promise<unknown>) {
    busy = true;
    error = null;
    try {
      await fn();
      await count.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  const start = () => run(() => api.control.startCount(ctx.id, id));
  const submit = () =>
    run(async () => {
      try {
        await api.control.submitCount(ctx.id, id, key, lines.map((l) => ({ productId: l.productId, lotId: l.lotId, qty: l.qty })));
        lines = [];
        key = newKey();
      } catch (err) {
        if (!(err instanceof ApiError && err.code === "NETWORK")) key = newKey();
        throw err;
      }
    });
  const approve = () => run(() => api.control.approveCount(ctx.id, id));
  let rejectOpen = $state(false);
  let reason = $state("");
  const reject = () =>
    run(async () => {
      await api.control.cancelCount(ctx.id, id, reason);
      rejectOpen = false;
    });
  const entering = $derived(count.data?.status === "counting" || count.data?.status === "recount");
</script>

<RequireOrg warehouse>
  {#if count.error}<ErrorBanner error={count.error} retry={() => count.load()} />
  {:else if !count.data}<Loading rows={4} />
  {:else}
    {@const c = count.data}
    <PageHeader title="Count of {c.binCode}" subtitle="{c.reason === 'short_pick' ? 'Planned after a short pick' : 'Cycle count'} · round {Math.max(1, c.rounds)}">
      {#snippet actions()}
        <StatusChip kind="count" status={c.status} />
        {#if c.status === "planned" && ctx.can("stock.operate")}<button class="btn-primary" disabled={busy} onclick={start}>Start: freeze bin</button>{/if}
        {#if ["planned", "counting", "recount"].includes(c.status) && ctx.can("stock.adjust")}<button class="btn-secondary" disabled={busy} onclick={() => { reason = ""; rejectOpen = true; }}>Cancel</button>{/if}
      {/snippet}
    </PageHeader>
    {#if error && !rejectOpen}<div class="mb-3"><ErrorBanner {error} /></div>{/if}

    {#if entering}
      {#if c.status === "recount" && c.countedByMe}
        <p class="card text-sm text-slate-700" data-testid="recount-other">The first count was outside tolerance. Someone else must recount this bin (rule COUNT-RECOUNT).</p>
      {:else if ctx.can("stock.operate")}
        <div class="card max-w-2xl space-y-4" data-testid="count-entry">
          <p class="text-sm text-slate-600">{c.status === "recount" ? "Recount: the first count differed from the system beyond tolerance. " : ""}Scan every item in <span class="font-mono font-semibold">{c.binCode}</span>, or scan a case and correct the number. An empty bin is submitted with no lines.</p>
          <ScanInput label="Scan an item" {busy} {onscan} />
          {#if lines.length}
            <table class="w-full text-sm">
              <thead class="bg-slate-50"><tr><th class="th">Product</th><th class="th">Lot</th><th class="th num">Counted</th><th class="th"></th></tr></thead>
              <tbody>
                {#each lines as l, i (`${l.productId}:${l.lotId}`)}
                  <tr>
                    <td class="td">{l.sku}</td><td class="td">{l.lotCode ?? "—"}</td>
                    <td class="td num"><input class="input w-28 text-right" type="number" min="0" step="1" aria-label="Counted {l.sku} {l.lotCode ?? ''}" bind:value={l.qty} /></td>
                    <td class="td"><button class="btn-ghost px-2 py-1 text-xs" aria-label="Remove {l.sku}" onclick={() => lines.splice(i, 1)}>✕</button></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
          <button class="btn-primary" disabled={busy} onclick={submit}>Submit count{lines.length ? "" : " (bin is empty)"}</button>
        </div>
      {/if}
    {/if}

    {#if c.status === "review"}
      {#if c.variance}
        <section class="card max-w-3xl space-y-3" data-testid="variance">
          <h2 class="font-semibold">Differences</h2>
          {#if !c.variance.some((v) => v.diff !== 0)}<p class="text-sm">The count matches the system.</p>{/if}
          <table class="w-full text-sm">
            <thead class="bg-slate-50"><tr><th class="th">Product</th><th class="th">Lot</th><th class="th num">System</th><th class="th num">Counted</th><th class="th num">Difference</th></tr></thead>
            <tbody>
              {#each c.variance as v (`${v.productId}:${v.lotId}`)}
                <tr><td class="td">{v.sku}</td><td class="td">{v.lotCode ?? "—"}</td><td class="td num">{qty(v.expected)}</td><td class="td num">{qty(v.counted)}</td><td class="td num font-medium {v.diff < 0 ? 'text-red-700' : v.diff > 0 ? 'text-amber-800' : ''}">{signed(v.diff)}</td></tr>
              {/each}
            </tbody>
          </table>
          {#if c.countedByMe}<p class="text-sm text-slate-600">You counted this bin, so another supervisor must decide (rule COUNT-SELF).</p>
          {:else if ctx.can("counts.approve")}
            <div class="flex gap-2">
              <button class="btn-primary" disabled={busy} onclick={approve}>Approve and post</button>
              <button class="btn-secondary" disabled={busy} onclick={() => { reason = ""; rejectOpen = true; }}>Reject</button>
            </div>
          {/if}
        </section>
      {:else}
        <p class="card text-sm text-slate-600">Submitted. A supervisor reviews the differences; the bin stays frozen until then.</p>
      {/if}
    {/if}
    {#if c.status === "posted"}<p class="card text-sm text-emerald-800">✓ Posted: the differences are in the ledger as count movements and the bin is open again.</p>{/if}
  {/if}
</RequireOrg>

<ConfirmDialog bind:open={rejectOpen} title={count.data?.status === "review" ? "Reject this count?" : "Cancel this count?"} confirmLabel={count.data?.status === "review" ? "Reject" : "Cancel count"} danger {busy} onconfirm={reject}>
  <p>Nothing is posted and the bin is unfrozen. Plan a new count if it still needs checking.</p>
  <label class="block"><span class="label">Reason</span><input class="input" bind:value={reason} minlength="3" required /></label>
  {#if error}<ErrorBanner {error} />{/if}
</ConfirmDialog>
