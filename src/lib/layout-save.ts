import type { Memory } from "@/lib/types";

/** Note stored the first time a canvas layout is remembered. Later saves keep the existing note. */
export const LAYOUT_MEMORY_NOTE = "从画布上记住的布局。";

export type LayoutSaveChoice = {
  mode: "create" | "update";
  labelKey: "remember" | "updateLayout";
  toastKey: "remembered" | "layoutUpdated";
  hintKey: "rememberHint" | "updateLayoutHint";
  note?: string;
};

export function canvasIdFromPath(pathname: string) {
  const match = /^\/canvas\/([^/]+)/.exec(pathname);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * One layout memory per canvas. A later save updates that memory
 * instead of adding another copy.
 */
export function layoutSaveChoice(
  memories: Pick<Memory, "kind" | "canvasId">[],
  canvasId: string,
): LayoutSaveChoice {
  const existing = memories.find(
    (memory) => memory.kind === "canvas-layout" && memory.canvasId === canvasId,
  );
  if (existing) {
    return {
      mode: "update",
      labelKey: "updateLayout",
      toastKey: "layoutUpdated",
      hintKey: "updateLayoutHint",
    };
  }
  return {
    mode: "create",
    labelKey: "remember",
    toastKey: "remembered",
    hintKey: "rememberHint",
    note: LAYOUT_MEMORY_NOTE,
  };
}
