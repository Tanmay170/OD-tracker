import Link from "next/link";
import { Card } from "@/components/ui";

export default function Home() {
  const steps = [
    ["1", "Student applies", "Or the department uploads its student list, and a request is made for each Reg. No."],
    ["2", "Any approver decides", "An AA, the Placement Coordinator or the HOD approves or rejects, whoever is free."],
    ["3", "FA stays informed", "Each Faculty Advisor sees which of their students are on OD, when and why."],
    ["4", "Student tracks", "Status, dates and any rejection reason, looked up by Reg. No."],
  ];
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Department OD requests, in one place</h1>
        <p className="max-w-2xl text-slate-600">
          No more chasing signatures or asking whether your OD was put on. Apply once, and your Faculty Advisor,
          Academic Advisor, Placement Coordinator and HOD all see the same request.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <h2 className="font-semibold">Apply for an OD</h2>
          <p className="mt-1 text-sm text-slate-600">For volunteer work or event participation.</p>
          <Link href="/apply" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">Open the form →</Link>
        </Card>
        <Card>
          <h2 className="font-semibold">Track my OD</h2>
          <p className="mt-1 text-sm text-slate-600">Including ODs the department applied for you.</p>
          <Link href="/track" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">Check status →</Link>
        </Card>
        <Card>
          <h2 className="font-semibold">Staff</h2>
          <p className="mt-1 text-sm text-slate-600">FA, AA, Placement Coordinator and HOD.</p>
          <Link href="/staff" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">Sign in →</Link>
        </Card>
      </div>

      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">How an OD moves</h2>
        <ol className="grid gap-4 sm:grid-cols-4">
          {steps.map(([n, title, body]) => (
            <li key={n} className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">{n}</span>
              <h3 className="mt-3 font-medium">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
