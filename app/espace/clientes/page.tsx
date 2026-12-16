"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, useEspace } from "@/components/espace/EspaceShell";
import Messages from "@/components/espace/Messages";
import MobileClient from "@/components/espace/MobileClient";
import MobileClientList from "@/components/espace/MobileClientList";
import { type Client, buildClients, download, fmtDate, fmtEuros, fmtTime, isLapsed, toCsv, wall } from "@/lib/espace/data";

type Filter = "all" | "loyal" | "lapsed" | "new";
type Sort = "spent" | "visits" | "last" | "name";

export default function Page() {
  return <Suspense><ClientesPage /></Suspense>;
}

function ClientesPage() {
  const params = useSearchParams();
  const { bookings, now, presta } = useEspace();
  const clients = useMemo(() => buildClients(bookings, now), [bookings, now]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("spent");
  const [open, setOpen] = useState<Client | null>(null);
  // Interrupteur Client(e)s / Messages, mémorisé comme dans l'app.
  const [mode, setMode] = useState<"clients" | "messages">("clients");
  // ?rdv=<id> (lien « Messages » de la fiche RDV) : ouvre directement la conversation.
  const rdv = params.get("rdv");
  useEffect(() => {
    if (rdv) { setMode("messages"); return; }
    try { if (localStorage.getItem("espace.clients.mode") === "messages") setMode("messages"); } catch { /* stockage indisponible */ }
  }, [rdv]);
  const changeMode = (m: "clients" | "messages") => { setMode(m); try { localStorage.setItem("espace.clients.mode", m); } catch { /* idem */ } };

  // Liens depuis la recherche ⌘K (?c=) et les conseils (?filtre=relancer).
  const linked = params.get("c");
  useEffect(() => { if (params.get("filtre") === "relancer") setFilter("lapsed"); }, [params]);
  useEffect(() => { if (linked) setOpen(clients.find(x => x.key === linked) ?? null); }, [linked, clients]);

  const counts = useMemo(() => ({
    all: clients.length,
    loyal: clients.filter(c => c.visits >= 3).length,
    lapsed: clients.filter(c => isLapsed(c, now)).length,
    new: clients.filter(c => c.visits <= 1).length,
  }), [clients, now]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return clients
      .filter(c => filter === "all" || (filter === "loyal" ? c.visits >= 3 : filter === "lapsed" ? isLapsed(c, now) : c.visits <= 1))
      .filter(c => !needle || [c.name, c.email, c.phone].some(v => v?.toLowerCase().includes(needle)))
      .sort((a, b) =>
        sort === "spent" ? b.spent - a.spent :
        sort === "visits" ? b.visits - a.visits :
        sort === "last" ? (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0) :
        a.name.localeCompare(b.name, "fr"));
  }, [clients, q, filter, sort, now]);

  function exportCsv() {
    download(`clientes-${presta.slug}.csv`, toCsv([
      ["Nom", "Email", "Téléphone", "Visites", "Annulations", "Total dépensé (€)", "Première visite", "Dernière visite", "Prochain RDV", "Prestation favorite"],
      ...list.map(c => [c.name, c.email, c.phone, c.visits, c.cancelled, c.spent,
        fmtDate(c.first, {}), c.last ? fmtDate(c.last, {}) : null, c.next ? fmtDate(c.next, {}) : null, c.favorite]),
    ]));
  }

  const FILTERS: { id: Filter; label: string }[] = [
    { id: "all", label: "Tous" }, { id: "loyal", label: "Fidèles (3+)" },
    { id: "lapsed", label: "Perdu(e)s de vue" }, { id: "new", label: "Une seule visite" },
  ];

  const modeSwitch = (
    <div role="tablist" className="flex bg-stone-100 rounded-xl p-[3px] lg:max-w-sm">
      {([["clients", "Client(e)s"], ["messages", "Messages"]] as const).map(([v, l]) => (
        <button key={v} role="tab" aria-selected={mode === v} onClick={() => changeMode(v)}
          className={`flex-1 py-2 rounded-[10px] text-sm font-semibold ${mode === v ? "bg-surface text-accent-700 shadow-sm" : "text-stone-400"}`}>{l}</button>
      ))}
    </div>
  );
  if (mode === "messages") return <div className="flex flex-col gap-4">{modeSwitch}<Messages initialOpen={rdv} /></div>;

  return (
    <div className="flex flex-col gap-6">
      {modeSwitch}
      <div className="lg:hidden -mt-3"><MobileClientList clients={clients} onOpen={setOpen} /></div>
      <div className="hidden lg:flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-head text-3xl font-semibold text-stone-900">Client(e)s</h1>
          <p className="text-sm text-stone-500">Regroupé(e)s par email, sinon téléphone. Historique des 24 derniers mois.</p>
        </div>
        <button onClick={exportCsv} className="text-sm bg-surface border border-stone-200 hover:bg-stone-100 rounded-xl px-4 py-2">Exporter la liste (CSV)</button>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {FILTERS.map(f => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${filter === f.id ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-600"}`}>
            {f.label} <span className="opacity-70">{counts[f.id]}</span>
          </button>
        ))}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un nom, email, téléphone"
          className="ml-auto w-full sm:w-72 border border-stone-200 rounded-xl px-3 py-2 text-sm bg-surface focus:outline-none focus:border-accent-500" />
      </div>
      {filter === "lapsed" && (
        <p className="text-sm text-stone-600 bg-surface border border-stone-200 rounded-xl p-3">
          Client(e)s déjà venu(e)s, sans RDV prévu, absent(e)s depuis plus de deux fois leur rythme habituel (ou 60 jours). Un petit message peut les faire revenir.
        </p>
      )}

      <div className="bg-surface border border-stone-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500 border-b border-stone-200">
            <tr>
              <Th onClick={() => setSort("name")} active={sort === "name"}>Client(e)</Th>
              <Th onClick={() => setSort("visits")} active={sort === "visits"} right>Visites</Th>
              <Th onClick={() => setSort("spent")} active={sort === "spent"} right>Dépensé</Th>
              <Th onClick={() => setSort("last")} active={sort === "last"}>Dernière visite</Th>
              <th className="px-4 py-3 font-normal">Prochain RDV</th>
              <th className="px-4 py-3 font-normal hidden lg:table-cell">Favorite</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-stone-400">Aucun(e) client(e).</td></tr>}
            {list.map(c => (
              <tr key={c.key} onClick={() => setOpen(c)} className="border-b border-stone-100 last:border-0 hover:bg-stone-50 cursor-pointer">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-accent-50 text-accent-700 flex items-center justify-center text-sm font-semibold shrink-0">{c.name.charAt(0).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="text-stone-900 font-medium">{c.name}</p>
                      <p className="text-xs text-stone-400 truncate max-w-[16rem]">{c.email ?? c.phone ?? ""}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{c.visits}{c.cancelled > 0 && <span className="text-xs text-stone-400"> (+{c.cancelled} ann.)</span>}</td>
                <td className="px-4 py-3 text-right tabular-nums font-medium">{fmtEuros(c.spent)}</td>
                <td className="px-4 py-3 text-stone-600">{c.last ? fmtDate(c.last) : "—"}</td>
                <td className="px-4 py-3 text-stone-600">{c.next ? fmtDate(c.next) : isLapsed(c, now) ? <span className="text-amber-700">À relancer</span> : "—"}</td>
                <td className="px-4 py-3 text-stone-600 hidden lg:table-cell truncate max-w-[14rem]">{c.favorite ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      </div>
      {open && <MobileClient c={open} onClose={() => setOpen(null)} />}
      {open && <div className="hidden lg:block"><ClientPanel c={open} onClose={() => setOpen(null)} /></div>}
    </div>
  );
}

function Th({ children, onClick, active, right }: { children: React.ReactNode; onClick: () => void; active: boolean; right?: boolean }) {
  return <th className={`px-4 py-3 font-normal ${right ? "text-right" : ""}`}>
    <button onClick={onClick} className={active ? "text-stone-900 font-medium" : "hover:text-stone-800"}>{children}{active && " ↓"}</button>
  </th>;
}

function ClientPanel({ c, onClose }: { c: Client; onClose: () => void }) {
  const STATUS: Record<string, string> = { confirmed: "Confirmé", cancelled: "Annulé", pending: "En attente" };
  const phone = c.phone?.replace(/\s/g, "");
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="w-full max-w-md h-full bg-surface overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-start">
          <div>
            <h2 className="font-head text-2xl font-semibold text-stone-900">{c.name}</h2>
            <p className="text-sm text-stone-500">Client(e) depuis {fmtDate(c.first, { month: "long", year: "numeric" })}</p>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-800 text-xl leading-none">×</button>
        </div>
        <div className="flex flex-wrap gap-2 mt-4 text-sm">
          {c.email && <a href={`mailto:${c.email}`} className="border border-stone-200 rounded-lg px-3 py-1.5 hover:bg-stone-50">{c.email}</a>}
          {phone && <a href={`tel:${phone}`} className="border border-stone-200 rounded-lg px-3 py-1.5 hover:bg-stone-50">{c.phone}</a>}
          {phone && <a href={`sms:${phone}`} className="border border-stone-200 rounded-lg px-3 py-1.5 hover:bg-stone-50">SMS</a>}
        </div>
        <div className="grid grid-cols-3 gap-3 mt-5">
          <Mini label="Visites" value={String(c.visits)} />
          <Mini label="Dépensé" value={fmtEuros(c.spent)} />
          <Mini label="Rythme" value={c.avgGapDays ? `${Math.round(c.avgGapDays)} j` : "—"} />
        </div>
        <Card title="Historique" className="mt-5 !p-4">
          <ul className="flex flex-col divide-y divide-stone-100 text-sm">
            {[...c.bookings].reverse().map(b => (
              <li key={b.id} className="py-2.5 flex justify-between gap-3">
                <div>
                  <p className={b.status === "cancelled" ? "text-stone-400 line-through" : "text-stone-900"}>{b.service_name ?? "Prestation"}</p>
                  <p className="text-xs text-stone-500">{fmtDate(wall(b))} à {fmtTime(wall(b))}{b.location_label ? ` · ${b.location_label}` : ""}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="tabular-nums">{b.price != null ? fmtEuros(Number(b.price)) : ""}</p>
                  <p className="text-xs text-stone-400">{STATUS[b.status] ?? b.status}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </aside>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="bg-stone-50 rounded-xl p-3"><p className="text-xs text-stone-500">{label}</p><p className="font-semibold text-stone-900 tabular-nums">{value}</p></div>;
}
