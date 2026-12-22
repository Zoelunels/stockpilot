<script lang="ts">
  let { rows = 3, label = "Loading" }: { rows?: number; label?: string } = $props();
</script>

<div aria-busy="true" aria-live="polite" class="space-y-2" data-testid="loading">
  <span class="sr-only">{label}…</span>
  {#each Array.from({ length: rows }) as _, i (i)}
    <div class="h-10 animate-pulse rounded-lg bg-slate-200/70"></div>
  {/each}
</div>
