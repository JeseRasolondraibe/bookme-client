"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase-browser";
import { BOOKING_COLUMNS, type Booking, buildClients, parisNow } from "@/lib/espace/data";
import type { Availability } from "@/lib/espace/insights";
import { fontsHref, themeOf, themeStyle } from "@/lib/themes";
import { slugify } from "@/lib/slug";

type Presta = { id: string; name: string | null; slug: string; is_active: boolean; trial_ends_at: string | null; avatar_url: string | null; theme: string | null };
type Ctx = { presta: Presta; bookings: Booking[]; availabilities: Availability[]; now: Date; reload: () => void };

const EspaceContext = createContext<Ctx | null>(null);
export function useEspace() {
  const c = useContext(EspaceContext);
  if (!c) throw new Error("useEspace hors de EspaceShell");
  return c;
}

const NAV = [
  { href: "/espace", label: "Accueil", icon: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10" },
  { href: "/espace/agenda", label: "Agenda", icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" },
  { href: "/espace/clientes", label: "Client(e)s", icon: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 21a6 6 0 00-5-5.9" },
  { href: "/espace/prestations", label: "Prestations", icon: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h3" },
  { href: "/espace/marketing", label: "Marketing", icon: "M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 9a3 3 0 010 6M18 6a7 7 0 010 12" },
  { href: "/espace/disponibilites", label: "Disponibilités", icon: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2" },
  { href: "/espace/exports", label: "Exports compta", icon: "M12 3v12M7 10l5 5 5-5M4 19h16" },
  { href: "/espace/reglages", label: "Profil", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" },
];

// Mobile : barre d'onglets en bas, dans l'ordre de l'app : Agenda, Prestations,
// Client(e)s, Marketing, Profil. L'Accueil (statistiques) est réservé au grand écran.
// Disponibilités : interrupteur de l'Agenda ; Exports compta : depuis le Profil.
const TAB_HREFS = ["/espace/agenda", "/espace/prestations", "/espace/clientes", "/espace/marketing", "/espace/reglages"];
const TABS = TAB_HREFS.map(h => NAV.find(n => n.href === h)!);
// Icônes Ionicons de la barre d'onglets de l'app (contour, plein quand l'onglet est actif).
const ION: Record<string, { on: string; off: string }> = {
  "/espace/agenda": {
    off: '<rect fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="32" x="48" y="80" width="416" height="384" rx="48"/><circle cx="296" cy="232" r="24"/><circle cx="376" cy="232" r="24"/><circle cx="296" cy="312" r="24"/><circle cx="376" cy="312" r="24"/><circle cx="136" cy="312" r="24"/><circle cx="216" cy="312" r="24"/><circle cx="136" cy="392" r="24"/><circle cx="216" cy="392" r="24"/><circle cx="296" cy="392" r="24"/><path fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="32" stroke-linecap="round" d="M128 48v32M384 48v32"/><path fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="32" d="M464 160H48"/>',
    on: '<path d="M480 128a64 64 0 00-64-64h-16V48.45c0-8.61-6.62-16-15.23-16.43A16 16 0 00368 48v16H144V48.45c0-8.61-6.62-16-15.23-16.43A16 16 0 00112 48v16H96a64 64 0 00-64 64v12a4 4 0 004 4h440a4 4 0 004-4zM32 416a64 64 0 0064 64h320a64 64 0 0064-64V179a3 3 0 00-3-3H35a3 3 0 00-3 3zm344-208a24 24 0 11-24 24 24 24 0 0124-24zm0 80a24 24 0 11-24 24 24 24 0 0124-24zm-80-80a24 24 0 11-24 24 24 24 0 0124-24zm0 80a24 24 0 11-24 24 24 24 0 0124-24zm0 80a24 24 0 11-24 24 24 24 0 0124-24zm-80-80a24 24 0 11-24 24 24 24 0 0124-24zm0 80a24 24 0 11-24 24 24 24 0 0124-24zm-80-80a24 24 0 11-24 24 24 24 0 0124-24zm0 80a24 24 0 11-24 24 24 24 0 0124-24z"/>',
  },
  "/espace/prestations": {
    off: '<path d="M435.25 48h-122.9a14.46 14.46 0 00-10.2 4.2L56.45 297.9a28.85 28.85 0 000 40.7l117 117a28.85 28.85 0 0040.7 0L459.75 210a14.46 14.46 0 004.2-10.2v-123a28.66 28.66 0 00-28.7-28.8z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M384 160a32 32 0 1132-32 32 32 0 01-32 32z"/>',
    on: '<path d="M467 45.2A44.45 44.45 0 00435.29 32H312.36a30.63 30.63 0 00-21.52 8.89L45.09 286.59a44.82 44.82 0 000 63.32l117 117a44.83 44.83 0 0063.34 0l245.65-245.6A30.6 30.6 0 00480 199.8v-123a44.24 44.24 0 00-13-31.6zM384 160a32 32 0 1132-32 32 32 0 01-32 32z"/>',
  },
  "/espace/clientes": {
    off: '<path d="M402 168c-2.93 40.67-33.1 72-66 72s-63.12-31.32-66-72c-3-42.31 26.37-72 66-72s69 30.46 66 72z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M336 304c-65.17 0-127.84 32.37-143.54 95.41-2.08 8.34 3.15 16.59 11.72 16.59h263.65c8.57 0 13.77-8.25 11.72-16.59C463.85 335.36 401.18 304 336 304z" fill="none" stroke="currentColor" stroke-miterlimit="10" stroke-width="32"/><path d="M200 185.94c-2.34 32.48-26.72 58.06-53 58.06s-50.7-25.57-53-58.06C91.61 152.15 115.34 128 147 128s55.39 24.77 53 57.94z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M206 306c-18.05-8.27-37.93-11.45-59-11.45-52 0-102.1 25.85-114.65 76.2-1.65 6.66 2.53 13.25 9.37 13.25H154" fill="none" stroke="currentColor" stroke-linecap="round" stroke-miterlimit="10" stroke-width="32"/>',
    on: '<path d="M336 256c-20.56 0-40.44-9.18-56-25.84-15.13-16.25-24.37-37.92-26-61-1.74-24.62 5.77-47.26 21.14-63.76S312 80 336 80c23.83 0 45.38 9.06 60.7 25.52 15.47 16.62 23 39.22 21.26 63.63-1.67 23.11-10.9 44.77-26 61C376.44 246.82 356.57 256 336 256zm66-88zM467.830 432H204.18a27.71 27.71 0 01-22-10.67 30.22 30.22 0 01-5.26-25.79c8.42-33.81 29.28-61.85 60.32-81.08C264.79 297.4 299.86 288 336 288c36.85 0 71 9 98.71 26.05 31.11 19.13 52 47.33 60.38 81.55a30.27 30.27 0 01-5.32 25.78A27.68 27.68 0 01467.83 432zM147 260c-35.19 0-66.13-32.72-69-72.93-1.42-20.6 5-39.65 18-53.62 12.86-13.83 31-21.45 51-21.45s38 7.66 50.93 21.57c13.1 14.08 19.5 33.09 18 53.52-2.87 40.2-33.8 72.91-68.930 72.91zM212.66 291.45c-17.59-8.6-40.42-12.9-65.65-12.9-29.46 0-58.07 7.68-80.57 21.62-25.51 15.83-42.67 38.88-49.6 66.71a27.39 27.39 0 004.79 23.36A25.32 25.32 0 0041.72 400h111a8 8 0 007.870-6.570c.11-.63.25-1.26.41-1.88 8.48-34.06 28.35-62.84 57.71-83.82a8 8 0 00-.63-13.39c-1.57-.92-3.37-1.89-5.42-2.89z"/>',
  },
  "/espace/marketing": {
    off: '<path d="M407.94 52.22S321.3 160 240 160H80a16 16 0 00-16 16v96a16 16 0 0016 16h160c81.3 0 167.94 108.23 167.94 108.23 6.06 8 24.06 2.52 24.06-9.83V62c0-12.31-17-18.82-24.06-9.78zM64 256s-16-6-16-32 16-32 16-32M448 246s16-4.33 16-22-16-22-16-22M256 160v128M112 160v128" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M144 288v168a8 8 0 008 8h53a16 16 0 0015.29-20.73C211.91 416.39 192 386.08 192 336h16a16 16 0 0016-16v-16a16 16 0 00-16-16h-16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/>',
    on: '<path d="M48 176v.66a17.38 17.38 0 01-4.2 11.23v.05C38.4 194.32 32 205.74 32 224c0 16.55 5.3 28.23 11.68 35.910A19 19 0 0148 272a32 32 0 0032 32h8a8 8 0 008-8V152a8 8 0 00-8-8h-8a32 32 0 00-32 32zM452.18 186.55l-.93-.17a4 4 0 01-3.25-3.93V62c0-12.64-8.39-24-20.89-28.32-11.92-4.11-24.34-.76-31.68 8.53a431.18 431.18 0 01-51.31 51.69c-23.63 20-46.24 34.25-67 42.31a8 8 0 00-5.15 7.47V299a16 16 0 009.69 14.69c19.34 8.29 40.24 21.83 62 40.28a433.74 433.74 0 0151.68 52.16 26.22 26.22 0 0021.1 9.87 33.07 33.07 0 0010.44-1.74C439.71 410 448 399.05 448 386.4V265.53a4 4 0 013.33-3.94l.85-.14C461.8 258.84 480 247.67 480 224s-18.2-34.84-27.82-37.45zM240 320V152a8 8 0 00-8-8h-96a8 8 0 00-8 8v304a24 24 0 0024 24h52.45a32.66 32.66 0 0025.93-12.45 31.65 31.65 0 005.21-29.05c-1.62-5.18-3.63-11-5.77-17.19-7.910-22.9-18.340-37.07-21.120-69.32A32 32 0 00240 320z"/>',
  },
  "/espace/reglages": {
    off: '<path d="M344 144c-3.92 52.87-44 96-88 96s-84.15-43.12-88-96c-4-55 35-96 88-96s92 42 88 96z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="32"/><path d="M256 304c-87 0-175.3 48-191.64 138.6C62.39 453.52 68.57 464 80 464h352c11.44 0 17.62-10.48 15.65-21.4C431.3 352 343 304 256 304z" fill="none" stroke="currentColor" stroke-miterlimit="10" stroke-width="32"/>',
    on: '<path d="M332.64 64.58C313.18 43.57 286 32 256 32c-30.16 0-57.43 11.5-76.8 32.38-19.58 21.11-29.12 49.8-26.88 80.78C156.76 206.28 203.27 256 256 256s99.16-49.71 103.67-110.82c2.27-30.7-7.33-59.33-27.03-80.6zM432 480H80a31 31 0 01-24.2-11.130c-6.5-7.77-9.12-18.38-7.18-29.11C57.06 392.94 83.4 353.61 124.8 326c36.78-24.51 83.37-38 131.2-38s94.42 13.5 131.2 38c41.4 27.6 67.74 66.93 76.18 113.75 1.94 10.73-.68 21.34-7.18 29.11A31 31 0 01432 480z"/>',
  },
};
function IonIcon({ href, on }: { href: string; on: boolean }) {
  const i = ION[href];
  return <svg viewBox="0 0 512 512" className="w-6 h-6" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: on ? i.on : i.off }} />;
}

const MOBILE_QUERY = "(max-width: 1023px)";

function Icon({ d, className = "w-[18px] h-[18px]" }: { d: string; className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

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
  const [availabilities, setAvailabilities] = useState<Availability[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!session) { setPresta(undefined); setBookings(null); return; }
    supabase.from("prestas").select("id, name, slug, is_active, trial_ends_at, avatar_url, theme").eq("id", session.user.id).maybeSingle()
      .then(({ data }) => setPresta((data as Presta | null) ?? null));
  }, [session, supabase, tick]);

  useEffect(() => {
    if (!presta) return;
    const now = parisNow();
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS, 1)).toISOString();
    const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + FUTURE_MONTHS + 1, 1)).toISOString();
    supabase.from("availabilities").select("day_of_week, start_time, end_time").eq("presta_id", presta.id)
      .then(({ data }) => setAvailabilities((data as Availability[] | null) ?? []));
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

  // Sur mobile, /espace (Accueil) renvoie vers l'Agenda, comme l'app.
  const router = useRouter();
  useEffect(() => {
    if (pathname !== "/espace") return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const check = () => { if (mq.matches) router.replace("/espace/agenda"); };
    check();
    mq.addEventListener("change", check);
    return () => mq.removeEventListener("change", check);
  }, [pathname, router]);

  const reload = useCallback(() => setTick(t => t + 1), []);

  // Pastille des messages non lus sur l'onglet Client(e)s, comme dans l'app.
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!presta) return;
    const count = () => supabase.from("messages").select("id", { count: "exact", head: true })
      .eq("presta_id", presta.id).eq("sender", "client").is("read_at", null)
      .then(({ count: n }) => setUnread(n ?? 0));
    count();
    const ch = supabase.channel(`espace-unread-${presta.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `presta_id=eq.${presta.id}` }, () => count())
      .subscribe();
    const onFocus = () => count();
    window.addEventListener("focus", onFocus);
    return () => { supabase.removeChannel(ch); window.removeEventListener("focus", onFocus); };
  }, [presta, supabase, pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(o => !o); }
      if (e.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready) return <Center><p className="text-sm text-stone-400">Chargement…</p></Center>;
  if (!session) return <Center><Login supabase={supabase} /></Center>;
  if (presta === undefined) return <Center><p className="text-sm text-stone-400">Chargement…</p></Center>;
  if (presta === null) return <Center title="Ton espace"><Onboarding supabase={supabase} userId={session.user.id} email={session.user.email ?? null} onDone={() => setTick(t => t + 1)} /></Center>;

  const expired = !presta.is_active && (!presta.trial_ends_at || new Date(presta.trial_ends_at).getTime() <= Date.now());
  const theme = themeOf(presta.theme);
  const fonts = fontsHref(theme);
  // Barre latérale : couleur de l'ambiance assombrie (thèmes clairs) ou surface (thèmes sombres).
  const sideBg = theme.dark ? theme.surface : `color-mix(in srgb, ${theme.accent} 72%, #0b0b12)`;
  const initial = (presta.name ?? "?").trim().charAt(0).toUpperCase();

  const isActive = (href: string) => href === "/espace" ? pathname === "/espace" : pathname.startsWith(href);

  const navLink = (n: (typeof NAV)[number], compact = false) => {
    const active = n.href === "/espace" ? pathname === "/espace" : pathname.startsWith(n.href);
    return (
      <Link key={n.href} href={n.href}
        className={`flex items-center gap-3 rounded-xl transition-colors ${compact ? "px-3 py-2 text-sm whitespace-nowrap" : "px-3 py-2.5"} ${active ? "bg-white/15 text-white font-medium" : "text-white/70 hover:text-white hover:bg-white/10"}`}>
        <Icon d={n.icon} />{n.label}
      </Link>
    );
  };

  return (
    <div style={themeStyle(theme)} className="min-h-screen bg-stone-50 lg:grid lg:grid-cols-[248px_1fr]">
      {fonts && <link rel="stylesheet" href={fonts} />}

      <aside style={{ background: sideBg }} className="hidden lg:flex flex-col sticky top-0 h-screen p-5 text-white">
        <Link href="/espace" className="font-head text-xl font-semibold px-2 mb-8">Book Me Again</Link>
        <button onClick={() => setSearchOpen(true)} className="flex items-center gap-2 text-sm text-white/60 bg-white/10 hover:bg-white/15 rounded-xl px-3 py-2 mb-5">
          <Icon d="M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4" className="w-4 h-4" />
          Rechercher
          <kbd className="ml-auto text-[11px] text-white/50 font-sans">⌘K</kbd>
        </button>
        <nav className="flex flex-col gap-1">{NAV.map(n => navLink(n))}</nav>
        <div className="mt-auto flex flex-col gap-3">
          <a href={`/${presta.slug}`} target="_blank" className="text-sm text-white/70 hover:text-white px-3">Voir ma page ↗</a>
          <div className="flex items-center gap-3 bg-white/10 rounded-xl p-2.5">
            {presta.avatar_url
              ? <img src={presta.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
              : <div className="w-9 h-9 rounded-full bg-white/25 flex items-center justify-center font-semibold">{initial}</div>}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{presta.name}</p>
              <button onClick={() => supabase.auth.signOut()} className="text-xs text-white/60 hover:text-white">Se déconnecter</button>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile : pas de barre de titre, comme l'app (chaque écran porte son propre en-tête). */}
        <div className="lg:hidden" style={{ height: "env(safe-area-inset-top)" }} />

        {expired && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-sm px-6 py-2.5">
            Ta période gratuite est terminée : ta page de réservation est suspendue. <Link href="/abonnement" className="underline font-medium">Activer mon abonnement</Link>
          </div>
        )}

        <main className="max-w-[1180px] mx-auto px-4 sm:px-8 pt-3 pb-28 sm:pt-6 lg:py-10">
          {loadError ? <p className="text-sm text-red-600">{loadError}</p>
            : !bookings ? <Skeleton />
            : <EspaceContext.Provider value={{ presta, bookings, availabilities, now: parisNow(), reload }}>{children}</EspaceContext.Provider>}
        </main>
      </div>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-stone-200" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="grid grid-cols-5 h-14">
          {TABS.map(n => {
            const active = isActive(n.href);
            return (
              <Link key={n.href} href={n.href} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${active ? "text-accent-600" : "text-stone-400"}`}>
                <span className="relative">
                  <IonIcon href={n.href} on={active} />
                  {n.href === "/espace/clientes" && unread > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-accent-600 text-on-accent text-[11px] font-bold leading-[18px] text-center">{unread > 9 ? "9+" : unread}</span>
                  )}
                </span>
                {n.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {searchOpen && bookings && <Search bookings={bookings} onClose={() => setSearchOpen(false)} />}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse flex flex-col gap-6">
      <div className="h-8 w-72 bg-stone-100 rounded-lg" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-28 bg-surface border border-stone-200 rounded-2xl" />)}</div>
      <div className="h-72 bg-surface border border-stone-200 rounded-2xl" />
    </div>
  );
}

function Search({ bookings, onClose }: { bookings: Booking[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const clients = useMemo(() => buildClients(bookings, parisNow()), [bookings]);
  const needle = q.trim().toLowerCase();
  const results = (needle ? clients.filter(c => [c.name, c.email, c.phone].some(v => v?.toLowerCase().includes(needle))) : [...clients].sort((a, b) => (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0))).slice(0, 8);
  const go = (key: string) => { onClose(); router.push(`/espace/clientes?c=${encodeURIComponent(key)}`); };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center pt-[12vh] px-4" onClick={onClose}>
      <div className="w-full max-w-lg bg-surface rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <input autoFocus value={q} onChange={e => { setQ(e.target.value); setSel(0); }}
          onKeyDown={e => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
            if (e.key === "Enter" && results[sel]) go(results[sel].key);
          }}
          placeholder="Nom, email ou téléphone d'un(e) client(e)" className="w-full px-5 py-4 text-base bg-transparent border-b border-stone-200 focus:outline-none text-stone-900 placeholder:text-stone-400" />
        <ul className="max-h-80 overflow-y-auto p-2">
          {!needle && <li className="px-3 py-1.5 text-xs text-stone-400">Vues récemment</li>}
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-stone-400">Aucun(e) client(e) trouvé(e).</li>}
          {results.map((c, i) => (
            <li key={c.key}>
              <button onMouseEnter={() => setSel(i)} onClick={() => go(c.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left ${i === sel ? "bg-accent-50" : ""}`}>
                <span className="w-8 h-8 rounded-full bg-accent-50 text-accent-700 flex items-center justify-center text-sm font-semibold shrink-0">{c.name.charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-stone-900 truncate">{c.name}</span>
                  <span className="block text-xs text-stone-400 truncate">{c.email ?? c.phone ?? ""}</span>
                </span>
                <span className="text-xs text-stone-400 shrink-0">{c.visits} visite{c.visits > 1 ? "s" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Center({ children, title = "Mon espace" }: { children: React.ReactNode; title?: string }) {
  return (
    <main className="flex-1 min-h-screen bg-stone-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <p className="text-2xl font-bold text-accent-600 text-center">Book Me Again</p>
        <h1 className="text-lg font-semibold text-stone-900 text-center mt-1 mb-6">{title}</h1>
        {children}
      </div>
    </main>
  );
}

function Login({ supabase }: { supabase: ReturnType<typeof createClient> }) {
  const [mode, setMode] = useState<"login" | "signup">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("inscription") ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const signup = mode === "signup";

  async function sendCode() {
    setBusy(true); setError("");
    // Connexion : shouldCreateUser false (on ne révèle pas qui est inscrit).
    // Inscription : le compte Auth est créé au premier code validé.
    const { error: err } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: signup } });
    setBusy(false);
    if (err && !/signups not allowed|user not found/i.test(err.message)) {
      setError(/rate limit|security purposes/i.test(err.message) ? "Trop de demandes de code. Réessaie dans quelques minutes." : err.message);
      return;
    }
    setStep("code");
  }
  // Google / Apple : redirection vers le fournisseur puis retour sur /espace.
  // Compte inconnu = création (le web peut créer des comptes, contrairement à l'app iOS).
  async function oauth(provider: "google" | "apple") {
    if (signup && !agree) { setError("Coche d'abord la politique de confidentialité."); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/espace` } });
    if (err) { setBusy(false); setError(`Connexion ${provider === "google" ? "Google" : "Apple"} impossible. Réessaie ou utilise ton email.`); }
  }

  async function verifyCode() {
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "email" });
    setBusy(false);
    if (err) setError("Code incorrect ou expiré. Vérifie le dernier email reçu.");
  }

  if (step === "code") return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-stone-600 text-center">
        {signup ? <>On vient d&apos;envoyer un code à <strong>{email.trim()}</strong>.</> : <>Si un compte existe pour <strong>{email.trim()}</strong>, tu vas recevoir un code par email.</>}
      </p>
      <input inputMode="numeric" autoComplete="one-time-code" value={code}
        onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
        onKeyDown={e => e.key === "Enter" && code.length >= 6 && verifyCode()}
        placeholder="Code" className={`${input} text-center text-2xl font-bold tracking-[0.4em]`} autoFocus />
      <button onClick={verifyCode} disabled={busy || code.length < 6} className={primary}>{busy ? "Vérification…" : "Valider"}</button>
      <button onClick={() => { setStep("email"); setCode(""); }} className="text-sm text-accent-600">Changer d&apos;email</button>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
    </div>
  );

  const canSend = email.includes("@") && (!signup || agree);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 bg-stone-100 rounded-xl p-1 text-sm">
        {(["login", "signup"] as const).map(m => (
          <button key={m} onClick={() => { setMode(m); setError(""); }}
            className={`py-2 rounded-lg ${mode === m ? "bg-white shadow-sm font-medium text-stone-900" : "text-stone-500"}`}>
            {m === "login" ? "Se connecter" : "Créer mon compte"}
          </button>
        ))}
      </div>
      <p className="text-sm text-stone-600 text-center">
        {signup ? "2 mois offerts, sans carte bancaire. On t'envoie un code pour vérifier ton email." : "Entre l'email de ton compte : on t'envoie un code."}
      </p>
      <input type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && canSend && sendCode()} placeholder="ton@email.com" className={input} autoFocus />
      {signup && (
        <label className="flex gap-2 text-xs text-stone-500 items-start">
          <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-0.5" />
          <span>J&apos;accepte la <a href="/privacy" target="_blank" className="underline">politique de confidentialité</a>.</span>
        </label>
      )}
      <button onClick={sendCode} disabled={busy || !canSend} className={primary}>{busy ? "Envoi…" : "Recevoir un code"}</button>
      <div className="flex items-center gap-3 text-xs text-stone-400"><span className="flex-1 h-px bg-stone-200" />ou<span className="flex-1 h-px bg-stone-200" /></div>
      <button onClick={() => oauth("apple")} disabled={busy}
        className="w-full flex items-center justify-center gap-2 bg-black text-white font-medium py-3 rounded-xl disabled:opacity-50">
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden><path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.19-1.73-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.1 8.79.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.51-.71 2.84-.71 1.33 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.14.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.3-.88-2.32-3.5zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.55 1.31-.56.65-1.05 1.69-.92 2.68.97.08 1.97-.49 2.57-1.23z"/></svg>
        {signup ? "Créer mon compte avec Apple" : "Continuer avec Apple"}
      </button>
      <button onClick={() => oauth("google")} disabled={busy}
        className="w-full flex items-center justify-center gap-2 bg-white border border-stone-200 text-stone-800 font-medium py-3 rounded-xl hover:bg-stone-50 disabled:opacity-50">
        <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z"/></svg>
        {signup ? "Créer mon compte avec Google" : "Continuer avec Google"}
      </button>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
    </div>
  );
}

// Fin d'inscription : même logique que ensurePrestaProfile + onboarding de l'app.
// is_active / trial_ends_at sont fixés par la base (essai de 2 mois).
function Onboarding({ supabase, userId, email, onDone }: { supabase: ReturnType<typeof createClient>; userId: string; email: string | null; onDone: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pwOk = password.length === 0 || password.length >= 8;
  const valid = name.trim().length > 1 && slug.length > 1 && pwOk;

  async function submit() {
    setBusy(true); setError("");
    const { data: available } = await supabase.rpc("slug_available", { p_slug: slug });
    if (available === false) { setError("Ce lien est déjà pris. Essaie une variante."); setBusy(false); return; }
    // Mot de passe facultatif : sert à se connecter dans l'app mobile (le code par email marche aussi).
    if (password) {
      const { error: pwErr } = await supabase.auth.updateUser({ password });
      if (pwErr) { setError(/weak|short|least/i.test(pwErr.message) ? "Mot de passe trop faible : 8 caractères minimum." : "Impossible d'enregistrer le mot de passe. Réessaie."); setBusy(false); return; }
    }
    const { error: err } = await supabase.from("prestas").insert({ id: userId, slug, name: name.trim(), email });
    setBusy(false);
    if (err) { setError(err.code === "23505" ? "Ce lien est déjà pris. Essaie une variante." : "Impossible de créer ton espace. Réessaie dans un instant."); return; }
    onDone();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-stone-600 text-center">Dernière étape : comment s&apos;appelle ton activité ?</p>
      <div>
        <label className="text-xs font-medium text-stone-500">Nom du salon ou de l&apos;activité</label>
        <input value={name} onChange={e => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} placeholder="Sophie Beauté" className={`${input} mt-1`} autoFocus />
      </div>
      <div>
        <label className="text-xs font-medium text-stone-500">Ton lien de réservation</label>
        <div className="flex items-center border border-stone-200 rounded-xl bg-white mt-1 focus-within:border-accent-500">
          <span className="pl-4 text-sm text-stone-400">bookmeagain.com/</span>
          <input value={slug} onChange={e => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} placeholder="sophie-beaute" className="flex-1 py-3 pr-4 text-sm text-accent-700 bg-transparent focus:outline-none" />
        </div>
      </div>
      <div>
        <label className="text-xs font-medium text-stone-500">Mot de passe <span className="font-normal text-stone-400">(facultatif)</span></label>
        <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="8 caractères minimum" className={`${input} mt-1`} />
        <p className="text-xs text-stone-400 mt-1">
          {password && !pwOk ? <span className="text-red-600">8 caractères minimum.</span> : "Pour te connecter dans l'app mobile avec ton email et ce mot de passe. Sans mot de passe, tu te connectes avec un code reçu par email."}
        </p>
      </div>
      <button onClick={submit} disabled={busy || !valid} className={primary}>{busy ? "Création…" : "Créer mon espace"}</button>
      {error && <p className="text-sm text-red-600 text-center">{error}</p>}
      <p className="text-xs text-stone-400 text-center">Tu pourras tout modifier ensuite dans Réglages. En créant ton espace, tu acceptes la <a href="/privacy" target="_blank" className="underline">politique de confidentialité</a>.</p>
    </div>
  );
}

// ── Petits composants partagés ───────────────────────────
export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-surface border border-stone-200 rounded-2xl p-5 sm:p-6 ${className}`}>
      {title && <h2 className="font-head text-base font-semibold text-stone-900 mb-4">{title}</h2>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub, delta, hero }: { label: string; value: string; sub?: string; delta?: number | null; hero?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 sm:p-5 ${hero ? "bg-accent-600 text-on-accent" : "bg-surface border border-stone-200"}`}>
      <p className={`text-xs ${hero ? "opacity-80" : "text-stone-500"}`}>{label}</p>
      <p className={`font-head text-2xl sm:text-[28px] font-semibold mt-1.5 tabular-nums ${hero ? "" : "text-stone-900"}`}>{value}</p>
      <div className="flex items-center gap-2 mt-1 text-xs">
        {delta !== undefined && delta !== null && Number.isFinite(delta) && (
          <span className={`rounded-full px-1.5 py-0.5 font-medium ${hero ? "bg-white/20" : delta >= 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>{delta >= 0 ? "+" : "−"}{Math.abs(Math.round(delta * 100))} %</span>
        )}
        {sub && <span className={hero ? "opacity-80" : "text-stone-400"}>{sub}</span>}
      </div>
    </div>
  );
}
