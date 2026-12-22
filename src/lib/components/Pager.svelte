<script lang="ts">
  let {
    offset,
    limit,
    count,
    total,
    onchange,
  }: { offset: number; limit: number; count: number; total?: number; onchange: (offset: number) => void } = $props();
  const hasNext = $derived(total !== undefined ? offset + count < total : count === limit);
</script>

{#if offset > 0 || hasNext}
  <nav class="mt-3 flex items-center justify-between text-sm text-slate-600" aria-label="Pagination">
    <span>
      {offset + 1}–{offset + count}{#if total !== undefined}{" "}of {total}{/if}
    </span>
    <span class="flex gap-2">
      <button class="btn-secondary px-3 py-1" disabled={offset === 0} onclick={() => onchange(Math.max(0, offset - limit))}>Previous</button>
      <button class="btn-secondary px-3 py-1" disabled={!hasNext} onclick={() => onchange(offset + limit)}>Next</button>
    </span>
  </nav>
{/if}
