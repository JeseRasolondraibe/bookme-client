"use client";
import { useMemo, useState } from "react";
import { Card, useEspace } from "@/components/espace/EspaceShell";
import { MONTHS, amount, download, fmtDate, fmtEuros, fmtTime, monthKey, toCsv, wall } from "@/lib/espace/data";

// Exports pour la compta (micro-entreprise : livre des recettes).
// Le CA retenu = RDV confirmés et passés, au prix figé dans le RDV.
// Les acomptes gardés après annulation sont aussi une recette.

export default function ExportsPage() {
  const { bookings, now, presta } = useEspace();
  const years = useMemo(() => [...new Set(bookings.map(b => wall(b).getUTCFullYear()))].filter(y => y <= now.getUTCFullYear()).sort((a, b) => b - a), [bookings, now]);
  const [year, setYear] = useState(() => now.getUTCFullYear());

  const rows = useMemo(() => bookings.filter(b => wall(b).getUTCFullYear() === year && wall(b) <= now), [bookings, year, now]);
  const done = rows.filter(b => b.status === "confirmed");
  const kept = rows.filter(b => b.status === "cancelled" && b.deposit_status === "kept");

  const months = useMemo(() => MONTHS.map((label, m) => {
    const key = `${year}-${String(m + 1).padStart(2, "0")}`;
    const d = done.filter(b => monthKey(wall(b)) === key);
    const k = kept.filter(b => monthKey(wall(b)) === key);
    const ca = d.reduce((s, b) => s + amount(b), 0);
    const dep = k.reduce((s, b) => s + Number(b.deposit_amount ?? 0), 0);
    return { label, count: d.length, ca, dep, total: ca + dep };
  }), [done, kept, year]);
  const total = months.reduce((s, m) => s + m.total, 0);

  function exportDetail() {
    download(`recettes-${presta.slug}-${year}.csv`, toCsv([
      ["Date", "Heure", "Client(e)", "Prestation", "Montant (€)", "Nature", "Acompte (€)", "Statut acompte", "Lieu"],
      ...done.map(b => [fmtDate(wall(b), {}), fmtTime(wall(b)), b.client_name, b.service_name, amount(b), "Prestation", b.deposit_amount ? Number(b.deposit_amount) : null, b.deposit_status === "none" ? null : b.deposit_status, b.location_label]),
      ...kept.map(b => [fmtDate(wall(b), {}), fmtTime(wall(b)), b.client_name, b.service_name, Number(b.deposit_amount), "Acompte conservé (annulation)", Number(b.deposit_amount), "kept", b.location_label]),
    ]));
  }
  function exportMonthly() {
    download(`synthese-${presta.slug}-${year}.csv`, toCsv([
      ["Mois", "RDV honorés", "CA prestations (€)", "Acomptes conservés (€)", "Total recettes (€)"],
      ...months.map(m => [`${m.label} ${year}`, m.count, m.ca, m.dep, m.total]),
      ["Total", months.reduce((s, m) => s + m.count, 0), months.reduce((s, m) => s + m.ca, 0), months.reduce((s, m) => s + m.dep, 0), total],
    ]));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-head text-3xl font-semibold text-stone-900">Exports compta</h1>
          <p className="text-sm text-stone-500">Recettes issues des RDV Book Me Again. Fichiers CSV lisibles dans Excel et Numbers.</p>
        </div>
        <select value={year} onChange={e => setYear(Number(e.target.value))} className="bg-surface border border-stone-200 rounded-xl px-3 py-2 text-sm">
          {(years.length ? years : [now.getUTCFullYear()]).map(y => <option key={y}>{y}</option>)}
        </select>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <button onClick={exportDetail} className="bg-surface border border-stone-200 rounded-2xl p-5 text-left hover:border-accent-500">
          <p className="font-semibold text-stone-900">Livre des recettes {year}</p>
          <p className="text-sm text-stone-500 mt-1">Une ligne par RDV honoré (date, client(e), prestation, montant) + acomptes conservés.</p>
        </button>
        <button onClick={exportMonthly} className="bg-surface border border-stone-200 rounded-2xl p-5 text-left hover:border-accent-500">
          <p className="font-semibold text-stone-900">Synthèse mensuelle {year}</p>
          <p className="text-sm text-stone-500 mt-1">Total par mois, pratique pour tes déclarations URSSAF.</p>
        </button>
      </div>

      <Card title={`Recettes ${year} : ${fmtEuros(total)}`}>
        <table className="w-full text-sm">
          <thead className="text-stone-500 text-left"><tr>
            <th className="font-normal py-2">Mois</th><th className="font-normal text-right">RDV</th>
            <th className="font-normal text-right">Prestations</th><th className="font-normal text-right">Acomptes gardés</th><th className="font-normal text-right">Total</th>
          </tr></thead>
          <tbody>
            {months.map(m => (
              <tr key={m.label} className="border-t border-stone-100">
                <td className="py-2 first-letter:uppercase">{m.label}</td>
                <td className="text-right tabular-nums">{m.count || "—"}</td>
                <td className="text-right tabular-nums">{m.ca ? fmtEuros(m.ca) : "—"}</td>
                <td className="text-right tabular-nums">{m.dep ? fmtEuros(m.dep) : "—"}</td>
                <td className="text-right tabular-nums font-medium">{m.total ? fmtEuros(m.total) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-stone-400 mt-4">Seuls les RDV passés au prix enregistré sont comptés. Les paiements reçus hors Book Me Again (pourboires, ventes de produits) n&apos;y figurent pas. Ce document ne remplace pas l&apos;avis d&apos;un comptable.</p>
      </Card>
    </div>
  );
}
