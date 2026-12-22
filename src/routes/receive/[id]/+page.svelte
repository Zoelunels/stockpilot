<script lang="ts">
  import { page } from "$app/state";
  import { ApiError } from "#lib/api/client.ts";
  import { api, newKey, type Product, type Putaway, type Received } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import ScanInput from "#lib/components/ScanInput.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, expiryText, qty } from "#lib/format.ts";
  import { PUTAWAY_RULE } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const receipt = new Resource(() => api.inbound.receipt(ctx.id, id));
  $effect(() => {
    if (ctx.id && id) void receipt.load();
  });
  const active = $derived(receipt.data?.status === "open" || receipt.data?.status === "receiving");

  // Step 1: a product scan, resolved by the API (GS1 lot, expiry and pack count; the case barcode multiplies out).
  interface Pending {
    product: Product;
    qty: number;
    lot: string;
    expiry: string;
    lotExpiry: string | null;
    damaged: boolean;
  }
  let pending = $state<Pending | null>(null);
  let busy = $state(false);
  let error = $state<unknown>(null);
  // One key per receive command; kept when the response was lost (network), so a retry replays instead of doubling.
  let key = $state(newKey());
  let last = $state<Received | null>(null);
  // Step 2: put the received stock away.
  let putaway = $state<{ from: Received; suggestion: Putaway | null } | null>(null);

  async function onscan(code: string) {
    busy = true;
    error = null;
    try {
      const s = await api.warehouses.scan(ctx.id, ctx.wh, code);
      if (s.kind === "bin") {
        if (putaway) await putAway(s.bin.id);
        else error = new ApiError(422, "SCAN_ORDER", `That is bin ${s.bin.code}. Scan a product from the delivery first.`);
        return;
      }
      if (!receipt.data?.lines.some((l) => l.productId === s.product.id)) {
        error = new ApiError(422, "NOT_ON_RECEIPT", `${s.product.sku} is not on this receipt.`, { rule: "RCV-LINE" });
        return;
      }
      putaway = null;
      pending = {
        product: s.product,
        qty: s.qty,
        lot: s.lot ?? "",
        expiry: s.expiry ?? s.lotExpiry ?? "",
        lotExpiry: s.lotExpiry,
        damaged: false,
      };
      key = newKey();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  async function confirm(e: SubmitEvent) {
    e.preventDefault();
    if (!pending) return;
    busy = true;
    error = null;
    try {
      const r = await api.inbound.receive(ctx.id, id, key, {
        productId: pending.product.id,
        qty: pending.qty,
        lot: pending.product.lotTracked ? pending.lot || null : null,
        expiry: pending.product.expiryTracked ? pending.expiry || null : null,
        damaged: pending.damaged,
      });
      last = r;
      pending = null;
      key = newKey();
      putaway = r.damaged ? null : { from: r, suggestion: null };
      if (putaway) {
        putaway.suggestion = await api.inbound
          .putaway(ctx.id, ctx.wh, { productId: r.productId, lotId: r.lotId, qty: r.qty })
          .catch(() => null);
      }
      await receipt.load({ keepData: true });
    } catch (err) {
      error = err;
      if (!(err instanceof ApiError && err.code === "NETWORK")) key = newKey();
    } finally {
      busy = false;
    }
  }

  let moveKey = $state(newKey());
  async function putAway(toBinId: string) {
    if (!putaway) return;
    const from = putaway.from;
    try {
      const m = await api.inbound.move(ctx.id, ctx.wh, moveKey, {
        fromBinId: from.binId,
        toBinId,
        productId: from.productId,
        lotId: from.lotId,
        qty: from.qty,
      });
      moveKey = newKey();
      putaway = null;
      last = null;
      moved = `${qty(m.qty)} moved ${m.fromCode} → ${m.toCode}`;
    } catch (err) {
      error = err;
      if (!(err instanceof ApiError && err.code === "NETWORK")) moveKey = newKey();
    }
  }
  let moved = $state("");

  async function close() {
    busy = true;
    error = null;
    try {
      await api.inbound.close(ctx.id, id);
      await receipt.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  const productName = (pid: string) => receipt.data?.lines.find((l) => l.productId === pid)?.sku ?? "";
</script>

<RequireOrg warehouse>
  {#if receipt.error}<ErrorBanner error={receipt.error} retry={() => receipt.load()} />
  {:else if !receipt.data}<Loading rows={5} />
  {:else}
    {@const r = receipt.data}
    <PageHeader title="Receipt {r.number}" subtitle="{r.supplier} · expected {date(r.expectedDate)}">
      {#snippet actions()}
        <StatusChip kind="receipt" status={r.status} />
        {#if r.status === "receiving" && ctx.can("receipts.manage")}<button class="btn-secondary" disabled={busy} onclick={close}>Close receipt</button>{/if}
      {/snippet}
    </PageHeader>

    <div class="grid gap-5 lg:grid-cols-5">
      <section class="space-y-4 lg:col-span-3" aria-label="Scan">
        {#if active && ctx.can("stock.operate")}
          <div class="card space-y-4">
            <ScanInput
              label={putaway ? "Scan the bin you put it in" : "Scan a product barcode"}
              hint={putaway ? "Or scan another product to keep receiving." : "Each, case or GS1 label: lot, expiry and count are read from the barcode."}
              {busy}
              {onscan}
            />
            {#if error}<ErrorBanner {error} />{/if}

            {#if pending}
              {@const p = pending}
              <form class="space-y-3 rounded-lg border border-brand-100 bg-brand-50 p-4" onsubmit={confirm} data-testid="receive-confirm">
                <p class="font-medium">{p.product.sku} · {p.product.name}</p>
                <div class="grid gap-3 sm:grid-cols-3">
                  <Field label="Quantity ({p.product.baseUom})"><input class="input" type="number" min="1" step="1" bind:value={p.qty} required /></Field>
                  {#if p.product.lotTracked}
                    <Field label="Lot"><input class="input font-mono" bind:value={p.lot} required /></Field>
                  {/if}
                  {#if p.product.expiryTracked}
                    <Field label="Expiry" hint={p.lotExpiry ? `This lot is recorded with ${date(p.lotExpiry)}` : expiryText(p.expiry || null, ctx.today)}>
                      <input class="input" type="date" bind:value={p.expiry} required />
                    </Field>
                  {/if}
                </div>
                <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={p.damaged} /> Damaged: receive into quarantine</label>
                <div class="flex gap-2">
                  <button class="btn-primary" type="submit" disabled={busy}>{busy ? "Receiving…" : `Receive ${qty(p.qty)}`}</button>
                  <button class="btn-ghost" type="button" onclick={() => (pending = null)}>Discard scan</button>
                </div>
              </form>
            {/if}

            {#if last}
              <p class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status" data-testid="received">
                ✓ Received {qty(last.qty)} {productName(last.productId)}{last.lot ? ` lot ${last.lot}` : ""} into <span class="font-mono">{last.binCode}</span>.
                Line {qty(last.lineReceived)} of {qty(last.lineExpected)}.
              </p>
            {/if}
            {#if putaway}
              <div class="rounded-lg border border-slate-200 p-3 text-sm" data-testid="putaway">
                {#if putaway.suggestion?.binCode}
                  <p>Put away to <span class="font-mono text-base font-semibold">{putaway.suggestion.binCode}</span> <span class="text-slate-500">— {PUTAWAY_RULE[putaway.suggestion.rule] ?? putaway.suggestion.rule}</span></p>
                {:else}
                  <p>{PUTAWAY_RULE["PUT-NONE"]}</p>
                {/if}
                <div class="mt-2 flex gap-2">
                  {#if putaway.suggestion?.binId}<button class="btn-secondary" onclick={() => putAway(putaway!.suggestion!.binId!)}>Put away to {putaway.suggestion.binCode}</button>{/if}
                  <button class="btn-ghost" onclick={() => (putaway = null)}>Leave in {putaway.from.binCode}</button>
                </div>
              </div>
            {/if}
            {#if moved}<p class="text-sm text-emerald-800" role="status">✓ {moved}</p>{/if}
          </div>
        {:else if !active}
          <p class="card text-sm text-slate-600">This receipt is {r.status}. Nothing more can be received on it.</p>
        {/if}
      </section>

      <section class="card p-0 lg:col-span-2" aria-labelledby="h-lines">
        <h2 id="h-lines" class="px-5 pt-4 font-semibold">Lines</h2>
        <table class="mt-2 w-full text-sm" data-testid="receipt-lines">
          <thead class="bg-slate-50"><tr><th class="th">Product</th><th class="th num">Expected</th><th class="th num">Received</th><th class="th num">Damaged</th></tr></thead>
          <tbody>
            {#each r.lines as l (l.id)}
              {@const diff = l.received - l.expected}
              <tr data-sku={l.sku}>
                <td class="td"><span class="font-medium">{l.sku}</span><span class="block text-xs text-slate-500">{l.name}</span></td>
                <td class="td num">{qty(l.expected)}</td>
                <td class="td num">{qty(l.received)}{#if r.status === "closed" && diff !== 0}<span class="block text-xs {diff < 0 ? 'text-red-700' : 'text-amber-800'}">{diff < 0 ? `${qty(-diff)} short` : `${qty(diff)} over`}</span>{/if}</td>
                <td class="td num">{l.damaged ? qty(l.damaged) : "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="px-5 py-3 text-xs text-slate-500">Up to {ctx.org?.receiveTolerancePct}% over the expected quantity is accepted (rule <a class="underline" href="/rules#RCV-OVER">RCV-OVER</a>).</p>
      </section>
    </div>
  {/if}
</RequireOrg>
