<script lang="ts">
  import type { Look } from "#lib/labels.ts";

  let { look, value, title = "" }: { look: Look; value: string; title?: string } = $props();
</script>

<span class="chip whitespace-nowrap {look.style}" data-value={value} title={title || undefined}><span aria-hidden="true">{look.icon}</span>{look.label}</span>
