"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Our Story motion: each [data-fade] block rises slowly into place as it
 * enters the viewport, once. Content is visible without JavaScript, and
 * visitors who prefer reduced motion get no movement at all.
 * (The hero moon's rise is pure CSS: see .moon-rise in globals.css.)
 */
export function StoryMotion({ children }: Readonly<{ children: React.ReactNode }>) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-fade]");
        items.forEach((el) => {
          // Skip anything already on screen at load so nothing flashes.
          if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
          gsap.from(el, {
            autoAlpha: 0,
            y: 36,
            duration: 1.2,
            ease: "power3.out",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });
      });
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
