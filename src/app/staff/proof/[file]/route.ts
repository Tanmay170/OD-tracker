import fs from "node:fs/promises";
import { getCurrentStaff } from "@/lib/auth";
import { proofPath } from "@/lib/uploads";

const TYPES: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg" };

// Proof files are only shown to signed-in staff.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  if (!(await getCurrentStaff())) return new Response("Sign in first.", { status: 401 });
  const { file } = await params;
  const full = proofPath(file); // rejects anything that isn't a generated file name
  if (!full) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(full);
    return new Response(data, { headers: { "Content-Type": TYPES[file.split(".").pop()!] } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
