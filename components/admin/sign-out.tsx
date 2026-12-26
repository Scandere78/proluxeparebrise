"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignOut() {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      className="min-h-11 font-bold underline"
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        window.location.assign("/connexion");
      }}
    >
      Se déconnecter
    </button>
  );
}
