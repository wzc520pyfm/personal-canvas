import { spawn } from "node:child_process";
import path from "node:path";

type Rpc = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { message?: string };
};

export async function withMcp<T>(
  command: string,
  args: string[],
  run: (call: (method: string, params?: Record<string, unknown>) => Promise<unknown>) => Promise<T>,
) {
  const proc = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
  let buffer = "";
  let nextId = 1;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let stderr = "";
  proc.stderr?.setEncoding("utf8");
  proc.stderr?.on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-1000);
  });
  proc.stdout?.setEncoding("utf8");
  proc.stdout?.on("data", (chunk: string) => {
    buffer += chunk;
    let index = buffer.indexOf("\n");
    while (index >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) {
        const message = JSON.parse(line) as Rpc;
        if (message.id !== undefined && pending.has(message.id)) {
          const waiter = pending.get(message.id);
          pending.delete(message.id);
          if (message.error) waiter?.reject(new Error(message.error.message || "MCP 调用失败"));
          else waiter?.resolve(message.result);
        }
      }
      index = buffer.indexOf("\n");
    }
  });

  const call = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<unknown>((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      proc.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });

  const notify = (method: string, params: Record<string, unknown> = {}) => {
    proc.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  };

  try {
    await call("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "personal-canvas", version: "0.1.0" },
    });
    notify("notifications/initialized");
    return await run(call);
  } catch (error) {
    const message = error instanceof Error ? error.message : "MCP 连接失败";
    throw new Error(stderr.trim() ? `${message} ${stderr.trim()}` : message);
  } finally {
    proc.kill();
  }
}

export function demoMcpCommand() {
  return {
    command: process.execPath,
    args: [path.join(process.cwd(), "scripts/demo-mcp-server.mjs")],
  };
}

export function textFromTool(result: unknown) {
  if (!result || typeof result !== "object") return "";
  const content = (result as { content?: Array<{ text?: string }> }).content;
  if (!Array.isArray(content)) return "";
  return content.map((item) => item.text || "").join("\n");
}
