"use client";

import { useEffect, useState } from "react";

/**
 * Sticky header frame. At the top of a page the fascia shows the sign at full
 * signage scale; once the visitor scrolls it eases into a compact bar
 * (data-compact), so the sign never costs browsing space on a phone.
 */
export function HeaderShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setCompact(window.scrollY > 32));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <header data-compact={compact || undefined} className="group/sign sticky top-0 z-40 bg-forest text-ivory">
      {children}
    </header>
  );
}
