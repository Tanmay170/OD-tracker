import { describe, expect, it } from "vitest";
import { canAct, isValidRegNo, parseRegNoList, rangesClash, validateDateRange, validateProof } from "@/lib/rules";

describe("Reg. No. validation", () => {
  it("accepts the SRM format, ignoring case and spaces", () => {
    expect(isValidRegNo("RA2311004010123")).toBe(true);
    expect(isValidRegNo("  ra2311004010123 ")).toBe(true);
  });
  it("rejects wrong lengths and prefixes", () => {
    expect(isValidRegNo("RA231100401012")).toBe(false);
    expect(isValidRegNo("RB2311004010123")).toBe(false);
    expect(isValidRegNo("")).toBe(false);
  });
  it("parses a pasted list, splits on commas and new lines, and removes duplicates", () => {
    const r = parseRegNoList("RA2311004010001, ra2311004010002\nRA2311004010001\nbad123");
    expect(r.valid).toEqual(["RA2311004010001", "RA2311004010002"]);
    expect(r.invalid).toEqual(["BAD123"]);
  });
});

describe("approval rules", () => {
  it("lets an FA verify only their own students' pending ODs", () => {
    expect(canAct("FA", "VERIFY", "PENDING", true)).toBe(true);
    expect(canAct("FA", "VERIFY", "PENDING", false)).toBe(false);
    expect(canAct("FA", "VERIFY", "FA_VERIFIED", true)).toBe(false);
    expect(canAct("FA", "APPROVE", "PENDING", true)).toBe(false);
  });
  it("lets the HOD approve only after FA verification", () => {
    expect(canAct("HOD", "APPROVE", "PENDING", false)).toBe(false);
    expect(canAct("HOD", "APPROVE", "FA_VERIFIED", false)).toBe(true);
    expect(canAct("HOD", "REJECT", "PENDING", false)).toBe(true);
    expect(canAct("HOD", "REJECT", "APPROVED", false)).toBe(false);
  });
  it("gives AA and PC view-only access", () => {
    for (const role of ["AA", "PC"] as const) {
      for (const action of ["VERIFY", "APPROVE", "REJECT"] as const) {
        expect(canAct(role, action, "PENDING", true)).toBe(false);
      }
    }
  });
});

describe("dates", () => {
  it("rejects an end date before the start date", () => {
    expect(validateDateRange({ fromDate: "2026-12-10", toDate: "2026-12-09", session: "FULL" })).toMatch(/before/);
  });
  it("only allows half-day ODs on a single day", () => {
    expect(validateDateRange({ fromDate: "2026-12-10", toDate: "2026-12-11", session: "FN" })).toMatch(/single day/);
    expect(validateDateRange({ fromDate: "2026-12-10", toDate: "2026-12-10", session: "FN" })).toBeNull();
  });
  it("caps one request at 15 days", () => {
    expect(validateDateRange({ fromDate: "2026-12-01", toDate: "2026-12-16", session: "FULL" })).toMatch(/15 days/);
    expect(validateDateRange({ fromDate: "2026-12-01", toDate: "2026-12-15", session: "FULL" })).toBeNull();
  });
  it("detects overlapping ODs, but allows FN and AN on the same day", () => {
    const day = (from: string, to: string, session: "FULL" | "FN" | "AN" = "FULL") => ({ fromDate: from, toDate: to, session });
    expect(rangesClash(day("2026-12-10", "2026-12-12"), day("2026-12-12", "2026-12-14"))).toBe(true);
    expect(rangesClash(day("2026-12-10", "2026-12-11"), day("2026-12-12", "2026-12-12"))).toBe(false);
    expect(rangesClash(day("2026-12-10", "2026-12-10", "FN"), day("2026-12-10", "2026-12-10", "AN"))).toBe(false);
    expect(rangesClash(day("2026-12-10", "2026-12-10", "FN"), day("2026-12-10", "2026-12-10", "FULL"))).toBe(true);
  });
});

describe("proof files", () => {
  it("requires proof from students, accepts PDF/PNG/JPG up to 2 MB", () => {
    expect(validateProof(null, true)).toMatch(/Attach/);
    expect(validateProof(null, false)).toBeNull();
    expect(validateProof({ type: "application/pdf", size: 1000 }, true)).toBeNull();
    expect(validateProof({ type: "application/zip", size: 1000 }, true)).toMatch(/PDF/);
    expect(validateProof({ type: "image/png", size: 3 * 1024 * 1024 }, true)).toMatch(/2 MB/);
  });
});
