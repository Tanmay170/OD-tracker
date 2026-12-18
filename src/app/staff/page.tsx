import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { listOdsForStaff } from "@/lib/queries";
import { Card, buttonClass, formatRange, inputClass, secondaryButtonClass } from "@/components/ui";
import { StaffHeader } from "./StaffHeader";

export const dynamic = "force-dynamic";

export default async function StaffDashboard({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const user = await requireStaff();
  const params = await searchParams;
  const canAct = user.role === "FA" || user.role === "HOD";
  const view = canAct && params.view !== "all" ? "mine" : "all";
  const q = params.q ?? "";
  const [ods, mine] = await Promise.all([listOdsForStaff(user, view === "mine", q), canAct ? listOdsForStaff(user, true, "") : []]);
  const waitingTotal = mine.reduce((n, o) => n + o.waiting_on_me, 0);
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";

  const tab = (key: string, label: string) => (
    <Link
      href={`/staff?view=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${view === key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {label}
    </Link>
  );

  return (
    <div>
      <StaffHeader user={user} />

      {canAct && (
        <p className="mb-4 text-slate-700">
          {waitingTotal === 0
            ? "Nothing is waiting for you."
            : `${waitingTotal} student OD${waitingTotal > 1 ? "s are" : " is"} waiting for your ${user.role === "FA" ? "verification" : "approval"}.`}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1">
          {canAct && tab("mine", "Waiting for me")}
          {tab("all", canAct ? "All ODs" : "ODs I can see")}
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
                  <td className="px-4 py-3 whitespace-nowrap">{formatRange(od.from_date, od.to_date, od.session)}</td>
                  <td className="px-4 py-3">{od.source === "DEPT" ? "Department" : "Student"}</td>
                  <td className="px-4 py-3">
                    {od.total}
                    {od.waiting_on_me > 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{od.waiting_on_me} for you</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {[
                      od.pending && `${od.pending} at FA`,
                      od.verified && `${od.verified} at HOD`,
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

      <Card className="mt-8">
        <h2 className="font-semibold">Export approved ODs</h2>
        <p className="mt-1 text-sm text-slate-600">A CSV of approved ODs you can see, for marking attendance.</p>
        <form action="/staff/export" className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">From<input type="date" name="from" defaultValue={monthStart} className={inputClass} /></label>
          <label className="text-sm">To<input type="date" name="to" defaultValue={today} className={inputClass} /></label>
          <button className={buttonClass}>Download CSV</button>
        </form>
      </Card>
    </div>
  );
}
