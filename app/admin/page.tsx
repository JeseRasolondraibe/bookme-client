"use client";
// Admin de dépannage : rechercher une presta, tout voir, corriger un réglage pour elle.
// Les droits sont vérifiés côté serveur (app/api/admin) ; cette page n'est qu'un affichage.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase-browser";
import { themeOf, themeStyle } from "@/lib/themes";
import { Button, Confirm, inputCls } from "@/components/espace/ui";

type Row = Record<string, unknown> & { id: string };
type FieldDef = { col: string; label: string; kind: string; options?: string[] };
type Detail = {
  presta: Row; auth: { email: string; created_at: string; last_sign_in_at: string | null; confirmed: boolean; providers: string[] } | null;
  services: Row[]; options: Row[]; availabilities: Row[]; overrides: Row[]; sessions: Row[]; blocked: Row[];
  locations: Row[]; bookings: Row[]; push: Row[]; calendar: Row | null; audit: Row[] | null;
  editable: Record<string, FieldDef[]>;
};

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const hm = (v: unknown) => (v ? String(v).slice(0, 5) : "—");
// booked_at = heure murale stockée en +00:00 : on lit en UTC, jamais de conversion.
const wall = (v: unknown) => v ? new Date(String(v)).toLocaleString("fr-FR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
const real = (v: unknown) => v ? new Date(String(v)).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function access(p: Row) {
  if (p.is_active) return { label: `Abonnée (${s(p.subscription_status)})`, tone: "bg-emerald-100 text-emerald-800" };
  if (p.trial_ends_at && new Date(String(p.trial_ends_at)).getTime() > Date.now()) return { label: `Essai jusqu'au ${real(p.trial_ends_at).slice(0, 10)}`, tone: "bg-sky-100 text-sky-800" };
  return { label: "Essai expiré : page indisponible", tone: "bg-red-100 text-red-700" };
}

export default function AdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [mfa, setMfa] = useState<"unknown" | "needed" | "ok">("unknown");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Row[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, x) => setSession(x));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const api = useCallback(async (payload: Record<string, unknown>) => {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/admin", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify(payload),
    });
    const j = await r.json().catch(() => ({ error: "Réponse illisible" }));
    if (r.status === 401 && j.needMfa) setMfa("needed");
    if (r.status === 404) { location.reload(); throw new Error("Session expirée"); }
    if (!r.ok) throw new Error(j.error ?? "Erreur");
    return j;
  }, [supabase]);

  const search = useCallback(async (text: string) => {
    try { setErr(""); const j = await api({ action: "search", q: text }); setResults(j.prestas); }
    catch (e) { setErr((e as Error).message); }
  }, [api]);

  const open = useCallback(async (id: string) => {
    setSelected(id); setBusy(true);
    try { setErr(""); setDetail(await api({ action: "presta", id })); }
    catch (e) { setErr((e as Error).message); setDetail(null); }
    finally { setBusy(false); }
  }, [api]);

  useEffect(() => {
    if (!session) return;
    api({ action: "ping" }).then(() => setMfa("ok")).catch(() => {});
  }, [session, api]);
  useEffect(() => { if (mfa === "ok") search(""); }, [mfa, search]);
  useEffect(() => {
    if (mfa !== "ok") return;
    const t = setTimeout(() => search(q), 300);
    return () => clearTimeout(t);
  }, [q, mfa, search]);

  const style = themeStyle(themeOf(null));

  if (session === undefined) return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Chargement…</main>;
  if (!session) return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Session expirée, recharge la page.</main>;
  if (mfa === "unknown") return <main style={style} className="min-h-screen grid place-items-center text-sm text-stone-400">Vérification…</main>;
  if (mfa === "needed") return <main style={style} className="min-h-screen grid place-items-center p-6"><MfaGate supabase={supabase} onDone={() => setMfa("ok")} /></main>;

  return (
    <main style={style} className="min-h-screen bg-stone-50 text-stone-900">
      <div className="flex flex-col lg:flex-row min-h-screen">
        <aside className="lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-stone-200 bg-surface p-4 flex flex-col gap-3 lg:h-screen lg:sticky lg:top-0">
          <div className="flex items-baseline justify-between">
            <h1 className="font-head text-lg font-semibold">Admin · dépannage</h1>
            <span className="text-[11px] text-stone-400">{session.user.email}</span>
          </div>
          <input value={q} onChange={e => setQ(e.target.value)} className={inputCls} autoFocus
            placeholder="Nom, lien, email, téléphone, email cliente…" />
          <ul className="flex-1 overflow-y-auto -mx-1">
            {results.map(p => {
              const a = access(p);
              return (
                <li key={p.id}>
                  <button onClick={() => open(p.id)} className={`w-full text-left px-3 py-2 rounded-xl ${selected === p.id ? "bg-accent-100" : "hover:bg-stone-100"}`}>
                    <div className="text-sm font-medium truncate">{s(p.name)} {p.via_client ? <span className="text-[10px] text-amber-700">(via cliente)</span> : null}</div>
                    <div className="text-xs text-stone-500 truncate">/{s(p.slug)} · {s(p.email)}</div>
                    <span className={`inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded ${a.tone}`}>{a.label}</span>
                  </button>
                </li>
              );
            })}
            {!results.length && <li className="px-3 text-sm text-stone-400">Aucun résultat.</li>}
          </ul>
        </aside>

        <section className="flex-1 p-4 lg:p-8 min-w-0">
          {err && <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">{err}</p>}
          {!selected && <p className="text-sm text-stone-400">Choisis une presta à gauche.</p>}
          {selected && busy && !detail && <p className="text-sm text-stone-400">Chargement…</p>}
          {detail && <PrestaView d={detail} api={api} reload={() => open(selected!)} />}
        </section>
      </div>
    </main>
  );
}

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="bg-surface border border-stone-200 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3 gap-3">
        <h3 className="font-head text-base font-semibold">{title}</h3>{right}
      </div>
      {children}
    </div>
  );
}

type Api = (p: Record<string, unknown>) => Promise<{ row?: Row }>;

function PrestaView({ d, api, reload }: { d: Detail; api: Api; reload: () => void }) {
  const p = d.presta;
  const a = access(p);
  const [edit, setEdit] = useState<{ table: string; row: Row; title: string; warn?: string } | null>(null);
  const [del, setDel] = useState<{ table: string; row: Row; label: string } | null>(null);
  const [bkFilter, setBkFilter] = useState<"upcoming" | "past" | "cancelled" | "pending">("upcoming");
  const svcName = (id: unknown) => (d.services.find(x => x.id === id)?.name as string) ?? (id ? "prestation supprimée" : "toutes");
  const nowWall = useMemo(() => {
    const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())).toISOString();
  }, []);
  const bookings = d.bookings.filter(b => {
    if (bkFilter === "cancelled") return b.status === "cancelled";
    if (bkFilter === "pending") return b.status === "pending";
    if (b.status === "cancelled") return false;
    return bkFilter === "upcoming" ? String(b.booked_at) >= nowWall : String(b.booked_at) < nowWall;
  });
  if (bkFilter === "upcoming") bookings.reverse();

  const editBtn = (table: string, row: Row, title: string, warn?: string) =>
    <button onClick={() => setEdit({ table, row, title, warn })} className="text-xs text-accent-700 hover:underline">Modifier</button>;
  const delBtn = (table: string, row: Row, label: string) =>
    <button onClick={() => setDel({ table, row, label })} className="text-xs text-red-600 hover:underline">Supprimer</button>;

  const sessionMode = p.planning_mode === "sessions";

  return (
    <div className="flex flex-col gap-5 max-w-5xl">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-head text-2xl font-semibold">{s(p.name)}</h2>
        <span className={`text-xs px-2 py-1 rounded-lg ${a.tone}`}>{a.label}</span>
        <span className="text-xs px-2 py-1 rounded-lg bg-stone-100 text-stone-700">Mode {sessionMode ? "Séances" : "Horaires"}</span>
        <a href={`/${p.slug}`} target="_blank" rel="noreferrer" className="text-sm text-accent-700 underline">bookmeagain.com/{s(p.slug)}</a>
        <Button className="ml-auto !py-1.5" onClick={reload}>Rafraîchir</Button>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <Card title="Compte" right={editBtn("prestas", p, "Réglages de la presta")}>
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-stone-500">Email connexion</dt><dd>{s(d.auth?.email)} {d.auth && !d.auth.confirmed && <span className="text-red-600">(non confirmé)</span>}</dd>
            <dt className="text-stone-500">Connexion via</dt><dd>{d.auth?.providers.join(", ") || "—"}</dd>
            <dt className="text-stone-500">Dernière connexion</dt><dd>{real(d.auth?.last_sign_in_at)}</dd>
            <dt className="text-stone-500">Inscrite le</dt><dd>{real(p.created_at)}</dd>
            <dt className="text-stone-500">Téléphone</dt><dd>{s(p.phone)}</dd>
            <dt className="text-stone-500">Ville / adresse</dt><dd>{s(p.city)} · {s(p.address)}</dd>
            <dt className="text-stone-500">Horizon</dt><dd>{p.booking_horizon_date ? `jusqu'au ${s(p.booking_horizon_date)}` : `${s(p.booking_horizon_months)} mois`}</dd>
            <dt className="text-stone-500">Stripe</dt><dd>{s(p.subscription_status)} · fin {real(p.current_period_end)}</dd>
            <dt className="text-stone-500">Acomptes</dt><dd>{p.deposits_enabled ? "oui" : "non"} · Connect {p.stripe_charges_enabled ? "OK" : s(p.stripe_account_id)}</dd>
            <dt className="text-stone-500">id</dt><dd className="font-mono text-xs break-all">{p.id}</dd>
          </dl>
        </Card>
        <Card title="Technique">
          <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-stone-500">Push</dt>
            <dd>{d.push.length ? d.push.map((t, i) => <div key={i}>{s(t.platform)} · maj {real(t.updated_at)}</div>) : <span className="text-red-600">aucun jeton (pas de notifications)</span>}</dd>
            <dt className="text-stone-500">Agenda importé</dt>
            <dd>{d.calendar ? <>{s(d.calendar.busy_count)} plages · synchro {real(d.calendar.last_synced_at)}{d.calendar.last_error ? <div className="text-red-600">{s(d.calendar.last_error)}</div> : null}</> : "non"}</dd>
            <dt className="text-stone-500">Lieux</dt><dd>{d.locations.map(l => `${s(l.label)} (${s(l.city)})`).join(", ") || "adresse unique"}</dd>
            <dt className="text-stone-500">Blocages</dt>
            <dd>{d.blocked.length ? d.blocked.map(b => <div key={b.id} className="flex gap-2">{s(b.date_start).slice(0, 16)} → {s(b.date_end).slice(0, 16)} {s(b.reason)} {delBtn("blocked_slots", b, "ce blocage")}</div>) : "aucun"}</dd>
          </dl>
        </Card>
      </div>

      <Card title={`Prestations (${d.services.length})`}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-stone-500"><th className="py-1">Nom</th><th>Durée</th><th>Prix</th><th>Acompte</th><th>Visible</th><th></th></tr></thead>
          <tbody>
            {d.services.map(sv => (
              <tr key={sv.id} className="border-t border-stone-100 align-top">
                <td className="py-1.5">{s(sv.name)}
                  {d.options.filter(o => o.service_id === sv.id).map(o => (
                    <div key={o.id} className="text-xs text-stone-500 flex gap-2">+ {s(o.name)} {s(o.price)} € {o.is_active ? "" : "(masquée)"} {editBtn("service_options", o, `Option ${s(o.name)}`)}</div>
                  ))}
                </td>
                <td>{s(sv.duration_min)} min</td><td>{s(sv.price)} €</td>
                <td>{sv.deposit_type && sv.deposit_type !== "none" ? `${s(sv.deposit_value)} ${sv.deposit_type === "percent" ? "%" : "€"}` : "—"}</td>
                <td>{sv.is_active ? "oui" : <span className="text-red-600">masquée</span>}</td>
                <td className="text-right">{editBtn("services", sv, `Prestation ${s(sv.name)}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title={sessionMode ? "Séances (mode actif)" : "Séances (mode inactif)"}>
        {!d.sessions.length ? <p className="text-sm text-stone-400">Aucune séance.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-stone-500"><th className="py-1">Jour / date</th><th>Horaire</th><th>Prestation</th><th>Seulement elle</th><th></th></tr></thead>
            <tbody>
              {[...d.sessions].sort((x, y) => String(x.date ?? "0" + x.day_of_week).localeCompare(String(y.date ?? "0" + y.day_of_week)) || String(x.start_time).localeCompare(String(y.start_time))).map(se => (
                <tr key={se.id} className="border-t border-stone-100">
                  <td className="py-1.5">{se.date ? s(se.date) : se.day_of_week !== null ? `${DAYS[Number(se.day_of_week)]} (semaine type)` : "?"}</td>
                  <td>{hm(se.start_time)}–{hm(se.end_time)}</td>
                  <td>{svcName(se.service_id)}</td>
                  <td>{se.service_only ? "oui" : "non"}</td>
                  <td className="text-right space-x-3">{editBtn("availability_sessions", se, "Séance")}{delBtn("availability_sessions", se, "cette séance")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!d.services.length || <p className="text-[11px] text-stone-400 mt-2">Ids des prestations : {d.services.map(x => `${s(x.name)} = ${x.id}`).join(" · ")}</p>}
      </Card>

      <div className="grid md:grid-cols-2 gap-5">
        <Card title={sessionMode ? "Horaires (mode inactif)" : "Horaires (mode actif)"}>
          {!d.availabilities.length ? <p className="text-sm text-stone-400">Aucun horaire.</p> :
            d.availabilities.map(av => (
              <div key={av.id} className="flex justify-between text-sm py-1 border-t border-stone-100 first:border-0">
                <span>{DAYS[Number(av.day_of_week)]} {hm(av.start_time)}–{hm(av.end_time)}{av.break_start ? ` (pause ${hm(av.break_start)}–${hm(av.break_end)})` : ""}</span>
                {editBtn("availabilities", av, `Horaires du ${DAYS[Number(av.day_of_week)]}`)}
              </div>
            ))}
        </Card>
        <Card title="Exceptions (6 derniers mois et à venir)">
          {!d.overrides.length ? <p className="text-sm text-stone-400">Aucune.</p> :
            d.overrides.map(o => (
              <div key={o.id} className="flex justify-between gap-2 text-sm py-1 border-t border-stone-100 first:border-0">
                <span>{s(o.date)} : {o.is_closed ? "fermé" : `${hm(o.start_time)}–${hm(o.end_time)}`}</span>
                <span className="space-x-3">{editBtn("availability_overrides", o, `Exception du ${s(o.date)}`)}{delBtn("availability_overrides", o, `l'exception du ${s(o.date)}`)}</span>
              </div>
            ))}
        </Card>
      </div>

      <Card title={`Rendez-vous (${d.bookings.length} sur 6 mois)`} right={
        <div className="flex gap-1 text-xs">
          {([["upcoming", "À venir"], ["past", "Passés"], ["pending", "En attente"], ["cancelled", "Annulés"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setBkFilter(k)} className={`px-2.5 py-1 rounded-full ${bkFilter === k ? "bg-accent-600 text-on-accent" : "bg-stone-100"}`}>{l}</button>
          ))}
        </div>}>
        {!bookings.length ? <p className="text-sm text-stone-400">Aucun.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-stone-500"><th className="py-1">Quand</th><th>Prestation</th><th>Cliente</th><th>Prix</th><th>Acompte</th><th>Statut</th><th></th></tr></thead>
              <tbody>
                {bookings.map(b => (
                  <tr key={b.id} className="border-t border-stone-100 align-top">
                    <td className="py-1.5 whitespace-nowrap">{wall(b.booked_at)}</td>
                    <td>{s(b.service_name)} <span className="text-stone-400">{s(b.duration_min)} min</span>{b.location_label ? <div className="text-xs text-stone-400">{s(b.location_label)}</div> : null}</td>
                    <td>{s(b.client_name)}<div className="text-xs text-stone-500">{s(b.client_email)} · {s(b.client_phone)}</div></td>
                    <td>{s(b.price)} €</td>
                    <td>{b.deposit_status && b.deposit_status !== "none" ? `${s(b.deposit_amount)} € (${s(b.deposit_status)})` : "—"}</td>
                    <td>{s(b.status)}</td>
                    <td className="text-right">{editBtn("bookings", b, "Rendez-vous", "Changer le statut envoie un email à la cliente (annulé / de nouveau confirmé). L'acompte n'est PAS remboursé depuis ici : passer par l'app ou le dashboard Stripe de la presta.")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Journal admin">
        {d.audit === null ? <p className="text-sm text-amber-700">Table admin_audit absente : appliquer la migration pour garder une trace.</p> :
          !d.audit.length ? <p className="text-sm text-stone-400">Aucune intervention.</p> :
            d.audit.map(l => (
              <div key={l.id} className="text-xs py-1 border-t border-stone-100 first:border-0">
                <span className="text-stone-500">{real(l.created_at)} · {s(l.admin_email)}</span> — {s(l.action)} {s(l.table_name)} : <code>{JSON.stringify(l.before)}</code> → <code>{JSON.stringify(l.after)}</code>
              </div>
            ))}
      </Card>

      {edit && <EditDrawer {...edit} fields={d.editable[edit.table] ?? []} api={api} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      {del && (
        <Confirm title="Supprimer ?" onClose={() => setDel(null)} body={<>Supprimer {del.label} ? L&apos;action est journalisée mais ne peut pas être annulée.</>}
          actions={<><Button onClick={() => setDel(null)}>Annuler</Button><Button variant="danger" onClick={async () => {
            try { await api({ action: "delete", table: del.table, id: del.row.id }); setDel(null); reload(); } catch (e) { alert((e as Error).message); }
          }}>Supprimer</Button></>} />
      )}
    </div>
  );
}

function toInput(kind: string, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (kind === "time") return String(v).slice(0, 5);
  if (kind === "datetime") { const d = new Date(String(v)); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
  return String(v);
}

function EditDrawer({ table, row, title, warn, fields, api, onClose, onSaved }: {
  table: string; row: Row; title: string; warn?: string; fields: FieldDef[]; api: Api; onClose: () => void; onSaved: () => void;
}) {
  const [vals, setVals] = useState<Record<string, unknown>>(() => Object.fromEntries(fields.map(f => [f.col, f.kind === "bool" ? !!row[f.col] : toInput(f.kind, row[f.col])])));
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const changed = fields.filter(f => (f.kind === "bool" ? !!row[f.col] : toInput(f.kind, row[f.col])) !== vals[f.col]);

  async function save() {
    const patch: Record<string, unknown> = {};
    for (const f of changed) {
      let v = vals[f.col];
      if (f.kind === "datetime" && v) v = new Date(String(v)).toISOString();
      patch[f.col] = v;
    }
    setSaving(true);
    try { await api({ action: "update", table, id: row.id, patch }); onSaved(); }
    catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="w-full max-w-md h-full bg-surface flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200">
          <h2 className="font-head text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="text-2xl text-stone-400">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {warn && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">{warn}</p>}
          {fields.map(f => (
            <label key={f.col} className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">{f.label} <span className="text-stone-300 font-mono">{f.col}</span></span>
              {f.kind === "bool" ? (
                <input type="checkbox" className="w-5 h-5" checked={!!vals[f.col]} onChange={e => setVals(v => ({ ...v, [f.col]: e.target.checked }))} />
              ) : f.kind === "enum" ? (
                <select className={inputCls} value={String(vals[f.col])} onChange={e => setVals(v => ({ ...v, [f.col]: e.target.value }))}>
                  <option value="">—</option>{f.options!.map(o => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input className={inputCls} value={String(vals[f.col])} onChange={e => setVals(v => ({ ...v, [f.col]: e.target.value }))}
                  type={f.kind === "time" ? "time" : f.kind === "date" ? "date" : f.kind === "datetime" ? "datetime-local" : "text"} />
              )}
            </label>
          ))}
          {err && <p className="text-sm text-red-700">{err}</p>}
        </div>
        <div className="px-6 py-4 border-t border-stone-200 flex gap-2 justify-end">
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!changed.length || saving} onClick={save}>{saving ? "…" : `Enregistrer${changed.length ? ` (${changed.length})` : ""}`}</Button>
        </div>
      </aside>
    </div>
  );
}

/** Double authentification : enregistrement de l'app (1re fois) puis code à chaque connexion. */
function MfaGate({ supabase, onDone }: { supabase: ReturnType<typeof createClient>; onDone: () => void }) {
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<{ svg: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return setErr(error.message);
      const verified = data.totp.find(f => f.status === "verified");
      if (verified) return setFactorId(verified.id);
      // Nettoie un enregistrement commencé mais jamais terminé.
      for (const f of data.all.filter(f => f.factor_type === "totp" && f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const en = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Admin Book Me Again" });
      if (en.error) return setErr(en.error.message);
      setFactorId(en.data.id); setQr({ svg: en.data.totp.qr_code, secret: en.data.totp.secret });
    })();
  }, [supabase]);

  async function verify() {
    if (!factorId) return;
    setBusy(true); setErr("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setErr("Code incorrect ou expiré.");
    onDone();
  }

  return (
    <div className="w-full max-w-sm bg-surface border border-stone-200 rounded-2xl p-6 flex flex-col gap-4">
      <h1 className="font-head text-xl font-semibold">Double authentification</h1>
      {qr ? (
        <>
          <p className="text-sm text-stone-600">Scanne ce QR code avec ton app d&apos;authentification (Google Authenticator, 1Password…), puis saisis le code affiché.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.svg} alt="QR code" className="w-48 h-48 mx-auto bg-white p-2 rounded-xl" />
          <p className="text-[11px] text-stone-400 break-all text-center">Clé manuelle : {qr.secret}</p>
        </>
      ) : factorId ? <p className="text-sm text-stone-600">Saisis le code de ton app d&apos;authentification.</p> : <p className="text-sm text-stone-400">Chargement…</p>}
      <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={e => e.key === "Enter" && code.length === 6 && verify()}
        inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className={`${inputCls} text-center tracking-[0.4em] text-lg`} autoFocus />
      {err && <p className="text-sm text-red-700">{err}</p>}
      <Button variant="primary" disabled={code.length !== 6 || busy || !factorId} onClick={verify}>{busy ? "…" : "Valider"}</Button>
    </div>
  );
}
