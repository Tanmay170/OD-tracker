import { randomUUID } from "node:crypto";
import { getProofFile, saveProofFile } from "./queries";
import { PROOF_TYPES } from "./rules";

// Proof files get a random name so they can't be guessed or collide.
// They are stored in the database, so nothing extra is needed on Vercel or Supabase.
export const PROOF_NAME_PATTERN = /^[0-9a-f-]{36}\.(pdf|png|jpg)$/;

export async function saveProof(file: File): Promise<string> {
  const name = `${randomUUID()}.${PROOF_TYPES[file.type]}`;
  await saveProofFile(name, file.type, Buffer.from(await file.arrayBuffer()));
  return name;
}

export async function loadProof(name: string) {
  return PROOF_NAME_PATTERN.test(name) ? getProofFile(name) : undefined;
}
