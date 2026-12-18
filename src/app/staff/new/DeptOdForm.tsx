"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { previewStudentList, uploadDeptOd, type ListPreview } from "@/app/actions";
import { EventFields } from "@/components/EventFields";
import { useKeepForm } from "@/components/useKeepForm";
import { Card, Field, Notice, buttonClass, inputClass, secondaryButtonClass } from "@/components/ui";

export function DeptOdForm() {
  const { state, pending, onSubmit } = useKeepForm(uploadDeptOd);
  const formRef = useRef<HTMLFormElement>(null);
  const regNosRef = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState<ListPreview | null>(null);
  const [reading, startReading] = useTransition();

  // Read the chosen file on the server, show what was found, and fill in the Reg. Nos.
  function readList() {
    if (!formRef.current) return;
    const data = new FormData(formRef.current);
    startReading(async () => {
      const result = await previewStudentList(data);
      setPreview(result);
      if (result.rows && regNosRef.current) {
        regNosRef.current.value = result.rows.filter((r) => !r.clash).map((r) => r.regNo).join("\n");
      }
    });
  }

  if (state?.success) {
    return (
      <Card className="space-y-4">
        <Notice kind="success">{state.success}</Notice>
        <div className="flex gap-4 text-sm">
          <Link href="/staff?view=all" className="text-indigo-600 hover:underline">Back to dashboard</Link>
          <a href="/staff/new" className="text-indigo-600 hover:underline">Upload another</a>
        </div>
      </Card>
    );
  }

  const ready = preview?.rows?.filter((r) => !r.clash).length ?? 0;
  const clashing = preview?.rows?.filter((r) => r.clash).length ?? 0;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
      <Card className="space-y-4">
        <h2 className="font-semibold">1. Event or process</h2>
        <EventFields proofRequired={false} />
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">2. Students</h2>
        <Field
          label="Upload the student list"
          hint="Excel, CSV, PDF or Word, up to 2 MB. Every Reg. No. in it is picked up, in any column or table. The list is kept as the OD’s proof if you don’t attach another."
        >
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <input
              type="file"
              name="student_list"
              accept=".xlsx,.csv,.pdf,.docx,.txt"
              onChange={(e) => e.target.files?.length && readList()}
              className={`${inputClass} mt-0 max-w-md file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-sm`}
            />
            {preview && (
              <button type="button" onClick={readList} className={secondaryButtonClass}>Check again</button>
            )}
          </div>
        </Field>

        {reading && <p className="text-sm text-slate-600">Reading the list…</p>}
        {!reading && preview?.error && <Notice kind="error">{preview.error}</Notice>}
        {!reading && preview?.rows && (
          <div className="space-y-3">
            <Notice kind={ready ? "success" : "error"}>
              {ready} student{ready === 1 ? "" : "s"} ready
              {clashing > 0 && `, ${clashing} already ha${clashing === 1 ? "s" : "ve"} an OD on these dates (left out)`}
              {preview.notInRoster?.length ? `, ${preview.notInRoster.length} not in the department roster (left out)` : ""}.
            </Notice>
            <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Reg. No.</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Section</th>
                    <th className="px-3 py-2">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.map((r) => (
                    <tr key={r.regNo}>
                      <td className="px-3 py-2 font-mono text-xs">{r.regNo}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2">{r.section} · Y{r.year}</td>
                      <td className={`px-3 py-2 text-xs ${r.clash ? "text-rose-700" : "text-emerald-700"}`}>
                        {r.clash ? `Left out. ${r.clash}` : "Ready"}
                      </td>
                    </tr>
                  ))}
                  {preview.notInRoster?.map((r) => (
                    <tr key={r}>
                      <td className="px-3 py-2 font-mono text-xs">{r}</td>
                      <td className="px-3 py-2 text-slate-400" colSpan={2}>Not in the roster</td>
                      <td className="px-3 py-2 text-xs text-rose-700">Left out</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <Field label="Reg. Nos." hint="Filled in from the list. You can also type or paste them, one per line or separated by commas.">
          <textarea ref={regNosRef} name="reg_nos" rows={5} required className={`${inputClass} font-mono uppercase`} placeholder={"RA2311004010001\nRA2311004010006"} />
        </Field>
      </Card>

      {state?.error && <Notice kind="error">{state.error}</Notice>}
      <button disabled={pending || reading} className={buttonClass}>{pending ? "Creating requests…" : "Create OD requests"}</button>
    </form>
  );
}
