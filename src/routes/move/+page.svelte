<script lang="ts">
  import { ApiError } from "#lib/api/client.ts";
  import { api, type Balance, newKey } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import ScanInput from "#lib/components/ScanInput.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, qty } from "#lib/format.ts";
  import { BIN_TYPE } from "#lib/labels.ts";

  // Scan the source bin → choose the row (product and lot) → scan the destination bin → confirm the quantity.
  let from = $state<{ id: string; code: string } | null>(null);
  let rows = $state<Balance[]>([]);
  let row = $state<Balance | null>(null);
  let to = $state<{ id: string; code: string } | null>(null);
  let count = $state(1);
  let busy = $state(false);
  let error = $state<unknown>(null);
  let key = $state(newKey());
  let done = $state("");

  function reset() {
    from = null;
    rows = [];
    row = null;
    to = null;
    key = newKey();
  }
  async function onscan(code: string) {
    busy = true;
    error = null;
    done = "";
    try {
      const s = await api.warehouses.scan(ctx.id, ctx.wh, code);
      if (s.kind === "product") {
        if (!from) throw new ApiError(422, "SCAN_ORDER", "Scan the bin you take stock from first.");
        const match = rows.filter((r) => r.productId === s.product.id && (!s.lot || r.lotCode === s.lot));
        if (!match.length) throw new ApiError(422, "NOT_IN_BIN", `${s.product.sku}${s.lot ? ` lot ${s.lot}` : ""} is not in ${from.code}.`);
        row = match[0]!;
        count = Math.min(row.available, s.qty);
        return;
      }
      if (!from) {
        from = { id: s.bin.id, code: s.bin.code };
        rows = (await api.stock.balances(ctx.id, ctx.wh, { binId: s.bin.id })).items.filter((r) => r.onHand > 0);
        if (rows.length === 1) {
          row = rows[0]!;
          count = row.available;
        }
      } else if (row) {
        to = { id: s.bin.id, code: s.bin.code };
      } else {
        throw new ApiError(422, "SCAN_ORDER", "Choose or scan what to move first.");
      }
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function confirm(e: SubmitEvent) {
    e.preventDefault();
    if (!from || !row || !to) return;
    busy = true;
    error = null;
    try {
      const m = await api.inbound.move(ctx.id, ctx.wh, key, { fromBinId: from.id, toBinId: to.id, productId: row.productId, lotId: row.lotId, qty: count });
      done = `Moved ${qty(m.qty)} ${row.sku} ${m.fromCode} → ${m.toCode}`;
      reset();
    } catch (err) {
      error = err;
      if (!(err instanceof ApiError && err.code === "NETWORK")) key = newKey();
    } finally {
      busy = false;
    }
  }
  const prompt = $derived(!from ? "Scan the bin to take stock from" : !row ? "Scan the product, or choose it below" : !to ? "Scan the destination bin" : "Scan again to change the destination");
</script>

<RequireOrg warehouse>
  <PageHeader title="Move stock" subtitle="Bin to bin within this warehouse. Reserved stock stays for its pick task; frozen bins (being counted) and the receiving and staging bins have their own rules." />
  <div class="card max-w-2xl space-y-4">
    {#if ctx.can("stock.operate")}
      <ScanInput label={prompt} {busy} {onscan} />
      {#if error}<ErrorBanner {error} />{/if}
      {#if done}<p class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status" data-testid="moved">✓ {done}</p>{/if}
      {#if from}
        <p class="text-sm">From <span class="font-mono font-semibold">{from.code}</span>{#if to} to <span class="font-mono font-semibold">{to.code}</span>{/if} <button class="btn-ghost ml-2 px-2 py-0.5 text-xs" onclick={reset}>Start over</button></p>
        {#if !rows.length}<p class="text-sm text-slate-500">That bin is empty.</p>
        {:else}
          <table class="w-full text-sm" data-testid="move-rows">
            <thead class="bg-slate-50"><tr><th class="th"></th><th class="th">Product</th><th class="th">Lot</th><th class="th num">On hand</th><th class="th num">Free to move</th></tr></thead>
            <tbody>
              {#each rows as r (`${r.productId}:${r.lotId}`)}
                <tr class={row === r ? "bg-brand-50" : ""}>
                  <td class="td"><input type="radio" name="row" aria-label="Move {r.sku} {r.lotCode ?? ''}" checked={row === r} onchange={() => { row = r; count = r.available; }} /></td>
                  <td class="td">{r.sku}<span class="block text-xs text-slate-500">{BIN_TYPE[r.binType]}{r.held ? " · on hold" : ""}</span></td>
                  <td class="td">{r.lotCode ?? "—"}{#if r.expiry}<span class="block text-xs text-slate-500">exp {date(r.expiry)}</span>{/if}</td>
                  <td class="td num">{qty(r.onHand)}</td><td class="td num">{qty(r.available)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      {/if}
      {#if from && row && to}
        <form class="flex items-end gap-3" onsubmit={confirm}>
          <Field label="Quantity"><input class="input w-32" type="number" min="1" max={row.available} step="1" bind:value={count} /></Field>
          <button class="btn-primary" type="submit" disabled={busy}>{busy ? "Moving…" : `Move ${qty(count)} to ${to.code}`}</button>
        </form>
      {/if}
    {:else}
      <p class="text-sm text-slate-600">Your role cannot move stock.</p>
    {/if}
  </div>
</RequireOrg>
