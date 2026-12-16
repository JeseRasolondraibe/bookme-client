"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { sb } from "@/lib/espace/client";
import { useEspace } from "@/components/espace/EspaceShell";
import MobileBooking from "@/components/espace/MobileBooking";
import { type Booking, type Client, fmtEuros, isLapsed } from "@/lib/espace/data";

// Fiche client(e) mobile, plein écran, reprise de l'app (bookme-fresh/app/client/[email].tsx) :
// ‹ Client(e)s, nom, « Client(e) depuis le… », étiquettes, 4 chiffres, statut de fidélité,
// Appeler / Écrire, Historique (toucher = fiche du RDV).

type Loyalty = "auto" | "fidele" | "non";
const LOYAL_VISITS = 3;
const wallLabel = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function MobileClient({ c, onClose }: { c: Client; onClose: () => void }) {
  const { presta, bookings, now, reload } = useEspace();
  const email = c.email?.trim().toLowerCase() ?? null;
  const [override, setOverride] = useState<boolean | null>(null);
  const [marketingOk, setMarketingOk] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [rdv, setRdv] = useState<Booking | null>(null);

  useEffect(() => {
    if (!email) return;
    sb().from("presta_clients").select("loyal_override, marketing_ok").eq("email", email).maybeSingle()
      .then(({ data }) => { const d = data as { loyal_override: boolean | null; marketing_ok: boolean | null } | null; setOverride(d?.loyal_override ?? null); setMarketingOk(d?.marketing_ok ?? null); });
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [email]);

  const loyalty: Loyalty = override == null ? "auto" : override ? "fidele" : "non";
  async function changeLoyalty(v: Loyalty) {
    if (!email || v === loyalty) return;
    const prev = override; setErr("");
    setOverride(v === "auto" ? null : v === "fidele");
    const q = sb().from("client_loyalty");
    const { error } = v === "auto"
      ? await q.delete().eq("presta_id", presta.id).eq("email", email)
      : await q.upsert({ presta_id: presta.id, email, loyal: v === "fidele", updated_at: new Date().toISOString() }, { onConflict: "presta_id,email" });
    if (error) { setOverride(prev); setErr("Le statut n'a pas pu être enregistré. Réessaie."); }
  }

  const loyal = override ?? c.visits >= LOYAL_VISITS;
  const tags = [loyal && "Fidèle", c.visits <= 1 && (c.next || c.visits === 1) && "Nouveau(elle)", isLapsed(c, now) && "À relancer"].filter(Boolean) as string[];
  const history = [...c.bookings].sort((a, b) => b.booked_at.localeCompare(a.booked_at));
  const last = history[0];
  const phone = c.phone?.replace(/[^0-9+]/g, "");
  const action = "flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl border border-stone-200 bg-surface text-sm font-semibold text-accent-700";

  return (
    <div className="lg:hidden fixed inset-0 z-40 bg-stone-50 overflow-y-auto" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="px-5 pb-10 flex flex-col gap-1">
        <button onClick={onClose} className="self-start min-h-11 text-[15px] font-semibold text-accent-700">‹ Client(e)s</button>
        <h1 className="font-head text-[28px] tracking-tight text-stone-900 mt-1">{c.name || c.email}</h1>
        <p className="text-sm text-stone-400">Client(e) depuis le {wallLabel(c.first)}</p>

        <div className="flex flex-wrap gap-1.5 my-2.5">
          {tags.map(t => <span key={t} className="bg-accent-50 text-accent-700 rounded-[10px] px-2.5 py-0.5 text-xs font-semibold">{t}</span>)}
          {email && marketingOk !== null && (
            <span className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${marketingOk ? "bg-green-50 text-green-700" : "bg-stone-100 text-stone-400"}`}>{marketingOk ? "Accepte les offres" : "Pas d'offres"}</span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2 mb-3">
          {[[String(c.visits), "visites"], [fmtEuros(c.spent), "dépensés"], [c.avgGapDays ? `${Math.round(c.avgGapDays)} j` : "—", "rythme"], [String(c.cancelled), "annulés"]].map(([v, l]) => (
            <div key={l} className="bg-surface border border-stone-200 rounded-[14px] p-2.5 text-center">
              <p className="text-base font-bold text-stone-900 truncate">{v}</p><p className="text-[11px] text-stone-400 mt-0.5">{l}</p>
            </div>
          ))}
        </div>

        {email && (
          <div className="bg-surface border border-stone-200 rounded-2xl p-3.5 flex flex-col gap-2.5 mb-3">
            <p className="text-[15px] font-bold text-stone-900">Statut de fidélité</p>
            <div role="tablist" className="flex bg-stone-100 rounded-xl p-[3px]">
              {([["auto", "Auto"], ["fidele", "Fidèle"], ["non", "Pas fidèle"]] as const).map(([v, l]) => (
                <button key={v} role="tab" aria-selected={loyalty === v} onClick={() => changeLoyalty(v)}
                  className={`flex-1 py-2 rounded-[10px] text-sm font-semibold ${loyalty === v ? "bg-surface text-accent-700 shadow-sm" : "text-stone-400"}`}>{l}</button>
              ))}
            </div>
            <p className="text-[13px] text-stone-400 leading-snug">
              {loyalty === "auto"
                ? `Fidèle automatiquement à partir de ${LOYAL_VISITS} visites${c.visits >= LOYAL_VISITS ? " (c'est le cas)" : ` (${c.visits} pour l'instant)`}.`
                : "Choisi par toi : le nombre de visites n'est plus pris en compte."}
            </p>
            {err && <p className="text-sm text-red-600">{err}</p>}
          </div>
        )}

        <div className="flex gap-2 mb-4">
          {phone && <a href={`tel:${phone}`} className={action}>Appeler</a>}
          {last && <Link href={`/espace/clientes?rdv=${last.id}`} onClick={onClose} className={action}>Écrire</Link>}
        </div>

        <p className="text-[13px] font-bold text-stone-400 tracking-wider uppercase mb-2">Historique</p>
        <div className="bg-surface border border-stone-200 rounded-2xl px-4 divide-y divide-stone-200">
          {history.map(h => (
            <button key={h.id} onClick={() => setRdv(h)} className="w-full flex items-center gap-3 min-h-[60px] py-2 text-left">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-stone-900 truncate">{h.service_name ?? "Rendez-vous"}</span>
                <span className="block text-[13px] text-stone-400">{wallLabel(new Date(h.booked_at))}{h.status === "cancelled" ? " · annulé" : ""}</span>
              </span>
              <span className="text-sm font-semibold text-stone-900">{h.price != null ? fmtEuros(Number(h.price)) : ""}</span>
            </button>
          ))}
        </div>
      </div>
      {rdv && <MobileBooking b={rdv} all={bookings} now={now} onClose={() => setRdv(null)} onChanged={() => { setRdv(null); reload(); }} />}
    </div>
  );
}
