"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { resendInvoice } from "@/app/actions/admin-invoices";
import { setOrderReady } from "@/app/actions/admin-shop";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { GarageDot } from "@/components/admin/plate";
import type { Todo } from "@/lib/admin/todos";

const BUTTON = "btn btn-line min-h-11 shrink-0 px-4 py-2 sm:min-w-28";

/** Ce qui attend quelqu'un. Une ligne faite s'en va tout de suite, et revient si le serveur dit non. */
export function TodoList({ todos, total }: { todos: Todo[]; total: number }) {
  const announce = useAnnounce();
  const [shown, remove] = useOptimistic(todos, (list, id: string) => list.filter((todo) => todo.id !== id));
  const [, startTransition] = useTransition();

  function run(todo: Todo) {
    startTransition(async () => {
      remove(todo.id);
      const result = await attempt(() => (todo.kind === "invoice" ? resendInvoice(todo.id) : setOrderReady(todo.id, true)));
      const undo =
        result.ok && todo.kind === "order"
          ? () => startTransition(async () => announce(await attempt(() => setOrderReady(todo.id, false))))
          : undefined;
      announce({ ...result, undo });
    });
  }

  if (shown.length === 0) return <p className="mt-4 text-dim">Tout est à jour.</p>;
  return (
    <>
      <ul className="mt-2 divide-y divide-line">
        {shown.map((todo) => (
          <li key={todo.id} className="flex min-h-[4.5rem] items-center gap-4 sm:gap-5">
            <GarageDot site={todo.site} />
            <div className="min-w-0 flex-1 leading-snug">
              <Link href={todo.href} className="block truncate text-[1.0625rem] font-semibold underline-offset-4 hover:underline">
                {todo.title}
              </Link>
              <p className="truncate text-[0.9375rem] text-dim">{todo.detail}</p>
            </div>
            {todo.kind === "open" ? (
              <Link href={todo.href} className={BUTTON}>
                {todo.action}
              </Link>
            ) : (
              <button type="button" onClick={() => run(todo)} className={BUTTON}>
                {todo.action}
              </button>
            )}
          </li>
        ))}
      </ul>
      {total > todos.length && <p className="mt-3 text-[0.9375rem] text-dim">{total - todos.length > 1 ? `Et ${total - todos.length} autres.` : "Et une autre."}</p>}
    </>
  );
}
