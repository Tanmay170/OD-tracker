// Pure business rules for OD requests. No database or framework code here,
// so everything in this file can be unit-tested directly (see tests/rules.test.ts).

export type Role = "FA" | "AA" | "PC" | "HOD";
export type EntryStatus = "PENDING" | "APPROVED" | "REJECTED";
export type Session = "FULL" | "FN" | "AN";
export type Category = "Volunteer" | "Participation" | "Placement" | "Other";
export type Action = "APPROVE" | "REJECT";

export const CATEGORIES: Category[] = ["Volunteer", "Participation", "Placement", "Other"];
export const SESSIONS: { value: Session; label: string }[] = [
  { value: "FULL", label: "Full day" },
  { value: "FN", label: "Forenoon (FN)" },
  { value: "AN", label: "Afternoon (AN)" },
];
export const ROLE_LABELS: Record<Role, string> = {
  FA: "Faculty Advisor",
  AA: "Academic Advisor",
  PC: "Placement Coordinator",
  HOD: "Head of Department",
};
export const STATUS_LABELS: Record<EntryStatus, string> = {
  PENDING: "Waiting for approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** Roles that can approve or reject. Any one of them may act, whoever is available. */
export const APPROVER_ROLES: Role[] = ["AA", "PC", "HOD"];

export function isApprover(role: Role): boolean {
  return APPROVER_ROLES.includes(role);
}

/** Department ODs (typed or uploaded as a list) are created by approvers. FAs only view. */
export function canUploadDeptOd(role: Role): boolean {
  return isApprover(role);
}

// SRM register numbers look like RA2311004010123: "RA" followed by 13 digits.
const REG_NO_PATTERN = /^RA\d{13}$/;

export function normalizeRegNo(input: string): string {
  return input.trim().toUpperCase();
}

export function isValidRegNo(input: string): boolean {
  return REG_NO_PATTERN.test(normalizeRegNo(input));
}

/**
 * Finds every Reg. No. in the text of an uploaded document (Excel, CSV, PDF, Word),
 * wherever it appears: in a column, a table or a sentence. Duplicates are removed,
 * order is kept. A number glued to more digits (RA + 14 digits) is not taken.
 */
export function extractRegNos(text: string): string[] {
  const found = text.toUpperCase().match(/(?<![A-Z0-9])RA[ \t]?\d{13}(?!\d)/g) ?? [];
  return [...new Set(found.map((r) => r.replace(/[ \t]/, "")))];
}

/**
 * Parses the Reg. No. list a staff member pastes when uploading a department OD.
 * Accepts commas, spaces or new lines as separators and removes duplicates.
 */
export function parseRegNoList(text: string): { valid: string[]; invalid: string[] } {
  const tokens = text
    .split(/[\s,;]+/)
    .map(normalizeRegNo)
    .filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const token of new Set(tokens)) {
    (isValidRegNo(token) ? valid : invalid).push(token);
  }
  return { valid, invalid };
}

/**
 * Who may do what.
 * - AA, Placement Coordinator and HOD can each approve or reject a pending OD.
 *   The first one to act decides it; it is then closed for the others.
 * - FA can see their own students' ODs but not change them.
 */
export function canAct(role: Role, action: Action, status: EntryStatus): boolean {
  return isApprover(role) && status === "PENDING" && (action === "APPROVE" || action === "REJECT");
}

export function nextStatus(action: Action): EntryStatus {
  return action === "APPROVE" ? "APPROVED" : "REJECTED";
}

export interface DateRange {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  session: Session;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function validateDateRange(range: DateRange): string | null {
  if (!DATE_PATTERN.test(range.fromDate) || !DATE_PATTERN.test(range.toDate)) {
    return "Enter valid dates.";
  }
  if (range.toDate < range.fromDate) return "The end date cannot be before the start date.";
  if (range.session !== "FULL" && range.fromDate !== range.toDate) {
    return "A forenoon or afternoon OD must be for a single day.";
  }
  const days = (Date.parse(range.toDate) - Date.parse(range.fromDate)) / 86_400_000 + 1;
  if (days > 15) return "One OD request can cover at most 15 days.";
  return null;
}

/**
 * Two ODs clash if their dates overlap, except when both are half-day ODs
 * on the same single day for different halves (FN vs AN).
 */
export function rangesClash(a: DateRange, b: DateRange): boolean {
  const overlap = a.fromDate <= b.toDate && b.fromDate <= a.toDate;
  if (!overlap) return false;
  if (a.session !== "FULL" && b.session !== "FULL" && a.session !== b.session) return false;
  return true;
}

export const PROOF_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
};

/** File types accepted as a department's student list. */
export const LIST_TYPES: Record<string, string> = {
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

/** Works out a list file's type from its name, since browsers report some types inconsistently. */
export function listTypeOf(fileName: string): string | null {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  return Object.values(LIST_TYPES).includes(ext) ? ext : null;
}
export const MAX_PROOF_BYTES = 2 * 1024 * 1024;

export function validateProof(file: { type: string; size: number } | null, required: boolean): string | null {
  if (!file || file.size === 0) return required ? "Attach proof (PDF, PNG or JPG)." : null;
  if (!PROOF_TYPES[file.type]) return "Proof must be a PDF, PNG or JPG file.";
  if (file.size > MAX_PROOF_BYTES) return "Proof must be 2 MB or smaller.";
  return null;
}
