"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Animations de la page d'accueil. Toutes s'arrêtent si le visiteur a demandé
// à réduire les animations (prefers-reduced-motion).

const BRAND = "#534AB7";

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

// ── 1. Fond « agenda vivant » (canvas) ───────────────────────────────────────
// Une semaine d'agenda en perspective douce : des RDV apparaissent dans les
// créneaux (onde + halo), restent quelques secondes puis s'effacent. Un halo
// suit la souris et le fond se décale légèrement (parallaxe).

const NAMES = ["Léa", "Sarah", "Camille", "Nadia", "Julie", "Emma", "Chloé", "Inès", "Manon", "Zoé", "Rose", "Anaïs"];
const SERVICES = ["Pose gel", "Semi-permanent", "Coupe", "Cils", "Massage", "Soin visage", "Brushing", "Remplissage"];
const DAYS_FR = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];

type Block = { col: number; row: number; len: number; born: number; life: number; name: string; svc: string; hue: number };

export function CalendarBackdrop() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0, h = 0, dpr = 1, raf = 0;
    const mouse = { x: 0.7, y: 0.5, tx: 0.7, ty: 0.5 };
    const blocks: Block[] = [];
    const ROWS = 11; // 8h → 19h
    let last = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onMove = (e: PointerEvent) => { mouse.tx = e.clientX / window.innerWidth; mouse.ty = e.clientY / window.innerHeight; };
    window.addEventListener("pointermove", onMove);

    const free = (col: number, row: number, len: number) =>
      !blocks.some(b => b.col === col && row < b.row + b.len && b.row < row + len);

    const spawn = (t: number) => {
      for (let tries = 0; tries < 8; tries++) {
        const col = Math.floor(Math.random() * 7);
        const len = 1 + Math.floor(Math.random() * 2);
        const row = Math.floor(Math.random() * (ROWS - len));
        if (!free(col, row, len)) continue;
        blocks.push({
          col, row, len, born: t, life: 5000 + Math.random() * 4000,
          name: NAMES[Math.floor(Math.random() * NAMES.length)],
          svc: SERVICES[Math.floor(Math.random() * SERVICES.length)],
          hue: Math.random(),
        });
        return;
      }
    };

    const rr = (x: number, y: number, bw: number, bh: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + bw, y, x + bw, y + bh, r); ctx.arcTo(x + bw, y + bh, x, y + bh, r);
      ctx.arcTo(x, y + bh, x, y, r); ctx.arcTo(x, y, x + bw, y, r); ctx.closePath();
    };
    const ease = (x: number) => 1 - Math.pow(1 - Math.min(Math.max(x, 0), 1), 3);

    const draw = (t: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      ctx.clearRect(0, 0, w, h);

      // Halo qui suit la souris
      const gx = mouse.x * w, gy = mouse.y * h;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.45);
      g.addColorStop(0, "rgba(83,74,183,0.10)");
      g.addColorStop(1, "rgba(83,74,183,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

      // Grille de la semaine (avec parallaxe)
      const px = (mouse.x - 0.5) * -24, py = (mouse.y - 0.5) * -16;
      const left = w * 0.08 + px, top = h * 0.12 + py;
      const gw = w * 0.88, gh = h * 0.82;
      const cw = gw / 7, ch = gh / ROWS;

      ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      for (let c = 0; c < 7; c++) {
        ctx.fillStyle = "rgba(83,74,183,0.22)";
        ctx.fillText(DAYS_FR[c], left + c * cw + cw / 2, top - 14);
      }
      ctx.textAlign = "right";
      for (let r = 0; r <= ROWS; r++) {
        const y = top + r * ch;
        ctx.strokeStyle = "rgba(83,74,183,0.07)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + gw, y); ctx.stroke();
        if (r < ROWS) { ctx.fillStyle = "rgba(83,74,183,0.18)"; ctx.fillText(`${8 + r}h`, left - 10, y + 12); }
      }
      for (let c = 0; c <= 7; c++) {
        const x = left + c * cw;
        ctx.strokeStyle = "rgba(83,74,183,0.07)";
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + gh); ctx.stroke();
      }

      // Ligne « maintenant » qui descend lentement
      const nowY = top + ((t / 40000) % 1) * gh;
      ctx.strokeStyle = "rgba(83,74,183,0.25)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(left, nowY); ctx.lineTo(left + gw, nowY); ctx.stroke();
      ctx.fillStyle = "rgba(83,74,183,0.45)";
      ctx.beginPath(); ctx.arc(left, nowY, 3.5, 0, Math.PI * 2); ctx.fill();

      // RDV
      if (!reduced && t - last > 650) { spawn(t); last = t; }
      for (let i = blocks.length - 1; i >= 0; i--) {
        const b = blocks[i];
        const age = t - b.born;
        if (age > b.life) { blocks.splice(i, 1); continue; }
        const inP = ease(age / 600);
        const outP = age > b.life - 900 ? 1 - (age - (b.life - 900)) / 900 : 1;
        const a = inP * outP;
        const x = left + b.col * cw + 4, y = top + b.row * ch + 3;
        const bw = cw - 8, bh = b.len * ch - 6;
        const sc = 0.85 + 0.15 * inP;
        const cx = x + bw / 2, cy = y + bh / 2;

        // Onde à l'apparition
        if (age < 1400) {
          const p = age / 1400;
          ctx.strokeStyle = `rgba(83,74,183,${0.35 * (1 - p)})`; ctx.lineWidth = 2;
          rr(cx - (bw / 2) * (1 + p * 0.5), cy - (bh / 2) * (1 + p * 0.9), bw * (1 + p * 0.5), bh * (1 + p * 0.9), 12);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
        ctx.shadowColor = `rgba(83,74,183,${0.35 * a})`; ctx.shadowBlur = 24;
        const tone = b.hue < 0.6 ? [83, 74, 183] : b.hue < 0.85 ? [124, 116, 214] : [59, 59, 214];
        ctx.fillStyle = `rgba(${tone[0]},${tone[1]},${tone[2]},${0.16 * a})`;
        rr(x, y, bw, bh, 10); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = `rgba(${tone[0]},${tone[1]},${tone[2]},${0.55 * a})`;
        rr(x, y, 3.5, bh, 2); ctx.fill();
        if (bw > 70) {
          ctx.textAlign = "left";
          ctx.fillStyle = `rgba(40,34,110,${0.5 * a})`;
          ctx.font = "700 11px 'Plus Jakarta Sans', sans-serif";
          ctx.fillText(b.name, x + 10, y + 16);
          if (bh > 30) {
            ctx.font = "500 10px 'Plus Jakarta Sans', sans-serif";
            ctx.fillStyle = `rgba(40,34,110,${0.35 * a})`;
            ctx.fillText(b.svc, x + 10, y + 29);
          }
        }
        ctx.restore();
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    if (reduced) {
      // Image fixe : quelques RDV posés, sans animation.
      for (let k = 0; k < 14; k++) spawn(-1000);
      blocks.forEach(b => { b.born = -1000; b.life = 1e12; });
      draw(0);
    } else {
      raf = requestAnimationFrame(draw);
    }

    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointermove", onMove); };
  }, [reduced]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
      style={{
        maskImage: "radial-gradient(ellipse 85% 80% at 65% 55%, black 25%, transparent 85%)",
        WebkitMaskImage: "radial-gradient(ellipse 85% 80% at 65% 55%, black 25%, transparent 85%)",
      }}
    />
  );
}

// ── 2. Notifications autour de l'iPhone ───────────────────────────────────────
const NOTIFS: { title: string; text: string; icon: ReactNode }[] = [
  { title: "Nouvelle réservation", text: "Léa · mardi 14:00 · Pose gel", icon: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></> },
  { title: "Acompte reçu", text: "15 € · directement sur ton compte", icon: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></> },
  { title: "Rappel envoyé", text: "Sarah sera là demain à 11:00", icon: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></> },
  { title: "Vente flash", text: "Créneau de 16:30 rempli", icon: <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /> },
  { title: "Nouveau message", text: "Nadia : « Merci, à lundi ! »", icon: <path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12Z" /> },
];

// Positions alternées autour du téléphone (ordinateur seulement).
const SPOTS = [
  "lg:-left-44 lg:top-16",
  "lg:-right-40 lg:top-56",
  "lg:-left-48 lg:bottom-28",
  "lg:-right-36 lg:bottom-12",
];

export function PhoneNotifications() {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reduced) return;
    let hide: ReturnType<typeof setTimeout>;
    const show = () => {
      setVisible(true);
      hide = setTimeout(() => setVisible(false), 2600);
    };
    const first = setTimeout(show, 1200);
    const id = setInterval(() => {
      setI(n => (n + 1) % NOTIFS.length);
      show();
    }, 3600);
    return () => { clearTimeout(first); clearTimeout(hide); clearInterval(id); };
  }, [reduced]);

  if (reduced) return null;
  const n = NOTIFS[i];
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute z-20 left-1/2 -translate-x-1/2 -top-6 lg:left-auto lg:translate-x-0 ${SPOTS[i % SPOTS.length]} w-[250px]`}
    >
      <div className="transition-all duration-500 ease-out"
        style={{ opacity: visible ? 1 : 0, transform: visible ? "translateY(0) scale(1)" : "translateY(10px) scale(0.96)" }}>
      <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/85 p-3 shadow-[0_12px_32px_rgba(28,26,46,.14)] backdrop-blur-md">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl" style={{ background: BRAND }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{n.icon}</svg>
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-[#1C1A2E]">{n.title}</p>
          <p className="truncate text-[12px] text-[#6B6880]">{n.text}</p>
        </div>
      </div>
      </div>
    </div>
  );
}

// ── 3. Métier qui change ──────────────────────────────────────────────────────
const TRADES = ["de l'ongle", "de la coiffure", "des cils", "du massage", "des soins", "du maquillage"];

export function RotatingTrade() {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setShown(false);
      setTimeout(() => { setI(n => (n + 1) % TRADES.length); setShown(true); }, 300);
    }, 2400);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <span className="inline-block transition-all duration-300" style={{ opacity: shown ? 1 : 0, transform: shown ? "translateY(0)" : "translateY(-4px)" }}>
      {TRADES[i]}
    </span>
  );
}

// ── 4. Téléphone qui suit la souris ───────────────────────────────────────────
export function Tilt({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [r, setR] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reduced || !window.matchMedia("(pointer: fine)").matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const b = el.getBoundingClientRect();
        const dx = (e.clientX - (b.left + b.width / 2)) / window.innerWidth;
        const dy = (e.clientY - (b.top + b.height / 2)) / window.innerHeight;
        setR({ x: Math.max(-1, Math.min(1, dx)) * 10, y: Math.max(-1, Math.min(1, dy)) * -8 });
      });
    };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, [reduced]);

  return (
    <div style={{ perspective: 1200 }}>
      <div ref={ref} className="transition-transform duration-300 ease-out"
        style={{ transform: `rotateY(${r.x}deg) rotateX(${r.y}deg)`, transformStyle: "preserve-3d" }}>
        {children}
      </div>
    </div>
  );
}
