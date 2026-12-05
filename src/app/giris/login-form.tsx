"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Field } from "@/components/site/field";
import { loginAction, type LoginState } from "./actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <>
      {state.error && (
        <p className="af-msg" role="alert">
          {state.error}
        </p>
      )}
      <form action={formAction} className="af-form">
        <Field
          id="email"
          name="email"
          label="E-posta"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="off"
          spellCheck={false}
          required
          placeholder="ornek@restoran.com"
          defaultValue={state.email}
          key={state.email ?? "e"}
        />
        <Field id="password" name="password" label="Şifre" reveal autoComplete="current-password" required />
        <button type="submit" className="af-btn" disabled={pending}>
          {pending && <Loader2 size={16} className="spin" aria-hidden />}
          {pending ? "Giriş yapılıyor…" : "Giriş yap"}
        </button>
      </form>
    </>
  );
}
