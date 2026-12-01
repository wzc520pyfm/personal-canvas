import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AssistantId, CodingPending, FileDiff, StoreData } from "@/lib/types";
import { AcpClient, type AcpIncoming } from "./client";
import { buildFileDiff } from "../text-diff";
import { findCanvas, mutate } from "../store";
import { uid } from "../ids";

type Waiter = {
  requestId: string;
  resolve: (optionId: string | null) => void;
};

type Live = {
  canvasId: string;
  client: AcpClient;
  proc: ChildProcess;
  waiter: Waiter | null;
  diffs: FileDiff[];
  assistantText: string;
};

const sessions = new Map<string, Live>();

function commandFor(assistant: AssistantId) {
  if (assistant === "mock") {
    return { cmd: process.execPath, args: [path.join(process.cwd(), "scripts/mock-coding-agent.mjs")] };
  }
  const override =
    assistant === "claude"
      ? process.env.CODING_ASSISTANT_CLAUDE_COMMAND
      : process.env.CODING_ASSISTANT_CODEX_COMMAND;
  if (override) {
    const [cmd, ...args] = override.split(" ").filter(Boolean);
    return { cmd, args };
  }
  if (assistant === "claude") {
    return { cmd: "npx", args: ["--yes", "@agentclientprotocol/claude-agent-acp"] };
  }
  return { cmd: "npx", args: ["--yes", "@agentclientprotocol/codex-acp"] };
}

function contentText(content: unknown) {
  if (!content || typeof content !== "object") return "";
  const block = content as { type?: string; text?: string };
  return block.type === "text" && typeof block.text === "string" ? block.text : "";
}

function extractDiffs(update: Record<string, unknown>, cwd: string): FileDiff[] {
  const content = update.content;
  const raw = Array.isArray(content) ? content : content ? [content] : [];
  const diffs: FileDiff[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const block = item as { type?: string; path?: string; oldText?: string | null; newText?: string };
    if (block.type !== "diff" || !block.path || typeof block.newText !== "string") continue;
    const oldText = typeof block.oldText === "string" ? block.oldText : "";
    diffs.push(buildFileDiff(block.path, oldText, block.newText));
  }
  if (diffs.length === 0 && typeof update.rawInput === "object" && update.rawInput) {
    const input = update.rawInput as { path?: string; content?: string; file_path?: string };
    const filePath = input.path || input.file_path;
    if (filePath && typeof input.content === "string") {
      const absolute = path.resolve(filePath);
      const previous = fs.existsSync(absolute) ? fs.readFileSync(absolute, "utf8") : "";
      diffs.push(buildFileDiff(absolute, previous, input.content));
    }
  }
  return diffs.filter((diff) => {
    const resolved = path.resolve(diff.path);
    const root = path.resolve(cwd);
    return resolved === root || resolved.startsWith(`${root}${path.sep}`);
  });
}

async function patchCoding(canvasId: string, fn: (coding: StoreData["canvases"][number]["coding"]) => void) {
  await mutate((data) => {
    const canvas = findCanvas(data, canvasId);
    if (!canvas) return;
    fn(canvas.coding);
    canvas.updatedAt = new Date().toISOString();
  });
}

function permissionOptions(update: Record<string, unknown>) {
  const options = Array.isArray(update.options) ? update.options : [];
  const parsed = options
    .map((option) => {
      if (!option || typeof option !== "object") return null;
      const row = option as { optionId?: string; name?: string; kind?: string };
      if (!row.optionId) return null;
      return { optionId: row.optionId, name: row.name || row.optionId, kind: row.kind || "allow_once" };
    })
    .filter((option): option is CodingPending["options"][number] => Boolean(option));
  if (parsed.length > 0) return parsed;
  return [
    { optionId: "allow-once", name: "允许这一次", kind: "allow_once" },
    { optionId: "reject-once", name: "拒绝", kind: "reject_once" },
  ];
}

export function reconcileCoding(data: StoreData) {
  let changed = false;
  for (const canvas of data.canvases) {
    const connected = sessions.has(canvas.id);
    const stale =
      !connected &&
      (canvas.coding.status === "ready" ||
        canvas.coding.status === "running" ||
        canvas.coding.status === "connecting" ||
        canvas.coding.status === "needs_confirm");
    if (!stale) continue;
    canvas.coding.status = "idle";
    canvas.coding.pending = null;
    canvas.coding.detail = "助手进程不在了，请重新连接。刚才的对话还留在这块画布上。";
    changed = true;
  }
  return changed;
}

export async function attachAssistant(canvasId: string, assistant: AssistantId, cwd: string) {
  const resolved = path.resolve(cwd);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error("这个文件夹不存在");
  }
  detachAssistant(canvasId);
  const { cmd, args } = commandFor(assistant);
  const proc = spawn(cmd, args, {
    cwd: resolved,
    stdio: ["pipe", "pipe", "pipe"],
    env: process.env,
  });
  let stderr = "";
  proc.stderr?.setEncoding("utf8");
  proc.stderr?.on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-2000);
  });

  const live: Live = {
    canvasId,
    proc,
    client: null as unknown as AcpClient,
    waiter: null,
    diffs: [],
    assistantText: "",
  };

  live.client = new AcpClient(
    proc,
    async (message) => handleRequest(live, message, resolved),
    (message) => {
      void handleNote(live, message, resolved);
    },
  );
  sessions.set(canvasId, live);
  proc.on("exit", () => {
    if (sessions.get(canvasId) === live) sessions.delete(canvasId);
    void patchCoding(canvasId, (coding) => {
      if (coding.status === "connecting" || coding.status === "running") {
        coding.status = "error";
        coding.detail = stderr.trim() || "编程助手进程已结束";
      }
    });
  });

  await patchCoding(canvasId, (coding) => {
    coding.assistant = assistant;
    coding.cwd = resolved;
    coding.status = "connecting";
    coding.detail = assistant === "mock" ? "正在连接本地演示助手" : "正在连接本机已登录的编程助手";
    coding.pending = null;
  });

  try {
    const init = await live.client.request("initialize", {
      protocolVersion: 1,
      clientCapabilities: {
        fs: { readTextFile: true, writeTextFile: true },
        terminal: false,
      },
      clientInfo: { name: "personal-canvas", title: "Personal Canvas", version: "0.1.0" },
    });
    const version = Number(init.protocolVersion ?? 1);
    if (version !== 1) {
      throw new Error("这个编程助手使用了当前客户端还不能对接的协议版本");
    }
    const created = await live.client.request("session/new", {
      cwd: resolved,
      mcpServers: [],
    });
    const sessionId = String(created.sessionId ?? "");
    await patchCoding(canvasId, (coding) => {
      coding.sessionId = sessionId;
      coding.status = "ready";
      coding.detail = assistant === "mock" ? "本地演示助手已就绪" : "已连接，将使用你在本机登录过的助手";
    });
    return sessionId;
  } catch (error) {
    live.client.stop();
    sessions.delete(canvasId);
    const message = error instanceof Error ? error.message : "无法连接编程助手";
    await patchCoding(canvasId, (coding) => {
      coding.status = "error";
      coding.detail = message;
    });
    throw new Error(message);
  }
}

async function handleNote(live: Live, message: AcpIncoming, cwd: string) {
  if (message.method !== "session/update") return;
  const params = (message.params ?? {}) as { update?: Record<string, unknown> };
  const update = params.update;
  if (!update) return;
  const kind = String(update.sessionUpdate ?? "");
  if (kind === "agent_message_chunk" || kind === "agent_message") {
    live.assistantText += contentText(update.content);
  }
  const diffs = extractDiffs(update, cwd);
  if (diffs.length) live.diffs = diffs;
  await patchCoding(live.canvasId, (coding) => {
    coding.detail = live.assistantText.slice(-180) || coding.detail;
  });
}

async function handleRequest(live: Live, message: AcpIncoming, cwd: string): Promise<Record<string, unknown>> {
  if (message.method === "session/request_permission") {
    const params = (message.params ?? {}) as { toolCall?: Record<string, unknown>; options?: unknown[] };
    const tool = params.toolCall ?? {};
    const diffs = extractDiffs(tool, cwd);
    if (diffs.length) live.diffs = diffs;
    const options = permissionOptions({ options: params.options });
    const requestId = String(message.id);
    const pending: CodingPending = {
      requestId,
      title: String(tool.title || "助手想修改文件"),
      diffs: live.diffs,
      options,
    };
    await patchCoding(live.canvasId, (coding) => {
      coding.status = "needs_confirm";
      coding.pending = pending;
      coding.detail = "改文件之前需要你确认";
    });
    const optionId = await new Promise<string | null>((resolve) => {
      live.waiter = { requestId, resolve };
    });
    live.waiter = null;
    await patchCoding(live.canvasId, (coding) => {
      coding.pending = null;
      coding.status = "running";
      coding.detail = optionId ? "已收到你的选择" : "已取消这次修改";
    });
    if (!optionId) return { outcome: { outcome: "cancelled" } };
    return { outcome: { outcome: "selected", optionId } };
  }

  if (message.method === "fs/read_text_file") {
    const params = (message.params ?? {}) as { path?: string };
    const file = path.resolve(String(params.path ?? ""));
    if (!file.startsWith(`${path.resolve(cwd)}${path.sep}`) && file !== path.resolve(cwd)) {
      throw new Error("只能读取当前文件夹里的文件");
    }
    if (!fs.existsSync(file)) return { content: "" };
    return { content: fs.readFileSync(file, "utf8") };
  }

  if (message.method === "fs/write_text_file") {
    const params = (message.params ?? {}) as { path?: string; content?: string };
    const file = path.resolve(String(params.path ?? ""));
    const root = path.resolve(cwd);
    if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
      throw new Error("只能修改当前文件夹里的文件");
    }
    const next = String(params.content ?? "");
    const previous = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const diff = buildFileDiff(file, previous, next);
    live.diffs = [diff];
    const requestId = `write_${message.id}`;
    await patchCoding(live.canvasId, (coding) => {
      coding.status = "needs_confirm";
      coding.pending = {
        requestId,
        title: `写入 ${path.basename(file)}`,
        diffs: [diff],
        options: [
          { optionId: "allow-once", name: "允许写入", kind: "allow_once" },
          { optionId: "reject-once", name: "拒绝", kind: "reject_once" },
        ],
      };
      coding.detail = "写入文件前需要你确认";
    });
    const optionId = await new Promise<string | null>((resolve) => {
      live.waiter = { requestId, resolve };
    });
    live.waiter = null;
    const allow = optionId === "allow-once";
    if (!allow) throw new Error("你拒绝了这次写入");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, next);
    await patchCoding(live.canvasId, (coding) => {
      coding.pending = null;
      coding.status = "running";
    });
    return {};
  }

  throw new Error(`未处理的请求：${message.method ?? "unknown"}`);
}

export async function beginPrompt(canvasId: string, text: string) {
  const live = sessions.get(canvasId);
  if (!live) {
    await patchCoding(canvasId, (coding) => {
      coding.status = "error";
      coding.detail = "请先连接编程助手";
    });
    throw new Error("请先连接编程助手");
  }
  if (!text.trim()) throw new Error("先写一句要助手做的事");
  await patchCoding(canvasId, (coding) => {
    coding.status = "running";
    coding.detail = "助手正在处理";
    coding.pending = null;
  });
  void promptAssistant(canvasId, text).catch(() => undefined);
}

export async function promptAssistant(canvasId: string, text: string) {
  const live = sessions.get(canvasId);
  if (!live) {
    await patchCoding(canvasId, (coding) => {
      coding.status = "error";
      coding.detail = "请先连接编程助手";
    });
    throw new Error("请先连接编程助手");
  }
  live.diffs = [];
  live.assistantText = "";
  await patchCoding(canvasId, (coding) => {
    coding.status = "running";
    coding.detail = "助手正在处理";
    coding.pending = null;
    coding.messages.push({
      id: uid("msg"),
      role: "user",
      text,
      at: new Date().toISOString(),
    });
    coding.messages = coding.messages.slice(-40);
  });
  try {
    const canvas = (await mutate((data) => findCanvas(data, canvasId))) as ReturnType<typeof findCanvas>;
    const sessionId = canvas?.coding.sessionId;
    if (!sessionId) throw new Error("编程会话不存在");
    const result = await live.client.request("session/prompt", {
      sessionId,
      prompt: [{ type: "text", text }],
    });
    const stop = String(result.stopReason ?? "end_turn");
    await patchCoding(canvasId, (coding) => {
      coding.status = "ready";
      coding.pending = null;
      coding.detail = stop === "cancelled" ? "这一轮已取消" : "这一轮已结束";
      coding.messages.push({
        id: uid("msg"),
        role: "assistant",
        text: live.assistantText || (stop === "cancelled" ? "没有修改文件。" : "已完成。"),
        at: new Date().toISOString(),
        diffs: live.diffs,
      });
      coding.messages = coding.messages.slice(-40);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "编程助手没有完成这一轮";
    await patchCoding(canvasId, (coding) => {
      coding.status = "error";
      coding.pending = null;
      coding.detail = message;
      coding.messages.push({
        id: uid("msg"),
        role: "assistant",
        text: message,
        at: new Date().toISOString(),
        diffs: live.diffs,
      });
    });
    throw new Error(message);
  }
}

export async function decidePermission(canvasId: string, requestId: string, optionId: string | null) {
  const live = sessions.get(canvasId);
  if (!live?.waiter || live.waiter.requestId !== requestId) {
    throw new Error("没有等待确认的修改");
  }
  live.waiter.resolve(optionId);
  live.waiter = null;
}

export function detachAssistant(canvasId: string) {
  const live = sessions.get(canvasId);
  if (!live) return;
  live.waiter?.resolve(null);
  live.client.stop();
  sessions.delete(canvasId);
}
