"use client";

import { useEffect, useRef } from "react";

const PINK = "#FF3CAC";
const PURPLE = "#784BA0";
const ORANGE = "#FF8C00";
const COLORS = [PINK, PURPLE, ORANGE];
const MAX_PARTICLES = 120;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rx: number;
  color: string;
  alpha: number;
  decay: number;
}

export default function CustomCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const particles: Particle[] = [];
    let lastSpawn = 0;
    let rafId = 0;
    let running = false;

    const startLoop = () => {
      if (running) return;
      running = true;
      rafId = requestAnimationFrame(tick);
    };

    const spawnParticles = (x: number, y: number, count: number, spread = 2.5) => {
      for (let i = 0; i < count; i++) {
        if (particles.length >= MAX_PARTICLES) {
          particles.shift();
        }
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        particles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * spread,
          vy: Math.random() * 2 + 0.6,
          rx: Math.random() * 4 + 2.5,
          color,
          alpha: 0.85,
          decay: 0.022,
        });
      }
      startLoop();
    };

    const onMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastSpawn < 30) return;
      lastSpawn = now;
      spawnParticles(e.clientX, e.clientY, 2);
    };

    const onTouchStart = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        spawnParticles(t.clientX, t.clientY, 5, 3.6);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const now = performance.now();
      if (now - lastSpawn < 28) return;
      lastSpawn = now;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        spawnParticles(t.clientX, t.clientY, 2, 2.8);
      }
    };

    // Passive listeners ensure smooth, unblocked mobile/tablet touch scrolling
    document.addEventListener("mousemove", onMouseMove, { passive: true });
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.rx, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 99999,
      }}
    />
  );
}
