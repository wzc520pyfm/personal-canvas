import type { ChildProcess } from "node:child_process";

type Json = Record<string, unknown>;

type Pending = {
  resolve: (value: Json) => void;
  reject: (error: Error) => void;
};

export type AcpIncoming = {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: Json;
  result?: Json;
  error?: { code?: number; message?: string };
};

export class AcpClient {
  private nextId = 1;
  private buffer = "";
  private pending = new Map<number, Pending>();
  private closed = false;

  constructor(
    private readonly proc: ChildProcess,
    private readonly onRequest: (message: AcpIncoming) => Promise<Json>,
    private readonly onNotification: (message: AcpIncoming) => void,
  ) {
    this.proc.stdout?.setEncoding("utf8");
    this.proc.stdout?.on("data", (chunk: string) => this.push(chunk));
    this.proc.on("exit", () => {
      this.closed = true;
      for (const waiter of this.pending.values()) {
        waiter.reject(new Error("编程助手进程已结束"));
      }
      this.pending.clear();
    });
  }

  private push(chunk: string) {
    this.buffer += chunk;
    let index = this.buffer.indexOf("\n");
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (line) {
        let message: AcpIncoming;
        try {
          message = JSON.parse(line) as AcpIncoming;
        } catch {
          index = this.buffer.indexOf("\n");
          continue;
        }
        this.dispatch(message);
      }
      index = this.buffer.indexOf("\n");
    }
  }

  private dispatch(message: AcpIncoming) {
    if (message.method && message.id !== undefined && message.id !== null) {
      void this.onRequest(message)
        .then((result) => this.send({ jsonrpc: "2.0", id: message.id, result }))
        .catch((error: Error) =>
          this.send({
            jsonrpc: "2.0",
            id: message.id,
            error: { code: -32603, message: error.message },
          }),
        );
      return;
    }
    if (message.id !== undefined && message.id !== null && (message.result !== undefined || message.error)) {
      const waiter = this.pending.get(Number(message.id));
      if (!waiter) return;
      this.pending.delete(Number(message.id));
      if (message.error) waiter.reject(new Error(message.error.message || "编程助手返回错误"));
      else waiter.resolve(message.result ?? {});
      return;
    }
    if (message.method) this.onNotification(message);
  }

  send(message: Json) {
    if (this.closed || !this.proc.stdin || this.proc.stdin.destroyed) return;
    this.proc.stdin.write(`${JSON.stringify(message)}\n`);
  }

  request(method: string, params: Json) {
    if (this.closed) return Promise.reject(new Error("编程助手未连接"));
    const id = this.nextId;
    this.nextId += 1;
    const promise = new Promise<Json>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    this.send({ jsonrpc: "2.0", id, method, params });
    return promise;
  }

  notify(method: string, params: Json) {
    this.send({ jsonrpc: "2.0", method, params });
  }

  stop() {
    this.closed = true;
    this.proc.kill();
  }
}
