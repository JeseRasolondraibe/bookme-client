// Données de l'espace presta web. Tout est lu avec la session de la presta :
// la RLS « Prestas can read bookings » limite déjà la lecture à ses propres RDV.
// booked_at est une heure murale (Paris) stockée en +00:00 : on lit toujours
// les composantes UTC, sans conversion de fuseau.

export type Booking = {
  id: string;
  booked_at: string;
  status: "confirmed" | "pending" | "cancelled" | string;
  price: number | null;
  duration_min: number | null;
  service_id: string | null;
  service_name: string | null;
  client_name: string | null;
  client_email: string | null;
  client_phone: string | null;
  deposit_amount: number | null;
  deposit_status: string | null;
  location_label: string | null;
};

export const BOOKING_COLUMNS =
  "id, booked_at, status, price, duration_min, service_id, service_name, client_name, client_email, client_phone, deposit_amount, deposit_status, location_label";

export const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** « Maintenant » en heure murale de Paris, exprimé comme une date UTC (même convention que booked_at). */
export function parisNow(): Date {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const g = (t: string) => Number(p.find(x => x.type === t)!.value);
  return new Date(Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")));
}

export const wall = (b: Booking) => new Date(b.booked_at);
/** 0 = lundi … 6 = dimanche (convention du projet). */
export const dow = (d: Date) => (d.getUTCDay() + 6) % 7;
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
export const monthKey = (d: Date) => d.toISOString().slice(0, 7);
export const amount = (b: Booking) => Number(b.price ?? 0);
export const isDone = (b: Booking, now: Date) => b.status === "confirmed" && wall(b) <= now;

export function fmtEuros(n: number) {
  return n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
}
export function fmtDate(d: Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return d.toLocaleDateString("fr-FR", { ...opts, timeZone: "UTC" });
}
export function fmtTime(d: Date) {
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}
export const pct = (n: number) => `${Math.round(n * 100)} %`;

/** Identifie une cliente : email, sinon téléphone, sinon nom. */
export function clientKey(b: Booking) {
  const email = b.client_email?.trim().toLowerCase();
  if (email) return `e:${email}`;
  const phone = b.client_phone?.replace(/\D/g, "").replace(/^33/, "0");
  if (phone) return `p:${phone}`;
  return `n:${(b.client_name ?? "?").trim().toLowerCase()}`;
}

// ── Périodes ─────────────────────────────────────────────
export type PeriodId = "month" | "prev-month" | "3m" | "12m" | "year";
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "month", label: "Ce mois" },
  { id: "prev-month", label: "Mois dernier" },
  { id: "3m", label: "3 derniers mois" },
  { id: "12m", label: "12 derniers mois" },
  { id: "year", label: "Cette année" },
];

export type Range = { start: Date; end: Date };

export function periodRange(id: PeriodId, now: Date): { cur: Range; prev: Range } {
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  const M = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1));
  switch (id) {
    case "month": return { cur: { start: M(y, m), end: M(y, m + 1) }, prev: { start: M(y, m - 1), end: M(y, m) } };
    case "prev-month": return { cur: { start: M(y, m - 1), end: M(y, m) }, prev: { start: M(y, m - 2), end: M(y, m - 1) } };
    case "3m": return { cur: { start: M(y, m - 2), end: M(y, m + 1) }, prev: { start: M(y, m - 5), end: M(y, m - 2) } };
    case "12m": return { cur: { start: M(y, m - 11), end: M(y, m + 1) }, prev: { start: M(y, m - 23), end: M(y, m - 11) } };
    case "year": return { cur: { start: M(y, 0), end: M(y + 1, 0) }, prev: { start: M(y - 1, 0), end: M(y, 0) } };
  }
}

export const inRange = (b: Booking, r: Range) => { const d = wall(b); return d >= r.start && d < r.end; };

// ── Statistiques ─────────────────────────────────────────
export type Stats = {
  revenueDone: number; revenueUpcoming: number;
  countDone: number; countUpcoming: number; countCancelled: number;
  avgTicket: number; cancelRate: number;
  bookedMinutes: number;
  newClients: number; returningClients: number;
  depositsPaid: number; depositsKept: number;
  byService: { name: string; count: number; revenue: number }[];
  heat: number[][]; // [jour][heure 0-23] nombre de RDV
};

export function computeStats(all: Booking[], r: Range, now: Date): Stats {
  const rows = all.filter(b => inRange(b, r));
  const confirmed = rows.filter(b => b.status === "confirmed");
  const done = confirmed.filter(b => wall(b) <= now);
  const upcoming = confirmed.filter(b => wall(b) > now);
  const cancelled = rows.filter(b => b.status === "cancelled");

  // Première visite de chaque cliente, sur tout l'historique chargé.
  const first = new Map<string, number>();
  for (const b of all) {
    if (b.status !== "confirmed") continue;
    const k = clientKey(b), t = wall(b).getTime();
    if (!first.has(k) || t < first.get(k)!) first.set(k, t);
  }
  const clients = new Set(confirmed.map(clientKey));
  let newClients = 0;
  for (const k of clients) { const t = first.get(k)!; if (t >= r.start.getTime() && t < r.end.getTime()) newClients++; }

  const svc = new Map<string, { name: string; count: number; revenue: number }>();
  for (const b of confirmed) {
    const name = b.service_name ?? "Prestation supprimée";
    const s = svc.get(name) ?? { name, count: 0, revenue: 0 };
    s.count++; s.revenue += amount(b); svc.set(name, s);
  }

  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const b of confirmed) { const d = wall(b); heat[dow(d)][d.getUTCHours()]++; }

  const revenueDone = done.reduce((s, b) => s + amount(b), 0);
  const deposits = rows.filter(b => b.deposit_amount);
  return {
    revenueDone,
    revenueUpcoming: upcoming.reduce((s, b) => s + amount(b), 0),
    countDone: done.length, countUpcoming: upcoming.length, countCancelled: cancelled.length,
    avgTicket: done.length ? revenueDone / done.length : 0,
    cancelRate: confirmed.length + cancelled.length ? cancelled.length / (confirmed.length + cancelled.length) : 0,
    bookedMinutes: confirmed.reduce((s, b) => s + (b.duration_min ?? 0), 0),
    newClients, returningClients: clients.size - newClients,
    depositsPaid: deposits.filter(b => b.deposit_status === "paid").reduce((s, b) => s + Number(b.deposit_amount), 0),
    depositsKept: deposits.filter(b => b.deposit_status === "kept").reduce((s, b) => s + Number(b.deposit_amount), 0),
    byService: [...svc.values()].sort((a, b) => b.revenue - a.revenue),
    heat,
  };
}

/** CA réalisé + à venir par mois sur les 12 derniers mois (mois courant inclus). */
export function monthlyRevenue(all: Booking[], now: Date) {
  const out: { key: string; label: string; done: number; upcoming: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({ key: monthKey(d), label: MONTHS[d.getUTCMonth()], done: 0, upcoming: 0 });
  }
  const idx = new Map(out.map((m, i) => [m.key, i]));
  for (const b of all) {
    if (b.status !== "confirmed") continue;
    const i = idx.get(monthKey(wall(b)));
    if (i === undefined) continue;
    if (wall(b) <= now) out[i].done += amount(b); else out[i].upcoming += amount(b);
  }
  return out;
}

// ── Fichier clientes ─────────────────────────────────────
export type Client = {
  key: string; name: string; email: string | null; phone: string | null;
  visits: number; cancelled: number; spent: number;
  first: Date; last: Date | null; next: Date | null;
  avgGapDays: number | null; favorite: string | null;
  bookings: Booking[];
};

export function buildClients(all: Booking[], now: Date): Client[] {
  const map = new Map<string, Booking[]>();
  for (const b of all) { const k = clientKey(b); (map.get(k) ?? map.set(k, []).get(k)!).push(b); }
  const out: Client[] = [];
  for (const [key, list] of map) {
    list.sort((a, b) => a.booked_at.localeCompare(b.booked_at));
    const conf = list.filter(b => b.status === "confirmed");
    const past = conf.filter(b => wall(b) <= now);
    const future = conf.filter(b => wall(b) > now);
    const latest = list[list.length - 1];
    const gaps = past.slice(1).map((b, i) => (wall(b).getTime() - wall(past[i]).getTime()) / 864e5);
    const fav = new Map<string, number>();
    for (const b of conf) { const n = b.service_name ?? "?"; fav.set(n, (fav.get(n) ?? 0) + 1); }
    out.push({
      key,
      name: latest.client_name?.trim() || "Sans nom",
      email: [...list].reverse().find(b => b.client_email)?.client_email ?? null,
      phone: [...list].reverse().find(b => b.client_phone)?.client_phone ?? null,
      visits: past.length,
      cancelled: list.filter(b => b.status === "cancelled").length,
      spent: past.reduce((s, b) => s + amount(b), 0),
      first: wall(list[0]),
      last: past.length ? wall(past[past.length - 1]) : null,
      next: future.length ? wall(future[0]) : null,
      avgGapDays: gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null,
      favorite: [...fav.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      bookings: list,
    });
  }
  return out;
}

/** Cliente « perdue de vue » : déjà venue, rien de prévu, et absente depuis plus de 2× son rythme habituel (60 j par défaut). */
export function isLapsed(c: Client, now: Date) {
  if (!c.last || c.next) return false;
  const since = (now.getTime() - c.last.getTime()) / 864e5;
  const limit = c.avgGapDays ? Math.max(2 * c.avgGapDays, 30) : 60;
  return since > limit;
}

// ── CSV ──────────────────────────────────────────────────
export function toCsv(rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "number" ? String(v).replace(".", ",") : v;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Séparateur « ; » et BOM : Excel français ouvre le fichier correctement.
  return "﻿" + rows.map(r => r.map(cell).join(";")).join("\r\n");
}

export function download(name: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
