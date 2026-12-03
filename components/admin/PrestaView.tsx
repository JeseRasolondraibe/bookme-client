"use client";
// Fiche presta de l'admin : diagnostic automatique, actions rapides, onglets.
import { useMemo, useState } from "react";
import { Button, Chips, Confirm, inputCls, Toggle } from "@/components/espace/ui";

export type Row = Record<string, unknown> & { id: string };
export type FieldDef = { col: string; label: string; kind: string; options?: string[] };
export type Detail = {
  presta: Row; auth: { email: string; created_at: string; last_sign_in_at: string | null; confirmed: boolean; providers: string[] } | null;
  services: Row[]; options: Row[]; availabilities: Row[]; overrides: Row[]; sessions: Row[]; blocked: Row[];
  locations: Row[]; bookings: Row[]; push: Row[]; calendar: Row | null; audit: Row[] | null;
  editable: Record<string, FieldDef[]>;
};
export type Api = (p: Record<string, unknown>) => Promise<{ row?: Row }>;

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const hm = (v: unknown) => (v ? String(v).slice(0, 5) : "—");
const eur = (v: unknown) => v === null || v === undefined ? "—" : `${Number(v).toLocaleString("fr-FR", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
// booked_at = heure murale stockée en +00:00 : lecture en UTC, jamais de conversion.
const wallDay = (v: unknown) => new Date(String(v)).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const wallTime = (v: unknown) => new Date(String(v)).toLocaleTimeString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
const real = (v: unknown) => v ? new Date(String(v)).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const realDay = (v: unknown) => v ? new Date(String(v)).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" }) : "—";
const dateFr = (v: unknown) => v ? new Date(String(v) + "T00:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }) : "—";

/** Libellés lisibles des valeurs techniques. */
const LABELS: Record<string, Record<string, string>> = {
  planning_mode: { hours: "Horaires", sessions: "Séances" },
  deposit_type: { none: "Aucun", fixed: "Montant fixe (€)", percent: "Pourcentage (%)" },
  status: { confirmed: "Confirmé", pending: "En attente de paiement", cancelled: "Annulé" },
  deposit_status: { none: "—", pending: "en attente", paid: "payé", refunded: "remboursé", kept: "gardé", expired: "expiré" },
};
const label = (col: string, v: unknown) => LABELS[col]?.[String(v)] ?? s(v);

const TONES = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  gray: "bg-stone-100 text-stone-600 ring-stone-200",
};
type Tone = keyof typeof TONES;
function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ring-1 ${TONES[tone]}`}>{children}</span>;
}

export function accessOf(p: Row): { label: string; tone: Tone; expired: boolean } {
  if (p.is_active) return { label: "Abonnée", tone: "green", expired: false };
  if (p.trial_ends_at && new Date(String(p.trial_ends_at)).getTime() > Date.now()) return { label: `Essai jusqu'au ${realDay(p.trial_ends_at)}`, tone: "blue", expired: false };
  return { label: "Essai expiré", tone: "red", expired: true };
}

function Card({ title, children, right, className = "" }: { title?: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-surface rounded-2xl ring-1 ring-stone-200 p-5 ${className}`}>
      {(title || right) && <div className="flex items-center justify-between mb-4 gap-3"><h3 className="font-semibold text-stone-900">{title}</h3>{right}</div>}
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-stone-400 py-6 text-center">{children}</p>;
}

type Edit = { table: string; row: Row; title: string; warn?: string };
type Issue = { tone: "red" | "amber"; text: string; fix?: { label: string; run: () => Promise<void> } };

export default function PrestaView({ d, api, reload }: { d: Detail; api: Api; reload: () => void }) {
  const p = d.presta;
  const a = accessOf(p);
  const sessionMode = p.planning_mode === "sessions";
  const [tab, setTab] = useState<"apercu" | "prestations" | "planning" | "rdv" | "journal">("apercu");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [del, setDel] = useState<{ table: string; row: Row; label: string } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => Promise<void> } | null>(null);
  const [toast, setToast] = useState("");
  const svcName = (id: unknown) => (d.services.find(x => x.id === id)?.name as string) ?? (id ? "Prestation supprimée" : "Toutes les prestations");

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3000); };
  const patch = async (table: string, id: string, values: Record<string, unknown>, msg: string) => {
    try { await api({ action: "update", table, id, patch: values }); flash(msg); reload(); }
    catch (e) { flash(`Erreur : ${(e as Error).message}`); }
  };
  const extendTrial = (days: number) => {
    const base = Math.max(Date.now(), p.trial_ends_at ? new Date(String(p.trial_ends_at)).getTime() : 0);
    const to = new Date(base + days * 86400000);
    setConfirm({ title: `Êtes-vous sûr de vouloir prolonger l'essai de ${days} jours ?`, body: `Nouvelle fin d'essai : ${realDay(to.toISOString())}.`, run: () => patch("prestas", p.id, { trial_ends_at: to.toISOString() }, "Essai prolongé") });
  };

  // Heure murale « maintenant » (même convention que booked_at).
  const nowWall = useMemo(() => {
    const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes())).toISOString();
  }, []);
  const upcoming = d.bookings.filter(b => b.status !== "cancelled" && String(b.booked_at) >= nowWall);

  // Diagnostic automatique : les causes de support les plus fréquentes.
  const issues: Issue[] = [];
  if (a.expired) issues.push({ tone: "red", text: "L'essai est terminé : sa page de réservation est indisponible pour ses client(e)s.", fix: { label: "Prolonger de 14 jours", run: async () => extendTrial(14) } });
  if (d.auth && !d.auth.confirmed) issues.push({ tone: "red", text: "Son email de connexion n'est pas confirmé." });
  const activeSvcs = d.services.filter(x => x.is_active);
  if (!d.services.length) issues.push({ tone: "red", text: "Aucune prestation : rien n'est réservable." });
  else if (!activeSvcs.length) issues.push({ tone: "red", text: "Toutes ses prestations sont masquées : rien n'est réservable." });
  if (sessionMode && !d.sessions.length) issues.push({ tone: "red", text: "Mode Séances actif mais aucune séance posée : aucun créneau n'apparaît.",
    fix: d.availabilities.length ? { label: "Repasser en mode Horaires", run: async () => setConfirm({ title: "Êtes-vous sûr de vouloir repasser en mode Horaires ?", body: "Ses client(e)s réserveront dans ses horaires d'ouverture. Ses séances sont conservées.", run: () => patch("prestas", p.id, { planning_mode: "hours" }, "Mode Horaires activé") }) } : undefined });
  if (!sessionMode && !d.availabilities.length) issues.push({ tone: "red", text: "Mode Horaires actif mais aucun horaire : aucun créneau n'apparaît.",
    fix: d.sessions.length ? { label: "Passer en mode Séances", run: async () => setConfirm({ title: "Êtes-vous sûr de vouloir passer en mode Séances ?", body: "Ses client(e)s réserveront uniquement sur les séances posées. Ses horaires sont conservés.", run: () => patch("prestas", p.id, { planning_mode: "sessions" }, "Mode Séances activé") }) } : undefined });
  if (sessionMode) {
    const orphan = d.sessions.filter(se => se.service_id && !d.services.some(x => x.id === se.service_id && x.is_active));
    if (orphan.length) issues.push({ tone: "amber", text: `${orphan.length} séance(s) liée(s) à une prestation masquée ou supprimée : elles ne proposent rien.` });
  }
  if (!d.push.length) issues.push({ tone: "amber", text: "Aucun téléphone enregistré pour les notifications : elle ne reçoit pas les alertes de nouveaux RDV." });
  if (d.calendar?.last_error) issues.push({ tone: "amber", text: `Import de son agenda en erreur : ${s(d.calendar.last_error)}` });
  const stuck = d.bookings.filter(b => b.status === "pending" && b.pending_expires_at && new Date(String(b.pending_expires_at)).getTime() < Date.now());
  if (stuck.length) issues.push({ tone: "amber", text: `${stuck.length} RDV bloqué(s) « en attente de paiement » au-delà de 15 min.` });
  const hidden = d.services.filter(x => !x.is_active);
  if (hidden.length && activeSvcs.length) issues.push({ tone: "amber", text: `${hidden.length} prestation(s) masquée(s) : ${hidden.map(x => s(x.name)).join(", ")}.` });

  const editBtn = (table: string, row: Row, title: string, warn?: string) =>
    <button onClick={() => setEdit({ table, row, title, warn })} className="text-sm font-medium text-accent-700 hover:text-accent-900 px-2 py-1 rounded-lg hover:bg-accent-50">Modifier</button>;
  const delBtn = (table: string, row: Row, lbl: string) =>
    <button onClick={() => setDel({ table, row, label: lbl })} className="text-sm text-stone-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50">Supprimer</button>;

  const TABS = [
    { id: "apercu", label: "Aperçu", count: issues.length || null },
    { id: "prestations", label: "Prestations", count: d.services.length },
    { id: "planning", label: "Planning", count: null },
    { id: "rdv", label: "Rendez-vous", count: upcoming.length },
    { id: "journal", label: "Journal", count: d.audit?.length || null },
  ] as const;

  const initial = s(p.name).charAt(0).toUpperCase();

  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto">
      {/* En-tête */}
      <div className="bg-surface rounded-2xl ring-1 ring-stone-200 p-5 flex flex-wrap items-center gap-4">
        {p.avatar_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={String(p.avatar_url)} alt="" className="w-14 h-14 rounded-full object-cover" />
          : <div className="w-14 h-14 rounded-full bg-accent-100 text-accent-700 grid place-items-center text-xl font-semibold">{initial}</div>}
        <div className="min-w-0 flex-1">
          <h2 className="font-head text-2xl font-semibold text-stone-900 truncate">{s(p.name)}</h2>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <Pill tone={a.tone}>{a.label}</Pill>
            <Pill tone="gray">Mode {sessionMode ? "Séances" : "Horaires"}</Pill>
            {d.push.map((t, i) => <Pill key={i} tone="gray">{String(t.platform) === "ios" ? "iPhone" : String(t.platform) === "android" ? "Android" : s(t.platform)}</Pill>)}
            {p.city ? <span className="text-sm text-stone-500">{s(p.city)}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/${p.slug}`} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-xl text-sm ring-1 ring-stone-200 hover:bg-stone-50">Voir sa page ↗</a>
          {d.auth?.email && <a href={`mailto:${d.auth.email}`} className="px-3 py-2 rounded-xl text-sm ring-1 ring-stone-200 hover:bg-stone-50">Lui écrire</a>}
          {p.phone ? <a href={`tel:${String(p.phone).replace(/\s/g, "")}`} className="px-3 py-2 rounded-xl text-sm ring-1 ring-stone-200 hover:bg-stone-50">Appeler</a> : null}
          <button onClick={reload} title="Rafraîchir" className="px-3 py-2 rounded-xl text-sm ring-1 ring-stone-200 hover:bg-stone-50">↻</button>
        </div>
      </div>

      {/* Onglets */}
      <nav className="flex gap-1 overflow-x-auto bg-stone-100 p-1 rounded-xl">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex-1 min-w-fit px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${tab === t.id ? "bg-surface text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}>
            {t.label}{t.count ? <span className={`ml-1.5 text-xs px-1.5 rounded-full ${t.id === "apercu" ? "bg-red-100 text-red-700" : "bg-stone-200 text-stone-600"}`}>{t.count}</span> : null}
          </button>
        ))}
      </nav>

      {tab === "apercu" && (
        <>
          <Card title={issues.length ? "À vérifier" : "Tout semble en ordre"}>
            {!issues.length ? <p className="text-sm text-stone-500">Aucun problème détecté automatiquement. Si elle signale un souci, regarde ses prochains rendez-vous et son planning.</p> : (
              <ul className="flex flex-col gap-2">
                {issues.map((i, k) => (
                  <li key={k} className={`flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 ring-1 ${i.tone === "red" ? "bg-red-50 ring-red-200" : "bg-amber-50 ring-amber-200"}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${i.tone === "red" ? "bg-red-500" : "bg-amber-500"}`} />
                    <span className="text-sm text-stone-800 flex-1 min-w-[200px]">{i.text}</span>
                    {i.fix && <Button className="!py-1.5 !px-3" variant="primary" onClick={i.fix.run}>{i.fix.label}</Button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Actions rapides">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => extendTrial(14)}>Prolonger l&apos;essai de 14 jours</Button>
              <Button onClick={() => extendTrial(30)}>… de 30 jours</Button>
              <Button onClick={() => setConfirm({
                title: sessionMode ? "Êtes-vous sûr de vouloir repasser en mode Horaires ?" : "Êtes-vous sûr de vouloir passer en mode Séances ?",
                body: sessionMode ? "Ses client(e)s réserveront dans ses horaires d'ouverture. Ses séances sont conservées." : "Ses client(e)s réserveront uniquement sur les séances posées. Ses horaires sont conservés.",
                run: () => patch("prestas", p.id, { planning_mode: sessionMode ? "hours" : "sessions" }, "Mode changé"),
              })}>{sessionMode ? "Passer en mode Horaires" : "Passer en mode Séances"}</Button>
              <Button onClick={() => setEdit({ table: "prestas", row: p, title: "Réglages de la presta" })}>Tous ses réglages…</Button>
            </div>
          </Card>

          <div className="grid md:grid-cols-2 gap-5">
            <Card title="Compte">
              <Info rows={[
                ["Email", <>{s(d.auth?.email)}{d.auth && !d.auth.confirmed ? <Pill tone="red">non confirmé</Pill> : null}</>],
                ["Connexion via", (d.auth?.providers ?? []).map(x => x === "email" ? "Email" : x === "google" ? "Google" : x === "apple" ? "Apple" : x).join(", ") || "—"],
                ["Dernière connexion", real(d.auth?.last_sign_in_at)],
                ["Inscrite le", realDay(p.created_at)],
                ["Téléphone", s(p.phone)],
                ["Adresse (privée)", s(p.address)],
                ["Lien", `bookmeagain.com/${s(p.slug)}`],
              ]} />
            </Card>
            <Card title="Abonnement et paiements">
              <Info rows={[
                ["Accès", <Pill key="a" tone={a.tone}>{a.label}</Pill>],
                ["Abonnement Stripe", s(p.subscription_status)],
                ["Prochaine échéance", realDay(p.current_period_end)],
                ["Acomptes", p.deposits_enabled ? (p.stripe_charges_enabled ? "Activés, Stripe OK" : "Activés, Stripe non finalisé") : "Désactivés"],
                ["Réservable jusqu'à", p.booking_horizon_date ? dateFr(p.booking_horizon_date) : `${s(p.booking_horizon_months)} mois à l'avance`],
              ]} />
            </Card>
            <Card title="Téléphones et agenda">
              <Info rows={[
                ["Notifications", d.push.length ? d.push.map((t, i) => <div key={i}>{String(t.platform) === "ios" ? "iPhone" : "Android"} · vu le {real(t.updated_at)}</div>) : <span className="text-amber-700">Aucun téléphone enregistré</span>],
                ["Agenda importé", d.calendar ? <>{s(d.calendar.busy_count)} occupations · synchro {real(d.calendar.last_synced_at)}</> : "Non"],
                ["Lieux", d.locations.length ? d.locations.map(l => `${s(l.label)} (${s(l.city)})`).join(", ") : "Adresse unique"],
              ]} />
            </Card>
            <Card title="Prochains rendez-vous" right={upcoming.length > 3 ? <button className="text-sm text-accent-700" onClick={() => setTab("rdv")}>Tout voir</button> : null}>
              {!upcoming.length ? <Empty>Aucun rendez-vous à venir.</Empty> :
                [...upcoming].reverse().slice(0, 3).map(b => (
                  <div key={b.id} className="flex justify-between gap-3 py-2 border-t border-stone-100 first:border-0 text-sm">
                    <span><span className="font-medium capitalize">{wallDay(b.booked_at)}</span> à {wallTime(b.booked_at)}<div className="text-stone-500">{s(b.service_name)} · {s(b.client_name)}</div></span>
                    <span className="text-stone-700">{eur(b.price)}</span>
                  </div>
                ))}
            </Card>
          </div>
        </>
      )}

      {tab === "prestations" && (
        <div className="flex flex-col gap-3">
          {!d.services.length && <Card><Empty>Aucune prestation.</Empty></Card>}
          {d.services.map(sv => {
            const opts = d.options.filter(o => o.service_id === sv.id);
            return (
              <Card key={sv.id} className={sv.is_active ? "" : "opacity-70"}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2"><span className="font-semibold">{s(sv.name)}</span>{!sv.is_active && <Pill tone="amber">Masquée</Pill>}</div>
                    <div className="text-sm text-stone-500 mt-0.5">{s(sv.duration_min)} min · {eur(sv.price)}
                      {sv.deposit_type && sv.deposit_type !== "none" ? ` · acompte ${sv.deposit_type === "percent" ? `${s(sv.deposit_value)} %` : eur(sv.deposit_value)}` : ""}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-500">Visible</span>
                    <Toggle checked={!!sv.is_active} label="Visible" onChange={v => setConfirm({ title: v ? `Êtes-vous sûr de vouloir réafficher « ${s(sv.name)} » ?` : `Êtes-vous sûr de vouloir masquer « ${s(sv.name)} » ?`, body: v ? "Ses client(e)s pourront de nouveau la réserver." : "Ses client(e)s ne pourront plus la réserver. Les RDV déjà pris ne changent pas.", run: () => patch("services", sv.id, { is_active: v }, v ? "Prestation réaffichée" : "Prestation masquée") })} />
                    {editBtn("services", sv, s(sv.name))}
                  </div>
                </div>
                {!!opts.length && (
                  <div className="mt-3 pt-3 border-t border-stone-100 flex flex-col gap-1">
                    {opts.map(o => (
                      <div key={o.id} className="flex items-center justify-between text-sm">
                        <span className={o.is_active ? "" : "text-stone-400 line-through"}>+ {s(o.name)} · {eur(o.price)}</span>{editBtn("service_options", o, `Option « ${s(o.name)} »`)}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {tab === "planning" && (
        <>
          <div className={`rounded-xl px-4 py-3 text-sm ring-1 ${sessionMode ? "bg-sky-50 ring-sky-200 text-sky-900" : "bg-stone-100 ring-stone-200 text-stone-700"}`}>
            Mode actif : <b>{sessionMode ? "Séances" : "Horaires"}</b>. {sessionMode ? "Ses client(e)s ne voient que les séances ci-dessous ; les horaires sont ignorés." : "Ses client(e)s réservent dans ses horaires ; les séances sont ignorées."}
          </div>
          <Card title="Séances" right={!sessionMode ? <Pill tone="gray">inactif</Pill> : null}>
            {!d.sessions.length ? <Empty>Aucune séance.</Empty> : (
              <div className="flex flex-col">
                {[...d.sessions].sort((x, y) => String(x.date ?? "0" + x.day_of_week).localeCompare(String(y.date ?? "0" + y.day_of_week)) || String(x.start_time).localeCompare(String(y.start_time))).map(se => {
                  const broken = se.service_id && !d.services.some(x => x.id === se.service_id && x.is_active);
                  return (
                    <div key={se.id} className="flex flex-wrap items-center gap-3 py-2.5 border-t border-stone-100 first:border-0">
                      <span className="w-40 text-sm font-medium">{se.date ? dateFr(se.date) : se.day_of_week !== null ? `Chaque ${DAYS[Number(se.day_of_week)].toLowerCase()}` : "?"}</span>
                      <span className="w-28 text-sm tabular-nums">{hm(se.start_time)} – {hm(se.end_time)}</span>
                      <span className="flex-1 text-sm">{svcName(se.service_id)}{se.service_only ? <span className="text-stone-400"> (uniquement)</span> : null} {broken ? <Pill tone="amber">à corriger</Pill> : null}</span>
                      <span>{editBtn("availability_sessions", se, "Séance")}{delBtn("availability_sessions", se, "cette séance")}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <div className="grid md:grid-cols-2 gap-5">
            <Card title="Horaires de la semaine" right={sessionMode ? <Pill tone="gray">inactif</Pill> : null}>
              {DAYS.map((day, i) => {
                const rows = d.availabilities.filter(av => Number(av.day_of_week) === i);
                return (
                  <div key={day} className="flex items-center justify-between py-2 border-t border-stone-100 first:border-0 text-sm">
                    <span className="w-24 font-medium">{day}</span>
                    <span className="flex-1 text-stone-600">{rows.length ? rows.map(av => `${hm(av.start_time)} – ${hm(av.end_time)}${av.break_start ? ` (pause ${hm(av.break_start)}–${hm(av.break_end)})` : ""}`).join(", ") : <span className="text-stone-300">Fermé</span>}</span>
                    {rows[0] ? editBtn("availabilities", rows[0], `Horaires du ${day.toLowerCase()}`) : null}
                  </div>
                );
              })}
            </Card>
            <Card title="Jours exceptionnels">
              {!d.overrides.length ? <Empty>Aucune exception.</Empty> :
                d.overrides.map(o => (
                  <div key={o.id} className="flex items-center justify-between gap-2 py-2 border-t border-stone-100 first:border-0 text-sm">
                    <span className="w-28 font-medium">{dateFr(o.date)}</span>
                    <span className="flex-1">{o.is_closed ? <Pill tone="gray">Fermé</Pill> : `${hm(o.start_time)} – ${hm(o.end_time)}`}</span>
                    <span>{editBtn("availability_overrides", o, `Exception du ${dateFr(o.date)}`)}{delBtn("availability_overrides", o, `l'exception du ${dateFr(o.date)}`)}</span>
                  </div>
                ))}
              {!!d.blocked.length && (
                <>
                  <h4 className="text-xs font-semibold text-stone-500 uppercase tracking-wide mt-4 mb-1">Périodes bloquées</h4>
                  {d.blocked.map(b => (
                    <div key={b.id} className="flex items-center justify-between py-2 border-t border-stone-100 text-sm">
                      <span>{s(b.date_start).slice(0, 10)} → {s(b.date_end).slice(0, 10)} {b.reason ? <span className="text-stone-400">· {s(b.reason)}</span> : null}</span>
                      {delBtn("blocked_slots", b, "ce blocage")}
                    </div>
                  ))}
                </>
              )}
            </Card>
          </div>
        </>
      )}

      {tab === "rdv" && <BookingsTab d={d} nowWall={nowWall} editBtn={editBtn} />}

      {tab === "journal" && (
        <Card title="Interventions admin">
          {d.audit === null ? <p className="text-sm text-amber-700">Journal indisponible (table admin_audit absente).</p> :
            !d.audit.length ? <Empty>Aucune intervention sur ce compte.</Empty> :
              d.audit.map(l => (
                <div key={l.id} className="py-3 border-t border-stone-100 first:border-0 text-sm">
                  <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{l.action === "delete" ? "Suppression" : "Modification"} · {tableLabel(String(l.table_name))}</span><span className="text-stone-400 text-xs">{real(l.created_at)} · {s(l.admin_email)}</span></div>
                  <Diff before={l.before as Record<string, unknown> | null} after={l.after as Record<string, unknown> | null} />
                </div>
              ))}
        </Card>
      )}

      {edit && <EditDrawer {...edit} services={d.services} fields={d.editable[edit.table] ?? []} api={api} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); flash("Enregistré"); reload(); }} />}
      {del && (
        <Confirm title="Êtes-vous sûr de vouloir supprimer ?" onClose={() => setDel(null)} body={<>Supprimer {del.label} ? Ce sera noté dans le journal, mais c&apos;est définitif.</>}
          actions={<><Button onClick={() => setDel(null)}>Annuler</Button><Button variant="danger" onClick={async () => {
            try { await api({ action: "delete", table: del.table, id: del.row.id }); setDel(null); flash("Supprimé"); reload(); } catch (e) { flash(`Erreur : ${(e as Error).message}`); }
          }}>Supprimer</Button></>} />
      )}
      {confirm && (
        <Confirm title={confirm.title} onClose={() => setConfirm(null)} body={confirm.body}
          actions={<><Button onClick={() => setConfirm(null)}>Annuler</Button><Button variant="primary" onClick={async () => { const c = confirm; setConfirm(null); await c.run(); }}>Oui, confirmer</Button></>} />
      )}
      {toast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg">{toast}</div>}
    </div>
  );
}

function Info({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="flex flex-col text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-4 py-1.5 border-t border-stone-100 first:border-0">
          <dt className="w-36 shrink-0 text-stone-500">{k}</dt><dd className="flex-1 min-w-0 break-words flex flex-wrap gap-1.5 items-center">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const tableLabel = (t: string) => ({ prestas: "réglages", services: "prestation", service_options: "option", availabilities: "horaires", availability_overrides: "exception", availability_sessions: "séance", bookings: "rendez-vous", blocked_slots: "blocage" }[t] ?? t);

function Diff({ before, after }: { before: Record<string, unknown> | null; after: Record<string, unknown> | null }) {
  if (!after) return <div className="text-xs text-stone-500 mt-1">Ligne supprimée.</div>;
  return (
    <ul className="mt-1 flex flex-col gap-0.5">
      {Object.keys(after).map(k => (
        <li key={k} className="text-xs text-stone-600"><span className="text-stone-400">{k}</span> : <span className="line-through text-stone-400">{label(k, before?.[k])}</span> → <span className="font-medium text-stone-800">{label(k, after[k])}</span></li>
      ))}
    </ul>
  );
}

function BookingsTab({ d, nowWall, editBtn }: { d: Detail; nowWall: string; editBtn: (t: string, r: Row, title: string, warn?: string) => React.ReactNode }) {
  const [filter, setFilter] = useState<"upcoming" | "past" | "pending" | "cancelled">("upcoming");
  const [q, setQ] = useState("");
  let list = d.bookings.filter(b => {
    if (filter === "cancelled") return b.status === "cancelled";
    if (filter === "pending") return b.status === "pending";
    if (b.status === "cancelled") return false;
    return filter === "upcoming" ? String(b.booked_at) >= nowWall : String(b.booked_at) < nowWall;
  });
  if (q.trim()) { const t = q.trim().toLowerCase(); list = list.filter(b => [b.client_name, b.client_email, b.client_phone, b.service_name].some(v => String(v ?? "").toLowerCase().includes(t))); }
  if (filter === "upcoming") list = [...list].reverse();
  const groups: { day: string; items: Row[] }[] = [];
  for (const b of list) { const day = String(b.booked_at).slice(0, 10); const g = groups.at(-1); if (g?.day === day) g.items.push(b); else groups.push({ day, items: [b] }); }
  const tone = (st: unknown): Tone => st === "confirmed" ? "green" : st === "pending" ? "amber" : "gray";
  const warn = "Changer le statut envoie un email à la cliente (annulation, ou « de nouveau confirmé »). L'acompte n'est pas remboursé d'ici : la presta le fait depuis l'app, ou via son dashboard Stripe.";

  return (
    <Card title="Rendez-vous (6 derniers mois et à venir)">
      <div className="flex flex-wrap gap-3 mb-4">
        <Chips value={filter} onChange={setFilter} options={[{ value: "upcoming", label: "À venir" }, { value: "past", label: "Passés" }, { value: "pending", label: "En attente" }, { value: "cancelled", label: "Annulés" }]} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une cliente…" className={`${inputCls} !w-56 !py-1.5`} />
      </div>
      {!groups.length ? <Empty>Aucun rendez-vous.</Empty> : groups.map(g => (
        <div key={g.day} className="mb-4">
          <h4 className="text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1 capitalize">{wallDay(g.items[0].booked_at)}</h4>
          {g.items.map(b => (
            <div key={b.id} className="flex flex-wrap items-center gap-3 py-2.5 border-t border-stone-100">
              <span className="w-12 text-sm font-semibold tabular-nums">{wallTime(b.booked_at)}</span>
              <div className="flex-1 min-w-[180px]">
                <div className="text-sm font-medium">{s(b.client_name)} <span className="font-normal text-stone-500">· {s(b.service_name)} ({s(b.duration_min)} min)</span></div>
                <div className="text-xs text-stone-500">{[b.client_email, b.client_phone, b.location_label].filter(Boolean).join(" · ")}</div>
              </div>
              <span className="text-sm">{eur(b.price)}{b.deposit_status && b.deposit_status !== "none" ? <span className="text-xs text-stone-500"> · acompte {eur(b.deposit_amount)} {label("deposit_status", b.deposit_status)}</span> : null}</span>
              <Pill tone={tone(b.status)}>{label("status", b.status)}</Pill>
              {editBtn("bookings", b, "Rendez-vous", warn)}
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}

function toInput(kind: string, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (kind === "time") return String(v).slice(0, 5);
  if (kind === "datetime") { const d = new Date(String(v)); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
  return String(v);
}

function EditDrawer({ table, row, title, warn, fields, services, api, onClose, onSaved }: Edit & {
  fields: FieldDef[]; services: Row[]; api: Api; onClose: () => void; onSaved: () => void;
}) {
  const initial = (f: FieldDef) => f.kind === "bool" ? !!row[f.col] : toInput(f.kind, row[f.col]);
  const [vals, setVals] = useState<Record<string, unknown>>(() => Object.fromEntries(fields.map(f => [f.col, initial(f)])));
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState(false);
  const changed = fields.filter(f => initial(f) !== vals[f.col]);
  const show = (f: FieldDef, v: unknown) => f.kind === "bool" ? (v ? "Oui" : "Non") : f.col === "service_id" ? (v ? s(services.find(x => x.id === v)?.name ?? v) : "Toutes les prestations") : f.kind === "enum" ? label(f.col, v) : (v === "" ? "vide" : s(v));
  const set = (col: string, v: unknown) => setVals(x => ({ ...x, [col]: v }));

  async function save() {
    const patch: Record<string, unknown> = {};
    for (const f of changed) { let v = vals[f.col]; if (f.kind === "datetime" && v) v = new Date(String(v)).toISOString(); patch[f.col] = v; }
    setSaving(true);
    try { await api({ action: "update", table, id: row.id, patch }); onSaved(); }
    catch (e) { setErr((e as Error).message); setReview(false); }
    finally { setSaving(false); }
  }

  return (<>
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="w-full max-w-md h-full bg-surface flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200">
          <h2 className="font-head text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="text-2xl text-stone-400 hover:text-stone-800">×</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">
          {warn && <p className="text-sm text-amber-900 bg-amber-50 ring-1 ring-amber-200 rounded-xl p-3">{warn}</p>}
          {fields.map(f => {
            const isChanged = changed.includes(f);
            return (
              <div key={f.col} className="flex flex-col gap-1.5">
                <span className={`text-sm font-medium ${isChanged ? "text-accent-700" : "text-stone-700"}`}>{f.label}{isChanged ? " •" : ""}</span>
                {f.kind === "bool" ? (
                  <div className="flex items-center gap-3"><Toggle checked={!!vals[f.col]} onChange={v => set(f.col, v)} label={f.label} /><span className="text-sm text-stone-500">{vals[f.col] ? "Oui" : "Non"}</span></div>
                ) : f.kind === "enum" ? (
                  <Chips value={String(vals[f.col])} onChange={v => set(f.col, v)} options={f.options!.map(o => ({ value: o, label: label(f.col, o) }))} />
                ) : f.col === "service_id" ? (
                  <select className={inputCls} value={String(vals[f.col])} onChange={e => set(f.col, e.target.value)}>
                    <option value="">Toutes les prestations</option>
                    {services.map(x => <option key={x.id} value={x.id}>{s(x.name)}{x.is_active ? "" : " (masquée)"}</option>)}
                  </select>
                ) : (
                  <input className={inputCls} value={String(vals[f.col])} onChange={e => set(f.col, e.target.value)}
                    inputMode={f.kind === "int" || f.kind === "num" ? "decimal" : undefined}
                    type={f.kind === "time" ? "time" : f.kind === "date" ? "date" : f.kind === "datetime" ? "datetime-local" : "text"} />
                )}
              </div>
            );
          })}
          {err && <p className="text-sm text-red-700 bg-red-50 rounded-xl p-3">{err}</p>}
        </div>
        <div className="px-6 py-4 border-t border-stone-200 flex gap-2 justify-end">
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!changed.length || saving} onClick={() => setReview(true)}>{changed.length ? `Enregistrer (${changed.length})` : "Aucun changement"}</Button>
        </div>
      </aside>
    </div>
    {review && (
      <Confirm title="Êtes-vous sûr de vouloir enregistrer ?" onClose={() => !saving && setReview(false)}
        body={<>
          <p className="mb-2">{title} :</p>
          <ul className="flex flex-col gap-1 mb-2">
            {changed.map(f => <li key={f.col}><b>{f.label}</b> : <span className="line-through text-stone-400">{show(f, initial(f))}</span> → <b>{show(f, vals[f.col])}</b></li>)}
          </ul>
          {warn && <p className="text-amber-800">{warn}</p>}
          <p className="text-xs text-stone-400 mt-2">La modification est immédiate, notée dans le journal, et t&apos;envoie un email d&apos;alerte.</p>
        </>}
        actions={<><Button disabled={saving} onClick={() => setReview(false)}>Revenir</Button><Button variant="primary" disabled={saving} onClick={save}>{saving ? "Enregistrement…" : "Oui, enregistrer"}</Button></>} />
    )}
  </>);
}
