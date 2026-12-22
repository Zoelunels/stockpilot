<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import type { AuditEvent } from "#lib/api/schemas.ts";
  import Denied from "#lib/components/Denied.svelte";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { dateTime } from "#lib/format.ts";
  import { AUDIT_ACTION } from "#lib/labels.ts";

  const FILTERS = [
    ["", "Everything"],
    ["stock", "Adjustments"],
    ["count", "Counts"],
    ["hold", "Holds"],
    ["order", "Orders"],
    ["receipt", "Receipts"],
    ["product", "Products"],
    ["member", "Members"],
    ["warehouse", "Warehouses"],
  ] as const;
  let action = $state("");
  let items = $state<AuditEvent[]>([]);
  let next = $state<number | null>(null);
  let loading = $state(false);
  let error = $state<unknown>(null);
  async function load(more = false) {
    loading = true;
    error = null;
    try {
      const page = await api.orgs.audit(ctx.id, { action: action || undefined, before: more ? (next ?? undefined) : undefined, limit: 50 });
      items = more ? [...items, ...page.items] : page.items;
      next = page.nextBefore ?? null;
    } catch (err) {
      error = err;
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    void action;
    if (ctx.id && ctx.can("audit.read")) void load();
  });
  const meta = (m: unknown) =>
    Object.entries(m && typeof m === "object" ? (m as Record<string, unknown>) : {})
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : JSON.stringify(v)}`)
      .join(" · ");
</script>

<RequireOrg>
  <PageHeader title="Audit log" subtitle="Append-only, every warehouse: documents, adjustments, holds, count decisions, members and settings. Stock movements themselves are in each warehouse's ledger." />
  {#if !ctx.can("audit.read")}<Denied what="read the audit log" />
  {:else}
    <label class="mb-3 block text-sm"><span class="label">Show</span>
      <select class="input w-60" aria-label="Show" bind:value={action}>{#each FILTERS as [v, l] (v)}<option value={v}>{l}</option>{/each}</select>
    </label>
    {#if error}<ErrorBanner {error} retry={() => load()} />
    {:else if loading && !items.length}<Loading rows={6} />
    {:else if !items.length}<EmptyState title="No events" />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="audit">
          <thead class="bg-slate-50"><tr><th class="th">When</th><th class="th">Who</th><th class="th">What</th><th class="th">Details</th></tr></thead>
          <tbody>
            {#each items as e (e.id)}
              <tr class="border-t border-slate-100 align-top" data-action={e.action}>
                <td class="td text-xs whitespace-nowrap text-slate-500">{dateTime(e.createdAt, ctx.org?.timeZone)}</td>
                <td class="td">{e.actorName ?? "—"}</td>
                <td class="td">{AUDIT_ACTION[e.action] ?? e.action}<span class="block font-mono text-xs text-slate-500">{e.action}</span></td>
                <td class="td max-w-xl text-xs break-all text-slate-600">{meta(e.metadata)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if next}<button class="btn-secondary mt-3" disabled={loading} onclick={() => load(true)}>{loading ? "Loading…" : "Older events"}</button>{/if}
    {/if}
  {/if}
</RequireOrg>
