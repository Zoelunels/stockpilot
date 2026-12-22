<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import StatusChip from "#lib/components/StatusChip.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { dateTime } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  let all = $state(false);
  const counts = new Resource(() => api.control.counts(ctx.id, ctx.wh, { all: all ? "true" : undefined }));
  const bins = new Resource(() => api.warehouses.bins(ctx.id, ctx.wh));
  $effect(() => {
    void all;
    if (ctx.id && ctx.wh) void counts.load();
  });
  $effect(() => {
    if (ctx.id && ctx.wh && ctx.can("stock.adjust")) void bins.load();
  });
  let binId = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  async function plan(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.control.planCount(ctx.id, ctx.wh, binId);
      binId = "";
      await counts.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg warehouse>
  <PageHeader title="Cycle counts" subtitle="Blind counts: the counter never sees the expected quantity. A difference beyond tolerance needs a recount by someone else, then a supervisor who did not count approves it. The bin is frozen from start to decision." />
  {#if ctx.can("stock.adjust")}
    <form class="card mb-4 flex flex-wrap items-end gap-3" onsubmit={plan}>
      <label class="block"><span class="label">Plan a count of bin</span>
        <select class="input w-56" bind:value={binId} required>
          <option value="">Choose a bin</option>
          {#each (bins.data?.items ?? []).filter((b) => b.type === "storage" || b.type === "pick" || b.type === "quarantine") as b (b.id)}<option value={b.id}>{b.code}{b.frozen ? " (being counted)" : ""}</option>{/each}
        </select>
      </label>
      <button class="btn-primary" type="submit" disabled={busy || !binId}>Plan count</button>
      {#if error}<div class="w-full"><ErrorBanner {error} /></div>{/if}
    </form>
  {/if}
  <label class="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={all} /> Include posted and cancelled counts</label>
  {#if counts.error}<ErrorBanner error={counts.error} retry={() => counts.load()} />
  {:else if !counts.data}<Loading rows={4} />
  {:else if !counts.data.items.length}<EmptyState title="No counts" text="Counts are planned by supervisors, and automatically after a short pick." />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="counts">
        <thead class="bg-slate-50"><tr><th class="th">Bin</th><th class="th">Why</th><th class="th">Status</th><th class="th">Planned</th><th class="th"></th></tr></thead>
        <tbody>
          {#each counts.data.items as c (c.id)}
            <tr>
              <td class="td"><a class="font-mono font-medium text-brand-700 hover:underline" href="/counts/{c.id}">{c.binCode}</a></td>
              <td class="td">{c.reason === "short_pick" ? "Short pick" : "Cycle count"}</td>
              <td class="td"><StatusChip kind="count" status={c.status} /></td>
              <td class="td text-xs text-slate-500">{dateTime(c.createdAt, ctx.warehouse?.timeZone)}</td>
              <td class="td text-xs">{c.countedByMe ? "You counted this" : ""}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>
