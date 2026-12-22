<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { qty } from "#lib/format.ts";
  import { BIN_TYPE } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const data = new Resource(async () => {
    const [warehouse, bins] = await Promise.all([api.warehouses.get(ctx.id, ctx.wh), api.warehouses.bins(ctx.id, ctx.wh)]);
    return { warehouse, bins: bins.items };
  });
  $effect(() => {
    if (ctx.id && ctx.wh) void data.load();
  });
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function run(fn: () => Promise<unknown>) {
    busy = true;
    error = null;
    try {
      await fn();
      return true;
    } catch (err) {
      error = err;
      return false;
    } finally {
      busy = false;
    }
  }
  // New warehouse
  let whCode = $state("");
  let whName = $state("");
  let whTz = $state("Asia/Jakarta");
  async function createWarehouse(e: SubmitEvent) {
    e.preventDefault();
    if (await run(async () => {
      const w = await api.warehouses.create(ctx.id, { code: whCode, name: whName, timeZone: whTz });
      await ctx.refresh();
      ctx.selectWarehouse(w.id);
    })) {
      whCode = "";
      whName = "";
      await data.load();
    }
  }
  // New zone and bin
  let zoneCode = $state("");
  let zoneName = $state("");
  let binZone = $state("");
  let binCode = $state("");
  let binType = $state<"storage" | "pick" | "quarantine">("storage");
  let pickSeq = $state(100);
  async function createZone(e: SubmitEvent) {
    e.preventDefault();
    if (await run(() => api.warehouses.createZone(ctx.id, ctx.wh, { code: zoneCode, name: zoneName }))) {
      zoneCode = "";
      zoneName = "";
      await data.load({ keepData: true });
    }
  }
  async function createBin(e: SubmitEvent) {
    e.preventDefault();
    if (await run(() => api.warehouses.createBin(ctx.id, ctx.wh, { zoneId: binZone, code: binCode, type: binType, pickSeq }))) {
      binCode = "";
      pickSeq += 10;
      await data.load({ keepData: true });
    }
  }
  // Tolerances (organization-wide)
  let tol = $state({ receiveTolerancePct: 0, countToleranceUnits: 0, countTolerancePct: 0 });
  $effect(() => {
    if (ctx.org) tol = { receiveTolerancePct: ctx.org.receiveTolerancePct, countToleranceUnits: ctx.org.countToleranceUnits, countTolerancePct: ctx.org.countTolerancePct };
  });
  let saved = $state(false);
  async function saveTolerances(e: SubmitEvent) {
    e.preventDefault();
    saved = false;
    if (await run(() => api.orgs.settings(ctx.id, tol))) {
      saved = true;
      await ctx.refresh();
    }
  }
</script>

<RequireOrg>
  <PageHeader title="Warehouse" subtitle="Zones, bins and the pick path. Every warehouse has a receiving dock, a staging area and a quarantine bin from the start." />
  {#if error}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
  {#if ctx.warehouse}
    {#if data.error}<ErrorBanner error={data.error} retry={() => data.load()} />
    {:else if !data.data}<Loading rows={5} />
    {:else}
      {@const w = data.data.warehouse}
      <section class="card mb-5" aria-labelledby="h-wh">
        <h2 id="h-wh" class="font-semibold">{w.code} · {w.name}</h2>
        <p class="text-sm text-slate-600">Time zone {w.timeZone} (dates, the day's end for stock as of a date, expiry checks). Zones: {w.zones.map((z) => z.code).join(", ")}.</p>
      </section>
      <div class="grid gap-5 lg:grid-cols-3">
        <section class="card overflow-x-auto p-0 lg:col-span-2" aria-labelledby="h-bins">
          <h2 id="h-bins" class="px-5 pt-4 font-semibold">Bins <span class="text-sm font-normal text-slate-500">in pick-path order</span></h2>
          <table class="mt-2 w-full text-sm" data-testid="bins">
            <thead class="bg-slate-50"><tr><th class="th">Bin</th><th class="th">Zone</th><th class="th">Type</th><th class="th num">Path</th><th class="th num">On hand</th><th class="th">State</th></tr></thead>
            <tbody>
              {#each data.data.bins as b (b.id)}
                <tr><td class="td font-mono font-medium">{b.code}</td><td class="td">{b.zoneCode}</td><td class="td">{BIN_TYPE[b.type]}</td><td class="td num">{b.pickSeq}</td><td class="td num">{qty(b.onHand)}</td>
                  <td class="td text-xs">{[b.frozen ? "frozen (count)" : "", b.held ? "on hold" : ""].filter(Boolean).join(", ")}</td></tr>
              {/each}
            </tbody>
          </table>
        </section>
        {#if ctx.can("warehouses.manage")}
          <div class="space-y-5">
            <form class="card space-y-3" onsubmit={createBin} aria-labelledby="h-newbin">
              <h2 id="h-newbin" class="font-semibold">New bin</h2>
              <Field label="Zone"><select class="input" bind:value={binZone} required><option value="">Choose</option>{#each w.zones as z (z.id)}<option value={z.id}>{z.code} · {z.name}</option>{/each}</select></Field>
              <Field label="Code" error={fields.code}><input class="input font-mono" required bind:value={binCode} placeholder="A-07" /></Field>
              <Field label="Type"><select class="input" bind:value={binType}><option value="storage">Storage</option><option value="pick">Pick face</option><option value="quarantine">Quarantine</option></select></Field>
              <Field label="Pick-path position"><input class="input" type="number" min="0" step="1" bind:value={pickSeq} /></Field>
              <button class="btn-primary" type="submit" disabled={busy}>Add bin</button>
            </form>
            <form class="card space-y-3" onsubmit={createZone} aria-labelledby="h-newzone">
              <h2 id="h-newzone" class="font-semibold">New zone</h2>
              <Field label="Code"><input class="input font-mono" required bind:value={zoneCode} /></Field>
              <Field label="Name"><input class="input" required bind:value={zoneName} /></Field>
              <button class="btn-secondary" type="submit" disabled={busy}>Add zone</button>
            </form>
          </div>
        {/if}
      </div>
    {/if}
  {/if}

  {#if ctx.can("warehouses.manage") || ctx.can("org.manage")}
    <div class="mt-6 grid gap-5 lg:grid-cols-2">
      {#if ctx.can("warehouses.manage")}
        <form class="card space-y-3" onsubmit={createWarehouse} aria-labelledby="h-newwh">
          <h2 id="h-newwh" class="font-semibold">New warehouse</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <Field label="Code"><input class="input font-mono" required bind:value={whCode} placeholder="MDN1" /></Field>
            <Field label="Time zone"><input class="input" required bind:value={whTz} /></Field>
          </div>
          <Field label="Name"><input class="input" required bind:value={whName} /></Field>
          <button class="btn-primary" type="submit" disabled={busy}>Create warehouse</button>
        </form>
      {/if}
      {#if ctx.can("org.manage")}
        <form class="card space-y-3" onsubmit={saveTolerances} aria-labelledby="h-tol">
          <h2 id="h-tol" class="font-semibold">Tolerances <span class="text-sm font-normal text-slate-500">(every warehouse)</span></h2>
          <Field label="Over-receipt accepted (%)"><input class="input w-28" type="number" min="0" max="100" bind:value={tol.receiveTolerancePct} /></Field>
          <Field label="Count difference without recount: units"><input class="input w-28" type="number" min="0" max="1000" bind:value={tol.countToleranceUnits} /></Field>
          <Field label="…or percent of the system quantity"><input class="input w-28" type="number" min="0" max="100" bind:value={tol.countTolerancePct} /></Field>
          <button class="btn-primary" type="submit" disabled={busy}>Save</button>
          {#if saved}<p class="text-sm text-emerald-800" role="status">✓ Saved</p>{/if}
        </form>
      {/if}
    </div>
  {/if}
</RequireOrg>
