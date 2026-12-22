<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { safeNext } from "#lib/nav.ts";
  import { session } from "#lib/session.svelte.ts";

  let email = $state("");
  let password = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const expired = $derived(page.url.searchParams.get("expired") === "1");
  const next = $derived(page.url.searchParams.get("next"));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const r = await api.auth.login({ email, password });
      session.set(r.token, r.user);
      ctx.reset();
      await goto(safeNext(next));
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Sign in · StockPilot</title></svelte:head>
<div class="flex min-h-screen items-center justify-center px-4">
  <form class="card w-full max-w-sm space-y-4" onsubmit={submit}>
    <div class="flex items-center gap-2"><img src="/favicon.svg" alt="" class="h-8 w-8" /><h1 class="text-xl font-semibold">Sign in to StockPilot</h1></div>
    {#if expired}<p class="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Your session expired. Please sign in again.</p>{/if}
    {#if error}<ErrorBanner {error} />{/if}
    <label class="block"><span class="label">Email</span><input class="input" type="email" autocomplete="username" required bind:value={email} /></label>
    <label class="block"><span class="label">Password</span><input class="input" type="password" autocomplete="current-password" required bind:value={password} /></label>
    <button class="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    <p class="text-center text-sm text-slate-500">No account? <a class="text-brand-700 hover:underline" href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}>Create one</a></p>
  </form>
</div>
