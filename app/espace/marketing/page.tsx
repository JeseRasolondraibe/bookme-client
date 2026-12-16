"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { sb } from "@/lib/espace/client";
import { useEspace } from "@/components/espace/EspaceShell";
import { Toggle } from "@/components/espace/ui";
import { fmtEuros } from "@/lib/espace/data";

// Marketing (email seul), repris de l'app (bookme-fresh/app/(app)/marketing.tsx,
// app/flash-sale.tsx, lib/marketing.ts) : mêmes tables et même Edge Function flash-sale.

type Kind = "rhythm" | "winback";
type Automation = { kind: Kind; enabled: boolean; discount_percent: number | null; inactive_days: number };
type Stats = { revenue: number; bookings: number; flashOffered: number; flashFilled: number; optedIn: number };
type FlashPreview = { date: string; holes: string[]; recipients: number; already: { times: string[]; percent: number } | null };

const DISCOUNTS = [null, 5, 10, 15, 20];
const INACTIVE = [15, 30, 45, 60, 90, 120];
const PERCENTS = [10, 15, 20, 30];

async function loadAutos(id: string): Promise<Record<Kind, Automation>> {
  const { data } = await sb().from("marketing_automations").select("kind, enabled, discount_percent, inactive_days").eq("presta_id", id);
  const by = Object.fromEntries(((data ?? []) as Automation[]).map(a => [a.kind, { ...a, discount_percent: a.discount_percent != null ? Number(a.discount_percent) : null }]));
  return {
    rhythm: by.rhythm ?? { kind: "rhythm", enabled: false, discount_percent: null, inactive_days: 60 },
    winback: by.winback ?? { kind: "winback", enabled: false, discount_percent: 10, inactive_days: 60 },
  };
}
async function loadStats(id: string): Promise<Stats> {
  const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
  const monthWall = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01T00:00:00+00:00`;
  const [b, f, c] = await Promise.all([
    sb().from("bookings").select("price, promo_code, marketing_send_id").eq("presta_id", id).eq("status", "confirmed").not("marketing_send_id", "is", null).gte("booked_at", monthWall),
    sb().from("flash_sales").select("times").eq("presta_id", id).gte("created_at", start.toISOString()),
    sb().from("marketing_contacts").select("email", { count: "exact", head: true }).eq("presta_id", id).not("opted_in_at", "is", null).is("unsubscribed_at", null),
  ]);
  const rows = (b.data ?? []) as { price: number | null; promo_code: string | null }[];
  return {
    revenue: Math.round(rows.reduce((t, r) => t + Number(r.price ?? 0), 0) * 100) / 100,
    bookings: rows.length,
    flashOffered: ((f.data ?? []) as { times: string[] | null }[]).reduce((t, x) => t + (x.times?.length ?? 0), 0),
    flashFilled: rows.filter(r => String(r.promo_code ?? "").startsWith("FLASH-")).length,
    optedIn: c.count ?? 0,
  };
}

const card = "bg-surface border border-stone-200 rounded-2xl";
const section = "text-[13px] font-bold text-stone-400 tracking-wider uppercase mt-3";

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button onClick={onClick} aria-pressed={on} className={`px-3 py-1.5 rounded-full text-sm border ${on ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-600"}`}>{label}</button>;
}

export default function Page() {
  return <Suspense><MarketingPage /></Suspense>;
}

function MarketingPage() {
  const { presta } = useEspace();
  const [autos, setAutos] = useState<Record<Kind, Automation> | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState("");
  const params = useSearchParams();
  const [flash, setFlash] = useState(params.get("flash") === "1");

  const load = useCallback(async () => {
    const [a, s] = await Promise.all([loadAutos(presta.id), loadStats(presta.id).catch(() => null)]);
    setAutos(a); setStats(s);
  }, [presta.id]);
  useEffect(() => { load(); }, [load]);

  async function update(a: Automation) {
    setErr("");
    setAutos(x => x && { ...x, [a.kind]: a });
    const { error } = await sb().from("marketing_automations").upsert({ presta_id: presta.id, ...a }, { onConflict: "presta_id,kind" });
    if (error) { setErr("Impossible d'enregistrer, réessaie."); load(); }
  }

  if (flash) return <Flash onBack={() => { setFlash(false); load(); }} />;

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <div>
        <h1 className="font-head text-3xl font-semibold text-stone-900">Marketing</h1>
        <p className="text-sm text-stone-400 mt-1">Des emails qui ramènent tes client(e)s, envoyés tout seuls.</p>
      </div>

      <p className={section}>Ce mois-ci</p>
      <div className="grid grid-cols-3 gap-2">
        {[[stats ? fmtEuros(stats.revenue) : "—", "CA généré"], [stats ? String(stats.bookings) : "—", "RDV ramenés"], [stats ? `${stats.flashFilled}/${stats.flashOffered}` : "—", "trous remplis"]].map(([v, l]) => (
          <div key={l} className={`${card} p-2.5 text-center`}><p className="font-head text-xl text-stone-900 truncate">{v}</p><p className="text-xs text-stone-400">{l}</p></div>
        ))}
      </div>
      <p className="text-xs text-stone-400">
        {stats ? `${stats.optedIn} client(e)${stats.optedIn > 1 ? "s acceptent" : " accepte"} tes offres. ` : ""}
        Seul(e)s les client(e)s qui ont coché « recevoir les offres » en réservant reçoivent ces emails.
      </p>

      <button onClick={() => setFlash(true)} className={`${card} p-4 flex items-center gap-3 text-left hover:bg-stone-50`}>
        <span className="text-xl" aria-hidden>⚡</span>
        <span className="flex-1"><span className="block font-semibold text-stone-900">Vente flash</span><span className="block text-sm text-stone-400">Remplis les trous de demain avec une remise sur ces créneaux.</span></span>
        <span className="text-stone-400">›</span>
      </button>

      <p className={section}>Parcours automatiques</p>
      {!autos ? <p className="text-sm text-stone-400">Chargement…</p> : <>
        <div className={card}>
          <div className="p-4 flex items-center gap-3">
            <div className="flex-1"><p className="font-semibold text-stone-900">Rappel du rythme</p><p className="text-sm text-stone-400">« Il est temps de refaire » quand le délai fixé sur la prestation est atteint.</p></div>
            <Toggle checked={autos.rhythm.enabled} onChange={v => update({ ...autos.rhythm, enabled: v })} />
          </div>
          {autos.rhythm.enabled && <div className="border-t border-stone-200 p-4 flex flex-col gap-2">
            <p className="text-sm text-stone-500">Remise offerte</p>
            <div className="flex flex-wrap gap-2">{DISCOUNTS.map(d => <Chip key={String(d)} on={autos.rhythm.discount_percent === d} label={d ? `−${d} %` : "Aucune"} onClick={() => update({ ...autos.rhythm, discount_percent: d })} />)}</div>
            <Link href="/espace/prestations" className="text-sm text-accent-700">Régler le rythme dans chaque prestation (« À refaire tous les… »)</Link>
          </div>}
        </div>
        <div className={card}>
          <div className="p-4 flex items-center gap-3">
            <div className="flex-1"><p className="font-semibold text-stone-900">Tu nous manques</p><p className="text-sm text-stone-400">Pour les client(e)s sans visite ni RDV depuis {autos.winback.inactive_days} jours.</p></div>
            <Toggle checked={autos.winback.enabled} onChange={v => update({ ...autos.winback, enabled: v })} />
          </div>
          {autos.winback.enabled && <div className="border-t border-stone-200 p-4 flex flex-col gap-2">
            <p className="text-sm text-stone-500">Sans visite depuis</p>
            <div className="flex flex-wrap gap-2">{INACTIVE.map(d => <Chip key={d} on={autos.winback.inactive_days === d} label={`${d} j`} onClick={() => update({ ...autos.winback, inactive_days: d })} />)}</div>
            <p className="text-sm text-stone-500 mt-1">Remise offerte</p>
            <div className="flex flex-wrap gap-2">{DISCOUNTS.map(d => <Chip key={String(d)} on={autos.winback.discount_percent === d} label={d ? `−${d} %` : "Aucune"} onClick={() => update({ ...autos.winback, discount_percent: d })} />)}</div>
          </div>}
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <p className="text-xs text-stone-400">Envoi chaque matin, un seul email par client(e) et par visite. La remise prend la forme d&apos;un code personnel valable 15 jours, appliqué automatiquement depuis l&apos;email.</p>
      </>}
    </div>
  );
}

function Flash({ onBack }: { onBack: () => void }) {
  const [p, setP] = useState<FlashPreview | null | undefined>(undefined);
  const [times, setTimes] = useState<string[]>([]);
  const [percent, setPercent] = useState(20);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    sb().functions.invoke("flash-sale", { body: { action: "preview" } }).then(({ data, error }) => {
      const r = error ? null : (data as FlashPreview);
      setP(r); if (r) setTimes(r.holes);
    });
  }, []);

  async function send() {
    if (!p || !times.length) return;
    setSending(true); setMsg("");
    const { data, error } = await sb().functions.invoke("flash-sale", { body: { action: "send", date: p.date, times, percent } });
    setSending(false);
    if (error) {
      let m = "Envoi impossible, réessaie.";
      try { m = (await (error as { context?: Response }).context?.json())?.error ?? m; } catch { /* corps illisible */ }
      return setMsg(m);
    }
    const r = data as { sent: number };
    setMsg(`Offre envoyée à ${r.sent} client(e)${r.sent > 1 ? "s" : ""}.`);
    setP(x => x && { ...x, already: { times, percent } });
  }

  const dateLabel = p ? new Date(`${p.date}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "demain";
  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <button onClick={onBack} className="self-start min-h-11 text-[15px] font-semibold text-accent-700">‹ Retour</button>
      <h1 className="font-head text-3xl font-semibold text-stone-900">Vente flash</h1>
      <p className="text-sm text-stone-400">Propose une remise sur tes créneaux libres de {dateLabel}. Le premier qui réserve prend la place.</p>
      {p === undefined ? <p className="text-sm text-stone-400">Chargement…</p>
        : p === null ? <p className="text-sm text-stone-500">Impossible de charger tes créneaux. Réessaie dans un instant.</p>
        : p.already ? <div className={`${card} p-4`}><p className="font-semibold text-stone-900">Déjà envoyée</p><p className="text-sm text-stone-400">−{p.already.percent} % sur {p.already.times.join(" · ")}.</p></div>
        : p.holes.length === 0 ? <div className={`${card} p-4`}><p className="font-semibold text-stone-900">Aucun créneau libre demain</p><p className="text-sm text-stone-400">Ton agenda est plein, bravo !</p></div>
        : <>
          <p className={section}>Créneaux proposés</p>
          <div className="flex flex-wrap gap-2">{p.holes.map(h => <Chip key={h} on={times.includes(h)} label={h} onClick={() => setTimes(t => t.includes(h) ? t.filter(x => x !== h) : [...t, h].sort())} />)}</div>
          <p className={section}>Remise</p>
          <div className="flex flex-wrap gap-2">{PERCENTS.map(v => <Chip key={v} on={percent === v} label={`−${v} %`} onClick={() => setPercent(v)} />)}</div>
          <div className={`${card} p-4 mt-2`}>
            <p className="font-semibold text-stone-900">{p.recipients} client(e){p.recipients > 1 ? "s" : ""} recevront l&apos;offre</p>
            <p className="text-sm text-stone-400">Les plus fidèles d&apos;abord, parmi ceux qui acceptent tes offres et n&apos;ont pas déjà RDV ce jour-là.</p>
          </div>
          <button onClick={send} disabled={sending || !times.length || p.recipients === 0} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold disabled:opacity-50">{sending ? "Envoi…" : "Envoyer l'offre"}</button>
          {p.recipients === 0 && <p className="text-sm text-stone-500">Personne ne peut encore recevoir d&apos;offre : tes client(e)s doivent cocher « recevoir les offres » en réservant.</p>}
        </>}
      {msg && <p className="text-sm text-stone-700">{msg}</p>}
    </div>
  );
}
