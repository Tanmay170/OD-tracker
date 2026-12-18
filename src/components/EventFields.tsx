import { CATEGORIES, SESSIONS } from "@/lib/rules";
import { Field, inputClass } from "./ui";

/** Event or process details, shared by the student form and the department upload form. */
export function EventFields({ proofRequired }: { proofRequired: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Event or process name">
          <input name="event_name" required className={inputClass} placeholder="e.g. Campus drive – volunteer team" />
        </Field>
      </div>
      <Field label="OD category">
        <select name="category" required className={inputClass} defaultValue="Volunteer">
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === "Volunteer" ? "Volunteer work" : c === "Participation" ? "Event participation" : c === "Placement" ? "Placement process" : "Other"}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Organised by">
        <input name="organiser" required className={inputClass} placeholder="Club, department or company" />
      </Field>
      <Field label="From date">
        <input type="date" name="from_date" required className={inputClass} />
      </Field>
      <Field label="To date" hint="Leave as is for a one-day OD.">
        <input type="date" name="to_date" className={inputClass} />
      </Field>
      <Field label="Session">
        <select name="session" className={inputClass} defaultValue="FULL">
          {SESSIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
      </Field>
      <Field label={proofRequired ? "Proof" : "Proof (optional)"} hint="Certificate, letter or screenshot. PDF, PNG or JPG, up to 2 MB.">
        <input type="file" name="proof" required={proofRequired} accept=".pdf,.png,.jpg,.jpeg" className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-sm`} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Details (optional)">
          <textarea name="description" rows={3} className={inputClass} placeholder="What you did, your role, team size…" />
        </Field>
      </div>
    </div>
  );
}
