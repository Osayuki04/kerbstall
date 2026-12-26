"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Schemas } from "@plug/api-client";
import { BusinessCard } from "@/components/explore/BusinessCard";

type Biz = Schemas["SearchServiceCard"];

const has = (b: Biz, keys: string[]) => (b.categories ?? []).some((c) => keys.includes(c));

/** Tabs over the top rated list. Each one only shows when at least one business falls in it. */
const TABS: { id: string; label: string; match: (b: Biz) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "food", label: "Food", match: (b) => b.type === "food" },
  { id: "hair", label: "Hair and barbers", match: (b) => has(b, ["hair", "braids", "locs", "barber", "wigs"]) },
  { id: "beauty", label: "Nails, lashes and skin", match: (b) => has(b, ["nails", "lashes", "brows", "makeup", "skincare"]) },
  { id: "lessons", label: "Tutoring and fitness", match: (b) => has(b, ["tutoring", "fitness", "personal_training"]) },
  { id: "made", label: "Made by students", match: (b) => b.type === "products" },
];

/** The best rated businesses, with underline tabs to narrow them down in place. */
export function TopRated({ businesses }: { businesses: Biz[] }) {
  const tabs = TABS.filter((t) => businesses.some(t.match));
  const [active, setActive] = useState("all");
  const list = businesses.filter((tabs.find((t) => t.id === active) ?? tabs[0]).match).slice(0, 8);

  // The underline slides to the chosen tab.
  const bar = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const el = bar.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
      if (el) setLine({ left: el.offsetLeft, width: el.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active]);

  return (
    <>
      <div className="ut" role="tablist" aria-label="Filter top rated businesses" ref={bar}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-tab={t.id}
            aria-selected={t.id === active}
            aria-controls="top-rated-list"
            className="ut-tab"
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
        <span className="ut-line" aria-hidden="true" style={{ transform: `translateX(${line.left}px)`, width: line.width }} />
      </div>
      <div className="cards" id="top-rated-list" role="tabpanel">
        {list.map((b) => <BusinessCard key={b.id} b={b} />)}
      </div>
    </>
  );
}
