"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase-browser";
import { BOOKING_COLUMNS, type Booking, parisNow } from "@/lib/espace/data";

type Presta = { id: string; name: string | null; slug: string; is_active: boolean; trial_ends_at: string | null };
type Ctx = { presta: Presta; bookings: Booking[]; now: Date; reload: () => void };

const EspaceContext = createContext<Ctx | null>(null);
export function useEspace() {
  const c = useContext(EspaceContext);
  if (!c) throw new Error("useEspace hors de EspaceShell");
  return c;
}

const NAV = [
  { href: "/espace", label: "Statistiques" },
  { href: "/espace/agenda", label: "Agenda" },
  { href: "/espace/clientes", label: "Clientes" },
  { href: "/espace/exports", label: "Exports" },
];

const input = "w-full border border-stone-200 rounded-xl px-4 py-3 text-sm text-stone-900 placeholder:text-stone-300 focus:outline-none focus:border-accent-500 focus:ring-1 focus:ring-accent-400 bg-white";
const primary = "w-full bg-accent-600 hover:bg-accent-700 disabled:bg-stone-200 disabled:text-stone-400 text-white font-medium py-3.5 rounded-xl shadow-sm transition-all";

// Historique chargé : 24 mois en arrière (comparaisons annuelles) et 12 mois à venir.
const HISTORY_MONTHS = 24;
const FUTURE_MONTHS = 12;

export default function EspaceShell({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [presta, setPresta] = useState<Presta | null | undefined>(undefined);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!session) { setPresta(undefined); setBookings(null); return; }
    supabase.from("prestas").select("id, name, slug, is_active, trial_ends_at").eq("id", session.user.id).maybeSingle()
      .then(({ data }) => setPresta((data as Presta | null) ?? null));
  }, [session, supabase]);

  useEffect(() => {
    if (!presta) return;
    const now = parisNow();
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS, 1)).toISOString();
    const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + FUTURE_MONTHS + 1, 1)).toISOString();
    (async () => {
      // Pagination : PostgREST plafonne une réponse à 1000 lignes.
      const all: Booking[] = [];
      for (let page = 0; page < 50; page++) {
        const { data, error } = await supabase.from("bookings").select(BOOKING_COLUMNS)
          .eq("presta_id", presta.id).gte("booked_at", from).lt("booked_at", to)
          .order("booked_at").range(page * 1000, page * 1000 + 999);
        if (error) { setLoadError("Impossible de charger tes rendez-vous. Recharge la page."); return; }
        all.push(...(data as Booking[]));
        if (!data || data.length < 1000) break;
      }
      setLoadError("");
      setBookings(all);
    })();
  }, [presta, supabase, tick]);

  const reload = useCallback(() => setTick(t => t + 1), []);

  if (!ready) return <Center><p className="text-sm text-stone-400">Chargement…</p></Center>;
  if (!session) return <Center><Login supabase={supabase} /></Center>;
  if (presta === undefined) return <Center><p className="text-sm text-stone-400">Chargement…</p></Center>;
  if (presta === null) return <Center><p className="text-sm text-stone-500 text-center">Aucun profil Book Me Again n&apos;est associé à ce compte. Termine ton inscription dans l&apos;app.</p></Center>;

  const expired = !presta.is_active && (!presta.trial_ends_at || new Date(presta.trial_ends_at).getTime() <= Date.now());

  return (
    <div className="flex-1 bg-stone-50 min-h-screen">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-6">
          <Link href="/espace" className="font-bold text-accent-600 shrink-0">Book Me Again</Link>
          <nav className="flex gap-1 overflow-x-auto">
            {NAV.map(n => {
              const active = n.href === "/espace" ? pathname === "/espace" : pathname.startsWith(n.href);
              return (
                <Link key={n.href} href={n.href}
                  className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${active ? "bg-accent-50 text-accent-700 font-medium" : "text-stone-600 hover:bg-stone-100"}`}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <a href={`/${presta.slug}`} target="_blank" className="hidden md:inline text-stone-500 hover:text-stone-800">Ma page ↗</a>
            <button onClick={() => supabase.auth.signOut()} className="text-stone-500 hover:text-stone-800">Déconnexion</button>
          </div>
        </div>
      </header>

      {expired && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5">
            Ta période gratuite est terminée : ta page de réservation est suspendue. <Link href="/abonnement" className="underline font-medium">Activer mon abonnement</Link>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loadError ? <p className="text-sm text-red-600">{loadError}</p>
          : !bookings ? <p className="text-sm text-stone-400">Chargement de tes rendez-vous…</p>
          : <EspaceContext.Provider value={{ presta, bookings, now: parisNow(), reload }}>{children}</EspaceContext.Provider>}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex-1 min-h-screen bg-stone-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <p className="text-2xl font-bold text-accent-600 text-center">Book Me Again</p>
        <h1 className="text-lg font-semibold text-stone-900 text-center mt-1 mb-6">Mon espace</h1>
        {children}
      </div>
    </main>
  );
}

function Login({ supabase }: { supabase: ReturnType<typeof createClient> }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode() {
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    setBusy(false);
    if (err && !/signups not allowed|user not found/i.test(err.message)) { setError(err.message); return; }
    setStep("code");
  }
  async function verifyCode() {
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "email" });
    setBusy(false);
    if (err) setError("Code incorrect ou expiré. Vérifie le dernier email reçu.");
  }

  return step === "email" ? (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-stone-600 text-center">Connecte-toi avec l&apos;email de ton compte : on t&apos;envoie un code.</p>
      <input type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && email.includes("@") && sendCode()} placeholder="ton@email.com" className={input} autoFocus />
      <button onClick={sendCode} disabled={busy || !email.includes("@")} className={primary}>{busy ? "Envoi…" : "Recevoir un code"}</button>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
    </div>
  ) : (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-stone-600 text-center">Si un compte existe pour <strong>{email.trim()}</strong>, tu vas recevoir un code par email.</p>
      <input inputMode="numeric" autoComplete="one-time-code" value={code}
        onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
        onKeyDown={e => e.key === "Enter" && code.length >= 6 && verifyCode()}
        placeholder="Code" className={`${input} text-center text-2xl font-bold tracking-[0.4em]`} autoFocus />
      <button onClick={verifyCode} disabled={busy || code.length < 6} className={primary}>{busy ? "Vérification…" : "Valider"}</button>
      <button onClick={() => { setStep("email"); setCode(""); }} className="text-sm text-accent-600">Changer d&apos;email</button>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
    </div>
  );
}

// ── Petits composants partagés ───────────────────────────
export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-white border border-stone-200 rounded-2xl p-5 ${className}`}>
      {title && <h2 className="text-sm font-semibold text-stone-900 mb-4">{title}</h2>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub, delta }: { label: string; value: string; sub?: string; delta?: number | null }) {
  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-4">
      <p className="text-xs text-stone-500">{label}</p>
      <p className="text-2xl font-semibold text-stone-900 mt-1 tabular-nums">{value}</p>
      <div className="flex items-center gap-2 mt-1 text-xs">
        {delta !== undefined && delta !== null && Number.isFinite(delta) && (
          <span className={delta >= 0 ? "text-green-700" : "text-red-600"}>{delta >= 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))} %</span>
        )}
        {sub && <span className="text-stone-400">{sub}</span>}
      </div>
    </div>
  );
}
