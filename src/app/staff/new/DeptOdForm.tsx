"use client";

import Link from "next/link";
import { uploadDeptOd } from "@/app/actions";
import { EventFields } from "@/components/EventFields";
import { useKeepForm } from "@/components/useKeepForm";
import { Card, Field, Notice, buttonClass, inputClass } from "@/components/ui";

export function DeptOdForm() {
  const { state, pending, onSubmit } = useKeepForm(uploadDeptOd);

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

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Card className="space-y-4">
        <h2 className="font-semibold">Students</h2>
        <Field label="Reg. Nos." hint="Paste one per line, or separated by commas. They must be in the department roster.">
          <textarea name="reg_nos" rows={5} required className={`${inputClass} font-mono uppercase`} placeholder={"RA2311004010001\nRA2311004010006"} />
        </Field>
      </Card>
      <Card className="space-y-4">
        <h2 className="font-semibold">Event or process</h2>
        <EventFields proofRequired={false} />
      </Card>
      {state?.error && <Notice kind="error">{state.error}</Notice>}
      <button disabled={pending} className={buttonClass}>{pending ? "Uploading…" : "Upload OD"}</button>
    </form>
  );
}
