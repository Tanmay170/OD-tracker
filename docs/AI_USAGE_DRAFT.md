# AI usage declaration (DRAFT, to be completed and edited by the candidate)

> This draft records what the AI assistant did. The sections marked **TODO** must be written by you,
> in your own words, about what you actually changed. Do not submit it unedited.

## Tools used

- **Claude (Claude Code)**: research and code generation.

## How it helped

- Researched common student problems at SRM KTR (Careers360, Quora, review sites, GitHub) to help choose a problem.
  Reddit could not be accessed by the tool.
- Proposed the first approval flow (FA verifies → HOD approves) and the data model
  (one OD record, with a separate status row per student).

## What AI generated

- The Next.js + TypeScript project: database schema, sample data, business rules,
  server actions, all pages, CSV export and proof viewer.
- The unit and workflow tests (35 tests) and an automated browser run-through of the full flow.
- The move from SQLite to PostgreSQL (Supabase online, PGlite locally) after the first Vercel deploy
  crashed: SQLite needs a writable folder, which Vercel doesn't provide.
- On my request, changed the approval flow: any AA, Placement Coordinator or HOD approves from one shared queue,
  and the FA only sees a list of their students. Existing data is converted automatically.
- On my request, added department list upload: the Reg. Nos. are read from an Excel, CSV, PDF or Word file and
  each student gets their own request.
- The README.

## What I changed or implemented

**TODO**: list your own changes, e.g. fields you added or renamed to match your department's real OD form,
changes to the approval order, UI changes, extra tests.

## One issue and how it was resolved

During browser testing, a failed submission (wrong password, or an OD that clashed with an existing one)
**cleared the whole form**, so a student would have had to retype everything. Cause: React 19 automatically
resets a `<form action={...}>` after every submit, including when the server returns an error.
Fix: a small hook (`src/components/useKeepForm.ts`) submits through `onSubmit` + `startTransition`, so the
form keeps its values; a browser test now checks this.

**TODO**: you may replace this with an issue you hit and resolved yourself.
