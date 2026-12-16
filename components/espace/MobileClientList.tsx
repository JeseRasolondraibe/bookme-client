"use client";
import { useEffect, useMemo, useState } from "react";
import { sb } from "@/lib/espace/client";
import { useEspace } from "@/components/espace/EspaceShell";
import { type Client, fmtEuros, isLapsed } from "@/lib/espace/data";

// Liste Client(e)s mobile, reprise de l'app (bookme-fresh/app/(app)/clients.tsx) :
// titre, recherche, filtres Tous / Fidèles / À relancer / Nouveaux, une carte par client(e).

type Filter = "all" | "fidele" | "relancer" | "nouveau";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Tous" }, { value: "fidele", label: "Fidèles" }, { value: "relancer", label: "À relancer" }, { value: "nouveau", label: "Nouveaux" },
];
const LOYAL_VISITS = 3;
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";
const DAY = 864e5;

export default function MobileClientList({ clients, onOpen }: { clients: Client[]; onOpen: (c: Client) => void }) {
  const { now } = useEspace();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [overrides, setOverrides] = useState<Map<string, boolean>>(new Map());

  useEffect(() => {
    sb().from("presta_clients").select("email, loyal_override").not("loyal_override", "is", null)
      .then(({ data }) => setOverrides(new Map(((data ?? []) as { email: string; loyal_override: boolean }[]).map(r => [r.email.toLowerCase(), r.loyal_override]))));
  }, []);

  const tagsOf = useMemo(() => (c: Client) => {
    const t: Filter[] = [];
    const o = c.email ? overrides.get(c.email.toLowerCase()) : undefined;
    if (o ?? c.visits >= LOYAL_VISITS) t.push("fidele");
    if (c.visits <= 1 && (c.next || c.visits === 1)) t.push("nouveau");
    if (isLapsed(c, now)) t.push("relancer");
    return t;
  }, [overrides, now]);

  const sorted = useMemo(() => [...clients].sort((a, b) => (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0)), [clients]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: sorted.length, fidele: 0, relancer: 0, nouveau: 0 };
    for (const r of sorted) for (const t of tagsOf(r)) c[t]++;
    return c;
  }, [sorted, tagsOf]);
  const needle = q.trim().toLowerCase();
  const shown = sorted.filter(r => (filter === "all" || tagsOf(r).includes(filter))
    && (!needle || `${r.name} ${r.email ?? ""} ${r.phone ?? ""}`.toLowerCase().includes(needle)));

  const sub = (r: Client) => {
    if (tagsOf(r).includes("relancer") && r.last) return { text: `À relancer · dernière visite il y a ${Math.floor((now.getTime() - r.last.getTime()) / DAY)} j`, warn: true };
    if (r.next && r.visits === 0) return { text: "1ʳᵉ visite à venir", warn: false };
    return { text: `${r.visits} visite${r.visits > 1 ? "s" : ""} · ${fmtEuros(r.spent)}${r.next ? " · RDV à venir" : ""}`, warn: false };
  };

  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-head text-[28px] text-stone-900 px-1 mb-1">Client(e)s</h1>
      <label className="flex items-center gap-2 bg-surface border border-stone-200 rounded-xl px-3">
        <svg viewBox="0 0 512 512" className="w-4 h-4 text-stone-400" fill="currentColor" aria-hidden><path d="M456.69 421.39L362.6 327.3a173.81 173.81 0 0034.84-104.58C397.44 126.38 319.06 48 222.72 48S48 126.38 48 222.72s78.38 174.72 174.72 174.72A173.81 173.81 0 00327.3 362.6l94.09 94.09a25 25 0 0035.3-35.3zM97.92 222.72a124.8 124.8 0 11124.8 124.8 124.95 124.95 0 01-124.8-124.8z" /></svg>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, email ou téléphone" autoCapitalize="none" autoCorrect="off"
          className="flex-1 py-2.5 text-[15px] bg-transparent focus:outline-none text-stone-900 placeholder:text-stone-400" />
      </label>
      <div className="flex gap-2 overflow-x-auto py-1 -mx-4 px-4">
        {FILTERS.map(f => (
          <button key={f.value} onClick={() => setFilter(f.value)} aria-pressed={filter === f.value}
            className={`shrink-0 px-3 py-[7px] rounded-[18px] border text-[13px] font-semibold ${filter === f.value ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-900"}`}>
            {f.label} {counts[f.value]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-stone-400 text-center mt-8 px-5">{sorted.length === 0 ? "Tes client(e)s apparaîtront ici après leur première réservation." : "Aucun client(e) dans ce filtre."}</p>
      ) : shown.map(r => {
        const st = sub(r);
        return (
          <button key={r.key} onClick={() => onOpen(r)} className="flex items-center gap-3 bg-surface border border-stone-200 rounded-2xl p-3.5 text-left active:opacity-70">
            <span className="w-10 h-10 rounded-full bg-accent-50 text-accent-700 flex items-center justify-center text-sm font-bold shrink-0">{initials(r.name)}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-bold text-stone-900 truncate">{r.name || r.email}</span>
              <span className={`block text-[13px] truncate mt-0.5 ${st.warn ? "text-amber-700" : "text-stone-400"}`}>{st.text}</span>
            </span>
            {tagsOf(r).includes("fidele") && <span className="bg-accent-50 text-accent-700 rounded-[10px] px-2 py-0.5 text-[11px] font-semibold">Fidèle</span>}
            <span className="text-stone-400">›</span>
          </button>
        );
      })}
    </div>
  );
}
