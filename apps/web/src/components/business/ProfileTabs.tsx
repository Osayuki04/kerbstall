"use client";

import { useEffect, useState } from "react";

/** Underline tabs that stick under the header and follow the section being read. */
export function ProfileTabs({ tabs }: { tabs: { id: string; label: string }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const sections = tabs.map((t) => document.getElementById(t.id)).filter((x): x is HTMLElement => !!x);
    const spy = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (seen) setActive(seen.target.id);
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    sections.forEach((s) => spy.observe(s));
    return () => spy.disconnect();
  }, [tabs]);

  return (
    <nav className="bp-tabs" aria-label="On this page">
      <div className="wide">
        {tabs.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={active === t.id ? "true" : undefined} onClick={() => setActive(t.id)}>
            {t.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
