# Department OD Tracker

A web app for applying for, approving and tracking **On-Duty (OD) requests inside a department**: volunteer
work, event participation and placement processes.

Built for the VARNIO Smart Campus Challenge.

## The problem

Department ODs are the hardest to track. A student volunteers for a department process or represents the
department at an event, and then:

- the request goes around on paper or WhatsApp, and nobody can see which step it's stuck at;
- when 5 students worked on one process, someone has to chase 5 separate approvals, often from different FAs;
- students only find out an OD was never put on when their attendance drops below 75%.

## What it does

| Who | Can do |
|---|---|
| **Student** | Apply with Reg. No., name, branch, section, year, FA, AA, event details, dates and proof. Track every OD by Reg. No., including ones the department applied for on their behalf. |
| **Faculty Advisor (FA)** | See only their own students' ODs. Verify or reject (with a reason the student can see). |
| **HOD** | Sees all ODs. Gives final approval after the FA verifies. Can upload department ODs. |
| **Placement Coordinator (PC)** | Uploads ODs for placement processes in bulk; sees placement ODs. View-only on approval. |
| **Academic Advisor (AA)** | Sees their students' ODs. View-only. |

**How an OD moves:** `Waiting for FA` → `Waiting for HOD` → `Approved` (or `Rejected` at any open step, with remarks).

**Department upload:** paste a list of Reg. Nos. (e.g. the 5 students who ran a process). Each student gets
their own entry, which goes to **their own** FA, so one FA's delay never holds up the others.

### Checks built in

- Reg. No. format (`RA` + 13 digits), duplicates removed from pasted lists, unknown students rejected.
- **Clash detection:** a student can't have two open ODs on the same dates (FN and AN on the same day are allowed).
- Half-day ODs must be a single day; one request covers at most 15 days.
- Proof: PDF, PNG or JPG up to 2 MB, required from students; only signed-in staff can open it.
- Approval rules are checked on the server for every student row, so the UI can't be bypassed.
- **CSV export** of approved ODs for a date range, for marking attendance in the college portal.

## Running it

Requirements: Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The database (`data/od-tracker.db`, SQLite) is created and filled with sample data
on first start, from `sample-data/staff.csv` and `sample-data/students.csv`.

**Demo staff accounts** (password `demo123` for all):

| Role | Email |
|---|---|
| HOD | hod@ece.demo |
| FA, Section A | fa.a@ece.demo |
| FA, Section B | fa.b@ece.demo |
| Academic Advisor | aa@ece.demo |
| Placement Coordinator | pc@ece.demo |

Sample students: `RA2311004010001` to `RA2311004010010` (Section A: 001–005, Section B: 006–010).

Other commands:

```bash
npm test          # unit + workflow tests (19 tests)
```

```bash
npm run reset     # delete the database and uploads; sample data reloads on next start
```

```bash
npm run build && npm start   # production build
```

## Deploying on Vercel

It works on Vercel with no extra setup. Vercel lets an app write only to `/tmp`, so there the database and
proof files are kept in `/tmp/od-tracker`, and a banner tells visitors the demo data resets from time to time
(whenever Vercel starts a fresh server). Set a `SESSION_SECRET` environment variable in the Vercel project
settings so staff sessions are signed with your own secret.

For data that is kept permanently, move the database to a hosted one (for example Supabase/PostgreSQL or Turso)
and proof files to file storage.

## Technology choices

- **Next.js 15 + TypeScript:** one codebase for pages and server logic; server actions keep form handling simple.
- **SQLite (better-sqlite3):** a single file, no database server to install, so evaluators can run it at once.
  The SQL is standard and would move to PostgreSQL/MySQL with few changes.
- **Tailwind CSS** for styling. **Vitest** for tests.

## Project layout

```
src/lib/rules.ts       Business rules (who can act when, date clashes, validation). No DB code; fully unit-tested.
src/lib/db.ts          Schema and first-run sample data.
src/lib/queries.ts     All database reads/writes, including per-role visibility.
src/lib/auth.ts        Staff sessions (signed cookie); passwords hashed with scrypt.
src/app/actions.ts     Server actions: student apply, staff login, department upload, approve/reject.
src/app/apply, track   Student pages.
src/app/staff/...      Staff dashboard, OD detail, department upload, CSV export, proof viewer.
tests/                 rules.test.ts (pure rules), workflow.test.ts (full flow on a temporary database).
```

## Known limitations and next steps

- **Tracking is by Reg. No. only**, so anyone who knows a Reg. No. can see that student's OD status. Next step:
  student login through college SSO or an OTP to their college email.
- Student details come from the form or a CSV roster. In production the roster should be imported from the
  college system and locked, so a student can't pick a different FA.
- No email or WhatsApp notifications yet when a status changes.
- Attendance still has to be marked in the college portal from the CSV export; an integration would remove that step.
