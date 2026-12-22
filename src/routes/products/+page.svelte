<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Pager from "#lib/components/Pager.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const LIMIT = 50;
  let search = $state("");
  let offset = $state(0);
  const products = new Resource(() => api.products.list(ctx.id, { search: search || undefined, limit: LIMIT, offset }));
  $effect(() => {
    void search;
    void offset;
    if (ctx.id) void products.load({ keepData: true });
  });

  let open = $state(false);
  let sku = $state("");
  let name = $state("");
  let baseUom = $state("EA");
  let lotTracked = $state(false);
  let expiryTracked = $state(false);
  let gtin = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  $effect(() => {
    if (expiryTracked) lotTracked = true;
  });
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const p = await api.products.create(ctx.id, {
        sku,
        name,
        baseUom,
        lotTracked,
        expiryTracked,
        barcodes: gtin ? [{ gtin, uom: baseUom, packQty: 1 }] : [],
      });
      open = false;
      await goto(`/products/${p.id}`);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg>
  <PageHeader title="Products" subtitle="Shared by every warehouse. Quantities are whole base units; a case barcode counts as its pack size.">
    {#snippet actions()}
      {#if ctx.can("products.manage")}<button class="btn-primary" onclick={() => { error = null; sku = ""; name = ""; gtin = ""; open = true; }}>New product</button>{/if}
    {/snippet}
  </PageHeader>
  <label class="mb-3 block text-sm"><span class="label">Search SKU or name</span><input class="input w-72" type="search" bind:value={search} oninput={() => (offset = 0)} /></label>
  {#if products.error}<ErrorBanner error={products.error} retry={() => products.load()} />
  {:else if !products.data}<Loading rows={5} />
  {:else if !products.data.items.length}<EmptyState title="No products" />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="products">
        <thead class="bg-slate-50"><tr><th class="th">SKU</th><th class="th">Name</th><th class="th">Unit</th><th class="th">Tracking</th><th class="th"></th></tr></thead>
        <tbody>
          {#each products.data.items as p (p.id)}
            <tr>
              <td class="td"><a class="font-mono font-medium text-brand-700 hover:underline" href="/products/{p.id}">{p.sku}</a></td>
              <td class="td">{p.name}</td><td class="td">{p.baseUom}</td>
              <td class="td">{p.expiryTracked ? "Lot and expiry" : p.lotTracked ? "Lot" : "—"}</td>
              <td class="td text-xs text-slate-500">{p.active ? "" : "Inactive"}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <Pager {offset} limit={LIMIT} count={products.data.items.length} total={products.data.total} onchange={(o) => (offset = o)} />
  {/if}
</RequireOrg>

<Modal bind:open title="New product">
  <form class="space-y-3" id="product-form" onsubmit={create}>
    <div class="grid gap-3 sm:grid-cols-2">
      <Field label="SKU" error={fields.sku}><input class="input font-mono" required bind:value={sku} /></Field>
      <Field label="Base unit" error={fields.baseUom}><input class="input" required bind:value={baseUom} /></Field>
    </div>
    <Field label="Name" error={fields.name}><input class="input" required bind:value={name} /></Field>
    <Field label="Unit barcode (GTIN, optional)" error={fields["barcodes.0.gtin"]} hint="8, 12, 13 or 14 digits with a valid check digit."><input class="input font-mono" inputmode="numeric" bind:value={gtin} /></Field>
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={lotTracked} disabled={expiryTracked} /> Track lots</label>
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={expiryTracked} /> Track expiry (FEFO allocation; implies lots)</label>
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="product-form" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
  {/snippet}
</Modal>
