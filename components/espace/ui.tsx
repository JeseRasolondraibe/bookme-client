"use client";
// Éléments de formulaire de l'espace presta (aux couleurs de l'ambiance).
import { useEffect } from "react";

export const inputCls = "w-full border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-300 bg-surface focus:outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-400/30";

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="flex justify-between items-baseline mb-1.5">
        <label className="text-xs font-medium text-stone-600">{label}</label>
        {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function Button({ variant = "secondary", className = "", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const v = {
    primary: "bg-accent-600 text-on-accent hover:opacity-90 disabled:opacity-40",
    secondary: "bg-surface border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-50",
    danger: "bg-surface border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50",
    ghost: "text-stone-600 hover:bg-stone-100 disabled:opacity-50",
  }[variant];
  return <button {...p} className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all active:scale-[0.98] ${v} ${className}`} />;
}

export function Chips<T extends string | number | null>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => (
        <button key={String(o.value)} type="button" onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${value === o.value ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-600 hover:border-accent-400"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? "bg-accent-600" : "bg-stone-300"}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/** Panneau latéral (édition). Échap ou clic à l'extérieur pour fermer. */
/** sheet : sur mobile, plein écran avec « Annuler » à gauche et le titre centré (feuille de l'app). */
export function Drawer({ title, onClose, children, footer, wide, sheet }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; sheet?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside className={`w-full ${wide ? "max-w-2xl" : "max-w-lg"} h-full bg-surface flex flex-col shadow-2xl`} onClick={e => e.stopPropagation()}>
        {sheet && (
          <div className="lg:hidden grid grid-cols-[1fr_auto_1fr] items-center px-4 h-14 border-b border-stone-200" style={{ marginTop: "env(safe-area-inset-top)" }}>
            <button onClick={onClose} className="justify-self-start text-[15px] text-accent-700">Annuler</button>
            <h2 className="text-[17px] font-semibold text-stone-900">{title}</h2>
            <span />
          </div>
        )}
        <div className={`${sheet ? "hidden lg:flex" : "flex"} items-center justify-between px-6 py-4 border-b border-stone-200`}>
          <h2 className="font-head text-xl font-semibold text-stone-900">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="text-stone-400 hover:text-stone-800 text-2xl leading-none">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-stone-200 flex gap-2 justify-end" style={sheet ? { paddingBottom: "calc(env(safe-area-inset-bottom) + 16px)" } : undefined}>{footer}</div>}
      </aside>
    </div>
  );
}

/** Fenêtre de confirmation. */
export function Confirm({ title, body, actions, onClose }: { title: string; body: React.ReactNode; actions: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-surface rounded-2xl p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-head text-lg font-semibold text-stone-900">{title}</h3>
        <div className="text-sm text-stone-600 mt-2 leading-relaxed">{body}</div>
        <div className="flex flex-wrap gap-2 justify-end mt-6">{actions}</div>
      </div>
    </div>
  );
}

export const parseNum = (v: string) => parseFloat(v.replace(",", ".").replace(/\s/g, ""));

/** Redimensionne une image (largeur max) et la renvoie en JPEG. */
export async function resizeImage(file: File, maxWidth: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error("Image illisible")), "image/jpeg", 0.85));
}
