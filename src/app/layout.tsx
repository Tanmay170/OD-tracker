import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { IS_TEMPORARY_STORAGE } from "@/lib/db";

export const metadata: Metadata = {
  title: "Department OD Tracker",
  description: "Apply for, approve and track On-Duty (OD) requests in one place.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold text-slate-900">
              Department <span className="text-indigo-600">OD Tracker</span>
            </Link>
            <div className="flex gap-4 text-sm text-slate-600">
              <Link href="/apply" className="hover:text-slate-900">Apply</Link>
              <Link href="/track" className="hover:text-slate-900">Track</Link>
              <Link href="/staff" className="hover:text-slate-900">Staff</Link>
            </div>
          </nav>
        </header>
        {IS_TEMPORARY_STORAGE && (
          <p className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
            Online demo: data resets from time to time. Staff password for all demo accounts: demo123.
          </p>
        )}
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
