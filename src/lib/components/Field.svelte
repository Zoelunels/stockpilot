<script lang="ts">
  import type { Snippet } from "svelte";

  let { label, error = "", hint = "", children }: { label: string; error?: string; hint?: string; children: Snippet } = $props();
</script>

<label class="block">
  <span class="label">{label}</span>
  {@render children()}
  {#if error}<span class="text-xs text-red-700">{error}</span>{:else if hint}<span class="text-xs text-slate-500">{hint}</span>{/if}
</label>
