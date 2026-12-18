"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { lookupStudent, submitStudentOd } from "@/app/actions";
import { EventFields } from "@/components/EventFields";
import { useKeepForm } from "@/components/useKeepForm";
import { Card, Field, Notice, buttonClass, inputClass } from "@/components/ui";

type Person = { id: number; name: string };

export function ApplyForm({ faList, aaList }: { faList: Person[]; aaList: Person[] }) {
  const { state, pending, onSubmit } = useKeepForm(submitStudentOd);
  const [found, setFound] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // When a known Reg. No. is entered, fill in the student's details from the roster.
  async function fillFromRoster(regNo: string) {
    const s = await lookupStudent(regNo);
    setFound(Boolean(s));
    if (!s || !formRef.current) return;
    const set = (name: string, value: string | number) => {
      const el = formRef.current!.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
      if (el) el.value = String(value);
    };
    set("name", s.name);
    set("branch", s.branch);
    set("section", s.section);
    set("year", s.year);
    set("fa_id", s.fa_id);
    set("aa_id", s.aa_id);
  }

  if (state?.success) {
    return (
      <Card className="space-y-4">
        <Notice kind="success">{state.success}</Notice>
        <div className="flex gap-3">
          <Link href={`/track?reg=${state.regNo}`} className={buttonClass}>Track this OD</Link>
          {/* A full page load clears the form for the next request. */}
          <a href="/apply" className="self-center text-sm text-indigo-600 hover:underline">Apply for another</a>
        </div>
      </Card>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
      <Card className="space-y-4">
        <h2 className="font-semibold">Your details</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Reg. No." hint={found ? "Found you in the roster. Check the details below." : "e.g. RA2311004010123"}>
            <input
              name="reg_no"
              required
              className={`${inputClass} uppercase`}
              onBlur={(e) => fillFromRoster(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Full name">
              <input name="name" required className={inputClass} />
            </Field>
          </div>
          <Field label="Branch">
            <input name="branch" required className={inputClass} defaultValue="ECE" />
          </Field>
          <Field label="Section">
            <input name="section" required className={`${inputClass} uppercase`} />
          </Field>
          <Field label="Year">
            <select name="year" required className={inputClass} defaultValue="">
              <option value="" disabled>Choose</option>
              {[1, 2, 3, 4].map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>
          </Field>
          <Field label="Faculty Advisor (FA)">
            <select name="fa_id" required className={inputClass} defaultValue="">
              <option value="" disabled>Choose</option>
              {faList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Academic Advisor (AA)">
            <select name="aa_id" required className={inputClass} defaultValue="">
              <option value="" disabled>Choose</option>
              {aaList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Event or process</h2>
        <EventFields proofRequired />
      </Card>

      {state?.error && <Notice kind="error">{state.error}</Notice>}
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Sending…" : "Send OD request"}
      </button>
    </form>
  );
}
