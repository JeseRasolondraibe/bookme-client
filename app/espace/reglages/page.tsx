"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, useEspace } from "@/components/espace/EspaceShell";
import { Button, Chips, Confirm, Field, Toggle, inputCls, resizeImage } from "@/components/espace/ui";
import { sb } from "@/lib/espace/client";
import { WEB_THEMES } from "@/lib/themes";
import { parisNow } from "@/lib/espace/data";
import { FollowUpQuestions, PaymentMethods, PriceRules, SmsReminders } from "@/components/espace/ProfileExtras";

// Profil : mêmes écritures que l'app (profile.tsx, appearance.tsx, deposits.tsx, calendar-sync.tsx, account.tsx).

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://flrtdhzcimbkbcgczmea.supabase.co";
const THEME_LABELS: Record<string, string> = { epure: "Épuré", doux: "Doux", nuit: "Nuit", sauge: "Sauge", terracotta: "Terracotta", lilas: "Lilas", ornoir: "Or noir", ocean: "Océan" };
const REFUND = [0, 24, 48, 72, 168];
const refundLabel = (h: number) => h === 0 ? "Jusqu'au RDV" : h === 168 ? "7 jours avant" : `${h} h avant`;
const LOYAL: { value: number | null; label: string }[] = [{ value: null, label: "Comme les autres" }, { value: 0, label: "Aucun" }, { value: 10, label: "10 %" }, { value: 20, label: "20 %" }, { value: 30, label: "30 %" }];

type Profile = { name: string; bio: string; phone: string; address: string; city: string; instagram: string; tiktok: string; website: string; other_link: string };

// Ordre identique à l'écran Profil de l'app (bookme-fresh/app/(app)/profile.tsx) :
// Mon lien › Mes infos › Réseaux › Enregistrer › Réglages › Compte.
type Sub = null | "acomptes" | "paiement" | "regles" | "questions" | "notifications" | "agenda" | "sms" | "apparence" | "compte";
const ROW = "w-full flex items-center gap-3 px-4 min-h-[52px] text-left text-[15px] text-stone-900 hover:bg-stone-50 active:bg-stone-50";
const SECTION = "text-[13px] font-bold text-stone-400 tracking-wider uppercase mt-2 -mb-3";

function Row({ icon, label, value, onClick, href, danger }: { icon: string; label: string; value?: string; onClick?: () => void; href?: string; danger?: boolean }) {
  const inner = <>
    <svg viewBox="0 0 512 512" className={`w-5 h-5 shrink-0 ${danger ? "text-red-600" : "text-stone-400"}`} fill="none" stroke="currentColor" strokeWidth={32} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
    <span className={`flex-1 ${danger ? "text-red-600" : ""}`}>{label}</span>
    {value && <span className="text-sm text-stone-400">{value}</span>}
    {!danger && <span className="text-stone-400">›</span>}
  </>;
  return href ? <Link href={href} className={ROW}>{inner}</Link> : <button onClick={onClick} className={ROW}>{inner}</button>;
}

const IC = {
  location: "M256 48c-79.5 0-144 61.39-144 137 0 87 96 224.87 131.25 272.49a15.77 15.77 0 0025.5 0C304 409.89 400 272.07 400 185c0-75.61-64.5-137-144-137zM256 160a48 48 0 100 96 48 48 0 000-96z",
  card: "M48 96h416a32 32 0 0132 32v256a32 32 0 01-32 32H48a32 32 0 01-32-32V128a32 32 0 0132-32zM16 192h480M96 302h80v20H96z",
  calendar: "M96 80h320a48 48 0 0148 48v288a48 48 0 01-48 48H96a48 48 0 01-48-48V128a48 48 0 0148-48zM128 48v32M384 48v32M464 160H48",
  palette: "M430.11 347.9c-6.6-6.1-16.3-7.6-24.6-9-11.5-1.9-15.9-4-22.6-10-14.3-12.7-14.3-31.1 0-43.8l30.3-26.9c46.4-41 46.4-108.2 0-149.2-34.2-30.1-80.1-45-127.8-45-55.7 0-113.9 20.3-158.8 60.1-83.5 73.8-83.5 194.7 0 268.5 41.5 36.7 97.5 55 152.9 55.4h1.7c55.4 0 110-17.9 148.8-52.4 14.4-12.7 11.99-36.6.1-47.7zM144 208a32 32 0 100 64 32 32 0 000-64zM192 128a32 32 0 100 64 32 32 0 000-64zM288 112a32 32 0 100 64 32 32 0 000-64zM352 192a32 32 0 100 64 32 32 0 000-64z",
  wallet: "M366.05 146V96a41.84 41.84 0 00-52.39-40.39L97.13 120A47.62 47.62 0 0064 165.71V208M48 160h352a32 32 0 0132 32v224a32 32 0 01-32 32H48a32 32 0 01-32-32V192a32 32 0 0132-32zM368 320a32 32 0 100-64 32 32 0 000 64z",
  tags: "M403.29 32H280.36a14.46 14.46 0 00-10.2 4.2L24.4 281.9a28.85 28.85 0 000 40.7l117 117a28.86 28.86 0 0040.71 0L427.8 194a14.46 14.46 0 004.2-10.2v-123A28.66 28.66 0 00403.29 32zM352 144h.01M230 480l262-262a13.81 13.81 0 004-10V80",
  clipboard: "M336 64h32a48 48 0 0148 48v320a48 48 0 01-48 48H144a48 48 0 01-48-48V112a48 48 0 0148-48h32M208 32h96a16 16 0 0116 16v16a32 32 0 01-32 32h-64a32 32 0 01-32-32V48a16 16 0 0116-16z",
  bell: "M427.68 351.43C402 320 383.87 304 383.87 217.35 383.87 138 343.35 109.73 310 96c-4.43-1.82-8.6-6-9.95-10.55C294.2 65.54 277.8 48 256 48s-38.21 17.55-44 37.47c-1.35 4.6-5.52 8.71-9.95 10.53-33.39 13.75-73.87 41.92-73.87 121.35C128.13 304 110 320 84.32 351.43 73.68 364.45 83 384 101.61 384h308.88c18.51 0 27.77-19.61 17.19-32.57zM320 384v16a64 64 0 01-128 0v-16",
  chat: "M408 64H104a56.16 56.16 0 00-56 56v192a56.16 56.16 0 0056 56h40v80l93.72-78.14a8 8 0 015.13-1.86H408a56.16 56.16 0 0056-56V120a56.16 56.16 0 00-56-56zM160 224h.01M256 224h.01M352 224h.01",
  download: "M176 272l80 80 80-80M256 48v288M448 464H64",
  person: "M258.9 48C141.92 46.42 46.42 141.92 48 258.9c1.56 112.19 92.91 203.54 205.1 205.1 117 1.6 212.48-93.9 210.88-210.88C462.44 140.91 371.09 49.56 258.9 48zM351 175.24c-5.08 67.56-56.31 122.76-111 122.76s-105.94-55.2-111-122.76C124 105 172.78 64 240 64s116 41 111 111.24zM121.34 382.1C136 342 192 304 256 304s120 38 134.66 78.1",
  logout: "M304 336v40a40 40 0 01-40 40H104a40 40 0 01-40-40V136a40 40 0 0140-40h152c22.09 0 48 17.91 48 40v40M368 336l80-80-80-80M176 256h256",
};

export default function Page() {
  return <Suspense><ReglagesPage /></Suspense>;
}

function ReglagesPage() {
  const { presta } = useEspace();
  const params = useSearchParams();
  const [sub, setSub] = useState<Sub>((params.get("sub") as Sub) ?? null);
  const theme = THEME_LABELS[presta.theme ?? "epure"] ?? "Épuré";
  const back = <button onClick={() => setSub(null)} className="self-start min-h-11 text-[15px] font-semibold text-accent-700">‹ Profil</button>;

  if (sub === "regles") return <div className="max-w-3xl"><PriceRules onBack={() => setSub(null)} /></div>;
  if (sub) return (
    <div className="flex flex-col gap-4 max-w-3xl">
      {back}
      {sub === "acomptes" && <DepositsCard />}
      {sub === "paiement" && <PaymentMethods />}
      {sub === "questions" && <FollowUpQuestions />}
      {sub === "sms" && <SmsReminders />}
      {sub === "notifications" && <div className="flex flex-col gap-3">
        <h1 className="font-head text-[28px] text-stone-900">Notifications</h1>
        <p className="text-sm text-stone-500 leading-snug">Les notifications (nouveau RDV, message, rappel du soir) arrivent sur ton téléphone via l&apos;app Book Me Again. Pour les activer ou vérifier qu&apos;elles fonctionnent, ouvre l&apos;app › Profil › Notifications.</p>
        <p className="text-sm text-stone-500 leading-snug">Sur le web, la pastille de l&apos;onglet Client(e)s t&apos;indique les messages non lus.</p>
      </div>}
      {sub === "agenda" && <CalendarCard />}
      {sub === "apparence" && <ThemeCard />}
      {sub === "compte" && <><PasswordCard /><AccountCard /></>}
    </div>
  );

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-head text-3xl font-semibold text-stone-900">Mon lien</h1>
        <a href={`/${presta.slug}`} target="_blank" className="text-sm font-semibold text-accent-700">Voir ma page</a>
      </div>
      <ProfileCard />
      <p className={SECTION}>Réglages</p>
      <div className="bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-200 overflow-hidden">
        <Row icon={IC.location} label="Lieux d'exercice" href="/espace/disponibilites" />
        <Row icon={IC.card} label="Acomptes" onClick={() => setSub("acomptes")} />
        <Row icon={IC.wallet} label="Moyens de paiement" onClick={() => setSub("paiement")} />
        <Row icon={IC.tags} label="Règles de prix" onClick={() => setSub("regles")} />
        <Row icon={IC.clipboard} label="Questions de suivi" onClick={() => setSub("questions")} />
        <Row icon={IC.bell} label="Notifications" onClick={() => setSub("notifications")} />
        <Row icon={IC.calendar} label="Mon agenda" onClick={() => setSub("agenda")} />
        <Row icon={IC.chat} label="Rappels SMS" onClick={() => setSub("sms")} />
        <Row icon={IC.palette} label="Apparence" value={theme} onClick={() => setSub("apparence")} />
        <Row icon={IC.download} label="Exports compta" href="/espace/exports" />
      </div>
      <p className={SECTION}>Compte</p>
      <div className="bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-200 overflow-hidden">
        <Row icon={IC.person} label="Gestion du compte" onClick={() => setSub("compte")} />
        <Row icon={IC.logout} label="Se déconnecter" danger onClick={async () => { await sb().auth.signOut(); window.location.href = "/"; }} />
      </div>
    </div>
  );
}

function Saved({ on }: { on: boolean }) { return on ? <span className="text-sm text-green-700">Enregistré ✓</span> : null; }

function ProfileCard() {
  const { presta, reload } = useEspace();
  const [p, setP] = useState<Profile | null>(null);
  const [avatar, setAvatar] = useState<string | null>(presta.avatar_url);
  const [busy, setBusy] = useState(false); const [saved, setSaved] = useState(false); const [err, setErr] = useState(""); const [copied, setCopied] = useState(false);
  useEffect(() => {
    sb().from("prestas").select("name, bio, phone, address, city, instagram, tiktok, website, other_link").eq("id", presta.id).maybeSingle()
      .then(({ data }) => setP(Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [k, v ?? ""])) as Profile));
  }, [presta.id]);

  async function uploadAvatar(f: File) {
    setErr("");
    try {
      const blob = await resizeImage(f, 1200);
      const path = `${presta.id}/avatar.jpg`;
      const { error } = await sb().storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      const url = `${sb().storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error: e2 } = await sb().from("prestas").update({ avatar_url: url }).eq("id", presta.id);
      if (e2) throw e2;
      setAvatar(url);
    } catch (e) { setErr(e instanceof Error ? e.message : "Photo non enregistrée."); }
  }
  async function save() {
    if (!p) return;
    if (!p.name.trim()) return setErr("Ton nom ne peut pas être vide.");
    setBusy(true); setErr("");
    const { error } = await sb().from("prestas").update({ ...p, name: p.name.trim(), city: p.city.trim() || null }).eq("id", presta.id);
    setBusy(false);
    if (error) return setErr(error.message);
    setSaved(true); setTimeout(() => setSaved(false), 2000); reload();
  }
  if (!p) return <p className="text-sm text-stone-400">Chargement…</p>;
  const f = (k: keyof Profile, label: string, ph: string, hint?: string) => (
    <Field label={label} hint={hint}><input value={p[k]} onChange={e => setP({ ...p, [k]: e.target.value })} placeholder={ph} className={inputCls} /></Field>
  );
  const link = `bookmeagain.com/${presta.slug}`;
  const share = async () => { const url = `https://${link}`; if (navigator.share) { try { await navigator.share({ text: `Réserve ton rendez-vous en ligne : ${url}` }); } catch { /* annulé */ } } else navigator.clipboard?.writeText(url); };
  return (
    <>
      <div className="bg-accent-600 text-on-accent rounded-2xl p-5 flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <label className="cursor-pointer shrink-0" title="Changer la photo">
            {avatar ? <img src={avatar} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-white/40" /> : <div className="w-16 h-16 rounded-full bg-white/25 flex items-center justify-center text-2xl font-semibold">{p.name.charAt(0)}</div>}
            <input type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && uploadAvatar(e.target.files[0])} />
          </label>
          <div className="min-w-0">
            <p className="font-head text-xl font-semibold truncate">{p.name}</p>
            <p className="text-sm opacity-90 truncate">{link}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { navigator.clipboard.writeText(`https://${link}`); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex-1 min-h-11 rounded-xl bg-white/20 text-sm font-semibold">{copied ? "Copié !" : "Copier"}</button>
          <button onClick={share} className="flex-1 min-h-11 rounded-xl bg-stone-50 text-accent-700 text-sm font-bold">Partager mon lien</button>
        </div>
      </div>

      <div className="flex items-center justify-between mt-2 -mb-3"><p className="text-[13px] font-bold text-stone-400 tracking-wider uppercase">Mes infos</p><Saved on={saved} /></div>
      <Card>
        <div className="grid sm:grid-cols-2 gap-4">
          {f("name", "Nom affiché", "Sophie Beauté")}
          {f("phone", "Téléphone", "06 12 34 56 78")}
          {f("city", "Ville ou quartier", "Paris 15e", "Affiché sur ta page")}
          {f("address", "Adresse exacte", "12 rue …", "Envoyée par email, jamais affichée")}
        </div>
        <Field label="Bio" className="mt-4"><textarea rows={3} value={p.bio} onChange={e => setP({ ...p, bio: e.target.value })} className={inputCls} placeholder="Ce qui te rend unique…" /></Field>
      </Card>

      <p className="text-[13px] font-bold text-stone-400 tracking-wider uppercase mt-2 -mb-3">Réseaux</p>
      <Card>
        <div className="grid sm:grid-cols-2 gap-4">
          {f("instagram", "Instagram", "@moncompte")}
          {f("tiktok", "TikTok", "@moncompte")}
          {f("website", "Site web", "monsite.fr")}
          {f("other_link", "Autre lien", "linktr.ee/…")}
        </div>
      </Card>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button onClick={save} disabled={busy} className="min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold disabled:opacity-50">{busy ? "Enregistrement…" : "Enregistrer mes infos"}</button>
    </>
  );
}

function ThemeCard() {
  const { presta, reload } = useEspace();
  const [cur, setCur] = useState(presta.theme ?? "epure");
  async function pick(id: string) {
    setCur(id);
    const { error } = await sb().from("prestas").update({ theme: id }).eq("id", presta.id);
    if (!error) reload();
  }
  return (
    <Card title="Ambiance de ta page">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Object.entries(WEB_THEMES).map(([id, t]) => (
          <button key={id} onClick={() => pick(id)} className={`rounded-2xl p-2 border-2 text-left ${cur === id ? "border-accent-600" : "border-transparent hover:border-stone-200"}`}>
            <div className="rounded-xl p-3 h-20 flex flex-col justify-between" style={{ background: t.bg }}>
              <div className="rounded-md h-5 w-3/4" style={{ background: t.surface, border: `1px solid ${t.border}` }} />
              <div className="rounded-md h-4 w-1/2" style={{ background: t.accent }} />
            </div>
            <p className="text-sm text-stone-800 mt-2 px-1">{THEME_LABELS[id] ?? id}</p>
          </button>
        ))}
      </div>
      <p className="text-xs text-stone-400 mt-3">Elle s&apos;applique à ta page de réservation, à cet espace et à l&apos;app.</p>
    </Card>
  );
}

type ConnectStatus = { connected?: boolean; details_submitted?: boolean; charges_enabled?: boolean };
function DepositsCard() {
  const { presta } = useEspace();
  const [st, setSt] = useState<ConnectStatus | null>(null);
  const [enabled, setEnabled] = useState(false); const [hours, setHours] = useState(48); const [loyal, setLoyal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const { data } = await sb().from("prestas").select("deposits_enabled, cancel_refund_hours, loyal_deposit_percent").eq("id", presta.id).single();
    if (data) { setEnabled(!!data.deposits_enabled); setHours(data.cancel_refund_hours ?? 48); setLoyal(data.loyal_deposit_percent != null ? Number(data.loyal_deposit_percent) : null); }
    const { data: s, error } = await sb().functions.invoke("connect-onboarding", { body: { action: "status" } });
    setSt(!error && s ? s as ConnectStatus : {});
  }, [presta.id]);
  useEffect(() => { load(); }, [load]);
  // Retour depuis Stripe dans un autre onglet : on relit l'état au retour sur la page.
  useEffect(() => { const f = () => document.visibilityState === "visible" && load(); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, [load]);

  async function connect() {
    setBusy(true); setErr("");
    const { data, error } = await sb().functions.invoke("connect-onboarding", { body: {} });
    setBusy(false);
    if (error || !data?.url) return setErr("Stripe indisponible, réessaie dans un instant.");
    window.open(data.url, "_blank");
  }
  async function save(patch: Record<string, unknown>) {
    const { error } = await sb().from("prestas").update(patch).eq("id", presta.id);
    if (error) { setErr("Impossible d'enregistrer, réessaie."); load(); }
  }
  const ready = !!st?.charges_enabled;
  return (
    <Card title="Acomptes en ligne">
      <p className="text-sm text-stone-500 mb-4">L&apos;argent arrive directement sur ton compte Stripe, sans commission Book Me Again (frais Stripe : environ 1,5 % + 0,25 € par paiement).</p>
      {st === null ? <p className="text-sm text-stone-400">Vérification de ton compte Stripe…</p> : ready ? (
        <p className="text-sm text-green-700 bg-green-50 rounded-xl px-4 py-3">Compte Stripe actif : tu peux recevoir des acomptes.</p>
      ) : (
        <div className="bg-stone-100 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-48">
            <p className="text-sm font-medium text-stone-900">{st.details_submitted ? "Vérification en cours chez Stripe" : st.connected ? "Inscription Stripe à terminer" : "Connecte ton compte Stripe"}</p>
            <p className="text-xs text-stone-500">Stripe te demande ton identité et ton IBAN (5 minutes environ).</p>
          </div>
          <Button variant="primary" disabled={busy} onClick={connect}>{busy ? "Ouverture…" : st.connected ? "Continuer sur Stripe" : "Connecter Stripe"}</Button>
        </div>
      )}
      <div className={`flex flex-col gap-5 mt-5 ${ready ? "" : "opacity-50 pointer-events-none"}`}>
        <label className="flex items-center justify-between gap-4">
          <span><span className="block text-sm font-medium text-stone-900">Demander un acompte</span><span className="text-xs text-stone-500">Le montant se règle sur chaque prestation.</span></span>
          <Toggle checked={enabled} onChange={v => { setEnabled(v); save({ deposits_enabled: v }); }} />
        </label>
        <Field label="Remboursé si le/la client(e) annule"><Chips value={hours} onChange={h => { setHours(h); save({ cancel_refund_hours: h }); }} options={REFUND.map(h => ({ value: h, label: refundLabel(h) }))} /></Field>
        <Field label="Acompte des client(e)s fidèles"><Chips value={loyal} onChange={v => { setLoyal(v); save({ loyal_deposit_percent: v }); }} options={LOYAL} /></Field>
      </div>
      {err && <p className="text-sm text-red-600 mt-3">{err}</p>}
    </Card>
  );
}

type ImportRow = { url_hint: string | null; block_all_day: boolean; last_synced_at: string | null; last_error: string | null; busy_count: number | null };
function CalendarCard() {
  const { presta } = useEspace();
  const [token, setToken] = useState<string | null>(null);
  const [seen, setSeen] = useState<{ apple: string | null; google: string | null; other: string | null } | null>(null);
  const [imp, setImp] = useState<ImportRow | null | undefined>(undefined);
  const [url, setUrl] = useState(""); const [allDay, setAllDay] = useState(true);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [copied, setCopied] = useState(false);
  const [askRegen, setAskRegen] = useState(false); const [askOff, setAskOff] = useState(false);

  const loadFeed = useCallback(async (regenerate = false) => {
    const { data } = await sb().rpc("calendar_feed_token", { regenerate });
    if (typeof data === "string") setToken(data);
    const { data: s } = await sb().rpc("calendar_feed_status"); setSeen((s as typeof seen) ?? null);
  }, []);
  const loadImport = useCallback(async () => {
    const { data } = await sb().from("calendar_imports").select("url_hint, block_all_day, last_synced_at, last_error, busy_count").eq("presta_id", presta.id).maybeSingle();
    setImp((data as ImportRow) ?? null); setUrl(""); if (data) setAllDay(data.block_all_day);
  }, [presta.id]);
  useEffect(() => { loadFeed(); loadImport(); }, [loadFeed, loadImport]);

  const httpsUrl = token ? `${SUPABASE_URL}/functions/v1/calendar-feed?token=${token}` : "";
  async function saveImport() {
    const clean = url.trim(); setMsg("");
    if (!(clean === "" && imp) && !/^(https|webcal):\/\//i.test(clean)) return setMsg("Colle l'adresse secrète au format iCal (elle commence par https:// ou webcal://).");
    setBusy(true);
    const { error } = await sb().rpc("set_calendar_import", { p_url: clean || null, p_block_all_day: allDay });
    if (error) { setBusy(false); return setMsg("Enregistrement impossible, réessaie."); }
    const { data } = await sb().functions.invoke("calendar-sync", { body: {} });
    setBusy(false); await loadImport();
    if (data?.error) setMsg(`Agenda non lu : ${data.error}`);
  }
  async function disable() {
    setAskOff(false); setBusy(true);
    await sb().rpc("clear_calendar_import"); await sb().functions.invoke("calendar-sync", { body: {} });
    setBusy(false); setImp(null); setUrl("");
  }
  const connected = seen && (seen.apple || seen.google || seen.other);
  return (
    <Card title="Mon agenda">
      <h3 className="text-sm font-semibold text-stone-900">Voir mes RDV dans mon agenda</h3>
      <p className="text-xs text-stone-500 mb-3">Abonne Google Agenda, Outlook ou Calendrier Apple à ce lien privé. Mise à jour : de 15 min à quelques heures selon l&apos;agenda.</p>
      {connected && <p className="text-xs text-green-700 mb-2">● Connecté ({[seen?.apple && "Apple", seen?.google && "Google", seen?.other && "autre"].filter(Boolean).join(", ")})</p>}
      <div className="flex gap-2">
        <input readOnly value={httpsUrl} className={`${inputCls} font-mono text-xs`} onFocus={e => e.target.select()} />
        <Button onClick={() => { navigator.clipboard.writeText(httpsUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copié ✓" : "Copier"}</Button>
      </div>
      <div className="flex flex-wrap gap-3 mt-2 text-xs">
        <a href={httpsUrl.replace(/^https:/, "webcal:")} className="text-accent-600">Ouvrir dans Calendrier (Mac)</a>
        <a href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" className="text-accent-600">Ajouter dans Google Agenda</a>
        <button onClick={() => setAskRegen(true)} className="text-stone-500 ml-auto">Régénérer le lien</button>
      </div>

      <hr className="my-5 border-stone-100" />
      <h3 className="text-sm font-semibold text-stone-900">Bloquer mes occupations personnelles</h3>
      <p className="text-xs text-stone-500 mb-3">Colle l&apos;adresse secrète iCal de ton agenda perso : ces créneaux ne seront plus proposés. Seuls les horaires sont lus, jamais les titres.</p>
      {imp && <p className="text-xs text-stone-600 bg-stone-100 rounded-lg px-3 py-2 mb-3">
        Agenda connecté{imp.url_hint ? ` (${imp.url_hint})` : ""} · {imp.busy_count ?? 0} occupation{(imp.busy_count ?? 0) > 1 ? "s" : ""}{imp.last_synced_at ? ` · lu le ${new Date(imp.last_synced_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
        {imp.last_error && <span className="block text-red-600 mt-1">{imp.last_error}</span>}
      </p>}
      <input value={url} onChange={e => setUrl(e.target.value)} placeholder={imp ? "Nouvelle adresse (laisser vide pour garder l'actuelle)" : "https://calendar.google.com/calendar/ical/…/basic.ics"} className={inputCls} />
      <label className="flex items-center gap-3 text-sm mt-3"><Toggle checked={allDay} onChange={setAllDay} /> Bloquer aussi les événements « toute la journée »</label>
      {msg && <p className="text-sm text-red-600 mt-2">{msg}</p>}
      <div className="flex gap-2 justify-end mt-4">
        {imp && <Button variant="ghost" onClick={() => setAskOff(true)}>Désactiver</Button>}
        <Button variant="primary" disabled={busy} onClick={saveImport}>{busy ? "Synchronisation…" : "Enregistrer et synchroniser"}</Button>
      </div>
      <p className="text-[11px] text-stone-400 mt-3">Google : Paramètres › ton agenda › Intégrer l&apos;agenda › « Adresse secrète au format iCal ». Ne la partage avec personne.</p>

      {askRegen && <Confirm title="Régénérer le lien ?" onClose={() => setAskRegen(false)} body="L'ancien lien cessera de fonctionner : il faudra réabonner tes agendas avec le nouveau."
        actions={<><Button onClick={() => setAskRegen(false)}>Annuler</Button><Button variant="primary" onClick={() => { setAskRegen(false); loadFeed(true); }}>Régénérer</Button></>} />}
      {askOff && <Confirm title="Ne plus bloquer mes occupations ?" onClose={() => setAskOff(false)} body="Les créneaux pris dans ton agenda seront de nouveau proposés aux client(e)s."
        actions={<><Button onClick={() => setAskOff(false)}>Annuler</Button><Button variant="danger" onClick={disable}>Désactiver</Button></>} />}
    </Card>
  );
}

// Mot de passe pour l'app mobile (les comptes créés sur le web n'en ont pas au départ).
function PasswordCard() {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const ok = pw.length >= 8 && pw === confirm;

  async function save() {
    setBusy(true); setError(""); setSaved(false);
    const { error: err } = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (err) { setError(err.code === "same_password" ? "C'est déjà ton mot de passe actuel." : /weak|short|least/i.test(err.message) ? "Mot de passe trop faible : 8 caractères minimum." : "Impossible d'enregistrer. Réessaie."); return; }
    setPw(""); setConfirm(""); setSaved(true);
  }

  return (
    <Card title="Mot de passe pour l'app">
      <p className="text-sm text-stone-500 mb-4">Choisis un mot de passe pour te connecter dans l&apos;app mobile avec ton email. Tu peux aussi toujours te connecter avec un code reçu par email.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Nouveau mot de passe" hint="8 caractères minimum">
          <input type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Confirmer">
          <input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={inputCls} />
        </Field>
      </div>
      {confirm && pw !== confirm && <p className="text-sm text-red-600 mt-2">Les deux mots de passe ne correspondent pas.</p>}
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      <div className="flex items-center gap-3 mt-4">
        <Button variant="primary" onClick={save} disabled={busy || !ok}>{busy ? "Enregistrement…" : "Enregistrer le mot de passe"}</Button>
        <Saved on={saved} />
      </div>
    </Card>
  );
}

function AccountCard() {
  const { presta, bookings } = useEspace();
  const [ask, setAsk] = useState<null | "blocked" | "confirm">(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const now = parisNow();
  const trial = presta.trial_ends_at ? new Date(presta.trial_ends_at) : null;
  async function askDelete() {
    // Même règle que l'app et l'Edge Function delete-account : pas de suppression avec des RDV à venir.
    const { count } = await sb().from("bookings").select("id", { count: "exact", head: true })
      .eq("presta_id", presta.id).neq("status", "cancelled").gt("booked_at", now.toISOString());
    setAsk((count ?? 0) > 0 ? "blocked" : "confirm");
  }
  async function del() {
    setBusy(true); setErr("");
    const { error } = await sb().functions.invoke("delete-account", { body: {} });
    if (error) { setBusy(false); return setErr("Suppression impossible. Réessaie ou écris-nous."); }
    await sb().auth.signOut(); window.location.href = "/";
  }
  const upcoming = bookings.filter(b => b.status !== "cancelled" && new Date(b.booked_at) > now).length;
  return (
    <Card title="Abonnement et compte">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">{presta.is_active ? "Abonnement actif." : trial && trial > new Date() ? `Période gratuite jusqu'au ${trial.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}.` : "Période gratuite terminée."}</p>
        <Link href="/abonnement" className="text-sm font-medium text-accent-600">{presta.is_active ? "Gérer mon abonnement →" : "Activer mon abonnement →"}</Link>
      </div>
      <hr className="my-5 border-stone-100" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-500">Supprimer définitivement ton compte et tes données.</p>
        <Button variant="danger" onClick={askDelete}>Supprimer mon compte</Button>
      </div>
      {err && <p className="text-sm text-red-600 mt-3">{err}</p>}
      {ask === "blocked" && <Confirm title="Tu as encore des rendez-vous" onClose={() => setAsk(null)}
        body={`Tu as ${upcoming || "des"} rendez-vous à venir. Annule-les d'abord depuis l'agenda : tes client(e)s seront prévenues par email. Tu pourras ensuite supprimer ton compte.`}
        actions={<><Button onClick={() => setAsk(null)}>Plus tard</Button><Link href="/espace/agenda"><Button variant="primary">Voir mon agenda</Button></Link></>} />}
      {ask === "confirm" && <Confirm title="Supprimer mon compte ?" onClose={() => setAsk(null)}
        body="Ton profil, tes prestations, ton planning et l'historique de tes réservations seront définitivement effacés. Cette action est irréversible."
        actions={<><Button onClick={() => setAsk(null)}>Annuler</Button><Button variant="danger" disabled={busy} onClick={del}>{busy ? "Suppression…" : "Supprimer définitivement"}</Button></>} />}
    </Card>
  );
}
