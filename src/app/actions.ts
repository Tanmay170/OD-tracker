"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, requireStaff, startSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import {
  applyAction,
  createOd,
  findClashes,
  getStaffByEmail,
  getStudent,
  listStaff,
  upsertStudent,
} from "@/lib/queries";
import {
  CATEGORIES,
  isValidRegNo,
  normalizeRegNo,
  parseRegNoList,
  validateDateRange,
  validateProof,
  type Action,
  type Category,
  type DateRange,
  type Session,
} from "@/lib/rules";
import { saveProof } from "@/lib/uploads";

export type FormState = { error?: string; success?: string; regNo?: string } | undefined;

const text = (f: FormData, key: string) => String(f.get(key) ?? "").trim();

/** Reads and checks the event fields shared by the student form and the department form. */
function readEvent(f: FormData) {
  const eventName = text(f, "event_name");
  const organiser = text(f, "organiser");
  const category = text(f, "category") as Category;
  const range: DateRange = {
    fromDate: text(f, "from_date"),
    toDate: text(f, "to_date") || text(f, "from_date"),
    session: (text(f, "session") || "FULL") as Session,
  };
  if (!eventName || !organiser) return { error: "Enter the event or process name and who organised it." };
  if (!CATEGORIES.includes(category)) return { error: "Choose an OD category." };
  if (!["FULL", "FN", "AN"].includes(range.session)) return { error: "Choose a session." };
  const dateError = validateDateRange(range);
  if (dateError) return { error: dateError };
  return { eventName, organiser, category, range, description: text(f, "description") };
}

function clashMessage(regNo: string, clashes: { event_name: string; from_date: string }[]) {
  return `${regNo} already has an OD on these dates: ${clashes
    .map((c) => `${c.event_name} (${c.from_date})`)
    .join(", ")}.`;
}

// ---------- Student ----------

export async function submitStudentOd(_prev: FormState, f: FormData): Promise<FormState> {
  const regNo = normalizeRegNo(text(f, "reg_no"));
  if (!isValidRegNo(regNo)) return { error: "Reg. No. should look like RA2311004010123." };

  const name = text(f, "name");
  const branch = text(f, "branch");
  const section = text(f, "section").toUpperCase();
  const year = Number(text(f, "year"));
  const faId = Number(text(f, "fa_id"));
  const aaId = Number(text(f, "aa_id"));
  if (!name || !branch || !section) return { error: "Fill in your name, branch and section." };
  if (!(year >= 1 && year <= 5)) return { error: "Choose your year." };
  if (!(await listStaff("FA")).some((s) => s.id === faId)) return { error: "Choose your Faculty Advisor." };
  if (!(await listStaff("AA")).some((s) => s.id === aaId)) return { error: "Choose your Academic Advisor." };

  const event = readEvent(f);
  if ("error" in event) return { error: event.error };

  const proof = f.get("proof") as File | null;
  const proofError = validateProof(proof, true);
  if (proofError) return { error: proofError };

  const clashes = await findClashes(regNo, event.range);
  if (clashes.length) return { error: clashMessage(regNo, clashes) };

  await upsertStudent({ reg_no: regNo, name, branch, section, year, fa_id: faId, aa_id: aaId });
  const proofFile = await saveProof(proof!);
  await createOd({ ...event, proofFile, source: "STUDENT", submittedBy: regNo, regNos: [regNo] });

  revalidatePath("/staff");
  return { success: "Your OD request has been sent to your Faculty Advisor.", regNo };
}

/** Lets the student form fill in known details after the Reg. No. is typed. */
export async function lookupStudent(regNo: string) {
  const r = normalizeRegNo(regNo);
  if (!isValidRegNo(r)) return null;
  const s = await getStudent(r);
  return s ? { name: s.name, branch: s.branch, section: s.section, year: s.year, fa_id: s.fa_id, aa_id: s.aa_id } : null;
}

// ---------- Staff ----------

export async function login(_prev: FormState, f: FormData): Promise<FormState> {
  const user = await getStaffByEmail(text(f, "email"));
  if (!user || !verifyPassword(text(f, "password"), user.password_hash)) {
    return { error: "Email or password is incorrect." };
  }
  await startSession(user.id);
  redirect("/staff");
}

export async function logout() {
  await endSession();
  redirect("/staff/login");
}

export async function uploadDeptOd(_prev: FormState, f: FormData): Promise<FormState> {
  const user = await requireStaff();
  if (user.role === "AA") return { error: "Academic Advisors can view ODs but not upload them." };

  const event = readEvent(f);
  if ("error" in event) return { error: event.error };

  const { valid, invalid } = parseRegNoList(text(f, "reg_nos"));
  if (invalid.length) return { error: `These are not valid Reg. Nos.: ${invalid.join(", ")}` };
  if (valid.length === 0) return { error: "Add at least one Reg. No." };
  const known = await Promise.all(valid.map((r) => getStudent(r)));
  const unknown = valid.filter((_, i) => !known[i]);
  if (unknown.length) return { error: `These students are not in the department roster: ${unknown.join(", ")}` };

  for (const regNo of valid) {
    const clashes = await findClashes(regNo, event.range);
    if (clashes.length) return { error: clashMessage(regNo, clashes) };
  }

  const proof = f.get("proof") as File | null;
  const proofError = validateProof(proof, false);
  if (proofError) return { error: proofError };
  const proofFile = proof && proof.size > 0 ? await saveProof(proof) : null;

  await createOd({ ...event, proofFile, source: "DEPT", submittedBy: user.email, regNos: valid });
  revalidatePath("/staff");
  return { success: `OD uploaded for ${valid.length} student${valid.length > 1 ? "s" : ""}. Each student can now track it with their Reg. No.` };
}

export async function actOnEntries(f: FormData) {
  const user = await requireStaff();
  const odId = Number(f.get("od_id"));
  const action = String(f.get("action")) as Action;
  const entryIds = f.getAll("entry").map(Number).filter(Number.isInteger);
  const remarks = text(f, "remarks");
  if (!["VERIFY", "APPROVE", "REJECT"].includes(action)) return;

  let result = { changed: 0, skipped: 0 };
  if (action === "REJECT" && !remarks) {
    redirect(`/staff/od/${odId}?msg=${encodeURIComponent("Add a reason when rejecting, so the student knows what to fix.")}`);
  }
  if (entryIds.length) result = await applyAction(user, odId, entryIds, action, remarks);

  revalidatePath("/staff");
  const msg = entryIds.length
    ? `${result.changed} updated${result.skipped ? `, ${result.skipped} skipped (not at your step)` : ""}.`
    : "Select at least one student.";
  redirect(`/staff/od/${odId}?msg=${encodeURIComponent(msg)}`);
}
