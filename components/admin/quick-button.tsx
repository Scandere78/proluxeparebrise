"use client";

import { useTransition, type ReactNode } from "react";
import type { AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";

type Props = {
  action: () => Promise<AdminResult>;
  /** Le geste inverse, proposé dans le message. */
  undo?: () => Promise<AdminResult>;
  className?: string;
  children: ReactNode;
};

/** Un geste, un clic : le bouton se bloque le temps de la réponse, le message dit le résultat. */
export function QuickButton({ action, undo, className = "act", children }: Props) {
  const [pending, startTransition] = useTransition();
  const announce = useAnnounce();
  const run = async (call: () => Promise<AdminResult>, back?: () => void) => {
    const result = await attempt(call);
    if (result) announce({ ...result, undo: result.ok ? back : undefined });
  };
  return (
    <button
      type="button"
      disabled={pending}
      className={className}
      onClick={() => startTransition(() => run(action, undo && (() => startTransition(() => run(undo)))))}
    >
      {children}
    </button>
  );
}
