"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

let instance: Lenis | null = null;

/** Lenis en cours (null si « moins d'animations » ou pas encore démarré). */
export const lenisActif = () => instance;

/** Défile jusqu'à un élément, en laissant la place de l'en-tête fixe. */
export function defilerVers(cible: string | HTMLElement, decalage = -72) {
  if (instance) return instance.scrollTo(cible, { offset: decalage });
  const el = typeof cible === "string" ? document.querySelector(cible) : cible;
  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + decalage });
}

/**
 * Défilement doux (Lenis) synchronisé avec GSAP ScrollTrigger.
 * Une seule horloge (celle de GSAP) fait avancer Lenis : les animations liées au défilement
 * restent calées sur la position réelle. Désactivé si l'utilisateur demande moins d'animations.
 */
export function DefilementDoux() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    instance = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const avancer = (temps: number) => lenis.raf(temps * 1000);
    gsap.ticker.add(avancer);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(avancer);
      lenis.destroy();
      instance = null;
    };
  }, []);

  return null;
}
