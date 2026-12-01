#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const file = process.env.MCP_NOTES_FILE || path.join(process.cwd(), "data", "mcp-notes.json");

function readNotes() {
  if (!fs.existsSync(file)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeNotes(notes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(notes, null, 2));
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function result(id, value) {
  send({ jsonrpc: "2.0", id, result: value });
}

const tools = [
  {
    name: "list_notes",
    description: "列出本地笔记",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_note",
    description: "追加一条本地笔记",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
    },
  },
];

function onMessage(message) {
  const { id, method, params = {} } = message;
  if (method === "initialize") {
    result(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "personal-canvas-demo-notes", version: "0.1.0" },
    });
    return;
  }
  if (method === "notifications/initialized") return;
  if (method === "tools/list") {
    result(id, { tools });
    return;
  }
  if (method === "tools/call") {
    const name = params.name;
    const args = params.arguments ?? {};
    if (name === "list_notes") {
      const notes = readNotes();
      result(id, {
        content: [{ type: "text", text: JSON.stringify(notes) }],
      });
      return;
    }
    if (name === "add_note") {
      const text = String(args.text || "").trim();
      if (!text) {
        send({ jsonrpc: "2.0", id, error: { code: -32602, message: "缺少 text" } });
        return;
      }
      const notes = readNotes();
      notes.push({ id: `note_${Date.now()}`, text });
      writeNotes(notes);
      result(id, { content: [{ type: "text", text: "已追加" }] });
      return;
    }
    send({ jsonrpc: "2.0", id, error: { code: -32602, message: "没有这个工具" } });
    return;
  }
  if (id !== undefined) {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `未知方法 ${method}` } });
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    onMessage(JSON.parse(trimmed));
  } catch {
    /* ignore malformed lines */
  }
});
