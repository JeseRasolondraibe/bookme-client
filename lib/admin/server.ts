// Admin (dépannage) — côté serveur uniquement.
// Utilise la clé service_role : ne jamais importer ce fichier dans un composant client.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let svc: SupabaseClient | null = null;
export function service(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante");
  return (svc ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}

/** Emails autorisés (variable ADMIN_EMAILS, séparés par des virgules). */
function admins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && admins().includes(email.toLowerCase());
}

/** Niveau d'authentification inscrit dans le JWT (aal1 = mot de passe/code email, aal2 = + double authentification). */
function aalOf(token: string): string | null {
  try { return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).aal ?? null; } catch { return null; }
}

export type AdminCheck = { ok: true; email: string } | { ok: false; needMfa: boolean };

/**
 * Vérifie le jeton envoyé par le navigateur : email confirmé, dans ADMIN_EMAILS,
 * ET double authentification validée (aal2). getUser valide la signature côté Supabase
 * avant qu'on lise le claim aal.
 */
export async function checkAdmin(req: Request): Promise<AdminCheck> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { ok: false, needMfa: false };
  const { data, error } = await service().auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  if (error || !email || !data.user?.email_confirmed_at || !isAdminEmail(email)) return { ok: false, needMfa: false };
  if (aalOf(token) !== "aal2") return { ok: false, needMfa: true };
  return { ok: true, email };
}

/** Email d'alerte à chaque modification (Resend). N'empêche jamais l'action. */
export async function alertAdmin(admin: string, summary: string, details: unknown) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ADMIN_ALERT_EMAIL || admins()[0];
  if (!key || !to) return;
  const esc = (x: string) => x.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: "Book Me Again <noreply@bookmeagain.com>", to: [to],
        subject: `[Admin] ${summary}`,
        html: `<p><b>${esc(admin)}</b> — ${esc(summary)}</p><pre style="font-size:12px">${esc(JSON.stringify(details, null, 2))}</pre><p style="color:#888">${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}. Si ce n'est pas toi : change ton mot de passe, réinitialise la double authentification et la clé service_role.</p>`,
      }),
    });
    if (!r.ok) console.error("admin alert", r.status, await r.text());
  } catch (e) { console.error("admin alert", e); }
}

type Kind = "text" | "int" | "num" | "bool" | "time" | "date" | "datetime" | "enum";
export type FieldDef = { col: string; label: string; kind: Kind; options?: string[] };

/**
 * Seules ces colonnes sont modifiables depuis l'admin. Tout le reste est en lecture.
 * Ajouter une ligne ici pour ouvrir un nouveau réglage.
 */
export const EDITABLE: Record<string, FieldDef[]> = {
  prestas: [
    { col: "name", label: "Nom", kind: "text" },
    { col: "phone", label: "Téléphone", kind: "text" },
    { col: "city", label: "Ville (publique)", kind: "text" },
    { col: "address", label: "Adresse (privée)", kind: "text" },
    { col: "planning_mode", label: "Mode de planning", kind: "enum", options: ["hours", "sessions"] },
    { col: "is_active", label: "Abonnement actif (forcé)", kind: "bool" },
    { col: "trial_ends_at", label: "Fin d'essai", kind: "datetime" },
    { col: "booking_horizon_months", label: "Horizon (mois)", kind: "int" },
    { col: "booking_horizon_date", label: "Horizon (date fixe)", kind: "date" },
    { col: "deposits_enabled", label: "Acomptes activés", kind: "bool" },
    { col: "cancel_refund_hours", label: "Délai remboursement (h)", kind: "int" },
  ],
  services: [
    { col: "name", label: "Nom", kind: "text" },
    { col: "duration_min", label: "Durée (min)", kind: "int" },
    { col: "price", label: "Prix", kind: "num" },
    { col: "is_active", label: "Visible", kind: "bool" },
    { col: "deposit_type", label: "Acompte", kind: "enum", options: ["none", "fixed", "percent"] },
    { col: "deposit_value", label: "Valeur acompte", kind: "num" },
  ],
  service_options: [
    { col: "name", label: "Nom", kind: "text" },
    { col: "price", label: "Prix", kind: "num" },
    { col: "is_active", label: "Active", kind: "bool" },
  ],
  availabilities: [
    { col: "start_time", label: "Début", kind: "time" },
    { col: "end_time", label: "Fin", kind: "time" },
    { col: "break_start", label: "Pause début", kind: "time" },
    { col: "break_end", label: "Pause fin", kind: "time" },
  ],
  availability_overrides: [
    { col: "is_closed", label: "Fermé", kind: "bool" },
    { col: "start_time", label: "Début", kind: "time" },
    { col: "end_time", label: "Fin", kind: "time" },
    { col: "break_start", label: "Pause début", kind: "time" },
    { col: "break_end", label: "Pause fin", kind: "time" },
  ],
  availability_sessions: [
    { col: "start_time", label: "Début", kind: "time" },
    { col: "end_time", label: "Fin", kind: "time" },
    { col: "service_id", label: "Prestation (id)", kind: "text" },
    { col: "service_only", label: "Seulement cette prestation", kind: "bool" },
  ],
  bookings: [
    { col: "status", label: "Statut", kind: "enum", options: ["confirmed", "pending", "cancelled"] },
    { col: "client_name", label: "Nom cliente", kind: "text" },
    { col: "client_email", label: "Email cliente", kind: "text" },
    { col: "client_phone", label: "Téléphone cliente", kind: "text" },
  ],
};

/** Tables où l'admin peut supprimer une ligne (exceptions et blocages seulement). */
export const DELETABLE = new Set(["availability_overrides", "blocked_slots", "availability_sessions"]);

/** Nettoie un patch : colonnes autorisées seulement, valeurs converties. */
export function cleanPatch(table: string, patch: Record<string, unknown>): Record<string, unknown> {
  const defs = EDITABLE[table];
  if (!defs) throw new Error("Table non modifiable");
  const out: Record<string, unknown> = {};
  for (const [col, raw] of Object.entries(patch)) {
    const d = defs.find(f => f.col === col);
    if (!d) throw new Error(`Colonne non modifiable : ${col}`);
    const empty = raw === "" || raw === null || raw === undefined;
    switch (d.kind) {
      case "bool": out[col] = raw === true || raw === "true"; break;
      case "int": out[col] = empty ? null : Math.trunc(Number(raw)); break;
      case "num": out[col] = empty ? null : Number(String(raw).replace(",", ".")); break;
      case "enum":
        if (!empty && !d.options!.includes(String(raw))) throw new Error(`Valeur invalide pour ${col}`);
        out[col] = empty ? null : String(raw); break;
      default: out[col] = empty ? null : String(raw);
    }
    if (typeof out[col] === "number" && !Number.isFinite(out[col] as number)) throw new Error(`Nombre invalide pour ${col}`);
  }
  return out;
}

/** Journal des actions (table admin_audit). Ne bloque jamais l'action si la table manque. */
export async function audit(admin: string, action: string, table: string, rowId: string | null, prestaId: string | null, before: unknown, after: unknown) {
  const { error } = await service().from("admin_audit").insert({
    admin_email: admin, action, table_name: table, row_id: rowId, presta_id: prestaId, before, after,
  });
  if (error) console.error("admin_audit", error.message);
}
