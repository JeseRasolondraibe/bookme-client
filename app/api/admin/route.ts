// API de l'admin de dépannage. Accès : session Supabase dont l'email figure dans ADMIN_EMAILS.
import { alertAdmin, audit, checkAdmin, cleanPatch, DELETABLE, EDITABLE, service } from "@/lib/admin/server";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const PRESTA_LIST = "id, slug, name, email, phone, city, is_active, trial_ends_at, subscription_status, planning_mode, created_at";

export async function POST(req: Request) {
  const check = await checkAdmin(req);
  // Pas admin : 404, comme si la route n'existait pas.
  if (!check.ok && !check.needMfa) return new Response("Not found", { status: 404 });
  if (!check.ok) return json({ error: "Double authentification requise", needMfa: true }, 401);
  const admin = check.email;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const db = service();

  try {
    switch (body.action) {
      // Recherche : nom, lien, email, téléphone de la presta, ou email/téléphone d'une de ses clientes.
      case "ping": return json({ ok: true });

      case "search": {
        const q = String(body.q ?? "").trim().replace(/[%,()*]/g, " ").trim();
        if (q.length < 2) {
          const { data, error } = await db.from("prestas").select(PRESTA_LIST).order("created_at", { ascending: false }).limit(30);
          if (error) throw error;
          return json({ prestas: data });
        }
        const like = `%${q}%`;
        const { data: direct, error } = await db.from("prestas").select(PRESTA_LIST)
          .or(`name.ilike.${like},slug.ilike.${like},email.ilike.${like},phone.ilike.${like},id.eq.${/^[0-9a-f-]{36}$/i.test(q) ? q : "00000000-0000-0000-0000-000000000000"}`)
          .limit(30);
        if (error) throw error;
        // Email Auth (si la fiche n'a pas d'email) et clientes.
        const { data: viaClient } = await db.from("bookings").select("presta_id")
          .or(`client_email.ilike.${like},client_phone.ilike.${like}`).limit(200);
        const ids = [...new Set((viaClient ?? []).map(r => r.presta_id as string))].filter(id => !(direct ?? []).some(p => p.id === id));
        let extra: unknown[] = [];
        if (ids.length) {
          const { data } = await db.from("prestas").select(PRESTA_LIST).in("id", ids.slice(0, 30));
          extra = (data ?? []).map(p => ({ ...p, via_client: true }));
        }
        return json({ prestas: [...(direct ?? []), ...extra] });
      }

      // Tout ce qui concerne une presta.
      case "presta": {
        const id = String(body.id ?? "");
        const one = await db.from("prestas").select("*").eq("id", id).maybeSingle();
        if (one.error) throw one.error;
        if (!one.data) return json({ error: "Presta introuvable" }, 404);
        const by = (t: string, order = "id") => db.from(t).select("*").eq("presta_id", id).order(order);
        const since = new Date(Date.now() - 180 * 86400000).toISOString();
        const [auth, services, avails, overrides, sessions, blocked, locations, bookings, push, cal, logs] = await Promise.all([
          db.auth.admin.getUserById(id),
          by("services", "name"),
          by("availabilities", "day_of_week"),
          db.from("availability_overrides").select("*").eq("presta_id", id).gte("date", since.slice(0, 10)).order("date"),
          by("availability_sessions"),
          by("blocked_slots", "date_start"),
          by("presta_locations", "position"),
          db.from("bookings").select("*").eq("presta_id", id).gte("booked_at", since).order("booked_at", { ascending: false }).limit(500),
          db.from("push_tokens").select("platform, token, updated_at").eq("presta_id", id),
          db.from("calendar_imports").select("block_all_day, last_synced_at, last_error, busy_count").eq("presta_id", id).maybeSingle(),
          db.from("admin_audit").select("*").eq("presta_id", id).order("created_at", { ascending: false }).limit(50),
        ]);
        const svcIds = (services.data ?? []).map(s => s.id);
        const options = svcIds.length ? await db.from("service_options").select("*").in("service_id", svcIds).order("position") : { data: [] };
        const u = auth.data?.user;
        return json({
          presta: one.data,
          auth: u ? { email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, confirmed: !!u.email_confirmed_at, providers: u.app_metadata?.providers ?? [] } : null,
          services: services.data ?? [], options: options.data ?? [],
          availabilities: avails.data ?? [], overrides: overrides.data ?? [], sessions: sessions.data ?? [],
          blocked: blocked.data ?? [], locations: locations.data ?? [], bookings: bookings.data ?? [],
          push: (push.data ?? []).map(p => ({ ...p, token: String(p.token).slice(0, 28) + "…" })),
          calendar: cal.data ?? null, audit: logs.error ? null : logs.data,
          editable: EDITABLE,
        });
      }

      case "update": {
        const table = String(body.table), id = String(body.id);
        const patch = cleanPatch(table, (body.patch ?? {}) as Record<string, unknown>);
        if (!Object.keys(patch).length) return json({ error: "Rien à modifier" }, 400);
        const before = await db.from(table).select("*").eq("id", id).maybeSingle();
        if (before.error || !before.data) return json({ error: "Ligne introuvable" }, 404);
        const prestaId = table === "prestas" ? id : (before.data.presta_id as string | undefined) ?? null;
        const { data, error } = await db.from(table).update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        const old = Object.fromEntries(Object.keys(patch).map(k => [k, before.data[k]]));
        await audit(admin, "update", table, id, prestaId, old, patch);
        await alertAdmin(admin, `modification ${table} (${(before.data.slug ?? before.data.name ?? id) as string})`, { presta_id: prestaId, avant: old, après: patch });
        return json({ row: data });
      }

      case "delete": {
        const table = String(body.table), id = String(body.id);
        if (!DELETABLE.has(table)) return json({ error: "Suppression non autorisée" }, 400);
        const before = await db.from(table).select("*").eq("id", id).maybeSingle();
        if (!before.data) return json({ error: "Ligne introuvable" }, 404);
        const { error } = await db.from(table).delete().eq("id", id);
        if (error) throw error;
        await audit(admin, "delete", table, id, before.data.presta_id ?? null, before.data, null);
        await alertAdmin(admin, `suppression ${table}`, before.data);
        return json({ ok: true });
      }

      default: return json({ error: "Action inconnue" }, 400);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? "Erreur";
    console.error("admin", body.action, msg);
    return json({ error: msg }, 500);
  }
}
