import { Card, Notice, StatusBadge, buttonClass, formatDate, formatRange, inputClass } from "@/components/ui";
import { getStudent, listOdsForStudent } from "@/lib/queries";
import { isValidRegNo, normalizeRegNo, type EntryStatus } from "@/lib/rules";

export const dynamic = "force-dynamic";

function Steps({ status, faAt, hodAt }: { status: EntryStatus; faAt: string | null; hodAt: string | null }) {
  const rejected = status === "REJECTED";
  const steps = [
    { label: "Submitted", done: true, date: null as string | null },
    { label: "FA verified", done: status === "FA_VERIFIED" || status === "APPROVED", date: faAt },
    { label: "HOD approved", done: status === "APPROVED", date: hodAt },
  ];
  return (
    <ol className="mt-4 flex flex-wrap items-center gap-2 text-xs">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 ${s.done ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
            {s.done ? "✓ " : ""}{s.label}{s.done && s.date ? ` · ${formatDate(s.date)}` : ""}
          </span>
          {i < steps.length - 1 && <span className="text-slate-300">→</span>}
        </li>
      ))}
      {rejected && <li className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-800">✕ Rejected</li>}
    </ol>
  );
}

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ reg?: string }> }) {
  const reg = normalizeRegNo((await searchParams).reg ?? "");
  const valid = isValidRegNo(reg);
  const [student, ods] = valid ? await Promise.all([getStudent(reg), listOdsForStudent(reg)]) : [undefined, []];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Track my OD</h1>
        <p className="mt-1 text-slate-600">Shows ODs you applied for and ODs the department applied for on your behalf.</p>
      </div>

      <form className="flex max-w-md gap-2" action="/track">
        <input name="reg" defaultValue={reg} placeholder="Your Reg. No." aria-label="Reg. No." required className={`${inputClass} mt-0 uppercase`} />
        <button className={buttonClass}>Check</button>
      </form>

      {reg && !valid && <Notice kind="error">Reg. No. should look like RA2311004010123.</Notice>}
      {valid && ods.length === 0 && <Notice kind="info">No ODs found for {reg} yet.</Notice>}

      {ods.length > 0 && (
        <div className="space-y-3">
          {student && (
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">{student.name}</span> · {reg} · {student.branch} {student.section}, Year {student.year}
            </p>
          )}
          {ods.map((od) => (
            <Card key={od.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{od.event_name}</h2>
                  <p className="text-sm text-slate-600">
                    {formatRange(od.from_date, od.to_date, od.session)} · {od.category} · {od.organiser}
                  </p>
                  {od.source === "DEPT" && (
                    <p className="mt-1 text-xs font-medium text-indigo-700">Applied by the department for you</p>
                  )}
                </div>
                <StatusBadge status={od.status} />
              </div>
              <Steps status={od.status} faAt={od.fa_at} hodAt={od.hod_at} />
              {od.remarks && (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <span className="font-medium">Remarks:</span> {od.remarks}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
