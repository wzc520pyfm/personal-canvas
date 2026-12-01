import { diffLines } from "diff";
import type { DiffLine, FileDiff } from "@/lib/types";

export function buildFileDiff(path: string, oldText: string, newText: string): FileDiff {
  const parts = diffLines(oldText, newText);
  const lines: DiffLine[] = [];
  for (const part of parts) {
    const kind = part.added ? "add" : part.removed ? "del" : "ctx";
    const chunks = part.value.split("\n");
    if (chunks[chunks.length - 1] === "") chunks.pop();
    for (const text of chunks) {
      if (kind === "ctx" && lines.filter((line) => line.kind === "ctx").length > 80) continue;
      lines.push({ kind, text });
      if (lines.length >= 240) return { path, oldText, newText, lines };
    }
  }
  return { path, oldText, newText, lines };
}
