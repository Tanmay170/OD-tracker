import { getDb } from "./db";
import type { StaffUser } from "./auth";
import {
  canAct,
  nextStatus,
  rangesClash,
  type Action,
  type Category,
  type DateRange,
  type EntryStatus,
  type Role,
  type Session,
} from "./rules";

export interface Student {
  reg_no: string;
  name: string;
  branch: string;
  section: string;
  year: number;
  fa_id: number;
  aa_id: number;
}

export interface OdRequest {
  id: number;
  event_name: string;
  category: Category;
  organiser: string;
  description: string;
  from_date: string;
  to_date: string;
  session: Session;
  proof_file: string | null;
  source: "STUDENT" | "DEPT";
  submitted_by: string;
  created_at: string;
}

export interface EntryRow {
  id: number;
  od_id: number;
  reg_no: string;
  status: EntryStatus;
  fa_by: string | null;
  fa_at: string | null;
  hod_by: string | null;
  hod_at: string | null;
  remarks: string | null;
  name: string;
  section: string;
  year: number;
  fa_id: number;
  fa_name: string;
}

// ---------- People ----------

export function getStaffByEmail(email: string) {
  return getDb()
    .prepare("SELECT id, name, email, role, password_hash FROM staff WHERE email = ?")
    .get(email.trim().toLowerCase()) as (StaffUser & { password_hash: string }) | undefined;
}

export function listStaff(role: Role) {
  return getDb()
    .prepare("SELECT id, name FROM staff WHERE role = ? ORDER BY name")
    .all(role) as { id: number; name: string }[];
}

export function getStudent(regNo: string) {
  return getDb().prepare("SELECT * FROM students WHERE reg_no = ?").get(regNo) as Student | undefined;
}

export function upsertStudent(s: Student) {
  getDb()
    .prepare(
      `INSERT INTO students (reg_no, name, branch, section, year, fa_id, aa_id)
       VALUES (@reg_no, @name, @branch, @section, @year, @fa_id, @aa_id)
       ON CONFLICT(reg_no) DO UPDATE SET name = excluded.name, branch = excluded.branch,
         section = excluded.section, year = excluded.year, fa_id = excluded.fa_id, aa_id = excluded.aa_id`,
    )
    .run(s);
}

// ---------- Creating ODs ----------

/** Returns open (not rejected) ODs of this student whose dates clash with the new range. */
export function findClashes(regNo: string, range: DateRange) {
  const rows = getDb()
    .prepare(
      `SELECT o.id, o.event_name, o.from_date, o.to_date, o.session
       FROM od_entries e JOIN od_requests o ON o.id = e.od_id
       WHERE e.reg_no = ? AND e.status != 'REJECTED'`,
    )
    .all(regNo) as { id: number; event_name: string; from_date: string; to_date: string; session: Session }[];
  return rows.filter((r) => rangesClash(range, { fromDate: r.from_date, toDate: r.to_date, session: r.session }));
}

export interface NewOd {
  eventName: string;
  category: Category;
  organiser: string;
  description: string;
  range: DateRange;
  proofFile: string | null;
  source: "STUDENT" | "DEPT";
  submittedBy: string;
  regNos: string[];
}

export function createOd(od: NewOd): number {
  const d = getDb();
  return d.transaction(() => {
    const id = d
      .prepare(
        `INSERT INTO od_requests (event_name, category, organiser, description, from_date, to_date, session, proof_file, source, submitted_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        od.eventName, od.category, od.organiser, od.description, od.range.fromDate, od.range.toDate,
        od.range.session, od.proofFile, od.source, od.submittedBy,
      ).lastInsertRowid as number;
    const insert = d.prepare("INSERT INTO od_entries (od_id, reg_no) VALUES (?, ?)");
    for (const regNo of od.regNos) insert.run(id, regNo);
    return id;
  })();
}

// ---------- Staff views ----------

/** Which OD entries a staff member is allowed to see, as a SQL condition. */
function visibility(user: StaffUser): { sql: string; params: (string | number)[] } {
  switch (user.role) {
    case "FA":
      return { sql: "s.fa_id = ?", params: [user.id] };
    case "AA":
      return { sql: "s.aa_id = ?", params: [user.id] };
    case "PC":
      return { sql: "(o.category = 'Placement' OR o.submitted_by = ?)", params: [user.email] };
    case "HOD":
      return { sql: "1 = 1", params: [] };
  }
}

/** Entries waiting on this staff member, as a SQL condition. */
function needsAction(user: StaffUser): { sql: string; params: (string | number)[] } {
  if (user.role === "FA") return { sql: "e.status = 'PENDING' AND s.fa_id = ?", params: [user.id] };
  if (user.role === "HOD") return { sql: "e.status = 'FA_VERIFIED'", params: [] };
  return { sql: "0 = 1", params: [] };
}

export interface OdSummary extends OdRequest {
  total: number;
  pending: number;
  verified: number;
  approved: number;
  rejected: number;
  waiting_on_me: number;
}

export function listOdsForStaff(user: StaffUser, onlyMine: boolean, search: string): OdSummary[] {
  const vis = visibility(user);
  const act = needsAction(user);
  const like = `%${search.trim()}%`;
  return getDb()
    .prepare(
      `SELECT o.*,
         COUNT(*) AS total,
         SUM(e.status = 'PENDING') AS pending,
         SUM(e.status = 'FA_VERIFIED') AS verified,
         SUM(e.status = 'APPROVED') AS approved,
         SUM(e.status = 'REJECTED') AS rejected,
         SUM(CASE WHEN ${act.sql} THEN 1 ELSE 0 END) AS waiting_on_me
       FROM od_requests o
       JOIN od_entries e ON e.od_id = o.id
       JOIN students s ON s.reg_no = e.reg_no
       WHERE ${vis.sql}
         AND (? = '' OR o.event_name LIKE ? OR e.reg_no LIKE ? OR s.name LIKE ?)
       GROUP BY o.id
       ${onlyMine ? "HAVING waiting_on_me > 0" : ""}
       ORDER BY o.from_date DESC, o.id DESC`,
    )
    .all(...act.params, ...vis.params, search.trim(), like, like, like) as OdSummary[];
}

export function getOdForStaff(user: StaffUser, odId: number) {
  const d = getDb();
  const od = d.prepare("SELECT * FROM od_requests WHERE id = ?").get(odId) as OdRequest | undefined;
  if (!od) return null;
  const vis = visibility(user);
  const entries = d
    .prepare(
      `SELECT e.*, s.name, s.section, s.year, s.fa_id, f.name AS fa_name
       FROM od_entries e
       JOIN od_requests o ON o.id = e.od_id
       JOIN students s ON s.reg_no = e.reg_no
       JOIN staff f ON f.id = s.fa_id
       WHERE e.od_id = ? AND ${vis.sql}
       ORDER BY s.section, e.reg_no`,
    )
    .all(odId, ...vis.params) as EntryRow[];
  if (entries.length === 0) return null; // nothing here this staff member may see
  return { od, entries };
}

/**
 * Applies VERIFY / APPROVE / REJECT to the chosen entries of one OD.
 * Each entry is checked against the rules on its own; entries the user may not
 * change are skipped and counted, so one bad row never blocks the rest.
 */
export function applyAction(
  user: StaffUser,
  odId: number,
  entryIds: number[],
  action: Action,
  remarks: string,
): { changed: number; skipped: number } {
  const d = getDb();
  const rows = d
    .prepare(
      `SELECT e.id, e.status, s.fa_id FROM od_entries e JOIN students s ON s.reg_no = e.reg_no
       WHERE e.od_id = ? AND e.id IN (${entryIds.map(() => "?").join(",") || "NULL"})`,
    )
    .all(odId, ...entryIds) as { id: number; status: EntryStatus; fa_id: number }[];

  const status = nextStatus(action);
  const byColumn = user.role === "FA" ? "fa" : "hod";
  const update = d.prepare(
    `UPDATE od_entries SET status = ?, ${byColumn}_by = ?, ${byColumn}_at = datetime('now'),
       remarks = CASE WHEN ? = '' THEN remarks ELSE ? END
     WHERE id = ? AND status = ?`,
  );

  let changed = 0;
  d.transaction(() => {
    for (const row of rows) {
      if (!canAct(user.role, action, row.status, row.fa_id === user.id)) continue;
      changed += update.run(status, user.email, remarks, remarks, row.id, row.status).changes;
    }
  })();
  return { changed, skipped: entryIds.length - changed };
}

/** Approved ODs this staff member can see, for entering into the attendance system. */
export function approvedForExport(user: StaffUser, from: string, to: string) {
  const vis = visibility(user);
  return getDb()
    .prepare(
      `SELECT e.reg_no, s.name, s.section, s.year, o.event_name, o.category, o.from_date, o.to_date, o.session, e.hod_at
       FROM od_entries e
       JOIN od_requests o ON o.id = e.od_id
       JOIN students s ON s.reg_no = e.reg_no
       WHERE e.status = 'APPROVED' AND ${vis.sql}
         AND o.to_date >= ? AND o.from_date <= ?
       ORDER BY o.from_date, s.section, e.reg_no`,
    )
    .all(...vis.params, from, to) as Record<string, string | number>[];
}

// ---------- Student tracking ----------

export function listOdsForStudent(regNo: string) {
  return getDb()
    .prepare(
      `SELECT o.id, o.event_name, o.category, o.organiser, o.from_date, o.to_date, o.session, o.source,
         o.created_at, e.status, e.fa_at, e.hod_at, e.remarks
       FROM od_entries e JOIN od_requests o ON o.id = e.od_id
       WHERE e.reg_no = ?
       ORDER BY o.from_date DESC, o.id DESC`,
    )
    .all(regNo) as (Pick<
      OdRequest,
      "id" | "event_name" | "category" | "organiser" | "from_date" | "to_date" | "session" | "source" | "created_at"
    > & { status: EntryStatus; fa_at: string | null; hod_at: string | null; remarks: string | null })[];
}
