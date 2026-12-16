"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sb } from "@/lib/espace/client";
import { useEspace } from "@/components/espace/EspaceShell";
import { fmtDate, fmtTime } from "@/lib/espace/data";

// Messagerie presta, mêmes lectures/écritures que l'app
// (bookme-fresh/app/(app)/messages.tsx et app/messages/[bookingId].tsx) :
// un fil par client(e), regroupé par email (sinon par RDV).

type Msg = { id: string; booking_id: string; sender: "client" | "presta"; body: string; created_at: string; read_at: string | null };
type Info = { id: string; client_name: string | null; client_email: string | null; client_phone: string | null; service_name: string | null; booked_at: string; status: string };
type Conv = { bookingId: string; clientName: string; last: Msg; unread: number };

const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
function when(iso: string) {
  const d = new Date(iso), now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export default function Messages({ initialOpen = null }: { initialOpen?: string | null } = {}) {
  const { presta } = useEspace();
  const [items, setItems] = useState<Conv[] | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [open, setOpen] = useState<string | null>(initialOpen);

  const load = useCallback(async () => {
    const [{ data: msgs }, { data: me }] = await Promise.all([
      sb().from("messages").select("id, booking_id, sender, body, created_at, read_at").eq("presta_id", presta.id).order("created_at", { ascending: false }).limit(500),
      sb().from("prestas").select("messaging_enabled").eq("id", presta.id).maybeSingle(),
    ]);
    if (me) setEnabled((me as { messaging_enabled: boolean | null }).messaging_enabled !== false);
    const all = (msgs ?? []) as Msg[];
    const ids = [...new Set(all.map(m => m.booking_id))];
    if (!ids.length) return setItems([]);
    const { data: bk } = await sb().from("bookings").select("id, client_name, client_email").in("id", ids);
    const info = new Map(((bk ?? []) as Info[]).map(b => [b.id, b]));
    const by = new Map<string, Conv>();
    for (const m of all) {
      const b = info.get(m.booking_id); if (!b) continue;
      const key = (b.client_email ?? "").toLowerCase() || b.id;
      const u = m.sender === "client" && !m.read_at ? 1 : 0;
      const cur = by.get(key);
      if (!cur) by.set(key, { bookingId: b.id, clientName: b.client_name ?? "Client(e)", last: m, unread: u });
      else cur.unread += u;
    }
    setItems([...by.values()]);
  }, [presta.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const ch = sb().channel(`espace-messages-${presta.id}-${uid()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `presta_id=eq.${presta.id}` }, () => load())
      .subscribe();
    return () => { sb().removeChannel(ch); };
  }, [presta.id, load]);

  async function toggle(v: boolean) {
    if (!v && !confirm("Désactiver la messagerie ? Tes client(e)s ne pourront plus t'écrire depuis leur lien de rendez-vous. Les conversations existantes restent visibles ici.")) return;
    setEnabled(v);
    const { error } = await sb().from("prestas").update({ messaging_enabled: v }).eq("id", presta.id);
    if (error) { setEnabled(!v); alert("Le réglage n'a pas pu être enregistré."); }
  }

  if (open) return <Thread bookingId={open} onBack={() => { setOpen(null); load(); }} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-head text-3xl font-semibold text-stone-900">Messages</h1>
        {enabled !== null && (
          <label className="flex items-center gap-2 text-sm text-stone-600">
            <input type="checkbox" checked={enabled} onChange={e => toggle(e.target.checked)} /> Messagerie active
          </label>
        )}
      </div>
      {items === null ? <p className="text-sm text-stone-400">Chargement…</p>
        : items.length === 0 ? (
          <div className="bg-surface border border-stone-200 rounded-2xl p-6 text-center">
            <p className="text-base font-semibold text-stone-900">Aucun message</p>
            <p className="text-sm text-stone-400 mt-1">Tes client(e)s peuvent t&apos;écrire depuis le lien de leur rendez-vous, reçu par email.</p>
          </div>
        ) : (
          <div className="bg-surface border border-stone-200 rounded-2xl divide-y divide-stone-200">
            {items.map(c => (
              <button key={c.bookingId} onClick={() => setOpen(c.bookingId)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-stone-50 hover:bg-stone-50">
                <span className="w-11 h-11 rounded-full bg-accent-50 text-accent-700 flex items-center justify-center text-sm font-semibold shrink-0">{initials(c.clientName)}</span>
                <span className="flex-1 min-w-0">
                  <span className="flex justify-between gap-2">
                    <span className={`truncate text-[15px] ${c.unread ? "font-bold text-stone-900" : "font-semibold text-stone-900"}`}>{c.clientName}</span>
                    <span className="text-xs text-stone-400 shrink-0">{when(c.last.created_at)}</span>
                  </span>
                  <span className={`block truncate text-sm ${c.unread ? "text-stone-900" : "text-stone-400"}`}>{c.last.sender === "presta" ? "Toi : " : ""}{c.last.body}</span>
                </span>
                {c.unread > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent-600 text-on-accent text-[11px] font-bold flex items-center justify-center">{c.unread > 9 ? "9+" : c.unread}</span>}
              </button>
            ))}
          </div>
        )}
    </div>
  );
}

function Thread({ bookingId, onBack }: { bookingId: string; onBack: () => void }) {
  const { presta } = useEspace();
  const [booking, setBooking] = useState<Info | null>(null);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const ids = useRef<Set<string>>(new Set([bookingId]));
  const end = useRef<HTMLDivElement>(null);

  const markRead = useCallback(async () => {
    await sb().from("messages").update({ read_at: new Date().toISOString() }).in("booking_id", [...ids.current]).eq("sender", "client").is("read_at", null);
  }, []);

  useEffect(() => {
    (async () => {
      const cols = "id, client_name, client_email, client_phone, service_name, booked_at, status";
      const { data: b } = await sb().from("bookings").select(cols).eq("id", bookingId).maybeSingle();
      const email = ((b as Info | null)?.client_email ?? "").toLowerCase();
      const { data: sibs } = email ? await sb().from("bookings").select(cols).ilike("client_email", email.replace(/[%_\\]/g, "\\$&")) : { data: null };
      const list = ((sibs as Info[] | null)?.length ? sibs as Info[] : b ? [b as Info] : []);
      ids.current = new Set(list.map(x => x.id));
      // RDV d'ancrage : le prochain à venir, sinon le plus récent.
      const nowIso = new Date().toISOString();
      const up = list.filter(x => x.status !== "cancelled" && x.booked_at >= nowIso).sort((a, c) => a.booked_at.localeCompare(c.booked_at));
      setBooking(up[0] ?? [...list].sort((a, c) => c.booked_at.localeCompare(a.booked_at))[0] ?? null);
      const { data: m } = await sb().from("messages").select("id, booking_id, sender, body, created_at, read_at").in("booking_id", [...ids.current]).order("created_at").limit(500);
      setMsgs((m ?? []) as Msg[]);
      markRead();
    })();
  }, [bookingId, markRead]);

  useEffect(() => {
    const ch = sb().channel(`espace-thread-${bookingId}-${uid()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `presta_id=eq.${presta.id}` }, p => {
        const m = p.new as Msg;
        if (!ids.current.has(m.booking_id)) return;
        setMsgs(prev => prev && !prev.some(x => x.id === m.id) ? [...prev, m] : prev);
        if (m.sender === "client") markRead();
      }).subscribe();
    return () => { sb().removeChannel(ch); };
  }, [bookingId, presta.id, markRead]);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs?.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const { data, error } = await sb().from("messages").insert({ booking_id: booking?.id ?? bookingId, presta_id: presta.id, sender: "presta", body })
      .select("id, booking_id, sender, body, created_at, read_at").single();
    setSending(false);
    if (error || !data) return alert("Message non envoyé. Vérifie ta connexion et réessaie.");
    setDraft("");
    setMsgs(prev => prev && !prev.some(x => x.id === (data as Msg).id) ? [...prev, data as Msg] : prev);
  }

  const name = booking?.client_name ?? "Client(e)";
  const phone = booking?.client_phone?.replace(/\s/g, "");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Retour" className="w-10 h-10 -ml-2 text-2xl text-stone-900">‹</button>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-stone-900 truncate">{name}</p>
          {booking && <p className="text-xs text-stone-400 truncate">{booking.service_name} · {fmtDate(new Date(booking.booked_at), { day: "numeric", month: "short" })} à {fmtTime(new Date(booking.booked_at))}</p>}
        </div>
        {phone && <a href={`tel:${phone}`} className="px-3 py-2 rounded-xl bg-accent-50 text-accent-700 text-sm font-semibold">Appeler</a>}
      </div>
      <div className="flex flex-col gap-2 min-h-[40vh]">
        {msgs === null ? <p className="text-sm text-stone-400">Chargement…</p>
          : msgs.length === 0 ? <p className="text-sm text-stone-400 text-center mt-8">Aucun message pour l&apos;instant.</p>
          : msgs.map(m => (
            <div key={m.id} className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-[15px] whitespace-pre-wrap break-words ${m.sender === "presta" ? "self-end bg-accent-600 text-on-accent rounded-br-md" : "self-start bg-surface border border-stone-200 text-stone-900 rounded-bl-md"}`}>
              {m.body}
              <span className={`block text-[10px] mt-0.5 ${m.sender === "presta" ? "opacity-75 text-right" : "text-stone-400"}`}>{when(m.created_at)}</span>
            </div>
          ))}
        <div ref={end} />
      </div>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4 flex gap-2 bg-stone-50 pt-2">
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} placeholder="Écrire un message…"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          className="flex-1 resize-none border border-stone-200 rounded-2xl px-4 py-2.5 text-[15px] bg-surface focus:outline-none focus:border-accent-500" />
        <button onClick={send} disabled={!draft.trim() || sending} className="px-4 rounded-2xl bg-accent-600 text-on-accent text-sm font-bold disabled:opacity-40">Envoyer</button>
      </div>
    </div>
  );
}
