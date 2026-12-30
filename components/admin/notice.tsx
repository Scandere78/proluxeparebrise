"use client";

import { X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export type Notice = { ok: boolean; message: string; undo?: () => void };

const LIFE_MS = 7000;
const Announce = createContext<(notice: Notice | null) => void>(() => {});
export const useAnnounce = () => useContext(Announce);

function subscribeToDialogs(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
  return () => observer.disconnect();
}

/** Une boîte modale rend inerte tout ce qui est dehors : le message vit dans celle du dessus, ou dans la page. */
const readHost = () =>
  document.activeElement?.closest("dialog:modal") ?? [...document.querySelectorAll("dialog:modal")].at(-1) ?? document.body;

/** Messages du back-office, et retour en arrière quand le geste s'annule. */
export function NoticeProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const host = useSyncExternalStore(subscribeToDialogs, readHost, () => null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hold = useCallback(() => clearTimeout(timer.current), []);
  const release = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), LIFE_MS);
  }, []);

  useEffect(() => {
    const element = box.current;
    if (!notice || !element) return;
    // En « popover », le message passe devant une fiche ouverte.
    if (element.matches(":popover-open")) element.hidePopover();
    element.showPopover();
    release();
    return hold;
  }, [notice, host, hold, release]);

  return (
    <Announce.Provider value={setNotice}>
      {children}
      {host &&
        createPortal(
          <div
            ref={box}
            popover="manual"
            role="status"
            data-site="ADMIN"
            onPointerEnter={hold}
            onPointerLeave={release}
            onFocus={hold}
            onBlur={release}
            className="on-dark fixed inset-auto overflow-visible bottom-24 left-1/2 m-0 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 bg-transparent lg:bottom-8"
          >
            {notice && (
              <div className="toast flex items-center gap-2 rounded-2xl bg-ink py-1.5 pl-5 pr-1.5 text-white shadow-[0_12px_32px_rgb(20_22_40/.28)]">
                <p className="py-2 pr-3 font-semibold">{notice.message}</p>
                {notice.undo && (
                  <button
                    type="button"
                    className="min-h-11 rounded-[10px] bg-white/15 px-4 font-semibold hover:bg-white/25"
                    onClick={() => {
                      notice.undo?.();
                      setNotice(null);
                    }}
                  >
                    Annuler
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Fermer ce message"
                  onClick={() => setNotice(null)}
                  className="grid size-11 shrink-0 place-items-center rounded-[10px] hover:bg-white/15"
                >
                  <X aria-hidden className="size-5" />
                </button>
              </div>
            )}
          </div>,
          host,
        )}
    </Announce.Provider>
  );
}
