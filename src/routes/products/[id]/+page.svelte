<script lang="ts">
  import { page } from "$app/state";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { date, expiryText } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const product = new Resource(() => api.products.get(ctx.id, id));
  $effect(() => {
    if (ctx.id && id) void product.load();
  });
  let gtin = $state("");
  let uom = $state("CS");
  let packQty = $state(12);
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function run(fn: () => Promise<unknown>) {
    busy = true;
    error = null;
    try {
      await fn();
      await product.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  const add = (e: SubmitEvent) => {
    e.preventDefault();
    return run(async () => {
      await api.products.addBarcode(ctx.id, id, { gtin, uom, packQty });
      gtin = "";
    });
  };
</script>

<RequireOrg>
  {#if product.error}<ErrorBanner error={product.error} retry={() => product.load()} />
  {:else if !product.data}<Loading rows={4} />
  {:else}
    {@const p = product.data}
    <PageHeader title="{p.sku} · {p.name}" subtitle="Base unit {p.baseUom} · {p.expiryTracked ? 'lot and expiry tracked' : p.lotTracked ? 'lot tracked' : 'not lot tracked'}{p.active ? '' : ' · inactive'}">
      {#snippet actions()}
        {#if ctx.can("products.manage")}<button class="btn-secondary" disabled={busy} onclick={() => run(() => api.products.update(ctx.id, id, { active: !p.active }))}>{p.active ? "Deactivate" : "Activate"}</button>{/if}
      {/snippet}
    </PageHeader>
    {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    <div class="grid gap-5 lg:grid-cols-2">
      <section class="card p-0" aria-labelledby="h-codes">
        <h2 id="h-codes" class="px-5 pt-4 font-semibold">Barcodes</h2>
        <table class="mt-2 w-full text-sm" data-testid="barcodes">
          <thead class="bg-slate-50"><tr><th class="th">GTIN</th><th class="th">Pack</th><th class="th num">Base units</th><th class="th"></th></tr></thead>
          <tbody>
            {#each p.barcodes as b (b.gtin)}
              <tr><td class="td font-mono">{b.gtin}</td><td class="td">{b.uom}</td><td class="td num">{b.packQty}</td>
                <td class="td text-right">{#if ctx.can("products.manage")}<button class="btn-ghost px-2 py-1 text-xs text-red-700" disabled={busy} onclick={() => run(() => api.products.removeBarcode(ctx.id, id, b.gtin))}>Remove</button>{/if}</td></tr>
            {:else}<tr><td class="td text-slate-500" colspan="4">No barcodes: scans of the SKU text still work.</td></tr>
            {/each}
          </tbody>
        </table>
        {#if ctx.can("products.manage")}
          <form class="flex flex-wrap items-end gap-2 border-t border-slate-100 p-5" onsubmit={add}>
            <Field label="GTIN" error={fields.gtin}><input class="input w-44 font-mono" inputmode="numeric" required bind:value={gtin} /></Field>
            <Field label="Pack"><input class="input w-20" required bind:value={uom} /></Field>
            <Field label="Base units" error={fields.packQty}><input class="input w-24" type="number" min="1" step="1" required bind:value={packQty} /></Field>
            <button class="btn-primary" type="submit" disabled={busy}>Add barcode</button>
          </form>
        {/if}
      </section>
      <section class="card p-0" aria-labelledby="h-lots">
        <h2 id="h-lots" class="px-5 pt-4 font-semibold">Lots</h2>
        {#if !p.lotTracked}<p class="px-5 py-4 text-sm text-slate-500">This product is not lot tracked.</p>
        {:else}
          <table class="mt-2 w-full text-sm" data-testid="lots">
            <thead class="bg-slate-50"><tr><th class="th">Lot</th><th class="th">Expiry</th><th class="th"></th></tr></thead>
            <tbody>
              {#each p.lots as l (l.id)}
                <tr><td class="td font-mono">{l.code}</td><td class="td">{date(l.expiry)}</td><td class="td text-xs text-slate-500">{l.expiry ? expiryText(l.expiry, ctx.today) : ""}</td></tr>
              {:else}<tr><td class="td text-slate-500" colspan="3">No lots received yet.</td></tr>
              {/each}
            </tbody>
          </table>
        {/if}
        <p class="px-5 py-3 text-sm"><a class="text-brand-700 hover:underline" href="/stock">Where is it stored? →</a></p>
      </section>
    </div>
  {/if}
</RequireOrg>
