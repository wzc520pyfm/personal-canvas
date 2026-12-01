"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { DiffView } from "@/components/diff-view";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";
import type { AssistantId, CodingState } from "@/lib/types";

export function CodingPanel({ canvasId, coding }: { canvasId: string; coding: CodingState }) {
  const { t } = useI18n();
  const { send, replaceCoding } = useWorkspace();
  const [cwd, setCwd] = useState(coding.cwd);
  const [assistant, setAssistant] = useState<AssistantId>(coding.assistant);
  const [text, setText] = useState("请在 notes.md 里加一行今天的重点，先让我确认");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCwd(coding.cwd);
    setAssistant(coding.assistant);
  }, [coding.cwd, coding.assistant]);

  useEffect(() => {
    if (!["connecting", "running", "needs_confirm"].includes(coding.status)) return;
    const timer = window.setInterval(async () => {
      const response = await fetch(`/api/coding?canvasId=${canvasId}`, { cache: "no-store" });
      if (!response.ok) return;
      const body = (await response.json()) as { coding?: CodingState };
      if (body.coding) replaceCoding(canvasId, body.coding);
    }, 700);
    return () => window.clearInterval(timer);
  }, [canvasId, coding.status, replaceCoding]);

  async function attach() {
    setBusy(true);
    try {
      await send("/api/coding", {
        method: "POST",
        body: JSON.stringify({ action: "attach", canvasId, assistant, cwd }),
      });
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    const prompt = text.trim();
    if (!prompt) return;
    setBusy(true);
    try {
      await send("/api/coding", {
        method: "POST",
        body: JSON.stringify({ action: "prompt", canvasId, text: prompt }),
      });
      setText("");
    } finally {
      setBusy(false);
    }
  }

  async function decide(optionId: string | null) {
    if (!coding.pending) return;
    await send("/api/coding", {
      method: "POST",
      body: JSON.stringify({
        action: "decide",
        canvasId,
        requestId: coding.pending.requestId,
        optionId,
      }),
    });
    const chosen = coding.pending.options.find((option) => option.optionId === optionId);
    toast(chosen?.kind.startsWith("allow") ? "已允许，助手会按差异写入" : "已拒绝，文件不会改");
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{statusLabel(coding)}</Badge>
        <span className="text-xs text-muted-foreground">{coding.detail}</span>
      </div>
      <div className="grid gap-2 md:grid-cols-[1fr_180px]">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("folder")}
          <Input value={cwd} onChange={(event) => setCwd(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          {t("assistant")}
          <select
            className="h-8 rounded-lg border bg-background px-2 text-sm text-foreground"
            value={assistant}
            onChange={(event) => setAssistant(event.target.value as AssistantId)}
          >
            <option value="mock">{t("useMock")}</option>
            <option value="claude">{t("useClaude")}</option>
            <option value="codex">{t("useCodex")}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void attach()}>
          {t("connectAssistant")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void send("/api/coding", {
              method: "POST",
              body: JSON.stringify({ action: "detach", canvasId }),
            })
          }
        >
          {t("disconnect")}
        </Button>
      </div>
      <div className="min-h-24 flex-1 space-y-2 overflow-auto rounded-lg border bg-background p-3">
        {coding.messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("useClaude")} / {t("useCodex")}，或先用{t("useMock")}走通确认和差异。
          </p>
        ) : (
          coding.messages.map((message) => (
            <div key={message.id} className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">{message.role === "user" ? "你" : "助手"}</p>
              <p className="text-sm whitespace-pre-wrap">{message.text}</p>
              {message.diffs ? <DiffView diffs={message.diffs} /> : null}
            </div>
          ))
        )}
      </div>
      {coding.pending ? (
        <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
          <p className="text-sm font-medium">{t("confirmWrite")}</p>
          <p className="text-sm">{coding.pending.title}</p>
          <DiffView diffs={coding.pending.diffs} />
          <div className="flex flex-wrap gap-2">
            {coding.pending.options.map((option) => (
              <Button
                key={option.optionId}
                type="button"
                variant={option.kind.startsWith("allow") ? "default" : "outline"}
                onClick={() => void decide(option.optionId)}
              >
                {option.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      <Textarea
        value={text}
        placeholder={t("askAssistant")}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="button" disabled={busy || coding.status === "needs_confirm"} onClick={() => void ask()}>
        {t("askAssistant")}
      </Button>
    </div>
  );
}

function statusLabel(coding: CodingState) {
  switch (coding.status) {
    case "ready":
      return "已连接";
    case "connecting":
      return "连接中";
    case "running":
      return "处理中";
    case "needs_confirm":
      return "等待确认";
    case "error":
      return "未连上";
    default:
      return "未连接";
  }
}
