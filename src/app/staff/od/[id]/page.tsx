import Link from "next/link";
import { notFound } from "next/navigation";
import { actOnEntries } from "@/app/actions";
import { requireStaff } from "@/lib/auth";
import { getOdForStaff } from "@/lib/queries";
import { ROLE_LABELS, canAct, isApprover } from "@/lib/rules";
import { Card, Notice, StatusBadge, buttonClass, formatDate, formatRange, inputClass, secondaryButtonClass } from "@/components/ui";
import { StaffHeader } from "../../StaffHeader";

export const dynamic = "force-dynamic";

export default async function OdDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const user = await requireStaff();
  const data = await getOdForStaff(user, Number((await params).id));
  if (!data) notFound();
  const { od, entries } = data;
  const msg = (await searchParams).msg;

  // Students this user can still approve or reject (pending ones, for an approver).
  const selectable = new Set(entries.filter((e) => canAct(user.role, "APPROVE", e.status)).map((e) => e.id));

  return (
    <div className="space-y-6">
      <StaffHeader user={user} />
      <Link href="/staff" className="text-sm text-indigo-600 hover:underline">← Back to dashboard</Link>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{od.event_name}</h1>
            <p className="mt-1 text-slate-600">{formatRange(od.from_date, od.to_date, od.session)} · {od.category} · {od.organiser}</p>
            {od.description && <p className="mt-3 max-w-2xl text-sm text-slate-700">{od.description}</p>}
            <p className="mt-3 text-xs text-slate-500">
              {od.source === "DEPT" ? "Uploaded by the department" : "Applied by the student"} ({od.submitted_by}) on {formatDate(od.created_at)}
            </p>
          </div>
          {od.proof_file ? (
            <a href={`/staff/proof/${od.proof_file}`} target="_blank" className={secondaryButtonClass}>View proof</a>
          ) : (
            <span className="text-sm text-slate-500">No proof attached</span>
          )}
        </div>
      </Card>

      {msg && <Notice kind="info">{msg}</Notice>}

      <form action={actOnEntries} className="space-y-4">
        <input type="hidden" name="od_id" value={od.id} />
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3"><span className="sr-only">Select</span></th>
                <th className="px-4 py-3">Reg. No.</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">FA</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Decided by</th>
                <th className="px-4 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3">
                    {selectable.has(e.id) && (
                      <input type="checkbox" name="entry" value={e.id} defaultChecked aria-label={`Select ${e.reg_no}`} className="h-4 w-4" />
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{e.reg_no}</td>
                  <td className="px-4 py-3">{e.name}</td>
                  <td className="px-4 py-3">{e.section} · Y{e.year}</td>
                  <td className="px-4 py-3">{e.fa_name}</td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {e.decided_by && (
                      <>
                        {e.decided_name ?? e.decided_by}
                        {e.decided_role && ` (${ROLE_LABELS[e.decided_role]})`}
                        <br />
                        {formatDate(e.decided_at)}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{e.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectable.size > 0 ? (
          <Card className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">
              Remarks <span className="font-normal text-slate-500">(required when rejecting; the student will see them)</span>
              <input name="remarks" className={inputClass} />
            </label>
            <div className="flex gap-3">
              <button name="action" value="APPROVE" className={buttonClass}>Approve selected</button>
              <button name="action" value="REJECT" className="inline-flex items-center rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50">
                Reject selected
              </button>
            </div>
          </Card>
        ) : (
          <p className="text-sm text-slate-500">
            {isApprover(user.role)
              ? "Every student on this OD has been decided."
              : "You can view your students’ ODs here. Approval is done by an AA, the Placement Coordinator or the HOD."}
          </p>
        )}
      </form>
    </div>
  );
}
