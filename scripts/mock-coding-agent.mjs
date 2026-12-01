#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const sessions = new Map();
let nextSession = 1;

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function request(method, params) {
  const id = `agent_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    send({ jsonrpc: "2.0", id, method, params });
  });
}

const pending = new Map();

function reply(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function fail(id, message, code = -32603) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function notify(sessionId, update) {
  send({
    jsonrpc: "2.0",
    method: "session/update",
    params: { sessionId, update },
  });
}

function wantsEdit(text) {
  return /修改|改一下|写入|追加|处理这个文件夹|加一行|edit|update|write/i.test(text);
}

function targetName(text) {
  const match = text.match(/([A-Za-z0-9._-]+\.(?:md|txt|json))/);
  return match ? match[1] : "notes.md";
}

async function runPrompt(session, text) {
  const sessionId = session.id;
  if (!wantsEdit(text)) {
    const names = fs.readdirSync(session.cwd).slice(0, 12);
    const listing = names.length ? names.join("、") : "（空文件夹）";
    const message = `我看过这个文件夹，没有改任何文件。里面有：${listing}。如果要改文件，直接说想加的内容，我会先给你看差异。`;
    notify(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: message },
    });
    return { stopReason: "end_turn" };
  }

  const base = path.resolve(session.cwd);
  const fileName = targetName(text);
  if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    notify(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "只处理这个文件夹里的单个文件名。" },
    });
    return { stopReason: "end_turn" };
  }
  const file = path.resolve(base, fileName);
  if (file !== base && !file.startsWith(`${base}${path.sep}`)) {
    notify(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "这个路径不在当前文件夹里，我没有改。" },
    });
    return { stopReason: "refusal" };
  }
  const oldText = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const stamp = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  const addition = `\n补充 ${stamp}：${text.trim()}\n`;
  const newText = `${oldText.replace(/\s*$/, "")}${addition}`;
  const toolCallId = `edit_${Date.now()}`;
  notify(sessionId, {
    sessionUpdate: "tool_call",
    toolCallId,
    title: `准备修改 ${fileName}`,
    kind: "edit",
    status: "pending",
    content: [{ type: "diff", path: file, oldText, newText }],
  });
  const permission = await request("session/request_permission", {
    sessionId,
    toolCall: {
      toolCallId,
      title: `修改 ${fileName}`,
      kind: "edit",
      status: "pending",
      content: [{ type: "diff", path: file, oldText, newText }],
    },
    options: [
      { optionId: "allow-once", name: "允许这一次", kind: "allow_once" },
      { optionId: "reject-once", name: "拒绝", kind: "reject_once" },
    ],
  });
  const outcome = permission?.outcome?.outcome;
  const optionId = permission?.outcome?.optionId;
  const allowed = outcome === "selected" && String(optionId).startsWith("allow");
  if (!allowed) {
    notify(sessionId, {
      sessionUpdate: "tool_call_update",
      toolCallId,
      status: "failed",
    });
    notify(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "你没有同意，文件保持原样。" },
    });
    return { stopReason: "cancelled" };
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, newText);
  notify(sessionId, {
    sessionUpdate: "tool_call_update",
    toolCallId,
    status: "completed",
    content: [{ type: "diff", path: file, oldText, newText }],
  });
  notify(sessionId, {
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: `已写入 ${fileName}。上面是确认过的差异。` },
  });
  return { stopReason: "end_turn" };
}

async function onMessage(message) {
  if (message.id !== undefined && message.result !== undefined) {
    pending.get(String(message.id))?.resolve(message.result);
    pending.delete(String(message.id));
    return;
  }
  if (message.id !== undefined && message.error) {
    pending.get(String(message.id))?.reject(new Error(message.error.message || "error"));
    pending.delete(String(message.id));
    return;
  }
  const { id, method, params = {} } = message;
  if (method === "initialize") {
    reply(id, {
      protocolVersion: 1,
      agentCapabilities: {
        loadSession: false,
        promptCapabilities: { image: false, audio: false, embeddedContext: false },
        mcpCapabilities: { http: false, sse: false },
      },
      agentInfo: { name: "canvas-local-assistant", title: "本地演示编程助手", version: "0.1.0" },
      authMethods: [],
    });
    return;
  }
  if (method === "session/new") {
    const sessionId = `sess_${nextSession}`;
    nextSession += 1;
    sessions.set(sessionId, { id: sessionId, cwd: params.cwd });
    reply(id, { sessionId });
    return;
  }
  if (method === "session/prompt") {
    const session = sessions.get(params.sessionId);
    if (!session) {
      fail(id, "会话不存在", -32002);
      return;
    }
    const text = (params.prompt || []).map((block) => block.text || "").join("\n");
    try {
      const result = await runPrompt(session, text);
      reply(id, result);
    } catch (error) {
      notify(session.id, {
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text: error instanceof Error ? error.message : "没有完成" },
      });
      reply(id, { stopReason: "error" });
    }
    return;
  }
  if (method === "session/cancel") return;
  if (id !== undefined) fail(id, `未知方法 ${method}`, -32601);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return;
  }
  void onMessage(message);
});
