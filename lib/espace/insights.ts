// Conseils de l'espace presta. Règle : un conseil ne s'affiche que s'il repose
// sur assez de données, et jamais plus de 3 à la fois (les plus utiles d'abord).
import { type Booking, DAYS, amount, buildClients, dow, isLapsed, wall } from "./data";

export type Availability = { day_of_week: number; start_time: string; end_time: string };
export type Insight = { id: string; tone: "warning" | "success" | "info"; title: string; body: string; href?: string; cta?: string };

const MIN_WEEKS = 4;
const hm = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

export function computeInsights(all: Booking[], avail: Availability[], now: Date): Insight[] {
  const out: (Insight & { score: number })[] = [];
  const confirmed = all.filter(b => b.status === "confirmed");
  const past = confirmed.filter(b => wall(b) <= now);
  if (past.length < 10) return [];
  const firstDay = wall(past[0]);
  const weeksOfHistory = (now.getTime() - firstDay.getTime()) / (7 * 864e5);

  // 1. Créneau ouvert qui reste vide : bloc de 2 h, ouvert au planning, sans aucun RDV depuis 6 semaines.
  if (weeksOfHistory >= MIN_WEEKS && avail.length) {
    const since = new Date(now.getTime() - 42 * 864e5);
    const recent = confirmed.filter(b => wall(b) >= since && wall(b) <= now);
    let best: { d: number; h: number } | null = null;
    for (const a of avail) {
      const dayCount = recent.filter(b => dow(wall(b)) === a.day_of_week).length;
      if (dayCount < 3) continue; // le jour doit vivre, sinon c'est le jour entier qui est calme
      for (let h = Math.ceil(hm(a.start_time) / 60); h + 2 <= Math.floor(hm(a.end_time) / 60); h += 2) {
        const hit = recent.some(b => dow(wall(b)) === a.day_of_week && wall(b).getUTCHours() >= h && wall(b).getUTCHours() < h + 2);
        if (!hit) { best = { d: a.day_of_week, h }; break; }
      }
      if (best) break;
    }
    if (best) out.push({
      id: "empty-slot", tone: "warning", score: 3,
      title: "Créneau à remplir",
      body: `Tes ${DAYS[best.d].toLowerCase()}. ${best.h}h-${best.h + 2}h sont vides depuis 6 semaines. Une story ou un petit prix sur ce créneau ?`,
      href: "/espace/agenda", cta: "Voir l'agenda",
    });
  }

  // 2. Clientes à relancer.
  const lapsed = buildClients(all, now).filter(c => isLapsed(c, now) && c.visits >= 2);
  if (lapsed.length) out.push({
    id: "lapsed", tone: "success", score: 2 + Math.min(lapsed.length, 5) / 5,
    title: `${lapsed.length} client(e)${lapsed.length > 1 ? "s" : ""} à relancer`,
    body: "Venues au moins deux fois, mais plus revues depuis longtemps et rien de prévu.",
    href: "/espace/clientes?filtre=relancer", cta: "Voir la liste",
  });

  // 3. Prestation la plus rentable à l'heure (au moins 3 prestations avec 3 RDV chacune).
  const svc = new Map<string, { rev: number; min: number; n: number }>();
  for (const b of past) {
    if (!b.service_name || !b.duration_min) continue;
    const s = svc.get(b.service_name) ?? { rev: 0, min: 0, n: 0 };
    s.rev += amount(b); s.min += b.duration_min; s.n++; svc.set(b.service_name, s);
  }
  const ranked = [...svc.entries()].filter(([, s]) => s.n >= 3 && s.min > 0).map(([name, s]) => ({ name, perHour: s.rev / (s.min / 60) })).sort((a, b) => b.perHour - a.perHour);
  if (ranked.length >= 3 && ranked[0].perHour >= ranked[ranked.length - 1].perHour * 1.3) {
    const top = ranked[0], low = ranked[ranked.length - 1];
    out.push({
      id: "per-hour", tone: "info", score: 1.5,
      title: "Ta prestation la plus rentable",
      body: `${top.name} te rapporte ${Math.round(top.perHour)} €/h, contre ${Math.round(low.perHour)} €/h pour ${low.name}. Mets-la en avant sur ta page.`,
    });
  }

  // 4. Mois en avance sur le précédent, au même jour.
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), day = now.getUTCDate();
  const sumBetween = (a: Date, b: Date) => confirmed.filter(x => wall(x) >= a && wall(x) < b).reduce((s, x) => s + amount(x), 0);
  const thisMonth = sumBetween(new Date(Date.UTC(y, m, 1)), new Date(Date.UTC(y, m + 1, 1)));
  const prevSameDay = sumBetween(new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m - 1, day + 1)));
  const prevFull = sumBetween(new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m, 1)));
  if (day >= 7 && prevFull > 0 && thisMonth > prevFull) out.push({
    id: "record", tone: "success", score: 2.5,
    title: "Mois déjà dépassé",
    body: `Avec les RDV réservés, ce mois atteint ${Math.round(thisMonth)} € : plus que tout le mois dernier.`,
  });
  else if (day >= 10 && prevSameDay > 0 && thisMonth < prevSameDay * 0.7) out.push({
    id: "slow", tone: "warning", score: 2.2,
    title: "Mois plus calme",
    body: `${Math.round(thisMonth)} € réservés ce mois, contre ${Math.round(prevSameDay)} € à la même date le mois dernier.`,
  });

  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}
