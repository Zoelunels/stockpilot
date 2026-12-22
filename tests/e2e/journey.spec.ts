import { expect, type Page, test } from "@playwright/test";
import { addDays, dialog, iso, nav, person, RUN, register, scan, testGtin, yymmdd } from "./helpers.ts";

/**
 * One warehouse built from nothing through the UI, against the real API and PostgreSQL (no mocks):
 * an owner sets up the warehouse, a product and the team; a supervisor expects a delivery; an operator receives two
 * lots by scanning GS1 labels and puts them away; the order is allocated first-expiry-first-out; the operator picks
 * one task short, which plans a blind count of the bin; the supervisor packs and ships the short order; the count
 * needs a recount by someone else and the approval of someone who did not count; the viewer can only look.
 */
test("owner, supervisor, operator and viewer: receive, FEFO pick, short pick, ship, blind count, approval", async ({
  browser,
}) => {
  const today = iso(new Date());
  // Two lots: LATE expires later than SOON, so FEFO must pick SOON first.
  const late = { code: `L${RUN}`.slice(0, 12).toUpperCase(), expiry: addDays(today, 200) };
  const soon = { code: `S${RUN}`.slice(0, 12).toUpperCase(), expiry: addDays(today, 60) };
  const gtin = testGtin(Number.parseInt(RUN.slice(-6), 36) % 99_999_999);
  const label = (lot: { code: string; expiry: string }, qty?: number) =>
    `(01)0${gtin}(10)${lot.code}(17)${yymmdd(lot.expiry)}${qty ? `(37)${qty}` : ""}`;
  const sku = `YGT-${RUN}`.toUpperCase();

  const owner = await person(browser);
  const emails = {
    owner: `owner-${RUN}@e2e.test`,
    supervisor: `sinta-${RUN}@e2e.test`,
    operator: `ojak-${RUN}@e2e.test`,
    operator2: `opi-${RUN}@e2e.test`,
    viewer: `vera-${RUN}@e2e.test`,
  };

  // 1. The owner signs up, creates the organization and a warehouse with one aisle of two storage bins.
  await register(owner, "Oskar Owner", emails.owner);
  await owner.getByLabel("Name").fill(`E2E Gudang ${RUN}`);
  await owner.getByRole("button", { name: "Create" }).click();
  await expect(owner.getByTestId("no-warehouse")).toBeVisible();
  await owner.getByRole("link", { name: "Set up a warehouse" }).click();
  const whForm = owner.locator("form", { has: owner.getByRole("heading", { name: "New warehouse" }) });
  await whForm.getByLabel("Code").fill("E2E1");
  await whForm.getByLabel("Name").fill("E2E warehouse");
  await whForm.getByRole("button", { name: "Create warehouse" }).click();
  await expect(owner.getByTestId("bins")).toContainText("RECV");
  await expect(owner.getByTestId("bins")).toContainText("STAGE");
  await expect(owner.getByTestId("bins")).toContainText("QUAR");
  const zoneForm = owner.locator("form", { has: owner.getByRole("heading", { name: "New zone" }) });
  await zoneForm.getByLabel("Code").fill("A");
  await zoneForm.getByLabel("Name").fill("Aisle A");
  await zoneForm.getByRole("button", { name: "Add zone" }).click();
  const binForm = owner.locator("form", { has: owner.getByRole("heading", { name: "New bin" }) });
  for (const code of ["A-01", "A-02"]) {
    await binForm.getByLabel("Zone").selectOption({ label: "A · Aisle A" });
    await binForm.getByLabel("Code").fill(code);
    await binForm.getByRole("button", { name: "Add bin" }).click();
    await expect(owner.getByTestId("bins")).toContainText(code);
  }

  // 2. A lot- and expiry-tracked product with a unit barcode.
  await nav(owner, "Products");
  await owner.getByRole("button", { name: "New product" }).click();
  await dialog(owner).getByLabel("SKU").fill(sku);
  await dialog(owner).getByLabel("Name").fill("Yogurt 200 g (synthetic)");
  await dialog(owner).getByLabel("Unit barcode (GTIN, optional)").fill(gtin);
  await dialog(owner)
    .getByLabel(/Track expiry/)
    .check();
  await dialog(owner).getByRole("button", { name: "Create" }).click();
  await expect(owner.getByTestId("barcodes")).toContainText(gtin);

  // 3. The team signs up; the owner adds each one to this warehouse.
  const supervisor = await person(browser);
  const operator = await person(browser);
  const operator2 = await person(browser);
  const viewer = await person(browser);
  await register(supervisor, "Sinta Supervisor", emails.supervisor);
  await register(operator, "Ojak Operator", emails.operator);
  await register(operator2, "Opi Operator", emails.operator2);
  await register(viewer, "Vera Viewer", emails.viewer);
  await nav(owner, "Members");
  for (const [email, role] of [
    [emails.supervisor, "Supervisor"],
    [emails.operator, "Operator"],
    [emails.operator2, "Operator"],
    [emails.viewer, "Viewer"],
  ] as const) {
    await owner.getByRole("button", { name: "Add member" }).click();
    await dialog(owner).getByLabel("Email").fill(email);
    await dialog(owner).getByLabel("Role").selectOption({ label: role });
    await expect(dialog(owner).getByLabel(/E2E1/)).toBeChecked();
    await dialog(owner).getByRole("button", { name: "Add", exact: true }).click();
    await expect(owner.getByTestId("members")).toContainText(email);
  }
  for (const p of [supervisor, operator, operator2, viewer]) {
    await p.goto("/home");
    await expect(p.getByRole("heading", { name: "Today in E2E1" })).toBeVisible();
  }

  // 4. The supervisor expects a delivery of 100.
  await nav(supervisor, "Receive");
  await supervisor.getByRole("button", { name: "New receipt" }).click();
  await dialog(supervisor).getByLabel("Number").fill("PO-1");
  await dialog(supervisor).getByLabel("Supplier").fill("Susu Segar (synthetic)");
  await dialog(supervisor)
    .getByLabel("Product of line 1")
    .selectOption({ label: `${sku} · Yogurt 200 g (synthetic)` });
  await dialog(supervisor).getByLabel("Expected quantity of line 1").fill("100");
  await dialog(supervisor).getByRole("button", { name: "Create receipt" }).click();
  await expect(supervisor.getByRole("heading", { name: "Receipt PO-1" })).toBeVisible();

  // 5. The operator receives both lots by scanning their GS1 labels, and puts both into A-01 by scanning the bin.
  await nav(operator, "Receive");
  await operator.getByTestId("receipts").getByRole("link", { name: "PO-1" }).click();
  for (const [lot, qty] of [
    [late, 60],
    [soon, 40],
  ] as const) {
    await scan(operator, label(lot, qty));
    const confirm = operator.getByTestId("receive-confirm");
    await expect(confirm).toContainText(sku);
    await expect(confirm.getByLabel("Lot")).toHaveValue(lot.code);
    await expect(confirm.getByLabel("Expiry")).toHaveValue(lot.expiry);
    await confirm.getByRole("button", { name: `Receive ${qty}` }).click();
    await expect(operator.getByTestId("received")).toContainText(`Received ${qty} ${sku} lot ${lot.code} into RECV`);
    await expect(operator.getByTestId("putaway")).toBeVisible();
    await scan(operator, "a-01");
    await expect(operator.getByRole("status").filter({ hasText: "moved RECV → A-01" })).toContainText(`${qty} moved`);
  }
  await expect(operator.getByTestId("receipt-lines")).toContainText("100");

  // An expired label is refused before anything is posted (RCV-EXPIRED).
  await scan(operator, label({ code: "OLD1", expiry: addDays(today, -3) }, 5));
  await operator.getByTestId("receive-confirm").getByRole("button", { name: "Receive 5" }).click();
  await expect(operator.getByRole("alert")).toContainText("RCV-EXPIRED");
  await operator.getByRole("button", { name: "Discard scan" }).click();

  // The supervisor closes the receipt; the stock is in A-01, nothing reserved.
  await supervisor.reload();
  await supervisor.getByRole("button", { name: "Close receipt" }).click();
  await expect(supervisor.locator("[data-value=closed]")).toBeVisible();
  await nav(supervisor, "Stock");
  await expect(supervisor.getByTestId("stock-summary").locator(`[data-sku="${sku}"]`)).toContainText("100");

  // 6. An order for 50: allocation takes the lot that expires first (FEFO) and then the later one.
  await nav(supervisor, "Orders");
  await supervisor.getByRole("button", { name: "New order" }).click();
  await dialog(supervisor).getByLabel("Number").fill("SO-1");
  await dialog(supervisor).getByLabel("Customer").fill("Toko E2E (synthetic)");
  await dialog(supervisor)
    .getByLabel("Product of line 1")
    .selectOption({ label: `${sku} · Yogurt 200 g (synthetic)` });
  await dialog(supervisor).getByLabel("Quantity of line 1").fill("50");
  await dialog(supervisor).getByRole("button", { name: "Create draft" }).click();
  await supervisor.getByRole("button", { name: "Release" }).click();
  await supervisor.getByRole("button", { name: "Allocate" }).click();
  const tasks = supervisor.getByTestId("order-tasks").locator("tbody tr");
  await expect(tasks).toHaveCount(2);
  await expect(supervisor.getByTestId("order-tasks")).toContainText(soon.code);
  const lotQty = async (code: string) =>
    Number((await tasks.filter({ hasText: code }).locator("td").nth(3).innerText()).replace(/,/g, ""));
  expect(await lotQty(soon.code)).toBe(40);
  expect(await lotQty(late.code)).toBe(10);
  const orderUrl = supervisor.url();

  // 7. The operator picks: the SOON task short (30 of 40), which plans a count of A-01; the LATE task in full.
  await nav(operator, "Pick");
  await pickTask(operator, soon.code, label(soon), 30);
  await expect(operator.getByTestId("pick-result")).toContainText("Short pick: 30 of 40");
  await expect(operator.getByTestId("pick-result")).toContainText("A count of A-01 is planned.");
  await pickTask(operator, late.code, label(late));
  await expect(operator.getByTestId("pick-result")).toContainText(`Picked 10 ${sku} from A-01 to staging`);
  await expect(operator.getByTestId("empty-state")).toContainText("Nothing to pick");

  // 8. The operator cannot send the order short; the supervisor packs and ships it.
  await operator.goto(orderUrl);
  await expect(operator.getByText("Only a supervisor can pack or ship it short")).toBeVisible();
  await expect(operator.getByRole("button", { name: "Pack" })).toHaveCount(0);
  await supervisor.reload();
  await expect(supervisor.getByTestId("order-lines")).toContainText("40");
  await supervisor.getByLabel("Packages").fill("2");
  await supervisor.getByRole("button", { name: "Pack" }).click();
  await supervisor.getByRole("button", { name: /^Ship: remove 40 units/ }).click();
  await expect(supervisor.locator("[data-value=shipped]")).toBeVisible();

  // 9. The blind count of A-01: the operator finds no SOON at all (10 are missing) and 50 LATE. That is beyond the
  //    tolerance, so another operator recounts; then the supervisor, who did not count, approves.
  await nav(operator, "Counts");
  await operator.getByTestId("counts").getByRole("link", { name: "A-01" }).click();
  await operator.getByRole("button", { name: "Start: freeze bin" }).click();
  await countLines(operator, label(late, 50));
  await expect(operator.getByTestId("recount-other")).toBeVisible();
  const countUrl = operator.url();
  // The bin is frozen: nothing moves out of it until the count is decided (BIN-FROZEN).
  await nav(operator, "Move");
  await scan(operator, "A-01");
  await operator.getByRole("radio").first().check();
  await scan(operator, "A-02");
  await operator.getByRole("button", { name: /^Move/ }).click();
  await expect(operator.getByRole("alert")).toContainText("BIN-FROZEN");

  await operator2.goto(countUrl);
  await countLines(operator2, label(late, 50));
  await supervisor.goto(countUrl);
  const variance = supervisor.getByTestId("variance");
  await expect(variance).toContainText(soon.code);
  await expect(variance).toContainText("−10");
  await supervisor.getByRole("button", { name: "Approve and post" }).click();
  await expect(supervisor.locator("[data-value=posted]")).toBeVisible();

  // 10. The ledger has every movement, the count correction included; stock is 50 LATE in A-01, nothing of SOON.
  await nav(supervisor, "Ledger");
  const ledger = supervisor.getByTestId("ledger");
  await expect(ledger.locator("[data-kind=count]")).toHaveCount(1);
  await expect(ledger.locator("[data-kind=receipt]")).toHaveCount(2);
  await expect(ledger.locator("[data-kind=pick]")).toHaveCount(2);
  await expect(ledger.locator("[data-kind=ship]")).toHaveCount(2);
  await nav(supervisor, "Stock");
  await supervisor.getByRole("tab", { name: "By bin and lot" }).click();
  const rows = supervisor.getByTestId("stock-bins").locator("tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(late.code);
  await expect(rows.first()).toContainText("50");

  // 11. The viewer sees stock and documents but no controls; the owner's audit log shows the decisions.
  await viewer.reload();
  await expect(viewer.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Move" })).toHaveCount(0);
  await viewer.goto(orderUrl);
  await expect(viewer.locator("[data-value=shipped]")).toBeVisible();
  await expect(viewer.getByRole("button")).not.toContainText(["Release", "Allocate", "Pack"]);
  await viewer.goto(countUrl);
  await expect(viewer.locator("[data-value=posted]")).toBeVisible();
  await expect(viewer.getByTestId("variance")).toHaveCount(0);
  await viewer.goto("/move");
  await expect(viewer.getByText("Your role cannot move stock.")).toBeVisible();
  await nav(owner, "Audit log");
  await expect(owner.getByTestId("audit").locator("[data-action='count.approve']")).toHaveCount(1);
  await expect(owner.getByTestId("audit").locator("[data-action='order.pack_short']")).toHaveCount(1);
});

/** Scans the bin and then the product of the pick task for `lot`, and confirms `qty` (all of it when left out). */
async function pickTask(page: Page, lot: string, label: string, qty?: number) {
  await page
    .getByTestId("pick-list")
    .getByRole("button", { name: new RegExp(lot) })
    .click();
  const card = page.getByTestId("pick-task");
  await expect(card).toContainText(`Lot ${lot}`);
  // A wrong bin is caught at the scan, before anything is sent (PICK-SCAN).
  await scan(page, "A-02");
  await expect(page.getByRole("alert")).toContainText("This task picks from A-01");
  await scan(page, "A-01");
  await expect(card).toContainText("bin scanned");
  await scan(page, label);
  await expect(card).toContainText("product scanned");
  if (qty !== undefined) {
    await card.getByLabel("Picked").fill(String(qty));
    await card.getByRole("button", { name: "Confirm short pick" }).click();
  } else {
    await card.getByRole("button", { name: "Confirm pick" }).click();
  }
}

/** Blind entry: scans each label, then submits. */
async function countLines(page: Page, ...labels: string[]) {
  const entry = page.getByTestId("count-entry");
  await expect(entry).toBeVisible();
  // Blind: the counter is never shown what the system expects.
  await expect(page.getByTestId("variance")).toHaveCount(0);
  await expect(entry).not.toContainText("System");
  for (const l of labels) await scan(page, l);
  await entry.getByRole("button", { name: /Submit count/ }).click();
  await expect(entry).toHaveCount(0);
}
