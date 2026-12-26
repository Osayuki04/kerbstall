"use client";

import { Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const DESKTOP = { w: 1280, h: 800 };
const PHONE = { w: 390, h: 844 };

/**
 * The business's live website shown inside its Kerbstall page: a real, scrollable copy drawn at full size and
 * scaled to fit, on a computer or a phone, with a full-screen view. Visitors never leave the page.
 */
export function SitePreview({ slug, name }: { slug: string; name: string }) {
  const [view, setView] = useState<"desktop" | "phone">("desktop");
  const [scale, setScale] = useState(0.6);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const size = view === "desktop" ? DESKTOP : PHONE;

  // Phones see the phone view first: a whole desktop page shrunk to a phone's width is too small to read.
  useEffect(() => {
    if (window.matchMedia("(max-width: 760px)").matches) setView("phone");
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      setScale(view === "desktop" ? w / DESKTOP.w : Math.min(1, (w * (w < 500 ? 0.86 : 0.62)) / PHONE.w, 640 / PHONE.h));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  useEffect(() => {
    const d = dialog.current;
    const close = () => {
      document.documentElement.style.removeProperty("overflow");
      setOpen(false);
    };
    d?.addEventListener("close", close);
    return () => d?.removeEventListener("close", close);
  }, []);

  function full() {
    setOpen(true);
    dialog.current?.showModal();
    document.documentElement.style.overflow = "hidden";
  }

  return (
    <div className="sp">
      <div className="sp-bar">
        <div className="sp-views" role="tablist" aria-label="View on">
          {(["desktop", "phone"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>
              {v === "desktop" ? "Computer" : "Phone"}
            </button>
          ))}
        </div>
        <button type="button" className="sp-full" onClick={full}>
          <Maximize2 size={15} strokeWidth={1.8} aria-hidden="true" /> Full screen
        </button>
      </div>

      <div ref={box} className={`sp-stage ${view}`} style={{ height: view === "desktop" ? DESKTOP.h * scale : PHONE.h * scale + 40 }}>
        <div className={view === "phone" ? "sp-phone" : "sp-screen"} style={{ width: size.w * scale + (view === "phone" ? 24 : 0), height: size.h * scale + (view === "phone" ? 24 : 0) }}>
          <iframe
            key={view}
            src={`/${slug}`}
            title={`${name}'s website`}
            loading="lazy"
            style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}
          />
        </div>
      </div>

      <dialog ref={dialog} className="sp-dialog" aria-label={`${name}'s website`} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="sp-dialog-bar">
          <p>{name}</p>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close">
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>
        {open && <iframe src={`/${slug}`} title={`${name}'s website, full screen`} />}
      </dialog>
    </div>
  );
}
