import Link from "next/link";
import { requireStaff, type StaffUser } from "@/lib/auth";
import { listEntriesForFa, listOdsForStaff } from "@/lib/queries";
import { isApprover } from "@/lib/rules";
import { Card, StatusBadge, buttonClass, formatRange, inputClass, secondaryButtonClass } from "@/components/ui";
import { StaffHeader } from "./StaffHeader";

export const dynamic = "force-dynamic";

type Params = { view?: string; q?: string; from?: string; to?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function monthRange() {
  const today = new Date().toISOString().slice(0, 10);
  const [y, m] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { today, first: today.slice(0, 8) + "01", last };
}

export default async function StaffDashboard({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireStaff();
  const params = await searchParams;
  return (
    <div>
      <StaffHeader user={user} />
      {isApprover(user.role) ? <ApproverView user={user} params={params} /> : <FaView user={user} params={params} />}
      <ExportCard />
    </div>
  );
}

/** AA, Placement Coordinator and HOD: one shared queue, whoever is free acts. */
async function ApproverView({ user, params }: { user: StaffUser; params: Params }) {
  const view = params.view === "all" ? "all" : "mine";
  const q = params.q ?? "";
  const [ods, waiting] = await Promise.all([
    listOdsForStaff(user, view === "mine", q),
    listOdsForStaff(user, true, ""),
  ]);
  const waitingTotal = waiting.reduce((n, o) => n + o.waiting_on_me, 0);

  const tab = (key: string, label: string) => (
    <Link
      href={`/staff?view=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${view === key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {label}
    </Link>
  );

  return (
    <>
      <p className="mb-4 text-slate-700">
        {waitingTotal === 0
          ? "Nothing is waiting for approval."
          : `${waitingTotal} student OD${waitingTotal > 1 ? "s are" : " is"} waiting for approval. Any AA, Placement Coordinator or HOD can decide them.`}
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          {tab("mine", "Waiting for approval")}
          {tab("all", "All ODs")}
        </div>
        <form className="flex gap-2" action="/staff">
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={q} placeholder="Event, Reg. No. or name" aria-label="Search" className={`${inputClass} mt-0 w-64`} />
          <button className={secondaryButtonClass}>Search</button>
        </form>
      </div>

      {ods.length === 0 ? (
        <Card><p className="text-sm text-slate-600">No ODs here.</p></Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Event / process</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">Students</th>
                <th className="px-4 py-3">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ods.map((od) => (
                <tr key={od.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/staff/od/${od.id}`} className="font-medium text-indigo-700 hover:underline">{od.event_name}</Link>
                    <div className="text-xs text-slate-500">{od.category} · {od.organiser}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{formatRange(od.from_date, od.to_date, od.session)}</td>
                  <td className="px-4 py-3">{od.source === "DEPT" ? "Department" : "Student"}</td>
                  <td className="px-4 py-3">
                    <span>{od.total}</span>
                    {od.waiting_on_me > 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{od.waiting_on_me} waiting</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {[
                      od.pending && `${od.pending} waiting`,
                      od.approved && `${od.approved} approved`,
                      od.rejected && `${od.rejected} rejected`,
                    ].filter(Boolean).join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** FA: a view-only list of their own students' ODs, by date and occasion. */
async function FaView({ user, params }: { user: StaffUser; params: Params }) {
  const { first, last } = monthRange();
  const from = params.from && DATE.test(params.from) ? params.from : first;
  const to = params.to && DATE.test(params.to) ? params.to : last;
  const q = params.q ?? "";
  const rows = await listEntriesForFa(user, from, to, q);

  return (
    <>
      <p className="mb-4 text-slate-700">
        Your students’ ODs: who, which dates and for what occasion. Approval is done by an AA, the Placement Coordinator or the HOD.
      </p>
      <form action="/staff" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">From<input type="date" name="from" defaultValue={from} className={inputClass} /></label>
        <label className="text-sm">To<input type="date" name="to" defaultValue={to} className={inputClass} /></label>
        <label className="text-sm">Search<input name="q" defaultValue={q} placeholder="Event, Reg. No. or name" className={`${inputClass} w-64`} /></label>
        <button className={secondaryButtonClass}>Show</button>
      </form>

      {rows.length === 0 ? (
        <Card><p className="text-sm text-slate-600">None of your students has an OD in these dates.</p></Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Reg. No.</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">Occasion</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={`${r.od_id}-${r.reg_no}`} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-4 py-3">{formatRange(r.from_date, r.to_date, r.session)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.reg_no}</td>
                  <td className="px-4 py-3">{r.name}</td>
                  <td className="px-4 py-3">{r.section} · Y{r.year}</td>
                  <td className="px-4 py-3">
                    <Link href={`/staff/od/${r.od_id}`} className="font-medium text-indigo-700 hover:underline">{r.event_name}</Link>
                    <div className="text-xs text-slate-500">{r.category} · {r.organiser}</div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">{rows.length} OD{rows.length === 1 ? "" : "s"} shown.</p>
    </>
  );
}

function ExportCard() {
  const { first, today } = monthRange();
  return (
    <Card className="mt-8">
      <h2 className="font-semibold">Export approved ODs</h2>
      <p className="mt-1 text-sm text-slate-600">A CSV of approved ODs you can see, for marking attendance.</p>
      <form action="/staff/export" className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">From<input type="date" name="from" defaultValue={first} className={inputClass} /></label>
        <label className="text-sm">To<input type="date" name="to" defaultValue={today} className={inputClass} /></label>
        <button className={buttonClass}>Download CSV</button>
      </form>
    </Card>
  );
}
