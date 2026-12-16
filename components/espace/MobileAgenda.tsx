"use client";
import { useEffect, useMemo, useState } from "react";
import DisposPage from "@/app/espace/disponibilites/page";
import { useEspace } from "@/components/espace/EspaceShell";
import { type Booking, dayKey, fmtEuros, fmtTime, wall } from "@/lib/espace/data";

// Agenda mobile : reprend l'écran Agenda de l'app (bookme-fresh/app/(app)/agenda.tsx).
// En-tête « Bonjour », semaine à 7 jours, chiffres du jour, prochain RDV mis en avant,
// « Ensuite », « Prochains jours », lien vers les annulés.

const LETTERS = ["D", "L", "M", "M", "J", "V", "S"];
const MIN_WEEK = -8, MAX_WEEK = 52;
const startMs = (b: Booking) => wall(b).getTime();
const endMs = (b: Booking) => startMs(b) + (b.duration_min ?? 60) * 60000;
const price = (b: Booking) => Number(b.price ?? 0);
const t = (ms: number) => fmtTime(new Date(ms));

function dayTitle(k: string, today: string, tomorrow: string) {
  if (k === today) return "Aujourd'hui";
  if (k === tomorrow) return "Demain";
  const s = new Date(`${k}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function countdown(b: Booking, now: number) {
  const m = Math.round((startMs(b) - now) / 60000);
  if (m <= 0) return "En cours";
  if (m < 60) return `Dans ${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return `Dans ${h} h${r ? ` ${String(r).padStart(2, "0")}` : ""}`;
}
function fmtDur(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}

export default function MobileAgenda({ onOpen }: { onOpen: (b: Booking) => void }) {
  const { presta, bookings, now } = useEspace();
  const [weekOffset, setWeekOffset] = useState(0);
  const nowMs = now.getTime();
  const todayKey = dayKey(now);
  const tomorrowKey = dayKey(new Date(nowMs + 864e5));
  const [selected, setSelected] = useState(todayKey);
  const [showCancelled, setShowCancelled] = useState(false);
  // Interrupteur Rendez-vous / Disponibilités, mémorisé comme dans l'app.
  const [mode, setMode] = useState<"rdv" | "dispos">("rdv");
  useEffect(() => { try { if (localStorage.getItem("espace.agenda.mode") === "dispos") setMode("dispos"); } catch { /* stockage indisponible */ } }, []);
  const changeMode = (m: "rdv" | "dispos") => { setMode(m); try { localStorage.setItem("espace.agenda.mode", m); } catch { /* idem */ } };

  const active = useMemo(() => bookings.filter(b => b.status !== "cancelled"), [bookings]);
  const cancelled = useMemo(() => bookings.filter(b => b.status === "cancelled" && endMs(b) > nowMs - 7 * 864e5)
    .sort((a, b) => startMs(b) - startMs(a)), [bookings, nowMs]);

  const week = useMemo(() => {
    const busy = new Set(active.map(b => dayKey(wall(b))));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + weekOffset * 7 + i));
      const key = dayKey(d);
      return { key, letter: LETTERS[d.getUTCDay()], num: d.getUTCDate(), busy: busy.has(key) };
    });
  }, [active, weekOffset, todayKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function changeWeek(delta: number) {
    const next = Math.min(MAX_WEEK, Math.max(MIN_WEEK, weekOffset + delta));
    if (next === weekOffset) return;
    setWeekOffset(next);
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + next * 7));
    setSelected(next === 0 ? todayKey : dayKey(first));
  }
  const weekLabel = weekOffset === 0 ? "Cette semaine" : (() => {
    const o = { day: "numeric", month: "short", timeZone: "UTC" } as const;
    return `${new Date(`${week[0].key}T00:00:00Z`).toLocaleDateString("fr-FR", o)} – ${new Date(`${week[6].key}T00:00:00Z`).toLocaleDateString("fr-FR", o)}`;
  })();

  const dayBookings = active.filter(b => dayKey(wall(b)) === selected).sort((a, b) => startMs(a) - startMs(b));
  const remaining = dayBookings.filter(b => endMs(b) > nowMs);
  const done = dayBookings.filter(b => endMs(b) <= nowMs);
  const hero = remaining[0] ?? null;
  const rest = remaining.slice(1);
  const dayRevenue = dayBookings.reduce((s, b) => s + price(b), 0);

  const later = useMemo(() => {
    const g: Record<string, Booking[]> = {};
    for (const b of [...active].sort((a, b) => startMs(a) - startMs(b))) {
      const k = dayKey(wall(b));
      if (k <= selected || k < todayKey) continue;
      (g[k] ??= []).push(b);
    }
    return Object.entries(g).slice(0, 14);
  }, [active, selected, todayKey]);

  const firstName = presta.name?.trim().split(/\s+/)[0] ?? "";
  const dateLabel = (() => { const s = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); return s.charAt(0).toUpperCase() + s.slice(1); })();
  const link = typeof window !== "undefined" ? `${window.location.origin}/${presta.slug}` : `https://bookmeagain.com/${presta.slug}`;
  async function share() {
    const text = `Réserve ton rendez-vous en ligne : ${link}`;
    if (navigator.share) { try { await navigator.share({ text }); } catch { /* annulé */ } }
    else await navigator.clipboard?.writeText(link);
  }

  const card = "bg-surface border border-stone-200 rounded-2xl";
  const section = "text-[13px] font-bold text-stone-400 tracking-wider uppercase -mb-1.5";
  const Row = ({ b, isDone }: { b: Booking; isDone?: boolean }) => (
    <button onClick={() => onOpen(b)} className="w-full flex items-center gap-3.5 min-h-16 py-2.5 text-left active:opacity-60">
      <span className={`w-[50px] font-head text-base ${isDone ? "text-stone-400" : "text-stone-900"}`}>{t(startMs(b))}</span>
      <span className="flex-1 min-w-0">
        <span className={`block text-[15px] font-semibold truncate ${isDone ? "text-stone-400" : "text-stone-900"}`}>{b.service_name ?? "Prestation"}</span>
        <span className="block text-[13px] text-stone-400 truncate">{b.client_name}{b.status === "pending" ? " · En attente" : ""}</span>
      </span>
      {isDone
        ? <span className="bg-stone-100 rounded-full px-2 py-0.5 text-[11px] font-semibold text-stone-400">Terminé</span>
        : <span className="text-sm font-bold text-stone-900">{fmtEuros(price(b))}</span>}
    </button>
  );
  const IconBtn = ({ onClick, label, d }: { onClick: () => void; label: string; d: string }) => (
    <button onClick={onClick} aria-label={label} className="w-11 h-11 rounded-full bg-surface border border-stone-200 flex items-center justify-center text-stone-900">
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
    </button>
  );

  const modeSwitch = (
    <div role="tablist" className="flex bg-stone-100 rounded-xl p-[3px]">
      {([["rdv", "Rendez-vous"], ["dispos", "Disponibilités"]] as const).map(([v, l]) => (
        <button key={v} role="tab" aria-selected={mode === v} onClick={() => changeMode(v)}
          className={`flex-1 py-2 rounded-[10px] text-sm font-semibold ${mode === v ? "bg-surface text-accent-700 shadow-sm" : "text-stone-400"}`}>{l}</button>
      ))}
    </div>
  );
  if (mode === "dispos") return <div className="flex flex-col gap-4">{modeSwitch}<DisposPage /></div>;

  if (showCancelled) return (
    <div className="flex flex-col gap-4">
      <button onClick={() => setShowCancelled(false)} className="self-start min-h-11 text-[15px] font-semibold text-accent-700">‹ Agenda</button>
      <p className={section}>Rendez-vous annulés</p>
      {cancelled.length === 0 ? <div className={`${card} p-5 text-center text-sm text-stone-400`}>Aucun rendez-vous annulé</div>
        : <div className={`${card} px-4 divide-y divide-stone-200`}>{cancelled.map(b => <Row key={b.id} b={b} isDone />)}</div>}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-stone-400">{dateLabel}</p>
          <h1 className="font-head text-[28px] tracking-tight text-stone-900 truncate mt-0.5">Bonjour{firstName ? ` ${firstName}` : ""}</h1>
        </div>
        <IconBtn onClick={share} label="Partager mon lien de réservation" d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7" />
      </div>

      {modeSwitch}

      <div className="flex items-center justify-between">
        <button onClick={() => changeWeek(-1)} disabled={weekOffset <= MIN_WEEK} aria-label="Semaine précédente" className="w-9 h-9 rounded-full bg-surface text-stone-900 disabled:opacity-30">‹</button>
        <button onClick={() => { setWeekOffset(0); setSelected(todayKey); }} disabled={weekOffset === 0} className="text-center">
          <span className="block text-sm font-bold text-stone-900">{weekLabel}</span>
          {weekOffset !== 0 && <span className="block text-xs font-medium text-accent-700 mt-0.5">Revenir à aujourd&apos;hui</span>}
        </button>
        <button onClick={() => changeWeek(1)} disabled={weekOffset >= MAX_WEEK} aria-label="Semaine suivante" className="w-9 h-9 rounded-full bg-surface text-stone-900 disabled:opacity-30">›</button>
      </div>
      <div className="flex gap-1 -mt-2">
        {week.map(d => {
          const on = d.key === selected;
          return (
            <button key={d.key} onClick={() => setSelected(d.key)} aria-pressed={on}
              className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-[14px] ${on ? "bg-accent-600" : ""}`}>
              <span className={`text-[11px] font-semibold ${on ? "text-on-accent" : "text-stone-400"}`}>{d.letter}</span>
              <span className={`font-head text-[17px] ${on ? "text-on-accent" : "text-stone-900"}`}>{d.num}</span>
              <span className={`w-[5px] h-[5px] rounded-full ${d.busy ? (on ? "bg-white" : "bg-accent-700") : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {[[String(dayBookings.length), "rendez-vous"], [fmtEuros(dayRevenue), "prévus"], [String(done.length), done.length > 1 ? "terminés" : "terminé"]].map(([v, l]) => (
          <div key={l} className={`${card} p-3.5`}>
            <p className="font-head text-[22px] tracking-tight text-stone-900 truncate">{v}</p>
            <p className="text-[13px] text-stone-400">{l}</p>
          </div>
        ))}
      </div>

      {hero && (
        <div className="bg-accent-600 text-on-accent rounded-2xl p-[18px] flex flex-col gap-1">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold tracking-wider uppercase">{selected === todayKey ? countdown(hero, nowMs) : "Premier RDV"}</span>
            <span className="text-[15px] font-bold">{fmtEuros(price(hero))}</span>
          </div>
          <p className="font-head text-[26px] tracking-tight">{t(startMs(hero))} – {t(endMs(hero))}</p>
          <p className="text-base font-semibold truncate">{hero.service_name ?? "Prestation"} · {hero.client_name}</p>
          <p className="text-[13px] opacity-90 truncate">
            {fmtDur(hero.duration_min ?? 60)}{hero.location_label ? ` · ${hero.location_label}` : ""}{hero.status === "pending" ? " · En attente" : ""}
          </p>
          <div className="flex gap-2 mt-3">
            {hero.client_phone && (
              <a href={`tel:${hero.client_phone.replace(/\s+/g, "")}`} className="flex-1 min-h-11 rounded-xl bg-white/20 flex items-center justify-center gap-1.5 text-sm font-semibold">Appeler</a>
            )}
            <button onClick={() => onOpen(hero)} className="flex-1 min-h-11 rounded-xl bg-stone-50 text-accent-700 text-sm font-bold">Voir le RDV</button>
          </div>
        </div>
      )}

      {dayBookings.length === 0 ? (
        <div className={`${card} p-5 flex flex-col items-center gap-1.5 text-center`}>
          <p className="text-base font-semibold text-stone-900">Aucun rendez-vous {selected === todayKey ? "aujourd'hui" : "ce jour-là"}</p>
          <p className="text-sm text-stone-400">Partage ton lien pour remplir ton agenda.</p>
          <button onClick={share} className="mt-2 min-h-11 px-4 rounded-xl bg-accent-600 text-on-accent text-sm font-bold">Partager mon lien</button>
        </div>
      ) : (rest.length > 0 || done.length > 0) && (
        <>
          <p className={section}>{hero ? "Ensuite" : "Ce jour-là"}</p>
          <div className={`${card} px-4 divide-y divide-stone-200`}>
            {rest.map(b => <Row key={b.id} b={b} />)}
            {done.map(b => <Row key={b.id} b={b} isDone />)}
          </div>
        </>
      )}

      {later.length > 0 && (
        <>
          <p className={`${section} mt-2`}>Prochains jours</p>
          {later.map(([k, list]) => (
            <div key={k}>
              <div className="flex justify-between items-baseline mb-2">
                <p className="text-[15px] font-semibold text-stone-900">{dayTitle(k, todayKey, tomorrowKey)}</p>
                <p className="text-[13px] text-stone-400">{list.length} RDV</p>
              </div>
              <div className={`${card} px-4 divide-y divide-stone-200`}>{list.map(b => <Row key={b.id} b={b} />)}</div>
            </div>
          ))}
        </>
      )}

      {cancelled.length > 0 && (
        <button onClick={() => setShowCancelled(true)} className="min-h-11 text-sm font-semibold text-stone-400">Voir les annulés ({cancelled.length}) ›</button>
      )}
    </div>
  );
}
