"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// iPhone de la page d'accueil : copie de l'écran Agenda de l'app iOS
// (app/(app)/agenda.tsx, thème Épuré de lib/theme.ts), avec des RDV fictifs.
// On peut faire défiler l'écran et changer de jour. Tant que personne n'y touche,
// l'écran défile tout seul lentement (aller-retour) ; la première interaction l'arrête.

const C = {
  bg: "#FFFFFF", surface: "#F5F5F8", surface2: "#ECECF2", border: "#E6E6EC",
  text: "#111114", muted: "#5E5F6E",
  accent: "#3B3BD6", onAccent: "#FFFFFF", accentSoft: "#EDEDFD", accentText: "#3434C4",
  success: "#0F6B47", successBg: "#DDF5E9",
};

type Rdv = { time: string; end: string; service: string; client: string; price: string; min: number; done?: boolean };

// Semaine affichée à partir d'aujourd'hui, comme dans l'app (lundi 7 décembre).
const WEEK = [
  { letter: "L", num: 7 }, { letter: "M", num: 8 }, { letter: "M", num: 9 }, { letter: "J", num: 10 },
  { letter: "V", num: 11 }, { letter: "S", num: 12 }, { letter: "D", num: 13 },
];

const DAYS: Record<number, Rdv[]> = {
  7: [
    { time: "09:30", end: "10:30", service: "Semi-permanent mains", client: "Camille D.", price: "45 €", min: 60, done: true },
    { time: "11:00", end: "12:30", service: "Pose gel complète", client: "Léa M.", price: "60 €", min: 90 },
    { time: "14:00", end: "15:00", service: "Remplissage gel", client: "Sarah B.", price: "40 €", min: 60 },
    { time: "15:30", end: "16:15", service: "Beauté des pieds", client: "Nadia K.", price: "35 €", min: 45 },
    { time: "17:00", end: "18:00", service: "Semi-permanent mains", client: "Julie P.", price: "45 €", min: 60 },
  ],
  8: [
    { time: "10:00", end: "11:30", service: "Pose gel complète", client: "Inès R.", price: "60 €", min: 90 },
    { time: "14:30", end: "15:30", service: "Semi-permanent mains", client: "Emma L.", price: "45 €", min: 60 },
  ],
  9: [{ time: "13:00", end: "14:00", service: "Remplissage gel", client: "Chloé T.", price: "40 €", min: 60 }],
  10: [
    { time: "09:00", end: "10:00", service: "Semi-permanent mains", client: "Manon G.", price: "45 €", min: 60 },
    { time: "11:00", end: "11:45", service: "Beauté des pieds", client: "Lucie F.", price: "35 €", min: 45 },
    { time: "16:00", end: "17:30", service: "Pose gel complète", client: "Anaïs V.", price: "60 €", min: 90 },
  ],
  11: [{ time: "15:00", end: "16:00", service: "Remplissage gel", client: "Sofia H.", price: "40 €", min: 60 }],
  12: [
    { time: "10:00", end: "11:00", service: "Semi-permanent mains", client: "Zoé A.", price: "45 €", min: 60 },
    { time: "11:30", end: "13:00", service: "Pose gel complète", client: "Rose N.", price: "60 €", min: 90 },
  ],
};

const DAY_NAMES: Record<number, string> = { 7: "Lundi 7 décembre", 8: "Mardi 8 décembre", 9: "Mercredi 9 décembre", 10: "Jeudi 10 décembre", 11: "Vendredi 11 décembre", 12: "Samedi 12 décembre", 13: "Dimanche 13 décembre" };

const euros = (list: Rdv[]) => `${list.reduce((s, r) => s + parseInt(r.price, 10), 0)} €`;
const dur = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

// Icônes au trait (équivalents des Ionicons « outline » de l'app).
function Ico({ children, size = 18, color = C.text }: { children: ReactNode; size?: number; color?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  );
}
const I = {
  images: <><rect x="3" y="5" width="15" height="13" rx="2" /><path d="M7 2h13a1 1 0 0 1 1 1v12" /><path d="m3 15 4-4 4 4" /></>,
  share: <><path d="M12 3v12" /><path d="m8 7 4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  fwd: <path d="m9 18 6-6-6-6" />,
  call: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />,
  sms: <><path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></>,
  cal: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  tag: <><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
  people: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  mega: <><path d="m3 11 18-5v12L3 14v-3Z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
};

// ── Autres onglets (copies de services.tsx, clients.tsx, marketing.tsx, profile.tsx) ──
const card = "rounded-2xl border";
const cardStyle = { background: C.surface, borderColor: C.border };
const Title = ({ children }: { children: ReactNode }) => <p className="text-[21px] font-bold tracking-[-0.5px]">{children}</p>;
const Section = ({ children }: { children: ReactNode }) => (
  <p className="mt-1 text-[11.5px] font-bold uppercase tracking-[0.8px]" style={{ color: C.muted }}>{children}</p>
);
function Switch({ on }: { on: boolean }) {
  return (
    <span className="relative inline-block h-[28px] w-[46px] flex-none rounded-full" style={{ background: on ? C.accent : "#DCDCE4" }}>
      <span className="absolute top-[2px] h-6 w-6 rounded-full bg-white shadow" style={{ left: on ? 20 : 2 }} />
    </span>
  );
}
function Toggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  return <button type="button" onClick={() => setOn(!on)} aria-pressed={on}><Switch on={on} /></button>;
}

const SERVICES = [
  { name: "Semi-permanent mains", meta: "1 h · 45 €", color: "#F3D9E1", on: true },
  { name: "Pose gel complète", meta: "1 h 30 · 60 €", color: "#E9E6FB", on: true },
  { name: "Remplissage gel", meta: "1 h · 40 €", color: "#F7E7D6", on: true },
  { name: "Beauté des pieds", meta: "45 min · 35 €", color: "#DDF5E9", on: true },
  { name: "Nail art (par ongle)", meta: "15 min · 5 €", color: "#FEF1DC", on: false },
];
function Services() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Title>Prestations</Title>
          <p className="text-[11.5px]" style={{ color: C.muted }}>Ce que tes client(e)s peuvent réserver</p>
        </div>
        <span className="flex min-h-10 items-center gap-1 rounded-xl px-3 text-[12.5px] font-bold" style={{ background: C.accent, color: C.onAccent }}>+ Ajouter</span>
      </div>
      <div className={`${card} px-3`} style={cardStyle}>
        {SERVICES.map((x, i) => (
          <div key={x.name} className="flex items-center gap-3 py-3" style={i > 0 ? { borderTop: `1px solid ${C.border}` } : undefined}>
            <span className="h-12 w-12 flex-none rounded-xl" style={{ background: x.color, opacity: x.on ? 1 : 0.4 }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold" style={{ color: x.on ? C.text : C.muted }}>{x.name}</p>
              <p className="text-[11.5px]" style={{ color: C.muted }}>{x.meta}</p>
              {!x.on && <p className="text-[11px]" style={{ color: C.muted }}>Masquée de ta page</p>}
            </div>
            <Toggle initial={x.on} />
          </div>
        ))}
      </div>
    </div>
  );
}

const CLIENTS = [
  { n: "Camille D.", sub: "5 visites · dernière il y a 2 sem.", fid: true },
  { n: "Léa M.", sub: "Prochain RDV lundi 11:00", fid: true },
  { n: "Sarah B.", sub: "3 visites · dernière il y a 1 mois", fid: true },
  { n: "Nadia K.", sub: "Prochain RDV lundi 15:30", fid: false },
  { n: "Julie P.", sub: "À relancer · 52 jours sans visite", fid: false, warn: true },
  { n: "Emma L.", sub: "Nouvelle cliente", fid: false },
  { n: "Chloé T.", sub: "2 visites · dernière il y a 3 sem.", fid: false },
];
function Clients() {
  const [seg, setSeg] = useState("Client(e)s");
  const [f, setF] = useState("Tous");
  const shown = CLIENTS.filter(c => f === "Tous" || (f === "Fidèles" && c.fid) || (f === "À relancer" && c.warn) || (f === "Nouveaux" && c.sub.startsWith("Nouvelle")));
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex rounded-xl p-[3px]" style={{ background: C.surface2 }}>
        {["Client(e)s", "Messages"].map(v => (
          <button key={v} type="button" onClick={() => setSeg(v)} className="flex flex-1 items-center justify-center gap-1.5 rounded-[10px] py-2 text-[12.5px] font-semibold"
            style={seg === v ? { background: C.surface, color: C.accentText } : { color: C.muted }}>
            {v}{v === "Messages" && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold" style={{ background: C.accent, color: C.onAccent }}>3</span>}
          </button>
        ))}
      </div>
      {seg === "Messages" ? (
        <div className="flex flex-col gap-2">
          {[["Léa M.", "Est-ce que je peux venir 10 min plus tôt ?", true], ["Nadia K.", "Merci beaucoup, à lundi !", true], ["Camille D.", "Vous faites aussi le nail art ?", true], ["Sarah B.", "Parfait, merci !", false]].map(([n, m, u]) => (
            <div key={String(n)} className="flex items-center gap-3 rounded-2xl border p-3" style={cardStyle}>
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-[11.5px] font-semibold" style={{ background: C.accentSoft, color: C.accentText }}>{String(n).slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">{n}</p>
                <p className="truncate text-[11.5px]" style={{ color: u ? C.text : C.muted, fontWeight: u ? 600 : 400 }}>{m}</p>
              </div>
              {u && <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.accent }} />}
            </div>
          ))}
        </div>
      ) : (
        <>
          <Title>Client(e)s</Title>
          <div className="flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[12.5px]" style={{ ...cardStyle, color: C.muted }}>
            <Ico size={16} color={C.muted}><><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></></Ico>Nom, email ou téléphone
          </div>
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
            {[["Tous", 7], ["Fidèles", 3], ["À relancer", 1], ["Nouveaux", 1]].map(([l, n]) => (
              <button key={String(l)} type="button" onClick={() => setF(String(l))} className="flex-none rounded-full border px-3 py-1.5 text-[11.5px] font-semibold"
                style={f === l ? { background: C.accent, borderColor: C.accent, color: C.onAccent } : { ...cardStyle, color: C.text }}>{l} {n}</button>
            ))}
          </div>
          {shown.map(c => (
            <div key={c.n} className="flex items-center gap-3 rounded-2xl border p-3" style={cardStyle}>
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-[11.5px] font-semibold" style={{ background: C.accentSoft, color: C.accentText }}>{c.n.slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold">{c.n}</p>
                <p className="truncate text-[11px]" style={{ color: c.warn ? "#8A4B00" : C.muted }}>{c.sub}</p>
              </div>
              {c.fid && <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: C.successBg, color: C.success }}>Fidèle</span>}
              <Ico size={16} color={C.muted}>{I.fwd}</Ico>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function Marketing() {
  return (
    <div className="flex flex-col gap-3.5">
      <div>
        <Title>Marketing</Title>
        <p className="text-[11.5px]" style={{ color: C.muted }}>Des emails qui ramènent tes client(e)s, envoyés tout seuls.</p>
      </div>
      <Section>Ce mois-ci</Section>
      <div className="flex gap-2">
        {[["340 €", "CA généré"], ["8", "RDV ramenés"], ["3/4", "trous remplis"]].map(([v, l]) => (
          <div key={l} className="flex-1 rounded-2xl border p-3" style={cardStyle}>
            <p className="text-[17px] font-bold tracking-[-0.4px]">{v}</p>
            <p className="text-[11px]" style={{ color: C.muted }}>{l}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3 rounded-2xl border p-3.5" style={cardStyle}>
        <Ico size={22} color="#8A4B00"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" /></Ico>
        <div className="flex-1">
          <p className="text-[13.5px] font-semibold">Vente flash</p>
          <p className="text-[11px]" style={{ color: C.muted }}>Remplis les trous de demain avec une remise sur ces créneaux.</p>
        </div>
        <Ico size={16} color={C.muted}>{I.fwd}</Ico>
      </div>
      <Section>Parcours automatiques</Section>
      {[["Rappel du rythme", "« Il est temps de refaire » quand le délai fixé sur la prestation est atteint.", true], ["Tu nous manques", "Pour les client(e)s sans visite ni RDV depuis 45 jours.", true]].map(([l, sub, on]) => (
        <div key={String(l)} className="flex items-center gap-3 rounded-2xl border p-3.5" style={cardStyle}>
          <div className="flex-1">
            <p className="text-[13.5px] font-semibold">{l}</p>
            <p className="text-[11px]" style={{ color: C.muted }}>{sub}</p>
          </div>
          <Toggle initial={Boolean(on)} />
        </div>
      ))}
    </div>
  );
}

function Profile() {
  const [copied, setCopied] = useState(false);
  const settings = ["Mon agenda", "Apparence", "Lieux d'exercice", "Acomptes", "Moyens de paiement", "Règles de prix", "Questions de suivi", "Rappels SMS", "Notifications"];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Title>Mon lien</Title>
        <span className="text-[12.5px] font-semibold" style={{ color: C.accentText }}>Voir ma page</span>
      </div>
      <div className="overflow-hidden rounded-2xl" style={{ background: C.accent, color: C.onAccent }}>
        <div className="flex h-20 items-center justify-center text-[20px] font-bold" style={{ background: "rgba(255,255,255,0.15)" }}>MI</div>
        <div className="p-4">
          <p className="text-[16px] font-bold">Maison Inès</p>
          <p className="text-[11.5px] opacity-90">bookmeagain.com/maison-ines</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setCopied(true)} className="flex min-h-10 flex-1 items-center justify-center rounded-xl text-[12.5px] font-semibold" style={{ background: "rgba(255,255,255,0.18)" }}>
              {copied ? "Copié !" : "Copier"}
            </button>
            <span className="flex min-h-10 flex-[1.4] items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-bold" style={{ background: C.bg, color: C.accentText }}>
              <Ico size={16} color={C.accentText}>{I.share}</Ico>Partager mon lien
            </span>
          </div>
        </div>
      </div>
      <div className={`${card} p-4`} style={cardStyle}>
        <div className="flex justify-between">
          <p className="text-[13.5px] font-semibold">Ta page est prête à 100 %</p>
          <p className="text-[11.5px]" style={{ color: C.muted }}>5/5</p>
        </div>
        <div className="mt-2 h-1.5 rounded-full" style={{ background: C.accent }} />
      </div>
      <Section>Réglages</Section>
      <div className={`${card} px-4`} style={cardStyle}>
        {settings.map((l, i) => (
          <div key={l} className="flex min-h-12 items-center justify-between text-[13.5px] font-medium" style={i > 0 ? { borderTop: `1px solid ${C.border}` } : undefined}>
            {l}<Ico size={16} color={C.muted}>{I.fwd}</Ico>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePhone() {
  const screen = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState(false);
  const [day, setDay] = useState(7);
  const [seg, setSeg] = useState<"rdv" | "dispos">("rdv");
  const [tab, setTab] = useState("Agenda");
  const go = (t: string) => { setTouched(true); setTab(t); if (screen.current) screen.current.scrollTop = 0; };

  useEffect(() => {
    if (touched) return;
    const el = screen.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, dir = 1, pause = 90, pos = el.scrollTop;
    const step = () => {
      const max = el.scrollHeight - el.clientHeight;
      if (pause > 0) pause--;
      else {
        pos += dir * 0.6;
        if (pos >= max) { pos = max; dir = -1; pause = 120; }
        if (pos <= 0) { pos = 0; dir = 1; pause = 120; }
        el.scrollTop = pos;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [touched]);

  const stop = () => setTouched(true);
  const list = DAYS[day] ?? [];
  const done = list.filter(r => r.done);
  const remaining = list.filter(r => !r.done);
  const hero = remaining[0];
  const rest = remaining.slice(1);
  const later = WEEK.filter(d => d.num > day && DAYS[d.num]).slice(0, 3);
  const isToday = day === 7;

  const iconBtn = "flex h-11 w-11 flex-none items-center justify-center rounded-xl border";
  const sectionTitle = "text-[11.5px] font-bold uppercase tracking-[0.8px]";

  const Row = ({ r }: { r: Rdv }) => (
    <div className="flex min-h-16 items-center gap-3.5 py-2.5">
      <span className="w-[50px] text-[14px] font-bold" style={{ color: r.done ? C.muted : C.text }}>{r.time}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold" style={{ color: r.done ? C.muted : C.text }}>{r.service}</p>
        <p className="truncate text-[11.5px]" style={{ color: C.muted }}>{r.client}</p>
      </div>
      {r.done
        ? <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: C.surface2, color: C.muted }}>Terminé</span>
        : <span className="text-[12.5px] font-bold">{r.price}</span>}
    </div>
  );

  const tabs: { label: string; icon: ReactNode }[] = [
    { label: "Agenda", icon: I.cal }, { label: "Prestations", icon: I.tag },
    { label: "Client(e)s", icon: I.people }, { label: "Marketing", icon: I.mega }, { label: "Profil", icon: I.person },
  ];

  return (
    <div className="w-[300px] h-[620px] rounded-[48px] p-3 shadow-[0_40px_80px_rgba(28,26,46,.25)]" style={{ background: "#1C1A2E" }}>
      <div className="relative flex h-full flex-col overflow-hidden rounded-[38px]"
        style={{ background: C.bg, color: C.text, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
        {/* Barre d'état + Dynamic Island */}
        <div className="relative flex h-11 flex-none items-center justify-between px-7 text-[11.5px] font-semibold">
          <span>9:41</span>
          <div className="absolute left-1/2 top-2 h-7 w-[90px] -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <svg aria-hidden="true" width="17" height="11" viewBox="0 0 17 11" fill={C.text}><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="4.5" y="5" width="3" height="6" rx="1" /><rect x="9" y="2.5" width="3" height="8.5" rx="1" /><rect x="13.5" y="0" width="3" height="11" rx="1" /></svg>
            <svg aria-hidden="true" width="24" height="12" viewBox="0 0 24 12"><rect x=".5" y=".5" width="20" height="11" rx="3" fill="none" stroke={C.text} opacity=".4" /><rect x="2" y="2" width="15" height="8" rx="1.8" fill={C.text} /><rect x="21.5" y="4" width="1.5" height="4" rx=".7" fill={C.text} opacity=".4" /></svg>
          </span>
        </div>

        {/* Écran Agenda */}
        <div ref={screen} onPointerDown={stop} onWheel={stop} onTouchStart={stop}
          className="flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Aperçu interactif de l'agenda de l'app Book Me Again (données fictives)">
          {tab === "Prestations" ? <Services /> : tab === "Client(e)s" ? <Clients /> : tab === "Marketing" ? <Marketing /> : tab === "Profil" ? <Profile /> : (
          <div className="flex flex-col gap-4">
            {/* En-tête */}
            <div className="flex items-center gap-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-medium" style={{ color: C.muted }}>{DAY_NAMES[7]}</p>
                <p className="mt-0.5 text-[21px] font-bold tracking-[-0.5px]">Bonjour Inès</p>
              </div>
              {[I.images, I.share].map((ic, i) => (
                <span key={i} className={iconBtn} style={{ background: C.surface, borderColor: C.border, width: 36, height: 36 }}><Ico size={17}>{ic}</Ico></span>
              ))}
              <span className={`${iconBtn} relative`} style={{ background: C.surface, borderColor: C.border, width: 36, height: 36 }}>
                <Ico size={17}>{I.bell}</Ico>
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 px-1 text-[10px] font-bold"
                  style={{ background: C.accent, color: C.onAccent, borderColor: C.bg }}>2</span>
              </span>
            </div>

            {/* Rendez-vous / Disponibilités */}
            <div className="flex rounded-xl p-[3px]" style={{ background: C.surface2 }}>
              {(["rdv", "dispos"] as const).map(v => (
                <button key={v} type="button" onClick={() => setSeg(v)}
                  className="flex-1 rounded-[10px] py-2 text-[12.5px] font-semibold"
                  style={seg === v ? { background: C.surface, color: C.accentText } : { color: C.muted }}>
                  {v === "rdv" ? "Rendez-vous" : "Disponibilités"}
                </button>
              ))}
            </div>

            {seg === "dispos" ? (
              <div className="flex flex-col gap-2">
                {["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].map((d, i) => (
                  <div key={d} className="flex items-center justify-between rounded-2xl border px-4 py-3" style={{ background: C.surface, borderColor: C.border }}>
                    <span className="text-[13.5px] font-semibold">{d}</span>
                    <span className="text-[11.5px]" style={{ color: i === 6 ? C.muted : C.text }}>{i === 6 ? "Fermé" : i === 5 ? "10:00 – 16:00" : "9:00 – 18:00"}</span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Rappels SMS */}
                {isToday && (
                  <div className="flex min-h-12 items-center gap-2 rounded-2xl px-3.5" style={{ background: C.accentSoft }}>
                    <Ico color={C.accentText}>{I.sms}</Ico>
                    <span className="flex-1 text-[12.5px] font-semibold" style={{ color: C.accentText }}>2 rappels SMS à envoyer pour demain</span>
                    <Ico color={C.accentText}>{I.fwd}</Ico>
                  </div>
                )}

                {/* Semaine */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full opacity-30" style={{ background: C.surface }}><Ico>{I.back}</Ico></span>
                    <span className="text-[12.5px] font-bold">Cette semaine</span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ background: C.surface }}><Ico>{I.fwd}</Ico></span>
                  </div>
                  <div className="flex gap-1">
                    {WEEK.map(d => {
                      const on = d.num === day;
                      return (
                        <button key={d.num} type="button" onClick={() => setDay(d.num)}
                          className="flex flex-1 flex-col items-center gap-1 rounded-[14px] py-2"
                          style={on ? { background: C.accent } : undefined} aria-pressed={on}>
                          <span className="text-[11px] font-semibold" style={{ color: on ? C.onAccent : C.muted }}>{d.letter}</span>
                          <span className="text-[15px] font-bold" style={{ color: on ? C.onAccent : C.text }}>{d.num}</span>
                          <span className="h-[5px] w-[5px] rounded-full" style={{ background: DAYS[d.num] ? (on ? C.onAccent : C.accentText) : "transparent" }} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chiffres du jour */}
                <div className="flex gap-2">
                  {[[String(list.length), "rendez-vous"], [euros(list), "prévus"], [String(done.length), done.length > 1 ? "terminés" : "terminé"]].map(([v, l]) => (
                    <div key={l} className="flex-1 rounded-2xl border p-3" style={{ background: C.surface, borderColor: C.border }}>
                      <p className="text-[17px] font-bold tracking-[-0.4px]">{v}</p>
                      <p className="text-[11px]" style={{ color: C.muted }}>{l}</p>
                    </div>
                  ))}
                </div>

                {/* Prochain RDV */}
                {hero && (
                  <div className="flex flex-col gap-1 rounded-2xl p-[18px]" style={{ background: C.accent, color: C.onAccent }}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10.5px] font-bold uppercase tracking-[0.8px]">{isToday ? "Dans 25 min" : "Premier RDV"}</span>
                      <span className="text-[13.5px] font-bold">{hero.price}</span>
                    </div>
                    <p className="text-[22px] font-bold tracking-[-0.5px]">{hero.time} – {hero.end}</p>
                    <p className="truncate text-[14px] font-semibold">{hero.service} · {hero.client}</p>
                    <p className="text-[11.5px] opacity-90">{dur(hero.min)}</p>
                    <div className="mt-3 flex gap-2">
                      <span className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold" style={{ background: "rgba(255,255,255,0.18)" }}>
                        <Ico size={17} color={C.onAccent}>{I.call}</Ico>Appeler
                      </span>
                      <span className="flex min-h-11 flex-1 items-center justify-center rounded-xl text-[12.5px] font-bold" style={{ background: C.bg, color: C.accentText }}>Voir le RDV</span>
                    </div>
                  </div>
                )}

                {list.length === 0 && (
                  <div className="flex flex-col items-center gap-1.5 rounded-2xl border p-5 text-center" style={{ background: C.surface, borderColor: C.border }}>
                    <p className="text-[14px] font-semibold">Aucun rendez-vous ce jour-là</p>
                    <p className="text-[12.5px]" style={{ color: C.muted }}>Partage ton lien pour remplir ton agenda.</p>
                  </div>
                )}

                {/* Reste du jour */}
                {(rest.length > 0 || done.length > 0) && (
                  <>
                    <p className={sectionTitle} style={{ color: C.muted, marginBottom: -6 }}>{hero ? "Ensuite" : "Ce jour-là"}</p>
                    <div className="rounded-2xl border px-4" style={{ background: C.surface, borderColor: C.border }}>
                      {[...rest, ...done].map((r, i) => (
                        <div key={r.time} style={i > 0 ? { borderTop: `1px solid ${C.border}` } : undefined}><Row r={r} /></div>
                      ))}
                    </div>
                  </>
                )}

                {/* Jours suivants */}
                {later.length > 0 && (
                  <>
                    <p className={sectionTitle} style={{ color: C.muted, marginTop: 8, marginBottom: -6 }}>Prochains jours</p>
                    {later.map(d => (
                      <div key={d.num}>
                        <div className="mb-2 flex items-baseline justify-between">
                          <span className="text-[13.5px] font-semibold">{d.num === 8 ? "Demain" : DAY_NAMES[d.num]}</span>
                          <span className="text-[11.5px]" style={{ color: C.muted }}>{DAYS[d.num].length} RDV</span>
                        </div>
                        <div className="rounded-2xl border px-4" style={{ background: C.surface, borderColor: C.border }}>
                          {DAYS[d.num].map((r, i) => (
                            <div key={r.time} style={i > 0 ? { borderTop: `1px solid ${C.border}` } : undefined}><Row r={r} /></div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
          )}
        </div>

        {/* Barre d'onglets */}
        <div className="flex flex-none border-t pt-1 pb-5" style={{ background: C.bg, borderColor: C.border }}>
          {tabs.map(t => {
            const on = t.label === tab;
            return (
              <button key={t.label} type="button" onClick={() => go(t.label)} aria-pressed={on}
                className="relative flex flex-1 flex-col items-center gap-0.5">
                <Ico size={22} color={on ? C.accentText : C.muted}>{t.icon}</Ico>
                <span className="text-[9.5px] font-semibold" style={{ color: on ? C.accentText : C.muted }}>{t.label}</span>
                {t.label === "Client(e)s" && (
                  <span className="absolute right-2 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold" style={{ background: C.accent, color: C.onAccent }}>3</span>
                )}
              </button>
            );
          })}
        </div>
        {/* Barre d'accueil iOS */}
        <div className="pointer-events-none absolute bottom-1.5 left-1/2 h-[5px] w-28 -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}
