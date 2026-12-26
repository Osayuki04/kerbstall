"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";
import type { Schemas } from "@plug/api-client";
import { SiteRenderer, type Profile, type SiteDoc } from "../SiteRenderer";

export type TemplatePreview = Schemas["SiteServiceTemplatePreview"];

/** Draws a page at a fixed width and scales it to fit its box, so a laptop-width site fits on a small card. */
export function Scaled({ width = 1280, height, children, label }: { width?: number; height?: number; children: ReactNode; label?: string }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW((old) => (Math.abs(old - e!.contentRect.width) < 2 ? old : Math.floor(e!.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const zoom = w ? w / width : 0;
  return (
    <div ref={box} className="scaled" style={height ? { height: height * (zoom || 0.25) } : undefined} aria-label={label} role={label ? "img" : undefined}>
      {zoom > 0 && (
        <div className="scaled-inner" style={{ width, zoom } as React.CSSProperties} aria-hidden="true" inert>
          {children}
        </div>
      )}
    </div>
  );
}

/** The ten templates for this kind of business, drawn with the business's own photos and words, in the main area. */
export function TemplateGallery({ previews, loading, profile, slug, brandColour, current, focused, onFocus, onUse, busy, familyName }: {
  previews: TemplatePreview[]; loading: boolean; profile: Profile; slug: string; brandColour?: string; current?: string;
  focused: string | null; onFocus: (key: string | null) => void; onUse: (key: string) => void; busy: boolean; familyName: string;
}) {
  const withColour = (d: SiteDoc): SiteDoc => ({ ...d, brandColour: brandColour ?? d.brandColour });
  const one = focused ? previews.find((p) => p.key === focused) : null;

  if (one) {
    return (
      <div className="tpl-focus">
        <div className="tpl-focus-bar">
          <button className="link-btn small row gap-4" onClick={() => onFocus(null)}><ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" /> All templates</button>
          <div className="stack gap-2 tpl-focus-name">
            <strong>{one.name}</strong>
            <span className="caption muted">{one.description}</span>
          </div>
          <button className="btn btn-primary btn-small" data-testid="use-template" disabled={busy} onClick={() => onUse(one.key!)}>
            {current === one.key ? "Start again from this template" : "Use this template"}
          </button>
        </div>
        <div className="tpl-focus-frame">
          <Scaled label={`${one.name} with your details`}>
            <SiteRenderer profile={profile} doc={withColour(one.doc as SiteDoc)} slug={slug} preview showPoweredBy={false} />
          </Scaled>
        </div>
      </div>
    );
  }

  return (
    <div className="tpl-gallery">
      <div className="stack gap-4">
        <h2 className="label-strong">Templates for {familyName.toLowerCase()} businesses</h2>
        <p className="caption muted">Each one is shown with your own photos, services and words. Open one to see the whole page, then use it and make it yours.</p>
      </div>
      {loading && <p className="small muted">Drawing your templates…</p>}
      <div className="tpl-cards">
        {previews.map((t) => {
          const d = t.doc as SiteDoc;
          // The header and the next two sections are enough to tell the designs apart.
          const short: SiteDoc = withColour({ ...d, blocks: (d.blocks ?? []).slice(0, 3) });
          return (
            <article key={t.key} className={`tpl-card ${current === t.key ? "on" : ""}`}>
              <button className="tpl-card-open" onClick={() => onFocus(t.key!)} aria-label={`Open ${t.name}`} data-testid={`template-${t.key}`}>
                <Scaled height={820}>
                  <SiteRenderer profile={profile} doc={short} slug={slug} preview bare showPoweredBy={false} />
                </Scaled>
              </button>
              <div className="tpl-card-foot">
                <div className="stack gap-2">
                  <strong className="row gap-6">{t.name}{current === t.key && <Check size={15} strokeWidth={2} aria-label="In use" />}</strong>
                  <span className="caption muted">{t.description}</span>
                </div>
                <button className="btn btn-secondary btn-small" onClick={() => onFocus(t.key!)}>Preview</button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/** The side panel on the Templates tab: the brand colour first, then the list of templates. */
export function TemplatesPanel({ previews, current, focused, onFocus, palette, brandColour, onColour, pro, familyName }: {
  previews: TemplatePreview[]; current?: string; focused: string | null; onFocus: (key: string) => void;
  palette: [string, string][]; brandColour?: string; onColour: (hex: string, key?: string) => void; pro: boolean; familyName: string;
}) {
  return (
    <div className="stack gap-28">
      <section className="stack gap-12">
        <h2 className="label-strong">1. Your brand colour</h2>
        <p className="caption muted">Pick it first. Every template uses it for buttons and highlights.</p>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {palette.map(([name, hex]) => (
            <button key={name} className="swatch" style={{ background: hex }} aria-label={name} title={name}
              aria-pressed={brandColour?.toUpperCase() === hex.toUpperCase()} onClick={() => onColour(hex)} />
          ))}
          {pro ? (
            <label className="swatch swatch-custom" title="Any colour">
              <span className="sr-only">Any colour</span>
              <input type="color" value={brandColour ?? "#0B0B0B"} onChange={(e) => onColour(e.target.value.toUpperCase(), "brand-colour")} />
            </label>
          ) : (
            <span className="caption muted">Any colour with Pro</span>
          )}
        </div>
      </section>

      <section className="stack gap-12">
        <h2 className="label-strong">2. Choose a template</h2>
        <p className="caption muted">Ten designs for {familyName.toLowerCase()} businesses. Using one replaces your pages and sections; your photos stay.</p>
        <ul className="tpl-list" aria-label="Templates">
          {previews.map((t) => (
            <li key={t.key}>
              <button className={focused === t.key ? "on" : ""} aria-current={focused === t.key || undefined} onClick={() => onFocus(t.key!)}>
                <span className="stack gap-2">
                  <strong>{t.name}</strong>
                  <span className="caption muted">{t.description}</span>
                </span>
                {current === t.key && <span className="badge">In use</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="stack gap-8">
        <h2 className="label-strong">3. Make it yours</h2>
        <p className="caption muted">After you choose, open Sections to change words, pick a design for each section and add buttons. Style changes the font and colours.</p>
      </section>
    </div>
  );
}
