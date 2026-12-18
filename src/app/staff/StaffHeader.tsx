import Link from "next/link";
import { logout } from "@/app/actions";
import type { StaffUser } from "@/lib/auth";
import { ROLE_LABELS, canUploadDeptOd } from "@/lib/rules";

export function StaffHeader({ user }: { user: StaffUser }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <div>
        <p className="font-semibold">{user.name}</p>
        <p className="text-sm text-slate-500">{ROLE_LABELS[user.role]}</p>
      </div>
      <div className="flex items-center gap-4 text-sm">
        <Link href="/staff" className="text-slate-600 hover:text-slate-900">Dashboard</Link>
        {canUploadDeptOd(user.role) && <Link href="/staff/new" className="text-slate-600 hover:text-slate-900">Upload department OD</Link>}
        <form action={logout}><button className="text-slate-600 hover:text-slate-900">Sign out</button></form>
      </div>
    </div>
  );
}
