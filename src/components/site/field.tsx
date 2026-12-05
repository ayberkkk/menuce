"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Check, Eye, EyeOff, TriangleAlert } from "lucide-react";

/** Etiket üstte, giriş altta; hata/ipucu hemen altında ve aria-describedby ile bağlı. `reveal`: şifre göster/gizle. */
export function Field({
  id,
  label,
  error,
  hint,
  hintOk,
  reveal,
  ...input
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  hintOk?: boolean;
  reveal?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  const [show, setShow] = useState(false);
  const desc = [hint && !error ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="af-fld">
      <label htmlFor={id}>{label}</label>
      <div className="af-pwf">
        <input
          {...input}
          id={id}
          type={reveal ? (show ? "text" : "password") : input.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={desc}
        />
        {reveal && (
          <button type="button" className="af-eye" onClick={() => setShow((v) => !v)} aria-label="Şifreyi göster" aria-pressed={show}>
            {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {error ? (
        <p className="af-ferr" id={`${id}-err`}>
          <TriangleAlert size={14} aria-hidden />
          {error}
        </p>
      ) : (
        hint && (
          <p className={`af-hint${hintOk ? " ok" : ""}`} id={`${id}-hint`}>
            {hintOk && <Check size={14} aria-hidden />}
            {hint}
          </p>
        )
      )}
    </div>
  );
}
