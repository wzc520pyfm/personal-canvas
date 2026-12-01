import type {
  AssistantId,
  ConnectorRecord,
  LayoutBox,
  Memory,
  PriorityKind,
  WidgetSpec,
} from "@/lib/types";
import { csvTable } from "./csv";
import { parseIcs } from "./ics";
import { planCanvas } from "./planner";
import {
  createCanvas,
  findCanvas,
  mutate,
  readStore,
  rememberLayout,
  syncPrefs,
  touch,
} from "./store";
import { toPublicState } from "./hydrate";
import { uid } from "./ids";
import { demoMcpCommand, textFromTool, withMcp } from "./mcp";
import { accessToken, disconnectGoogle, fetchGmail, fetchGoogleEvents } from "./google";
import { reconcileCoding } from "./acp/manager";

function state() {
  return toPublicState(readStore());
}

export async function getState() {
  await mutate((data) => {
    reconcileCoding(data);
  });
  return state();
}

export async function addCanvas(name: string, withPriorities = true, withCoding = true) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("画布需要一个名字");
  await mutate((data) => {
    data.canvases.unshift(createCanvas(trimmed, data.preferences, { withPriorities, withCoding }));
  });
  return state();
}

export async function updateCanvas(
  id: string,
  patch: { name?: string; layout?: LayoutBox[]; widgets?: WidgetSpec[] },
) {
  await mutate((data) => {
    const canvas = findCanvas(data, id);
    if (!canvas) throw new Error("找不到这块画布");
    if (typeof patch.name === "string") {
      const name = patch.name.trim();
      if (!name) throw new Error("名字不能为空");
      canvas.name = name;
    }
    if (patch.layout) canvas.layout = patch.layout;
    if (patch.widgets) canvas.widgets = patch.widgets;
    touch(canvas);
  });
  return state();
}

export async function removeCanvas(id: string) {
  await mutate((data) => {
    data.canvases = data.canvases.filter((canvas) => canvas.id !== id);
    data.proposals = data.proposals.filter((proposal) => proposal.canvasId !== id);
    data.memories = data.memories.filter((memory) => memory.canvasId !== id);
  });
  return state();
}

export async function duplicateCanvas(id: string) {
  await mutate((data) => {
    const canvas = findCanvas(data, id);
    if (!canvas) throw new Error("找不到这块画布");
    const copy = structuredClone(canvas);
    const now = new Date().toISOString();
    copy.id = uid("canvas");
    copy.name = `副本 · ${canvas.name}`;
    copy.createdAt = now;
    copy.updatedAt = now;
    copy.coding.sessionId = null;
    copy.coding.status = "idle";
    copy.coding.pending = null;
    copy.coding.detail = "这是复制来的会话记录，需要重新连接助手。";
    data.canvases.unshift(copy);
  });
  return state();
}

export async function rememberCanvas(id: string, note?: string) {
  await mutate((data) => {
    const canvas = findCanvas(data, id);
    if (!canvas) throw new Error("找不到这块画布");
    rememberLayout(data, canvas, note);
  });
  return state();
}

export async function restoreMemory(memoryId: string) {
  await mutate((data) => {
    const memory = data.memories.find((item) => item.id === memoryId);
    if (!memory || memory.kind !== "canvas-layout" || !memory.canvasId) {
      throw new Error("这条记忆不是可恢复的布局");
    }
    const canvas = findCanvas(data, memory.canvasId);
    if (!canvas) throw new Error("对应的画布已经不在了");
    const layout = memory.payload.layout;
    const widgets = memory.payload.widgets;
    if (!Array.isArray(layout) || !Array.isArray(widgets)) throw new Error("这条布局记忆不完整");
    canvas.layout = layout as LayoutBox[];
    canvas.widgets = widgets as WidgetSpec[];
    touch(canvas);
  });
  return state();
}

export async function savePreferences(patch: {
  locale?: "zh" | "en";
  role?: string;
  defaultAssistant?: AssistantId;
  todayPriorities?: PriorityKind[];
}) {
  await mutate((data) => {
    if (patch.locale) data.preferences.locale = patch.locale;
    if (typeof patch.role === "string") {
      const body = patch.role.trim();
      upsertMemory(data, "role", "角色", body, {});
    }
    if (patch.defaultAssistant) {
      const label =
        patch.defaultAssistant === "claude"
          ? "默认使用本机已登录的 Claude。"
          : patch.defaultAssistant === "codex"
            ? "默认使用本机已登录的 Codex。"
            : "默认使用本地演示助手。";
      upsertMemory(data, "default-assistant", "默认编程助手", label, {
        assistant: patch.defaultAssistant,
      });
    }
    if (patch.todayPriorities) {
      const labels: Record<PriorityKind, string> = {
        calendar: "日程",
        mail: "邮件",
        tasks: "任务",
        spreadsheet: "表格",
      };
      upsertMemory(
        data,
        "today-priorities",
        "今天这块画布优先看什么",
        patch.todayPriorities.map((item) => labels[item]).join("、"),
        { types: patch.todayPriorities },
      );
    }
    syncPrefs(data);
  });
  return state();
}

function upsertMemory(
  data: ReturnType<typeof readStore>,
  kind: Memory["kind"],
  title: string,
  body: string,
  payload: Record<string, unknown>,
) {
  const existing = data.memories.find((memory) => memory.kind === kind);
  const stamp = new Date().toISOString();
  if (existing) {
    existing.title = title;
    existing.body = body;
    existing.payload = payload;
    existing.updatedAt = stamp;
    return existing;
  }
  const memory: Memory = { id: uid("mem"), kind, title, body, updatedAt: stamp, payload };
  data.memories.push(memory);
  return memory;
}

export async function editMemory(id: string, patch: { title?: string; body?: string }) {
  await mutate((data) => {
    const memory = data.memories.find((item) => item.id === id);
    if (!memory) throw new Error("找不到这条记忆");
    if (typeof patch.title === "string" && patch.title.trim()) memory.title = patch.title.trim();
    if (typeof patch.body === "string") memory.body = patch.body;
    memory.updatedAt = new Date().toISOString();
    if (memory.kind === "role") syncPrefs(data);
    if (memory.kind === "default-assistant" && memory.payload.assistant) syncPrefs(data);
  });
  return state();
}

export async function deleteMemory(id: string) {
  await mutate((data) => {
    data.memories = data.memories.filter((memory) => memory.id !== id);
    syncPrefs(data);
  });
  return state();
}

export async function toggleCheck(itemId: string) {
  await mutate((data) => {
    data.checklistDone[itemId] = !data.checklistDone[itemId];
  });
  return state();
}

export async function propose(canvasId: string, prompt: string) {
  const trimmed = prompt.trim();
  if (!trimmed) throw new Error("先写一句你想怎么排");
  await mutate((data) => {
    const canvas = findCanvas(data, canvasId);
    if (!canvas) throw new Error("找不到这块画布");
    data.proposals = data.proposals.filter(
      (proposal) => proposal.canvasId !== canvasId || proposal.status !== "pending",
    );
    data.proposals.push(planCanvas(data, canvas, trimmed));
  });
  return state();
}

export async function resolveProposal(proposalId: string, decision: "apply" | "dismiss") {
  await mutate((data) => {
    const proposal = data.proposals.find((item) => item.id === proposalId);
    if (!proposal || proposal.status !== "pending") throw new Error("这条建议已经处理过了");
    if (decision === "dismiss" || !proposal.changed) {
      proposal.status = "dismissed";
      return;
    }
    const canvas = findCanvas(data, proposal.canvasId);
    if (!canvas) throw new Error("画布已经不在了");
    canvas.widgets = proposal.widgets;
    canvas.layout = proposal.layout;
    touch(canvas);
    proposal.status = "applied";
  });
  return state();
}

export async function importFile(kind: "ics" | "spreadsheet" | "tasks" | "mail", filename: string, raw: string) {
  await mutate((data) => {
    const labelBase = filename.replace(/\.[^.]+$/, "") || "上传";
    if (kind === "ics") {
      const id = uid("ics");
      const events = parseIcs(raw, id);
      if (events.length === 0) throw new Error("没有从这份日历里读到日程");
      data.events = data.events.filter((event) => event.sourceId !== id).concat(events);
      data.connectors.push(connector(id, "calendar", "upload", `日历 · ${labelBase}`, `已读入 ${events.length} 条`));
      return;
    }
    const table = csvTable(raw);
    if (table.columns.length === 0) throw new Error("这份表格是空的");
    if (kind === "spreadsheet") {
      const id = uid("sheet");
      data.sheets.push({
        id,
        name: labelBase,
        sourceId: id,
        columns: table.columns,
        rows: table.rows,
      });
      data.connectors.push(
        connector(id, "spreadsheet", "upload", `表格 · ${labelBase}`, `${table.rows.length} 行`),
      );
      return;
    }
    if (kind === "tasks") {
      const id = uid("tasks");
      const titleIndex = headerIndex(table.columns, ["title", "任务", "事项", "名称"]);
      const doneIndex = headerIndex(table.columns, ["done", "完成", "状态"]);
      const tasks = table.rows
        .map((row, index) => ({
          id: `${id}_${index}`,
          title: row[titleIndex] || row[0] || "",
          done: /^(1|true|yes|是|完成|done)$/i.test(row[doneIndex] || ""),
          sourceId: id,
        }))
        .filter((task) => task.title);
      data.tasks.push(...tasks);
      data.connectors.push(connector(id, "tasks", "upload", `任务 · ${labelBase}`, `${tasks.length} 条`));
      return;
    }
    const id = uid("mail");
    const fromIndex = headerIndex(table.columns, ["from", "发件人", "来自"]);
    const subjectIndex = headerIndex(table.columns, ["subject", "主题"]);
    const snippetIndex = headerIndex(table.columns, ["snippet", "摘要", "正文", "内容"]);
    const mail = table.rows.map((row, index) => ({
      id: `${id}_${index}`,
      from: row[fromIndex] || row[0] || "",
      subject: row[subjectIndex] || row[1] || "(无主题)",
      snippet: row[snippetIndex] || row[2] || "",
      at: new Date().toISOString(),
      sourceId: id,
    }));
    data.mail.push(...mail);
    data.connectors.push(connector(id, "mail", "upload", `邮件 · ${labelBase}`, `${mail.length} 封`));
  });
  return state();
}

function headerIndex(columns: string[], names: string[]) {
  const index = columns.findIndex((column) => names.some((name) => column.toLowerCase() === name.toLowerCase()));
  return index >= 0 ? index : 0;
}

function connector(
  id: string,
  kind: ConnectorRecord["kind"],
  origin: ConnectorRecord["origin"],
  label: string,
  detail: string,
): ConnectorRecord {
  return { id, kind, origin, label, status: "ready", detail };
}

export async function removeConnector(id: string) {
  await mutate((data) => {
    data.connectors = data.connectors.filter((item) => item.id !== id);
    data.events = data.events.filter((item) => item.sourceId !== id);
    data.mail = data.mail.filter((item) => item.sourceId !== id);
    data.tasks = data.tasks.filter((item) => item.sourceId !== id);
    data.sheets = data.sheets.filter((item) => item.sourceId !== id && item.id !== id);
    data.notes = data.notes.filter((item) => item.sourceId !== id);
  });
  if (id === "google-calendar") disconnectGoogle("calendar");
  if (id === "google-mail") disconnectGoogle("mail");
  return state();
}

export async function connectDemoMcp() {
  const { command, args } = demoMcpCommand();
  return connectMcp("演示笔记", command, args);
}

export async function connectMcp(label: string, command: string, args: string[]) {
  const listed = await withMcp(command, args, async (call) => {
    const result = (await call("tools/list")) as { tools?: Array<{ name: string }> };
    return (result.tools ?? []).map((tool) => tool.name);
  });
  await mutate((data) => {
    const id = uid("mcp");
    data.connectors.push({
      id,
      kind: "mcp",
      origin: "mcp",
      label: label.trim() || "MCP",
      status: "ready",
      detail: listed.length ? `工具：${listed.join("、")}` : "已连接，没有列出工具",
      command,
      args,
      tools: listed,
    });
  });
  return state();
}

export async function callMcpTool(id: string, tool: string, args: Record<string, unknown>, confirmed: boolean) {
  const writing = tool !== "list_notes" && /add|create|send|write|update|delete/i.test(tool);
  if (writing && !confirmed) {
    throw new Error("这会写入外部数据，请先确认");
  }
  await mutate((data) => {
    const connector = data.connectors.find((item) => item.id === id);
    if (!connector?.command) throw new Error("找不到这个连接");
    return;
  });
  const current = readStore().connectors.find((item) => item.id === id);
  if (!current?.command) throw new Error("找不到这个连接");
  const payload = await withMcp(current.command, current.args ?? [], (call) =>
    call("tools/call", { name: tool, arguments: args }),
  );
  if (tool === "list_notes") {
    const text = textFromTool(payload);
    let notes: Array<{ id?: string; text?: string }> = [];
    try {
      const parsed = JSON.parse(text) as unknown;
      if (Array.isArray(parsed)) notes = parsed as Array<{ id?: string; text?: string }>;
    } catch {
      notes = text ? [{ text }] : [];
    }
    await mutate((data) => {
      data.notes = data.notes.filter((note) => note.sourceId !== id);
      notes.forEach((note, index) => {
        if (!note.text) return;
        data.notes.push({ id: note.id || `${id}_${index}`, text: note.text, sourceId: id });
      });
    });
  }
  return state();
}

export async function refreshLive() {
  const data = readStore();
  const notes: string[] = [];
  if (data.connectors.some((item) => item.id === "google-calendar")) {
    try {
      const token = await accessToken("calendar");
      const events = await fetchGoogleEvents(token, new Date());
      await mutate((store) => {
        store.events = store.events.filter((event) => event.sourceId !== "google-calendar").concat(events);
        const connector = store.connectors.find((item) => item.id === "google-calendar");
        if (connector) {
          connector.status = "ready";
          connector.detail = `刚刚刷新，${events.length} 条`;
        }
      });
      notes.push("日历已刷新");
    } catch (error) {
      const message = error instanceof Error ? error.message : "日历刷新失败";
      notes.push(message);
      await markConnectorError("google-calendar", message);
    }
  }
  if (data.connectors.some((item) => item.id === "google-mail")) {
    try {
      const token = await accessToken("mail");
      const mail = await fetchGmail(token);
      await mutate((store) => {
        store.mail = store.mail.filter((item) => item.sourceId !== "google-mail").concat(mail);
        const connector = store.connectors.find((item) => item.id === "google-mail");
        if (connector) {
          connector.status = "ready";
          connector.detail = `刚刚刷新，${mail.length} 封`;
        }
      });
      notes.push("邮件已刷新");
    } catch (error) {
      const message = error instanceof Error ? error.message : "邮件刷新失败";
      notes.push(message);
      await markConnectorError("google-mail", message);
    }
  }
  for (const connector of data.connectors.filter((item) => item.origin === "mcp" && item.tools?.includes("list_notes"))) {
    try {
      await callMcpTool(connector.id, "list_notes", {}, true);
      notes.push(`${connector.label} 已刷新`);
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "笔记刷新失败");
    }
  }
  return { state: state(), notes };
}

async function markConnectorError(id: string, detail: string) {
  await mutate((data) => {
    const connector = data.connectors.find((item) => item.id === id);
    if (connector) {
      connector.status = "error";
      connector.detail = detail;
    }
  });
}

export async function attachGoogle(product: "calendar" | "mail") {
  const token = await accessToken(product);
  if (product === "calendar") {
    const events = await fetchGoogleEvents(token, new Date());
    await mutate((data) => {
      data.events = data.events.filter((event) => event.sourceId !== "google-calendar").concat(events);
      upsertGoogleConnector(data, "google-calendar", "calendar", "我的日历", `只读，${events.length} 条`);
    });
    return;
  }
  const mail = await fetchGmail(token);
  await mutate((data) => {
    data.mail = data.mail.filter((item) => item.sourceId !== "google-mail").concat(mail);
    upsertGoogleConnector(data, "google-mail", "mail", "我的邮件", `只读，${mail.length} 封`);
  });
}

function upsertGoogleConnector(
  data: ReturnType<typeof readStore>,
  id: string,
  kind: "calendar" | "mail",
  label: string,
  detail: string,
) {
  const existing = data.connectors.find((item) => item.id === id);
  if (existing) {
    existing.status = "ready";
    existing.detail = detail;
    existing.label = label;
    return;
  }
  data.connectors.push({
    id,
    kind,
    origin: "google",
    label,
    status: "ready",
    detail,
  });
}
