<script lang="ts">
  import { ApiError } from "#lib/api/client.ts";
  import { api, newKey, type PickResult, type PickRow } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import ScanInput from "#lib/components/ScanInput.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, expiryText, qty } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const picks = new Resource(() => api.outbound.picks(ctx.id, ctx.wh));
  $effect(() => {
    if (ctx.id && ctx.wh) void picks.load();
  });
  let chosen = $state<string | null>(null);
  const task = $derived<PickRow | null>(picks.data?.items.find((t) => t.id === chosen) ?? picks.data?.items[0] ?? null);

  // The scans for the current task. The API checks bin, product and lot again (PICK-SCAN): this is guidance only.
  let binOk = $state(false);
  let product = $state<{ id: string; lotId: string | null; lotCode: string | null } | null>(null);
  let count = $state(0);
  let busy = $state(false);
  let error = $state<unknown>(null);
  let key = $state(newKey());
  let result = $state<(PickResult & { task: PickRow }) | null>(null);
  $effect(() => {
    void task?.id;
    binOk = false;
    product = null;
    count = task?.remaining ?? 0;
    key = newKey();
  });

  async function onscan(code: string) {
    if (!task) return;
    busy = true;
    error = null;
    try {
      const s = await api.warehouses.scan(ctx.id, ctx.wh, code);
      if (s.kind === "bin") {
        binOk = s.bin.id === task.binId;
        if (!binOk) error = new ApiError(422, "WRONG_PICK", `That is ${s.bin.code}. This task picks from ${task.binCode}.`, { rule: "PICK-SCAN" });
        return;
      }
      if (!binOk) {
        error = new ApiError(422, "SCAN_ORDER", `Scan bin ${task.binCode} first.`);
        return;
      }
      if (s.product.id !== task.productId) {
        error = new ApiError(422, "WRONG_PICK", `That is ${s.product.sku}. This task picks ${task.sku}.`, { rule: "PICK-SCAN" });
        return;
      }
      // A label with a lot names it; one without leaves the lot to the task (the operator checks the lot printed on it).
      const lot = s.lot ? (s.product.lots.find((l) => l.code === s.lot) ?? null) : null;
      product = { id: s.product.id, lotId: s.lot ? (lot?.id ?? "unknown") : task.lotId, lotCode: s.lot ?? task.lotCode };
      if (s.lot && s.lot !== task.lotCode) {
        error = new ApiError(422, "WRONG_PICK", `Lot ${s.lot} scanned; this task picks lot ${task.lotCode}.`, { rule: "PICK-SCAN" });
        product = null;
        return;
      }
      count = Math.min(task.remaining, Math.max(count, s.qty));
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  async function confirm(e: SubmitEvent) {
    e.preventDefault();
    if (!task || !product) return;
    busy = true;
    error = null;
    try {
      const r = await api.outbound.confirmPick(ctx.id, task.id, key, {
        binId: task.binId,
        productId: product.id,
        lotId: product.lotId,
        qty: count,
      });
      result = { ...r, task };
      chosen = null;
      await picks.load({ keepData: true });
    } catch (err) {
      error = err;
      if (!(err instanceof ApiError && err.code === "NETWORK")) key = newKey();
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Pick" subtitle="Open pick tasks in pick-path order. Scan the bin, then the product; confirm the count. Fewer than asked is a short pick." />
  {#if picks.error}<ErrorBanner error={picks.error} retry={() => picks.load()} />
  {:else if !picks.data}<Loading rows={5} />
  {:else}
    {#if result}
      <div class="mb-4 rounded-lg p-3 text-sm {result.outcome === 'short' ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}" role="status" data-testid="pick-result">
        {#if result.outcome === "short"}
          ⚠ Short pick: {qty(result.picked)} of {qty(result.task.remaining)} {result.task.sku} from {result.task.binCode}.
          {result.countPlanned ? `A count of ${result.task.binCode} is planned.` : ""}
          {result.reallocated.length ? `The rest was allocated from ${result.reallocated.length} other bin(s).` : "No other stock could cover the rest."}
        {:else}
          ✓ Picked {qty(result.picked)} {result.task.sku} from {result.task.binCode} to staging (order {result.task.orderNumber} is {result.orderStatus}).
        {/if}
        {#if result.replenishmentTaskId}<span class="block">The pick face is at its minimum: a <a class="underline" href="/replenishment">replenishment</a> is planned.</span>{/if}
      </div>
    {/if}
    {#if !picks.data.items.length}<EmptyState title="Nothing to pick" text="Allocated orders create pick tasks here." />
    {:else}
      <div class="grid gap-5 lg:grid-cols-5">
        <section class="lg:col-span-3">
          {#if task}
            <div class="card space-y-4" data-testid="pick-task">
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <p class="text-sm text-slate-500">Order {task.orderNumber}</p>
                <p class="text-sm text-slate-500">{task.lotCode ? `Lot ${task.lotCode} · ${expiryText(task.expiry, ctx.today)}` : "No lot"}</p>
              </div>
              <p class="text-lg">Pick <span class="font-semibold tabular-nums">{qty(task.remaining)}</span> × {task.sku} <span class="text-slate-500">{task.name}</span></p>
              <p>From bin <span class="rounded bg-slate-900 px-2 py-0.5 font-mono text-lg font-semibold text-white" data-testid="pick-bin">{task.binCode}</span>
                {#if binOk}<span class="ml-2 text-sm text-emerald-800">✓ bin scanned</span>{/if}
                {#if product}<span class="ml-2 text-sm text-emerald-800">✓ product scanned</span>{/if}
              </p>
              {#if ctx.can("stock.operate")}
                <ScanInput label={binOk ? "Scan the product" : `Scan bin ${task.binCode}`} {busy} {onscan} />
                {#if error}<ErrorBanner {error} />{/if}
                {#if product}
                  <form class="flex flex-wrap items-end gap-3" onsubmit={confirm}>
                    <Field label="Picked" hint={count < task.remaining ? `${qty(task.remaining - count)} short: the bin will be counted` : ""}>
                      <input class="input w-32" type="number" min="0" max={task.remaining} step="1" bind:value={count} />
                    </Field>
                    <button class="btn-primary" type="submit" disabled={busy}>{busy ? "Confirming…" : count < task.remaining ? "Confirm short pick" : "Confirm pick"}</button>
                  </form>
                {/if}
              {/if}
            </div>
          {/if}
        </section>
        <section class="card p-0 lg:col-span-2" aria-labelledby="h-path">
          <h2 id="h-path" class="px-5 pt-4 font-semibold">Pick path</h2>
          <ol class="mt-2 divide-y divide-slate-100 text-sm" data-testid="pick-list">
            {#each picks.data.items as t, i (t.id)}
              <li>
                <button class="flex w-full items-center gap-3 px-5 py-2 text-left hover:bg-slate-50 {task?.id === t.id ? 'bg-brand-50' : ''}" aria-current={task?.id === t.id ? "step" : undefined} onclick={() => (chosen = t.id)}>
                  <span class="w-5 text-xs text-slate-500">{i + 1}</span>
                  <span class="w-14 font-mono font-medium">{t.binCode}</span>
                  <span class="flex-1">{t.sku}{t.lotCode ? ` · ${t.lotCode}` : ""}<span class="block text-xs text-slate-500">{t.orderNumber}{t.expiry ? ` · exp ${date(t.expiry)}` : ""}</span></span>
                  <span class="num">{qty(t.remaining)}</span>
                </button>
              </li>
            {/each}
          </ol>
        </section>
      </div>
    {/if}
  {/if}
</RequireOrg>
