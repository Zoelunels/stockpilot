import { expect, test } from "@playwright/test";
import { nav, signIn } from "./helpers.ts";

/**
 * Documentation screenshots of the SYNTHETIC demo organization (seeded by `bun run seed` in stockpilot-api). Skipped
 * unless E2E_SCREENSHOTS names an output folder. The organization is "Nusa Gudang (synthetic data)" and every page
 * shows the "Synthetic demo data" badge. This run only reads: it receives, picks and approves nothing.
 */
const out = process.env.E2E_SCREENSHOTS;
const password = process.env.E2E_DEMO_PASSWORD ?? "";
const demo = (role: string) => `${role}@demo.stockpilot.example`;

test.skip(!out || !password, "set E2E_SCREENSHOTS and E2E_DEMO_PASSWORD to capture documentation screenshots");

test("capture the demo organization", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  const shot = async (name: string, fullPage = false) => {
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${out}/${name}.png`, fullPage });
  };
  await page.goto("/login");
  await shot("00-sign-in");

  await signIn(page, demo("operator"), password);
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(page.getByTestId("kpi-pick-tasks")).toBeVisible();
  await shot("01-operator-today", true);
  await nav(page, "Receive");
  await page.getByTestId("receipts").getByRole("link", { name: "PO-24002" }).click();
  await expect(page.getByTestId("receipt-lines")).toBeVisible();
  await shot("02-receive-by-scan");
  await nav(page, "Pick");
  await expect(page.getByTestId("pick-task")).toBeVisible();
  await shot("03-pick-path");

  await signIn(page, demo("supervisor"), password);
  await nav(page, "Orders");
  await page
    .getByTestId("orders")
    .locator("tbody tr")
    .filter({ hasText: "Allocated" })
    .first()
    .getByRole("link")
    .click();
  await expect(page.getByTestId("order-tasks")).toBeVisible();
  await shot("04-order-fefo-tasks", true);
  await nav(page, "Counts");
  await page.getByTestId("counts").getByRole("link", { name: "A-05" }).click();
  await expect(page.getByTestId("variance")).toBeVisible();
  await shot("05-count-review");
  await nav(page, "Stock");
  await expect(page.getByTestId("stock-summary")).toBeVisible();
  await shot("06-stock-by-product", true);
  await page.getByRole("tab", { name: "By bin and lot" }).click();
  await expect(page.getByTestId("stock-bins")).toBeVisible();
  await shot("07-stock-by-bin-and-lot", true);
  await nav(page, "Ledger");
  await expect(page.getByTestId("ledger")).toBeVisible();
  await shot("08-ledger");
  await nav(page, "Holds");
  await expect(page.getByTestId("holds")).toBeVisible();
  await shot("09-holds");
  await nav(page, "Replenishment");
  await expect(page.getByTestId("replenishment-rules")).toBeVisible();
  await shot("10-replenishment", true);

  await signIn(page, demo("owner"), password);
  await nav(page, "Warehouse");
  await expect(page.getByTestId("bins")).toBeVisible();
  await shot("11-warehouse-bins", true);
  await nav(page, "Members");
  await expect(page.getByTestId("members")).toBeVisible();
  await shot("12-members");
  await nav(page, "Audit log");
  await expect(page.getByTestId("audit")).toBeVisible();
  await shot("13-audit-log");
  await nav(page, "Rule catalogue");
  await expect(page.getByTestId("rule").first()).toBeVisible();
  await shot("14-rule-catalogue");
});
