import fs from "node:fs";
import path from "node:path";
import type {
  AssistantId,
  CanvasRecord,
  LayoutBox,
  Memory,
  Preferences,
  PriorityKind,
  StoreData,
  WidgetSpec,
} from "@/lib/types";
import { uid } from "./ids";
import { packLayout } from "./pack";

export function dataDir() {
  return process.env.DATA_DIR || path.join(process.cwd(), "data");
}

// Vercel serverless cwd is the read-only /var/task. mkdir of data/ there throws
// ENOENT, not EROFS. When the directory cannot be created, keep the demo board
// in memory for this process so opening the site does not crash. A later write
// failure for one file stays on that file, so the other file can still be read.
const UNWRITABLE_FS = new Set(["ENOENT", "EACCES", "EPERM", "EROFS", "ENOTDIR"]);
const unwritableDirs = new Set<string>();
const memoryFiles = new Set<string>();
const memoryBoards = new Map<string, StoreData>();

function isUnwritableFs(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  return UNWRITABLE_FS.has(String((error as { code?: unknown }).code));
}

function fileKey(dir: string, filename: string) {
  return `${dir}\0${filename}`;
}

export function usingMemoryData(filename: string, dir = dataDir()) {
  return unwritableDirs.has(dir) || memoryFiles.has(fileKey(dir, filename));
}

function memoryBoard(dir: string) {
  let board = memoryBoards.get(dir);
  if (!board) {
    board = seed();
    memoryBoards.set(dir, board);
  }
  return board;
}

export function writeDataFile(filename: string, contents: string) {
  const dir = dataDir();
  if (unwritableDirs.has(dir)) return false;
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (error) {
    if (!isUnwritableFs(error)) throw error;
    unwritableDirs.add(dir);
    return false;
  }
  try {
    fs.writeFileSync(path.join(dir, filename), contents);
    memoryFiles.delete(fileKey(dir, filename));
    return true;
  } catch (error) {
    if (!isUnwritableFs(error)) throw error;
    memoryFiles.add(fileKey(dir, filename));
    return false;
  }
}

function storePath() {
  return path.join(dataDir(), "store.json");
}

export function defaultWorkspace() {
  return path.join(process.cwd(), "demo-workspace");
}

export function blankCoding(assistant: AssistantId): CanvasRecord["coding"] {
  return {
    assistant,
    cwd: defaultWorkspace(),
    sessionId: null,
    status: "idle",
    detail: "",
    messages: [],
    pending: null,
  };
}

export function widgetSpec(
  kind: WidgetSpec["kind"],
  title: string,
  extra: Partial<WidgetSpec> = {},
): WidgetSpec {
  return {
    id: uid("w"),
    kind,
    title,
    sourceId: "all",
    partOfDay: "all",
    dayWindow: "today",
    note: "",
    ...extra,
  };
}

const PRIORITY_TITLES: Record<PriorityKind, { zh: string; en: string; kind: WidgetSpec["kind"] }> = {
  calendar: { zh: "今日日程", en: "Today", kind: "calendar" },
  mail: { zh: "邮件", en: "Mail", kind: "mail" },
  tasks: { zh: "任务", en: "Tasks", kind: "tasks" },
  spreadsheet: { zh: "表格", en: "Sheet", kind: "spreadsheet" },
};

export function createCanvas(
  name: string,
  prefs: Preferences,
  options: { withPriorities?: boolean; withCoding?: boolean } = {},
): CanvasRecord {
  const locale = prefs.locale;
  const widgets: WidgetSpec[] = [];
  if (options.withPriorities !== false) {
    for (const priority of prefs.todayPriorities) {
      const meta = PRIORITY_TITLES[priority];
      widgets.push(widgetSpec(meta.kind, locale === "en" ? meta.en : meta.zh));
    }
  }
  widgets.push(
    widgetSpec("agent-work", locale === "en" ? "Arrangement notes" : "排布记录", {
      note: locale === "en" ? "No arrangement yet." : "还没有通过确认的排布。",
    }),
  );
  if (options.withCoding !== false) {
    widgets.push(widgetSpec("coding", locale === "en" ? "Coding" : "编程"));
  }
  const now = new Date().toISOString();
  return {
    id: uid("canvas"),
    name,
    createdAt: now,
    updatedAt: now,
    widgets,
    layout: packLayout(widgets),
    coding: blankCoding(prefs.defaultAssistant),
  };
}

function seed(now = new Date()): StoreData {
  const preferences: Preferences = {
    locale: "zh",
    role: "独立知识工作者，同一天里要看日程、邮件、表格，也要改一点代码。",
    defaultAssistant: "mock",
    todayPriorities: ["calendar", "spreadsheet", "tasks"],
  };
  const today = createCanvas("今天", preferences, { withPriorities: true, withCoding: true });
  const weekly = createCanvas("周报草稿", preferences, { withPriorities: false, withCoding: false });
  weekly.widgets = [
    widgetSpec("report", "今日简报"),
    widgetSpec("mail", "邮件"),
    widgetSpec("checklist", "今日清单", { partOfDay: "all" }),
    widgetSpec("agent-work", "排布记录", { note: "这块画布用来收日报和清单。" }),
  ];
  weekly.layout = packLayout(weekly.widgets, [weekly.widgets[0].id, weekly.widgets[2].id]);
  const stamp = now.toISOString();
  const memories: Memory[] = [
    {
      id: uid("mem"),
      kind: "role",
      title: "角色",
      body: preferences.role,
      updatedAt: stamp,
      payload: {},
    },
    {
      id: uid("mem"),
      kind: "default-assistant",
      title: "默认编程助手",
      body: "本地演示助手。可以改成使用本机已经登录的 Claude 或 Codex。",
      updatedAt: stamp,
      payload: { assistant: "mock" },
    },
    {
      id: uid("mem"),
      kind: "today-priorities",
      title: "今天这块画布优先看什么",
      body: "日程、表格、任务",
      updatedAt: stamp,
      payload: { types: preferences.todayPriorities },
    },
    {
      id: uid("mem"),
      kind: "canvas-layout",
      title: "布局 · 今天",
      body: "初次打开时的排布。",
      canvasId: today.id,
      updatedAt: stamp,
      payload: { layout: today.layout, widgets: today.widgets },
    },
  ];
  return {
    version: 1,
    preferences,
    canvases: [today, weekly],
    memories,
    connectors: [],
    events: [],
    mail: [],
    tasks: [],
    sheets: [],
    notes: [],
    checklistDone: {},
    proposals: [],
  };
}

export function readStore(): StoreData {
  const dir = dataDir();
  if (usingMemoryData("store.json", dir)) return structuredClone(memoryBoard(dir));
  const file = storePath();
  if (!fs.existsSync(file)) {
    const initial = seed();
    if (!writeDataFile("store.json", JSON.stringify(initial, null, 2))) {
      memoryBoards.set(dir, initial);
      return structuredClone(initial);
    }
    return initial;
  }
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as StoreData;
  if (!parsed.notes) parsed.notes = [];
  if (!parsed.checklistDone) parsed.checklistDone = {};
  if (!parsed.proposals) parsed.proposals = [];
  return parsed;
}

let queue: Promise<unknown> = Promise.resolve();

export function mutate<T>(fn: (data: StoreData) => T): Promise<T> {
  const job = queue.then(() => {
    const data = readStore();
    const result = fn(data);
    if (!writeDataFile("store.json", JSON.stringify(data, null, 2))) {
      memoryBoards.set(dataDir(), data);
    }
    return result;
  });
  queue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

export function syncPrefs(data: StoreData) {
  const role = data.memories.find((memory) => memory.kind === "role");
  const assistant = data.memories.find((memory) => memory.kind === "default-assistant");
  const priorities = data.memories.find((memory) => memory.kind === "today-priorities");
  data.preferences.role = role?.body ?? "";
  const value = assistant?.payload.assistant;
  data.preferences.defaultAssistant =
    value === "claude" || value === "codex" || value === "mock" ? value : "mock";
  const types = priorities?.payload.types;
  data.preferences.todayPriorities = Array.isArray(types)
    ? types.filter((item): item is PriorityKind =>
        item === "calendar" || item === "mail" || item === "tasks" || item === "spreadsheet",
      )
    : ["calendar", "spreadsheet", "tasks"];
}

export function touch(canvas: CanvasRecord) {
  canvas.updatedAt = new Date().toISOString();
}

export function findCanvas(data: StoreData, id: string) {
  return data.canvases.find((canvas) => canvas.id === id);
}

export function rememberLayout(data: StoreData, canvas: CanvasRecord, note?: string) {
  const existing = data.memories.find(
    (memory) => memory.kind === "canvas-layout" && memory.canvasId === canvas.id,
  );
  const payload = {
    layout: canvas.layout,
    widgets: canvas.widgets,
  };
  const stamp = new Date().toISOString();
  if (existing) {
    existing.payload = payload;
    existing.updatedAt = stamp;
    existing.body = note ?? existing.body;
    existing.title = `布局 · ${canvas.name}`;
    return existing;
  }
  const memory: Memory = {
    id: uid("mem"),
    kind: "canvas-layout",
    title: `布局 · ${canvas.name}`,
    body: note || "记住的布局。",
    canvasId: canvas.id,
    updatedAt: stamp,
    payload,
  };
  data.memories.push(memory);
  return memory;
}

export function layoutsEqual(a: LayoutBox[], b: LayoutBox[]) {
  return JSON.stringify(a) === JSON.stringify(b);
}
