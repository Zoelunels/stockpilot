<script lang="ts">
  import { ApiError, errorMessage, ruleOf } from "../api/client";

  let { error, retry }: { error: unknown; retry?: () => void } = $props();
  const requestId = $derived(error instanceof ApiError ? error.requestId : undefined);
  const rule = $derived(ruleOf(error));
</script>

<div role="alert" class="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
  <span aria-hidden="true" class="mt-0.5 font-bold">!</span>
  <div class="flex-1">
    <p>{errorMessage(error)}</p>
    {#if rule}<p class="mt-0.5 text-xs">Rule <a class="font-mono underline" href="/rules#{rule}">{rule}</a></p>{/if}
    {#if requestId}<p class="mt-0.5 text-xs text-red-700">Request id: {requestId}</p>{/if}
  </div>
  {#if retry}<button class="btn-secondary px-2.5 py-1 text-xs" onclick={retry}>Retry</button>{/if}
</div>
