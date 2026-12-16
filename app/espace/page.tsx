"use client";
import { useMemo, useState } from "react";
import { Card, Kpi, useEspace } from "@/components/espace/EspaceShell";
import Link from "next/link";
import { DAYS, PERIODS, type PeriodId, computeStats, dayKey, fmtDate, fmtEuros, fmtTime, monthlyRevenue, pct, periodRange, wall } from "@/lib/espace/data";
import { type Insight, computeInsights } from "@/lib/espace/insights";

const TONE: Record<Insight["tone"], string> = {
  warning: "bg-amber-50 border-amber-200 text-amber-900",
  success: "bg-green-50 border-green-200 text-green-900",
  info: "bg-accent-50 border-accent-400/40 text-stone-900",
};

function greeting(now: Date) {
  const h = now.getUTCHours();
  return h < 5 ? "Bonsoir" : h < 18 ? "Bonjour" : "Bonsoir";
}

const delta = (cur: number, prev: number) => (prev ? (cur - prev) / prev : null);

export default function StatsPage() {
  const { bookings, now, presta, availabilities } = useEspace();
  const [period, setPeriod] = useState<PeriodId>("month");
  const { cur, prev } = useMemo(() => periodRange(period, now), [period, now]);
  const s = useMemo(() => computeStats(bookings, cur, now), [bookings, cur, now]);
  const p = useMemo(() => computeStats(bookings, prev, now), [bookings, prev, now]);
  const months = useMemo(() => monthlyRevenue(bookings, now), [bookings, now]);
  const maxMonth = Math.max(1, ...months.map(m => m.done + m.upcoming));
  const maxHeat = Math.max(1, ...s.heat.flat());
  const maxSvc = Math.max(1, ...s.byService.map(x => x.revenue));
  // Plage horaire affichée dans la carte de chaleur : heures où il y a eu au moins un RDV (7h-20h par défaut).
  const usedHours = s.heat[0].map((_, h) => h).filter(h => s.heat.some(d => d[h] > 0));
  const hFrom = Math.min(7, ...usedHours), hTo = Math.max(20, ...usedHours);
  const hours = Array.from({ length: hTo - hFrom + 1 }, (_, i) => hFrom + i);

  const totalClients = s.newClients + s.returningClients;
  const insights = useMemo(() => computeInsights(bookings, availabilities, now), [bookings, availabilities, now]);
  const today = bookings.filter(b => b.status !== "cancelled" && dayKey(wall(b)) === dayKey(now));
  const todayCa = today.filter(b => b.status === "confirmed").reduce((t, b) => t + Number(b.price ?? 0), 0);
  const next = today.find(b => wall(b) > now);
  const firstName = (presta.name ?? "").trim().split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-stone-500 first-letter:uppercase">{fmtDate(now, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="font-head text-3xl sm:text-4xl font-semibold text-stone-900 mt-1">{greeting(now)}{firstName ? ` ${firstName}` : ""}</h1>
          <p className="text-stone-500 mt-1">
            {today.length ? `${today.length} rendez-vous aujourd'hui${next ? `, prochain à ${fmtTime(wall(next))}` : ""}.` : "Pas de rendez-vous aujourd'hui."}
          </p>
        </div>
        <div className="flex flex-wrap gap-1 bg-surface border border-stone-200 rounded-full p-1">
          {PERIODS.map(x => (
            <button key={x.id} onClick={() => setPeriod(x.id)}
              className={`px-3.5 py-1.5 rounded-full text-sm transition-colors ${period === x.id ? "bg-accent-600 text-on-accent" : "text-stone-600 hover:bg-stone-100"}`}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Kpi hero label="CA réalisé" value={fmtEuros(s.revenueDone)} delta={delta(s.revenueDone, p.revenueDone)} />
        <Kpi label="CA à venir (réservé)" value={fmtEuros(s.revenueUpcoming)} sub={`${s.countUpcoming} RDV`} />
        <Kpi label="RDV honorés" value={String(s.countDone)} delta={delta(s.countDone, p.countDone)} />
        <Kpi label="Panier moyen" value={fmtEuros(s.avgTicket)} delta={delta(s.avgTicket, p.avgTicket)} />
        <Kpi label="Taux d'annulation" value={pct(s.cancelRate)} sub={`${s.countCancelled} annulé${s.countCancelled > 1 ? "s" : ""}`} />
        <Kpi label="Temps réservé" value={`${Math.floor(s.bookedMinutes / 60)} h ${String(s.bookedMinutes % 60).padStart(2, "0")}`} delta={delta(s.bookedMinutes, p.bookedMinutes)} />
        <Kpi label="Nouveaux/nouvelles client(e)s" value={String(s.newClients)} sub={totalClients ? `${pct(s.newClients / totalClients)} des client(e)s` : undefined} delta={delta(s.newClients, p.newClients)} />
        <Kpi label="Acomptes encaissés" value={fmtEuros(s.depositsPaid + s.depositsKept)} sub={s.depositsKept ? `dont ${fmtEuros(s.depositsKept)} gardés` : undefined} />
      </div>

      <div className="grid xl:grid-cols-[1fr_340px] gap-6 items-start">
      <div className="flex flex-col gap-6 min-w-0">
      {insights.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {insights.map(i => (
            <div key={i.id} className={`border rounded-2xl p-4 ${TONE[i.tone]}`}>
              <p className="font-semibold text-sm">{i.title}</p>
              <p className="text-sm mt-1 opacity-80 leading-relaxed">{i.body}</p>
              {i.href && <Link href={i.href} className="inline-block text-sm font-medium underline underline-offset-2 mt-2">{i.cta} →</Link>}
            </div>
          ))}
        </div>
      )}
      <Card title="Chiffre d'affaires sur 12 mois">
        <div className="flex items-end gap-2 h-48">
          {months.map(m => (
            <div key={m.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group">
              <span className="text-[10px] text-stone-500 opacity-0 group-hover:opacity-100 tabular-nums whitespace-nowrap">{fmtEuros(m.done + m.upcoming)}</span>
              <div className="w-full flex flex-col justify-end rounded-t-lg overflow-hidden" style={{ height: `${((m.done + m.upcoming) / maxMonth) * 100}%` }}>
                <div className="bg-accent-400" style={{ height: `${(m.upcoming / Math.max(1, m.done + m.upcoming)) * 100}%` }} />
                <div className="bg-accent-600 flex-1" />
              </div>
              <span className="text-[11px] text-stone-500">{m.label}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-4 mt-3 text-xs text-stone-500">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-accent-600" />Réalisé</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-accent-400" />Réservé, à venir</span>
        </div>
      </Card>
      </div>

      <Card className="xl:sticky xl:top-8">
        <div className="flex justify-between items-baseline mb-3">
          <h2 className="font-head text-base font-semibold text-stone-900">Aujourd&apos;hui</h2>
          {todayCa > 0 && <span className="text-sm text-stone-500 tabular-nums">{fmtEuros(todayCa)}</span>}
        </div>
        {today.length === 0 ? <p className="text-sm text-stone-400 py-6 text-center">Journée libre.</p> : (
          <ul className="flex flex-col">
            {today.map(b => {
              const past = wall(b) <= now;
              return (
                <li key={b.id} className={`flex gap-3 py-3 border-b border-stone-100 last:border-0 ${past ? "opacity-50" : ""}`}>
                  <span className="text-sm font-semibold tabular-nums text-accent-700 w-12 shrink-0">{fmtTime(wall(b))}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-stone-900 truncate">{b.client_name}</p>
                    <p className="text-xs text-stone-500 truncate">{b.service_name}{b.status === "pending" ? " · acompte en attente" : ""}</p>
                  </div>
                  {b.price != null && <span className="text-sm text-stone-500 tabular-nums">{fmtEuros(Number(b.price))}</span>}
                </li>
              );
            })}
          </ul>
        )}
        <Link href="/espace/agenda" className="block text-center text-sm text-accent-600 font-medium mt-3">Voir la semaine →</Link>
      </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Prestations les plus rentables">
          {s.byService.length === 0 ? <p className="text-sm text-stone-400">Aucun RDV sur la période.</p> : (
            <ul className="flex flex-col gap-3">
              {s.byService.slice(0, 8).map(x => (
                <li key={x.name}>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-800 truncate pr-2">{x.name}</span>
                    <span className="text-stone-500 tabular-nums shrink-0">{x.count} RDV · <strong className="text-stone-900">{fmtEuros(x.revenue)}</strong></span>
                  </div>
                  <div className="h-2 bg-stone-100 rounded-full mt-1.5"><div className="h-2 bg-accent-600 rounded-full" style={{ width: `${(x.revenue / maxSvc) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Heures de pointe">
          <div className="overflow-x-auto">
            <table className="text-[11px] text-stone-500 border-separate border-spacing-0.5">
              <thead><tr><th />{hours.map(h => <th key={h} className="font-normal w-6">{h}h</th>)}</tr></thead>
              <tbody>
                {DAYS.map((d, i) => (
                  <tr key={d}>
                    <td className="pr-2">{d}</td>
                    {hours.map(h => {
                      const v = s.heat[i][h];
                      return <td key={h} title={`${d} ${h}h : ${v} RDV`} className="w-6 h-6 rounded"
                        style={{ background: v ? `color-mix(in srgb, var(--t-accent) ${15 + (v / maxHeat) * 85}%, transparent)` : "var(--color-stone-100, #f5f5f4)" }} />;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-stone-400 mt-3">Début des RDV confirmés sur la période. Les cases vides sont des créneaux à remplir (promo, story…).</p>
        </Card>
      </div>

      <Card title="Fidélité">
        <div className="grid sm:grid-cols-3 gap-4 text-sm">
          <div><p className="text-stone-500">Client(e)s sur la période</p><p className="text-xl font-semibold text-stone-900">{totalClients}</p></div>
          <div><p className="text-stone-500">Dont déjà venues avant</p><p className="text-xl font-semibold text-stone-900">{s.returningClients} {totalClients > 0 && <span className="text-sm font-normal text-stone-400">({pct(s.returningClients / totalClients)})</span>}</p></div>
          <div><p className="text-stone-500">Nouvelles</p><p className="text-xl font-semibold text-stone-900">{s.newClients}</p></div>
        </div>
      </Card>
    </div>
  );
}
