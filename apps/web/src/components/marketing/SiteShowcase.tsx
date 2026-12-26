"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from "lucide-react";

export type ShowcaseSite = { slug: string; name: string; trade: string; template: string };

/** Four real Kerbstall websites, each on a different template. Clicking one opens the whole live site in a pop-up. */
/** "joined" puts the four together as one picture: no gaps, no corners, no captions. */
export function SiteShowcase({ sites, joined = false }: { sites: ShowcaseSite[]; joined?: boolean }) {
  const [open, setOpen] = useState<ShowcaseSite | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // Moves the row by one card, for people using a mouse.
  const step = (dir: 1 | -1) => {
    const r = row.current;
    const card = r?.querySelector<HTMLElement>(".sc-card");
    if (r && card) r.scrollBy({ left: dir * (card.offsetWidth + 20), behavior: "smooth" });
  };

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <div className={joined ? "sc sc-joined" : "sc"} ref={row}>
        {sites.map((s) => (
          <button key={s.slug} type="button" className="sc-card" onClick={() => setOpen(s)} aria-label={`See ${s.name}'s website`}>
            <span className="sc-shot">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/marketing/site-${s.slug}.jpg?v=3`} alt="" loading="lazy" />
              {!joined && <span className="sc-view">See the whole site</span>}
            </span>
            {!joined && (
              <span className="sc-meta">
                <span className="heading">{s.name}</span>
                <span className="small muted">{s.trade} · {s.template} template</span>
              </span>
            )}
          </button>
        ))}
      </div>
      {!joined && (
        <div className="sc-nav">
          <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="Previous site"><ArrowLeft size={18} strokeWidth={1.8} /></button>
          <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Next site"><ArrowRight size={18} strokeWidth={1.8} /></button>
        </div>
      )}

      <dialog ref={dialog} className="sc-dialog" onClose={() => setOpen(null)} onClick={(e) => e.target === dialog.current && setOpen(null)} aria-label={open ? `${open.name}'s website` : undefined}>
        {open && (
          <div className="sc-frame">
            <div className="sc-bar">
              <div className="stack gap-2">
                <span className="heading">{open.name}</span>
                <span className="small muted">kerbstall.com/{open.slug} · {open.template} template</span>
              </div>
              <div className="row gap-8">
                <a href={`/${open.slug}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-small">
                  Open in a new tab <ArrowUpRight size={16} strokeWidth={1.8} />
                </a>
                <button type="button" className="icon-btn" onClick={() => setOpen(null)} aria-label="Close">
                  <X size={18} strokeWidth={1.8} />
                </button>
              </div>
            </div>
            <iframe src={`/${open.slug}`} title={`${open.name}'s website`} />
          </div>
        )}
      </dialog>
    </>
  );
}
