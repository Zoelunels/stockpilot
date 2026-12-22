<script lang="ts">
  import type { Snippet } from "svelte";
  import Loading from "#lib/components/Loading.svelte";
  import { ctx } from "#lib/context.svelte.ts";

  /** `warehouse`: the page works in the selected warehouse, so it needs one. */
  let { children, warehouse = false }: { children: Snippet; warehouse?: boolean } = $props();
</script>

{#if ctx.org && (!warehouse || ctx.warehouse)}
  {@render children()}
{:else if ctx.org}
  <div class="card mx-auto max-w-lg text-center" data-testid="no-warehouse">
    <h1 class="text-xl font-semibold">No warehouse to work in</h1>
    <p class="mt-1 mb-4 text-sm text-slate-600">
      {ctx.can("warehouses.manage") ? "Create the first warehouse to start." : "Ask an owner to assign you to a warehouse."}
    </p>
    {#if ctx.can("warehouses.manage")}<a class="btn-primary" href="/warehouse">Set up a warehouse</a>{/if}
  </div>
{:else if ctx.loaded}
  <div class="card mx-auto max-w-lg text-center" data-testid="no-org">
    <h1 class="text-xl font-semibold">You are not in an organization yet</h1>
    <p class="mt-1 mb-4 text-sm text-slate-600">Create one, or ask an owner to add your account.</p>
    <a class="btn-primary" href="/orgs">Create an organization</a>
  </div>
{:else}
  <Loading rows={4} label="Loading your organizations" />
{/if}
