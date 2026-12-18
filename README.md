# Department OD Tracker

A web app for applying for, approving and tracking **On-Duty (OD) requests inside a department**: volunteer
work, event participation and placement processes.

Built for the VARNIO Smart Campus Challenge.

## The problem

Department ODs are the hardest to track. A student volunteers for a department process or represents the
department at an event, and then:

- the request goes around on paper or WhatsApp, and nobody can see which step it's stuck at;
- when 5 students worked on one process, someone has to chase 5 separate approvals, one by one;
- students only find out an OD was never put on when their attendance drops below 75%.

## What it does

| Who | Can do |
|---|---|
| **Student** | Apply with Reg. No., name, branch, section, year, FA, AA, event details, dates and proof. Track every OD by Reg. No., including ones the department applied for on their behalf. |
| **Academic Advisor (AA)** | Approves or rejects any pending OD in the department (with a reason the student can see). Can upload department ODs. |
| **Placement Coordinator (PC)** | Same as the AA: approves or rejects any pending OD, and uploads department ODs. |
| **HOD** | Same access as the AA and PC. |
| **Faculty Advisor (FA)** | View-only: a list of their own students' ODs, with dates, occasion and status. Cannot approve. |

**How an OD moves:** `Waiting for approval` → `Approved` or `Rejected` (with remarks). AA, PC and HOD share one
queue, so whoever is free can decide. The first decision counts: if two people act on the same student at once, the
second is skipped, never overwritten. Every decision records who made it and when, and the student sees that.

**Department upload:** upload the department's student list (Excel, CSV, PDF or Word). Every Reg. No. in the file
is picked up, in any column, sheet or table, and shown in a preview: who is ready, who already has an OD on those
dates, and who isn't in the roster. Each ready student gets their own request in the approval queue, tracked by their
Reg. No. Reg. Nos. can also be typed or pasted. Try the files in `sample-data/lists/` (5 students, plus one Reg. No.
that isn't in the roster).

**Older data:** if a database from the earlier two-step version (FA verifies, then HOD approves) is opened, it is
converted on start: FA-verified entries go back to waiting, and past decisions keep who made them.

### Checks built in

- Reg. No. format (`RA` + 13 digits), duplicates removed from pasted lists, unknown students rejected.
- **Clash detection:** a student can't have two open ODs on the same dates (FN and AN on the same day are allowed).
- Half-day ODs must be a single day; one request covers at most 15 days.
- Proof: PDF, PNG or JPG up to 2 MB, required from students; only signed-in staff can open it.
- Approval rules are checked on the server for every student row, so the UI can't be bypassed.
- **CSV export** of approved ODs for a date range, for marking attendance in the college portal.

## Running it

Requirements: Node.js 20 or newer. No database to install.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. With no `DATABASE_URL` set, the app uses **PGlite**, a PostgreSQL database built into
the app, saved in `data/`. Tables and sample data (from `sample-data/staff.csv` and `sample-data/students.csv`)
are created on first start.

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
npm test          # unit + workflow tests (35 tests) on the built-in database
```

```bash
TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/empty_db npm test   # same tests on a PostgreSQL server
```

```bash
npm run reset     # delete local data; sample data reloads on next start
```

## Deploying: Vercel + Supabase

The live version keeps its data in **Supabase** (hosted PostgreSQL), so nothing is lost between deploys.
Proof files are stored in the same database, so no Supabase Storage setup is needed.

1. In [Supabase](https://supabase.com), create a project (region: Mumbai is closest) and note the database password.
2. In the project, click **Connect** and copy the **Transaction pooler** connection string (port `6543`).
   Replace `[YOUR-PASSWORD]` with the database password.
3. In Vercel: **Project → Settings → Environment Variables**, add:
   - `DATABASE_URL` = the connection string from step 2
   - `SESSION_SECRET` = any long random string (signs staff logins)
4. Redeploy. On the first visit the app creates its tables and loads the sample data (once, even if several
   servers start together).

Optional: to have the app verify Supabase's SSL certificate, download it from **Database → Settings → SSL
Configuration** and paste its contents into a `DATABASE_CA_CERT` variable. Without it the connection is still
encrypted.

Without `DATABASE_URL`, Vercel falls back to the built-in database in `/tmp`, which resets from time to time;
a banner on the site says so.

## Technology choices

- **Next.js 15 + TypeScript:** one codebase for pages and server logic; server actions keep form handling simple.
- **PostgreSQL:** Supabase online, PGlite (PostgreSQL in the app itself) locally, so evaluators run it with no
  setup and the same SQL runs in both places.
- **Tailwind CSS** for styling. **Vitest** for tests, run against both PGlite and a real PostgreSQL server.

## Project layout

```
src/lib/rules.ts       Business rules (who can act when, date clashes, validation). No DB code; fully unit-tested.
src/lib/db.ts          Database connection (Supabase or built-in PGlite), schema, first-run sample data.
src/lib/sql.ts         Small SQL builder: every value becomes a $n parameter, never SQL text.
src/lib/queries.ts     All database reads/writes, including per-role visibility.
src/lib/auth.ts        Staff sessions (signed cookie); passwords hashed with scrypt.
src/app/actions.ts     Server actions: student apply, staff login, department upload, approve/reject.
src/app/apply, track   Student pages.
src/app/staff/...      Staff dashboard, OD detail, department upload, CSV export, proof viewer.
tests/                 rules.test.ts (pure rules), workflow.test.ts (full flow on a real database),
                       studentList.test.ts (reading the sample lists in every format).
```

## Known limitations and next steps

- **Tracking is by Reg. No. only**, so anyone who knows a Reg. No. can see that student's OD status. Next step:
  student login through college SSO or an OTP to their college email.
- Student details come from the form or a CSV roster. In production the roster should be imported from the
  college system and locked, so a student can't pick a different FA.
- No email or WhatsApp notifications yet when a status changes.
- Attendance still has to be marked in the college portal from the CSV export; an integration would remove that step.
