// End-to-end check of the approval workflow against a real, temporary SQLite database.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "od-test-"));

type Q = typeof import("@/lib/queries");
let q: Q;
const staff = (email: string) => {
  const s = q.getStaffByEmail(email)!;
  return { id: s.id, name: s.name, email: s.email, role: s.role };
};

beforeAll(async () => {
  q = await import("@/lib/queries");
});

describe("department OD for several students", () => {
  let odId: number;

  it("creates one entry per student, each starting at the FA step", () => {
    odId = q.createOd({
      eventName: "Test process", category: "Placement", organiser: "Placement Cell", description: "",
      range: { fromDate: "2027-01-05", toDate: "2027-01-05", session: "FULL" },
      proofFile: null, source: "DEPT", submittedBy: "pc@ece.demo",
      regNos: ["RA2311004010004", "RA2311004010005", "RA2311004010009"],
    });
    const hod = q.getOdForStaff(staff("hod@ece.demo"), odId)!;
    expect(hod.entries).toHaveLength(3);
    expect(hod.entries.every((e) => e.status === "PENDING")).toBe(true);
  });

  it("shows each FA only their own students", () => {
    expect(q.getOdForStaff(staff("fa.a@ece.demo"), odId)!.entries.map((e) => e.reg_no)).toEqual(["RA2311004010004", "RA2311004010005"]);
    expect(q.getOdForStaff(staff("fa.b@ece.demo"), odId)!.entries.map((e) => e.reg_no)).toEqual(["RA2311004010009"]);
  });

  it("skips entries that belong to another FA", () => {
    const all = q.getOdForStaff(staff("hod@ece.demo"), odId)!.entries.map((e) => e.id);
    const result = q.applyAction(staff("fa.a@ece.demo"), odId, all, "VERIFY", "");
    expect(result).toEqual({ changed: 2, skipped: 1 });
  });

  it("does not let the HOD approve before the FA has verified", () => {
    const all = q.getOdForStaff(staff("hod@ece.demo"), odId)!.entries.map((e) => e.id);
    const result = q.applyAction(staff("hod@ece.demo"), odId, all, "APPROVE", "");
    expect(result).toEqual({ changed: 2, skipped: 1 });
    const statuses = q.listOdsForStudent("RA2311004010009").find((o) => o.id === odId)!.status;
    expect(statuses).toBe("PENDING");
    expect(q.listOdsForStudent("RA2311004010004").find((o) => o.id === odId)!.status).toBe("APPROVED");
  });

  it("shows the student the rejection reason", () => {
    const entry = q.getOdForStaff(staff("fa.b@ece.demo"), odId)!.entries[0];
    q.applyAction(staff("fa.b@ece.demo"), odId, [entry.id], "REJECT", "Not on the volunteer list");
    const mine = q.listOdsForStudent("RA2311004010009").find((o) => o.id === odId)!;
    expect(mine.status).toBe("REJECTED");
    expect(mine.remarks).toBe("Not on the volunteer list");
  });

  it("flags a clashing OD for the same student, but ignores rejected ones", () => {
    const range = { fromDate: "2027-01-05", toDate: "2027-01-06", session: "FULL" as const };
    expect(q.findClashes("RA2311004010004", range)).toHaveLength(1);
    expect(q.findClashes("RA2311004010009", range)).toHaveLength(0);
  });

  it("gives view-only roles no way to change status", () => {
    const all = q.getOdForStaff(staff("hod@ece.demo"), odId)!.entries.map((e) => e.id);
    expect(q.applyAction(staff("aa@ece.demo"), odId, all, "APPROVE", "").changed).toBe(0);
    expect(q.applyAction(staff("pc@ece.demo"), odId, all, "REJECT", "x").changed).toBe(0);
  });

  it("exports only approved ODs", () => {
    const rows = q.approvedForExport(staff("hod@ece.demo"), "2027-01-01", "2027-01-31");
    expect(rows.map((r) => r.reg_no).sort()).toEqual(["RA2311004010004", "RA2311004010005"]);
  });
});
