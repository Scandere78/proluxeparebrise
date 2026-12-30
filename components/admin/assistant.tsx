"use client";

import { ArrowUp, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { createAppointment, setPrice, setStock, type AdminResult } from "@/app/actions/admin";
import { askAssistant } from "@/app/actions/admin-assistant";
import { billAppointment, resendInvoice, settleInvoice } from "@/app/actions/admin-invoices";
import { confirmRequest, moveAppointment, setOrderReady, writeToCustomer } from "@/app/actions/admin-shop";
import { moveCar } from "@/app/actions/admin-workshop";
import { attempt } from "@/components/admin/attempt";
import type { Hit, Job, Part, Proposal } from "@/lib/admin/assistant-parts";
import type { Site } from "@/lib/generated/prisma/enums";

const HOME = "/admin";
const REMEMBERED = 3;
const QUESTIONS = ["Qui vient demain ?", "Qui n'a pas payé ?", "Le chiffre du mois ?"];
const STOCK_QUESTIONS = ["Où sont les plaquettes de frein ?", "Combien de batteries en stock ?", "Qui n'a pas payé ?"];

function toForm(fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** Les mêmes actions que les boutons du back-office : l'assistant n'a aucun droit de plus. */
function perform(job: Job): Promise<AdminResult> {
  switch (job.do) {
    case "car":
      return moveCar(job.id, job.move);
    case "confirm":
      return confirmRequest(job.id);
    case "move":
      return moveAppointment(job);
    case "write":
      return writeToCustomer(job.id, job.news);
    case "add":
      // Le formulaire ouvre ensuite le planning ; ici on reste dans la conversation.
      return createAppointment(toForm(job.fields)).then((result) => (result.ok ? { ok: true, message: "Au planning." } : result));
    case "bill":
      return billAppointment(toForm(job.fields));
    case "paid":
      return settleInvoice(job.id, job.method);
    case "send":
      return resendInvoice(job.id);
    case "orderReady":
      return setOrderReady(job.id, true);
    case "stock":
      return setStock(job.id, job.seen, job.stock);
    case "price":
      return setPrice(job.id, job.seen, job.cents);
  }
}

/** Le geste inverse, quand il existe. Un mail parti ou une facture créée ne se reprennent pas. */
function reverse(job: Job): (() => Promise<AdminResult>) | null {
  switch (job.do) {
    case "car":
      return () => moveCar(job.id, job.back);
    case "move":
      return () => moveAppointment({ id: job.id, seen: job.next, next: job.seen });
    case "paid":
      return () => settleInvoice(job.id, null);
    case "stock":
      return () => setStock(job.id, job.stock, job.seen);
    case "price":
      return () => setPrice(job.id, job.cents, job.seen);
    default:
      return null;
  }
}

type Outcome = {
  state: "running" | "done" | "failed" | "undone";
  message: string;
  /** La suite proposée, gardée ici : refermer l'assistant ne doit pas faire oublier un mail parti. */
  next?: Outcome;
};
type Turn = { id: number; text: string; parts: Part[] | null; error: string; outcomes: Record<number, Outcome> };
type Link = { href: string; sentence?: string; site?: Site };
type Sentence = { text: string; site?: Site };

type Assistant = {
  turns: Turn[];
  isOpen: boolean;
  isBusy: boolean;
  setOpen: (open: boolean) => void;
  send: (text: string) => Promise<void>;
  change: (turn: number, part: number, next: { part?: Part; outcome?: Outcome }) => void;
  /** Une facture à remplir, déposée par l'assistant et reprise par le formulaire. */
  sentence: Sentence | null;
  takeSentence: () => void;
  follow: (link: Link) => void;
};
const AssistantContext = createContext<Assistant | null>(null);
export const useAssistant = () => useContext(AssistantContext);

/** Une demande est finie quand tout ce qu'elle proposait est fait et qu'aucune question ne reste. */
const isDone = ({ parts, outcomes }: Turn) =>
  parts !== null && parts.every((part, index) => (part.kind === "act" ? outcomes[index]?.state === "done" : part.kind !== "ask" && part.kind !== "choose"));

export function AssistantProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [turns, setTurns] = useState<Turn[]>([]);
  // Ouvert sur une page précise : en changer referme, sans rien à synchroniser.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const counter = useRef(0);
  const shownPath = useRef(path);
  useEffect(() => {
    shownPath.current = path;
  });
  const isBusy = turns.at(-1)?.parts === null && !turns.at(-1)?.error;

  const update = (id: number, next: (turn: Turn) => Partial<Turn>) =>
    setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...next(turn) } : turn)));

  async function send(text: string) {
    const id = ++counter.current;
    const read = turns.filter(({ error }) => !error);
    // Un geste accepté clôt ce qui le précède. Une simple question, non : on regarde le planning avant de donner l'heure.
    const lastDone = read.findLastIndex((turn) => isDone(turn) && Object.values(turn.outcomes).some(({ state }) => state === "done"));
    const earlier = read.map((turn, index) => ({ text: turn.text, done: index <= lastDone || isDone(turn) })).slice(-REMEMBERED);
    setTurns((all) => [...all, { id, text, parts: null, error: "", outcomes: {} }]);
    setOpenOn(path);
    const reply = await attempt(() => askAssistant({ text, earlier, page: path }));
    if (!("parts" in reply)) return update(id, () => ({ error: reply.message }));
    update(id, () => ({ parts: reply.parts }));
    // Une page s'ouvre seule si c'était la seule demande ; sinon elle ferait perdre le reste.
    const [only] = reply.parts;
    // Pas si le garage a changé de page en attendant : ce qu'il y tape serait perdu.
    if (reply.parts.length === 1 && only.kind === "open" && shownPath.current === path) {
      follow(only);
      router.push(only.href, { scroll: !only.href.startsWith("/admin/rendez-vous/") });
    }
  }

  const follow = ({ sentence: text, site }: Link) => {
    if (text) setSentence({ text, site });
  };

  const value: Assistant = {
    turns,
    isBusy,
    isOpen: openOn === path,
    setOpen: (open) => setOpenOn(open ? path : null),
    send,
    change: (id, index, { part, outcome }) =>
      update(id, (turn) => ({
        parts: part ? turn.parts!.map((old, at) => (at === index ? part : old)) : turn.parts,
        outcomes: outcome ? { ...turn.outcomes, [index]: outcome } : turn.outcomes,
      })),
    sentence,
    takeSentence: () => setSentence(null),
    follow,
  };
  return (
    <AssistantContext.Provider value={value}>
      {children}
      {path !== HOME && <Bubble />}
    </AssistantContext.Provider>
  );
}

/** Sur l'accueil : le champ en bas, sous les sections ; dès la première demande, la conversation prend l'écran. */
export function AssistantHome({ onStock = false }: { onStock?: boolean }) {
  const { isOpen, setOpen, turns, send, isBusy } = useAssistant()!;
  return (
    <section aria-label="Assistant" className="ask" data-open={isOpen || undefined}>
      {isOpen && (
        <>
          <div className="ask-head">
            <h2 className="title title-md">Assistant</h2>
            <button type="button" onClick={() => setOpen(false)} className="link">
              Fermer
            </button>
          </div>
          <Thread />
        </>
      )}
      {!isOpen && (
        <p className={turns.length ? "ask-more" : "ask-more ask-examples"}>
          {turns.length > 0 ? (
            <button type="button" onClick={() => setOpen(true)}>
              Reprendre la conversation
            </button>
          ) : (
            (onStock ? STOCK_QUESTIONS : QUESTIONS).map((question) => (
              <button key={question} type="button" disabled={isBusy} onClick={() => send(question)}>
                {question}
              </button>
            ))
          )}
        </p>
      )}
      <Ask />
    </section>
  );
}

/** Partout ailleurs : une bulle, et la même conversation. */
function Bubble() {
  const { isOpen, setOpen, turns } = useAssistant()!;
  const bubble = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => bubble.current?.focus());
  }
  if (!isOpen) {
    return (
      <button ref={bubble} type="button" aria-label="Ouvrir l'assistant" onClick={() => setOpen(true)} className="bubble">
        <MessageCircle aria-hidden strokeWidth={2} className="size-6" />
      </button>
    );
  }
  return (
    <section role="dialog" aria-label="Assistant" className="bubble-panel" onKeyDown={(event) => event.key === "Escape" && close()}>
      <div className="ask-head">
        <h2 className="title title-md">Assistant</h2>
        <button type="button" aria-label="Fermer l'assistant" onClick={close} className="-mr-2 grid size-11 place-items-center rounded transition-transform active:scale-95">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {turns.length ? <Thread /> : (
        <p className="flex-1 px-4 py-5 text-dim md:px-5">Par exemple : la Clio de M. Martin est finie, préviens-le.</p>
      )}
      <Ask autoFocus />
    </section>
  );
}

function Ask({ autoFocus }: { autoFocus?: boolean }) {
  const { send, isBusy } = useAssistant()!;
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (isBusy) return;
    if (text.trim().length < 2) return field.current?.focus();
    setText("");
    send(text.trim());
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    submit();
  }
  return (
    <form onSubmit={submit} className="ask-bar">
      <textarea
        ref={field}
        autoFocus={autoFocus}
        rows={1}
        maxLength={600}
        aria-label="Votre demande"
        placeholder="Demandez quelque chose"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="submit" aria-label="Envoyer" disabled={isBusy}>
        <ArrowUp aria-hidden strokeWidth={2.4} className="size-5" />
      </button>
    </form>
  );
}

function Thread() {
  const { turns } = useAssistant()!;
  const box = useRef<HTMLDivElement>(null);
  const last = turns.at(-1);
  // La dernière demande reste en vue quand sa réponse arrive.
  useEffect(() => {
    const element = box.current;
    element?.scrollTo({ top: element.scrollHeight });
  }, [last?.id, last?.parts, last?.error]);
  return (
    <div ref={box} role="log" aria-live="polite" className="ask-thread no-scrollbar">
      {turns.map((turn) => (
        <TurnView key={turn.id} turn={turn} />
      ))}
    </div>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  const { change } = useAssistant()!;
  const { parts, outcomes, error } = turn;
  const waiting = (parts ?? []).flatMap((part, index) => (part.kind === "act" && outcomes[index]?.state !== "done" ? [{ index, job: part.proposal.job }] : []));
  const isRunning = Object.values(outcomes).some(({ state }) => state === "running");
  const isStarted = Object.keys(outcomes).length > 0;

  async function run(index: number, job: Job) {
    change(turn.id, index, { outcome: { state: "running", message: "" } });
    const { ok, message } = await attempt(() => perform(job));
    change(turn.id, index, { outcome: { state: ok ? "done" : "failed", message } });
    return ok;
  }
  /** Dans l'ordre dit, et on s'arrête au premier refus : la suite en dépend peut-être. */
  async function runAll() {
    for (const { index, job } of waiting) if (!(await run(index, job))) return;
  }

  return (
    <div className="ask-turn">
      <p className="ask-said">{turn.text}</p>
      {error ? (
        <p className="font-bold text-action">{error}</p>
      ) : !parts ? (
        <p className="text-dim">Lecture</p>
      ) : (
        parts.map((part, index) => (
          <PartView
            key={index}
            part={part}
            outcome={outcomes[index]}
            isLocked={isRunning}
            isOneOfMany={waiting.length > 1 && !isStarted}
            onPick={(proposal) => change(turn.id, index, { part: { kind: "act", proposal } })}
            onRun={(job) => run(index, job)}
            onNext={async (job) => {
              const done: Outcome = { state: "done", message: outcomes[index]?.message ?? "" };
              change(turn.id, index, { outcome: { ...done, next: { state: "running", message: "" } } });
              const { ok, message } = await attempt(() => perform(job));
              change(turn.id, index, { outcome: { ...done, next: { state: ok ? "done" : "failed", message } } });
            }}
            onUndo={async (undo) => {
              change(turn.id, index, { outcome: { state: "running", message: "" } });
              const { ok, message } = await attempt(undo);
              change(turn.id, index, { outcome: { state: ok ? "undone" : "done", message } });
            }}
          />
        ))
      )}
      {waiting.length > 1 && !isStarted && (
        <button type="button" onClick={runAll} className="btn btn-action mt-4">
          Tout faire
        </button>
      )}
    </div>
  );
}

type PartProps = {
  part: Part;
  outcome?: Outcome;
  isLocked: boolean;
  /** « Tout faire » est alors le bouton principal. */
  isOneOfMany: boolean;
  onPick: (proposal: Proposal) => void;
  onRun: (job: Job) => Promise<boolean>;
  onNext: (job: Job) => Promise<void>;
  onUndo: (undo: () => Promise<AdminResult>) => void;
};

function PartView({ part, onPick, ...act }: PartProps) {
  const { follow } = useAssistant()!;
  switch (part.kind) {
    case "say":
    case "ask":
      return (
        <div>
          <p>{part.text}</p>
          {part.hits && part.hits.length > 0 && <Hits hits={part.hits} />}
        </div>
      );
    case "open":
      return (
        <p>
          {part.text}{" "}
          <Link href={part.href} onClick={() => follow(part)} className="link">
            Ouvrir
          </Link>
        </p>
      );
    case "choose":
      return (
        <div>
          <p>{part.text}</p>
          <ul className="ask-list">
            {part.choices.map(({ label, detail, proposal }, index) => (
              <li key={index}>
                <button type="button" onClick={() => onPick(proposal)}>
                  <b>{label}</b>
                  <span>{detail}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      );
    case "act":
      return <ProposalView proposal={part.proposal} {...act} />;
  }
}

function Hits({ hits }: { hits: Hit[] }) {
  const { follow } = useAssistant()!;
  return (
    <ul className="ask-list">
      {hits.map(({ title, detail, href, ...link }) => (
        <li key={href}>
          <Link href={href} onClick={() => follow({ href, ...link })} scroll={!href.startsWith("/admin/rendez-vous/")}>
            <b>{title}</b>
            <span>{detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ProposalView({ proposal, outcome, isLocked, isOneOfMany, onRun, onNext, onUndo }: Omit<PartProps, "part" | "onPick"> & { proposal: Proposal }) {
  const { title, facts, button, job, next } = proposal;
  const isDoneNow = outcome?.state === "done";
  const followUp = outcome?.next;
  const undo = reverse(job);
  return (
    <div className="ask-job">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        {facts.map((fact) => (
          <p key={fact} className="text-dim">
            {fact}
          </p>
        ))}
        {outcome?.message && (
          <p role="status" className={`mt-1 font-bold ${outcome.state === "failed" ? "text-action" : ""}`}>
            {outcome.message}
          </p>
        )}
        {followUp?.message && (
          <p role="status" className={`mt-1 font-bold ${followUp.state === "failed" ? "text-action" : ""}`}>
            {followUp.message}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {!isDoneNow && (
          <button type="button" disabled={isLocked} onClick={() => onRun(job)} className={`btn ${isOneOfMany ? "btn-line" : "btn-action"}`}>
            {outcome?.state === "running" ? "En cours" : outcome?.state === "failed" ? "Réessayer" : button}
          </button>
        )}
        {isDoneNow && next && followUp?.state !== "done" && (
          <button type="button" disabled={isLocked || followUp?.state === "running"} onClick={() => onNext(next.job)} className="btn btn-action">
            {next.button}
          </button>
        )}
        {isDoneNow && undo && !followUp && (
          <button type="button" disabled={isLocked} onClick={() => onUndo(undo)} className="btn btn-line">
            Annuler
          </button>
        )}
      </div>
    </div>
  );
}
