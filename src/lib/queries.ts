import { getDb, NOW } from "./db";
import { join, raw, sql, type Sql } from "./sql";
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

async function query<T>(q: Sql): Promise<T[]> {
  return (await getDb()).query<T>(q);
}

// ---------- People ----------

export async function getStaffByEmail(email: string) {
  const [row] = await query<StaffUser & { password_hash: string }>(
    sql`SELECT id, name, email, role, password_hash FROM staff WHERE email = ${email.trim().toLowerCase()}`,
  );
  return row;
}

export async function getStaffById(id: number) {
  const [row] = await query<StaffUser>(sql`SELECT id, name, email, role FROM staff WHERE id = ${id}`);
  return row;
}

export function listStaff(role: Role) {
  return query<{ id: number; name: string }>(sql`SELECT id, name FROM staff WHERE role = ${role} ORDER BY name`);
}

export async function getStudent(regNo: string) {
  const [row] = await query<Student>(sql`SELECT * FROM students WHERE reg_no = ${regNo}`);
  return row;
}

export async function upsertStudent(s: Student) {
  await query(sql`
    INSERT INTO students (reg_no, name, branch, section, year, fa_id, aa_id)
    VALUES (${s.reg_no}, ${s.name}, ${s.branch}, ${s.section}, ${s.year}, ${s.fa_id}, ${s.aa_id})
    ON CONFLICT (reg_no) DO UPDATE SET name = excluded.name, branch = excluded.branch,
      section = excluded.section, year = excluded.year, fa_id = excluded.fa_id, aa_id = excluded.aa_id`);
}

// ---------- Creating ODs ----------

/** Returns open (not rejected) ODs of this student whose dates clash with the new range. */
export async function findClashes(regNo: string, range: DateRange) {
  const rows = await query<{ id: number; event_name: string; from_date: string; to_date: string; session: Session }>(sql`
    SELECT o.id, o.event_name, o.from_date, o.to_date, o.session
    FROM od_entries e JOIN od_requests o ON o.id = e.od_id
    WHERE e.reg_no = ${regNo} AND e.status <> 'REJECTED'`);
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

export async function createOd(od: NewOd): Promise<number> {
  return (await getDb()).transaction(async (tx) => {
    const [{ id }] = await tx.query<{ id: number }>(sql`
      INSERT INTO od_requests (event_name, category, organiser, description, from_date, to_date, session, proof_file, source, submitted_by)
      VALUES (${od.eventName}, ${od.category}, ${od.organiser}, ${od.description}, ${od.range.fromDate}, ${od.range.toDate},
        ${od.range.session}, ${od.proofFile}, ${od.source}, ${od.submittedBy})
      RETURNING id`);
    for (const regNo of od.regNos) {
      await tx.query(sql`INSERT INTO od_entries (od_id, reg_no) VALUES (${id}, ${regNo})`);
    }
    return id;
  });
}

// ---------- Staff views ----------

/** Which OD entries a staff member is allowed to see, as a SQL condition. */
function visibility(user: StaffUser): Sql {
  switch (user.role) {
    case "FA":
      return sql`s.fa_id = ${user.id}`;
    case "AA":
      return sql`s.aa_id = ${user.id}`;
    case "PC":
      return sql`(o.category = 'Placement' OR o.submitted_by = ${user.email})`;
    case "HOD":
      return sql`TRUE`;
  }
}

/** Entries waiting on this staff member, as a SQL condition. */
function needsAction(user: StaffUser): Sql {
  if (user.role === "FA") return sql`e.status = 'PENDING' AND s.fa_id = ${user.id}`;
  if (user.role === "HOD") return sql`e.status = 'FA_VERIFIED'`;
  return sql`FALSE`;
}

export interface OdSummary extends OdRequest {
  total: number;
  pending: number;
  verified: number;
  approved: number;
  rejected: number;
  waiting_on_me: number;
}

export function listOdsForStaff(user: StaffUser, onlyMine: boolean, search: string): Promise<OdSummary[]> {
  const q = search.trim();
  const like = `%${q}%`;
  return query<OdSummary>(sql`
    SELECT * FROM (
      SELECT o.*,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE e.status = 'PENDING')::int AS pending,
        COUNT(*) FILTER (WHERE e.status = 'FA_VERIFIED')::int AS verified,
        COUNT(*) FILTER (WHERE e.status = 'APPROVED')::int AS approved,
        COUNT(*) FILTER (WHERE e.status = 'REJECTED')::int AS rejected,
        COUNT(*) FILTER (WHERE ${needsAction(user)})::int AS waiting_on_me
      FROM od_requests o
      JOIN od_entries e ON e.od_id = o.id
      JOIN students s ON s.reg_no = e.reg_no
      WHERE ${visibility(user)}
        AND (${q} = '' OR o.event_name ILIKE ${like} OR e.reg_no ILIKE ${like} OR s.name ILIKE ${like})
      GROUP BY o.id
    ) ods
    ${onlyMine ? raw("WHERE waiting_on_me > 0") : raw("")}
    ORDER BY from_date DESC, id DESC`);
}

export async function getOdForStaff(user: StaffUser, odId: number) {
  if (!Number.isInteger(odId)) return null;
  const [od] = await query<OdRequest>(sql`SELECT * FROM od_requests WHERE id = ${odId}`);
  if (!od) return null;
  const entries = await query<EntryRow>(sql`
    SELECT e.*, s.name, s.section, s.year, s.fa_id, f.name AS fa_name
    FROM od_entries e
    JOIN od_requests o ON o.id = e.od_id
    JOIN students s ON s.reg_no = e.reg_no
    JOIN staff f ON f.id = s.fa_id
    WHERE e.od_id = ${odId} AND ${visibility(user)}
    ORDER BY s.section, e.reg_no`);
  if (entries.length === 0) return null; // nothing here this staff member may see
  return { od, entries };
}

/**
 * Applies VERIFY / APPROVE / REJECT to the chosen entries of one OD.
 * Each entry is checked against the rules on its own; entries the user may not
 * change are skipped and counted, so one bad row never blocks the rest.
 */
export async function applyAction(
  user: StaffUser,
  odId: number,
  entryIds: number[],
  action: Action,
  remarks: string,
): Promise<{ changed: number; skipped: number }> {
  if (entryIds.length === 0) return { changed: 0, skipped: 0 };
  const status = nextStatus(action);
  // Which columns record who acted and when. Fixed names, never user input.
  const by = raw(user.role === "FA" ? "fa_by" : "hod_by");
  const at = raw(user.role === "FA" ? "fa_at" : "hod_at");

  const changed = await (await getDb()).transaction(async (tx) => {
    const rows = await tx.query<{ id: number; status: EntryStatus; fa_id: number }>(sql`
      SELECT e.id, e.status, s.fa_id FROM od_entries e JOIN students s ON s.reg_no = e.reg_no
      WHERE e.od_id = ${odId} AND e.id IN (${join(entryIds)})
      FOR UPDATE OF e`);
    let count = 0;
    for (const row of rows) {
      if (!canAct(user.role, action, row.status, row.fa_id === user.id)) continue;
      const updated = await tx.query(sql`
        UPDATE od_entries SET status = ${status}, ${by} = ${user.email}, ${at} = ${NOW},
          remarks = COALESCE(NULLIF(${remarks}, ''), remarks)
        WHERE id = ${row.id} AND status = ${row.status}
        RETURNING id`);
      count += updated.length;
    }
    return count;
  });
  return { changed, skipped: entryIds.length - changed };
}

/** Approved ODs this staff member can see, for entering into the attendance system. */
export function approvedForExport(user: StaffUser, from: string, to: string) {
  return query<Record<string, string | number>>(sql`
    SELECT e.reg_no, s.name, s.section, s.year, o.event_name, o.category, o.from_date, o.to_date, o.session, e.hod_at
    FROM od_entries e
    JOIN od_requests o ON o.id = e.od_id
    JOIN students s ON s.reg_no = e.reg_no
    WHERE e.status = 'APPROVED' AND ${visibility(user)}
      AND o.to_date >= ${from} AND o.from_date <= ${to}
    ORDER BY o.from_date, s.section, e.reg_no`);
}

// ---------- Student tracking ----------

export type StudentOd = Pick<
  OdRequest,
  "id" | "event_name" | "category" | "organiser" | "from_date" | "to_date" | "session" | "source" | "created_at"
> & { status: EntryStatus; fa_at: string | null; hod_at: string | null; remarks: string | null };

export function listOdsForStudent(regNo: string) {
  return query<StudentOd>(sql`
    SELECT o.id, o.event_name, o.category, o.organiser, o.from_date, o.to_date, o.session, o.source,
      o.created_at, e.status, e.fa_at, e.hod_at, e.remarks
    FROM od_entries e JOIN od_requests o ON o.id = e.od_id
    WHERE e.reg_no = ${regNo}
    ORDER BY o.from_date DESC, o.id DESC`);
}

// ---------- Proof files ----------

export async function saveProofFile(name: string, contentType: string, data: Buffer) {
  await query(sql`INSERT INTO proofs (name, content_type, data) VALUES (${name}, ${contentType}, ${data})`);
}

export async function getProofFile(name: string) {
  const [row] = await query<{ content_type: string; data: Uint8Array }>(
    sql`SELECT content_type, data FROM proofs WHERE name = ${name}`,
  );
  return row;
}
