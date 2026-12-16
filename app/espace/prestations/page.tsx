"use client";
import { useCallback, useEffect, useState } from "react";
import { useEspace } from "@/components/espace/EspaceShell";
import { Button, Chips, Confirm, Drawer, Field, Toggle, inputCls, parseNum, resizeImage } from "@/components/espace/ui";
import { sb } from "@/lib/espace/client";
import { DURATIONS, formatDuration } from "@/lib/espace/duration";
import { fmtEuros } from "@/lib/espace/data";

// Même logique que l'écran Prestations de l'app (bookme-fresh/app/(app)/services.tsx).

type Service = {
  id: string; name: string; duration_min: number; price: number; is_active: boolean;
  photo_url: string | null; description: string | null;
  deposit_type: "none" | "fixed" | "percent" | null; deposit_value: number | null;
  rebook_days: number | null;
};
type Option = { id: string; name: string; price: number; position: number };
type Video = { id: string; video_url: string; position: number };
type Rule = { id: string; name: string; is_active: boolean; direction: "up" | "down"; effect_type: "percent" | "fixed"; effect_value: number };

const QUICK = [30, 45, 60, 75, 90];
const REBOOK: { value: number | null; label: string }[] = [null, 14, 21, 28, 42, 56].map(d => ({ value: d, label: d ? (d % 7 === 0 ? `${d / 7} sem.` : `${d} j`) : "Non" }));

export default function PrestationsPage() {
  const { presta } = useEspace();
  const [services, setServices] = useState<Service[] | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [depositsOn, setDepositsOn] = useState(false);
  const [editing, setEditing] = useState<Partial<Service> | null>(null);

  const load = useCallback(async () => {
    const [s, r, p] = await Promise.all([
      sb().from("services").select("*").eq("presta_id", presta.id).order("price"),
      sb().from("price_rules").select("id, name, is_active, direction, effect_type, effect_value").eq("presta_id", presta.id).order("position"),
      sb().from("prestas").select("deposits_enabled, stripe_charges_enabled").eq("id", presta.id).maybeSingle(),
    ]);
    setServices(((s.data ?? []) as Service[]).map(x => ({ ...x, price: Number(x.price) })));
    setRules((r.data ?? []) as Rule[]);
    setDepositsOn(!!(p.data?.deposits_enabled && p.data?.stripe_charges_enabled));
  }, [presta.id]);
  useEffect(() => { load(); }, [load]);

  async function toggleActive(svc: Service) {
    setServices(l => l!.map(x => x.id === svc.id ? { ...x, is_active: !x.is_active } : x));
    const { error } = await sb().from("services").update({ is_active: !svc.is_active }).eq("id", svc.id);
    if (error) load();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-head text-3xl font-semibold text-stone-900">Prestations</h1>
          <p className="text-sm text-stone-500">Ce que tes client(e)s peuvent réserver sur ta page.</p>
        </div>
        <Button variant="primary" onClick={() => setEditing({})}>+ Nouvelle prestation</Button>
      </div>

      {!services ? <p className="text-sm text-stone-400">Chargement…</p>
        : services.length === 0 ? (
          <div className="bg-surface border border-dashed border-stone-300 rounded-2xl p-10 text-center">
            <p className="font-head text-lg text-stone-900">Ajoute ta première prestation</p>
            <p className="text-sm text-stone-500 mt-1">Nom, durée et prix suffisent pour commencer.</p>
            <Button variant="primary" className="mt-4" onClick={() => setEditing({})}>Créer une prestation</Button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {services.map(svc => (
              <div key={svc.id} className={`bg-surface border border-stone-200 rounded-2xl overflow-hidden flex flex-col ${svc.is_active ? "" : "opacity-60"}`}>
                <button onClick={() => setEditing(svc)} className="text-left flex-1">
                  {svc.photo_url
                    ? <img src={svc.photo_url} alt="" className="w-full aspect-[4/3] object-cover" />
                    : <div className="w-full aspect-[4/3] bg-accent-50 flex items-center justify-center text-accent-600 text-sm">Pas de photo</div>}
                  <div className="p-4">
                    <p className="font-semibold text-stone-900">{svc.name}</p>
                    <p className="text-sm text-stone-500 mt-0.5">{formatDuration(svc.duration_min)} · {fmtEuros(svc.price)}
                      {svc.deposit_type && svc.deposit_type !== "none" && svc.deposit_value ? ` · acompte ${svc.deposit_type === "percent" ? `${svc.deposit_value} %` : fmtEuros(Number(svc.deposit_value))}` : ""}</p>
                    {svc.description && <p className="text-xs text-stone-400 mt-2 line-clamp-2">{svc.description}</p>}
                  </div>
                </button>
                <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 text-sm">
                  <span className="text-stone-500">{svc.is_active ? "Visible sur ma page" : "Masquée"}</span>
                  <Toggle checked={svc.is_active} onChange={() => toggleActive(svc)} label={`${svc.name} visible`} />
                </div>
              </div>
            ))}
          </div>
        )}

      {editing && <Editor svc={editing} prestaId={presta.id} rules={rules} depositsOn={depositsOn} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function Editor({ svc, prestaId, rules, depositsOn, onClose, onSaved }: { svc: Partial<Service>; prestaId: string; rules: Rule[]; depositsOn: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(svc.name ?? "");
  const [price, setPrice] = useState(svc.price != null ? String(svc.price).replace(".", ",") : "");
  const [duration, setDuration] = useState(svc.duration_min ?? 60);
  const [description, setDescription] = useState(svc.description ?? "");
  const [isActive, setIsActive] = useState(svc.is_active ?? true);
  const [depType, setDepType] = useState<"none" | "fixed" | "percent">(svc.deposit_type ?? "none");
  const [depValue, setDepValue] = useState(svc.deposit_value ? String(svc.deposit_value).replace(".", ",") : "");
  const [rebook, setRebook] = useState<number | null>(svc.rebook_days ?? null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(svc.photo_url ?? null);
  const [options, setOptions] = useState<Option[]>([]);
  const [optName, setOptName] = useState(""); const [optPrice, setOptPrice] = useState("");
  const [videos, setVideos] = useState<Video[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [ruleIds, setRuleIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [subError, setSubError] = useState("");
  const [confirm, setConfirm] = useState<null | { kind: "delete" } | { kind: "hide"; future: number }>(null);

  useEffect(() => {
    if (!svc.id) return;
    sb().from("service_options").select("id, name, price, position").eq("service_id", svc.id).order("position")
      .then(({ data }) => setOptions(((data ?? []) as Option[]).map(o => ({ ...o, price: Number(o.price) }))));
    sb().from("service_videos").select("id, video_url, position").eq("service_id", svc.id).order("position")
      .then(({ data }) => setVideos((data ?? []) as Video[]));
    sb().from("service_price_rules").select("rule_id").eq("service_id", svc.id)
      .then(({ data }) => setRuleIds((data ?? []).map(r => r.rule_id as string)));
  }, [svc.id]);

  async function uploadPhoto(id: string, file: File) {
    const blob = await resizeImage(file, 900);
    const path = `${id}/photo.jpg`; // 1er segment = id du service (policy du bucket)
    const { error } = await sb().storage.from("service-photos").upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (error) throw error;
    return `${sb().storage.from("service-photos").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  }

  async function save() {
    setError("");
    const priceNum = parseNum(price);
    if (!name.trim()) return setError("Donne un nom à ta prestation.");
    if (!priceNum || priceNum < 0) return setError("Indique un prix.");
    const depNum = depType === "none" ? 0 : parseNum(depValue);
    if (depType !== "none" && (isNaN(depNum) || depNum <= 0)) return setError("Indique le montant de l'acompte.");
    if (depType === "percent" && depNum > 100) return setError("L'acompte ne peut pas dépasser 100 %.");
    if (depType === "fixed" && depNum > priceNum) return setError("L'acompte ne peut pas dépasser le prix.");

    setBusy(true);
    try {
      const fields = { name: name.trim(), price: priceNum, duration_min: duration, description: description.trim() || null, is_active: isActive,
        deposit_type: depNum > 0 ? depType : "none", deposit_value: depNum > 0 ? depNum : 0, rebook_days: rebook };
      if (svc.id) {
        const photo_url = photo ? await uploadPhoto(svc.id, photo) : svc.photo_url ?? null;
        const { error } = await sb().from("services").update({ ...fields, photo_url }).eq("id", svc.id);
        if (error) throw error;
      } else {
        const { data, error } = await sb().from("services").insert({ presta_id: prestaId, ...fields }).select("id").single();
        if (error) throw error;
        if (photo) {
          const photo_url = await uploadPhoto(data.id, photo);
          const { error: e2 } = await sb().from("services").update({ photo_url }).eq("id", data.id);
          if (e2) throw e2;
        }
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally { setBusy(false); }
  }

  // Une prestation qui a des RDV ne se supprime pas : on propose de la masquer (comme l'app).
  async function askDelete() {
    if (!svc.id) return;
    const [all, upcoming] = await Promise.all([
      sb().from("bookings").select("id", { count: "exact", head: true }).eq("service_id", svc.id),
      sb().from("bookings").select("id", { count: "exact", head: true }).eq("service_id", svc.id).eq("status", "confirmed").gte("booked_at", new Date().toISOString()),
    ]);
    setConfirm((all.count ?? 0) > 0 ? { kind: "hide", future: upcoming.count ?? 0 } : { kind: "delete" });
  }
  async function doDelete() {
    const { error } = await sb().from("services").delete().eq("id", svc.id!);
    if (error) { setConfirm(null); setError(error.message); return; }
    onSaved();
  }
  async function doHide() {
    const { error } = await sb().from("services").update({ is_active: false }).eq("id", svc.id!);
    if (error) { setConfirm(null); setError(error.message); return; }
    onSaved();
  }

  async function addOption() {
    const n = optName.trim(); const p = optPrice.trim() === "" ? 0 : parseNum(optPrice);
    if (!n || !svc.id) return;
    if (isNaN(p) || p < 0) return setSubError("Prix d'option invalide.");
    const { data, error } = await sb().from("service_options").insert({ service_id: svc.id, name: n, price: Math.round(p * 100) / 100, position: options.length })
      .select("id, name, price, position").single();
    if (error) return setSubError(error.message);
    setSubError(""); setOptions(l => [...l, { ...(data as Option), price: Number(data.price) }]); setOptName(""); setOptPrice("");
  }
  async function removeOption(o: Option) {
    setOptions(l => l.filter(x => x.id !== o.id));
    await sb().from("service_options").delete().eq("id", o.id);
  }
  async function addVideo() {
    const url = videoUrl.trim(); if (!url || !svc.id) return;
    setSubError("");
    const { data: r, error: e } = await sb().functions.invoke("resolve-video-url", { body: { url, platform: "tiktok" } });
    if (e || !r?.video_id) {
      let msg = "Lien TikTok invalide.";
      try { const b = await (e as { context?: Response })?.context?.json(); if (b?.error) msg = b.error; } catch {}
      return setSubError(r?.error ?? msg);
    }
    const { data, error } = await sb().from("service_videos").insert({ service_id: svc.id, platform: "tiktok", video_url: r.canonical_url ?? url, video_id: r.video_id, position: videos.length })
      .select("id, video_url, position").single();
    if (error) return setSubError(error.message);
    setVideos(v => [...v, data as Video]); setVideoUrl("");
  }
  async function removeVideo(v: Video) {
    setVideos(l => l.filter(x => x.id !== v.id));
    await sb().from("service_videos").delete().eq("id", v.id);
  }
  async function toggleRule(id: string) {
    if (!svc.id) return;
    const on = !ruleIds.includes(id);
    setRuleIds(l => on ? [...l, id] : l.filter(x => x !== id));
    const { error } = on
      ? await sb().from("service_price_rules").upsert({ service_id: svc.id, rule_id: id }, { ignoreDuplicates: true })
      : await sb().from("service_price_rules").delete().eq("service_id", svc.id).eq("rule_id", id);
    if (error) setRuleIds(l => on ? l.filter(x => x !== id) : [...l, id]);
  }

  const durOptions = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b);

  return (
    <Drawer title={svc.id ? "Modifier la prestation" : "Nouvelle prestation"} onClose={onClose}
      footer={<>
        {svc.id && <Button variant="danger" onClick={askDelete} className="mr-auto">Supprimer</Button>}
        <Button onClick={onClose}>Annuler</Button>
        <Button variant="primary" onClick={save} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
      </>}>
      <label className="block cursor-pointer">
        {preview ? <img src={preview} alt="" className="w-full aspect-[4/3] object-cover rounded-2xl" />
          : <div className="w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-stone-300 flex items-center justify-center text-sm text-stone-500">Ajouter une photo</div>}
        <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { setPhoto(f); setPreview(URL.createObjectURL(f)); } }} />
        {preview && <span className="text-xs text-accent-600 mt-1.5 inline-block">Changer la photo</span>}
      </label>

      <Field label="Nom de la prestation"><input value={name} onChange={e => setName(e.target.value)} placeholder="Pose semi-permanent" className={inputCls} autoFocus={!svc.id} /></Field>

      <Field label="Durée">
        <div className="flex flex-wrap gap-2 items-center">
          <Chips value={QUICK.includes(duration) ? duration : -1} options={QUICK.map(d => ({ value: d, label: formatDuration(d) }))} onChange={v => setDuration(v)} />
          <select value={duration} onChange={e => setDuration(Number(e.target.value))} className={`${inputCls} !w-auto !py-1.5`}>
            {durOptions.map(d => <option key={d} value={d}>{formatDuration(d)}</option>)}
          </select>
        </div>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Prix (€)"><input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="35" className={inputCls} /></Field>
        <Field label="Visible sur ma page"><div className="pt-2"><Toggle checked={isActive} onChange={setIsActive} /></div></Field>
      </div>

      <Field label="Acompte en ligne" hint={depositsOn ? undefined : "Active les acomptes dans Réglages"}>
        <Chips value={depType} onChange={setDepType} options={[{ value: "none", label: "Aucun" }, { value: "fixed", label: "Montant €" }, { value: "percent", label: "Pourcentage" }]} />
        {depType !== "none" && <input inputMode="decimal" value={depValue} onChange={e => setDepValue(e.target.value)} placeholder={depType === "percent" ? "30 (%)" : "10 (€)"} className={`${inputCls} mt-2`} />}
      </Field>

      <Field label="À refaire tous les…" hint="Rappel du rythme"><Chips value={rebook} onChange={setRebook} options={REBOOK} /></Field>

      <Field label="Description" hint="Facultatif">
        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Ce qui est inclus, conseils avant le RDV…" className={inputCls} />
      </Field>

      {svc.id ? (
        <>
          <Field label="Options" hint="Suppléments cochés par le/la client(e)">
            <ul className="flex flex-col gap-1.5 mb-2">
              {options.map(o => (
                <li key={o.id} className="flex justify-between items-center bg-stone-100 rounded-lg px-3 py-2 text-sm">
                  <span>{o.name} · {o.price ? `+${fmtEuros(o.price)}` : "gratuit"}</span>
                  <button onClick={() => removeOption(o)} className="text-stone-400 hover:text-red-600" aria-label="Supprimer l'option">×</button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input value={optName} onChange={e => setOptName(e.target.value)} placeholder="Nail art" className={inputCls} />
              <input value={optPrice} onChange={e => setOptPrice(e.target.value)} inputMode="decimal" placeholder="€" className={`${inputCls} !w-24`} />
              <Button onClick={addOption}>Ajouter</Button>
            </div>
          </Field>

          {rules.length > 0 && (
            <Field label="Règles de prix appliquées">
              <div className="flex flex-col gap-2">
                {rules.map(r => (
                  <label key={r.id} className="flex items-center justify-between text-sm">
                    <span className={r.is_active ? "" : "text-stone-400"}>{r.name} · {r.direction === "up" ? "+" : "−"}{r.effect_type === "percent" ? `${r.effect_value} %` : fmtEuros(Number(r.effect_value))}{r.is_active ? "" : " (désactivée)"}</span>
                    <Toggle checked={ruleIds.includes(r.id)} onChange={() => toggleRule(r.id)} />
                  </label>
                ))}
              </div>
            </Field>
          )}

          <Field label="Vidéos TikTok" hint="Portfolio">
            <ul className="flex flex-col gap-1.5 mb-2">
              {videos.map(v => (
                <li key={v.id} className="flex justify-between items-center bg-stone-100 rounded-lg px-3 py-2 text-sm">
                  <a href={v.video_url} target="_blank" className="truncate text-accent-700">{v.video_url}</a>
                  <button onClick={() => removeVideo(v)} className="text-stone-400 hover:text-red-600 ml-2" aria-label="Retirer la vidéo">×</button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input value={videoUrl} onChange={e => setVideoUrl(e.target.value)} placeholder="https://www.tiktok.com/@…" className={inputCls} />
              <Button onClick={addVideo}>Ajouter</Button>
            </div>
          </Field>
          {subError && <p className="text-sm text-red-600">{subError}</p>}
        </>
      ) : <p className="text-xs text-stone-400">Options, vidéos et règles de prix s&apos;ajoutent après le premier enregistrement.</p>}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {confirm?.kind === "delete" && (
        <Confirm title="Supprimer cette prestation ?" body={svc.name} onClose={() => setConfirm(null)}
          actions={<><Button onClick={() => setConfirm(null)}>Annuler</Button><Button variant="danger" onClick={doDelete}>Supprimer</Button></>} />
      )}
      {confirm?.kind === "hide" && (
        <Confirm title="Suppression impossible" onClose={() => setConfirm(null)}
          body={<>{confirm.future > 0 ? `${confirm.future} rendez-vous à venir ${confirm.future > 1 ? "sont rattachés" : "est rattaché"} à « ${svc.name} ».` : `Des rendez-vous passés sont rattachés à « ${svc.name} ».`} Tu peux la masquer : elle disparaîtra de ta page et ses rendez-vous resteront dans ton agenda.</>}
          actions={<><Button onClick={() => setConfirm(null)}>Annuler</Button><Button variant="primary" onClick={doHide}>Masquer de ma page</Button></>} />
      )}
    </Drawer>
  );
}
