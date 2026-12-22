<script lang="ts">
  let { what }: { what: string } = $props();
</script>

<div class="rounded-xl border border-slate-300 bg-white px-6 py-10 text-center" role="note" data-testid="permission-denied">
  <p class="font-medium text-slate-800">Your role cannot {what}</p>
  <p class="mx-auto mt-1 max-w-md text-sm text-slate-500">Ask an owner of this organization if you need this access. The server enforces this regardless of what is shown here.</p>
</div>
