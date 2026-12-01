import { describe, expect, it } from "vitest";
import {
  availableStock,
  csvCell,
  dayBounds,
  filtersToQuery,
  isValidSku,
  parseMovementFilters,
  parseStockError,
  shopAvailability,
  soldOutMessage,
  stockActionError,
  stockLevel,
  toCsv,
} from "./inventory";
import { prepaidDiscount, priceFor } from "./markets";

describe("availability", () => {
  it("is on hand minus reserved, never negative", () => {
    expect(availableStock({ stock_on_hand: 10, reserved_quantity: 3 })).toBe(7);
    expect(availableStock({ stock_on_hand: 2, reserved_quantity: 2 })).toBe(0);
    expect(availableStock({ stock_on_hand: 1, reserved_quantity: 4 })).toBe(0);
  });

  it("shows Out of stock at 0 and Only X left at 1–5", () => {
    expect(shopAvailability(0)).toEqual({ state: "out", text: "Out of stock" });
    expect(shopAvailability(-1).state).toBe("out");
    expect(shopAvailability(1)).toEqual({ state: "low", text: "Only 1 left" });
    expect(shopAvailability(5)).toEqual({ state: "low", text: "Only 5 left" });
    expect(shopAvailability(6)).toEqual({ state: "in", text: null });
  });

  it("flags low stock against the admin threshold", () => {
    expect(stockLevel(0, 10)).toBe("out");
    expect(stockLevel(10, 10)).toBe("low");
    expect(stockLevel(11, 10)).toBe("ok");
    expect(stockLevel(3, 0)).toBe("ok");
  });
});

describe("colour price override", () => {
  it("priceFor applies the colour's own price", () => {
    expect(priceFor({ price_inr_paise: 449000 }, { price_inr_paise: 479000 })).toBe(479000);
    expect(priceFor({ price_inr_paise: 449000 }, null)).toBe(449000);
    expect(priceFor({ price_inr_paise: null }, { price_inr_paise: 479000 })).toBeNull();
  });
  it("falls back to the model price when the colour has none", () => {
    expect(priceFor({ price_inr_paise: 449000 }, { price_inr_paise: null })).toBe(449000);
    expect(priceFor({ price_inr_paise: 449000 })).toBe(449000);
  });
});

describe("prepaid discount", () => {
  it("is 5% of the subtotal, rounded to the rupee", () => {
    expect(prepaidDiscount(449000)).toBe(22500); // ₹224.50 → ₹225
    expect(prepaidDiscount(1_000_000)).toBe(50000);
    expect(prepaidDiscount(0)).toBe(0);
  });
});

describe("SKU format", () => {
  it("accepts YAL-MODEL-COLOUR codes only", () => {
    expect(isValidSku("YAL-HERI-BOR")).toBe(true);
    expect(isValidSku("YAL-POUD-CRE2")).toBe(true);
    expect(isValidSku("yal-heri-bor")).toBe(false);
    expect(isValidSku("YAL-HERI")).toBe(false);
    expect(isValidSku("HERI-BOR-1")).toBe(false);
  });
});

describe("stock errors", () => {
  it("parses the bags named by the database", () => {
    const msg = "insufficient_stock: The Cerise Shoulder Bag – Cerise, The Jean Satchel – Denim";
    expect(parseStockError(msg)).toEqual(["The Cerise Shoulder Bag – Cerise", "The Jean Satchel – Denim"]);
    expect(parseStockError("duplicate key")).toBeNull();
    expect(parseStockError(undefined)).toBeNull();
  });

  it("writes a clear sold-out sentence", () => {
    expect(soldOutMessage(["The Jean Satchel – Denim"])).toBe(
      "Sorry, The Jean Satchel – Denim just sold out. Please review your bag and try again.",
    );
    expect(soldOutMessage(["A – x", "B – y", "C – z"])).toMatch(/^Sorry, A – x, B – y and C – z just sold out/);
  });

  it("explains staff-limit, return and permission errors", () => {
    expect(stockActionError("adjust_limit: Staff can adjust up to 5 pieces at a time. Ask an admin for larger changes.")).toBe(
      "Staff can adjust up to 5 pieces at a time. Ask an admin for larger changes.",
    );
    expect(stockActionError("return_exceeds_sold: 1 of 1 already returned")).toMatch(/more pieces than were sold/);
    expect(stockActionError("permission denied for function adjust_stock")).toMatch(/permission/);
  });
});

describe("movement filters", () => {
  const id = "0b9e2f6c-3d7a-4c41-9a51-2f7f1c4b9e10";

  it("keeps valid values and drops junk", () => {
    expect(
      parseMovementFilters({ variant: id, type: "sale", user: "nope", from: "2026-11-01", to: "2026-13-45", page: "3" }),
    ).toEqual({ variant: id, type: "sale", user: null, from: "2026-11-01", to: null, page: 3 });
    expect(parseMovementFilters(new URLSearchParams("type=drop table&page=-2"))).toMatchObject({ type: null, page: 1 });
  });

  it("round-trips to a query string", () => {
    expect(filtersToQuery({ type: "adjustment", from: "2026-11-01", page: 2 })).toBe("?type=adjustment&from=2026-11-01&page=2");
    expect(filtersToQuery({})).toBe("");
  });

  it("uses India days, with the end date inclusive", () => {
    expect(dayBounds({ from: "2026-11-01", to: "2026-11-01" })).toEqual({
      gte: "2026-10-31T18:30:00.000Z",
      lt: "2026-11-01T18:30:00.000Z",
    });
  });
});

describe("CSV export", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('DN-1, "urgent"')).toBe('"DN-1, ""urgent"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(-3)).toBe("-3");
  });

  it("neutralises spreadsheet formulas in text", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+91 98")).toBe("'+91 98");
    expect(csvCell("@sum")).toBe("'@sum");
  });

  it("builds a header row and one line per row", () => {
    const csv = toCsv([{ sku: "YAL-HERI-BOR", qty: -1 }], [
      { key: "sku", label: "SKU" },
      { key: "qty", label: "Quantity" },
    ]);
    expect(csv).toBe("SKU,Quantity\r\nYAL-HERI-BOR,-1\r\n");
  });
});
