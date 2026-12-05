"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { Field } from "@/components/site/field";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { signupAction, type SignupState } from "./actions";

export function SignupForm() {
  const [state, formAction, pending] = useActionState<SignupState, FormData>(signupAction, {});
  const [password, setPassword] = useState("");
  const e = state.fieldErrors ?? {};
  const v = state.values ?? {};
  // Sunucu yanıtı gelince alanlar gönderilen değerlerle yeniden kurulur
  const k = JSON.stringify(v);

  return (
    <>
      {state.error && (
        <p className="af-msg" role="alert">
          {state.error}
        </p>
      )}
      <form action={formAction} className="af-form" noValidate>
        <Field
          key={`r${k}`}
          id="restaurantName"
          name="restaurantName"
          label="Restoran adı"
          autoComplete="organization"
          maxLength={80}
          required
          placeholder="ör. Çınaraltı Köfte"
          defaultValue={v.restaurantName}
          error={e.restaurantName}
          hint="QR menünün adresi bu addan oluşur; sonra değiştirebilirsiniz."
        />
        <Field
          key={`n${k}`}
          id="name"
          name="name"
          label="Ad soyad"
          autoComplete="name"
          autoCapitalize="words"
          maxLength={80}
          required
          defaultValue={v.name}
          error={e.name}
        />
        <Field
          key={`e${k}`}
          id="email"
          name="email"
          label="E-posta"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          required
          placeholder="ornek@restoran.com"
          defaultValue={v.email}
          error={e.email}
        />
        <Field
          id="password"
          name="password"
          label="Şifre"
          reveal
          autoComplete="new-password"
          required
          value={password}
          onChange={(ev) => setPassword(ev.target.value)}
          error={e.password}
          hint={`En az ${MIN_PASSWORD_LENGTH} karakter`}
          hintOk={password.length >= MIN_PASSWORD_LENGTH}
        />
        {/* Bot tuzağı: ekranda ve klavyede görünmez */}
        <div className="af-trap" aria-hidden>
          <label htmlFor="website">Web sitesi</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <p className="af-note">Hesabınız restoran yöneticisi olarak açılır. Şube, menü ve personeli panelden eklersiniz.</p>
        <button type="submit" className="af-btn" disabled={pending}>
          {pending && <Loader2 size={16} className="spin" aria-hidden />}
          {pending ? "Hesap oluşturuluyor…" : "Hesap oluştur"}
        </button>
      </form>
    </>
  );
}
