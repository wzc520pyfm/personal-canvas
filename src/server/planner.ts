import type { CanvasRecord, Proposal, StoreData, WidgetSpec } from "@/lib/types";
import { allSheets } from "./hydrate";
import { uid } from "./ids";
import { packLayout } from "./pack";
import { widgetSpec } from "./store";

export type Intent = {
  afternoon: boolean;
  morning: boolean;
  evening: boolean;
  calendar: boolean;
  sheet: boolean;
  mail: boolean;
  tasks: boolean;
  checklist: boolean;
  report: boolean;
  coding: boolean;
  notes: boolean;
  together: boolean;
  tidy: boolean;
  recognized: boolean;
};

export function interpret(prompt: string): Intent {
  const lower = prompt.toLowerCase();
  const afternoon = /下午|afternoon/.test(lower);
  const morning = /上午|早上|morning/.test(lower);
  const evening = /晚上|傍晚|evening/.test(lower);
  const calendar = /日程|日历|安排|calendar/.test(lower);
  const sheet = /这张表|表格|工作表|电子表|spreadsheet|的表/.test(lower);
  const mail = /邮件|邮箱|收件|inbox|mail/.test(lower);
  const checklist = /清单|checklist/.test(lower);
  const tasks = /任务|todo/.test(lower) && !checklist;
  const report = /日报|每日报告|今日报告|简报|daily report/.test(lower);
  const coding = /编程|代码|coding|文件夹/.test(lower);
  const notes = /笔记|notes/.test(lower);
  const together = /放在一起|并排|挨着|一起看|side by side|together/.test(lower) || (calendar && sheet && /和/.test(prompt));
  const tidy = /整理|重新排|排布|紧凑|rearrange|tidy/.test(lower);
  const recognized = [afternoon, morning, evening, calendar, sheet, mail, tasks, checklist, report, coding, notes, together, tidy].some(Boolean);
  return {
    afternoon,
    morning,
    evening,
    calendar,
    sheet,
    mail,
    tasks,
    checklist,
    report,
    coding,
    notes,
    together,
    tidy,
    recognized,
  };
}

function ensure(widgets: WidgetSpec[], kind: WidgetSpec["kind"], title: string, patch: Partial<WidgetSpec> = {}) {
  const existing = widgets.find((widget) => widget.kind === kind);
  if (existing) {
    existing.title = title || existing.title;
    Object.assign(existing, patch);
    return existing;
  }
  const created = widgetSpec(kind, title, patch);
  widgets.push(created);
  return created;
}

export function planCanvas(data: StoreData, canvas: CanvasRecord, prompt: string, now = new Date()): Proposal {
  const locale = data.preferences.locale;
  const zh = locale === "zh";
  const intent = interpret(prompt);
  const widgets = canvas.widgets.map((widget) => ({ ...widget }));
  const focus: string[] = [];
  const sheets = allSheets(data);
  const currentSheetWidget = widgets.find((widget) => widget.kind === "spreadsheet");
  const sheet =
    sheets.find((item) => item.id === currentSheetWidget?.sourceId) ??
    sheets.find((item) => item.name && prompt.includes(item.name)) ??
    sheets[0];
  const part = intent.afternoon ? "afternoon" : intent.morning ? "morning" : intent.evening ? "evening" : "all";

  if (!intent.recognized) {
    const summary = zh
      ? "我还不能确定要移动哪几块。可以试试：「把今天下午的日程和这张表放在一起」，或「生成今天的清单和日报」。当前画布保持原样。"
      : "I could not tell what to move. Try: put this afternoon next to the sheet, or generate today’s checklist and brief. The board stays as it is.";
    return {
      id: uid("proposal"),
      canvasId: canvas.id,
      prompt,
      summary,
      createdAt: now.toISOString(),
      status: "pending",
      changed: false,
      widgets,
      layout: canvas.layout.map((item) => ({ ...item })),
    };
  }

  if (intent.calendar || (intent.together && intent.sheet)) {
    const calendar = ensure(widgets, "calendar", zh ? "今日日程" : "Today", {
      partOfDay: part,
      dayWindow: "today",
      sourceId: "all",
    });
    focus.push(calendar.id);
  }
  if (intent.sheet || intent.together) {
    const table = ensure(widgets, "spreadsheet", sheet ? (zh ? `表格 · ${sheet.name}` : `Sheet · ${sheet.name}`) : zh ? "表格" : "Sheet", {
      sourceId: sheet?.id ?? "all",
    });
    focus.push(table.id);
  }
  if (intent.mail) {
    focus.push(ensure(widgets, "mail", zh ? "邮件" : "Mail", { sourceId: "all" }).id);
  }
  if (intent.tasks) {
    focus.push(ensure(widgets, "tasks", zh ? "任务" : "Tasks", { sourceId: "all" }).id);
  }
  if (intent.checklist) {
    const list = ensure(widgets, "checklist", zh ? "今日清单" : "Today’s checklist", {
      partOfDay: part,
      dayWindow: "today",
    });
    focus.push(list.id);
  }
  if (intent.report) {
    focus.push(ensure(widgets, "report", zh ? "今日简报" : "Daily brief").id);
  }
  if (intent.notes) {
    focus.push(ensure(widgets, "notes", zh ? "笔记" : "Notes", { sourceId: "all" }).id);
  }
  if (intent.coding) {
    ensure(widgets, "coding", zh ? "编程" : "Coding");
  }
  const work = ensure(widgets, "agent-work", zh ? "排布记录" : "Arrangement notes");
  const summary = summaryFor(intent, sheet?.name ?? (zh ? "表格" : "sheet"), zh);
  work.note = summary;

  const focusIds = intent.together && intent.calendar && intent.sheet ? focus.filter((id) => {
    const widget = widgets.find((item) => item.id === id);
    return widget?.kind === "calendar" || widget?.kind === "spreadsheet";
  }) : focus;

  const layout = packLayout(widgets, focusIds);
  const changed = JSON.stringify(layout) !== JSON.stringify(canvas.layout) || JSON.stringify(widgets) !== JSON.stringify(canvas.widgets);
  return {
    id: uid("proposal"),
    canvasId: canvas.id,
    prompt,
    summary: changed
      ? summary
      : zh
        ? `${summary} 画布已经是这个样子，确认也不会再移动。`
        : `${summary} The board already matches this, so confirming will not move it.`,
    createdAt: now.toISOString(),
    status: "pending",
    changed,
    widgets,
    layout,
  };
}

function summaryFor(intent: Intent, sheetName: string, zh: boolean) {
  if (intent.together && (intent.calendar || intent.afternoon) && intent.sheet) {
    const when = intent.afternoon ? (zh ? "今天下午的日程" : "this afternoon’s calendar") : zh ? "今天的日程" : "today’s calendar";
    return zh
      ? `把${when}和「${sheetName}」并排放在一起。其他块会移到下面，编程面板如果在的话留在底部。确认前不会改动当前画布。`
      : `Place ${when} beside “${sheetName}”. Other blocks move below, and the coding panel stays at the bottom if it is on the board. Nothing moves until you confirm.`;
  }
  const bits: string[] = [];
  if (intent.checklist) bits.push(zh ? "今日清单" : "a checklist");
  if (intent.report) bits.push(zh ? "今日简报" : "a daily brief");
  if (intent.mail) bits.push(zh ? "邮件" : "mail");
  if (intent.tasks) bits.push(zh ? "任务" : "tasks");
  if (intent.calendar && !intent.together) bits.push(zh ? "日程" : "calendar");
  if (intent.sheet && !intent.together) bits.push(zh ? `表格「${sheetName}」` : `sheet “${sheetName}”`);
  if (intent.coding) bits.push(zh ? "编程面板（放在底部）" : "the coding panel at the bottom");
  if (intent.notes) bits.push(zh ? "笔记" : "notes");
  if (bits.length === 0 && intent.tidy) {
    return zh
      ? "按现有的块重新排整齐，编程面板留在底部。确认前不会改动。"
      : "Tidy the current blocks and keep coding at the bottom. Nothing moves until you confirm.";
  }
  return zh
    ? `把${bits.join("、")}放到靠前的位置。确认前不会改动当前画布。`
    : `Bring ${bits.join(", ")} forward. Nothing moves until you confirm.`;
}
