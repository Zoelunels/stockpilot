<script lang="ts">
  import { api, type Movement } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { dateTime, qty } from "#lib/format.ts";
  import { MOVEMENT_KIND } from "#lib/labels.ts";

  let items = $state<Movement[]>([]);
  let next = $state<number | null>(null);
  let loading = $state(false);
  let error = $state<unknown>(null);
  async function load(more = false) {
    loading = true;
    error = null;
    try {
      const r = await api.stock.ledger(ctx.id, ctx.wh, { before: more ? (next ?? undefined) : undefined, limit: 50 });
      items = more ? [...items, ...r.items] : r.items;
      next = r.nextBefore;
    } catch (err) {
      error = err;
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    if (ctx.id && ctx.wh) void load();
  });
  const REF: Record<string, string> = { receipt: "/receive/", order: "/orders/", count: "/counts/" };
</script>

<RequireOrg warehouse>
  <PageHeader title="Ledger" subtitle="Every stock movement in this warehouse, newest first. Rows are only ever added: a mistake is corrected by a new adjustment, never by editing history." />
  {#if error}<ErrorBanner {error} retry={() => load()} />
  {:else if loading && !items.length}<Loading rows={8} />
  {:else if !items.length}<EmptyState title="No movements yet" />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="ledger">
        <thead class="bg-slate-50"><tr><th class="th">When</th><th class="th">What</th><th class="th">Product</th><th class="th">From → to</th><th class="th num">Qty</th><th class="th">Who</th></tr></thead>
        <tbody>
          {#each items as mv (mv.id)}
            <tr class="align-top" data-kind={mv.kind}>
              <td class="td text-xs whitespace-nowrap text-slate-500">{dateTime(mv.at, ctx.warehouse?.timeZone)}</td>
              <td class="td">{MOVEMENT_KIND[mv.kind]}{#if mv.reason}<span class="block text-xs text-slate-500">{mv.reason}{mv.note ? `: ${mv.note}` : ""}</span>{/if}
                {#if mv.refType && mv.refId && REF[mv.refType]}<a class="block text-xs text-brand-700 hover:underline" href="{REF[mv.refType]}{mv.refId}">open {mv.refType}</a>{/if}</td>
              <td class="td">{mv.sku}{#if mv.lotCode}<span class="block text-xs text-slate-500">lot {mv.lotCode}</span>{/if}</td>
              <td class="td font-mono text-xs">{mv.fromCode ?? "in"} → {mv.toCode ?? "out"}</td>
              <td class="td num">{qty(mv.qty)}</td>
              <td class="td">{mv.actorName}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if next}<button class="btn-secondary mt-3" disabled={loading} onclick={() => load(true)}>{loading ? "Loading…" : "Older movements"}</button>{/if}
  {/if}
</RequireOrg>
