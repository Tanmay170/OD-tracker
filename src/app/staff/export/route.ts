import { getCurrentStaff } from "@/lib/auth";
import { approvedForExport } from "@/lib/queries";

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  const user = await getCurrentStaff();
  if (!user) return new Response("Sign in first.", { status: 401 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from") || "0000-01-01";
  const to = url.searchParams.get("to") || "9999-12-31";
  const rows = await approvedForExport(user, from, to);
  const header = ["reg_no", "name", "section", "year", "event_name", "category", "from_date", "to_date", "session", "approved_by", "approved_at"];
  const body = [header, ...rows.map((r) => header.map((h) => r[h === "approved_at" ? "decided_at" : h]))]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");
  return new Response(body + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="approved-ods-${from}-to-${to}.csv"`,
    },
  });
}
