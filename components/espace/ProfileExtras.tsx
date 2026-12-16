"use client";
import { useCallback, useEffect, useState } from "react";
import { sb } from "@/lib/espace/client";
import { useEspace } from "@/components/espace/EspaceShell";
import { Toggle } from "@/components/espace/ui";
import { fmtEuros } from "@/lib/espace/data";

// Écrans du Profil repris de l'app (mêmes tables, mêmes textes) :
// Moyens de paiement (app/payment-methods.tsx), Règles de prix (app/price-rules.tsx + lib/priceRules.ts),
// Questions de suivi (app/follow-up-questions.tsx + lib/followUp.ts), Rappels SMS (app/sms-reminders.tsx).

const card = "bg-surface border border-stone-200 rounded-2xl";
const section = "text-[13px] font-bold text-stone-400 tracking-wider uppercase mt-2";
const input = "w-full border border-stone-200 rounded-xl px-3.5 py-2.5 text-[15px] bg-surface text-stone-900 focus:outline-none focus:border-accent-500";
const primary = "min-h-12 rounded-xl bg-accent-600 text-on-accent font-bold disabled:opacity-50";
function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button onClick={onClick} aria-pressed={on} className={`px-3 py-1.5 rounded-full text-sm border ${on ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-700"}`}>{label}</button>;
}
function Title({ children, sub }: { children: string; sub?: string }) {
  return <div><h1 className="font-head text-[28px] text-stone-900">{children}</h1>{sub && <p className="text-sm text-stone-400 mt-1 leading-snug">{sub}</p>}</div>;
}

/* ── Moyens de paiement ─────────────────────────────────────────────────── */
const METHODS = [
  { key: "cash", label: "Espèces" }, { key: "card", label: "Carte bancaire" }, { key: "transfer", label: "Virement" },
  { key: "wero", label: "Wero" }, { key: "paypal", label: "PayPal" }, { key: "cheque", label: "Chèque" },
];
export function PaymentMethods() {
  const { presta } = useEspace();
  const [sel, setSel] = useState<string[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => {
    sb().from("prestas").select("payment_methods, payment_note").eq("id", presta.id).single().then(({ data, error }) => {
      if (error) { setMsg("Impossible de charger tes moyens de paiement."); setSel([]); return; }
      const d = data as { payment_methods: string[] | null; payment_note: string | null };
      setSel(d.payment_methods ?? []); setNote(d.payment_note ?? "");
    });
  }, [presta.id]);
  async function save() {
    if (!sel) return;
    setBusy(true); setMsg("");
    const ordered = METHODS.map(m => m.key).filter(k => sel.includes(k));
    const { error } = await sb().from("prestas").update({ payment_methods: ordered.length ? ordered : null, payment_note: note.trim() || null }).eq("id", presta.id);
    setBusy(false); setMsg(error ? "Échec de l'enregistrement, réessaie." : "Enregistré");
  }
  return (
    <div className="flex flex-col gap-3">
      <Title sub="Ce que tu acceptes sur place. C'est affiché dans l'email de confirmation et le rappel, avec le montant qui reste à régler (acompte déduit).">Moyens de paiement</Title>
      {!sel ? <p className="text-sm text-stone-400">Chargement…</p> : <>
        <div className={`${card} divide-y divide-stone-200`}>
          {METHODS.map(m => {
            const on = sel.includes(m.key);
            return (
              <button key={m.key} onClick={() => { setMsg(""); setSel(p => p!.includes(m.key) ? p!.filter(x => x !== m.key) : [...p!, m.key]); }}
                role="checkbox" aria-checked={on} className="w-full flex items-center gap-3 px-4 min-h-[52px] text-left text-[15px] text-stone-900">
                <span className="flex-1">{m.label}</span>
                <span className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center text-xs ${on ? "bg-accent-600 border-accent-600 text-on-accent" : "border-stone-300"}`}>{on ? "✓" : ""}</span>
              </button>
            );
          })}
        </div>
        <p className={section}>Précision (facultatif)</p>
        <textarea value={note} onChange={e => { setMsg(""); setNote(e.target.value); }} maxLength={200} rows={3}
          placeholder="Wero au 06 12 34 56 78, pas de billets de 100 €" className={input} />
        <button onClick={save} disabled={busy} className={primary}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {msg && <p className="text-sm text-center text-stone-500">{msg}</p>}
      </>}
    </div>
  );
}

/* ── Questions de suivi ─────────────────────────────────────────────────── */
const MAX_QUESTIONS = 5, MAX_OPTIONS = 6;
const IDEAS = ["Quelle coloration / nuance ?", "Temps de pose", "Soin utilisé", "Coupe réalisée", "État du cheveu", "Remarques pour la prochaine fois"];
type Question = { id: string; label: string; position: number; options: string[] | null };
export function FollowUpQuestions() {
  const { presta } = useEspace();
  const [qs, setQs] = useState<Question[] | null>(null);
  const [draft, setDraft] = useState("");
  const [edit, setEdit] = useState<{ id: string; label: string; options: string[] | null; newOpt: string } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await sb().from("presta_questions").select("id, label, position, options").eq("presta_id", presta.id).order("position");
    if (error) setErr("Impossible de charger tes questions.");
    setQs((data ?? []) as Question[]);
  }, [presta.id]);
  useEffect(() => { load(); }, [load]);

  async function add(label: string) {
    const l = label.trim(); if (!l || !qs || qs.length >= MAX_QUESTIONS) return;
    setBusy(true); setErr("");
    const pos = qs.length ? Math.max(...qs.map(q => q.position)) + 1 : 0;
    const { error } = await sb().from("presta_questions").insert({ presta_id: presta.id, label: l, position: pos });
    setBusy(false);
    if (error) return setErr("La question n'a pas pu être ajoutée.");
    setDraft(""); load();
  }
  async function saveEdit() {
    if (!edit) return;
    const label = edit.label.trim(); if (!label) return setErr("Écris la question.");
    const opts = edit.options?.map(o => o.trim()).filter(Boolean) ?? null;
    const pending = edit.newOpt.trim();
    if (opts && pending && opts.length < MAX_OPTIONS && !opts.includes(pending)) opts.push(pending);
    if (opts && opts.length === 0) return setErr("Ajoute au moins une option, ou choisis « Réponse libre ».");
    setBusy(true); setErr("");
    const { error } = await sb().from("presta_questions").update({ label, options: opts }).eq("id", edit.id);
    setBusy(false);
    if (error) return setErr("Modification impossible.");
    setEdit(null); load();
  }
  async function remove(q: Question) {
    if (!confirm("Supprimer la question ? Les réponses déjà notées sont conservées dans les fiches RDV.")) return;
    await sb().from("presta_questions").delete().eq("id", q.id); load();
  }
  async function move(i: number, dir: -1 | 1) {
    if (!qs) return; const j = i + dir; if (j < 0 || j >= qs.length) return;
    const next = [...qs]; [next[i], next[j]] = [next[j], next[i]]; setQs(next);
    await Promise.all(next.map((q, k) => sb().from("presta_questions").update({ position: k }).eq("id", q.id)));
  }
  const full = (qs?.length ?? 0) >= MAX_QUESTIONS;
  const ideas = IDEAS.filter(i => !qs?.some(q => q.label.toLowerCase() === i.toLowerCase()));
  return (
    <div className="flex flex-col gap-3">
      <Title sub="À remplir après chaque rendez-vous, dans la fiche du RDV. Tes client(e)s ne les voient jamais. Au RDV suivant, tu retrouves tes réponses de la dernière fois.">Questions de suivi</Title>
      {!qs ? <p className="text-sm text-stone-400">Chargement…</p> : <>
        <div className={`${card} divide-y divide-stone-200`}>
          {qs.length === 0 && <p className="px-4 py-4 text-sm text-stone-400">Aucune question pour l&apos;instant.</p>}
          {qs.map((q, i) => (
            <div key={q.id}>
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex flex-col text-stone-400 text-xs leading-none">
                  <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter" className="disabled:opacity-30 p-0.5">▲</button>
                  <button onClick={() => move(i, 1)} disabled={i === qs.length - 1} aria-label="Descendre" className="disabled:opacity-30 p-0.5">▼</button>
                </span>
                <button onClick={() => setEdit(edit?.id === q.id ? null : { id: q.id, label: q.label, options: q.options, newOpt: "" })} className="flex-1 text-left">
                  <span className="block text-[15px] font-semibold text-stone-900">{q.label}</span>
                  <span className="block text-[13px] text-stone-400">{q.options ? `Choix : ${q.options.join(", ")}, Autre` : "Réponse libre"}</span>
                </button>
                <button onClick={() => remove(q)} aria-label="Supprimer" className="text-stone-400 text-lg">🗑</button>
              </div>
              {edit?.id === q.id && (
                <div className="px-4 pb-4 flex flex-col gap-2">
                  <p className="text-xs text-stone-500">Question</p>
                  <input value={edit.label} maxLength={120} onChange={e => setEdit({ ...edit, label: e.target.value })} className={input} />
                  <p className="text-xs text-stone-500 mt-2">Type de réponse</p>
                  <div className="flex bg-stone-100 rounded-xl p-[3px]">
                    {([["Réponse libre", false], ["Choix", true]] as const).map(([l, choice]) => (
                      <button key={l} onClick={() => setEdit({ ...edit, options: choice ? (edit.options ?? []) : null })}
                        className={`flex-1 py-2 rounded-[10px] text-sm font-semibold ${!!edit.options === choice ? "bg-surface text-accent-700 shadow-sm" : "text-stone-400"}`}>{l}</button>
                    ))}
                  </div>
                  {edit.options && <>
                    {edit.options.map((o, k) => (
                      <div key={k} className="flex gap-2 items-center">
                        <input value={o} maxLength={60} onChange={e => setEdit({ ...edit, options: edit.options!.map((x, j) => j === k ? e.target.value : x) })} className={input} />
                        <button onClick={() => setEdit({ ...edit, options: edit.options!.filter((_, j) => j !== k) })} aria-label="Retirer l'option" className="text-stone-400 text-xl">×</button>
                      </div>
                    ))}
                    {edit.options.length < MAX_OPTIONS && (
                      <div className="flex gap-2 items-center">
                        <input value={edit.newOpt} maxLength={60} placeholder={`Option ${edit.options.length + 1}`} onChange={e => setEdit({ ...edit, newOpt: e.target.value })}
                          onKeyDown={e => { if (e.key === "Enter" && edit.newOpt.trim()) setEdit({ ...edit, options: [...edit.options!, edit.newOpt.trim()], newOpt: "" }); }} className={input} />
                        <button onClick={() => edit.newOpt.trim() && setEdit({ ...edit, options: [...edit.options!, edit.newOpt.trim()], newOpt: "" })} className="text-accent-700 text-2xl" aria-label="Ajouter l'option">+</button>
                      </div>
                    )}
                    <p className="text-xs text-stone-400">{edit.options.length} / {MAX_OPTIONS} · « Autre… » (champ libre) est toujours proposé en plus.</p>
                  </>}
                  <div className="flex justify-end gap-3 mt-2">
                    <button onClick={() => setEdit(null)} className="text-sm text-stone-500">Annuler</button>
                    <button onClick={saveEdit} disabled={busy} className="px-4 py-2 rounded-xl bg-accent-600 text-on-accent text-sm font-semibold">Enregistrer</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-stone-400 text-right">{qs.length} / {MAX_QUESTIONS}</p>
        {!full && <>
          <div className={`${card} flex items-center gap-2 px-3`}>
            <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={120} placeholder="Quelle coloration as-tu utilisée ?"
              onKeyDown={e => e.key === "Enter" && add(draft)} className="flex-1 py-3 bg-transparent text-[15px] focus:outline-none" />
            <button onClick={() => add(draft)} disabled={busy || !draft.trim()} className="text-accent-700 text-2xl disabled:opacity-30" aria-label="Ajouter">+</button>
          </div>
          {ideas.length > 0 && <>
            <p className={section}>Idées</p>
            <div className="flex flex-wrap gap-2">{ideas.map(i => <button key={i} onClick={() => add(i)} disabled={busy} className="px-3 py-1.5 rounded-full border border-stone-200 bg-surface text-sm text-stone-700">+ {i}</button>)}</div>
          </>}
        </>}
        {err && <p className="text-sm text-red-600">{err}</p>}
      </>}
    </div>
  );
}

/* ── Règles de prix ─────────────────────────────────────────────────────── */
type Condition =
  | { field: "lead_hours"; op: "lt" | "gt"; value: number }
  | { field: "weekday"; op: "in"; value: number[] }
  | { field: "start_time"; op: "before" | "from"; value: string }
  | { field: "start_time"; op: "between"; value: [string, string] }
  | { field: "date"; op: "between"; value: [string, string] }
  | { field: "location"; op: "in"; value: string[] };
type Rule = { id: string; name: string; is_active: boolean; position: number; conditions: Condition[]; direction: "up" | "down"; effect_type: "percent" | "fixed"; effect_value: number; apply_to_new: boolean };
type Draft = { id?: string; name: string; is_active: boolean; condition: Condition | null; direction: "up" | "down"; effect_type: "percent" | "fixed"; value: string; apply_to_new: boolean; applyAll: boolean };
const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const FIELDS: { field: Condition["field"]; label: string }[] = [
  { field: "lead_hours", label: "Délai avant le RDV" }, { field: "weekday", label: "Jour" }, { field: "start_time", label: "Heure de début" },
  { field: "date", label: "Période" }, { field: "location", label: "Lieu" },
];
const hLabel = (hhmm: string) => { const [h, m] = hhmm.split(":"); return `${Number(h)} h${m && m !== "00" ? ` ${m}` : ""}`; };
const frDate = (iso: string) => iso ? iso.split("-").reverse().join("/") : "…";
const addHours = (hhmm: string, n: number) => { const [h, m] = hhmm.split(":").map(Number); return `${String(Math.min(23, h + n)).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
function describeCondition(c: Condition, locs: { id: string; label: string }[]): string {
  switch (c.field) {
    case "lead_hours": return `Délai ${c.op === "lt" ? "<" : ">"} ${c.value} h`;
    case "weekday": return c.value.length ? c.value.slice().sort().map(d => DAYS[d]).join(", ") : "Aucun jour";
    case "start_time": return c.op === "between" ? `Début entre ${hLabel(c.value[0])} et ${hLabel(c.value[1])}` : `Début ${c.op === "before" ? "avant" : "à partir de"} ${hLabel(c.value)}`;
    case "date": return `Du ${frDate(c.value[0])} au ${frDate(c.value[1])}`;
    case "location": return c.value.map(id => locs.find(l => l.id === id)?.label ?? "?").join(", ") || "Aucun lieu";
  }
}
const describeEffect = (r: { direction: string; effect_type: string; effect_value: number }) =>
  `${r.direction === "up" ? "+" : "−"}${r.effect_type === "percent" ? `${String(r.effect_value).replace(".", ",")} %` : fmtEuros(r.effect_value)}`;
function defaultCondition(field: Condition["field"]): Condition {
  switch (field) {
    case "lead_hours": return { field, op: "lt", value: 12 };
    case "weekday": return { field, op: "in", value: [5] };
    case "start_time": return { field, op: "from", value: "19:00" };
    case "date": return { field, op: "between", value: ["", ""] };
    case "location": return { field, op: "in", value: [] };
  }
}
function conditionError(c: Condition): string | null {
  switch (c.field) {
    case "lead_hours": return Number(c.value) > 0 ? null : "Indique un délai en heures.";
    case "weekday": return c.value.length ? null : "Choisis au moins un jour.";
    case "start_time": return c.op !== "between" || c.value[0] < c.value[1] ? null : "L'heure de début doit précéder l'heure de fin.";
    case "date": return !c.value.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) ? "Choisis les deux dates." : c.value[0] <= c.value[1] ? null : "La date de début doit précéder la fin.";
    case "location": return c.value.length ? null : "Choisis au moins un lieu.";
  }
}
function startPreview(c: Extract<Condition, { field: "start_time" }>) {
  if (c.op === "before") return `S'applique aux RDV qui commencent avant ${hLabel(c.value)} (pas à ${hLabel(c.value)} pile).`;
  if (c.op === "from") return `S'applique aux RDV qui commencent à ${hLabel(c.value)} ou plus tard.`;
  return `S'applique aux RDV qui commencent entre ${hLabel(c.value[0])} et ${hLabel(c.value[1])} (${hLabel(c.value[1])} exclu).`;
}

export function PriceRules({ onBack }: { onBack: () => void }) {
  const { presta } = useEspace();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [locs, setLocs] = useState<{ id: string; label: string }[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const [r, l] = await Promise.all([
      sb().from("price_rules").select("*").eq("presta_id", presta.id).order("position"),
      sb().from("presta_locations").select("id, label").eq("presta_id", presta.id).order("position"),
    ]);
    setRules(((r.data ?? []) as Rule[]).map(x => ({ ...x, effect_value: Number(x.effect_value) })));
    setLocs((l.data ?? []) as { id: string; label: string }[]);
  }, [presta.id]);
  useEffect(() => { load(); }, [load]);

  async function toggle(r: Rule, v: boolean) {
    setRules(list => list?.map(x => x.id === r.id ? { ...x, is_active: v } : x) ?? null);
    const { error } = await sb().from("price_rules").update({ is_active: v }).eq("id", r.id);
    if (error) load();
  }
  async function save() {
    if (!draft) return; setErr("");
    const value = Number(draft.value.replace(",", "."));
    if (!draft.name.trim()) return setErr("Donne un nom à la règle (ton client(e) le verra).");
    if (!draft.condition) return setErr("Choisis un critère.");
    const ce = conditionError(draft.condition); if (ce) return setErr(ce);
    if (!(value > 0)) return setErr("Indique de combien le prix change.");
    if (draft.effect_type === "percent" && value > 100) return setErr("100 % maximum.");
    const row = { name: draft.name.trim(), is_active: draft.is_active, conditions: [draft.condition], direction: draft.direction, effect_type: draft.effect_type, effect_value: Math.round(value * 100) / 100, apply_to_new: draft.apply_to_new };
    setBusy(true);
    try {
      if (draft.id) { const { error } = await sb().from("price_rules").update(row).eq("id", draft.id); if (error) throw error; }
      else {
        const { data, error } = await sb().from("price_rules").insert({ ...row, presta_id: presta.id, position: rules?.length ?? 0 }).select("id").single();
        if (error) throw error;
        if (draft.applyAll && data) {
          const { data: svcs } = await sb().from("services").select("id").eq("presta_id", presta.id);
          if (svcs?.length) { const { error: e2 } = await sb().from("service_price_rules").insert(svcs.map(x => ({ service_id: x.id, rule_id: data.id }))); if (e2) throw e2; }
        }
      }
      setDraft(null); load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(false); }
  }
  async function remove() {
    if (!draft?.id || !confirm("Supprimer la règle ? Elle sera retirée de toutes tes prestations. Les RDV déjà pris gardent leur prix.")) return;
    const { error } = await sb().from("price_rules").delete().eq("id", draft.id);
    if (error) setErr(error.message); else { setDraft(null); load(); }
  }
  const patch = (c: Condition) => setDraft(d => d && { ...d, condition: c });
  const back = "self-start min-h-11 text-[15px] font-semibold text-accent-700";

  if (draft) {
    const c = draft.condition;
    return (
      <div className="flex flex-col gap-3">
        <button onClick={() => setDraft(null)} className={back}>‹ Règles de prix</button>
        <h1 className="font-head text-[28px] text-stone-900">{draft.id ? "Modifier la règle" : "Nouvelle règle"}</h1>
        <p className={section}>Nom</p>
        <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Dernière minute" maxLength={60} className={input} />
        <p className={section}>Critère</p>
        <div className="flex flex-wrap gap-2">
          {FIELDS.filter(f => f.field !== "location" || locs.length > 0).map(f => <Chip key={f.field} on={c?.field === f.field} label={f.label} onClick={() => c?.field !== f.field && setDraft({ ...draft, condition: defaultCondition(f.field) })} />)}
        </div>
        {c && (
          <div className={`${card} p-4 flex flex-col gap-3`}>
            {c.field === "lead_hours" && <div className="flex flex-wrap items-center gap-2">
              <Chip on={c.op === "lt"} label="Moins de" onClick={() => patch({ ...c, op: "lt" })} />
              <Chip on={c.op === "gt"} label="Plus de" onClick={() => patch({ ...c, op: "gt" })} />
              <input inputMode="numeric" value={c.value ? String(c.value) : ""} onChange={e => patch({ ...c, value: Number(e.target.value.replace(/\D/g, "")) })} placeholder="12" className={`${input} !w-20`} />
              <span className="text-sm text-stone-500">heures</span>
            </div>}
            {c.field === "weekday" && <div className="flex flex-wrap gap-2">
              {DAYS.map((d, k) => <Chip key={d} on={c.value.includes(k)} label={d} onClick={() => patch({ ...c, value: c.value.includes(k) ? c.value.filter(x => x !== k) : [...c.value, k] })} />)}
            </div>}
            {c.field === "start_time" && <>
              <p className="text-sm text-stone-500">Le RDV commence…</p>
              <div className="flex flex-wrap gap-2">
                {(["before", "from", "between"] as const).map(op => <Chip key={op} on={c.op === op} label={op === "before" ? "avant" : op === "from" ? "à partir de" : "entre"} onClick={() => {
                  if (op === c.op) return;
                  const first = Array.isArray(c.value) ? c.value[0] : c.value;
                  patch(op === "between" ? { field: "start_time", op, value: [first, addHours(first, 2)] } : { field: "start_time", op, value: first });
                }} />)}
              </div>
              {c.op === "between"
                ? <div className="flex items-center gap-2"><input type="time" step={900} value={c.value[0]} onChange={e => patch({ ...c, value: [e.target.value, c.value[1]] })} className={`${input} !w-32`} /><span className="text-sm text-stone-500">et</span><input type="time" step={900} value={c.value[1]} onChange={e => patch({ ...c, value: [c.value[0], e.target.value] })} className={`${input} !w-32`} /></div>
                : <input type="time" step={900} value={c.value} onChange={e => patch({ ...c, value: e.target.value })} className={`${input} !w-32`} />}
              <p className="text-xs text-stone-400">{startPreview(c)}</p>
            </>}
            {c.field === "date" && <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-stone-500">Du</span><input type="date" value={c.value[0]} onChange={e => patch({ ...c, value: [e.target.value, c.value[1]] })} className={`${input} !w-auto`} />
              <span className="text-sm text-stone-500">au</span><input type="date" value={c.value[1]} onChange={e => patch({ ...c, value: [c.value[0], e.target.value] })} className={`${input} !w-auto`} />
            </div>}
            {c.field === "location" && <div className="flex flex-wrap gap-2">
              {locs.map(l => <Chip key={l.id} on={c.value.includes(l.id)} label={l.label} onClick={() => patch({ ...c, value: c.value.includes(l.id) ? c.value.filter(x => x !== l.id) : [...c.value, l.id] })} />)}
            </div>}
          </div>
        )}
        <p className={section}>Alors le prix</p>
        <div className={`${card} p-4 flex flex-col gap-3`}>
          <div className="flex gap-2"><Chip on={draft.direction === "up"} label="Augmente" onClick={() => setDraft({ ...draft, direction: "up" })} /><Chip on={draft.direction === "down"} label="Baisse" onClick={() => setDraft({ ...draft, direction: "down" })} /></div>
          <div className="flex items-center gap-2">
            <input inputMode="decimal" value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} placeholder="10" className={`${input} !w-24`} />
            <Chip on={draft.effect_type === "percent"} label="%" onClick={() => setDraft({ ...draft, effect_type: "percent" })} />
            <Chip on={draft.effect_type === "fixed"} label="€" onClick={() => setDraft({ ...draft, effect_type: "fixed" })} />
          </div>
        </div>
        <p className="text-xs text-stone-400">Toutes règles confondues, le prix peut au plus doubler (+100 %) ou baisser de moitié (−50 %).</p>
        <p className={section}>Prestations</p>
        <div className={`${card} divide-y divide-stone-200`}>
          {!draft.id && <label className="flex items-center gap-3 px-4 min-h-14"><span className="flex-1 text-[15px] font-semibold text-stone-900">Appliquer à toutes mes prestations</span><Toggle checked={draft.applyAll} onChange={v => setDraft({ ...draft, applyAll: v })} /></label>}
          <label className="flex items-center gap-3 px-4 py-3"><span className="flex-1"><span className="block text-[15px] font-semibold text-stone-900">Appliquer aux nouvelles prestations</span><span className="block text-[13px] text-stone-400">Sinon, coche-la dans chaque prestation.</span></span><Toggle checked={draft.apply_to_new} onChange={v => setDraft({ ...draft, apply_to_new: v })} /></label>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button onClick={save} disabled={busy} className={primary}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {draft.id && <button onClick={remove} className="min-h-11 text-sm font-semibold text-red-600">Supprimer la règle</button>}
        <p className="text-xs text-stone-400 leading-snug">Une règle = un critère. Si plusieurs règles touchent le même créneau, elles se cumulent (chaque % est calculé sur le prix de base). Plafond sur l&apos;ensemble des règles : +100 % au maximum (le prix peut au plus doubler) et −50 % au maximum. Le prix est arrondi au 0,50 € le plus proche et affiché à ton client(e) sur chaque créneau. Un RDV déjà pris garde son prix.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <button onClick={onBack} className={back}>‹ Profil</button>
      <Title sub="Majore la dernière minute, le samedi ou la soirée, propose des heures creuses… Le prix s'ajuste tout seul sur ta page.">Règles de prix</Title>
      {!rules ? <p className="text-sm text-stone-400">Chargement…</p> : (
        <div className={`${card} divide-y divide-stone-200`}>
          {rules.length === 0 && <p className="px-4 py-4 text-sm text-stone-400">Aucune règle pour l&apos;instant.</p>}
          {rules.map(r => (
            <div key={r.id} className="flex items-center gap-3 px-4 py-3">
              <button onClick={() => { setErr(""); setDraft({ id: r.id, name: r.name, is_active: r.is_active, condition: r.conditions[0] ?? null, direction: r.direction, effect_type: r.effect_type, value: String(r.effect_value).replace(".", ","), apply_to_new: r.apply_to_new, applyAll: false }); }} className="flex-1 min-w-0 text-left">
                <span className="block text-[15px] font-semibold text-stone-900">{r.name} <span className={r.direction === "up" ? "text-red-600" : "text-green-700"}>{describeEffect(r)}</span></span>
                <span className="block text-[13px] text-stone-400 line-clamp-2">{r.conditions.map(c => describeCondition(c, locs)).join(" · ")}</span>
              </button>
              <Toggle checked={r.is_active} onChange={v => toggle(r, v)} label={`Activer ${r.name}`} />
            </div>
          ))}
        </div>
      )}
      <button onClick={() => { setErr(""); setDraft({ name: "", is_active: true, condition: null, direction: "up", effect_type: "percent", value: "", apply_to_new: true, applyAll: true }); }} className={primary}>Nouvelle règle</button>
    </div>
  );
}

/* ── Rappels SMS ────────────────────────────────────────────────────────── */
type SmsRow = { id: string; client_name: string; client_phone: string | null; booked_at: string; sms_reminder_sent_at: string | null; location_address: string | null; service_name: string | null };
const localDay = (days = 0) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtHour = (iso: string) => { const d = new Date(iso); const h = d.getUTCHours(), m = d.getUTCMinutes(); return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`; };
export function SmsReminders() {
  const { presta } = useEspace();
  const tomorrow = localDay(1);
  const [day, setDay] = useState(tomorrow);
  const [rows, setRows] = useState<SmsRow[] | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [prestaInfo, setPrestaInfo] = useState<{ name: string; address: string | null }>({ name: presta.name ?? "", address: null });

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([
      sb().from("bookings").select("id, client_name, client_phone, booked_at, sms_reminder_sent_at, location_address, service_name")
        .eq("presta_id", presta.id).in("status", ["confirmed", "pending"]).gte("booked_at", `${day}T00:00:00+00:00`).lte("booked_at", `${day}T23:59:59+00:00`).order("booked_at"),
      sb().from("prestas").select("sms_reminders, name, address").eq("id", presta.id).maybeSingle(),
    ]);
    setRows(b.error ? [] : (b.data ?? []) as SmsRow[]);
    const pd = p.data as { sms_reminders: boolean | null; name: string | null; address: string | null } | null;
    setEnabled(p.error ? null : !!pd?.sms_reminders);
    if (pd) setPrestaInfo({ name: pd.name ?? "", address: pd.address });
  }, [presta.id, day]);
  useEffect(() => { load(); }, [load]);

  async function toggle(on: boolean) {
    setEnabled(on);
    const { error } = await sb().from("prestas").update({ sms_reminders: on }).eq("id", presta.id);
    if (error) setEnabled(!on);
  }
  function message(r: SmsRow) {
    const first = r.client_name.trim().split(/\s+/)[0] || "";
    const isTomorrow = day === tomorrow;
    const when = isTomorrow ? "demain" : `le ${new Date(r.booked_at).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}`;
    const what = r.service_name ? `votre rendez-vous ${r.service_name}` : "votre rendez-vous";
    const addr = r.location_address ?? prestaInfo.address;
    return `Bonjour${first ? ` ${first}` : ""}, petit rappel : ${what} est ${when} à ${fmtHour(r.booked_at)} chez ${prestaInfo.name}${addr ? `, ${addr}` : ""}. En cas d'empêchement, merci de me prévenir. À ${isTomorrow ? "demain" : "bientôt"} !`;
  }
  async function markSent(r: SmsRow) {
    const at = new Date().toISOString();
    setRows(l => l?.map(x => x.id === r.id ? { ...x, sms_reminder_sent_at: at } : x) ?? null);
    await sb().from("bookings").update({ sms_reminder_sent_at: at }).eq("id", r.id);
  }
  const shift = (n: number) => { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + n); setDay(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); };
  const withPhone = rows?.filter(r => r.client_phone) ?? [];
  const pending = withPhone.filter(r => !r.sms_reminder_sent_at);
  const dayLabel = day === tomorrow ? "Demain" : new Date(day + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="flex flex-col gap-3">
      <Title>Rappels SMS</Title>
      <div className={`${card} flex items-center gap-3 px-4 py-3`}>
        <span className="flex-1"><span className="block text-[15px] font-semibold text-stone-900">Me prévenir chaque soir</span><span className="block text-[13px] text-stone-400">Vers 19 h, une notification (dans l&apos;app) te dit combien de client(e)s prévenir pour le lendemain.</span></span>
        {enabled !== null && <Toggle checked={enabled} onChange={toggle} />}
      </div>
      <div className="flex items-center justify-between">
        <button onClick={() => shift(-1)} aria-label="Jour précédent" className="w-10 h-10 text-2xl text-stone-900">‹</button>
        <div className="text-center">
          <p className="text-[15px] font-bold text-stone-900 first-letter:uppercase">{dayLabel}</p>
          <p className="text-[13px] text-stone-400">{withPhone.length === 0 ? "Aucun client(e) à prévenir" : pending.length === 0 ? "Tous les rappels sont envoyés" : `${pending.length} rappel${pending.length > 1 ? "s" : ""} à envoyer`}</p>
        </div>
        <button onClick={() => shift(1)} aria-label="Jour suivant" className="w-10 h-10 text-2xl text-stone-900">›</button>
      </div>
      {!rows ? <p className="text-sm text-stone-400">Chargement…</p> : (
        <div className={`${card} divide-y divide-stone-200`}>
          {rows.length === 0 && <p className="px-4 py-4 text-sm text-stone-400">Aucun rendez-vous ce jour-là.</p>}
          {rows.map(r => {
            const sent = !!r.sms_reminder_sent_at;
            return (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-12 font-head text-base text-stone-900">{fmtHour(r.booked_at)}</span>
                <span className="flex-1 min-w-0"><span className="block text-[15px] font-semibold text-stone-900 truncate">{r.client_name}</span><span className="block text-[13px] text-stone-400 truncate">{r.service_name ?? "Rendez-vous"}{r.client_phone ? ` · ${r.client_phone}` : ""}</span></span>
                {!r.client_phone ? <span className="text-xs text-stone-400">Pas de numéro</span> : (
                  <a href={`sms:${r.client_phone.replace(/\s/g, "")}?&body=${encodeURIComponent(message(r))}`} onClick={() => markSent(r)}
                    className={`px-3 py-2 rounded-xl text-sm font-semibold ${sent ? "bg-green-50 text-green-700" : "bg-accent-600 text-on-accent"}`}>{sent ? "Envoyé ✓" : "Envoyer"}</a>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="text-xs text-stone-400">Messages s&apos;ouvre avec le texte prêt pour chaque client(e) : touche Envoyer, puis reviens ici pour le suivant. Sur ordinateur, ça ne marche que si ton téléphone est relié (Messages sur Mac).</p>
    </div>
  );
}
