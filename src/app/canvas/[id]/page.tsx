"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { CanvasBoard } from "@/components/canvas-board";
import { useWorkspace } from "@/components/workspace";

export default function CanvasPage() {
  const params = useParams<{ id: string }>();
  const { state, send } = useWorkspace();

  useEffect(() => {
    void send("/api/refresh", { method: "POST" }).catch(() => undefined);
  }, [params.id, send]);

  const canvas = state?.canvases.find((item) => item.id === params.id);
  if (!state) return null;
  if (!canvas) return <p className="text-sm text-muted-foreground">找不到这块画布。</p>;
  return <CanvasBoard canvas={canvas} />;
}
