import type { FileDiff } from "@/lib/types";

export function DiffView({ diffs }: { diffs: FileDiff[] }) {
  if (diffs.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {diffs.map((diff) => (
        <div key={diff.path} className="overflow-hidden rounded-lg border bg-background">
          <p className="border-b px-3 py-2 font-mono text-xs">{diff.path}</p>
          <pre className="max-h-72 overflow-auto p-3 text-xs leading-5">
            {diff.lines.map((line, index) => (
              <div
                key={`${diff.path}-${index}`}
                className={
                  line.kind === "add"
                    ? "pc-diff-add"
                    : line.kind === "del"
                      ? "pc-diff-del"
                      : "pc-diff-ctx"
                }
              >
                {line.kind === "add" ? "+ " : line.kind === "del" ? "- " : "  "}
                {line.text}
              </div>
            ))}
          </pre>
        </div>
      ))}
    </div>
  );
}
