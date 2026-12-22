<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    open = $bindable(false),
    title,
    wide = false,
    onclose,
    children,
    footer,
  }: { open?: boolean; title: string; wide?: boolean; onclose?: () => void; children: Snippet; footer?: Snippet } =
    $props();

  let dialog: HTMLDialogElement | undefined = $state();
  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
  const close = () => {
    open = false;
    onclose?.();
  };
</script>

<!-- Native <dialog>: focus is trapped and Escape closes it. -->
<dialog
  bind:this={dialog}
  onclose={close}
  aria-labelledby="modal-title"
  class="m-auto w-[calc(100%-2rem)] rounded-xl border border-slate-200 p-0 shadow-xl backdrop:bg-slate-900/40 {wide ? 'max-w-3xl' : 'max-w-lg'}"
>
  {#if open}
    <div class="flex items-center justify-between border-b border-slate-200 px-5 py-3">
      <h2 id="modal-title" class="text-base font-semibold">{title}</h2>
      <button class="btn-ghost px-2 py-1" aria-label="Close" onclick={close}>✕</button>
    </div>
    <div class="max-h-[70vh] overflow-y-auto px-5 py-4">{@render children()}</div>
    {#if footer}<div class="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{@render footer()}</div>{/if}
  {/if}
</dialog>
