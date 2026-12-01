"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";

export function ConnectionsView() {
  const { state, send } = useWorkspace();
  const { t } = useI18n();
  const params = useSearchParams();
  const [note, setNote] = useState("从画布追加的一条笔记");
  const [pendingTool, setPendingTool] = useState<{ id: string; tool: string } | null>(null);
  const [command, setCommand] = useState("");
  const [args, setArgs] = useState("");

  if (!state) return null;
  const notice = params.get("connected");
  const problem = params.get("error");

  async function upload(kind: string, file: File | undefined) {
    if (!file) return;
    const body = new FormData();
    body.set("kind", kind);
    body.set("file", file);
    await send("/api/uploads", { method: "POST", body });
  }

  return (
    <div className="pc-page flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("connections")}</h1>
        <p className="text-sm text-muted-foreground">{t("connectLead")}</p>
      </div>
      {notice ? <p className="rounded-lg border bg-card px-3 py-2 text-sm">已连接：{notice === "mail" ? "邮件" : "日历"}</p> : null}
      {problem ? <p className="rounded-lg border border-destructive/40 bg-card px-3 py-2 text-sm">{problem}</p> : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("demo")}</CardTitle>
          <CardDescription>不需要任何账号。日历、邮件、任务和「本周重点」这张表演示数据会按今天的日期生成。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {state.connectors
            .filter((connector) => connector.origin === "demo")
            .map((connector) => (
              <Badge key={connector.id} variant="secondary">
                {connector.label}
              </Badge>
            ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("upload")}</CardTitle>
          <CardDescription>日历用 .ics，表格、任务和邮件用 .csv。上传后可以在画布里选作来源。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <FileField label="日历 ICS" kind="ics" onUpload={upload} />
          <FileField label="表格 CSV" kind="spreadsheet" onUpload={upload} />
          <FileField label="任务 CSV" kind="tasks" onUpload={upload} />
          <FileField label="邮件 CSV" kind="mail" onUpload={upload} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("google")}</CardTitle>
          <CardDescription>
            只读，使用你自己的 Google 账号。需要先在本机配好登录客户端，没有配置时按钮不可用。步骤写在说明里。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button type="button" disabled={!state.googleConfigured} onClick={() => openGoogle("calendar")}>
            连接我的日历
          </Button>
          <Button type="button" variant="outline" disabled={!state.googleConfigured} onClick={() => openGoogle("mail")}>
            连接我的邮件
          </Button>
        </CardContent>
        <CardFooter>
          <p className="text-xs text-muted-foreground">
            {state.googleConfigured ? "已检测到你的客户端配置。" : "还没有填你自己的客户端编号和密钥，所以上面两个按钮停着。"}
          </p>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("mcp")}</CardTitle>
          <CardDescription>
            用本机上的一个小程序接入更多来源。演示笔记不需要账号。往外写入之前会先问你。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Button type="button" onClick={() => void send("/api/connectors", { method: "POST", body: JSON.stringify({ action: "demo-mcp" }) })}>
            连接演示笔记服务
          </Button>
          <div className="grid gap-2 md:grid-cols-2">
            <Input placeholder="可执行文件的绝对路径" value={command} onChange={(event) => setCommand(event.target.value)} />
            <Input placeholder="参数，用空格分开" value={args} onChange={(event) => setArgs(event.target.value)} />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void send("/api/connectors", {
                method: "POST",
                body: JSON.stringify({
                  action: "mcp-add",
                  label: "自定义来源",
                  command,
                  args: args.split(" ").filter(Boolean),
                }),
              })
            }
          >
            连接这个本地进程
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-3">
        {state.connectors
          .filter((connector) => connector.origin !== "demo")
          .map((connector) => (
            <Card key={connector.id}>
              <CardHeader>
                <CardTitle>{connector.label}</CardTitle>
                <CardDescription>
                  {connector.origin} · {connector.status} · {connector.detail}
                </CardDescription>
              </CardHeader>
              <CardFooter className="flex flex-wrap gap-2">
                {connector.tools?.includes("list_notes") ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      void send("/api/connectors", {
                        method: "POST",
                        body: JSON.stringify({ action: "mcp-call", id: connector.id, tool: "list_notes", confirmed: true }),
                      })
                    }
                  >
                    读取笔记
                  </Button>
                ) : null}
                {connector.tools?.includes("add_note") ? (
                  <Button type="button" variant="outline" onClick={() => setPendingTool({ id: connector.id, tool: "add_note" })}>
                    追加一条笔记
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void send(`/api/connectors?id=${connector.id}`, { method: "DELETE" })}
                >
                  断开
                </Button>
              </CardFooter>
            </Card>
          ))}
      </div>

      <Dialog open={Boolean(pendingTool)} onOpenChange={(open) => !open && setPendingTool(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认写入</DialogTitle>
            <DialogDescription>这会往本地笔记里追加内容。取消就不会写。</DialogDescription>
          </DialogHeader>
          <Input value={note} onChange={(event) => setNote(event.target.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingTool(null)}>
              取消
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!pendingTool) return;
                void send("/api/connectors", {
                  method: "POST",
                  body: JSON.stringify({
                    action: "mcp-call",
                    id: pendingTool.id,
                    tool: pendingTool.tool,
                    toolArgs: { text: note },
                    confirmed: true,
                  }),
                }).then(() => setPendingTool(null));
              }}
            >
              确认追加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function openGoogle(product: "calendar" | "mail") {
  window.location.href = `/api/connectors/google/start?product=${product}`;
}

function FileField({
  label,
  kind,
  onUpload,
}: {
  label: string;
  kind: string;
  onUpload: (kind: string, file: File | undefined) => Promise<void>;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm">
      {label}
      <input
        type="file"
        className="sr-only"
        accept={kind === "ics" ? ".ics,text/calendar" : ".csv,text/csv"}
        onChange={(event) => void onUpload(kind, event.target.files?.[0])}
      />
      <span className="inline-flex h-8 w-fit items-center rounded-lg border bg-background px-3 text-sm">
        选择文件
      </span>
    </label>
  );
}
