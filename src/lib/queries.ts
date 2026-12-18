import { getDb, NOW } from "./db";
import { join, raw, sql, type Sql } from "./sql";
import type { StaffUser } from "./auth";
import {
  canAct,
  isApprover,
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
  decided_by: string | null;
  decided_role: Role | null;
  decided_at: string | null;
  decided_name: string | null;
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

/** Looks up many Reg. Nos. at once (for a department list), keyed by Reg. No. */
export async function getStudents(regNos: string[]) {
  if (regNos.length === 0) return new Map<string, Student>();
  const rows = await query<Student>(sql`SELECT * FROM students WHERE reg_no IN (${join(regNos)})`);
  return new Map(rows.map((r) => [r.reg_no, r]));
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

/**
 * Which OD entries a staff member can see, as a SQL condition.
 * AA, Placement Coordinator and HOD share one department queue: whoever is free acts.
 * An FA sees only their own students.
 */
function visibility(user: StaffUser): Sql {
  return isApprover(user.role) ? sql`TRUE` : sql`s.fa_id = ${user.id}`;
}

/** Entries waiting on this staff member, as a SQL condition. */
function needsAction(user: StaffUser): Sql {
  return isApprover(user.role) ? sql`e.status = 'PENDING'` : sql`FALSE`;
}

export interface OdSummary extends OdRequest {
  total: number;
  pending: number;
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
    SELECT e.*, s.name, s.section, s.year, s.fa_id, f.name AS fa_name, d.name AS decided_name
    FROM od_entries e
    JOIN od_requests o ON o.id = e.od_id
    JOIN students s ON s.reg_no = e.reg_no
    JOIN staff f ON f.id = s.fa_id
    LEFT JOIN staff d ON d.email = e.decided_by
    WHERE e.od_id = ${odId} AND ${visibility(user)}
    ORDER BY s.section, e.reg_no`);
  if (entries.length === 0) return null; // nothing here this staff member may see
  return { od, entries };
}

/**
 * Approves or rejects the chosen students on one OD.
 * Any AA, Placement Coordinator or HOD may act. Rows are locked while being changed,
 * so if two approvers act at the same moment, the first decides and the second's
 * attempt on that student is skipped (counted, never overwritten).
 */
export async function applyAction(
  user: StaffUser,
  odId: number,
  entryIds: number[],
  action: Action,
  remarks: string,
): Promise<{ changed: number; skipped: number }> {
  if (entryIds.length === 0 || !isApprover(user.role)) return { changed: 0, skipped: entryIds.length };
  const status = nextStatus(action);

  const changed = await (await getDb()).transaction(async (tx) => {
    const rows = await tx.query<{ id: number; status: EntryStatus }>(sql`
      SELECT id, status FROM od_entries
      WHERE od_id = ${odId} AND id IN (${join(entryIds)})
      FOR UPDATE`);
    let count = 0;
    for (const row of rows) {
      if (!canAct(user.role, action, row.status)) continue;
      const updated = await tx.query(sql`
        UPDATE od_entries SET status = ${status}, decided_by = ${user.email}, decided_role = ${user.role},
          decided_at = ${NOW}, remarks = COALESCE(NULLIF(${remarks}, ''), remarks)
        WHERE id = ${row.id} AND status = 'PENDING'
        RETURNING id`);
      count += updated.length;
    }
    return count;
  });
  return { changed, skipped: entryIds.length - changed };
}

/** An FA's view: each of their students with an OD, its dates and occasion. */
export interface FaEntry {
  od_id: number;
  reg_no: string;
  name: string;
  section: string;
  year: number;
  event_name: string;
  category: Category;
  organiser: string;
  from_date: string;
  to_date: string;
  session: Session;
  status: EntryStatus;
}

export function listEntriesForFa(user: StaffUser, from: string, to: string, search: string) {
  const q = search.trim();
  const like = `%${q}%`;
  return query<FaEntry>(sql`
    SELECT o.id AS od_id, e.reg_no, s.name, s.section, s.year, o.event_name, o.category, o.organiser,
      o.from_date, o.to_date, o.session, e.status
    FROM od_entries e
    JOIN od_requests o ON o.id = e.od_id
    JOIN students s ON s.reg_no = e.reg_no
    WHERE s.fa_id = ${user.id}
      AND o.to_date >= ${from} AND o.from_date <= ${to}
      AND (${q} = '' OR o.event_name ILIKE ${like} OR e.reg_no ILIKE ${like} OR s.name ILIKE ${like})
    ORDER BY o.from_date, s.section, e.reg_no`);
}

/** Approved ODs this staff member can see, for entering into the attendance system. */
export function approvedForExport(user: StaffUser, from: string, to: string) {
  return query<Record<string, string | number>>(sql`
    SELECT e.reg_no, s.name, s.section, s.year, o.event_name, o.category, o.from_date, o.to_date, o.session,
      e.decided_at, d.name AS approved_by
    FROM od_entries e
    JOIN od_requests o ON o.id = e.od_id
    JOIN students s ON s.reg_no = e.reg_no
    LEFT JOIN staff d ON d.email = e.decided_by
    WHERE e.status = 'APPROVED' AND ${visibility(user)}
      AND o.to_date >= ${from} AND o.from_date <= ${to}
    ORDER BY o.from_date, s.section, e.reg_no`);
}

// ---------- Student tracking ----------

export type StudentOd = Pick<
  OdRequest,
  "id" | "event_name" | "category" | "organiser" | "from_date" | "to_date" | "session" | "source" | "created_at"
> & {
  status: EntryStatus;
  decided_at: string | null;
  decided_role: Role | null;
  decided_name: string | null;
  remarks: string | null;
};

export function listOdsForStudent(regNo: string) {
  return query<StudentOd>(sql`
    SELECT o.id, o.event_name, o.category, o.organiser, o.from_date, o.to_date, o.session, o.source,
      o.created_at, e.status, e.decided_at, e.decided_role, d.name AS decided_name, e.remarks
    FROM od_entries e JOIN od_requests o ON o.id = e.od_id
    LEFT JOIN staff d ON d.email = e.decided_by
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
