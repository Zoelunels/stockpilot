import { type Browser, expect, type Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8080";
/** Unique per run so the suite can be re-run against the same database. */
export const RUN = Date.now().toString(36);
/** Random per run: the users exist only in the disposable test database. */
export const PASSWORD = `Pw1-${crypto.randomUUID()}`;

export const dialog = (page: Page) => page.locator("dialog[open]");

/** A signed-out browser of its own, so several people can use the app at the same time. */
export async function person(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

export async function register(page: Page, name: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/orgs/);
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/home/);
}

/** Navigates through the sidebar (as a user would), not by typing the URL. */
export async function nav(page: Page, label: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label, exact: true }).click();
}

// ── Dates and barcodes ─────────────────────────────────────────────────────────────────────────────────────────
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number): string {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
/** GS1 date (YYMMDD) for an ISO date. */
export const yymmdd = (isoDate: string) => isoDate.slice(2).replaceAll("-", "");

/** A GTIN-13 in the GS1 restricted-circulation prefix 2 (never a real product), with its check digit. */
export function testGtin(n: number): string {
  const body = `2${String(n).padStart(11, "0")}`;
  let sum = 0;
  [...body].reverse().forEach((c, i) => {
    sum += Number(c) * (i % 2 === 0 ? 3 : 1);
  });
  return body + String((10 - (sum % 10)) % 10);
}

/** Types a code into the scan field and presses Enter, the way a keyboard-wedge scanner does. */
export async function scan(page: Page, code: string) {
  const input = page.locator("#scan");
  await input.fill(code);
  await input.press("Enter");
}
