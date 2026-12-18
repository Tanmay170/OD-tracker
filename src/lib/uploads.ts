import { randomUUID } from "node:crypto";
import { getProofFile, saveProofFile } from "./queries";
import { PROOF_TYPES } from "./rules";

// Proof files get a random name so they can't be guessed or collide.
// They are stored in the database, so nothing extra is needed on Vercel or Supabase.
export const PROOF_NAME_PATTERN = /^[0-9a-f-]{36}\.(pdf|png|jpg|xlsx|csv|docx|txt)$/;

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

/** Saves a proof file, or a department's student list (pass its extension). */
export async function saveProof(file: File, ext = PROOF_TYPES[file.type]): Promise<string> {
  const name = `${randomUUID()}.${ext}`;
  await saveProofFile(name, CONTENT_TYPES[ext], Buffer.from(await file.arrayBuffer()));
  return name;
}

export async function loadProof(name: string) {
  return PROOF_NAME_PATTERN.test(name) ? getProofFile(name) : undefined;
}
