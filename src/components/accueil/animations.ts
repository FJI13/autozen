"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useEffect, useState, type RefObject } from "react";
import type { DonneesAccueil } from "@/lib/donnees-accueil";
import { defilerVers, lenisActif } from "@/components/mouvement/defilement-doux";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

// Animations de l'accueil : portage FIDÈLE du script de la maquette v2-accueil-ordinateur-v3
// (design/extraits/v2-accueil-ordinateur-v3/script-6-*.js). Codes M1 à M16 : CAHIER_ANIMATIONS.md.
// Tout ce qui est créé ici (tweens, ScrollTrigger, SplitText) est annulé par useGSAP au démontage ;
// les écouteurs d'événements sont retirés par la liste « retirer ».

const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function useAnimationsAccueil(racine: RefObject<HTMLDivElement | null>, d: DonneesAccueil) {
  // Les positions (origine du zoom de la fenêtre-texte, mode mobile ou ordinateur, découpage des lettres) sont
  // calculées au démarrage : si la LARGEUR change (fenêtre agrandie, téléphone tourné), on défait tout et on
  // recommence. La hauteur seule ne compte pas (barre d'adresse mobile qui apparaît et disparaît).
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let largeur = innerWidth, t: ReturnType<typeof setTimeout>;
    const surTaille = () => { clearTimeout(t); t = setTimeout(() => { if (Math.abs(innerWidth - largeur) > 1) { largeur = innerWidth; setVersion((v) => v + 1); } }, 300); };
    addEventListener("resize", surTaille);
    return () => { removeEventListener("resize", surTaille); clearTimeout(t); };
  }, []);

  useGSAP((_ctx, contextSafe) => {
    const R = racine.current!;
    const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = R) => r.querySelector(s) as T;
    const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = R) => [...r.querySelectorAll(s)] as T[];
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const FINE = matchMedia("(pointer: fine)").matches && innerWidth > 900;
    const MOB = innerWidth <= 900; // maquette v2-accueil-mobile-v1
    const D = RM ? 0.3 : 1;
    const retirer: (() => void)[] = [];
    const ecouter = <K extends keyof WindowEventMap>(cible: Window | Document | Element, type: K | string, fn: EventListener, opt?: AddEventListenerOptions) => {
      cible.addEventListener(type, fn, opt); retirer.push(() => cible.removeEventListener(type, fn, opt));
    };
    let annule = false;

    // Dates par défaut de la recherche : dans 7 jours, pour 3 jours (calculées dans le navigateur)
    const debut = new Date(Date.now() + 7 * 864e5), fin = new Date(debut.getTime() + 3 * 864e5);
    $$<HTMLInputElement>('input[data-date="debut"]').forEach((i) => { i.value = iso(debut); i.min = iso(new Date()); });
    $$<HTMLInputElement>('input[data-date="fin"]').forEach((i) => { i.value = iso(fin); i.min = iso(debut); });

    document.body.classList.add("at-hero");
    const themeAvant = document.body.dataset.theme;
    retirer.push(() => { document.body.classList.remove("at-hero", "has-cur"); document.body.dataset.theme = themeAvant ?? "nuit"; });

    const demarrer = contextSafe!(() => {
      if (annule) return;
      const lenis = lenisActif();

      /* S1 · M4 lettres du titre */
      const sHero = SplitText.create(MOB ? ".word .mob" : ".word .dsk .l1, .word .dsk .l2", { type: "chars", mask: "chars" });
      gsap.set(sHero.chars, { yPercent: RM ? 0 : 105 });
      const heroIn = () => gsap.to(sHero.chars, { yPercent: 0, duration: RM ? 0.01 : 0.8, stagger: 0.03, ease: "power4.out" });

      /* S0 · M1 préchargeur */
      const pre = $("#pre");
      let dejaVu = false;
      try { dejaVu = !!sessionStorage.getItem("az-contact"); } catch {}
      if (RM || dejaVu) { pre.style.display = "none"; heroIn(); }
      else {
        lenis?.stop();
        const o = { v: 0 };
        gsap.timeline({ onComplete: () => { pre.style.display = "none"; lenisActif()?.start(); try { sessionStorage.setItem("az-contact", "1"); } catch {} } })
          .fromTo("#needle", { rotation: -90, svgOrigin: "120 130" }, { rotation: 90, svgOrigin: "120 130", duration: 1, ease: "expo.out" }, 0)
          .to("#arc", { strokeDashoffset: 0, duration: 1, ease: "expo.out" }, 0)
          .to(o, { v: 100, duration: 1, ease: "expo.out", onUpdate: () => { $("#pct").textContent = Math.round(o.v) + " %"; } }, 0)
          .to("#preLogo", { clipPath: "inset(0 0% 0 0)", duration: 0.9, ease: "power2.inOut" }, 0.1)
          .to(pre, { yPercent: -100, duration: 0.6, ease: "expo.inOut" }, 1)
          .add(heroIn, 1.25);
      }

      /* S1 · M3 fenêtre-texte */
      if (!RM && MOB) {
        // Mobile : la photo se voit à travers « ROULEZ », le mot grandit au défilement du doigt
        const st = $("#s1 .stage"), U = $("#U").getBoundingClientRect(), S = st.getBoundingClientRect();
        gsap.set(".win", { transformOrigin: `${U.left - S.left + U.width * 0.5}px ${U.top - S.top + U.height * 0.45}px` });
        gsap.set(".reste", { y: 24 });
        gsap.timeline({ scrollTrigger: { trigger: st, start: "top top", end: "+=90%", scrub: true, pin: true } })
          .to(".win", { scale: 40, ease: "power2.in", duration: 1 }, 0)
          .to(".win", { opacity: 0, duration: 0.12 }, "-=.1")
          .to(".reste", { opacity: 1, y: 0, duration: 0.3 }, "-=.05")
          .to(".voile", { opacity: 1, duration: 0.3 }, "<")
          .to({}, { duration: 0.2 });
      } else if (!RM) {
        const st = $("#s1 .stage"), L = $("#L").getBoundingClientRect(), S = st.getBoundingClientRect();
        gsap.set(".win", { transformOrigin: `${L.left - S.left + L.width * 0.22}px ${L.top - S.top + L.height * 0.55}px` });
        gsap.set(".reste", { y: 30 });
        gsap.timeline({ scrollTrigger: { trigger: st, start: "top top", end: "+=120%", scrub: true, pin: true } })
          .to(".l1", { yPercent: -40, duration: 0.3 }, 0)
          .to(".win", { scale: 46, ease: "power2.in", duration: 1 }, 0)
          .to(".win", { opacity: 0, duration: 0.12 }, "-=.1")
          .to(".reste", { opacity: 1, y: 0, duration: 0.3 }, "-=.05")
          .to(".voile", { opacity: 1, duration: 0.3 }, "<")
          .to({}, { duration: 0.2 });
      } else { gsap.set(".win", { opacity: 0 }); gsap.set(".reste", { opacity: 1 }); gsap.set(".voile", { opacity: 1 }); }
      ScrollTrigger.create({
        trigger: "#s2", start: MOB ? "top 120px" : "top 72px",
        onEnter: () => { $("#top").classList.add("compact"); $("#stick").classList.add("on"); document.body.classList.remove("at-hero"); },
        onLeaveBack: () => { $("#top").classList.remove("compact"); $("#stick").classList.remove("on"); document.body.classList.add("at-hero"); },
      });
      // Résumé de la recherche dans la barre collante (mobile) : « Abidjan · 12 au 15 nov. »
      const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
      const jour = (s: string) => { const [, m, j] = s.split("-"); return { j: +j, m: MC[+m - 1] }; };
      const fRech = $<HTMLFormElement>("form.search");
      const syncSum = () => {
        const sel = $<HTMLSelectElement>("select", fRech), v = sel.selectedOptions[0]?.text ?? sel.value;
        const a = $<HTMLInputElement>('input[data-date="debut"]', fRech).value, b = $<HTMLInputElement>('input[data-date="fin"]', fRech).value;
        let dates = "";
        if (a && b) { const A = jour(a), B = jour(b); dates = A.m === B.m ? ` · ${A.j} au ${B.j} ${B.m}` : ` · ${A.j} ${A.m} au ${B.j} ${B.m}`; }
        $("#sumTxt").textContent = v + dates;
      };
      syncSum(); ecouter(fRech, "change", syncSum);
      ecouter($("#sumBtn"), "click", () => defilerVers("#recherche", -72));

      /* M4 · titres */
      $$(".h.split").forEach((h) => {
        const s = SplitText.create(h, { type: "words,chars" });
        gsap.from(s.chars, { yPercent: RM ? 0 : 80, opacity: 0, duration: RM ? 0.3 : 0.8, stagger: RM ? 0 : 0.03, ease: "power4.out", scrollTrigger: { trigger: h, start: "top 85%", once: true } });
      });

      /* S2 · M5 M6 M9 */
      const bands = $$(".band");
      gsap.fromTo(bands, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: D, stagger: RM ? 0 : 0.08, ease: "power3.inOut", scrollTrigger: { trigger: "#bands", start: "top 75%", once: true } });
      gsap.fromTo($$(".band .base"), { scale: RM ? 1 : 1.15 }, { scale: 1, duration: D, stagger: RM ? 0 : 0.08, ease: "power3.inOut", scrollTrigger: { trigger: "#bands", start: "top 75%", once: true } });
      const roll = (el: HTMLElement, to: number, dur = 1.4) => {
        const o = { v: +(el.dataset.cur || 0) };
        gsap.to(o, { v: to, duration: RM ? 0.01 : dur, ease: "power3.out", onUpdate: () => { el.textContent = fmt(o.v); el.dataset.cur = String(o.v); } });
      };
      const openBand = (b: HTMLElement) => { bands.forEach((x) => x.classList.toggle("open", x === b)); const pr = $(".pr", b); pr.dataset.cur = "0"; roll(pr, +b.dataset.p!, 0.9); };
      bands.forEach((b) => {
        if (!MOB) { ecouter(b, "mouseenter", () => openBand(b)); ecouter(b, "focus", () => openBand(b)); }
        ecouter(b, "click", () => sweep());
        if (FINE && !RM) {
          const top = $(".top", b);
          ecouter(b, "mousemove", ((e: MouseEvent) => { if (!b.classList.contains("open")) return; const r = b.getBoundingClientRect(); gsap.to(top, { clipPath: `circle(110px at ${e.clientX - r.left}px ${e.clientY - r.top}px)`, duration: 0.25, ease: "power2.out" }); }) as EventListener);
          ecouter(b, "mouseleave", () => gsap.to(top, { clipPath: "circle(0px at 50% 50%)", duration: 0.3 }));
        }
      });
      if (MOB) {
        // Mobile : carrousel au doigt, toutes les cartes ouvertes, compteur « 1 / 6 »
        bands.forEach((b) => b.classList.add("open"));
        ScrollTrigger.create({ trigger: "#bands", start: "top 80%", once: true, onEnter: () => bands.forEach((b) => roll($(".pr", b), +b.dataset.p!, 0.9)) });
        const piste = $("#bands");
        ecouter(piste, "scroll", () => { const l = bands[0].getBoundingClientRect().width + 12; $("#catN").textContent = `${Math.min(bands.length, Math.round(piste.scrollLeft / l) + 1)} / ${bands.length}`; }, { passive: true });
      }
      const indexSuv = Math.max(0, d.categories.findIndex((c) => c.id === "suv"));
      if (!MOB && bands[indexSuv]) ScrollTrigger.create({ trigger: "#bands", start: "top 60%", once: true, onEnter: () => openBand(bands[indexSuv]) });

      /* S3 · M7 carte vivante */
      gsap.from($$(".tw"), { y: RM ? 0 : 80, opacity: 0, duration: RM ? 0.3 : 0.9, stagger: RM ? 0 : 0.1, ease: "power3.out", scrollTrigger: { trigger: "#cards", start: "top 80%", once: true } });
      const turb = $("#turb"), disp = $("#disp"), w = { f: 0, s: 0 };
      const wave = (img: HTMLElement, on: boolean) => {
        if (on) img.style.filter = "url(#ripple)";
        gsap.to(w, { f: on ? 0.012 : 0, s: on ? 16 : 0, duration: 0.6, ease: "power2.out", overwrite: true,
          onUpdate: () => { turb.setAttribute("baseFrequency", `${w.f} ${w.f * 2}`); disp.setAttribute("scale", String(w.s)); },
          onComplete: () => { if (!on) img.style.filter = ""; } });
      };
      $$(".vc").forEach((c) => {
        ecouter(c, "click", ((e: MouseEvent) => { if (!(e.target as Element).closest(".fav")) sweep(); }) as EventListener);
        const fav = $<HTMLButtonElement>(".fav", c);
        ecouter(fav, "click", ((e: MouseEvent) => {
          e.preventDefault(); e.stopPropagation();
          const on = fav.getAttribute("aria-pressed") !== "true";
          fav.setAttribute("aria-pressed", String(on)); fav.style.color = on ? "#D6002E" : "";
        }) as EventListener);
        if (!FINE || RM) return;
        const img = $(".vph img", c);
        ecouter(c, "mousemove", ((e: MouseEvent) => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; gsap.to(c, { rotateY: x * 12, rotateX: -y * 12, boxShadow: `${-x * 30}px ${26 + y * 20}px 50px rgba(0,0,0,.5)`, duration: 0.4, ease: "power2.out" }); }) as EventListener);
        ecouter(c, "mouseenter", () => wave(img, true));
        ecouter(c, "mouseleave", () => { wave(img, false); gsap.to(c, { rotateX: 0, rotateY: 0, boxShadow: "0 8px 24px rgba(0,0,0,.3)", duration: 0.5, ease: "power2.out" }); });
      });

      /* S4 · M10 téléphone épinglé */
      const steps = $$(".step"), scr = $$(".phone .scr"), sc = SplitText.create("#caution", { type: "words,chars" });
      gsap.set(scr.slice(1), { yPercent: 100 });
      if (!RM && FINE) {
        gsap.set(sc.chars, { opacity: 0 });
        gsap.timeline({ scrollTrigger: { trigger: "#s4 .pinbox", start: "top top", end: "+=300%", scrub: 0.5, pin: true } })
          .to(steps[0], { opacity: 1, duration: 0.3 }).to({}, { duration: 0.5 })
          .to(scr[1], { yPercent: 0, duration: 0.6, ease: "power3.inOut" }).to(steps[0], { opacity: 0.3, duration: 0.3 }, "<").to(steps[1], { opacity: 1, duration: 0.3 }, "<").to({}, { duration: 0.5 })
          .to(scr[2], { yPercent: 0, duration: 0.6, ease: "power3.inOut" }).to(steps[1], { opacity: 0.3, duration: 0.3 }, "<").to(steps[2], { opacity: 1, duration: 0.3 }, "<")
          .to(sc.chars, { opacity: 1, stagger: 0.01, duration: 0.05 }).to({}, { duration: 0.3 });
      } else if (MOB) {
        // Mobile : cartes empilées, écran en volet, pas d'épinglage
        const gs = $$(".g");
        gs.forEach((g, i) => {
          const s = $(".scr", g);
          gsap.set(s, { yPercent: RM ? 0 : 100 });
          ScrollTrigger.create({ trigger: g, start: "top 78%", once: true, onEnter: () => { gsap.to(s, { yPercent: 0, duration: RM ? 0.3 : 0.9, ease: "power3.inOut" }); } });
          if (!RM && gs[i + 1]) gsap.to(g, { scale: 0.94, opacity: 0.55, ease: "none", scrollTrigger: { trigger: gs[i + 1], start: "top bottom", end: "top 30%", scrub: true } });
        });
        if (!RM) { gsap.set(sc.chars, { opacity: 0 }); gsap.to(sc.chars, { opacity: 1, stagger: 0.015, duration: 0.05, scrollTrigger: { trigger: "#caution", start: "top 85%", once: true } }); }
      } else { gsap.set(steps, { opacity: 1 }); gsap.set(scr[2], { yPercent: 0 }); }

      /* S5 · M11 carte, M9 compteurs */
      const P = (lat: number, lon: number) => [((lon + 8.7) / 6.3) * 520, ((10.85 - lat) / 6.6) * 560];
      const map = $<SVGSVGElement>("#map"), NS = "http://www.w3.org/2000/svg";
      const [ax, ay] = P(d.villes[0].lat, d.villes[0].lon);
      const el = (t: string, a: Record<string, string | number>) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, String(a[k])); map.appendChild(e); return e; };
      const t11 = gsap.timeline({ paused: true });
      if (RM) gsap.set("#contour", { strokeDashoffset: 0 }); else t11.to("#contour", { strokeDashoffset: 0, duration: 1, ease: "power2.inOut" }, 0);
      const cities = $$(".city"), cpt = $$(".city .c");
      d.villes.forEach((v, i) => {
        const [x, y] = P(v.lat, v.lon);
        if (i) { const p = el("path", { d: `M${ax} ${ay} Q ${(ax + x) / 2 + 30} ${(ay + y) / 2 - 30} ${x} ${y}`, fill: "none", stroke: "#D6002E", "stroke-width": 2, pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": 1 }); t11.to(p, { strokeDashoffset: 0, duration: 0.45, ease: "power2.inOut" }, 1.2 + (i - 1) * 0.3); }
        const dot = el("circle", { cx: x, cy: y, r: i ? 7 : 11, fill: "#FAF8F3" });
        const lab = el("text", { x: i === 0 ? x - 16 : x + 14, y: i === 0 ? y - 12 : i === 4 ? y + 22 : y + 5, "text-anchor": i === 0 ? "end" : "start", fill: "#FAF8F3", "font-size": 15, "font-weight": 700, "font-family": "Satoshi, sans-serif" });
        lab.textContent = v.nom.split(" /")[0];
        gsap.set([dot, lab], { opacity: 0 });
        const at = i ? 1.55 + (i - 1) * 0.3 : 1;
        t11.fromTo(dot, { scale: 0, opacity: 0, transformOrigin: "50% 50%" }, { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(2)" }, at)
          .to(lab, { opacity: 1, duration: 0.3 }, at).to(cities[i], { opacity: 1, duration: 0.3 }, at)
          .add(() => roll(cpt[i], v.vehicules, 0.8), at);
      });
      retirer.push(() => map.querySelectorAll("circle, text, path:not(#contour)").forEach((n) => n.remove()));
      if (RM) t11.progress(1); else ScrollTrigger.create({ trigger: "#s5", start: "top 55%", once: true, onEnter: () => { t11.play(); } });

      /* S6 · M9 odomètre, bandeau, M5 avis */
      const odo: gsap.core.Tween[] = [];
      $$(".odo").forEach((o) => {
        o.textContent = "";
        [...o.dataset.v!].forEach((ch, i) => {
          if (!/\d/.test(ch)) { const s = document.createElement("span"); s.textContent = ch; o.appendChild(s); return; }
          const col = document.createElement("span"); col.className = "col";
          for (let k = 0; k < 20; k++) { const dg = document.createElement("span"); dg.textContent = String(k % 10); col.appendChild(dg); }
          o.appendChild(col);
          odo.push(gsap.fromTo(col, { yPercent: 0 }, { yPercent: -(10 + +ch) * 5, duration: RM ? 0.01 : 1.4, ease: "power3.out", delay: i * 0.06, paused: true }));
        });
        o.setAttribute("aria-label", o.dataset.v!);
      });
      let odoFait = false; const odoPlay = () => { if (odoFait) return; odoFait = true; odo.forEach((t) => t.play()); };
      ScrollTrigger.create({ trigger: ".stats", start: "top 90%", once: true, onEnter: odoPlay });
      if (!RM) gsap.to("#track", { xPercent: -50, duration: 40, ease: "none", repeat: -1 });
      gsap.fromTo($$(".rv"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: D, stagger: RM ? 0 : 0.15, ease: "power3.inOut", scrollTrigger: { trigger: ".reviews", start: "top 80%", once: true } });

      /* S7 · M15 Zen qui écrit */
      if (d.zen) {
        const Q = d.zen.question, A = d.zen.reponse, zq = $("#zq"), za = $("#za");
        let zenFait = false;
        const zenPlay = () => {
          if (zenFait) return; zenFait = true;
          gsap.set(".zcard", { y: 40 });
          if (RM) { zq.textContent = Q; za.textContent = A; gsap.to(".zcard", { opacity: 1, y: 0, duration: 0.3 }); return; }
          const a = { q: 0, a: 0 };
          gsap.timeline()
            .to(a, { q: Q.length, duration: Q.length * 0.025, ease: "none", onUpdate: () => { zq.textContent = Q.slice(0, Math.round(a.q)); } })
            .to(a, { a: A.length, duration: A.length * 0.025, ease: "none", onUpdate: () => { za.textContent = A.slice(0, Math.round(a.a)); } }, "+=.4")
            .to(".zcard", { opacity: 1, y: 0, duration: 0.5, stagger: 0.12, ease: "power3.out" });
        };
        ScrollTrigger.create({ trigger: "#s7", start: "top 70%", once: true, onEnter: zenPlay });
      }

      /* S8 · simulateur de revenus */
      gsap.fromTo(".owner", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: D, ease: "power3.inOut", scrollTrigger: { trigger: ".owner", start: "top 75%", once: true } });
      gsap.fromTo(".owner img", { scale: RM ? 1 : 1.15 }, { scale: 1, duration: D, ease: "power3.inOut", scrollTrigger: { trigger: ".owner", start: "top 75%", once: true } });
      const rev = $("#rev"), days = $<HTMLInputElement>("#days"), cat = $<HTMLSelectElement>("#cat");
      const part = (100 - d.commission) / 100;
      const sim = (dur = 0.6) => { const j = +days.value, net = +cat.value * j * part; $("#dv").textContent = String(j); roll(rev, net, dur); gsap.to("#garc", { strokeDashoffset: 1 - j / 30, duration: RM ? 0.01 : dur, ease: "power3.out" }); };
      ecouter(days, "input", () => sim()); ecouter(cat, "change", () => sim());
      ScrollTrigger.create({ trigger: ".simbox", start: "top 75%", once: true, onEnter: () => sim(1.4) });

      /* S9 · M16 rideau */
      const sBig = SplitText.create("#bigWord", { type: "chars" });
      if (!RM) gsap.timeline({ scrollTrigger: { trigger: ".curtain", start: "top bottom", end: "bottom bottom", scrub: true } })
        .from(sBig.chars, { yPercent: 100, opacity: 0, stagger: 0.08, ease: "power3.out" }, 0)
        .fromTo("#footLogo", { scale: 0.6 }, { scale: 1, ease: "none" }, 0);

      /* M12 · ambiance nuit / jour */
      $$("[data-amb]").forEach((s) => { const set = () => { document.body.dataset.theme = s.dataset.amb; }; ScrollTrigger.create({ trigger: s, start: "top center", end: "bottom center", onEnter: set, onEnterBack: set }); });

      /* M13 · balayage rouge au clic */
      function sweep() { if (RM) return; gsap.fromTo("#sweep", { x: "-14vw" }, { x: "100vw", duration: 0.7, ease: "power2.inOut" }); }

      /* M8 · boutons aimantés */
      if (FINE && !RM) $$(".mag").forEach((b) => {
        const qx = gsap.quickTo(b, "x", { duration: 0.3, ease: "elastic.out(1,0.5)" }), qy = gsap.quickTo(b, "y", { duration: 0.3, ease: "elastic.out(1,0.5)" });
        ecouter(window, "mousemove", ((e: MouseEvent) => {
          const r = b.getBoundingClientRect(); if (!r.width) return;
          const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), reach = 80 + Math.max(r.width, r.height) / 2;
          if (Math.hypot(dx, dy) < reach) { qx(dx * 0.3); qy(dy * 0.3); } else { qx(0); qy(0); }
        }) as EventListener, { passive: true });
      });

      /* M14 · curseur qui grandit (« Voir », « Réserver ») */
      const cur = $("#cur");
      if (FINE && !RM) {
        const lab = $("#cur span"); document.body.classList.add("has-cur");
        const qx = gsap.quickTo(cur, "x", { duration: 0.2, ease: "power3" }), qy = gsap.quickTo(cur, "y", { duration: 0.2, ease: "power3" });
        ecouter(window, "mousemove", ((e: MouseEvent) => { qx(e.clientX); qy(e.clientY); }) as EventListener, { passive: true });
        ecouter(document, "mouseover", ((e: MouseEvent) => { const t = (e.target as Element).closest<HTMLElement>("[data-cursor]"); if (t) { lab.textContent = t.dataset.cursor!; cur.classList.add("on"); gsap.to(cur, { scale: 1, duration: 0.3, ease: "power3.out", overwrite: "auto" }); } }) as EventListener);
        ecouter(document, "mouseout", ((e: MouseEvent) => { const t = (e.target as Element).closest("[data-cursor]"); if (t && !t.contains(e.relatedTarget as Node)) { cur.classList.remove("on"); gsap.to(cur, { scale: 0.114, duration: 0.3, ease: "power3.out", overwrite: "auto" }); } }) as EventListener);
      } else cur.style.display = "none";

      /* Bouton Zen flottant : composant <Zen /> (ouvre la vraie discussion, lot 7g) */

      /* M2 · route rouge */
      const svg = $<SVGSVGElement>("#route"), path = $<SVGPathElement>("#routePath");
      let rt: gsap.core.Tween | null = null;
      const buildRoute = contextSafe!(() => {
        if (rt) { rt.scrollTrigger?.kill(); rt.kill(); }
        const main = $("#contenu"), W = main.clientWidth, H = main.scrollHeight;
        svg.setAttribute("height", String(H)); svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        const m = Math.max(20, W * 0.025), top = (e: Element) => e.getBoundingClientRect().top + scrollY;
        const secs = $$("[data-route]"), poly: number[][] = [];
        poly.push([W * 0.5, top(secs[0]) + 8]);
        secs.forEach((s, i) => { const y = top(s) + 40, x = i % 2 ? W - m : m; if (i) poly.push([poly[poly.length - 1][0], y]); else poly.push([W * 0.5, y]); poly.push([x, y]); });
        const yf = top($("#s9")) + 40, b = $("#finalBtn").getBoundingClientRect(), by = b.top + scrollY + b.height / 2;
        poly.push([poly[poly.length - 1][0], yf]); poly.push([m, yf]); poly.push([m, by]); poly.push([b.left - 10, by]);
        const Rr = 28; let dd = "M" + poly[0].join(" ");
        for (let i = 1; i < poly.length; i++) {
          const [x, y] = poly[i], nx = poly[i + 1];
          if (!nx) { dd += ` L${x} ${y}`; break; }
          const [px, py] = poly[i - 1];
          const l1 = Math.hypot(x - px, y - py) || 1, l2 = Math.hypot(nx[0] - x, nx[1] - y) || 1, r = Math.min(Rr, l1 / 2, l2 / 2);
          dd += ` L${x - ((x - px) / l1) * r} ${y - ((y - py) / l1) * r} Q ${x} ${y} ${x + ((nx[0] - x) / l2) * r} ${y + ((nx[1] - y) / l2) * r}`;
        }
        path.setAttribute("d", dd);
        const len = path.getTotalLength(); gsap.set(path, { strokeDasharray: len, strokeDashoffset: RM ? 0 : len });
        if (!RM) rt = gsap.to(path, { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: "#s2", start: "top 90%", endTrigger: "#s9", end: "center center", scrub: 0.6 } });
      });
      ScrollTrigger.refresh(); buildRoute(); ScrollTrigger.refresh();
      let rz: ReturnType<typeof setTimeout>;
      ecouter(window, "resize", () => { clearTimeout(rz); rz = setTimeout(() => { buildRoute(); ScrollTrigger.refresh(); }, 250); });
      retirer.push(() => clearTimeout(rz));
    });

    document.fonts.ready.then(demarrer);
    return () => { annule = true; retirer.forEach((f) => f()); };
  }, { scope: racine, dependencies: [version], revertOnUpdate: true });
}
