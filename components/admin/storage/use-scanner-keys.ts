import { useEffect, type RefObject } from "react";

/** La douchette tape comme un clavier : on l'écoute même quand le champ n'est pas choisi. */
export function useScannerKeys(field: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 || event.key === " ") return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || document.querySelector("dialog[open]")) return;
      // Avant les raccourcis N et F : un code peut commencer par ces lettres.
      event.stopImmediatePropagation();
      field.current?.focus();
      // Un mot oublié là ne se colle pas devant le code.
      field.current?.select();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [field]);
}
