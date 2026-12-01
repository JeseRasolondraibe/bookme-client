"use client";
import { useMemo, useState } from "react";
import { Card, Kpi, useEspace } from "@/components/espace/EspaceShell";
import { DAYS, PERIODS, type PeriodId, computeStats, fmtEuros, monthlyRevenue, pct, periodRange } from "@/lib/espace/data";

const delta = (cur: number, prev: number) => (prev ? (cur - prev) / prev : null);

export default function StatsPage() {
  const { bookings, now } = useEspace();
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Statistiques</h1>
          <p className="text-sm text-stone-500">Comparé à la période précédente de même durée.</p>
        </div>
        <div className="flex flex-wrap gap-1 bg-white border border-stone-200 rounded-xl p-1">
          {PERIODS.map(x => (
            <button key={x.id} onClick={() => setPeriod(x.id)}
              className={`px-3 py-1.5 rounded-lg text-sm ${period === x.id ? "bg-accent-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}>
              {x.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi label="CA réalisé" value={fmtEuros(s.revenueDone)} delta={delta(s.revenueDone, p.revenueDone)} />
        <Kpi label="CA à venir (réservé)" value={fmtEuros(s.revenueUpcoming)} sub={`${s.countUpcoming} RDV`} />
        <Kpi label="RDV honorés" value={String(s.countDone)} delta={delta(s.countDone, p.countDone)} />
        <Kpi label="Panier moyen" value={fmtEuros(s.avgTicket)} delta={delta(s.avgTicket, p.avgTicket)} />
        <Kpi label="Taux d'annulation" value={pct(s.cancelRate)} sub={`${s.countCancelled} annulé${s.countCancelled > 1 ? "s" : ""}`} />
        <Kpi label="Temps réservé" value={`${Math.floor(s.bookedMinutes / 60)} h ${String(s.bookedMinutes % 60).padStart(2, "0")}`} delta={delta(s.bookedMinutes, p.bookedMinutes)} />
        <Kpi label="Nouvelles clientes" value={String(s.newClients)} sub={totalClients ? `${pct(s.newClients / totalClients)} des clientes` : undefined} delta={delta(s.newClients, p.newClients)} />
        <Kpi label="Acomptes encaissés" value={fmtEuros(s.depositsPaid + s.depositsKept)} sub={s.depositsKept ? `dont ${fmtEuros(s.depositsKept)} gardés` : undefined} />
      </div>

      <Card title="Chiffre d'affaires sur 12 mois">
        <div className="flex items-end gap-2 h-48">
          {months.map(m => (
            <div key={m.key} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group">
              <span className="text-[10px] text-stone-500 opacity-0 group-hover:opacity-100 tabular-nums whitespace-nowrap">{fmtEuros(m.done + m.upcoming)}</span>
              <div className="w-full flex flex-col justify-end rounded-md overflow-hidden" style={{ height: `${((m.done + m.upcoming) / maxMonth) * 100}%` }}>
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
          <div><p className="text-stone-500">Clientes sur la période</p><p className="text-xl font-semibold text-stone-900">{totalClients}</p></div>
          <div><p className="text-stone-500">Dont déjà venues avant</p><p className="text-xl font-semibold text-stone-900">{s.returningClients} {totalClients > 0 && <span className="text-sm font-normal text-stone-400">({pct(s.returningClients / totalClients)})</span>}</p></div>
          <div><p className="text-stone-500">Nouvelles</p><p className="text-xl font-semibold text-stone-900">{s.newClients}</p></div>
        </div>
      </Card>
    </div>
  );
}
