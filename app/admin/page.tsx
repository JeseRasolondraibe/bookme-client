"use client";
// Admin de dépannage : rechercher une presta, tout voir, corriger un réglage pour elle.
// Les droits sont vérifiés côté serveur (app/api/admin) ; cette page n'est qu'un affichage.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase-browser";
import { themeOf, themeStyle } from "@/lib/themes";
import { Button, inputCls } from "@/components/espace/ui";
import PrestaView, { accessOf, type Detail, type Row } from "@/components/admin/PrestaView";

const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const PILL: Record<string, string> = { green: "bg-emerald-50 text-emerald-700", blue: "bg-sky-50 text-sky-700", red: "bg-red-50 text-red-700", amber: "", gray: "" };

export default function AdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [mfa, setMfa] = useState<"unknown" | "needed" | "ok">("unknown");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Row[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, x) => setSession(x));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const api = useCallback(async (payload: Record<string, unknown>) => {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/admin", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({ error: "Réponse illisible" }));
    if (r.status === 401 && j.needMfa) setMfa("needed");
    if (r.status === 404) { location.reload(); throw new Error("Session expirée"); }
    if (!r.ok) throw new Error(j.error ?? "Erreur");
    return j;
  }, [supabase]);

  const search = useCallback(async (text: string) => {
    try { setErr(""); const j = await api({ action: "search", q: text }); setResults(j.prestas); }
    catch (e) { setErr((e as Error).message); }
  }, [api]);

  const open = useCallback(async (id: string) => {
    setSelected(id); setBusy(true);
    try { setErr(""); setDetail(await api({ action: "presta", id })); }
    catch (e) { setErr((e as Error).message); setDetail(null); }
    finally { setBusy(false); }
  }, [api]);

  useEffect(() => {
    if (!session) return;
    api({ action: "ping" }).then(() => setMfa("ok")).catch(() => {});
  }, [session, api]);
  useEffect(() => { if (mfa === "ok") search(""); }, [mfa, search]);
  useEffect(() => {
    if (mfa !== "ok") return;
    const t = setTimeout(() => search(q), 300);
    return () => clearTimeout(t);
  }, [q, mfa, search]);

  const style = themeStyle(themeOf(null));

  if (session === undefined) return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Chargement…</main>;
  if (!session) return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Session expirée, recharge la page.</main>;
  if (mfa === "unknown") return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Vérification…</main>;
  if (mfa === "needed") return <main style={style} className="min-h-screen grid place-items-center p-6"><MfaGate supabase={supabase} onDone={() => setMfa("ok")} /></main>;

  return (
    <main style={style} className="min-h-screen bg-stone-50 text-stone-900">
      <div className="flex flex-col lg:flex-row min-h-screen">
        <aside className="lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-stone-200 bg-surface p-4 flex flex-col gap-3 lg:h-screen lg:sticky lg:top-0">
          <div>
            <h1 className="font-head text-lg font-semibold">Book Me Again <span className="text-stone-400 font-normal">· Admin</span></h1>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-stone-400 truncate">Connecté : {session.user.email}</p>
              <button onClick={async () => { await supabase.auth.signOut(); location.href = "/"; }}
                className="text-[11px] font-medium text-stone-500 hover:text-red-600 whitespace-nowrap">Se déconnecter</button>
            </div>
          </div>
          <input value={q} onChange={e => setQ(e.target.value)} className={inputCls} autoFocus
            placeholder="🔍  Nom, lien, email, téléphone…" />
          <p className="text-[11px] text-stone-400 -mt-1 px-1">{q.trim().length < 2 ? "Dernières inscrites" : `${results.length} résultat(s) · cherche aussi par email ou téléphone d'une cliente`}</p>
          <ul className="flex-1 overflow-y-auto -mx-1">
            {results.map(p => {
              const a = accessOf(p);
              return (
                <li key={p.id}>
                  <button onClick={() => open(p.id)} className={`w-full text-left px-3 py-2 rounded-xl ${selected === p.id ? "bg-accent-100" : "hover:bg-stone-100"}`}>
                    <div className="flex items-center gap-2"><span className="w-8 h-8 shrink-0 rounded-full bg-accent-100 text-accent-700 grid place-items-center text-sm font-semibold">{s(p.name).charAt(0).toUpperCase()}</span><div className="min-w-0"><div className="text-sm font-medium truncate">{s(p.name)} {p.via_client ? <span className="text-[10px] text-amber-700">(trouvée via une cliente)</span> : null}</div>
                    <div className="text-xs text-stone-500 truncate">/{s(p.slug)} · {s(p.email)}</div></div></div>
                    <span className={`inline-block mt-1.5 ml-10 text-[11px] px-2 py-0.5 rounded-full ${PILL[a.tone]}`}>{a.label}</span>
                  </button>
                </li>
              );
            })}
            {!results.length && <li className="px-3 text-sm text-stone-400">Aucun résultat.</li>}
          </ul>
        </aside>

        <section className="flex-1 p-4 lg:p-8 min-w-0">
          {err && <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{err}</p>}
          {!selected && <div className="h-full grid place-items-center text-center"><div><p className="text-4xl">👋</p><p className="mt-2 font-medium text-stone-700">Cherche une presta à gauche</p><p className="text-sm text-stone-400 mt-1">Son nom, son lien, son email ou celui d&apos;une de ses clientes.</p></div></div>}
          {selected && busy && !detail && <p className="text-sm text-stone-400">Chargement…</p>}
          {detail && <PrestaView d={detail} api={api} reload={() => open(selected!)} />}
        </section>
      </div>
    </main>
  );
}

/** Double authentification : enregistrement de l'app (1re fois) puis code à chaque connexion. */
function MfaGate({ supabase, onDone }: { supabase: ReturnType<typeof createClient>; onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<{ svg: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return setErr(error.message);
      const verified = data.totp.find(f => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      // Nettoie un enregistrement commencé mais jamais terminé.
      for (const f of data.all.filter(f => f.factor_type === "totp" && f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Admin Book Me Again" });
      if (en.error) return setErr(en.error.message);
      setFactorId(en.data.id); setQr({ svg: en.data.totp.qr_code, secret: en.data.totp.secret });
    })();
  }, [supabase]);

  async function verify() {
    if (!factorId) return;
    setBusy(true); setErr("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setErr("Code incorrect ou expiré.");
    onDone();
  }

  return (
    <div className="w-full max-w-sm bg-surface border border-stone-200 rounded-2xl p-6 flex flex-col gap-4">
      <h1 className="font-head text-xl font-semibold">Double authentification</h1>
      {qr ? (
        <>
          <p className="text-sm text-stone-600">Scanne ce QR code avec ton app d&apos;authentification (Google Authenticator, 1Password…), puis saisis le code affiché.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.svg} alt="QR code" className="w-48 h-48 mx-auto bg-white p-2 rounded-xl" />
          <p className="text-[11px] text-stone-400 break-all text-center">Clé manuelle : {qr.secret}</p>
        </>
      ) : factorId ? <p className="text-sm text-stone-600">Saisis le code de ton app d&apos;authentification.</p> : <p className="text-sm text-stone-400">Chargement…</p>}
      <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={e => e.key === "Enter" && code.length === 6 && verify()}
        inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className={`${inputCls} text-center tracking-[0.4em] text-lg`} autoFocus />
      {err && <p className="text-sm text-red-700">{err}</p>}
      <Button variant="primary" disabled={code.length !== 6 || busy || !factorId} onClick={verify}>{busy ? "…" : "Valider"}</Button>
    </div>
  );
}
