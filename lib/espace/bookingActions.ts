// Actions sur un RDV, mêmes écritures que l'app (bookme-fresh/app/booking/[id].tsx).
// Chaque changement de statut ou d'horaire déclenche le trigger bookings_notify_change
// → Edge Function booking-changed (email à la cliente, acompte remboursé ou gardé).
import { sb } from "./client";
import { type Booking, wall } from "./data";

/** booked_at : heure murale stockée en UTC (convention du projet). */
export const toBookedAt = (date: string, time: string) => `${date}T${time}:00+00:00`;

/** RDV actif qui chevaucherait [start, start+dur) — vérification côté web en plus de l'index unique en base. */
export function clash(all: Booking[], self: Booking, startIso: string): Booking | null {
  const s = new Date(startIso).getTime(), e = s + (self.duration_min ?? 60) * 60000;
  return all.find(b => b.id !== self.id && (b.status === "confirmed" || b.status === "pending")
    && wall(b).getTime() < e && s < wall(b).getTime() + (b.duration_min ?? 60) * 60000) ?? null;
}

export async function reschedule(b: Booking, all: Booking[], newIso: string): Promise<string | null> {
  const c = clash(all, b, newIso);
  if (c) return `Ce créneau chevauche le RDV de ${c.client_name ?? "un(e) client(e)"}.`;
  const { error } = await sb().from("bookings").update({ booked_at: newIso }).eq("id", b.id);
  if (error) return error.code === "23505" ? "Un autre rendez-vous existe déjà à cet horaire." : "Le déplacement n'a pas pu être enregistré.";
  return null;
}

/** refund : null = pas d'acompte payé ; sinon choix de la presta, écrit dans la même mise à jour que le statut. */
export async function cancel(b: Booking, refund: boolean | null): Promise<string | null> {
  const patch = refund === null ? { status: "cancelled" } : { status: "cancelled", refund_deposit: refund };
  const { error } = await sb().from("bookings").update(patch).eq("id", b.id);
  return error ? "L'annulation n'a pas pu être enregistrée." : null;
}

export async function restore(b: Booking, all: Booking[]): Promise<string | null> {
  const c = clash(all, b, b.booked_at);
  if (c) return `Ce créneau est maintenant pris par ${c.client_name ?? "un(e) autre client(e)"}.`;
  const { error } = await sb().from("bookings").update({ status: "confirmed" }).eq("id", b.id);
  if (error) return error.code === "23505" ? "Ce créneau est maintenant pris." : "Impossible de réactiver ce RDV.";
  return null;
}

export async function updateContact(b: Booking, name: string, phone: string, email: string): Promise<string | null> {
  const { error } = await sb().from("bookings").update({ client_name: name.trim(), client_phone: phone.trim(), client_email: email.trim() || null }).eq("id", b.id);
  return error ? "La modification n'a pas pu être enregistrée." : null;
}
