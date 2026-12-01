"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";

export function Library() {
  const { state, send } = useWorkspace();
  const { t } = useI18n();
  const [renameId, setRenameId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const canvases = state?.canvases ?? [];

  if (!state) return null;
  if (canvases.length === 0) {
    return (
      <Empty className="border bg-card">
        <EmptyHeader>
          <EmptyTitle>{t("emptyCanvases")}</EmptyTitle>
          <EmptyDescription>{t("emptyCanvasesBody")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="pc-page flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("canvases")}</h1>
        <p className="text-sm text-muted-foreground">打开一块，日程和编程会停在你上次留下的位置。</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {canvases.map((canvas) => (
          <Card key={canvas.id}>
            <CardHeader>
              <CardTitle>{canvas.name}</CardTitle>
              <CardDescription>
                {canvas.widgets.length} 块 · {canvas.coding.assistant === "mock" ? "本地演示助手" : canvas.coding.assistant === "claude" ? "Claude" : "Codex"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {canvas.widgets.map((widget) => widget.title).join("、")}
              </p>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button render={<Link href={`/canvas/${canvas.id}`} />} nativeButton={false}>
                {t("open")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void send(`/api/canvases/${canvas.id}/duplicate`, { method: "POST" })}
              >
                {t("duplicate")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRenameId(canvas.id);
                  setName(canvas.name);
                }}
              >
                {t("rename")}
              </Button>
              <Button type="button" variant="destructive" onClick={() => setDeleteId(canvas.id)}>
                {t("delete")}
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(renameId)} onOpenChange={(open) => !open && setRenameId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("rename")}</DialogTitle>
            <DialogDescription>只改名字，布局还在。</DialogDescription>
          </DialogHeader>
          <Input value={name} onChange={(event) => setName(event.target.value)} />
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                if (!renameId) return;
                void send(`/api/canvases/${renameId}`, {
                  method: "PATCH",
                  body: JSON.stringify({ name }),
                }).then(() => setRenameId(null));
              }}
            >
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteId)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("delete")}</DialogTitle>
            <DialogDescription>{t("confirmDelete")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteId(null)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!deleteId) return;
                void send(`/api/canvases/${deleteId}`, { method: "DELETE" }).then(() => setDeleteId(null));
              }}
            >
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
