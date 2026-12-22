<script lang="ts">
  let { label, value, hint = "", tone = "" }: { label: string; value: string | number; hint?: string; tone?: "" | "warn" | "bad" } = $props();
</script>

<div class="card" data-testid="kpi-{label.toLowerCase().replaceAll(' ', '-')}">
  <p class="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
  <p class="mt-1 text-2xl font-semibold tabular-nums {tone === 'bad' ? 'text-red-700' : tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}">{value}</p>
  {#if hint}<p class="mt-0.5 text-xs text-slate-500">{hint}</p>{/if}
</div>
