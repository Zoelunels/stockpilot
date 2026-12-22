<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import { Resource } from "#lib/resource.svelte.ts";

  const rules = new Resource(() => api.meta.rules());
  $effect(() => {
    void rules.load();
  });
  const AREA: Record<string, string> = {
    scanning: "Scanning and units",
    receiving: "Receiving",
    putaway: "Put-away suggestions",
    allocation: "Allocation",
    picking: "Picking",
    shipping: "Packing and shipping",
    stock: "Stock ledger, moves, adjustments and holds",
    counts: "Cycle counts",
    replenishment: "Replenishment",
    lifecycle: "Status changes",
    access: "Access",
  };
  const areas = $derived([...new Set((rules.data?.items ?? []).map((r) => r.area))]);
</script>

<PageHeader title="Rule catalogue" subtitle="Every business rule the API enforces, with how it is verified: golden cases run the stock engine on hand-computed inputs and outputs; integration tests run against PostgreSQL (locks, constraints, concurrency, permissions)." />
{#if rules.error}<ErrorBanner error={rules.error} retry={() => rules.load()} />
{:else if !rules.data}<Loading rows={8} />
{:else}
  {#each areas as area (area)}
    <h2 class="mt-6 mb-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">{AREA[area] ?? area}</h2>
    <div class="space-y-2">
      {#each rules.data.items.filter((r) => r.area === area) as r (r.id)}
        <article id={r.id} class="card scroll-mt-20 target:ring-2 target:ring-brand-500" data-testid="rule">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="font-medium"><code class="mr-2 rounded bg-slate-100 px-1.5 text-xs">{r.id}</code>{r.title}</h3>
            <span class="chip {r.verifiedBy === 'golden' ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-700'}">{r.verifiedBy === "golden" ? "Golden cases" : "Integration test"}</span>
          </div>
          <p class="mt-1 text-sm text-slate-700">{r.rule}</p>
          {#if r.example}<p class="mt-1 text-xs text-slate-500">Example: {r.example}</p>{/if}
        </article>
      {/each}
    </div>
  {/each}
{/if}
