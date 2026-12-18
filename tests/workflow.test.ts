// End-to-end check of the approval workflow against a real database:
// the built-in PostgreSQL (PGlite) by default, or a PostgreSQL server when
// TEST_DATABASE_URL is set (an empty, throwaway database: the test fills it).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { StaffUser } from "@/lib/auth";

if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "od-test-"));

type Q = typeof import("@/lib/queries");
let q: Q;
const people: Record<string, StaffUser> = {};
const staff = (email: string) => people[email];

beforeAll(async () => {
  q = await import("@/lib/queries");
  for (const email of ["hod@ece.demo", "fa.a@ece.demo", "fa.b@ece.demo", "aa@ece.demo", "pc@ece.demo"]) {
    const s = (await q.getStaffByEmail(email))!;
    people[email] = { id: s.id, name: s.name, email: s.email, role: s.role };
  }
});

const entryIds = async (email: string, odId: number) =>
  (await q.getOdForStaff(staff(email), odId))!.entries.map((e) => e.id);
const statusFor = async (regNo: string, odId: number) =>
  (await q.listOdsForStudent(regNo)).find((o) => o.id === odId)!;

describe("department OD for several students", () => {
  let odId: number;

  it("loads the sample data on first use", async () => {
    expect((await q.listStaff("FA")).map((s) => s.name)).toEqual(["Dr. Arjun Nair", "Ms. Kavya Reddy"]);
    expect((await q.getStudent("RA2311004010001"))?.name).toBe("Aditi Sharma");
  });

  it("creates one pending entry per student", async () => {
    odId = await q.createOd({
      eventName: "Test process", category: "Placement", organiser: "Placement Cell", description: "",
      range: { fromDate: "2027-01-05", toDate: "2027-01-05", session: "FULL" },
      proofFile: null, source: "DEPT", submittedBy: "pc@ece.demo",
      regNos: ["RA2311004010004", "RA2311004010005", "RA2311004010009"],
    });
    const hod = (await q.getOdForStaff(staff("hod@ece.demo"), odId))!;
    expect(hod.entries).toHaveLength(3);
    expect(hod.entries.every((e) => e.status === "PENDING")).toBe(true);
  });

  it("puts it in the queue of every AA, Placement Coordinator and HOD", async () => {
    for (const email of ["aa@ece.demo", "pc@ece.demo", "hod@ece.demo"]) {
      const row = (await q.listOdsForStaff(staff(email), true, "")).find((o) => o.id === odId)!;
      expect(row).toMatchObject({ total: 3, pending: 3, waiting_on_me: 3 });
    }
    expect((await q.listOdsForStaff(staff("hod@ece.demo"), false, "test PROCESS")).map((o) => o.id)).toEqual([odId]);
  });

  it("shows each FA only their own students, with nothing for them to act on", async () => {
    const regsFor = async (email: string) => (await q.getOdForStaff(staff(email), odId))!.entries.map((e) => e.reg_no);
    expect(await regsFor("fa.a@ece.demo")).toEqual(["RA2311004010004", "RA2311004010005"]);
    expect(await regsFor("fa.b@ece.demo")).toEqual(["RA2311004010009"]);
    expect(await q.listOdsForStaff(staff("fa.a@ece.demo"), true, "")).toEqual([]);
  });

  it("lists an FA's students by date and occasion", async () => {
    const rows = await q.listEntriesForFa(staff("fa.b@ece.demo"), "2027-01-01", "2027-01-31", "");
    expect(rows.map((r) => [r.reg_no, r.event_name, r.from_date])).toEqual([["RA2311004010009", "Test process", "2027-01-05"]]);
    expect(await q.listEntriesForFa(staff("fa.b@ece.demo"), "2027-02-01", "2027-02-28", "")).toEqual([]);
  });

  it("does not let an FA approve or reject", async () => {
    const all = await entryIds("hod@ece.demo", odId);
    expect(await q.applyAction(staff("fa.a@ece.demo"), odId, all, "APPROVE", "")).toEqual({ changed: 0, skipped: 3 });
    expect((await statusFor("RA2311004010004", odId)).status).toBe("PENDING");
  });

  it("lets whichever approver is free decide, and records who did", async () => {
    const [first] = await entryIds("hod@ece.demo", odId);
    expect(await q.applyAction(staff("aa@ece.demo"), odId, [first], "APPROVE", "")).toEqual({ changed: 1, skipped: 0 });
    const done = await statusFor("RA2311004010004", odId);
    expect(done).toMatchObject({ status: "APPROVED", decided_role: "AA", decided_name: "Dr. Rohan Das" });
    expect(done.decided_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  it("skips students someone else already decided", async () => {
    const all = await entryIds("hod@ece.demo", odId);
    expect(await q.applyAction(staff("pc@ece.demo"), odId, all.slice(0, 2), "APPROVE", "")).toEqual({ changed: 1, skipped: 1 });
    expect((await statusFor("RA2311004010004", odId)).decided_role).toBe("AA");
    expect((await statusFor("RA2311004010005", odId)).decided_role).toBe("PC");
  });

  it("shows the student the rejection reason", async () => {
    const [entry] = await entryIds("fa.b@ece.demo", odId);
    await q.applyAction(staff("hod@ece.demo"), odId, [entry], "REJECT", "Not on the volunteer list");
    const mine = await statusFor("RA2311004010009", odId);
    expect(mine).toMatchObject({ status: "REJECTED", remarks: "Not on the volunteer list", decided_role: "HOD" });
  });

  it("flags a clashing OD for the same student, but ignores rejected ones", async () => {
    const range = { fromDate: "2027-01-05", toDate: "2027-01-06", session: "FULL" as const };
    expect(await q.findClashes("RA2311004010004", range)).toHaveLength(1);
    expect(await q.findClashes("RA2311004010009", range)).toHaveLength(0);
  });

  it("exports only approved ODs, with who approved them", async () => {
    const rows = await q.approvedForExport(staff("hod@ece.demo"), "2027-01-01", "2027-01-31");
    expect(rows.map((r) => r.reg_no).sort()).toEqual(["RA2311004010004", "RA2311004010005"]);
    expect(rows.every((r) => typeof r.approved_by === "string")).toBe(true);
  });

  it("stores and returns proof files byte for byte", async () => {
    const bytes = Buffer.from("%PDF-1.4 test proof");
    await q.saveProofFile("00000000-0000-0000-0000-000000000000.pdf", "application/pdf", bytes);
    const back = (await q.getProofFile("00000000-0000-0000-0000-000000000000.pdf"))!;
    expect(back.content_type).toBe("application/pdf");
    expect(Buffer.from(back.data).equals(bytes)).toBe(true);
  });

  it("treats search text as data, not SQL", async () => {
    expect(await q.listOdsForStaff(staff("hod@ece.demo"), false, "'; DROP TABLE staff; --")).toEqual([]);
    expect(await q.getStaffByEmail("hod@ece.demo")).toBeTruthy();
  });
});
