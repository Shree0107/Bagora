import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-path";

describe("safeNextPath (open-redirect guard)", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/account")).toBe("/account");
    expect(safeNextPath("/checkout?step=2")).toBe("/checkout?step=2");
    expect(safeNextPath("/products/the-heritage-tote#reviews")).toBe("/products/the-heritage-tote#reviews");
  });

  it("rejects other sites in every disguise", () => {
    for (const bad of [
      "//evil.com",
      "/\\evil.com",
      "/\\/evil.com",
      "\\\\evil.com",
      "https://evil.com",
      "http:/evil.com",
      "javascript:alert(1)",
      "/\tevil.com",
      "/\nevil.com",
      " /account",
      "evil.com",
      "",
    ]) {
      expect(safeNextPath(bad), bad).toBe("/account");
    }
  });

  it("rejects non-strings and very long values, using the fallback", () => {
    expect(safeNextPath(null, "/")).toBe("/");
    expect(safeNextPath(42, "/")).toBe("/");
    expect(safeNextPath(`/${"a".repeat(600)}`, "/")).toBe("/");
  });
});
