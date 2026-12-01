import type {
  A2uiMessage,
  CalendarEvent,
  ConnectorRecord,
  MailItem,
  NoteItem,
  PublicState,
  Sheet,
  StoreData,
  TaskItem,
  WidgetSpec,
  WidgetView,
} from "@/lib/types";
import { button, card, column, createSurface, text } from "./a2ui";
import { proposalSurface } from "./a2ui";
import {
  DEMO_CALENDAR,
  DEMO_MAIL,
  DEMO_SHEET,
  DEMO_TASKS,
  demoEvents,
  demoMail,
  demoNotes,
  demoSheet,
  demoTasks,
} from "./demo-data";
import { formatClock, formatDayLabel, partOfDay, sameDay } from "./time";

type Component = Record<string, unknown>;

function demoConnectors(locale: "zh" | "en"): ConnectorRecord[] {
  const zh = locale === "zh";
  return [
    {
      id: DEMO_CALENDAR,
      kind: "calendar",
      origin: "demo",
      label: zh ? "演示日历" : "Demo calendar",
      status: "ready",
      detail: zh ? "本地示例，不需要登录" : "Local sample, no login",
    },
    {
      id: DEMO_MAIL,
      kind: "mail",
      origin: "demo",
      label: zh ? "演示邮件" : "Demo mail",
      status: "ready",
      detail: zh ? "本地示例收件" : "Local sample inbox",
    },
    {
      id: DEMO_TASKS,
      kind: "tasks",
      origin: "demo",
      label: zh ? "演示任务" : "Demo tasks",
      status: "ready",
      detail: zh ? "本地示例待办" : "Local sample tasks",
    },
    {
      id: DEMO_SHEET,
      kind: "spreadsheet",
      origin: "demo",
      label: zh ? "演示表格 · 本周重点" : "Demo sheet",
      status: "ready",
      detail: zh ? "本地示例表" : "Local sample sheet",
    },
  ];
}

export function allConnectors(data: StoreData): ConnectorRecord[] {
  return [...demoConnectors(data.preferences.locale), ...data.connectors];
}

export function allEvents(data: StoreData, now: Date) {
  return [...demoEvents(now), ...data.events];
}

export function allMail(data: StoreData, now: Date) {
  return [...demoMail(now), ...data.mail];
}

export function allTasks(data: StoreData) {
  return [...demoTasks(), ...data.tasks];
}

export function allSheets(data: StoreData) {
  return [demoSheet(), ...data.sheets];
}

export function allNotes(data: StoreData) {
  return [...demoNotes(), ...data.notes];
}

function matchesSource<T extends { sourceId: string }>(rows: T[], sourceId: string) {
  if (sourceId === "all") return rows;
  return rows.filter((row) => row.sourceId === sourceId);
}

function filterEvents(events: CalendarEvent[], widget: WidgetSpec, now: Date) {
  return events.filter((event) => {
    if (widget.dayWindow === "today" && !sameDay(event.start, now)) return false;
    if (widget.partOfDay !== "all" && partOfDay(event.start) !== widget.partOfDay) return false;
    return true;
  });
}

function linesSurface(surfaceId: string, title: string, lines: string[], caption?: string): A2uiMessage[] {
  const body = lines.length > 0 ? lines : [caption || "—"];
  const extra = lines.length > 0 ? caption : undefined;
  const ids = ["title", ...body.map((_, index) => `line_${index}`)];
  if (extra) ids.push("caption");
  const components: Component[] = [card("root", "col"), column("col", ids), text("title", title)];
  body.forEach((line, index) => {
    components.push(text(`line_${index}`, line, "body"));
  });
  if (extra) components.push(text("caption", extra, "caption"));
  return createSurface(surfaceId, components);
}

export function buildWidgetMessages(
  data: StoreData,
  widget: WidgetSpec,
  now: Date,
): A2uiMessage[] {
  const locale = data.preferences.locale;
  const surfaceId = `widget_${widget.id}`;
  if (widget.kind === "coding") return [];

  if (widget.kind === "calendar") {
    const events = filterEvents(matchesSource(allEvents(data, now), widget.sourceId), widget, now);
    const lines = events.slice(0, 8).map((event) => {
      const where = event.location ? ` · ${event.location}` : "";
      return `${formatClock(event.start)}  ${event.title}${where}`;
    });
    const empty = locale === "en" ? "Nothing in this window." : "这个时段没有日程。";
    const caption =
      events.length > 8
        ? locale === "en"
          ? `${events.length - 8} more`
          : `还有 ${events.length - 8} 条`
        : formatDayLabel(now, locale);
    return linesSurface(surfaceId, widget.title, lines.length ? lines : [empty], caption);
  }

  if (widget.kind === "mail") {
    const mail = matchesSource(allMail(data, now), widget.sourceId).slice(0, 6);
    const lines = mail.map((item) => `${item.from}：${item.subject} — ${item.snippet}`);
    const empty = locale === "en" ? "Inbox is empty." : "没有邮件。";
    return linesSurface(surfaceId, widget.title, lines.length ? lines : [empty]);
  }

  if (widget.kind === "tasks") {
    const tasks = matchesSource(allTasks(data), widget.sourceId);
    const lines = tasks.slice(0, 10).map((task) => `${task.done ? "☑" : "☐"}  ${task.title}`);
    const empty = locale === "en" ? "No tasks." : "没有任务。";
    return linesSurface(surfaceId, widget.title, lines.length ? lines : [empty]);
  }

  if (widget.kind === "spreadsheet") {
    const sheets = allSheets(data);
    const sheet =
      sheets.find((item) => item.id === widget.sourceId || item.sourceId === widget.sourceId) ??
      sheets[0];
    return sheetSurface(surfaceId, widget.title, sheet, locale);
  }

  if (widget.kind === "notes") {
    const notes = matchesSource(allNotes(data), widget.sourceId);
    const lines = notes.slice(0, 8).map((note) => note.text);
    const empty = locale === "en" ? "No notes from this source." : "这个来源还没有笔记。";
    return linesSurface(surfaceId, widget.title, lines.length ? lines : [empty]);
  }

  if (widget.kind === "checklist") {
    return checklistSurface(data, widget, now, surfaceId);
  }

  if (widget.kind === "report") {
    return reportSurface(data, widget, now, surfaceId);
  }

  return linesSurface(surfaceId, widget.title, [widget.note || (locale === "en" ? "No agent work yet." : "还没有排布记录。")]);
}

function sheetSurface(surfaceId: string, title: string, sheet: Sheet | undefined, locale: "zh" | "en") {
  if (!sheet) {
    return linesSurface(surfaceId, title, [locale === "en" ? "No sheet." : "没有表格。"]);
  }
  const header = sheet.columns.join("  ·  ");
  const lines = sheet.rows.slice(0, 8).map((row) =>
    row.map((cell, index) => `${sheet.columns[index] ?? index + 1}: ${cell || "—"}`).join("  ·  "),
  );
  const extra =
    sheet.rows.length > 8
      ? locale === "en"
        ? `${sheet.rows.length - 8} more rows in ${sheet.name}`
        : `「${sheet.name}」还有 ${sheet.rows.length - 8} 行`
      : locale === "en"
        ? sheet.name
        : `表：${sheet.name}`;
  return linesSurface(surfaceId, title, [header, ...lines], extra);
}

function checklistItems(data: StoreData, widget: WidgetSpec, now: Date) {
  const events = filterEvents(
    matchesSource(allEvents(data, now), widget.sourceId === "all" ? "all" : widget.sourceId),
    { ...widget, dayWindow: "today", partOfDay: widget.partOfDay },
    now,
  );
  const tasks = matchesSource(allTasks(data), widget.sourceId === "all" ? "all" : widget.sourceId).filter(
    (task) => !task.done,
  );
  const items = [
    ...events.slice(0, 6).map((event) => ({
      id: `evt:${event.id}`,
      label: `${formatClock(event.start)} ${event.title}`,
    })),
    ...tasks.slice(0, 6).map((task) => ({ id: `task:${task.id}`, label: task.title })),
  ];
  return items.map((item) => ({
    ...item,
    done: Boolean(data.checklistDone[item.id]),
  }));
}

function checklistSurface(data: StoreData, widget: WidgetSpec, now: Date, surfaceId: string): A2uiMessage[] {
  const locale = data.preferences.locale;
  const items = checklistItems(data, widget, now);
  const childIds = ["title", "hint", ...(items.length ? items.map((_, index) => `chk_${index}`) : ["empty"])];
  const components: Component[] = [
    card("root", "col"),
    column("col", childIds),
    text("title", widget.title),
    text(
      "hint",
      locale === "en" ? "Tick an item to keep it on this canvas." : "点一行就会记下勾选，刷新后还在。",
      "caption",
    ),
  ];
  if (items.length === 0) {
    components.push(text("empty", locale === "en" ? "Nothing to check today." : "今天没有要勾的事项。", "body"));
  }
  items.forEach((item, index) => {
    const labelId = `chk_label_${index}`;
    components.push(
      button(
        `chk_${index}`,
        labelId,
        "toggle_check",
        { itemId: item.id },
        "borderless",
      ),
    );
    components.push(text(labelId, `${item.done ? "☑" : "☐"}  ${item.label}`, "body"));
  });
  return createSurface(surfaceId, components);
}

function reportSurface(data: StoreData, widget: WidgetSpec, now: Date, surfaceId: string): A2uiMessage[] {
  const locale = data.preferences.locale;
  const events = filterEvents(allEvents(data, now), { ...widget, dayWindow: "today", partOfDay: "all" }, now);
  const afternoon = events.filter((event) => partOfDay(event.start) === "afternoon");
  const tasks = allTasks(data).filter((task) => !task.done);
  const mail = allMail(data, now);
  const sheet = allSheets(data)[0];
  const zh = locale === "zh";
  const lines = [
    zh
      ? `${formatDayLabel(now, locale)}的简报。角色：${data.preferences.role.replace(/[。．.]+$/u, "") || "未填写"}。`
      : `Brief for ${formatDayLabel(now, locale)}. Role: ${data.preferences.role.replace(/[。．.]+$/u, "") || "not set"}.`,
    zh
      ? `今日日程 ${events.length} 场，其中下午 ${afternoon.length} 场。`
      : `${events.length} events today, ${afternoon.length} this afternoon.`,
    afternoon[0]
      ? zh
        ? `下午第一场：${formatClock(afternoon[0].start)} ${afternoon[0].title}`
        : `First afternoon event: ${formatClock(afternoon[0].start)} ${afternoon[0].title}`
      : zh
        ? "下午没有日程。"
        : "No afternoon events.",
    zh ? `未完成任务 ${tasks.length} 件。` : `${tasks.length} open tasks.`,
    zh ? `邮件 ${mail.length} 封在当前来源里。` : `${mail.length} messages in the current sources.`,
    sheet
      ? zh
        ? `主表「${sheet.name}」有 ${sheet.rows.length} 行。`
        : `Primary sheet “${sheet.name}” has ${sheet.rows.length} rows.`
      : zh
        ? "还没有表格。"
        : "No sheet yet.",
    widget.note,
  ].filter(Boolean);
  return linesSurface(surfaceId, widget.title, lines);
}

export function viewWidget(data: StoreData, widget: WidgetSpec, now: Date): WidgetView {
  const connectors = allConnectors(data);
  const connector = connectors.find((item) => item.id === widget.sourceId);
  const originLabel =
    widget.sourceId === "all"
      ? data.preferences.locale === "en"
        ? "All connected sources"
        : "全部已连接来源"
      : connector?.label ?? widget.sourceId;
  let table: WidgetView["table"];
  if (widget.kind === "spreadsheet") {
    const sheets = allSheets(data);
    const sheet =
      sheets.find((item) => item.id === widget.sourceId || item.sourceId === widget.sourceId) ??
      sheets[0];
    if (sheet) table = { name: sheet.name, columns: sheet.columns, rows: sheet.rows.slice(0, 12) };
  }
  return {
    ...widget,
    originLabel,
    messages: buildWidgetMessages(data, widget, now),
    table,
  };
}

export function toPublicState(data: StoreData, now = new Date()): PublicState {
  const locale = data.preferences.locale;
  return {
    canvases: data.canvases.map((canvas) => ({
      ...canvas,
      widgets: canvas.widgets.map((widget) => viewWidget(data, widget, now)),
    })),
    memories: data.memories,
    preferences: data.preferences,
    connectors: allConnectors(data),
    proposals: data.proposals
      .filter((proposal) => proposal.status === "pending")
      .map((proposal) => ({
        ...proposal,
        messages: proposalSurface({
          id: proposal.id,
          summary: proposal.summary,
          changed: proposal.changed,
          locale,
        }),
      })),
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    refreshedAt: now.toISOString(),
  };
}

export type { MailItem, NoteItem, TaskItem };
