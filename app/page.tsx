import type { Metadata } from "next";
import type { ReactNode } from "react";
import HomePhone from "@/components/HomePhone";
import { CalendarBackdrop, PhoneNotifications, RotatingTrade, Tilt } from "@/components/HomeEffects";

// Page d'accueil de bookmeagain.com — piste A (06/12/2026) :
// tout tient dans un écran sur ordinateur, peu de texte, un téléphone qui montre
// la page de réservation, le prix discret sous le bouton.

export const metadata: Metadata = {
  title: "Book Me Again – La réservation en ligne des prestataires indépendant(e)s",
  description:
    "Votre page de réservation, des acomptes sans commission, des rappels automatiques et une compta prête pour l'URSSAF. 2 mois offerts, puis 13,99 € par mois.",
};

const SIGNUP = "/espace?inscription";
const INK = "#1C1A2E";
const BRAND = "#534AB7";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={BRAND}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      {children}
    </svg>
  );
}

const POINTS: { label: string; icon: ReactNode }[] = [
  { label: "Acomptes, 0 % de commission", icon: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></> },
  { label: "Rappels automatiques", icon: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></> },
  { label: "Synchro Google & iPhone", icon: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></> },
  { label: "Compta prête pour l'URSSAF", icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></> },
];

export default function Home() {
  return (
    <main className="relative overflow-hidden min-h-screen lg:h-screen lg:min-h-[760px] flex flex-col bg-[#F6F4FB] px-5 py-6 sm:px-10 lg:px-20 lg:py-10"
      style={{ color: INK, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <link rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />

      <CalendarBackdrop />

      <header className="relative flex items-center justify-between gap-4">
        <span className="text-xl sm:text-2xl font-bold" style={{ fontFamily: "Fraunces, serif" }}>Book Me Again</span>
        <nav className="flex items-center gap-4 sm:gap-7 text-sm sm:text-[15px] font-medium">
          <a href="/espace" className="text-[#4A4760] hover:text-[#1C1A2E]">Se connecter</a>
          <a href={SIGNUP} className="hidden sm:inline-block rounded-full px-[18px] py-2.5 font-semibold text-white" style={{ background: INK }}>
            Créer ma page
          </a>
        </nav>
      </header>

      <div className="relative flex-1 flex flex-col lg:flex-row items-center gap-12 lg:gap-20 py-10 lg:py-0">
        <div className="flex-1 flex flex-col gap-7">
          <span className="self-start rounded-full bg-[#E9E6FB] px-3.5 py-2 text-sm font-semibold text-[#3D3590]">
            Pensé pour les indépendant(e)s <RotatingTrade />
          </span>
          <h1 className="m-0 text-[44px] sm:text-6xl xl:text-[72px] leading-[1.02] tracking-tight font-bold" style={{ fontFamily: "Fraunces, serif" }}>
            Vos client(e)s réservent.<br />Vous, vous travaillez.
          </h1>
          <ul className="grid sm:grid-cols-2 gap-3.5 max-w-[560px]">
            {POINTS.map(p => (
              <li key={p.label} className="flex items-center gap-3 rounded-2xl bg-white px-[18px] py-4 font-semibold">
                <Icon>{p.icon}</Icon>
                {p.label}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-5">
            <a href={SIGNUP} className="rounded-2xl px-7 py-[18px] text-[17px] font-bold text-white hover:opacity-90" style={{ background: BRAND }}>
              Profiter de 2 mois offerts
            </a>
            <p className="text-sm text-[#6B6880]">
              <b style={{ color: INK }}>2 mois offerts</b>, puis 13,99 €/mois<br />
              TVA non applicable · sans engagement
            </p>
          </div>
        </div>
        <div className="relative flex-none flex justify-center lg:w-[420px]">
          <PhoneNotifications />
          <Tilt><HomePhone /></Tilt>
        </div>
      </div>

      <footer className="relative flex flex-wrap gap-4 text-xs text-[#6B6880]">
        <span>© {new Date().getFullYear()} Book Me Again</span>
        <a href="/privacy" className="hover:text-[#1C1A2E]">Confidentialité</a>
        <a href="/abonnement" className="hover:text-[#1C1A2E]">Mon abonnement</a>
      </footer>
    </main>
  );
}
