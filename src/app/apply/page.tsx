import { listStaff } from "@/lib/queries";
import { ApplyForm } from "./ApplyForm";

export const dynamic = "force-dynamic";

export default async function ApplyPage() {
  const [faList, aaList] = await Promise.all([listStaff("FA"), listStaff("AA")]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Apply for an OD</h1>
        <p className="mt-1 text-slate-600">
          It goes to your Faculty Advisor first, then to the HOD. Your Reg. No. is how you track it.
        </p>
      </div>
      <ApplyForm faList={faList} aaList={aaList} />
    </div>
  );
}
