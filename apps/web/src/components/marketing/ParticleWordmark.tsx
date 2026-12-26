"use client";

import { useEffect, useRef } from "react";

/**
 * The footer wordmark, set exactly like the solid one before it (weight 600, 19% of the window up to 300px, tracked
 * in tight) with a fine print grain. Every inked pixel is a particle: the pointer pushes them aside into a clean
 * circle and they settle back when it moves on. Drawn straight into the pixel buffer so it stays smooth.
 */
export function ParticleWordmark({ text = "kerbstall" }: { text?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Particle state in flat arrays: home, position and velocity, in device pixels.
    let hx = new Float32Array(0), hy = new Float32Array(0), px = new Float32Array(0), py = new Float32Array(0);
    let vx = new Float32Array(0), vy = new Float32Array(0);
    let count = 0;
    let W = 0, H = 0, dpr = 1, radius = 60;
    let image: ImageData | null = null;
    let pixels: Uint32Array | null = null;
    let frame = 0;
    const mouse = { x: -1e6, y: -1e6, on: false };
    const INK = 0xff0a0a0a; // #0A0A0A, opaque, in the buffer's byte order

    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas!.clientWidth;
      const family = getComputedStyle(document.body).fontFamily || "sans-serif";
      const size = Math.max(72, Math.min(300, window.innerWidth * 0.19));
      const probe = document.createElement("canvas").getContext("2d")!;
      probe.font = `600 ${size}px ${family}`;
      const ascent = probe.measureText(text).actualBoundingBoxAscent || size * 0.74;
      const h = Math.ceil(ascent + size * 0.06);
      W = Math.round(w * dpr);
      H = Math.round(h * dpr);
      canvas!.width = W;
      canvas!.height = H;
      canvas!.style.height = `${h}px`;
      radius = Math.max(40, Math.min(84, size * 0.3)) * dpr;

      // Set the word at full resolution, the same way the CSS wordmark was set.
      const off = document.createElement("canvas");
      off.width = W;
      off.height = H;
      const o = off.getContext("2d")!;
      o.scale(dpr, dpr);
      o.font = `600 ${size}px ${family}`;
      o.fillStyle = "#000";
      const base = Math.ceil(ascent + 1);
      const track = -0.07 * size;
      const spaced = o as CanvasRenderingContext2D & { letterSpacing?: string };
      if (typeof spaced.letterSpacing === "string") {
        spaced.letterSpacing = `${track}px`;
        o.fillText(text, 0, base);
      } else {
        let x = 0;
        for (const ch of text) {
          o.fillText(ch, x, base);
          x += o.measureText(ch).width + track;
        }
      }

      // One particle per 2x2 block of ink; a few are left out at random, which is the grain.
      const data = o.getImageData(0, 0, W, H).data;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let y = 0; y < H; y += 2) {
        for (let x = 0; x < W; x += 2) {
          if (data[(y * W + x) * 4 + 3]! < 128) continue;
          if (Math.random() < 0.13) continue;
          xs.push(x);
          ys.push(y);
        }
      }
      count = xs.length;
      hx = Float32Array.from(xs);
      hy = Float32Array.from(ys);
      px = Float32Array.from(xs);
      py = Float32Array.from(ys);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      image = ctx!.createImageData(W, H);
      pixels = new Uint32Array(image.data.buffer);
    }

    function draw() {
      if (!pixels || !image) return;
      pixels.fill(0);
      for (let i = 0; i < count; i++) {
        const x = px[i]! | 0;
        const y = py[i]! | 0;
        if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) continue;
        const at = y * W + x;
        pixels[at] = INK;
        pixels[at + 1] = INK;
        pixels[at + W] = INK;
        pixels[at + W + 1] = INK;
      }
      ctx!.putImageData(image, 0, 0);
    }

    function step() {
      let moving = false;
      const r2 = radius * radius;
      for (let i = 0; i < count; i++) {
        let tx = hx[i]!;
        let ty = hy[i]!;
        if (mouse.on) {
          const dx = tx - mouse.x;
          const dy = ty - mouse.y;
          const d2 = dx * dx + dy * dy;
          // Ink under the pointer moves out to the edge of the circle, so the hole has a crisp rim.
          if (d2 < r2) {
            const d = Math.sqrt(d2) || 0.001;
            tx = mouse.x + (dx / d) * radius;
            ty = mouse.y + (dy / d) * radius;
          }
        }
        const ax = tx - px[i]!;
        const ay = ty - py[i]!;
        if (ax === 0 && ay === 0 && vx[i] === 0 && vy[i] === 0) continue;
        vx[i] = (vx[i]! + ax * 0.08) * 0.78;
        vy[i] = (vy[i]! + ay * 0.08) * 0.78;
        px[i] = px[i]! + vx[i]!;
        py[i] = py[i]! + vy[i]!;
        if (Math.abs(ax) < 0.25 && Math.abs(ay) < 0.25 && Math.abs(vx[i]!) < 0.05 && Math.abs(vy[i]!) < 0.05) {
          px[i] = tx;
          py[i] = ty;
          vx[i] = 0;
          vy[i] = 0;
        } else moving = true;
      }
      draw();
      frame = moving || mouse.on ? requestAnimationFrame(step) : 0;
    }

    const wake = () => {
      if (!frame && !still) frame = requestAnimationFrame(step);
    };

    function onMove(e: PointerEvent) {
      const r = canvas!.getBoundingClientRect();
      const x = (e.clientX - r.left) * dpr;
      const y = (e.clientY - r.top) * dpr;
      const inside = x > -radius && x < W + radius && y > -radius && y < H + radius;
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
    // A finger lifting is the touch version of the pointer leaving.
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") onLeave();
    };

    const start = () => {
      build();
      draw();
    };
    // Wait for the web font so the word is set in the real typeface, not a fallback.
    void document.fonts.ready.then(start);

    let width = canvas.clientWidth;
    const ro = new ResizeObserver(() => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      start();
    });
    ro.observe(canvas);

    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onLeave, { passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onLeave);
    };
  }, [text]);

  return <canvas ref={ref} className="pw" aria-hidden="true" />;
}
