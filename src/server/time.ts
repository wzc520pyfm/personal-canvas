export const SHANGHAI = "Asia/Shanghai";

export function zonedParts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: SHANGHAI,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return {
    year: bag.year,
    month: bag.month,
    day: bag.day,
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    weekday: bag.weekday,
  };
}

export function dayKey(date: Date) {
  const p = zonedParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function atShanghai(day: string, hour: number, minute: number) {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${day}T${hh}:${mm}:00+08:00`);
}

export function formatClock(iso: string) {
  const p = zonedParts(new Date(iso));
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export function formatDayLabel(date: Date, locale: "zh" | "en") {
  const p = zonedParts(date);
  if (locale === "en") return `${p.year}-${p.month}-${p.day}`;
  return `${p.year}年${Number(p.month)}月${Number(p.day)}日`;
}

export function partOfDay(iso: string): "morning" | "afternoon" | "evening" {
  const hour = zonedParts(new Date(iso)).hour;
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function sameDay(iso: string, now: Date) {
  return dayKey(new Date(iso)) === dayKey(now);
}
