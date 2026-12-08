const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [year, month, day] = parts;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatDate(iso: string): string {
  const p = parseIsoParts(iso);
  if (!p) return iso;
  return `${p.day} ${SHORT_MONTHS[p.month - 1]} ${p.year}`;
}

export function formatShortDate(iso: string): string {
  const p = parseIsoParts(iso);
  if (!p) return iso;
  return `${p.day} ${SHORT_MONTHS[p.month - 1]}`;
}

export function getDayMonth(iso: string): { day: string; month: string } {
  const p = parseIsoParts(iso);
  if (!p) return { day: iso, month: "" };
  return { day: String(p.day), month: SHORT_MONTHS[p.month - 1] };
}

export function daysUntil(isoDate: string, todayIso: string): number | null {
  if (!todayIso) return null;
  const t = parseIsoParts(todayIso);
  const d = parseIsoParts(isoDate);
  if (!t || !d) return null;
  const todayUtc = Date.UTC(t.year, t.month - 1, t.day);
  const targetUtc = Date.UTC(d.year, d.month - 1, d.day);
  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function formatCountdown(delta: number | null): string {
  if (delta === null) return "";
  if (delta < -1) return `${Math.abs(delta)} days ago`;
  if (delta === -1) return "Yesterday";
  if (delta === 0) return "Today";
  if (delta === 1) return "Tomorrow";
  return `In ${delta} days`;
}
