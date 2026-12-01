import type { CalendarEvent } from "@/lib/types";

function unfold(raw: string) {
  return raw.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function parseWhen(value: string) {
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (dateOnly) {
    return new Date(
      `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T00:00:00+08:00`,
    ).toISOString();
  }
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi, s, z] = match;
  if (z) return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`).toISOString();
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}+08:00`).toISOString();
}

function unescapeText(value: string) {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

export function parseIcs(raw: string, sourceId: string): CalendarEvent[] {
  const text = unfold(raw);
  const blocks = text.split(/BEGIN:VEVENT/i).slice(1);
  const events: CalendarEvent[] = [];
  blocks.forEach((block, index) => {
    const body = block.split(/END:VEVENT/i)[0] ?? "";
    const fields = new Map<string, string>();
    for (const line of body.split("\n")) {
      const cut = line.indexOf(":");
      if (cut <= 0) continue;
      const left = line.slice(0, cut);
      const name = left.split(";")[0]?.toUpperCase();
      if (!name) continue;
      fields.set(name, line.slice(cut + 1).trim());
    }
    const startRaw = fields.get("DTSTART");
    if (!startRaw) return;
    const start = parseWhen(startRaw);
    if (!start) return;
    const endRaw = fields.get("DTEND");
    const end = (endRaw && parseWhen(endRaw)) || start;
    events.push({
      id: fields.get("UID") || `${sourceId}_${index}`,
      title: unescapeText(fields.get("SUMMARY") || "未命名日程"),
      start,
      end,
      location: unescapeText(fields.get("LOCATION") || ""),
      sourceId,
    });
  });
  return events;
}
