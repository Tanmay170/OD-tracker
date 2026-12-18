// Pure business rules for OD requests. No database or framework code here,
// so everything in this file can be unit-tested directly (see tests/rules.test.ts).

export type Role = "FA" | "AA" | "PC" | "HOD";
export type EntryStatus = "PENDING" | "FA_VERIFIED" | "APPROVED" | "REJECTED";
export type Session = "FULL" | "FN" | "AN";
export type Category = "Volunteer" | "Participation" | "Placement" | "Other";
export type Action = "VERIFY" | "APPROVE" | "REJECT";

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
  PENDING: "Waiting for FA",
  FA_VERIFIED: "Waiting for HOD",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

// SRM register numbers look like RA2311004010123: "RA" followed by 13 digits.
const REG_NO_PATTERN = /^RA\d{13}$/;

export function normalizeRegNo(input: string): string {
  return input.trim().toUpperCase();
}

export function isValidRegNo(input: string): boolean {
  return REG_NO_PATTERN.test(normalizeRegNo(input));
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
 * Who may do what, at which step.
 * - FA verifies or rejects ODs of their own students while the entry is PENDING.
 * - HOD gives final approval once the FA has verified, and may reject at any open step.
 * - AA and PC can view but not change status.
 */
export function canAct(
  role: Role,
  action: Action,
  status: EntryStatus,
  isOwnStudent: boolean,
): boolean {
  if (role === "FA") {
    return isOwnStudent && status === "PENDING" && (action === "VERIFY" || action === "REJECT");
  }
  if (role === "HOD") {
    if (action === "APPROVE") return status === "FA_VERIFIED";
    if (action === "REJECT") return status === "PENDING" || status === "FA_VERIFIED";
  }
  return false;
}

export function nextStatus(action: Action): EntryStatus {
  if (action === "VERIFY") return "FA_VERIFIED";
  if (action === "APPROVE") return "APPROVED";
  return "REJECTED";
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
export const MAX_PROOF_BYTES = 2 * 1024 * 1024;

export function validateProof(file: { type: string; size: number } | null, required: boolean): string | null {
  if (!file || file.size === 0) return required ? "Attach proof (PDF, PNG or JPG)." : null;
  if (!PROOF_TYPES[file.type]) return "Proof must be a PDF, PNG or JPG file.";
  if (file.size > MAX_PROOF_BYTES) return "Proof must be 2 MB or smaller.";
  return null;
}
