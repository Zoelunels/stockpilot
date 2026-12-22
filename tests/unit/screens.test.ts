import { readFileSync } from "node:fs";
import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../src/lib/api/client.ts";
import { api } from "../../src/lib/api/index.ts";
import * as S from "../../src/lib/api/schemas.ts";
import { ctx } from "../../src/lib/context.svelte.ts";
import { session } from "../../src/lib/session.svelte.ts";
import CountPage from "../../src/routes/counts/[id]/+page.svelte";
import MembersPage from "../../src/routes/members/+page.svelte";
import OrderPage from "../../src/routes/orders/[id]/+page.svelte";
import PickPage from "../../src/routes/pick/+page.svelte";
import ReceivePage from "../../src/routes/receive/[id]/+page.svelte";

// Fixtures are responses captured from the real API with the synthetic demo seed (tokens redacted).
const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}.json`, "utf8"));
const nav = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ params: {} as Record<string, string>, url: new URL("http://app.test/") }));
vi.mock("$app/navigation", () => nav);
vi.mock("$app/state", () => ({ page: pageState }));

let mounted: ReturnType<typeof mount>[] = [];
function render(component: any) {
  const target = document.createElement("div");
  document.body.append(target);
  mounted.push(mount(component, { target, props: {} }));
  flushSync();
  return target;
}
async function settle() {
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await tick();
  }
  flushSync();
}
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ") ?? "";
const button = (label: string | RegExp) =>
  [...document.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? text(b).trim() === label : label.test(text(b)),
  ) as HTMLButtonElement | undefined;
function set(el: HTMLInputElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  flushSync();
}
/** Types a code into the scan field and presses Enter, as a keyboard-wedge scanner does. */
async function scan(code: string) {
  const input = document.querySelector<HTMLInputElement>("#scan")!;
  set(input, code);
  input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await settle();
}
async function submit(form: HTMLFormElement) {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await settle();
}

/** Signs in as one of the demo roles, with the organization exactly as the API showed it to that role. */
function as(role: "owner" | "supervisor" | "operator" | "viewer") {
  ctx.list = S.OrgList.parse(fx("orgs")).items;
  ctx.org = S.OrgDetail.parse(fx(`org-${role}`));
  ctx.warehouse = ctx.org.warehouses[0]!;
  ctx.loaded = true;
  session.set("test-token", S.LoginResponse.parse(fx("login")).user);
}

/** Any request not mocked with vi.spyOn is a test bug: record it and answer 404. */
const unmocked: string[] = [];
beforeEach(() => {
  unmocked.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    unmocked.push(String(url));
    return new Response("{}", { status: 404 });
  });
  pageState.params = {};
});
afterEach(() => {
  expect(unmocked).toEqual([]);
  vi.unstubAllGlobals();
  for (const m of mounted) void unmount(m);
  mounted = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("receive by scan", () => {
  const receipt = S.Receipt.parse(fx("receipt"));
  const gs1 = S.Scan.parse(fx("scan-gs1"));
  beforeEach(() => {
    as("operator");
    pageState.params = { id: receipt.id };
    vi.spyOn(api.inbound, "receipt").mockResolvedValue(receipt);
  });

  it("reads lot, expiry and count from a GS1 label and keeps the key when the response is lost", async () => {
    vi.spyOn(api.warehouses, "scan").mockResolvedValue(gs1);
    const received = { ...S.Received.parse(fx("receive")), productId: gs1.kind === "product" ? gs1.product.id : "" };
    const receive = vi
      .spyOn(api.inbound, "receive")
      .mockRejectedValueOnce(new ApiError(0, "NETWORK", "Cannot reach the StockPilot API."))
      .mockResolvedValueOnce(received);
    const putaway = vi.spyOn(api.inbound, "putaway").mockResolvedValue(S.Putaway.parse(fx("putaway")));
    const el = render(ReceivePage);
    await settle();
    expect(text(el)).toContain("Receipt PO-24002");

    await scan("(01)12000000002016(10)MK2799(17)270630(37)24");
    const form = el.querySelector<HTMLFormElement>("[data-testid=receive-confirm]")!;
    expect(text(form)).toContain("MLK-UHT-1L");
    const inputs = [...form.querySelectorAll("input")] as HTMLInputElement[];
    expect(inputs.map((i) => i.value).slice(0, 3)).toEqual(["24", "MK2799", "2027-06-30"]);

    await submit(form);
    expect(text(el)).toContain("Cannot reach the StockPilot API");
    await submit(el.querySelector<HTMLFormElement>("[data-testid=receive-confirm]")!);
    expect(receive).toHaveBeenCalledTimes(2);
    // Same key both times, so the API replays the first receive if it did arrive (IDEM-REPLAY).
    expect(receive.mock.calls[0]![2]).toBe(receive.mock.calls[1]![2]);
    expect(receive.mock.calls[0]![3]).toEqual({
      productId: received.productId,
      qty: 24,
      lot: "MK2799",
      expiry: "2027-06-30",
      damaged: false,
    });
    expect(text(el.querySelector("[data-testid=received]"))).toContain("Received 24 MLK-UHT-1L into RECV");
    expect(putaway).toHaveBeenCalledWith(ctx.id, ctx.wh, { productId: received.productId, lotId: null, qty: 24 });
    expect(text(el.querySelector("[data-testid=putaway]"))).toContain("Put away to P-01");
  });

  it("refuses a product that is not on the receipt before anything is posted", async () => {
    const other = {
      ...gs1,
      product: {
        ...(gs1 as Extract<S.Scan, { kind: "product" }>).product,
        id: "00000000-0000-4000-8000-000000000000",
        sku: "RCE-5KG",
      },
    };
    vi.spyOn(api.warehouses, "scan").mockResolvedValue(other as S.Scan);
    const receive = vi.spyOn(api.inbound, "receive");
    const el = render(ReceivePage);
    await settle();
    await scan("RCE-5KG");
    expect(text(el)).toContain("RCE-5KG is not on this receipt.");
    expect(text(el)).toContain("RCV-LINE");
    expect(el.querySelector("[data-testid=receive-confirm]")).toBeNull();
    expect(receive).not.toHaveBeenCalled();
  });

  it("shows a viewer the receipt but no scan field", async () => {
    as("viewer");
    const el = render(ReceivePage);
    await settle();
    expect(text(el.querySelector("[data-testid=receipt-lines]"))).toContain("WTR-600");
    expect(el.querySelector("#scan")).toBeNull();
  });
});

describe("pick by scan", () => {
  const picks = S.Picks.parse(fx("picks"));
  const task = picks.items[0]!;
  const binScan = (id: string, code: string): S.Scan => ({ kind: "bin", bin: { id, code, type: "pick" } });
  const productScan = (lot: string | null): S.Scan => {
    const s = S.Scan.parse(fx("scan-gs1")) as Extract<S.Scan, { kind: "product" }>;
    return { ...s, product: { ...s.product, id: task.productId, sku: task.sku }, qty: 1, lot };
  };
  beforeEach(() => {
    as("operator");
    vi.spyOn(api.outbound, "picks").mockResolvedValue(picks);
  });

  it("walks the pick path in order and confirms only after the right bin and product", async () => {
    const scanSpy = vi.spyOn(api.warehouses, "scan");
    const confirm = vi.spyOn(api.outbound, "confirmPick").mockResolvedValue(S.PickResult.parse(fx("pick-confirm")));
    const el = render(PickPage);
    await settle();
    expect(text(el.querySelector("[data-testid=pick-bin]"))).toBe(task.binCode);
    const path = [...el.querySelectorAll("[data-testid=pick-list] li")].map((li) => text(li));
    expect(path).toHaveLength(picks.items.length);

    scanSpy.mockResolvedValueOnce(binScan("other", "A-01"));
    await scan("A-01");
    expect(text(el)).toContain(`That is A-01. This task picks from ${task.binCode}.`);
    expect(button(/Confirm/)).toBeUndefined();

    scanSpy.mockResolvedValueOnce(binScan(task.binId, task.binCode));
    await scan(task.binCode);
    scanSpy.mockResolvedValueOnce(productScan("MK9999"));
    await scan("(01)12000000002016(10)MK9999");
    expect(text(el)).toContain(`Lot MK9999 scanned; this task picks lot ${task.lotCode}.`);
    expect(button(/Confirm/)).toBeUndefined();

    scanSpy.mockResolvedValueOnce(productScan(task.lotCode));
    await scan(`(01)12000000002016(10)${task.lotCode}`);
    expect(button("Confirm pick")).toBeDefined();
    await submit(button("Confirm pick")!.form!);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0]![3]).toEqual({
      binId: task.binId,
      productId: task.productId,
      lotId: task.lotId,
      qty: task.remaining,
    });
    expect(text(el.querySelector("[data-testid=pick-result]"))).toContain(
      `Picked ${task.remaining} ${task.sku} from ${task.binCode}`,
    );
  });

  it("turns a lower count into a short pick and reports the planned count", async () => {
    vi.spyOn(api.warehouses, "scan")
      .mockResolvedValueOnce(binScan(task.binId, task.binCode))
      .mockResolvedValueOnce(productScan(task.lotCode));
    const confirm = vi.spyOn(api.outbound, "confirmPick").mockResolvedValue({
      ...S.PickResult.parse(fx("pick-confirm")),
      outcome: "short",
      picked: 1,
      countPlanned: true,
    });
    const el = render(PickPage);
    await settle();
    await scan(task.binCode);
    await scan(`(01)12000000002016(10)${task.lotCode}`);
    set(el.querySelector<HTMLInputElement>("input[type=number]")!, "1");
    expect(button("Confirm short pick")).toBeDefined();
    await submit(button("Confirm short pick")!.form!);
    expect(confirm.mock.calls[0]![3]).toMatchObject({ qty: 1 });
    expect(text(el.querySelector("[data-testid=pick-result]"))).toContain(`A count of ${task.binCode} is planned.`);
  });
});

describe("blind counts", () => {
  const review = S.Count.parse(fx("count-review"));
  it("never shows the counter the expected quantity", async () => {
    as("operator");
    const own = S.Count.parse(fx("count-operator"));
    pageState.params = { id: own.id };
    vi.spyOn(api.control, "count").mockResolvedValue(own);
    const el = render(CountPage);
    await settle();
    expect(own.variance).toBeNull();
    expect(el.querySelector("[data-testid=variance]")).toBeNull();
    expect(text(el)).toContain("Submitted. A supervisor reviews the differences");
    expect(text(el)).not.toContain("144");
  });

  it("lets a supervisor who did not count approve, and stops one who did (COUNT-SELF)", async () => {
    as("supervisor");
    pageState.params = { id: review.id };
    const get = vi.spyOn(api.control, "count").mockResolvedValue(review);
    const approve = vi.spyOn(api.control, "approveCount").mockResolvedValue({ id: review.id, status: "posted" });
    let el = render(CountPage);
    await settle();
    const cells = [...el.querySelectorAll("[data-testid=variance] tbody td")].map((td) => text(td).trim());
    expect(cells).toEqual(["YGT-200", "YG0315", "144", "142", "−2"]);
    button("Approve and post")!.click();
    await settle();
    expect(approve).toHaveBeenCalledWith(ctx.id, review.id);

    for (const m of mounted) void unmount(m);
    mounted = [];
    document.body.innerHTML = "";
    get.mockResolvedValue({ ...review, countedByMe: true });
    el = render(CountPage);
    await settle();
    expect(text(el)).toContain("You counted this bin, so another supervisor must decide");
    expect(button("Approve and post")).toBeUndefined();
  });

  it("collects scanned lines by lot and submits them with one key", async () => {
    as("operator");
    const counting = { ...review, status: "counting" as const, countedByMe: false, variance: null };
    pageState.params = { id: counting.id };
    vi.spyOn(api.control, "count").mockResolvedValue(counting);
    const label = S.Scan.parse(fx("scan-gs1")) as Extract<S.Scan, { kind: "product" }>;
    const lot = { id: "11111111-1111-4111-8111-111111111111", code: "MK2799", expiry: "2027-06-30" };
    const known = { ...label, product: { ...label.product, lots: [lot] } };
    vi.spyOn(api.warehouses, "scan")
      .mockResolvedValueOnce(known)
      .mockResolvedValueOnce(known)
      .mockResolvedValueOnce({ ...label, lot: "NEW1" });
    const submitSpy = vi.spyOn(api.control, "submitCount").mockResolvedValue({ id: counting.id, status: "review" });
    const el = render(CountPage);
    await settle();
    await scan("(01)...MK2799");
    await scan("(01)...MK2799");
    await scan("(01)...NEW1");
    expect(text(el)).toContain("Lot NEW1 of MLK-UHT-1L was never received.");
    button(/Submit count/)!.click();
    await settle();
    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy.mock.calls[0]![3]).toEqual([{ productId: label.product.id, lotId: lot.id, qty: 48 }]);
  });
});

describe("orders and members", () => {
  it("explains why allocation fell short", async () => {
    as("supervisor");
    const order = { ...S.Order.parse(fx("release")) };
    pageState.params = { id: order.id };
    vi.spyOn(api.outbound, "order").mockResolvedValue(order);
    const sku = order.lines[0]!;
    vi.spyOn(api.outbound, "allocate").mockResolvedValue({
      order,
      shortages: [
        {
          productId: sku.productId,
          short: 5,
          skipped: [
            { binId: "b", lotId: "l", reason: "shelf_life" },
            { binId: "c", lotId: null, reason: "held" },
          ],
        },
      ],
    });
    const el = render(OrderPage);
    await settle();
    button("Allocate")!.click();
    await settle();
    expect(text(el.querySelector("[data-testid=shortages]"))).toContain(
      `${sku.sku}: 5 short. Passed over: too little shelf life left for this order; on hold`,
    );
  });

  it("shows the member list to owners only", async () => {
    as("supervisor");
    const list = vi.spyOn(api.members, "list");
    let el = render(MembersPage);
    await settle();
    expect(el.querySelector("[data-testid=permission-denied]")).not.toBeNull();
    expect(list).not.toHaveBeenCalled();

    for (const m of mounted) void unmount(m);
    mounted = [];
    as("owner");
    list.mockResolvedValue(S.Members.parse(fx("members")));
    el = render(MembersPage);
    await settle();
    expect(el.querySelectorAll("[data-testid=members] tbody tr").length).toBe(
      S.Members.parse(fx("members")).items.length,
    );
  });
});
