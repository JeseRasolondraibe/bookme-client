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
      <div className="flex items-center lg:items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-head text-[28px] lg:text-3xl font-semibold text-stone-900">Prestations</h1>
          <p className="text-sm text-stone-500">Ce que tes client(e)s peuvent réserver<span className="hidden lg:inline"> sur ta page</span></p>
        </div>
        <button onClick={() => setEditing({})} className="lg:hidden shrink-0 flex items-center gap-1 rounded-xl bg-accent-600 text-on-accent px-3.5 min-h-10 text-sm font-semibold">+ Ajouter</button>
        <Button variant="primary" className="hidden lg:block" onClick={() => setEditing({})}>+ Nouvelle prestation</Button>
      </div>

      {!services ? <p className="text-sm text-stone-400">Chargement…</p>
        : services.length === 0 ? (
          <div className="bg-surface border border-dashed border-stone-300 rounded-2xl p-10 text-center">
            <p className="font-head text-lg text-stone-900">Ajoute ta première prestation</p>
            <p className="text-sm text-stone-500 mt-1">Nom, durée et prix : c&apos;est tout ce qu&apos;il faut pour être réservable.</p>
            <Button variant="primary" className="mt-4" onClick={() => setEditing({})}>Nouvelle prestation</Button>
          </div>
        ) : (
          <>
          {/* Mobile : une carte, une ligne par prestation, comme l'app. */}
          <div className="lg:hidden bg-surface border border-stone-200 rounded-2xl px-4 divide-y divide-stone-200">
            {services.map(svc => (
              <div key={svc.id} className="flex items-center gap-3 py-3">
                <button onClick={() => setEditing(svc)} className="flex-1 min-w-0 flex items-center gap-3 text-left">
                  {svc.photo_url
                    ? <img src={svc.photo_url} alt="" className={`w-12 h-12 rounded-xl object-cover shrink-0 ${svc.is_active ? "" : "opacity-40"}`} />
                    : <span className={`w-12 h-12 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0 ${svc.is_active ? "" : "opacity-40"}`}>
                        <svg viewBox="0 0 512 512" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={32} strokeLinejoin="round" aria-hidden><rect x="48" y="80" width="416" height="352" rx="48" /><circle cx="336" cy="176" r="32" /><path d="M304 335.79l-90.66-90.49a32 32 0 00-43.87-1.3L48 352M224 432l123.34-123.34a32 32 0 0143.11-2L464 368" /></svg>
                      </span>}
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[15px] font-semibold truncate ${svc.is_active ? "text-stone-900" : "text-stone-400"}`}>{svc.name}</span>
                    <span className="block text-[13px] text-stone-400">{formatDuration(svc.duration_min)} · {fmtEuros(svc.price)}</span>
                    {!svc.is_active && <span className="block text-xs text-stone-400">Masquée de ta page</span>}
                  </span>
                </button>
                <Toggle checked={svc.is_active} onChange={() => toggleActive(svc)} label={`${svc.name} visible sur ma page`} />
              </div>
            ))}
          </div>
          <div className="hidden lg:grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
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
          </>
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
  const [showAllDur, setShowAllDur] = useState(svc.duration_min != null && !QUICK.includes(svc.duration_min));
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
    <Drawer sheet title={svc.id ? "Modifier la prestation" : "Nouvelle prestation"} onClose={onClose}
      footer={<>
        {svc.id && <Button variant="danger" onClick={askDelete} className="mr-auto">Supprimer</Button>}
        <Button onClick={onClose} className="hidden lg:block">Annuler</Button>
        <Button variant="primary" onClick={save} disabled={busy} className="flex-1 lg:flex-none">{busy ? "Enregistrement…" : "Enregistrer"}</Button>
      </>}>
      <label className="block cursor-pointer">
        {preview ? <img src={preview} alt="" className="w-full aspect-[4/3] object-cover rounded-2xl" />
          : <div className="w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-stone-300 flex items-center justify-center text-sm text-stone-500">Ajouter une photo</div>}
        <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { setPhoto(f); setPreview(URL.createObjectURL(f)); } }} />
        {preview && <span className="text-xs text-accent-600 mt-1.5 inline-block">Changer la photo</span>}
      </label>

      <Field label="Nom de la prestation"><input value={name} onChange={e => setName(e.target.value)} placeholder="Ex. : Pose gel complète" className={inputCls} autoFocus={!svc.id} /></Field>

      <Field label="Durée">
        <div className="flex flex-wrap gap-2">
          {(showAllDur ? durOptions : QUICK).map(d => (
            <button key={d} onClick={() => setDuration(d)} aria-pressed={duration === d}
              className={`px-3.5 py-2 rounded-xl border text-sm font-semibold ${duration === d ? "bg-accent-600 border-accent-600 text-on-accent" : "bg-surface border-stone-200 text-stone-900"}`}>{formatDuration(d)}</button>
          ))}
          {!showAllDur && <button onClick={() => setShowAllDur(true)} className="px-3.5 py-2 rounded-xl border border-stone-200 bg-surface text-sm font-semibold text-stone-900">Autre</button>}
        </div>
      </Field>

      <Field label="Prix"><div className="relative"><input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="45" className={`${inputCls} pr-8`} /><span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 text-sm">€</span></div></Field>

      <Field label="Acompte en ligne" hint="Profil › Acomptes">
        {!depositsOn && <p className="text-xs text-stone-500 bg-stone-100 rounded-lg px-3 py-2 mb-2">Pour demander un acompte, connecte d&apos;abord ton compte Stripe et active les acomptes dans Profil › Acomptes.</p>}
        <div className={depositsOn ? "" : "opacity-40 pointer-events-none"}>
          <Chips value={depType} onChange={setDepType} options={[{ value: "none", label: "Aucun" }, { value: "fixed", label: "Montant €" }, { value: "percent", label: "% du prix" }]} />
          {depType !== "none" && <input inputMode="decimal" value={depValue} onChange={e => setDepValue(e.target.value)} placeholder={depType === "percent" ? "30 (%)" : "10 (€)"} className={`${inputCls} mt-2`} />}
        </div>
      </Field>

      <Field label="À refaire tous les…" hint="Marketing"><Chips value={rebook} onChange={setRebook} options={REBOOK} /></Field>

      <Field label="Description" hint="Facultatif">
        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Ex. : dépose comprise, couleur au choix" maxLength={200} className={inputCls} />
      </Field>

      {svc.id ? (
        <>
          <Field label="Options" hint={options.length ? String(options.length) : undefined}>
            <p className="text-xs text-stone-400 mb-2">Ton client(e) peut en cocher plusieurs. Elles ajoutent un prix, pas de temps : la durée de la prestation doit déjà être le maximum.</p>
            <ul className="flex flex-col gap-1.5 mb-2">
              {options.map(o => (
                <li key={o.id} className="flex justify-between items-center bg-stone-100 rounded-lg px-3 py-2 text-sm">
                  <span>{o.name} · {o.price ? `+ ${fmtEuros(o.price)}` : "inclus"}</span>
                  <button onClick={() => removeOption(o)} className="text-stone-400 hover:text-red-600" aria-label="Supprimer l'option">×</button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <input value={optName} onChange={e => setOptName(e.target.value)} placeholder="Ex. : Nail art" className={inputCls} />
              <input value={optPrice} onChange={e => setOptPrice(e.target.value)} inputMode="decimal" placeholder="€" className={`${inputCls} !w-24`} />
              <Button onClick={addOption}>Ajouter</Button>
            </div>
          </Field>

          {(
            <Field label="Règles de prix">
              {rules.length === 0 && <p className="text-xs text-stone-400">Aucune règle. Crée-en une (dernière minute, samedi…) dans Profil › Règles de prix.</p>}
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

          <label className="flex items-center justify-between gap-3 text-sm">
            <span><span className="block font-semibold text-stone-900">Visible sur ma page</span>{!isActive && <span className="block text-xs text-stone-400">Tes client(e)s ne la verront pas</span>}</span>
            <Toggle checked={isActive} onChange={setIsActive} />
          </label>

          <Field label="Vidéos TikTok" hint={videos.length ? String(videos.length) : undefined}>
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
      ) : <>
        <p className="text-xs text-stone-400">Enregistre d&apos;abord la prestation pour y ajouter des options, des règles de prix et des vidéos.</p>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold text-stone-900">Visible sur ma page</span>
          <Toggle checked={isActive} onChange={setIsActive} />
        </label>
      </>}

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
