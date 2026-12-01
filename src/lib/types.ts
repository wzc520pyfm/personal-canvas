export type AssistantId = "mock" | "claude" | "codex";

export type WidgetKind =
  | "calendar"
  | "mail"
  | "tasks"
  | "spreadsheet"
  | "checklist"
  | "report"
  | "agent-work"
  | "coding"
  | "notes";

export type PartOfDay = "all" | "morning" | "afternoon" | "evening";
export type DayWindow = "today" | "upcoming";
export type PriorityKind = "calendar" | "mail" | "tasks" | "spreadsheet";

export type LayoutBox = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
};

export type WidgetSpec = {
  id: string;
  kind: WidgetKind;
  title: string;
  sourceId: string;
  partOfDay: PartOfDay;
  dayWindow: DayWindow;
  note: string;
};

export type A2uiMessage = {
  version: "1.0";
  createSurface?: Record<string, unknown>;
  updateComponents?: Record<string, unknown>;
  updateDataModel?: Record<string, unknown>;
  deleteSurface?: Record<string, unknown>;
};

export type WidgetView = WidgetSpec & {
  messages: A2uiMessage[];
  originLabel: string;
  table?: { name: string; columns: string[]; rows: string[][] };
};

export type DiffLine = { kind: "add" | "del" | "ctx"; text: string };

export type FileDiff = {
  path: string;
  oldText: string;
  newText: string;
  lines: DiffLine[];
};

export type CodingMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  diffs?: FileDiff[];
};

export type CodingPending = {
  requestId: string;
  title: string;
  diffs: FileDiff[];
  options: { optionId: string; name: string; kind: string }[];
};

export type CodingStatus =
  | "idle"
  | "connecting"
  | "ready"
  | "running"
  | "needs_confirm"
  | "error";

export type CodingState = {
  assistant: AssistantId;
  cwd: string;
  sessionId: string | null;
  status: CodingStatus;
  detail: string;
  messages: CodingMessage[];
  pending: CodingPending | null;
};

export type CanvasRecord = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  layout: LayoutBox[];
  widgets: WidgetSpec[];
  coding: CodingState;
};

export type MemoryKind =
  | "role"
  | "default-assistant"
  | "today-priorities"
  | "canvas-layout";

export type Memory = {
  id: string;
  kind: MemoryKind;
  title: string;
  body: string;
  canvasId?: string;
  updatedAt: string;
  payload: Record<string, unknown>;
};

export type Preferences = {
  locale: "zh" | "en";
  role: string;
  defaultAssistant: AssistantId;
  todayPriorities: PriorityKind[];
};

export type ConnectorKind =
  | "calendar"
  | "mail"
  | "tasks"
  | "spreadsheet"
  | "mcp"
  | "notes";

export type ConnectorRecord = {
  id: string;
  kind: ConnectorKind;
  origin: "demo" | "upload" | "google" | "mcp";
  label: string;
  status: "ready" | "needs_auth" | "error";
  detail: string;
  command?: string;
  args?: string[];
  tools?: string[];
};

export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string;
  sourceId: string;
};

export type MailItem = {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  at: string;
  sourceId: string;
};

export type TaskItem = {
  id: string;
  title: string;
  done: boolean;
  sourceId: string;
};

export type Sheet = {
  id: string;
  name: string;
  sourceId: string;
  columns: string[];
  rows: string[][];
};

export type NoteItem = {
  id: string;
  text: string;
  sourceId: string;
};

export type Proposal = {
  id: string;
  canvasId: string;
  prompt: string;
  summary: string;
  createdAt: string;
  status: "pending" | "applied" | "dismissed";
  changed: boolean;
  widgets: WidgetSpec[];
  layout: LayoutBox[];
};

export type StoreData = {
  version: 1;
  preferences: Preferences;
  canvases: CanvasRecord[];
  memories: Memory[];
  connectors: ConnectorRecord[];
  events: CalendarEvent[];
  mail: MailItem[];
  tasks: TaskItem[];
  sheets: Sheet[];
  notes: NoteItem[];
  checklistDone: Record<string, boolean>;
  proposals: Proposal[];
};

export type PublicCanvas = Omit<CanvasRecord, "widgets"> & {
  widgets: WidgetView[];
};

export type PublicProposal = Proposal & { messages: A2uiMessage[] };

export type PublicState = {
  canvases: PublicCanvas[];
  memories: Memory[];
  preferences: Preferences;
  connectors: ConnectorRecord[];
  proposals: PublicProposal[];
  googleConfigured: boolean;
  refreshedAt: string;
};
