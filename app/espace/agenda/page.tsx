"use client";
import { useMemo, useState } from "react";
import { Button, Confirm, Field, inputCls } from "@/components/espace/ui";
import { cancel, reschedule, restore, toBookedAt, updateContact } from "@/lib/espace/bookingActions";
import { useEspace } from "@/components/espace/EspaceShell";
import MobileAgenda from "@/components/espace/MobileAgenda";
import MobileBooking from "@/components/espace/MobileBooking";
import { type Booking, DAYS, MONTHS, dayKey, dow, fmtDate, fmtEuros, fmtTime, wall } from "@/lib/espace/data";

// Agenda grand écran. Déplacer (fiche ou glisser-déposer), annuler, réactiver :
// mêmes écritures que l'app, la cliente est prévenue par email (booking-changed).

const HOUR_PX = 56;
const STATUS_STYLE: Record<string, string> = {
  confirmed: "bg-accent-50 border-accent-500 text-stone-900",
  pending: "bg-amber-50 border-amber-400 text-amber-900",
  cancelled: "bg-stone-100 border-stone-300 text-stone-400 line-through",
};

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const startOfWeek = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return addDays(x, -dow(x)); };

export default function AgendaPage() {
  const { bookings, now, reload } = useEspace();
  const [drop, setDrop] = useState<{ b: Booking; iso: string } | null>(null);
  const [dropErr, setDropErr] = useState("");
  const [view, setView] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(() => now);
  const [showCancelled, setShowCancelled] = useState(false);
  const [open, setOpen] = useState<Booking | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, Booking[]>();
    for (const b of bookings) {
      if (!showCancelled && b.status === "cancelled") continue;
      const k = dayKey(wall(b)); (m.get(k) ?? m.set(k, []).get(k)!).push(b);
    }
    return m;
  }, [bookings, showCancelled]);

  const weekStart = startOfWeek(anchor);
  const monthStart = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));

  function move(n: number) {
    setAnchor(a => view === "week" ? addDays(a, 7 * n) : new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + n, 1)));
  }

  const title = view === "week"
    ? `${fmtDate(weekStart, { day: "numeric", month: "short" })} – ${fmtDate(addDays(weekStart, 6), { day: "numeric", month: "short", year: "numeric" })}`
    : `${MONTHS[monthStart.getUTCMonth()]} ${monthStart.getUTCFullYear()}`;

  return (
    <>
    <div className="lg:hidden"><MobileAgenda onOpen={setOpen} /></div>
    <div className="hidden lg:flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-head text-3xl font-semibold text-stone-900 mr-2">Agenda</h1>
        <div className="flex items-center gap-1">
          <button onClick={() => move(-1)} className="w-9 h-9 rounded-lg border border-stone-200 bg-surface hover:bg-stone-100">‹</button>
          <button onClick={() => setAnchor(now)} className="px-3 h-9 rounded-lg border border-stone-200 bg-surface hover:bg-stone-100 text-sm">Aujourd&apos;hui</button>
          <button onClick={() => move(1)} className="w-9 h-9 rounded-lg border border-stone-200 bg-surface hover:bg-stone-100">›</button>
        </div>
        <p className="text-stone-700 font-medium first-letter:uppercase">{title}</p>
        <label className="ml-auto flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={showCancelled} onChange={e => setShowCancelled(e.target.checked)} /> Annulés
        </label>
        <div className="flex bg-surface border border-stone-200 rounded-xl p-1">
          {(["week", "month"] as const).map(v => (
            <button key={v} onClick={() => setView(v)} className={`px-3 py-1 rounded-lg text-sm ${view === v ? "bg-accent-600 text-on-accent" : "text-stone-600"}`}>
              {v === "week" ? "Semaine" : "Mois"}
            </button>
          ))}
        </div>
      </div>

      {view === "week" ? <Week start={weekStart} byDay={byDay} now={now} onOpen={setOpen} onDrop={(b, iso) => { setDropErr(""); setDrop({ b, iso }); }} />
        : <Month start={monthStart} byDay={byDay} now={now} onPick={d => { setAnchor(d); setView("week"); }} />}

      <p className="text-xs text-stone-400">Glisse un RDV pour le déplacer, ou clique dessus pour le modifier. Le/la client(e) est prévenu(e) par email à chaque changement.</p>
    </div>
      {open && <MobileBooking b={open} all={bookings} now={now} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} />}
      {open && <div className="hidden lg:block"><Detail b={open} all={bookings} now={now} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} /></div>}
      {drop && (
        <Confirm title="Déplacer ce rendez-vous ?" onClose={() => setDrop(null)}
          body={<>
            {drop.b.client_name} · {drop.b.service_name}<br />
            <span className="line-through text-stone-400">{fmtDate(wall(drop.b), { weekday: "long", day: "numeric", month: "long" })} à {fmtTime(wall(drop.b))}</span><br />
            → <strong>{fmtDate(new Date(drop.iso), { weekday: "long", day: "numeric", month: "long" })} à {fmtTime(new Date(drop.iso))}</strong>
            <p className="mt-2">Le/la client(e) recevra un email avec le nouvel horaire.</p>
            {dropErr && <p className="text-red-600 mt-2">{dropErr}</p>}
          </>}
          actions={<><Button onClick={() => setDrop(null)}>Annuler</Button><Button variant="primary" onClick={async () => {
            const e = await reschedule(drop.b, bookings, drop.iso);
            if (e) return setDropErr(e);
            setDrop(null); reload();
          }}>Déplacer</Button></>} />
      )}
    </>
  );
}

function Week({ start, byDay, now, onOpen, onDrop }: { start: Date; byDay: Map<string, Booking[]>; now: Date; onOpen: (b: Booking) => void; onDrop: (b: Booking, iso: string) => void }) {
  const [dragging, setDragging] = useState<Booking | null>(null);
  const [ghost, setGhost] = useState<{ day: string; min: number } | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const list = days.flatMap(d => byDay.get(dayKey(d)) ?? []);
  const hs = list.map(b => wall(b).getUTCHours());
  const he = list.map(b => Math.ceil((wall(b).getUTCHours() * 60 + wall(b).getUTCMinutes() + (b.duration_min ?? 60)) / 60));
  const from = Math.min(8, ...hs), to = Math.max(20, ...he);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const today = dayKey(now);
  const total = list.filter(b => b.status === "confirmed").reduce((s, b) => s + Number(b.price ?? 0), 0);

  return (
    <div className="bg-surface border border-stone-200 rounded-2xl overflow-x-auto">
      <div className="min-w-[800px]">
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-stone-200 sticky top-0 bg-surface">
          <div className="text-[10px] text-stone-400 p-2">{fmtEuros(total)}</div>
          {days.map((d, i) => {
            const k = dayKey(d), n = (byDay.get(k) ?? []).filter(b => b.status === "confirmed").length;
            return <div key={k} className={`p-2 text-center border-l border-stone-100 ${k === today ? "text-accent-700" : "text-stone-700"}`}>
              <p className="text-xs">{DAYS[i]}</p>
              <p className={`text-lg font-semibold ${k === today ? "bg-accent-600 text-on-accent rounded-full w-8 h-8 mx-auto leading-8" : ""}`}>{d.getUTCDate()}</p>
              <p className="text-[10px] text-stone-400">{n ? `${n} RDV` : " "}</p>
            </div>;
          })}
        </div>
        <div className="grid grid-cols-[56px_repeat(7,1fr)] relative">
          <div>{hours.map(h => <div key={h} style={{ height: HOUR_PX }} className="text-[10px] text-stone-400 text-right pr-2 -mt-1.5">{h}:00</div>)}</div>
          {days.map(d => {
            const k = dayKey(d);
            return (
              <div key={k} className="relative border-l border-stone-100"
                onDragOver={e => {
                  if (!dragging) return;
                  e.preventDefault();
                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                  const min = Math.max(0, Math.round((from * 60 + (y / HOUR_PX) * 60) / 15) * 15);
                  if (ghost?.day !== k || ghost.min !== min) setGhost({ day: k, min });
                }}
                onDragLeave={() => setGhost(g => (g?.day === k ? null : g))}
                onDrop={e => {
                  e.preventDefault();
                  if (dragging && ghost) {
                    const iso = toBookedAt(k, `${String(Math.floor(ghost.min / 60)).padStart(2, "0")}:${String(ghost.min % 60).padStart(2, "0")}`);
                    if (new Date(iso).getTime() !== wall(dragging).getTime()) onDrop(dragging, iso);
                  }
                  setDragging(null); setGhost(null);
                }}>
                {ghost?.day === k && dragging && (
                  <div className="absolute left-1 right-1 rounded-md border-2 border-dashed border-accent-500 bg-accent-50/60 z-10 pointer-events-none text-[11px] px-1.5 font-semibold text-accent-700"
                    style={{ top: (ghost.min - from * 60) / 60 * HOUR_PX, height: Math.max(22, (dragging.duration_min ?? 60) / 60 * HOUR_PX - 2) }}>
                    {String(Math.floor(ghost.min / 60)).padStart(2, "0")}:{String(ghost.min % 60).padStart(2, "0")}
                  </div>
                )}
                {hours.map(h => <div key={h} style={{ height: HOUR_PX }} className="border-t border-stone-100" />)}
                {k === today && (() => {
                  const top = ((now.getUTCHours() - from) * 60 + now.getUTCMinutes()) / 60 * HOUR_PX;
                  return top >= 0 && <div className="absolute left-0 right-0 h-0.5 bg-red-500 z-10" style={{ top }} />;
                })()}
                {(byDay.get(k) ?? []).map(b => {
                  const s = wall(b), top = ((s.getUTCHours() - from) * 60 + s.getUTCMinutes()) / 60 * HOUR_PX;
                  const h = Math.max(22, (b.duration_min ?? 60) / 60 * HOUR_PX - 2);
                  return (
                    <button key={b.id} onClick={() => onOpen(b)} style={{ top, height: h }}
                      draggable={b.status === "confirmed" && s > now}
                      onDragStart={e => { e.dataTransfer.effectAllowed = "move"; setDragging(b); }}
                      onDragEnd={() => { setDragging(null); setGhost(null); }}
                      className={`absolute left-1 right-1 border-l-4 rounded-md cursor-grab active:cursor-grabbing ${dragging?.id === b.id ? "opacity-40" : ""} px-1.5 py-0.5 text-left text-[11px] leading-tight overflow-hidden hover:shadow ${STATUS_STYLE[b.status] ?? STATUS_STYLE.confirmed}`}>
                      <span className="font-semibold">{fmtTime(s)}</span> {b.client_name}
                      <span className="block opacity-75 truncate">{b.service_name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Month({ start, byDay, now, onPick }: { start: Date; byDay: Map<string, Booking[]>; now: Date; onPick: (d: Date) => void }) {
  const gridStart = startOfWeek(start);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const today = dayKey(now);
  return (
    <div className="bg-surface border border-stone-200 rounded-2xl overflow-hidden">
      <div className="grid grid-cols-7 border-b border-stone-200 text-xs text-stone-500">
        {DAYS.map(d => <div key={d} className="p-2 text-center">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map(d => {
          const k = dayKey(d), list = byDay.get(k) ?? [];
          const conf = list.filter(b => b.status === "confirmed");
          const ca = conf.reduce((s, b) => s + Number(b.price ?? 0), 0);
          const out = d.getUTCMonth() !== start.getUTCMonth();
          return (
            <button key={k} onClick={() => onPick(d)} className={`min-h-28 border-b border-r border-stone-100 p-2 text-left hover:bg-stone-50 ${out ? "bg-stone-50/60 text-stone-300" : ""}`}>
              <div className="flex justify-between items-center">
                <span className={`text-sm ${k === today ? "bg-accent-600 text-on-accent rounded-full w-6 h-6 flex items-center justify-center" : "text-stone-700"}`}>{d.getUTCDate()}</span>
                {ca > 0 && <span className="text-[10px] text-stone-400 tabular-nums">{fmtEuros(ca)}</span>}
              </div>
              <ul className="mt-1 flex flex-col gap-0.5">
                {list.slice(0, 3).map(b => (
                  <li key={b.id} className={`text-[11px] truncate ${b.status === "cancelled" ? "text-stone-300 line-through" : "text-stone-700"}`}>
                    {fmtTime(wall(b))} {b.client_name}
                  </li>
                ))}
                {list.length > 3 && <li className="text-[11px] text-accent-600">+{list.length - 3} autres</li>}
              </ul>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Detail({ b, all, now, onClose, onChanged }: { b: Booking; all: Booking[]; now: Date; onClose: () => void; onChanged: () => void }) {
  const s = wall(b);
  const STATUS: Record<string, string> = { confirmed: "Confirmé", cancelled: "Annulé", pending: "En attente de paiement" };
  const DEP: Record<string, string> = { paid: "payé", refunded: "remboursé", kept: "gardé", pending: "en attente", expired: "expiré" };
  const future = s > now;
  const paidDeposit = b.deposit_status === "paid" && Number(b.deposit_amount) > 0;
  const [mode, setMode] = useState<"view" | "move" | "edit" | "cancel">("view");
  const [date, setDate] = useState(b.booked_at.slice(0, 10));
  const [time, setTime] = useState(fmtTime(s));
  const [name, setName] = useState(b.client_name ?? ""); const [phone, setPhone] = useState(b.client_phone ?? ""); const [email, setEmail] = useState(b.client_email ?? "");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const run = async (f: () => Promise<string | null>) => { setBusy(true); setErr(""); const e = await f(); setBusy(false); if (e) setErr(e); else onChanged(); };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-surface rounded-2xl p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between">
          <span className={`text-xs rounded-full px-2 py-0.5 ${b.status === "cancelled" ? "bg-stone-100 text-stone-500" : b.status === "pending" ? "bg-amber-50 text-amber-800" : "bg-accent-50 text-accent-700"}`}>{STATUS[b.status] ?? b.status}</span>
          <button onClick={onClose} aria-label="Fermer" className="text-stone-400 text-xl leading-none">×</button>
        </div>
        <h2 className="font-head text-xl font-semibold text-stone-900 mt-2">{b.client_name}</h2>
        <p className="text-sm text-stone-600 first-letter:uppercase">{fmtDate(s, { weekday: "long", day: "numeric", month: "long" })} · {fmtTime(s)} · {b.duration_min ?? "?"} min</p>

        {mode === "view" && <dl className="mt-4 text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-stone-500">Prestation</dt><dd>{b.service_name}</dd>
          <dt className="text-stone-500">Prix</dt><dd>{b.price != null ? fmtEuros(Number(b.price)) : "—"}</dd>
          {b.deposit_amount ? <><dt className="text-stone-500">Acompte</dt><dd>{fmtEuros(Number(b.deposit_amount))} {DEP[b.deposit_status ?? ""] ?? ""}</dd></> : null}
          {b.location_label && <><dt className="text-stone-500">Lieu</dt><dd>{b.location_label}</dd></>}
          {b.client_phone && <><dt className="text-stone-500">Téléphone</dt><dd><a className="text-accent-600" href={`tel:${b.client_phone.replace(/\s/g, "")}`}>{b.client_phone}</a></dd></>}
          {b.client_email && <><dt className="text-stone-500">Email</dt><dd className="truncate"><a className="text-accent-600" href={`mailto:${b.client_email}`}>{b.client_email}</a></dd></>}
        </dl>}

        {mode === "move" && <div className="mt-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputCls} /></Field>
            <Field label="Heure"><input type="time" step={300} value={time} onChange={e => setTime(e.target.value)} className={inputCls} /></Field>
          </div>
          <p className="text-xs text-stone-500">Le/la client(e) recevra un email avec le nouvel horaire. Tu peux choisir un horaire hors de tes dispos (arrangement avec lui/elle).</p>
        </div>}

        {mode === "edit" && <div className="mt-4 flex flex-col gap-3">
          <Field label="Nom"><input value={name} onChange={e => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="Téléphone"><input value={phone} onChange={e => setPhone(e.target.value)} className={inputCls} /></Field>
          <Field label="Email"><input type="email" value={email} onChange={e => setEmail(e.target.value)} className={inputCls} /></Field>
        </div>}

        {mode === "cancel" && <p className="mt-4 text-sm text-stone-600">
          {paidDeposit ? <>{b.client_name} a payé un acompte de {fmtEuros(Number(b.deposit_amount))}. Tu le rembourses ?</> : <>{b.client_name} sera prévenue par email.</>}
        </p>}

        {err && <p className="text-sm text-red-600 mt-3">{err}</p>}

        <div className="flex flex-wrap gap-2 justify-end mt-6">
          {mode === "view" && <>
            <Button variant="ghost" className="mr-auto" onClick={() => setMode("edit")}>Coordonnées</Button>
            {b.status === "cancelled"
              ? future && <Button variant="primary" disabled={busy} onClick={() => run(() => restore(b, all))}>Réactiver le RDV</Button>
              : future && b.status === "confirmed" && <><Button variant="danger" onClick={() => setMode("cancel")}>Annuler</Button><Button variant="primary" onClick={() => setMode("move")}>Déplacer</Button></>}
          </>}
          {mode === "move" && <><Button onClick={() => setMode("view")}>Retour</Button><Button variant="primary" disabled={busy || !date || !time} onClick={() => run(() => reschedule(b, all, toBookedAt(date, time)))}>Déplacer</Button></>}
          {mode === "edit" && <><Button onClick={() => setMode("view")}>Retour</Button><Button variant="primary" disabled={busy || !name.trim()} onClick={() => run(() => updateContact(b, name, phone, email))}>Enregistrer</Button></>}
          {mode === "cancel" && <>
            <Button onClick={() => setMode("view")}>Garder le RDV</Button>
            {paidDeposit ? <>
              <Button variant="danger" disabled={busy} onClick={() => run(() => cancel(b, false))}>Annuler sans rembourser</Button>
              <Button variant="primary" disabled={busy} onClick={() => run(() => cancel(b, true))}>Annuler et rembourser</Button>
            </> : <Button variant="danger" disabled={busy} onClick={() => run(() => cancel(b, null))}>Annuler le RDV</Button>}
          </>}
        </div>
      </div>
    </div>
  );
}
