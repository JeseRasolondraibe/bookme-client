// Aligné sur bookme-fresh/lib/duration.ts.
export const DURATIONS = [
  ...Array.from({ length: 8 }, (_, i) => (i + 1) * 15),
  ...Array.from({ length: 12 }, (_, i) => 150 + i * 30),
];
export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}
