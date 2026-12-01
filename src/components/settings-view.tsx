"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";
import type { AssistantId, PriorityKind } from "@/lib/types";

const KIND_LABEL = {
  role: "角色",
  "default-assistant": "默认编程助手",
  "today-priorities": "今天优先看什么",
  "canvas-layout": "记住的布局",
} as const;

const PRIORITIES: Array<{ id: PriorityKind; label: string }> = [
  { id: "calendar", label: "日程" },
  { id: "mail", label: "邮件" },
  { id: "tasks", label: "任务" },
  { id: "spreadsheet", label: "表格" },
];

export function SettingsView() {
  const { state, send } = useWorkspace();
  const { t } = useI18n();
  const [role, setRole] = useState("");
  const [assistant, setAssistant] = useState<AssistantId>("mock");
  const [priorities, setPriorities] = useState<PriorityKind[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!state) return;
    setRole(state.preferences.role);
    setAssistant(state.preferences.defaultAssistant);
    setPriorities(state.preferences.todayPriorities);
  }, [state]);

  if (!state) return null;

  function toggle(id: PriorityKind) {
    setPriorities((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  return (
    <div className="pc-page flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("memories")}</h1>
        <p className="text-sm text-muted-foreground">{t("settingsLead")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("language")}</CardTitle>
          <CardDescription>中文是现在的主语言，英文界面已经留好位置。</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            type="button"
            variant={state.preferences.locale === "zh" ? "default" : "outline"}
            onClick={() => void send("/api/memories", { method: "POST", body: JSON.stringify({ locale: "zh" }) })}
          >
            中文
          </Button>
          <Button
            type="button"
            variant={state.preferences.locale === "en" ? "default" : "outline"}
            onClick={() => void send("/api/memories", { method: "POST", body: JSON.stringify({ locale: "en" }) })}
          >
            English
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("role")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea value={role} onChange={(event) => setRole(event.target.value)} />
          <label className="flex flex-col gap-1 text-sm">
            {t("assistant")}
            <select
              className="h-9 rounded-lg border bg-background px-2"
              value={assistant}
              onChange={(event) => setAssistant(event.target.value as AssistantId)}
            >
              <option value="mock">{t("useMock")}</option>
              <option value="claude">{t("useClaude")}</option>
              <option value="codex">{t("useCodex")}</option>
            </select>
          </label>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm">{t("priorities")}</legend>
            {PRIORITIES.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={priorities.includes(item.id)}
                  onChange={() => toggle(item.id)}
                />
                {item.label}
              </label>
            ))}
          </fieldset>
        </CardContent>
        <CardFooter>
          <Button
            type="button"
            onClick={() =>
              void send("/api/memories", {
                method: "POST",
                body: JSON.stringify({ role, defaultAssistant: assistant, todayPriorities: priorities }),
              })
            }
          >
            {t("save")}
          </Button>
        </CardFooter>
      </Card>

      <div className="grid gap-3">
        {state.memories.map((memory) => (
          <Card key={memory.id}>
            <CardHeader>
              <CardTitle>{memory.title}</CardTitle>
              <CardDescription>
                {KIND_LABEL[memory.kind]}
                {memory.canvasId
                  ? ` · ${state.canvases.find((canvas) => canvas.id === memory.canvasId)?.name ?? ""}`
                  : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {editing === memory.id ? (
                <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} />
              ) : (
                <p className="text-sm whitespace-pre-wrap">{memory.body}</p>
              )}
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              {editing === memory.id ? (
                <>
                  <Button
                    type="button"
                    onClick={() =>
                      void send(`/api/memories/${memory.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ body: draft }),
                      }).then(() => setEditing(null))
                    }
                  >
                    {t("save")}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    {t("cancel")}
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(memory.id);
                    setDraft(memory.body);
                  }}
                >
                  查看 / 编辑
                </Button>
              )}
              {memory.kind === "canvas-layout" ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void send(`/api/memories/${memory.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ restore: true }),
                    })
                  }
                >
                  {t("restore")}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="destructive"
                onClick={() => void send(`/api/memories/${memory.id}`, { method: "DELETE" })}
              >
                {t("delete")}
              </Button>
            </CardFooter>
          </Card>
        ))}
        {state.memories.length === 0 ? <p className="text-sm text-muted-foreground">还没有记住的内容。</p> : null}
      </div>
    </div>
  );
}
