<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type Member, type Role } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import Denied from "#lib/components/Denied.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { ROLE_HELP, ROLE_LABEL } from "#lib/permissions.ts";
  import { Resource } from "#lib/resource.svelte.ts";
  import { session } from "#lib/session.svelte.ts";

  const members = new Resource(() => api.members.list(ctx.id));
  $effect(() => {
    if (ctx.id && ctx.can("members.manage")) void members.load();
  });
  // Owners see every warehouse; everyone else works only in the warehouses assigned here (WH-SCOPE). Only owners
  // manage members, and nobody changes their own membership. The API enforces all of it.
  const ROLES: Role[] = ["owner", "supervisor", "operator", "viewer"];
  const warehouses = $derived(ctx.org?.warehouses ?? []);
  const canChange = (m: Member) => ctx.can("members.manage") && m.userId !== session.user?.id;
  const codes = (ids: string[]) =>
    ids.map((id) => warehouses.find((w) => w.id === id)?.code ?? "?").join(", ") || "None";

  let open = $state(false);
  let email = $state("");
  let role = $state<Role>("operator");
  let picked = $state<string[]>([]);
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function add(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.members.add(ctx.id, { email, role, warehouseIds: role === "owner" ? [] : picked });
      open = false;
      await members.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function update(m: Member, body: { role?: Role; warehouseIds?: string[] }) {
    error = null;
    try {
      await api.members.update(ctx.id, m.userId, body);
    } catch (err) {
      error = err;
    }
    await members.load({ keepData: true });
  }
  function toggle(m: Member, wh: string, on: boolean) {
    const next = on ? [...new Set([...m.warehouseIds, wh])] : m.warehouseIds.filter((x) => x !== wh);
    void update(m, { warehouseIds: next });
  }
  let removing = $state<Member | null>(null);
  let removeOpen = $state(false);
  async function remove() {
    if (!removing) return;
    busy = true;
    error = null;
    try {
      await api.members.remove(ctx.id, removing.userId);
      removeOpen = false;
      await members.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg>
  <PageHeader title="Members" subtitle="Accounts that can sign in to this organization, their role and the warehouses they work in.">
    {#snippet actions()}
      {#if ctx.can("members.manage")}<button class="btn-primary" onclick={() => { error = null; email = ""; picked = ctx.wh ? [ctx.wh] : []; open = true; }}>Add member</button>{/if}
    {/snippet}
  </PageHeader>
  {#if !ctx.can("members.manage")}<Denied what="manage members" />
  {:else}
    {#if error && !open && !removeOpen}<div class="mb-3"><ErrorBanner {error} /></div>{/if}
    {#if members.error}<ErrorBanner error={members.error} retry={() => members.load()} />
    {:else if !members.data}<Loading rows={4} />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="members">
          <thead class="bg-slate-50"><tr><th class="th">Account</th><th class="th">Role</th><th class="th">Warehouses</th><th class="th"></th></tr></thead>
          <tbody>
            {#each members.data.items as m (m.userId)}
              <tr class="border-t border-slate-100 align-top">
                <td class="td"><p class="font-medium">{m.name}</p><p class="text-xs text-slate-500">{m.email}</p></td>
                <td class="td">
                  {#if canChange(m)}
                    <select class="input w-36 py-1" aria-label="Role of {m.name}" value={m.role} onchange={(e) => update(m, { role: e.currentTarget.value as Role })}>
                      {#each ROLES as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}
                    </select>
                  {:else}{ROLE_LABEL[m.role]}{/if}
                </td>
                <td class="td">
                  {#if m.role === "owner"}<span class="text-slate-500">All warehouses</span>
                  {:else if canChange(m)}
                    <div class="flex flex-wrap gap-3">
                      {#each warehouses as w (w.id)}
                        <label class="flex items-center gap-1.5">
                          <input type="checkbox" checked={m.warehouseIds.includes(w.id)} onchange={(e) => toggle(m, w.id, e.currentTarget.checked)} aria-label="{m.name} works in {w.code}" />
                          {w.code}
                        </label>
                      {/each}
                    </div>
                  {:else}{codes(m.warehouseIds)}{/if}
                </td>
                <td class="td text-right">{#if canChange(m)}<button class="btn-ghost px-2 py-1 text-xs text-red-700" onclick={() => { removing = m; error = null; removeOpen = true; }}>Remove</button>{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <dl class="mt-5 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-4">
        {#each ROLES as r (r)}<div class="card"><dt class="font-medium">{ROLE_LABEL[r]}</dt><dd class="mt-1 text-slate-600">{ROLE_HELP[r]}</dd></div>{/each}
      </dl>
    {/if}
  {/if}
</RequireOrg>

<Modal bind:open title="Add a member">
  <form class="space-y-3" id="member-form" onsubmit={add}>
    <p class="text-sm text-slate-600">The person needs a StockPilot account with this email first.</p>
    <Field label="Email" error={fields.email}><input class="input" type="email" required bind:value={email} /></Field>
    <Field label="Role"><select class="input" bind:value={role}>{#each ROLES as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}</select></Field>
    {#if role !== "owner"}
      <fieldset>
        <legend class="label">Works in</legend>
        <div class="flex flex-wrap gap-3 text-sm">
          {#each warehouses as w (w.id)}
            <label class="flex items-center gap-1.5"><input type="checkbox" value={w.id} bind:group={picked} />{w.code} · {w.name}</label>
          {/each}
        </div>
      </fieldset>
    {/if}
    {#if error}<ErrorBanner {error} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" type="submit" form="member-form" disabled={busy}>{busy ? "Adding…" : "Add"}</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={removeOpen} title="Remove {removing?.name ?? ''}?" confirmLabel="Remove" danger {busy} onconfirm={remove}>
  <p>They can no longer sign in to this organization. What they did stays in the ledger and the audit log.</p>
  {#if error}<ErrorBanner {error} />{/if}
</ConfirmDialog>
