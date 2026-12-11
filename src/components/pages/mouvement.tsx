"use client";

import { useEffect, useRef } from "react";
import { fcfa } from "@/lib/format";

/** Apparitions au défilement : chaque élément [data-rv] de la page monte en fondu quand il devient visible.
 *  Sans JavaScript ou en mouvement réduit, tout reste visible (la classe « anim » n'est posée qu'ici). */
export function Apparitions() {
  // Repère placé dans la page : Next garde l'ancienne page cachée dans le DOM, on vise donc SA racine .az-pg
  const repere = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const racine = repere.current?.closest<HTMLElement>(".az-pg");
    if (!racine || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    racine.classList.add("anim");
    const io = new IntersectionObserver((entrees) => {
      for (const e of entrees) if (e.isIntersecting) { e.target.classList.add("vu"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -24px 0px" });
    racine.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
    return () => { io.disconnect(); racine.classList.remove("anim"); };
  }, []);
  return <span ref={repere} hidden />;
}

/** Chiffre qui roule de 0 à sa valeur quand il apparaît (valeur finale écrite d'emblée pour les robots). */
export function Chiffre({ valeur }: { valeur: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const e = el.current;
    if (!e || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(([x]) => {
      if (!x.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const pas = (t: number) => {
        const p = Math.min(1, (t - t0) / 1200);
        e.textContent = fcfa(Math.round(valeur * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(pas);
      };
      raf = requestAnimationFrame(pas);
    });
    e.textContent = "0";
    io.observe(e);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [valeur]);
  return <span ref={el}>{fcfa(valeur)}</span>;
}
