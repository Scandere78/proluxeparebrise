"use client";

import { useState, type FormEvent } from "react";
import { TextField } from "@/components/site/form-parts";
import { authClient } from "@/lib/auth-client";

export function PasswordForm() {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get("next"));
    if (newPassword.length < 12) return setMessage({ ok: false, text: "12 caractères au minimum." });
    setPending(true);
    const { error } = await authClient.changePassword({
      currentPassword: String(data.get("current")),
      newPassword,
      revokeOtherSessions: true,
    });
    setPending(false);
    if (error) {
      return setMessage({
        ok: false,
        text: error.status === 429 ? "Trop d'essais, attendez une minute." : "Mot de passe actuel incorrect.",
      });
    }
    form.reset();
    setMessage({ ok: true, text: "Mot de passe changé. Les autres appareils sont déconnectés." });
  }

  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5">
      <TextField label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" required />
      <TextField
        label="Nouveau mot de passe"
        name="next"
        type="password"
        autoComplete="new-password"
        hint="12 caractères au minimum"
        required
      />
      <button type="submit" disabled={pending} className="btn btn-line justify-self-start">
        {pending ? "En cours" : "Changer le mot de passe"}
      </button>
      <p role="status" className={`font-bold ${message?.ok === false ? "text-action" : "text-dim"}`}>
        {message?.text}
      </p>
    </form>
  );
}
