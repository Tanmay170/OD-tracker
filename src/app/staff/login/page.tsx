import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentStaff()) redirect("/staff");
  const demo = [
    ["HOD", "hod@ece.demo"],
    ["FA, Section A", "fa.a@ece.demo"],
    ["FA, Section B", "fa.b@ece.demo"],
    ["Academic Advisor", "aa@ece.demo"],
    ["Placement Coordinator", "pc@ece.demo"],
  ];
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <h1 className="text-2xl font-bold">Staff sign in</h1>
      <LoginForm />
      <div className="rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-600">
        <p className="mb-2 font-medium text-slate-700">Demo accounts (password: demo123)</p>
        <ul className="space-y-1">
          {demo.map(([role, email]) => (
            <li key={email} className="flex justify-between gap-2"><span>{role}</span><code>{email}</code></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
