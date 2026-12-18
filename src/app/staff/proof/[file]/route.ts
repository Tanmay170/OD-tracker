import { getCurrentStaff } from "@/lib/auth";
import { loadProof } from "@/lib/uploads";

// Proof files are only shown to signed-in staff.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  if (!(await getCurrentStaff())) return new Response("Sign in first.", { status: 401 });
  const proof = await loadProof((await params).file); // rejects anything that isn't a generated file name
  if (!proof) return new Response("Not found", { status: 404 });
  // PDFs and images open in the browser; spreadsheets and Word files download.
  const inline = /^(application\/pdf|image\/)/.test(proof.content_type);
  const file = (await params).file;
  return new Response(new Uint8Array(proof.data), {
    headers: {
      "Content-Type": proof.content_type,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${file}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
