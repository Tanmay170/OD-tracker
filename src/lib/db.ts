import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "./password";

// One SQLite file holds everything, so the app runs with no database server.
// On Vercel the app folder is read-only and only /tmp can be written, so the
// database lives there. /tmp is temporary: the demo data resets when Vercel
// starts a fresh server.
export const IS_TEMPORARY_STORAGE = !process.env.DATA_DIR && Boolean(process.env.VERCEL);
export const DATA_DIR =
  process.env.DATA_DIR ?? (IS_TEMPORARY_STORAGE ? "/tmp/od-tracker" : path.join(process.cwd(), "data"));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const SAMPLE_DIR = path.join(process.cwd(), "sample-data");
export const DEMO_PASSWORD = "demo123";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS staff (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('FA','AA','PC','HOD'))
);

-- Department roster. Reg. No. is the student's unique ID everywhere in the app.
CREATE TABLE IF NOT EXISTS students (
  reg_no  TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  branch  TEXT NOT NULL,
  section TEXT NOT NULL,
  year    INTEGER NOT NULL,
  fa_id   INTEGER NOT NULL REFERENCES staff(id),
  aa_id   INTEGER NOT NULL REFERENCES staff(id)
);

-- One row per OD event or process (a student request, or a department upload).
CREATE TABLE IF NOT EXISTS od_requests (
  id           INTEGER PRIMARY KEY,
  event_name   TEXT NOT NULL,
  category     TEXT NOT NULL CHECK (category IN ('Volunteer','Participation','Placement','Other')),
  organiser    TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  from_date    TEXT NOT NULL,
  to_date      TEXT NOT NULL,
  session      TEXT NOT NULL CHECK (session IN ('FULL','FN','AN')),
  proof_file   TEXT,
  source       TEXT NOT NULL CHECK (source IN ('STUDENT','DEPT')),
  submitted_by TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per student on an OD. Each student is approved separately,
-- because the students on one department OD can have different FAs.
CREATE TABLE IF NOT EXISTS od_entries (
  id          INTEGER PRIMARY KEY,
  od_id       INTEGER NOT NULL REFERENCES od_requests(id) ON DELETE CASCADE,
  reg_no      TEXT NOT NULL REFERENCES students(reg_no),
  status      TEXT NOT NULL DEFAULT 'PENDING'
              CHECK (status IN ('PENDING','FA_VERIFIED','APPROVED','REJECTED')),
  fa_by       TEXT,
  fa_at       TEXT,
  hod_by      TEXT,
  hod_at      TEXT,
  remarks     TEXT,
  UNIQUE (od_id, reg_no)
);
CREATE INDEX IF NOT EXISTS idx_entries_reg ON od_entries(reg_no);
`;

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  db = new Database(path.join(DATA_DIR, "od-tracker.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM staff").get() as { n: number };
  if (n === 0) seed(db);
  return db;
}

function readCsv(file: string): Record<string, string>[] {
  const [header, ...rows] = fs
    .readFileSync(path.join(SAMPLE_DIR, file), "utf8")
    .trim()
    .split(/\r?\n/);
  const cols = header.split(",");
  return rows.map((row) => {
    const values = row.split(",");
    return Object.fromEntries(cols.map((c, i) => [c.trim(), (values[i] ?? "").trim()]));
  });
}

/** Loads demo staff, the student roster and a few example ODs on first run. */
function seed(d: Database.Database) {
  const hash = hashPassword(DEMO_PASSWORD);
  const insertStaff = d.prepare("INSERT INTO staff (name, email, password_hash, role) VALUES (?, ?, ?, ?)");
  const insertStudent = d.prepare(
    `INSERT INTO students (reg_no, name, branch, section, year, fa_id, aa_id)
     VALUES (?, ?, ?, ?, ?, (SELECT id FROM staff WHERE email = ?), (SELECT id FROM staff WHERE email = ?))`,
  );
  const insertOd = d.prepare(
    `INSERT INTO od_requests (event_name, category, organiser, description, from_date, to_date, session, source, submitted_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertEntry = d.prepare(
    `INSERT INTO od_entries (od_id, reg_no, status, fa_by, fa_at, hod_by, hod_at, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  d.transaction(() => {
    for (const s of readCsv("staff.csv")) insertStaff.run(s.name, s.email, hash, s.role);
    for (const s of readCsv("students.csv")) {
      insertStudent.run(s.reg_no, s.name, s.branch, s.section, Number(s.year), s.fa_email, s.aa_email);
    }

    // A placement process handled by 5 volunteers, uploaded by the placement coordinator.
    const placement = insertOd.run(
      "Campus drive – volunteer team", "Placement", "Placement Cell, ECE",
      "Managed registration desk and test hall for the on-campus drive.",
      "2026-12-08", "2026-12-08", "FULL", "DEPT", "pc@ece.demo",
    ).lastInsertRowid;
    const now = "2026-12-09 10:00:00";
    insertEntry.run(placement, "RA2311004010001", "APPROVED", "fa.a@ece.demo", now, "hod@ece.demo", now, null);
    insertEntry.run(placement, "RA2311004010002", "FA_VERIFIED", "fa.a@ece.demo", now, null, null, null);
    insertEntry.run(placement, "RA2311004010006", "PENDING", null, null, null, null, null);
    insertEntry.run(placement, "RA2311004010007", "PENDING", null, null, null, null, null);
    insertEntry.run(placement, "RA2311004010003", "PENDING", null, null, null, null, null);

    // A student's own request for an event they took part in.
    const hackathon = insertOd.run(
      "Inter-college hackathon", "Participation", "IIT Madras – Shaastra",
      "Team of 3, 24-hour hackathon.", "2026-12-15", "2026-12-16", "FULL", "STUDENT", "RA2311004010004",
    ).lastInsertRowid;
    insertEntry.run(hackathon, "RA2311004010004", "PENDING", null, null, null, null, null);

    const rejected = insertOd.run(
      "Department symposium – stage crew", "Volunteer", "ECE Association",
      "", "2026-12-10", "2026-12-10", "AN", "STUDENT", "RA2311004010008",
    ).lastInsertRowid;
    insertEntry.run(rejected, "RA2311004010008", "REJECTED", "fa.b@ece.demo", now, null, null,
      "Name is not on the organiser's volunteer list. Please get it confirmed and apply again.");
  })();
}
