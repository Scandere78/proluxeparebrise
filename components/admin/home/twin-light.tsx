"use client";

import { useEffect } from "react";

/** Une voiture survolée dans le planning s'éclaire aussi dans la liste, et l'inverse. */
export function TwinLight() {
  useEffect(() => {
    let lit: Element[] = [];
    function follow(event: PointerEvent) {
      const id = event.pointerType === "mouse" && event.target instanceof Element ? event.target.closest<HTMLElement>("[data-car]")?.dataset.car : undefined;
      if (lit[0] && lit[0].getAttribute("data-car") === id && lit.every((element) => element.isConnected)) return;
      lit.forEach((element) => element.removeAttribute("data-lit"));
      lit = id ? [...document.querySelectorAll(`[data-car="${CSS.escape(id)}"]`)] : [];
      lit.forEach((element) => element.setAttribute("data-lit", ""));
    }
    document.addEventListener("pointerover", follow);
    return () => document.removeEventListener("pointerover", follow);
  }, []);
  return null;
}
