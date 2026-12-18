import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { UPLOAD_DIR } from "./db";
import { PROOF_TYPES } from "./rules";

// Proof files get a random name so they can't be guessed or collide.
export const PROOF_NAME_PATTERN = /^[0-9a-f-]{36}\.(pdf|png|jpg)$/;

export async function saveProof(file: File): Promise<string> {
  const name = `${randomUUID()}.${PROOF_TYPES[file.type]}`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return name;
}

export function proofPath(name: string): string | null {
  return PROOF_NAME_PATTERN.test(name) ? path.join(UPLOAD_DIR, name) : null;
}
