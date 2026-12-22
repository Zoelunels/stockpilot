<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, text = "", children }: { title: string; text?: string; children?: Snippet } = $props();
</script>

<div class="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center" data-testid="empty-state">
  <p class="font-medium text-slate-800">{title}</p>
  {#if text}<p class="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>{/if}
  {#if children}<div class="mt-4 flex justify-center gap-2">{@render children()}</div>{/if}
</div>
