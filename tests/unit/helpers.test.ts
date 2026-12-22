import { describe, expect, it } from "vitest";
import { ApiError, errorMessage, fieldErrors, ruleOf } from "../../src/lib/api/client.ts";
import { newKey, qs } from "../../src/lib/api/index.ts";
import { pick } from "../../src/lib/context.svelte.ts";
import { addDays, date, daysUntil, expiryText, qty, signed } from "../../src/lib/format.ts";
import { safeNext } from "../../src/lib/nav.ts";
import { can } from "../../src/lib/permissions.ts";

describe("format", () => {
  it("writes calendar dates without shifting them by a time zone", () => {
    expect(date("2027-03-01")).toBe("1 Mar 2027");
    expect(date("2027-12-31")).toBe("31 Dec 2027");
    expect(date(null)).toBe("—");
  });
  it("groups quantities and signs ledger changes", () => {
    expect(qty(1200)).toBe("1,200");
    expect(qty(0)).toBe("0");
    expect(signed(12)).toBe("+12");
    expect(signed(-3)).toBe("−3");
    expect(signed(0)).toBe("0");
  });
  it("does day arithmetic across month and leap-year ends", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(daysUntil("2027-04-11", "2027-03-15")).toBe(27);
    expect(daysUntil("2027-03-14", "2027-03-15")).toBe(-1);
  });
  it("calls a lot expiring today unusable, as allocation does (EXP-USABLE)", () => {
    expect(expiryText("2027-03-15", "2027-03-15")).toBe("expires today (unusable)");
    expect(expiryText("2027-03-16", "2027-03-15")).toBe("expires tomorrow");
    expect(expiryText("2027-03-21", "2027-03-15")).toBe("expires in 6 days");
    expect(expiryText("2027-03-14", "2027-03-15")).toBe("expired 1 day ago");
    expect(expiryText("2027-03-10", "2027-03-15")).toBe("expired 5 days ago");
    expect(expiryText(null, "2027-03-15")).toBe("no expiry");
  });
});

describe("permissions and context", () => {
  it("shows a control only for a permission the API listed", () => {
    expect(can({ permissions: ["org.read", "stock.operate"] }, "stock.operate")).toBe(true);
    expect(can({ permissions: ["org.read", "stock.operate"] }, "stock.adjust")).toBe(false);
    expect(can(null, "org.read")).toBe(false);
  });
  it("keeps a remembered organization or warehouse only while it still exists", () => {
    const list = [{ id: "a" }, { id: "b" }];
    expect(pick(list, "b", (x) => x.id)).toEqual({ id: "b" });
    expect(pick(list, "gone", (x) => x.id)).toEqual({ id: "a" });
    expect(pick([], "a", (x: { id: string }) => x.id)).toBeNull();
  });
  it("only follows same-origin paths after sign-in", () => {
    expect(safeNext("/orders/1")).toBe("/orders/1");
    expect(safeNext("//evil.example")).toBe("/home");
    expect(safeNext("/\\evil.example")).toBe("/home");
    expect(safeNext("https://evil.example")).toBe("/home");
    expect(safeNext(null)).toBe("/home");
  });
});

describe("API helpers", () => {
  it("builds query strings without empty values", () => {
    expect(qs({ status: "open", productId: undefined, search: "", all: false, limit: 50 })).toBe(
      "?status=open&all=false&limit=50",
    );
    expect(qs({})).toBe("");
  });
  it("makes a new idempotency key for every command", () => {
    const keys = new Set(Array.from({ length: 200 }, () => newKey()));
    expect(keys.size).toBe(200);
  });
  it("explains refusals with the numbers the API sent and links the rule", () => {
    const e = new ApiError(409, "INSUFFICIENT_STOCK", "Not enough available stock", {
      rule: "MOVE-AVAILABLE",
      available: 4,
      reserved: 2,
    });
    expect(errorMessage(e)).toBe("Not enough available stock (available 4, reserved 2)");
    expect(ruleOf(e)).toBe("MOVE-AVAILABLE");
    const v = new ApiError(400, "VALIDATION_ERROR", "Invalid request", [
      { path: "qty", message: "Must be at least 1" },
    ]);
    expect(fieldErrors(v)).toEqual({ qty: "Must be at least 1" });
    expect(errorMessage(new ApiError(403, "FORBIDDEN", "x"))).toBe("Your role does not allow this.");
  });
});
