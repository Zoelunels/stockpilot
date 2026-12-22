<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { ROLE_LABEL } from "#lib/permissions.ts";

  let name = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));

  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const o = await api.orgs.create({ name });
      await ctx.load(o.id);
      await goto("/home");
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function open(id: string) {
    await ctx.select(id);
    await goto("/home");
  }
</script>

<PageHeader title="Organizations" subtitle="An organization holds warehouses, products and the people who work in them. Members are added by an owner." />

<div class="grid gap-6 lg:grid-cols-2">
  <section class="card">
    <h2 class="mb-3 text-base font-semibold">Yours</h2>
    {#if ctx.list.length}
      <ul class="divide-y divide-slate-100" data-testid="org-list">
        {#each ctx.list as o (o.id)}
          <li class="flex items-center justify-between gap-3 py-2.5">
            <div>
              <p class="font-medium">{o.name}</p>
              <p class="text-xs text-slate-500">{ROLE_LABEL[o.role]}{o.demo ? " · synthetic demo data" : ""}</p>
            </div>
            {#if o.id === ctx.id}<span class="chip bg-brand-50 text-brand-800">Current</span>{:else}<button class="btn-secondary px-3 py-1" onclick={() => open(o.id)}>Open</button>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-sm text-slate-600">You are not a member of any organization yet. Create one, or ask an owner to add the email you signed up with.</p>
    {/if}
  </section>
  <form class="card space-y-3" onsubmit={create}>
    <h2 class="text-base font-semibold">Create an organization</h2>
    <p class="text-sm text-slate-600">You become its owner. Add a warehouse, products and members afterwards.</p>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <Field label="Name" error={fields.name}><input class="input" required maxlength="100" bind:value={name} /></Field>
    <button class="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
  </form>
</div>
