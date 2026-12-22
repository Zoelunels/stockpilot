<script lang="ts">
  import type { Snippet } from "svelte";
  import Modal from "./Modal.svelte";

  let {
    open = $bindable(false),
    title,
    confirmLabel = "Confirm",
    danger = false,
    typeToConfirm = "",
    busy = false,
    onconfirm,
    children,
  }: {
    open?: boolean;
    title: string;
    confirmLabel?: string;
    danger?: boolean;
    /** When set, the confirm button stays disabled until this exact text is typed. */
    typeToConfirm?: string;
    busy?: boolean;
    onconfirm: () => void | Promise<void>;
    children: Snippet;
  } = $props();

  let typed = $state("");
  $effect(() => {
    if (open) typed = "";
  });
  const ready = $derived(!typeToConfirm || typed === typeToConfirm);
</script>

<Modal bind:open {title}>
  <div class="space-y-3 text-sm text-slate-700">
    {@render children()}
    {#if typeToConfirm}
      <label class="block">
        <span class="label">Type <code class="rounded bg-slate-100 px-1">{typeToConfirm}</code> to confirm</span>
        <input class="input font-mono" bind:value={typed} autocomplete="off" />
      </label>
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)} disabled={busy}>Cancel</button>
    <button class={danger ? "btn-danger" : "btn-primary"} disabled={!ready || busy} onclick={() => onconfirm()}>
      {busy ? "Working…" : confirmLabel}
    </button>
  {/snippet}
</Modal>
