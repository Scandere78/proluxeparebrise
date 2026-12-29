"use client";

import { useState, type FormEvent } from "react";
import { FormError, TextField } from "@/components/site/form-parts";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [shown, setShown] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    const { error: failure } = await authClient.signIn.username({
      username: String(data.get("username")).trim(),
      password: String(data.get("password")),
    });
    if (!failure) return window.location.assign("/admin");
    setPending(false);
    // Même message pour un pseudo inconnu : on ne dit pas quels comptes existent.
    setError(
      failure.status === 429 ? "Trop d'essais. Attendez une minute." : "Pseudo ou mot de passe incorrect.",
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <TextField label="Pseudo" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      <div>
        <TextField
          label="Mot de passe"
          name="password"
          type={shown ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-dim">
          <input
            type="checkbox"
            checked={shown}
            onChange={(event) => setShown(event.target.checked)}
            className="size-5 accent-brand"
          />
          Afficher le mot de passe
        </label>
      </div>
      <FormError message={error} />
      <button type="submit" disabled={pending} className="btn btn-action min-h-14 text-lg">
        {pending ? "Connexion" : "Se connecter"}
      </button>
    </form>
  );
}
