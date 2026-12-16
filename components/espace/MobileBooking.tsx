"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { sb } from "@/lib/espace/client";
import { cancel, reschedule, restore, toBookedAt, updateContact } from "@/lib/espace/bookingActions";
import { type Booking, fmtEuros, fmtTime, wall } from "@/lib/espace/data";

// Fiche RDV mobile, plein écran, reprise de l'app (bookme-fresh/app/booking/[id].tsx) :
// en-tête « Détail du rendez-vous » avec ×, statut, carte client(e), date (toucher = Déplacer),
// prestation, options, ajustements, acompte, lieu, Coordonnées, Notes, puis Annuler · Coordonnées · Déplacer.

type Extra = { options: { name: string; price: number }[] | null; price_adjustments: { name: string; amount: number }[] | null; location_address: string | null };
const DEP: Record<string, string> = { paid: "payé", refunded: "remboursé", kept: "conservé", pending: "en attente de paiement" };

function Ico({ d }: { d: string }) {
  return <svg viewBox="0 0 512 512" className="w-[18px] h-[18px] shrink-0 text-accent-700" fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
const I = {
  cal: "M96 80h320a48 48 0 0148 48v288a48 48 0 01-48 48H96a48 48 0 01-48-48V128a48 48 0 0148-48zM128 48v32M384 48v32M464 160H48",
  tag: "M435.25 48h-122.9a14.46 14.46 0 00-10.2 4.2L56.45 297.9a28.85 28.85 0 000 40.7l117 117a28.85 28.85 0 0040.7 0L459.75 210a14.46 14.46 0 004.2-10.2v-123a28.66 28.66 0 00-28.7-28.8zM384 128h.01",
  plus: "M256 48a208 208 0 100 416 208 208 0 000-416zM256 176v160M336 256H176",
  card: "M48 96h416a32 32 0 0132 32v256a32 32 0 01-32 32H48a32 32 0 01-32-32V128a32 32 0 0132-32zM16 192h480",
  loc: "M256 48c-79.5 0-144 61.39-144 137 0 87 96 224.87 131.25 272.49a15.77 15.77 0 0025.5 0C304 409.89 400 272.07 400 185c0-75.61-64.5-137-144-137zM256 160a48 48 0 100 96 48 48 0 000-96z",
  call: "M451 374c-15.88-16-54.34-39.35-73-48.76-24.3-12.24-26.3-13.24-45.4.95-12.74 9.47-21.21 17.93-36.12 14.75s-47.31-21.11-75.68-49.39-47.34-61.62-50.53-76.48 5.41-23.23 14.79-36c13.22-18 12.22-21 .92-45.3-8.81-18.9-32.84-57-48.9-72.8C119.9 44 119.9 47 108.83 51.6A160.15 160.15 0 0083 65.37C67 76 58.12 84.83 51.91 98.1s-9 44.38 23.07 102.64 54.57 88.05 101.14 134.49S258.5 406.64 310.85 436c64.76 36.27 89.6 29.2 102.91 23s22.18-15 32.83-31a159.09 159.09 0 0013.8-25.8C465 391.17 468 391.17 451 374z",
  mail: "M64 112h384a48 48 0 0148 48v192a48 48 0 01-48 48H64a48 48 0 01-48-48V160a48 48 0 0148-48zM112 160l144 112 144-112",
  chat: "M87.48 380c1.19-4.38-1.44-10.47-3.95-14.86a44.86 44.86 0 00-2.54-3.8 199.81 199.81 0 01-33-110C47.65 139.09 140.73 48 255.83 48 356.21 48 440 117.54 459.58 209.85a199 199 0 014.42 41.64c0 112.41-89.49 204.93-204.59 204.93-18.3 0-43-4.6-56.47-8.37s-26.92-8.77-30.39-10.11a31.09 31.09 0 00-11.12-2.07 30.71 30.71 0 00-12.09 2.43l-67.83 24.48a16 16 0 01-4.67 1.22 9.6 9.6 0 01-9.57-9.74 15.85 15.85 0 01.6-3.29z",
};

export default function MobileBooking({ b, all, now, onClose, onChanged }: { b: Booking; all: Booking[]; now: Date; onClose: () => void; onChanged: () => void }) {
  const s = wall(b);
  const future = s > now;
  const [extra, setExtra] = useState<Extra | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "move" | "cancel">("view");
  const [name, setName] = useState(b.client_name ?? ""); const [phone, setPhone] = useState(b.client_phone ?? ""); const [email, setEmail] = useState(b.client_email ?? "");
  const [date, setDate] = useState(b.booked_at.slice(0, 10)); const [time, setTime] = useState(fmtTime(s));
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");

  useEffect(() => {
    // Colonnes lues à part : si l'une manque, la fiche s'affiche quand même.
    sb().from("bookings").select("options, price_adjustments, location_address").eq("id", b.id).maybeSingle()
      .then(({ data }) => setExtra((data as Extra | null) ?? { options: null, price_adjustments: null, location_address: null }));
    try { setNotes(localStorage.getItem(`booking_notes:${b.id}`) ?? ""); } catch { /* stockage indisponible */ }
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [b.id]);

  const run = async (f: () => Promise<string | null>) => { setBusy(true); setErr(""); const e = await f(); setBusy(false); if (e) setErr(e); else onChanged(); };
  const paidDeposit = b.deposit_status === "paid" && Number(b.deposit_amount) > 0;
  const dateLabel = (() => { const d = s.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); return `${d.charAt(0).toUpperCase()}${d.slice(1)} à ${fmtTime(s)}`; })();
  const status = b.status === "confirmed" ? ["Confirmé", "bg-green-50 text-green-700"] : b.status === "cancelled" ? ["Annulé", "bg-stone-100 text-stone-500"] : ["En attente", "bg-amber-50 text-amber-700"];
  const card = "bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-200";
  const row = "flex items-center gap-3 px-4 min-h-[52px] py-2 text-[15px] text-stone-900";
  const section = "text-[13px] font-bold text-stone-400 tracking-wider uppercase px-1 mt-2";
  const input = "w-full border border-stone-200 rounded-xl px-3.5 py-3 text-[15px] bg-surface focus:outline-none focus:border-accent-500";
  const opts = (extra?.options ?? []).filter(o => o?.name);
  const adj = extra?.price_adjustments ?? [];

  return (
    <div className="lg:hidden fixed inset-0 z-50 bg-stone-50 flex flex-col" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="flex items-center justify-between px-3 h-14 border-b border-stone-200">
        <button onClick={onClose} aria-label="Fermer" className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-stone-400 text-2xl leading-none">×</button>
        <p className="text-[17px] font-semibold text-stone-900">Détail du rendez-vous</p>
        <span className="w-[34px]" />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        <span className={`self-center rounded-full px-3 py-1 text-xs font-semibold ${status[1]}`}>{status[0]}</span>
        <div className="flex flex-col items-center gap-1 py-2">
          <span className="w-16 h-16 rounded-full bg-accent-50 text-accent-700 flex items-center justify-center text-xl font-semibold">{(b.client_name ?? "?").slice(0, 2).toUpperCase()}</span>
          {mode === "edit"
            ? <input value={name} onChange={e => setName(e.target.value)} placeholder="Nom du client" className={`${input} text-center mt-2`} />
            : <p className="font-head text-2xl text-stone-900 text-center">{b.client_name}</p>}
          <p className="text-sm text-stone-400">{b.service_name}</p>
        </div>

        {mode === "move" ? (
          <div className="bg-surface border border-stone-200 rounded-2xl p-4 flex flex-col gap-3">
            <p className="font-semibold text-stone-900">Déplacer le rendez-vous</p>
            <div className="grid grid-cols-2 gap-3">
              <input type="date" value={date} onChange={e => setDate(e.target.value)} className={input} />
              <input type="time" step={300} value={time} onChange={e => setTime(e.target.value)} className={input} />
            </div>
            <p className="text-xs text-stone-400">Le/la client(e) recevra un email avec le nouvel horaire.</p>
          </div>
        ) : (
          <div className={card}>
            <button onClick={() => future && b.status !== "cancelled" && setMode("move")} className={`${row} w-full text-left`} disabled={!future || b.status === "cancelled"}>
              <Ico d={I.cal} /><span className="flex-1">{dateLabel}</span>
              {future && b.status !== "cancelled" && <span className="text-sm font-semibold text-accent-700">Déplacer ›</span>}
            </button>
            <div className={row}><Ico d={I.tag} /><span>{b.service_name} · {b.duration_min ?? 60} min{b.price != null ? ` · ${fmtEuros(Number(b.price))}` : ""}</span></div>
            {opts.length > 0 && <div className={row}><Ico d={I.plus} /><span>{opts.map(o => o.price > 0 ? `${o.name} (+ ${fmtEuros(o.price)})` : o.name).join(", ")}</span></div>}
            {adj.length > 0 && <div className={row}><Ico d={I.tag} /><span>{adj.map(a => `${a.name} (${a.amount > 0 ? "+" : "−"} ${fmtEuros(Math.abs(a.amount))})`).join(", ")}</span></div>}
            {Number(b.deposit_amount) > 0 && DEP[b.deposit_status ?? ""] && <div className={row}><Ico d={I.card} /><span>Acompte {fmtEuros(Number(b.deposit_amount))} · {DEP[b.deposit_status!]}</span></div>}
            {extra?.location_address && (
              <a href={`https://maps.apple.com/?q=${encodeURIComponent(extra.location_address)}`} target="_blank" className={row}>
                <Ico d={I.loc} /><span>{b.location_label ? `${b.location_label} · ` : ""}{extra.location_address}</span>
              </a>
            )}
          </div>
        )}

        <p className={section}>Coordonnées</p>
        {mode === "edit" ? (
          <div className="bg-surface border border-stone-200 rounded-2xl p-4 flex flex-col gap-3">
            <label className="text-xs text-stone-500">Téléphone<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="06 12 34 56 78" className={`${input} mt-1`} /></label>
            <label className="text-xs text-stone-500">Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="client@email.com" className={`${input} mt-1`} /></label>
          </div>
        ) : (
          <div className={card}>
            {b.client_phone ? <a href={`tel:${b.client_phone.replace(/\s/g, "")}`} className={row}><Ico d={I.call} /><span className="text-accent-700">{b.client_phone}</span></a>
              : <div className={row}><Ico d={I.call} /><span className="text-stone-400">Non renseigné</span></div>}
            {b.client_email ? <a href={`mailto:${b.client_email}`} className={row}><Ico d={I.mail} /><span className="text-accent-700 truncate">{b.client_email}</span></a>
              : <div className={row}><Ico d={I.mail} /><span className="text-stone-400">Non renseigné</span></div>}
            <Link href={`/espace/clientes?rdv=${b.id}`} className={row}><Ico d={I.chat} /><span className="text-accent-700">Messages</span></Link>
          </div>
        )}

        <p className={section}>Notes</p>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4}
          onBlur={() => { try { localStorage.setItem(`booking_notes:${b.id}`, notes); } catch { /* idem */ } }}
          placeholder="Ajouter une note privée sur ce rendez-vous..." className={`${input} bg-surface`} />
        <p className="text-[11px] text-stone-400 px-1 -mt-1">Comme dans l&apos;app, la note reste sur cet appareil.</p>

        {mode === "cancel" && (
          <div className="bg-surface border border-stone-200 rounded-2xl p-4 text-sm text-stone-700">
            {paidDeposit ? <>{b.client_name} a payé un acompte de {fmtEuros(Number(b.deposit_amount))}. Tu le rembourses ?</> : <>Annuler ce RDV ? {b.client_name} sera notifié(e).</>}
          </div>
        )}
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>

      <div className="border-t border-stone-200 bg-surface px-4 pt-3 flex flex-col gap-2" style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 12px)" }}>
        {mode === "view" && (b.status === "cancelled"
          ? (future ? <button disabled={busy} onClick={() => run(() => restore(b, all))} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold">Réactiver le RDV</button>
            : <button onClick={onClose} className="min-h-12 rounded-xl bg-stone-100 text-stone-700 font-semibold">Fermer</button>)
          : (
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => setMode("cancel")} disabled={!future} className="min-h-12 rounded-xl bg-red-50 text-red-600 font-semibold disabled:opacity-40">Annuler</button>
            <button onClick={() => setMode("edit")} className="min-h-12 rounded-xl bg-stone-100 text-stone-900 font-semibold">Coordonnées</button>
            <button onClick={() => setMode("move")} disabled={!future} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-semibold disabled:opacity-40">Déplacer</button>
          </div>
        ))}
        {mode === "edit" && <>
          <button disabled={busy || !name.trim()} onClick={() => run(() => updateContact(b, name, phone, email))} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold disabled:opacity-50">{busy ? "Enregistrement..." : "Enregistrer"}</button>
          <button onClick={() => setMode("view")} className="min-h-11 text-sm font-semibold text-stone-500">Annuler la modification</button>
        </>}
        {mode === "move" && <>
          <button disabled={busy || !date || !time} onClick={() => run(() => reschedule(b, all, toBookedAt(date, time)))} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold disabled:opacity-50">Confirmer le déplacement</button>
          <button onClick={() => setMode("view")} className="min-h-11 text-sm font-semibold text-stone-500">Retour</button>
        </>}
        {mode === "cancel" && <>
          {paidDeposit ? <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => run(() => cancel(b, false))} className="min-h-12 rounded-xl bg-red-50 text-red-600 font-semibold">Sans rembourser</button>
            <button disabled={busy} onClick={() => run(() => cancel(b, true))} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-semibold">Rembourser</button>
          </div> : <button disabled={busy} onClick={() => run(() => cancel(b, null))} className="min-h-12 rounded-xl bg-red-600 text-white font-bold">Confirmer l&apos;annulation</button>}
          <button onClick={() => setMode("view")} className="min-h-11 text-sm font-semibold text-stone-500">Garder le RDV</button>
        </>}
      </div>
    </div>
  );
}
