"use client";

import { useEffect, useRef } from "react";

type Dot = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; r: number };

/**
 * The word drawn in thousands of dots across the bottom of the footer. The dots fly into place when the footer
 * comes into view, and the pointer pushes them aside into a clean circle; they drift back when it moves on.
 */
export function ParticleWordmark({ text = "kerbstall", color = "#0A0A0A" }: { text?: string; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let dots: Dot[] = [];
    let w = 0;
    let h = 0;
    let radius = 90;
    let frame = 0;
    let shown = false;
    const mouse = { x: -9999, y: -9999, on: false };

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas!.clientWidth;
      const family = getComputedStyle(document.body).fontFamily || "sans-serif";
      // Size the word to fill the width, then make the canvas just tall enough for its letters.
      const probe = document.createElement("canvas").getContext("2d")!;
      probe.font = `700 100px ${family}`;
      const size = (100 * (w * 0.98)) / probe.measureText(text).width;
      h = Math.round(size * 0.78);
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      radius = Math.max(48, Math.min(110, w * 0.07));

      // Draw the word once off screen at full width, then keep a dot wherever the letters are.
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const o = off.getContext("2d")!;
      o.font = `700 ${size}px ${family}`;
      o.textAlign = "center";
      o.textBaseline = "alphabetic";
      o.fillStyle = "#000";
      o.fillText(text, w / 2, h * 0.99);

      const data = o.getImageData(0, 0, w, h).data;
      const gap = w < 600 ? 3 : w < 1100 ? 4 : 5;
      const next: Dot[] = [];
      for (let y = 0; y < h; y += gap) {
        for (let x = 0; x < w; x += gap) {
          const jx = x + (Math.random() - 0.5) * gap;
          const jy = y + (Math.random() - 0.5) * gap;
          const px = Math.min(w - 1, Math.max(0, Math.round(jx)));
          const py = Math.min(h - 1, Math.max(0, Math.round(jy)));
          if (data[(py * w + px) * 4 + 3]! < 128) continue;
          const start = shown || still;
          next.push({
            hx: jx,
            hy: jy,
            x: start ? jx : Math.random() * w,
            y: start ? jy : h + Math.random() * h * 0.8,
            vx: 0,
            vy: 0,
            r: gap * (0.2 + Math.random() * 0.12),
          });
        }
      }
      dots = next;
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      ctx!.fillStyle = color;
      ctx!.globalAlpha = 0.82;
      // One path for every dot: thousands of small circles drawn in a single fill.
      ctx!.beginPath();
      for (const d of dots) {
        ctx!.moveTo(d.x + d.r, d.y);
        ctx!.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      }
      ctx!.fill();
      ctx!.globalAlpha = 1;
    }

    function step() {
      let moving = false;
      for (const d of dots) {
        let tx = d.hx;
        let ty = d.hy;
        if (mouse.on) {
          const dx = d.hx - mouse.x;
          const dy = d.hy - mouse.y;
          const dist = Math.hypot(dx, dy);
          // Dots under the pointer move out to the edge of the circle, so it reads as a clean ring.
          if (dist < radius) {
            const k = dist < 0.001 ? 1 : radius / dist;
            tx = mouse.x + dx * k;
            ty = mouse.y + dy * k;
          }
        }
        d.vx = (d.vx + (tx - d.x) * 0.06) * 0.8;
        d.vy = (d.vy + (ty - d.y) * 0.06) * 0.8;
        d.x += d.vx;
        d.y += d.vy;
        if (Math.abs(d.vx) > 0.02 || Math.abs(d.vy) > 0.02 || Math.abs(tx - d.x) > 0.3 || Math.abs(ty - d.y) > 0.3) moving = true;
      }
      draw();
      frame = moving || mouse.on ? requestAnimationFrame(step) : 0;
    }

    const wake = () => {
      if (!frame && !still) frame = requestAnimationFrame(step);
    };

    function onMove(e: PointerEvent) {
      const r = canvas!.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const inside = x > -radius && x < r.width + radius && y > -radius && y < r.height + radius;
      if (inside) {
        mouse.x = x;
        mouse.y = y;
        mouse.on = true;
        wake();
      } else if (mouse.on) {
        mouse.on = false;
        wake();
      }
    }
    const onLeave = () => {
      mouse.on = false;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") onLeave();
    };

    build();
    draw();

    const seen = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting && !shown) {
          shown = true;
          wake();
        }
      },
      { threshold: 0.2 },
    );
    seen.observe(canvas);

    let width = canvas.clientWidth;
    const ro = new ResizeObserver(() => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      build();
      draw();
    });
    ro.observe(canvas);

    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      // A finger lifting is the touch version of the pointer leaving.
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onLeave, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onLeave);
    };
  }, [text, color]);

  return <canvas ref={ref} className="pw" aria-hidden="true" />;
}
