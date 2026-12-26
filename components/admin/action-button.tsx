"use client";

import { useState, useTransition } from "react";
import type { AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";

type Props = { label: string; pendingLabel: string; action: () => Promise<AdminResult>; className?: string };

export function ActionButton({ label, pendingLabel, action, className = "btn btn-action" }: Props) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<AdminResult | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        className={className}
        onClick={() => startTransition(async () => setResult(await attempt(action)))}
      >
        {pending ? pendingLabel : label}
      </button>
      <span role="status" className={`font-bold ${result && !result.ok ? "text-action" : "text-dim"}`}>
        {result?.message}
      </span>
    </>
  );
}
