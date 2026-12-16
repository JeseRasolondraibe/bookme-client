"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, useEspace } from "@/components/espace/EspaceShell";
import { Button, Chips, Confirm, Drawer, Field, Toggle, inputCls } from "@/components/espace/ui";
import { sb } from "@/lib/espace/client";
import {
  DAY_FULL, DAY_SHORT, DEFAULT_HOURS, type DayHours, type Sess, type Svc, addDays, daySummary, fmt, hhmm, hoursError, hoursFrom,
  hoursPayload, isoDay, monday, overlaps, plainRow, resolveHorizon, sessDur, sessStart, toMin, workLabel,
} from "@/lib/espace/planning";

// Même logique que l'écran Dispos de l'app (bookme-fresh/app/(app)/availabilities.tsx).
// Résolution d'une date : exception → planning récurrent ; lieu : exception → récurrent → adresse du profil.

type Avail = { id: string; day_of_week: number; start_time: string; end_time: string; break_start: string | null; break_end: string | null; location_id: string | null };
type Override = { id?: string; date: string; is_closed: boolean; start_time?: string | null; end_time?: string | null; break_start?: string | null; break_end?: string | null; location_id?: string | null };
type Loc = { id: string; label: string; address: string; city: string | null; position: number };
type Template = { id: string; name: string; sessions: (Omit<Sess, "id" | "date"> & { day_of_week: number })[] };
type Tab = "week" | "dates" | "places";
const HORIZONS = [1, 2, 3, 6, 12, 24];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const shortDate = (iso: string) => { const d = new Date(iso + "T00:00:00"); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };

export default function DisposPage() {
  const { presta } = useEspace();
  const [tab, setTab] = useState<Tab>("week");
  const [weekStart, setWeekStart] = useState(() => monday(new Date()));
  const [avails, setAvails] = useState<Avail[]>([]);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [locs, setLocs] = useState<Loc[]>([]);
  const [mode, setMode] = useState<"hours" | "sessions">("hours");
  const [svcs, setSvcs] = useState<Svc[]>([]);
  const [sessions, setSessions] = useState<Sess[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [horizonMonths, setHorizonMonths] = useState(3);
  const [horizonDate, setHorizonDate] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const [editDow, setEditDow] = useState<number | null>(null);
  const [editDate, setEditDate] = useState<string | null>(null);
  const [editLoc, setEditLoc] = useState<Partial<Loc> | null>(null);
  const [modeAsk, setModeAsk] = useState<"hours" | "sessions" | null>(null);
  const [closeAsk, setCloseAsk] = useState<number | null>(null);

  const today = isoDay(new Date());
  const weekEnd = isoDay(addDays(weekStart, 6));

  const load = useCallback(async () => {
    const id = presta.id, ws = isoDay(weekStart);
    const [a, o, p, l, sv, ss, tp] = await Promise.all([
      sb().from("availabilities").select("*").eq("presta_id", id).order("day_of_week"),
      sb().from("availability_overrides").select("*").eq("presta_id", id).gte("date", ws).lte("date", weekEnd),
      sb().from("prestas").select("booking_horizon_months, booking_horizon_date, planning_mode").eq("id", id).maybeSingle(),
      sb().from("presta_locations").select("*").eq("presta_id", id).order("position").order("label"),
      sb().from("services").select("id, name, duration_min, is_active").eq("presta_id", id).order("price"),
      sb().from("availability_sessions").select("id, day_of_week, date, start_time, end_time, service_id, service_only").eq("presta_id", id)
        .or(`date.is.null,and(date.gte.${ws},date.lte.${weekEnd})`),
      sb().from("session_templates").select("id, name, sessions").eq("presta_id", id).order("name"),
    ]);
    setAvails((a.data ?? []) as Avail[]); setOverrides((o.data ?? []) as Override[]); setLocs((l.data ?? []) as Loc[]);
    setSvcs((sv.data ?? []) as Svc[]); setSessions((ss.data ?? []) as Sess[]); setTemplates((tp.data ?? []) as Template[]);
    if (p.data) { setHorizonMonths(p.data.booking_horizon_months ?? 3); setHorizonDate(p.data.booking_horizon_date ?? null); setMode(p.data.planning_mode === "sessions" ? "sessions" : "hours"); }
    setLoaded(true);
  }, [presta.id, weekStart, weekEnd]);
  useEffect(() => { load(); }, [load]);

  const locLabel = (id?: string | null) => (id ? locs.find(l => l.id === id)?.label ?? null : null);

  function infoForDate(i: number) {
    const date = isoDay(addDays(weekStart, i));
    const ov = overrides.find(o => o.date === date), av = avails.find(a => a.day_of_week === i);
    if (ov) return ov.is_closed ? { date, kind: "closed-ex" as const } : { date, kind: "open-ex" as const, h: hoursFrom(ov), loc: ov.location_id ?? av?.location_id ?? null };
    if (av) return { date, kind: "open" as const, h: hoursFrom(av), loc: av.location_id };
    return { date, kind: "closed" as const };
  }

  async function switchMode(to: "hours" | "sessions") {
    setModeAsk(null);
    const { error } = await sb().from("prestas").update({ planning_mode: to }).eq("id", presta.id);
    if (error) return setError(error.message);
    setMode(to); setTab("week");
  }
  async function closeDow(i: number) {
    setCloseAsk(null);
    const av = avails.find(a => a.day_of_week === i);
    if (av) { const { error } = await sb().from("availabilities").delete().eq("id", av.id); if (error) setError(error.message); }
    load();
  }
  async function saveHorizon(patch: { booking_horizon_months?: number; booking_horizon_date?: string | null }) {
    if (patch.booking_horizon_months !== undefined) setHorizonMonths(patch.booking_horizon_months);
    if (patch.booking_horizon_date !== undefined) setHorizonDate(patch.booking_horizon_date);
    const { error } = await sb().from("prestas").update(patch).eq("id", presta.id);
    if (error) { setError("Ton horizon de réservation n'a pas été modifié."); load(); }
  }

  const weeklyOf = (i: number) => sessions.filter(s => s.day_of_week === i).sort((a, b) => sessStart(a) - sessStart(b));
  const datedOf = (date: string) => sessions.filter(s => s.date === date).sort((a, b) => sessStart(a) - sessStart(b));

  const TABS: { id: Tab; label: string }[] = [
    { id: "week", label: "Semaine type" },
    { id: "dates", label: "Calendrier" },
    { id: "places", label: "Lieux" },
  ];

  if (!loaded) return <p className="text-sm text-stone-400">Chargement…</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-head text-[28px] lg:text-3xl font-semibold text-stone-900">Disponibilités</h1>
          <p className="text-sm text-stone-500">Ce que tes client(e)s peuvent réserver</p>
        </div>
        {/* Mobile : comme l'app, le bouton annonce le mode vers lequel on passe. */}
        <button onClick={() => setModeAsk(mode === "sessions" ? "hours" : "sessions")}
          className="lg:hidden shrink-0 rounded-xl bg-accent-50 text-accent-700 px-3 min-h-9 text-sm font-semibold">{mode === "sessions" ? "Mode horaires" : "Mode séances"}</button>
        <div className="hidden lg:flex bg-surface border border-stone-200 rounded-full p-1 text-sm">
          {(["hours", "sessions"] as const).map(m => (
            <button key={m} onClick={() => m !== mode && setModeAsk(m)} className={`px-4 py-1.5 rounded-full ${mode === m ? "bg-accent-600 text-on-accent" : "text-stone-600"}`}>
              {m === "hours" ? "Horaires" : "Séances"}
            </button>
          ))}
        </div>
      </div>

      <div className="lg:hidden flex bg-stone-100 rounded-xl p-[3px] -mt-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} aria-selected={tab === t.id} role="tab"
            className={`flex-1 py-2 rounded-[10px] text-sm font-semibold ${tab === t.id ? "bg-surface text-accent-700 shadow-sm" : "text-stone-400"}`}>{t.label}</button>
        ))}
      </div>
      <div className="hidden lg:flex gap-1 border-b border-stone-200">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-4 py-2.5 text-sm -mb-px border-b-2 ${tab === t.id ? "border-accent-600 text-stone-900 font-medium" : "border-transparent text-stone-500 hover:text-stone-800"}`}>{t.label}</button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {tab === "week" && mode === "hours" && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-100">
            {DAY_FULL.map((d, i) => {
              const av = avails.find(a => a.day_of_week === i);
              const h = av ? hoursFrom(av) : null;
              return (
                <div key={d}>
                <div className="lg:hidden flex items-center gap-3 px-4 py-3">
                  <button onClick={() => setEditDow(i)} className="flex-1 min-w-0 text-left">
                    <span className="flex justify-between gap-3">
                      <span className={`text-[15px] font-semibold ${av ? "text-stone-900" : "text-stone-400"}`}>{d}</span>
                      {h ? <span className="text-[15px] text-stone-900 tabular-nums">{h.start} – {h.end}</span> : <span className="text-[15px] text-stone-400">Fermé</span>}
                    </span>
                    {h && (h.breakOn || locLabel(av!.location_id)) && (
                      <span className="flex items-center gap-2 mt-1">
                        {h.breakOn && <span className="text-[13px] text-stone-400">Pause {h.breakStart}–{h.breakEnd}</span>}
                        {locLabel(av!.location_id) && <span className="text-xs bg-accent-50 text-accent-700 rounded-full px-2 py-0.5 truncate">{locLabel(av!.location_id)}</span>}
                      </span>
                    )}
                  </button>
                  <Toggle checked={!!av} onChange={on => on ? setEditDow(i) : setCloseAsk(i)} label={`${d} ouvert`} />
                </div>
                <div className="hidden lg:flex items-center gap-4 px-5 py-4">
                  <Toggle checked={!!av} onChange={on => on ? setEditDow(i) : setCloseAsk(i)} label={`${d} ouvert`} />
                  <button onClick={() => setEditDow(i)} className="flex-1 text-left flex flex-wrap items-baseline gap-x-4">
                    <span className="w-24 font-medium text-stone-900">{d}</span>
                    {h ? <span className="text-sm text-stone-700 tabular-nums">{h.start} – {h.end}{h.breakOn ? ` · pause ${h.breakStart} – ${h.breakEnd}` : ""}</span>
                      : <span className="text-sm text-stone-400">Fermé</span>}
                    {av && locLabel(av.location_id) && <span className="text-xs bg-accent-50 text-accent-700 rounded-full px-2 py-0.5">{locLabel(av.location_id)}</span>}
                  </button>
                  <button onClick={() => setEditDow(i)} className="text-sm text-accent-600">Modifier</button>
                </div>
                </div>
              );
            })}
          </div>
          <Horizon months={horizonMonths} date={horizonDate} today={today} onSave={saveHorizon} />
        </div>
      )}

      {tab === "week" && mode === "sessions" && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {DAY_FULL.map((d, i) => {
              const list = weeklyOf(i);
              return (
                <button key={d} onClick={() => setEditDow(i)} className="bg-surface border border-stone-200 rounded-2xl p-4 text-left hover:border-accent-400 min-h-36">
                  <p className="font-medium text-stone-900">{d}</p>
                  <p className="text-xs text-stone-500 mb-3">{daySummary(list, svcs)}</p>
                  <ul className="flex flex-col gap-1.5">
                    {list.map(s => <SessChip key={s.id} s={s} svcs={svcs} />)}
                  </ul>
                </button>
              );
            })}
          </div>
          <div className="flex flex-col gap-4">
            <Templates templates={templates} weekly={sessions.filter(s => s.day_of_week != null)} prestaId={presta.id} onChanged={load} onError={setError} />
            <Horizon months={horizonMonths} date={horizonDate} today={today} onSave={saveHorizon} />
          </div>
        </div>
      )}

      {tab === "dates" && (
        <div className="flex flex-col gap-4">
          <div className="lg:hidden flex flex-col gap-3">
            <p className="text-sm text-stone-400">{mode === "sessions" ? "Choisis une date pour déplacer tes séances juste ce jour-là, ou le fermer. Ta semaine type ne bouge pas." : "Touche un jour pour le fermer ou changer ses horaires juste cette fois. Ta semaine type ne bouge pas."}</p>
            <div className="flex items-center justify-between">
              <button onClick={() => setWeekStart(w => addDays(w, -7))} aria-label="Semaine précédente" className="w-10 h-10 text-2xl text-stone-900">‹</button>
              <div className="text-center">
                <p className="text-sm font-bold text-stone-900">{shortDate(isoDay(weekStart))} – {shortDate(weekEnd)}</p>
                {isoDay(weekStart) !== isoDay(monday(new Date())) && <button onClick={() => setWeekStart(monday(new Date()))} className="text-xs font-medium text-accent-700">Revenir à cette semaine</button>}
              </div>
              <button onClick={() => setWeekStart(w => addDays(w, 7))} aria-label="Semaine suivante" className="w-10 h-10 text-2xl text-stone-900">›</button>
            </div>
            <div className="bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-200">
              {DAY_SHORT.map((d, i) => {
                const date = isoDay(addDays(weekStart, i)), past = date < today, isToday = date === today;
                let line: string, sub: string | null = null, modified = false, open = false;
                if (mode === "sessions") {
                  const ov = overrides.find(o => o.date === date);
                  const dated = datedOf(date);
                  const list = ov?.is_closed ? [] : dated.length ? dated : weeklyOf(i);
                  open = list.length > 0; modified = !!ov?.is_closed || dated.length > 0;
                  line = open ? daySummary(list, svcs) : "Fermé";
                } else {
                  const info = infoForDate(i);
                  modified = info.kind === "open-ex" || info.kind === "closed-ex";
                  if ("h" in info && info.h) {
                    open = true; line = `${info.h.start} – ${info.h.end}`;
                    sub = [info.h.breakOn ? `Pause ${info.h.breakStart}–${info.h.breakEnd}` : null, locLabel(info.loc)].filter(Boolean).join(" · ") || null;
                  } else line = "Fermé";
                }
                return (
                  <button key={date} disabled={past} onClick={() => setEditDate(date)} className={`w-full flex items-center gap-3 px-4 py-3 text-left ${past ? "opacity-40" : ""}`}>
                    <span className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 ${isToday ? "bg-accent-600 text-on-accent" : "bg-stone-100 text-stone-900"}`}>
                      <span className={`text-[10px] font-semibold ${isToday ? "" : "text-stone-400"}`}>{d.charAt(0)}</span>
                      <span className="font-head text-base leading-none">{new Date(date + "T00:00:00").getDate()}</span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-[15px] ${open ? "text-stone-900" : "text-stone-400"}`}>{line}</span>
                      {sub && <span className="block text-[13px] text-stone-400 truncate">{sub}</span>}
                    </span>
                    {modified && <span className="bg-accent-50 text-accent-700 rounded-full px-2 py-0.5 text-[11px] font-semibold">Modifié</span>}
                    {!past && <span className="text-stone-400">›</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <Button onClick={() => setWeekStart(w => addDays(w, -7))}>‹</Button>
            <Button onClick={() => setWeekStart(monday(new Date()))}>Cette semaine</Button>
            <Button onClick={() => setWeekStart(w => addDays(w, 7))}>›</Button>
            <span className="ml-2 font-medium text-stone-800">{shortDate(isoDay(weekStart))} – {shortDate(weekEnd)}</span>
          </div>
          <div className="hidden lg:grid grid-cols-4 xl:grid-cols-7 gap-3">
            {DAY_SHORT.map((d, i) => {
              const date = isoDay(addDays(weekStart, i)), past = date < today;
              let body: React.ReactNode, tag: string | null = null, closed = false;
              if (mode === "sessions") {
                const ov = overrides.find(o => o.date === date);
                const dated = datedOf(date);
                const list = ov?.is_closed ? [] : dated.length ? dated : weeklyOf(i);
                closed = !!ov?.is_closed || !list.length;
                tag = ov?.is_closed ? "Fermé exceptionnellement" : dated.length ? "Personnalisé" : null;
                body = closed ? <span className="text-stone-400">Fermé</span> : <ul className="flex flex-col gap-1">{list.map(s => <SessChip key={s.id} s={s} svcs={svcs} />)}</ul>;
              } else {
                const info = infoForDate(i);
                closed = info.kind === "closed" || info.kind === "closed-ex";
                tag = info.kind === "open-ex" ? "Horaires modifiés" : info.kind === "closed-ex" ? "Fermé exceptionnellement" : null;
                body = "h" in info && info.h ? <>
                  <span className="tabular-nums">{info.h.start} – {info.h.end}</span>
                  {info.h.breakOn && <span className="block text-xs text-stone-500">pause {info.h.breakStart} – {info.h.breakEnd}</span>}
                  {locLabel(info.loc) && <span className="block text-xs text-accent-700 mt-1">{locLabel(info.loc)}</span>}
                </> : <span className="text-stone-400">Fermé</span>;
              }
              return (
                <button key={date} disabled={past} onClick={() => setEditDate(date)}
                  className={`text-left rounded-2xl p-4 border min-h-32 text-sm ${past ? "opacity-40 cursor-default" : "hover:border-accent-400"} ${tag ? "border-accent-400 bg-accent-50/50" : "border-stone-200 bg-surface"} ${closed && !tag ? "bg-stone-100/60" : ""}`}>
                  <p className="text-xs text-stone-500">{d}</p>
                  <p className="font-head text-xl font-semibold text-stone-900 mb-2">{new Date(date + "T00:00:00").getDate()}</p>
                  {body}
                  {tag && <p className="text-[11px] font-medium text-accent-700 mt-2">{tag}</p>}
                </button>
              );
            })}
          </div>
          <p className="hidden lg:block text-xs text-stone-400">Clique sur un jour pour le modifier juste cette fois (congés, horaires décalés…). Les rendez-vous déjà pris ne sont jamais annulés.</p>
        </div>
      )}

      {tab === "places" && (
        <div className="flex flex-col gap-4 max-w-2xl">
          <p className="text-sm text-stone-500">{locs.length ? "Attribue un lieu à chaque jour de ta semaine type. Ton client(e) le voit en réservant et dans son email de confirmation." : "Tu exerces à plusieurs endroits selon les jours ? Ajoute-les ici. Sinon, l'adresse de ton profil est utilisée partout."}</p>
          {locs.map(l => (
            <button key={l.id} onClick={() => setEditLoc(l)} className="bg-surface border border-stone-200 rounded-2xl p-4 text-left hover:border-accent-400">
              <p className="font-medium text-stone-900">{l.label}</p>
              <p className="text-sm text-stone-500">{l.address}{l.city ? ` · affiché : ${l.city}` : ""}</p>
              <p className="text-xs text-stone-400 mt-1">{avails.filter(a => a.location_id === l.id).map(a => DAY_FULL[a.day_of_week]).join(", ") || "Aucun jour"}</p>
            </button>
          ))}
          <Button variant="primary" className="self-start" onClick={() => setEditLoc({})}>+ Ajouter un lieu</Button>
        </div>
      )}

      {editDow !== null && mode === "hours" && <HoursDowEditor dow={editDow} avails={avails} locs={locs} prestaId={presta.id} onClose={() => setEditDow(null)} onSaved={() => { setEditDow(null); load(); }} />}
      {editDow !== null && mode === "sessions" && (
        <SessionsEditor title={`${DAY_FULL[editDow]} · semaine type`} anchor={{ day_of_week: editDow }} list={weeklyOf(editDow)} svcs={svcs} prestaId={presta.id}
          copyFrom={editDow} onClose={() => setEditDow(null)} onChanged={load} onError={setError} />
      )}
      {editDate && mode === "hours" && <HoursDateEditor date={editDate} dow={(new Date(editDate + "T00:00:00").getDay() + 6) % 7} avails={avails} overrides={overrides} locs={locs} prestaId={presta.id} onClose={() => setEditDate(null)} onSaved={() => { setEditDate(null); load(); }} />}
      {editDate && mode === "sessions" && (
        <SessionsDateEditor date={editDate} dow={(new Date(editDate + "T00:00:00").getDay() + 6) % 7} weekly={weeklyOf((new Date(editDate + "T00:00:00").getDay() + 6) % 7)}
          dated={datedOf(editDate)} closed={!!overrides.find(o => o.date === editDate)?.is_closed} svcs={svcs} prestaId={presta.id}
          onClose={() => setEditDate(null)} onChanged={load} onError={setError} />
      )}
      {editLoc && <LocationEditor loc={editLoc} avails={avails} prestaId={presta.id} count={locs.length} onClose={() => setEditLoc(null)} onSaved={() => { setEditLoc(null); load(); }} />}

      {modeAsk && (
        <Confirm title={modeAsk === "sessions" ? "Passer en mode Séances ?" : "Revenir aux horaires ?"} onClose={() => setModeAsk(null)}
          body={modeAsk === "sessions"
            ? <>Tu poses tes prestations directement sur la journée. Tes client(e)s ne pourront réserver que sur tes séances : tant que tu n&apos;en as posé aucune, plus aucun créneau n&apos;est proposé.<br /><br />Tes horaires actuels sont gardés.</>
            : "Tes client(e)s réserveront de nouveau selon tes horaires d'ouverture. Tes séances sont gardées pour plus tard."}
          actions={<><Button onClick={() => setModeAsk(null)}>Annuler</Button><Button variant="primary" onClick={() => switchMode(modeAsk)}>{modeAsk === "sessions" ? "Passer en mode Séances" : "Revenir aux horaires"}</Button></>} />
      )}
      {closeAsk !== null && (
        <Confirm title={`Fermer le ${DAY_FULL[closeAsk].toLowerCase()} ?`} onClose={() => setCloseAsk(null)}
          body="Tes client(e)s ne pourront plus réserver ce jour-là. Les rendez-vous déjà pris sont conservés."
          actions={<><Button onClick={() => setCloseAsk(null)}>Annuler</Button><Button variant="danger" onClick={() => closeDow(closeAsk)}>Fermer</Button></>} />
      )}
    </div>
  );
}

function SessChip({ s, svcs }: { s: Sess; svcs: Svc[] }) {
  const svc = svcs.find(x => x.id === s.service_id), st = sessStart(s);
  return (
    <li className="text-xs bg-accent-50 text-stone-800 rounded-lg px-2 py-1.5 list-none">
      <span className="font-semibold tabular-nums">{fmt(st)}–{fmt(st + sessDur(svcs, s))}</span> {svc?.name ?? "?"}
      {!s.service_only && <span className="text-stone-500"> · toutes prestations</span>}
    </li>
  );
}

function HoursInput({ v, onChange }: { v: DayHours; onChange: (v: DayHours) => void }) {
  const t = (k: keyof DayHours) => <input type="time" step={900} value={v[k] as string} onChange={e => onChange({ ...v, [k]: e.target.value })} className={`${inputCls} !w-32`} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3"><span className="text-sm text-stone-600 w-16">Ouverture</span>{t("start")}<span className="text-stone-400">→</span>{t("end")}</div>
      <label className="flex items-center gap-3 text-sm text-stone-600"><Toggle checked={v.breakOn} onChange={b => onChange({ ...v, breakOn: b })} /> Pause</label>
      {v.breakOn && <div className="flex items-center gap-3"><span className="text-sm text-stone-600 w-16">Pause</span>{t("breakStart")}<span className="text-stone-400">→</span>{t("breakEnd")}</div>}
      <p className={`text-xs ${hoursError(v) ? "text-red-600" : "text-stone-500"}`}>{hoursError(v) ?? workLabel(v)}</p>
    </div>
  );
}

function LocPicker({ locs, value, onChange, inheritLabel }: { locs: Loc[]; value: string | null; onChange: (v: string | null) => void; inheritLabel: string }) {
  if (!locs.length) return null;
  return <Field label="Lieu"><Chips value={value} onChange={onChange} options={[{ value: null, label: inheritLabel }, ...locs.map(l => ({ value: l.id as string | null, label: l.label }))]} /></Field>;
}

function HoursDowEditor({ dow, avails, locs, prestaId, onClose, onSaved }: { dow: number; avails: Avail[]; locs: Loc[]; prestaId: string; onClose: () => void; onSaved: () => void }) {
  const av = avails.find(a => a.day_of_week === dow);
  const [h, setH] = useState<DayHours>(hoursFrom(av));
  const [loc, setLoc] = useState<string | null>(av?.location_id ?? null);
  const [days, setDays] = useState<number[]>([dow]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  async function save() {
    const e = hoursError(h); if (e) return setErr(e);
    setBusy(true);
    const payload = { ...hoursPayload(h), location_id: loc };
    try {
      if (days.length === 1) {
        const { error } = av ? await sb().from("availabilities").update(payload).eq("id", av.id) : await sb().from("availabilities").insert({ presta_id: prestaId, day_of_week: dow, ...payload });
        if (error) throw error;
      } else {
        const d = await sb().from("availabilities").delete().eq("presta_id", prestaId).in("day_of_week", days); if (d.error) throw d.error;
        const i = await sb().from("availabilities").insert(days.map(x => ({ presta_id: prestaId, day_of_week: x, ...payload }))); if (i.error) throw i.error;
      }
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "Enregistrement impossible."); } finally { setBusy(false); }
  }
  return (
    <Drawer title={`${DAY_FULL[dow]} · planning habituel`} onClose={onClose} footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" disabled={busy} onClick={save}>Enregistrer</Button></>}>
      <HoursInput v={h} onChange={setH} />
      <LocPicker locs={locs} value={loc} onChange={setLoc} inheritLabel="Adresse du profil" />
      <Field label="Appliquer aussi à">
        <div className="flex flex-wrap gap-2">
          {DAY_SHORT.map((d, i) => (
            <button key={d} type="button" onClick={() => i !== dow && setDays(l => l.includes(i) ? l.filter(x => x !== i) : [...l, i])}
              className={`w-11 h-11 rounded-full text-sm border ${days.includes(i) ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-600"}`}>{d}</button>
          ))}
        </div>
      </Field>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </Drawer>
  );
}

function HoursDateEditor({ date, dow, avails, overrides, locs, prestaId, onClose, onSaved }: { date: string; dow: number; avails: Avail[]; overrides: Override[]; locs: Loc[]; prestaId: string; onClose: () => void; onSaved: () => void }) {
  const ov = overrides.find(o => o.date === date), av = avails.find(a => a.day_of_week === dow);
  const [closed, setClosed] = useState(ov ? ov.is_closed : !av);
  const [h, setH] = useState<DayHours>(hoursFrom(ov && !ov.is_closed ? ov : av));
  const [loc, setLoc] = useState<string | null>(ov?.location_id ?? null);
  const [err, setErr] = useState("");
  async function save() {
    if (!closed) { const e = hoursError(h); if (e) return setErr(e); }
    const { error } = await sb().from("availability_overrides").upsert({
      presta_id: prestaId, date, is_closed: closed,
      ...(closed ? { start_time: null, end_time: null, break_start: null, break_end: null } : hoursPayload(h)),
      location_id: closed ? null : loc,
    }, { onConflict: "presta_id,date" });
    if (error) return setErr(error.message);
    onSaved();
  }
  async function reset() { await sb().from("availability_overrides").delete().eq("presta_id", prestaId).eq("date", date); onSaved(); }
  const long = new Date(date + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return (
    <Drawer title={long.charAt(0).toUpperCase() + long.slice(1)} onClose={onClose}
      footer={<>{ov && <Button variant="ghost" className="mr-auto" onClick={reset}>Revenir au planning habituel</Button>}<Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={save}>Enregistrer</Button></>}>
      <p className="text-sm text-stone-500">Habituellement : {av ? `${hhmm(av.start_time)} – ${hhmm(av.end_time)}` : "fermé"}.</p>
      <label className="flex items-center gap-3 text-sm"><Toggle checked={!closed} onChange={o => setClosed(!o)} /> {closed ? "Fermé ce jour-là" : "Ouvert ce jour-là"}</label>
      {!closed && <><HoursInput v={h} onChange={setH} /><LocPicker locs={locs} value={loc} onChange={setLoc} inheritLabel="Comme d'habitude" /></>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </Drawer>
  );
}

/** Liste de séances éditable (semaine type ou date précise). */
function SessionsEditor({ title, anchor, list, svcs, prestaId, copyFrom, onClose, onChanged, onError, extra }: {
  title: string; anchor: { day_of_week: number } | { date: string }; list: Sess[]; svcs: Svc[]; prestaId: string; copyFrom?: number;
  onClose: () => void; onChanged: () => void; onError: (e: string) => void; extra?: React.ReactNode;
}) {
  const active = svcs.filter(s => s.is_active !== false);
  const blank = { id: undefined as string | undefined, start: "09:00", service_id: active[0]?.id ?? "", only: true, fixedEnd: false, end: "10:00" };
  const [draft, setDraft] = useState<typeof blank | null>(null);
  const [copyTo, setCopyTo] = useState<number[]>([]);
  const [err, setErr] = useState("");

  async function saveDraft() {
    if (!draft) return;
    const start = toMin(draft.start), end = draft.fixedEnd ? toMin(draft.end) : null;
    if (!draft.service_id) return setErr("Ajoute d'abord une prestation.");
    if (end !== null && end <= start) return setErr("La fin doit être après le début.");
    const dur = end !== null ? end - start : (svcs.find(s => s.id === draft.service_id)?.duration_min ?? 60);
    if (overlaps(list, svcs, start, dur, draft.id)) return setErr("Cette séance chevaucherait une autre séance.");
    // Heure fixe : ouverte à toute prestation (comme l'app).
    const row = { start_time: fmt(start), end_time: end !== null ? fmt(end) : null, service_id: draft.service_id, service_only: end !== null ? false : draft.only };
    const { error } = draft.id
      ? await sb().from("availability_sessions").update(row).eq("id", draft.id)
      : await sb().from("availability_sessions").insert({ presta_id: prestaId, day_of_week: null, date: null, ...anchor, ...row });
    if (error) return setErr(error.message);
    setErr(""); setDraft(null); onChanged();
  }
  async function remove(id: string) {
    const { error } = await sb().from("availability_sessions").delete().eq("id", id);
    if (error) onError(error.message); onChanged();
  }
  async function copy() {
    if (copyFrom === undefined || !copyTo.length) return;
    const { error } = await sb().rpc("replace_sessions", { p_dows: copyTo, p_dates: [], p_rows: copyTo.flatMap(d => list.map(r => ({ day_of_week: d, ...plainRow(r) }))), p_close_dates: [], p_open_dates: [] });
    if (error) return setErr(error.message);
    setCopyTo([]); onChanged();
  }

  return (
    <Drawer title={title} onClose={onClose}>
      {extra}
      <p className="text-sm text-stone-500">{daySummary(list, svcs)}</p>
      <ul className="flex flex-col gap-2">
        {list.map(s => {
          const st = sessStart(s), svc = svcs.find(x => x.id === s.service_id);
          return (
            <li key={s.id} className="flex items-center gap-3 bg-stone-100 rounded-xl px-4 py-3">
              <span className="font-semibold tabular-nums text-sm">{fmt(st)} – {fmt(st + sessDur(svcs, s))}</span>
              <span className="flex-1 text-sm truncate">{svc?.name ?? "?"}{!s.service_only ? " · toutes prestations" : ""}{svc?.is_active === false ? " · masquée" : ""}</span>
              <button className="text-sm text-accent-600" onClick={() => setDraft({ id: s.id, start: hhmm(s.start_time), service_id: s.service_id, only: s.service_only, fixedEnd: !!s.end_time, end: s.end_time ? hhmm(s.end_time) : fmt(st + sessDur(svcs, s)) })}>Modifier</button>
              <button className="text-stone-400 hover:text-red-600" aria-label="Supprimer la séance" onClick={() => remove(s.id)}>×</button>
            </li>
          );
        })}
      </ul>

      {draft ? (
        <div className="border border-accent-400 rounded-2xl p-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Début"><input type="time" step={900} value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} className={inputCls} /></Field>
            <Field label="Prestation">
              <select value={draft.service_id} onChange={e => setDraft({ ...draft, service_id: e.target.value })} className={inputCls}>
                {active.map(s => <option key={s.id} value={s.id}>{s.name} ({s.duration_min} min)</option>)}
              </select>
            </Field>
          </div>
          <label className="flex items-center gap-3 text-sm"><Toggle checked={draft.fixedEnd} onChange={v => setDraft({ ...draft, fixedEnd: v })} /> Plage à heure fixe (toutes prestations)</label>
          {draft.fixedEnd ? <Field label="Fin"><input type="time" step={900} value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} className={inputCls} /></Field>
            : <label className="flex items-center gap-3 text-sm"><Toggle checked={draft.only} onChange={v => setDraft({ ...draft, only: v })} /> Réservée à cette prestation</label>}
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex gap-2 justify-end"><Button onClick={() => { setDraft(null); setErr(""); }}>Annuler</Button><Button variant="primary" onClick={saveDraft}>{draft.id ? "Enregistrer" : "Ajouter"}</Button></div>
        </div>
      ) : <Button variant="primary" className="self-start" onClick={() => {
        const last = [...list].sort((a, b) => sessStart(b) - sessStart(a))[0];
        setDraft({ ...blank, start: last ? fmt(sessStart(last) + sessDur(svcs, last)) : "09:00" });
      }} disabled={!active.length}>+ Ajouter une séance</Button>}
      {!active.length && <p className="text-xs text-stone-500">Ajoute d&apos;abord une prestation pour poser des séances.</p>}

      {copyFrom !== undefined && list.length > 0 && (
        <Field label="Copier cette journée sur" hint="Remplace leurs séances">
          <div className="flex flex-wrap gap-2 items-center">
            {DAY_SHORT.map((d, i) => i === copyFrom ? null : (
              <button key={d} type="button" onClick={() => setCopyTo(l => l.includes(i) ? l.filter(x => x !== i) : [...l, i])}
                className={`w-11 h-11 rounded-full text-sm border ${copyTo.includes(i) ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-600"}`}>{d}</button>
            ))}
            <Button disabled={!copyTo.length} onClick={copy}>Copier</Button>
          </div>
        </Field>
      )}
    </Drawer>
  );
}

function SessionsDateEditor({ date, dow, weekly, dated, closed, svcs, prestaId, onClose, onChanged, onError }: {
  date: string; dow: number; weekly: Sess[]; dated: Sess[]; closed: boolean; svcs: Svc[]; prestaId: string; onClose: () => void; onChanged: () => void; onError: (e: string) => void;
}) {
  const long = new Date(date + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const title = long.charAt(0).toUpperCase() + long.slice(1);
  async function customize() {
    if (weekly.length) {
      const { error } = await sb().from("availability_sessions").insert(weekly.map(r => ({ presta_id: prestaId, day_of_week: null, date, ...plainRow(r) })));
      if (error) onError(error.message);
    } else {
      const first = svcs.find(s => s.is_active !== false);
      if (!first) return onError("Ajoute d'abord une prestation.");
      await sb().from("availability_sessions").insert({ presta_id: prestaId, day_of_week: null, date, start_time: "09:00", end_time: null, service_id: first.id, service_only: true });
    }
    onChanged();
  }
  async function reset() {
    await Promise.all([
      sb().from("availability_sessions").delete().eq("presta_id", prestaId).eq("date", date),
      sb().from("availability_overrides").delete().eq("presta_id", prestaId).eq("date", date),
    ]);
    onChanged();
  }
  async function close() {
    const { error } = await sb().from("availability_overrides").upsert({ presta_id: prestaId, date, is_closed: true, start_time: null, end_time: null, break_start: null, break_end: null, location_id: null }, { onConflict: "presta_id,date" });
    if (error) onError(error.message); onChanged();
  }
  if (closed || !dated.length) return (
    <Drawer title={title} onClose={onClose}>
      <p className="text-sm text-stone-600">{closed ? "Fermé exceptionnellement ce jour-là." : `Ce jour suit ta semaine type du ${DAY_FULL[dow].toLowerCase()} : ${daySummary(weekly, svcs)}.`}</p>
      <div className="flex flex-col gap-2">
        {closed ? <Button variant="primary" onClick={reset}>Rouvrir (semaine type)</Button> : <>
          <Button variant="primary" onClick={customize}>Personnaliser ce jour</Button>
          <Button variant="danger" onClick={close}>Fermer ce jour-là</Button>
        </>}
      </div>
    </Drawer>
  );
  return (
    <SessionsEditor title={title} anchor={{ date }} list={dated} svcs={svcs} prestaId={prestaId} onClose={onClose} onChanged={onChanged} onError={onError}
      extra={<div className="flex gap-2"><Button onClick={reset}>Revenir à la semaine type</Button><Button variant="danger" onClick={close}>Fermer ce jour-là</Button></div>} />
  );
}

function Templates({ templates, weekly, prestaId, onChanged, onError }: { templates: Template[]; weekly: Sess[]; prestaId: string; onChanged: () => void; onError: (e: string) => void }) {
  const [name, setName] = useState("");
  const [ask, setAsk] = useState<Template | null>(null);
  async function save() {
    if (!name.trim()) return;
    const sessions = weekly.map(r => ({ day_of_week: r.day_of_week!, ...plainRow(r) }));
    const { error } = await sb().from("session_templates").upsert({ presta_id: prestaId, name: name.trim(), sessions }, { onConflict: "presta_id,name" });
    if (error) return onError(error.message);
    setName(""); onChanged();
  }
  async function apply(t: Template) {
    setAsk(null);
    const { error } = await sb().rpc("replace_sessions", { p_dows: [0, 1, 2, 3, 4, 5, 6], p_dates: [], p_rows: t.sessions.map(r => ({ day_of_week: r.day_of_week, ...plainRow(r) })), p_close_dates: [], p_open_dates: [] });
    if (error) onError(error.message); onChanged();
  }
  async function del(t: Template) { const { error } = await sb().from("session_templates").delete().eq("id", t.id); if (error) onError(error.message); onChanged(); }
  return (
    <Card title="Semaines types enregistrées">
      <ul className="flex flex-col gap-2 mb-3">
        {templates.length === 0 && <li className="text-sm text-stone-400">Aucune pour l&apos;instant.</li>}
        {templates.map(t => (
          <li key={t.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1 truncate">{t.name}</span>
            <button className="text-accent-600" onClick={() => setAsk(t)}>Charger</button>
            <button className="text-stone-400 hover:text-red-600" aria-label="Supprimer" onClick={() => del(t)}>×</button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2"><input value={name} onChange={e => setName(e.target.value)} placeholder="Semaine été" className={inputCls} /><Button onClick={save} disabled={!name.trim()}>Enregistrer</Button></div>
      {ask && <Confirm title={`Charger « ${ask.name} » ?`} onClose={() => setAsk(null)}
        body="Ta semaine type sera remplacée par ce modèle. Enregistre-la d'abord si tu veux la retrouver. Les rendez-vous déjà pris ne bougent pas."
        actions={<><Button onClick={() => setAsk(null)}>Annuler</Button><Button variant="primary" onClick={() => apply(ask)}>Charger</Button></>} />}
    </Card>
  );
}

function Horizon({ months, date, today, onSave }: { months: number; date: string | null; today: string; onSave: (p: { booking_horizon_months?: number; booking_horizon_date?: string | null }) => void }) {
  const resolved = useMemo(() => resolveHorizon(months, date, today), [months, date, today]);
  return (
    <Card title="Ouverture des réservations">
      <p className="text-sm text-stone-400 -mt-2 mb-3">Jusqu&apos;où tes client(e)s peuvent réserver à l&apos;avance.</p>
      <Chips value={date ? -1 : months} onChange={m => onSave({ booking_horizon_months: m, booking_horizon_date: null })} options={HORIZONS.map(m => ({ value: m, label: m >= 12 ? `${m / 12} an${m > 12 ? "s" : ""}` : `${m} mois` }))} />
      <label className="flex items-center gap-3 text-sm mt-4"><Toggle checked={!!date} onChange={on => onSave({ booking_horizon_date: on ? resolveHorizon(months, null, today) : null })} /> Jusqu&apos;à une date précise</label>
      {date && <input type="date" min={today} value={date} onChange={e => e.target.value && onSave({ booking_horizon_date: e.target.value })} className={`${inputCls} mt-3`} />}
      <p className="text-xs text-stone-500 mt-3">Réservable jusqu&apos;au {new Date(resolved + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.</p>
    </Card>
  );
}

function LocationEditor({ loc, avails, prestaId, count, onClose, onSaved }: { loc: Partial<Loc>; avails: Avail[]; prestaId: string; count: number; onClose: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState(loc.label ?? ""); const [address, setAddress] = useState(loc.address ?? ""); const [city, setCity] = useState(loc.city ?? "");
  const [err, setErr] = useState(""); const [ask, setAsk] = useState(false);
  async function save() {
    if (!label.trim() || !address.trim()) return setErr("Donne un nom à ce lieu et renseigne son adresse.");
    const row = { label: label.trim(), address: address.trim(), city: city.trim() || null };
    const { error } = loc.id ? await sb().from("presta_locations").update(row).eq("id", loc.id) : await sb().from("presta_locations").insert({ presta_id: prestaId, ...row, position: count });
    if (error) return setErr(error.code === "23505" ? "Tu as déjà un lieu portant ce nom." : error.message);
    onSaved();
  }
  async function del() { const { error } = await sb().from("presta_locations").delete().eq("id", loc.id!); if (error) { setAsk(false); return setErr(error.message); } onSaved(); }
  const used = avails.filter(a => a.location_id === loc.id).map(a => DAY_FULL[a.day_of_week]);
  return (
    <Drawer title={loc.id ? "Modifier le lieu" : "Nouveau lieu"} onClose={onClose}
      footer={<>{loc.id && <Button variant="danger" className="mr-auto" onClick={() => setAsk(true)}>Supprimer</Button>}<Button onClick={onClose}>Annuler</Button><Button variant="primary" onClick={save}>Enregistrer</Button></>}>
      <Field label="Nom du lieu"><input value={label} onChange={e => setLabel(e.target.value)} placeholder="Salon, Domicile…" className={inputCls} /></Field>
      <Field label="Ville ou quartier" hint="Affiché sur ta page"><input value={city} onChange={e => setCity(e.target.value)} placeholder="Paris 15e" className={inputCls} /></Field>
      <Field label="Adresse exacte" hint="Envoyée par email, jamais affichée"><input value={address} onChange={e => setAddress(e.target.value)} placeholder="12 rue …" className={inputCls} /></Field>
      {err && <p className="text-sm text-red-600">{err}</p>}
      {ask && <Confirm title="Supprimer ce lieu ?" onClose={() => setAsk(false)}
        body={`${used.length ? `${used.join(", ")} ${used.length > 1 ? "repasseront" : "repassera"} sur l'adresse de ton profil. ` : ""}Les rendez-vous déjà pris gardent l'adresse communiquée à ta/ton client(e).`}
        actions={<><Button onClick={() => setAsk(false)}>Annuler</Button><Button variant="danger" onClick={del}>Supprimer</Button></>} />}
    </Drawer>
  );
}
