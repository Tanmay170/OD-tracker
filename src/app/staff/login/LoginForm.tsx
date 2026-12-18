"use client";

import { login } from "@/app/actions";
import { useKeepForm } from "@/components/useKeepForm";
import { Card, Field, Notice, buttonClass, inputClass } from "@/components/ui";

export function LoginForm() {
  const { state, pending, onSubmit } = useKeepForm(login);
  return (
    <Card>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email"><input name="email" type="email" required autoComplete="username" className={inputClass} /></Field>
        <Field label="Password"><input name="password" type="password" required autoComplete="current-password" className={inputClass} /></Field>
        {state?.error && <Notice kind="error">{state.error}</Notice>}
        <button disabled={pending} className={`${buttonClass} w-full`}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
    </Card>
  );
}
