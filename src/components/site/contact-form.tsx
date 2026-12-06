"use client";

import { useActionState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { contactAction, type ContactState } from "@/features/contact/actions";

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(contactAction, {});
  if (state.ok) {
    return (
      <div className="lp-contact-done" role="status">
        <CheckCircle2 size={28} aria-hidden />
        <p>
          <strong>Mesajınız bize ulaştı.</strong>
          <br />
          En kısa sürede e-postanıza yanıt vereceğiz.
        </p>
      </div>
    );
  }
  const v = state.values ?? {};
  const err = state.fieldErrors ?? {};
  const field = (name: keyof typeof err, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="lp-cf">
      <label htmlFor={`c-${name}`}>{label}</label>
      <input
        id={`c-${name}`}
        name={name}
        defaultValue={v[name]}
        aria-invalid={err[name] ? true : undefined}
        aria-describedby={err[name] ? `c-${name}-err` : undefined}
        {...props}
      />
      {err[name] && (
        <p className="lp-cf-err" id={`c-${name}-err`}>
          {err[name]}
        </p>
      )}
    </div>
  );
  return (
    <form action={action} className="lp-contact-form" noValidate>
      <div className="lp-cf-row">
        {field("name", "Adınız", { autoComplete: "name", required: true, maxLength: 80 })}
        {field("email", "E-posta", { type: "email", autoComplete: "email", required: true })}
      </div>
      <div className="lp-cf-row">
        {field("phone", "Telefon (isteğe bağlı)", { type: "tel", autoComplete: "tel", maxLength: 30 })}
        {field("restaurant", "Restoran (isteğe bağlı)", { autoComplete: "organization", maxLength: 80 })}
      </div>
      <div className="lp-cf">
        <label htmlFor="c-message">Mesajınız</label>
        <textarea
          id="c-message"
          name="message"
          rows={5}
          required
          maxLength={2000}
          defaultValue={v.message}
          aria-invalid={err.message ? true : undefined}
          aria-describedby={err.message ? "c-message-err" : undefined}
        />
        {err.message && (
          <p className="lp-cf-err" id="c-message-err">
            {err.message}
          </p>
        )}
      </div>
      {/* Bot tuzağı */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="lp-hp" />
      {state.error && (
        <p className="lp-cf-err" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="lp-btn solid" disabled={pending}>
        {pending ? "Gönderiliyor…" : "Mesajı gönder"} <Send size={14} aria-hidden />
      </button>
    </form>
  );
}
