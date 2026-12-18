import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { canUploadDeptOd } from "@/lib/rules";
import { StaffHeader } from "../StaffHeader";
import { DeptOdForm } from "./DeptOdForm";

export const dynamic = "force-dynamic";

export default async function NewDeptOd() {
  const user = await requireStaff();
  if (!canUploadDeptOd(user.role)) redirect("/staff");
  return (
    <div>
      <StaffHeader user={user} />
      <h1 className="text-2xl font-bold">Upload a department OD</h1>
      <p className="mt-1 mb-6 text-slate-600">
        For a process or event where several students worked. Upload the department’s list or paste Reg. Nos.:
        each student gets their own request, which goes to the approvers, and can track it with their Reg. No.
      </p>
      <DeptOdForm />
    </div>
  );
}
