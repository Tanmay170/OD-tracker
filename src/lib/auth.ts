import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import type { Role } from "./rules";

// Staff sessions: a cookie holding "<staffId>.<signature>", signed with a server secret
// so it can't be edited to impersonate someone else.
const COOKIE = "od_session";
const SECRET = process.env.SESSION_SECRET ?? "dev-only-secret-change-me";

export interface StaffUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

function sign(value: string): string {
  return createHmac("sha256", SECRET).update(value).digest("hex");
}

export async function startSession(staffId: number) {
  const value = String(staffId);
  (await cookies()).set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function getCurrentStaff(): Promise<StaffUser | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [value, signature] = raw.split(".");
  if (!value || !signature) return null;
  const expected = Buffer.from(sign(value));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const row = getDb()
    .prepare("SELECT id, name, email, role FROM staff WHERE id = ?")
    .get(Number(value)) as StaffUser | undefined;
  return row ?? null;
}

export async function requireStaff(): Promise<StaffUser> {
  const user = await getCurrentStaff();
  if (!user) redirect("/staff/login");
  return user;
}
