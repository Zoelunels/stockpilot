<script lang="ts">
  /**
   * One scan field for keyboard-wedge scanners: the scanner types the barcode and presses Enter. Typing a code by
   * hand and pressing Enter works the same way. The field keeps focus between scans and clears after each one.
   * GS1 group separators (ASCII 29) that a scanner sends inside the code are kept as they are.
   */
  let {
    label,
    hint = "",
    busy = false,
    onscan,
    id = "scan",
    autofocus = true,
  }: { label: string; hint?: string; busy?: boolean; onscan: (code: string) => void | Promise<void>; id?: string; autofocus?: boolean } =
    $props();
  let value = $state("");
  let input: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (autofocus) input?.focus();
  });
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const code = value.trim();
    if (!code || busy) return;
    value = "";
    await onscan(code);
    input?.focus();
  }
</script>

<form class="flex gap-2" onsubmit={submit} data-testid="scan-form-{id}">
  <label class="min-w-0 flex-1">
    <span class="label">{label}</span>
    <input
      bind:this={input}
      bind:value
      {id}
      class="input font-mono text-base"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      inputmode="text"
      placeholder="Scan or type, then Enter"
      aria-describedby={hint ? `${id}-hint` : undefined}
    />
    {#if hint}<span id="{id}-hint" class="text-xs text-slate-500">{hint}</span>{/if}
  </label>
  <button class="btn-primary mt-6 self-start" type="submit" disabled={busy || !value.trim()}>{busy ? "…" : "Enter"}</button>
</form>
