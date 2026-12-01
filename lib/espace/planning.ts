// Outils du planning, alignés sur l'app (DayHoursEditor, SessionsPlanner).
export const DAY_FULL = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const DAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const toMin = (hhmm: string) => { const [h, m] = hhmm.slice(0, 5).split(":").map(Number); return h * 60 + m; };
export const hhmm = (t?: string | null) => (t ?? "").slice(0, 5);

export type DayHours = { start: string; end: string; breakOn: boolean; breakStart: string; breakEnd: string };
export const DEFAULT_HOURS: DayHours = { start: "09:00", end: "18:00", breakOn: false, breakStart: "12:30", breakEnd: "13:30" };

export function hoursFrom(src?: { start_time?: string | null; end_time?: string | null; break_start?: string | null; break_end?: string | null } | null): DayHours {
  if (!src?.start_time || !src?.end_time) return { ...DEFAULT_HOURS };
  return { start: hhmm(src.start_time), end: hhmm(src.end_time), breakOn: !!(src.break_start && src.break_end),
    breakStart: hhmm(src.break_start) || DEFAULT_HOURS.breakStart, breakEnd: hhmm(src.break_end) || DEFAULT_HOURS.breakEnd };
}
export const hoursPayload = (h: DayHours) => ({ start_time: h.start, end_time: h.end, break_start: h.breakOn ? h.breakStart : null, break_end: h.breakOn ? h.breakEnd : null });

export function hoursError(v: DayHours): string | null {
  if (toMin(v.end) - toMin(v.start) <= 0) return "L'heure de fermeture doit être après l'heure d'ouverture.";
  if (v.breakOn && (toMin(v.breakEnd) <= toMin(v.breakStart) || toMin(v.breakStart) < toMin(v.start) || toMin(v.breakEnd) > toMin(v.end)))
    return "La pause doit commencer avant de finir, et rester à l'intérieur des horaires de la journée.";
  return null;
}
export function workLabel(v: DayHours) {
  if (hoursError(v)) return "Horaires à revoir";
  let t = toMin(v.end) - toMin(v.start);
  if (v.breakOn) t -= toMin(v.breakEnd) - toMin(v.breakStart);
  return `${Math.floor(t / 60)} h${t % 60 ? String(t % 60).padStart(2, "0") : ""} de travail`;
}

export type Svc = { id: string; name: string; duration_min: number; is_active?: boolean };
export type Sess = { id: string; day_of_week: number | null; date: string | null; start_time: string; end_time: string | null; service_id: string; service_only: boolean };
export const sessStart = (s: Pick<Sess, "start_time">) => toMin(s.start_time);
export const sessDur = (svcs: Svc[], s: Pick<Sess, "start_time" | "end_time" | "service_id">) =>
  s.end_time ? toMin(s.end_time) - toMin(s.start_time) : (svcs.find(x => x.id === s.service_id)?.duration_min ?? 60);
export function overlaps(list: Sess[], svcs: Svc[], start: number, dur: number, excludeId?: string) {
  return list.some(s => s.id !== excludeId && start < sessStart(s) + sessDur(svcs, s) && sessStart(s) < start + dur);
}
export function daySummary(list: Sess[], svcs: Svc[]): string {
  if (!list.length) return "Aucune séance : fermé";
  const sorted = [...list].sort((a, b) => sessStart(a) - sessStart(b));
  let end = sessStart(sorted[0]) + sessDur(svcs, sorted[0]);
  for (const s of sorted.slice(1)) end = Math.max(end, sessStart(s) + sessDur(svcs, s));
  return `${sorted.length} séance${sorted.length > 1 ? "s" : ""} · ${fmt(sessStart(sorted[0]))} – ${fmt(end)}`;
}
export const plainRow = (r: Pick<Sess, "start_time" | "end_time" | "service_id" | "service_only">) =>
  ({ start_time: hhmm(r.start_time), end_time: r.end_time ? hhmm(r.end_time) : null, service_id: r.service_id, service_only: r.service_only });

// Dates locales (jours civils), sans fuseau : YYYY-MM-DD.
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
export function monday(d: Date) { const r = new Date(d); r.setHours(0, 0, 0, 0); r.setDate(r.getDate() - ((r.getDay() + 6) % 7)); return r; }
export function resolveHorizon(months: number, fixed: string | null, today: string): string {
  if (fixed && fixed >= today) return fixed;
  const [y, m, d] = today.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, d));
  if (t.getUTCDate() !== d) t.setUTCDate(0);
  return t.toISOString().slice(0, 10);
}
