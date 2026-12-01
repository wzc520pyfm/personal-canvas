"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ListChecks, Minus, Plus, Sheet, SquareTerminal, StickyNote, Table2 } from "lucide-react";
import { GridLayout, useContainerWidth, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { A2uiView } from "@/components/a2ui-view";
import { CodingPanel } from "@/components/coding-panel";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";
import {
  CANVAS_GRID,
  armTool,
  canvasCompactor,
  narrowLayout,
  pointerGesture,
  placeWithoutOverlap,
  previewRect,
  resolvePlacement,
  setLayoutPacking,
  spanForGrid,
} from "@/lib/placement";
import type { PublicCanvas, WidgetKind, WidgetSpec, WidgetView } from "@/lib/types";

const KIND_LABEL: Record<WidgetKind, string> = {
  calendar: "日程",
  mail: "邮件",
  tasks: "任务",
  spreadsheet: "表格",
  checklist: "清单",
  report: "简报",
  "agent-work": "排布",
  coding: "编程",
  notes: "笔记",
};

type DockTool = { kind: WidgetKind; title: string; w: number; h: number; icon: typeof CalendarDays };

type PreviewBox = { left: number; top: number; width: number; height: number };

type Pointer = { clientX: number; clientY: number };

type RailGesture = {
  tool: DockTool;
  pointerId: number;
  startX: number;
  startY: number;
  dragging: boolean;
  target: HTMLButtonElement;
};

const DOCK: DockTool[] = [
  { kind: "calendar", title: "日程", w: 6, h: 10, icon: CalendarDays },
  { kind: "spreadsheet", title: "表格", w: 6, h: 10, icon: Table2 },
  { kind: "tasks", title: "任务", w: 4, h: 8, icon: ListChecks },
  { kind: "checklist", title: "今日清单", w: 4, h: 9, icon: ListChecks },
  { kind: "report", title: "今日简报", w: 7, h: 9, icon: Sheet },
  { kind: "notes", title: "笔记", w: 4, h: 8, icon: StickyNote },
  { kind: "coding", title: "编程", w: 12, h: 12, icon: SquareTerminal },
];

function toSpec(widget: WidgetView): WidgetSpec {
  return {
    id: widget.id,
    kind: widget.kind,
    title: widget.title,
    sourceId: widget.sourceId,
    partOfDay: widget.partOfDay,
    dayWindow: widget.dayWindow,
    note: widget.note,
  };
}

export function CanvasBoard({ canvas }: { canvas: PublicCanvas }) {
  const { t } = useI18n();
  const { state, send } = useWorkspace();
  const { width, containerRef, mounted } = useContainerWidth();
  const [prompt, setPrompt] = useState("把今天下午的日程和这张表放在一起");
  const [arranging, setArranging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offer, setOffer] = useState<null | "drag" | "apply">(null);
  const [armed, setArmed] = useState<DockTool | null>(null);
  const [dragItem, setDragItem] = useState<DockTool | null>(null);
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const [preview, setPreview] = useState<PreviewBox | null>(null);
  const resolving = useRef(false);
  const placing = useRef(false);
  const fromPointer = useRef(false);
  const ignorePointerUp = useRef(false);
  const railGesture = useRef<RailGesture | null>(null);
  const gridFrameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef(canvas);
  const zoomRef = useRef(zoom);
  const colsRef = useRef(1);
  const widthRef = useRef(width);
  const armedRef = useRef(armed);
  canvasRef.current = canvas;
  zoomRef.current = zoom;
  widthRef.current = width;
  armedRef.current = armed;
  const proposal = state?.proposals.find((item) => item.canvasId === canvas.id);
  const cols = width < 860 ? 1 : 12;
  colsRef.current = cols;
  const widgets = useMemo(() => {
    return [...canvas.widgets].sort((left, right) => {
      const leftBox = canvas.layout.find((item) => item.i === left.id);
      const rightBox = canvas.layout.find((item) => item.i === right.id);
      return (leftBox?.y ?? 0) - (rightBox?.y ?? 0) || (leftBox?.x ?? 0) - (rightBox?.x ?? 0);
    });
  }, [canvas.layout, canvas.widgets]);
  const layout = useMemo(() => {
    if (cols === 1) {
      return narrowLayout(
        widgets.map((widget) => {
          const box = canvas.layout.find((item) => item.i === widget.id);
          return {
            i: widget.id,
            x: 0,
            y: box?.y ?? 0,
            w: 1,
            h: box?.h ?? 8,
            minW: 1,
            minH: box?.minH ?? 4,
          };
        }),
      );
    }
    return canvas.layout;
  }, [canvas.layout, cols, widgets]);

  async function persistLayout(next: Layout) {
    if (cols === 1) return;
    const normalized = next.map((item) => ({
      i: item.i,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      minW: item.minW,
      minH: item.minH,
    }));
    if (JSON.stringify(normalized) === JSON.stringify(canvas.layout)) return;
    setOffer("drag");
    await send(`/api/canvases/${canvas.id}`, {
      method: "PATCH",
      body: JSON.stringify({ layout: normalized }),
    });
  }

  async function remember() {
    await send(`/api/canvases/${canvas.id}/remember`, {
      method: "POST",
      body: JSON.stringify({ note: "从画布上记住的布局。" }),
    });
    setOffer(null);
    toast.success(t("remembered"));
  }

  async function arrange() {
    setArranging(true);
    try {
      await send("/api/agent/propose", {
        method: "POST",
        body: JSON.stringify({ canvasId: canvas.id, prompt }),
      });
    } finally {
      setArranging(false);
    }
  }

  async function onSurfaceAction(action: { name?: string; context?: Record<string, unknown> }) {
    if (action.name === "toggle_check" && typeof action.context?.itemId === "string") {
      await send("/api/checks", {
        method: "POST",
        body: JSON.stringify({ itemId: action.context.itemId }),
      });
      return;
    }
    if (action.name === "apply_layout" || action.name === "dismiss_layout") {
      const proposalId = String(action.context?.proposalId || proposal?.id || "");
      if (!proposalId) return;
      resolving.current = true;
      await send("/api/agent/resolve", {
        method: "POST",
        body: JSON.stringify({
          proposalId,
          decision: action.name === "apply_layout" ? "apply" : "dismiss",
        }),
      });
      if (action.name === "apply_layout") setOffer("apply");
    }
  }

  function clearPlacement() {
    const gesture = railGesture.current;
    railGesture.current = null;
    setArmed(null);
    setDragItem(null);
    setPreview(null);
    setPointer(null);
    if (gesture && gesture.target.hasPointerCapture(gesture.pointerId)) {
      gesture.target.releasePointerCapture(gesture.pointerId);
    }
  }

  function showPreview(clientX: number, clientY: number, tool: DockTool) {
    const frame = gridFrameRef.current;
    const gridWidth = widthRef.current;
    if (!frame || gridWidth <= 0) {
      setPreview(null);
      return null;
    }
    const bounds = frame.getBoundingClientRect();
    const measuredZoom = bounds.width > 0 ? bounds.width / gridWidth : zoomRef.current;
    const metrics = {
      gridWidth,
      cols: colsRef.current,
      rowHeight: CANVAS_GRID.rowHeight,
      margin: CANVAS_GRID.margin,
      padding: CANVAS_GRID.padding,
      zoom: measuredZoom > 0 ? measuredZoom : 1,
    };
    const placed = resolvePlacement(clientX, clientY, bounds, metrics, tool, canvasRef.current.layout);
    lastCellRef.current = placed;
    setPreview(placed ? previewRect(metrics, placed) : null);
    return placed;
  }

  const showPreviewRef = useRef(showPreview);
  const clearPlacementRef = useRef(clearPlacement);
  const dragItemRef = useRef(dragItem);
  const interactionEpoch = useRef(0);
  const queuedPlace = useRef<{ tool: DockTool; at: { x: number; y: number; w: number; h: number } } | null>(null);
  const lastCellRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const confirmArmedRef = useRef<() => void>(() => undefined);
  showPreviewRef.current = showPreview;
  clearPlacementRef.current = clearPlacement;
  dragItemRef.current = dragItem;

  function codingTaken(tool: DockTool) {
    return tool.kind === "coding" && canvasRef.current.widgets.some((widget) => widget.kind === "coding");
  }

  async function placeWidget(tool: DockTool, at: { x: number; y: number; w: number; h: number }) {
    interactionEpoch.current += 1;
    if (codingTaken(tool)) {
      toast.message(t("codingExists"));
      setArmed(null);
      setPreview(null);
      setPointer(null);
      return;
    }
    if (placing.current) {
      queuedPlace.current = { tool, at };
      return;
    }
    placing.current = true;
    const epoch = interactionEpoch.current;
    const current = canvasRef.current;
    const id = `w_${tool.kind}_${Math.random().toString(36).slice(2, 8)}`;
    const box = placeWithoutOverlap(current.layout, {
      i: id,
      x: at.x,
      y: at.y,
      w: at.w,
      h: at.h,
      minW: colsRef.current <= 1 ? 1 : 3,
      minH: 4,
    });
    const spec: WidgetSpec = {
      id,
      kind: tool.kind,
      title: tool.title,
      sourceId: "all",
      partOfDay: "all",
      dayWindow: "today",
      note: tool.kind === "agent-work" ? "手动加上的记录。" : "",
    };
    try {
      await send(`/api/canvases/${current.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          widgets: [...current.widgets.map(toSpec), spec],
          layout: [...current.layout, box],
        }),
      });
    } finally {
      placing.current = false;
      const next = queuedPlace.current;
      queuedPlace.current = null;
      if (next) {
        void placeWidget(next.tool, next.at);
        return;
      }
      if (interactionEpoch.current === epoch) {
        setArmed(null);
        setDragItem(null);
        setPreview(null);
        setPointer(null);
        lastCellRef.current = null;
      }
    }
  }

  function placeAtEnd(tool: DockTool) {
    const y = canvasRef.current.layout.reduce((max, item) => Math.max(max, item.y + item.h), 0);
    const span = spanForGrid(tool, colsRef.current);
    void placeWidget(tool, { x: 0, y, w: span.w, h: span.h });
  }

  function confirmArmed() {
    const tool = armedRef.current;
    if (!tool) return;
    const cell = lastCellRef.current;
    if (cell) void placeWidget(tool, cell);
    else placeAtEnd(tool);
  }
  confirmArmedRef.current = confirmArmed;

  useEffect(() => {
    setOffer(null);
    setArmed(null);
    setDragItem(null);
    setPreview(null);
    setPointer(null);
    railGesture.current = null;
  }, [canvas.id]);

  useEffect(() => {
    const stop = (event: Event) => {
      if (ignorePointerUp.current) {
        ignorePointerUp.current = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.type === "click" && fromPointer.current) {
        fromPointer.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing = target instanceof HTMLElement && Boolean(target.closest("input, textarea, select"));
      if (event.key === "Enter" && armedRef.current && !typing) {
        event.preventDefault();
        confirmArmedRef.current();
        return;
      }
      if (event.key !== "Escape") return;
      if (!armedRef.current && !dragItemRef.current && !railGesture.current) return;
      if (railGesture.current) ignorePointerUp.current = true;
      clearPlacementRef.current();
    };
    const onMove = (event: PointerEvent) => {
      const tool = armedRef.current;
      if (!tool || railGesture.current?.dragging) return;
      setPointer({ clientX: event.clientX, clientY: event.clientY });
      showPreviewRef.current(event.clientX, event.clientY, tool);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop, true);
    window.addEventListener("click", stop, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop, true);
      window.removeEventListener("click", stop, true);
    };
  }, []);

  function onToolPointerDown(tool: DockTool, event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    ignorePointerUp.current = false;
    interactionEpoch.current += 1;
    fromPointer.current = true;
    railGesture.current = {
      tool,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
      target: event.currentTarget,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onToolPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const gesture = railGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (pointerGesture(distance) === "click") return;
    if (!gesture.dragging) {
      gesture.dragging = true;
      setArmed(null);
      setDragItem(gesture.tool);
    }
    setPointer({ clientX: event.clientX, clientY: event.clientY });
    showPreviewRef.current(event.clientX, event.clientY, gesture.tool);
  }

  function onToolPointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    const gesture = railGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    railGesture.current = null;
    if (gesture.target.hasPointerCapture(event.pointerId)) {
      gesture.target.releasePointerCapture(event.pointerId);
    }
    if (ignorePointerUp.current) return;
    if (gesture.dragging) {
      const placed = showPreviewRef.current(event.clientX, event.clientY, gesture.tool);
      setDragItem(null);
      if (!placed) {
        setPreview(null);
        setPointer(null);
        return;
      }
      void placeWidget(gesture.tool, placed);
      return;
    }
    if (codingTaken(gesture.tool)) {
      toast.message(t("codingExists"));
      return;
    }
    interactionEpoch.current += 1;
    const next = armTool(armedRef.current, gesture.tool);
    setArmed(next);
    setPointer(next ? { clientX: event.clientX, clientY: event.clientY } : null);
    if (!next) setPreview(null);
    else showPreviewRef.current(event.clientX, event.clientY, next);
  }

  function onToolClick(tool: DockTool) {
    if (fromPointer.current) {
      fromPointer.current = false;
      return;
    }
    if (codingTaken(tool)) {
      toast.message(t("codingExists"));
      return;
    }
    placeAtEnd(tool);
  }

  function onCanvasClick(event: React.MouseEvent<HTMLDivElement>) {
    const tool = armedRef.current;
    if (!tool || ignorePointerUp.current) return;
    const placed = showPreviewRef.current(event.clientX, event.clientY, tool);
    if (!placed) return;
    void placeWidget(tool, placed);
  }

  async function retarget(widget: WidgetView, sourceId: string) {
    await send(`/api/canvases/${canvas.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        widgets: canvas.widgets.map(toSpec).map((spec) =>
          spec.id === widget.id ? { ...spec, sourceId } : spec,
        ),
      }),
    });
  }

  const examples = [
    "把今天下午的日程和这张表放在一起",
    "生成今天的清单和日报",
    "把编程面板放在底部",
  ];

  const span = canvas.layout.reduce(
    (box, item) => ({
      w: Math.max(box.w, item.x + item.w),
      h: Math.max(box.h, item.y + item.h),
    }),
    { w: 12, h: 8 },
  );

  return (
    <div className={`pc-board${armed ? " is-placing" : ""}${dragItem ? " is-dragging" : ""}`}>
      {offer ? (
        <div className="pc-offer-row">
          <div className="pc-offer glass" role="status">
            <p>
              {offer === "apply"
                ? "排布已经应用到这块画布。要不要记住这个布局？"
                : t("offer")}
            </p>
            <div className="pc-offer-actions">
              <Button type="button" size="sm" variant="outline" onClick={() => setOffer(null)}>
                {t("dismiss")}
              </Button>
              <Button type="button" size="sm" onClick={() => void remember()}>
                {t("remember")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <aside className="pc-dock glass" aria-label={t("addBlock")}>
        {DOCK.map((item) => {
          const picked = armed?.kind === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              data-tool={item.kind}
              title={picked ? `${item.title} · ${t("cancelPlace")}` : item.title}
              aria-label={item.title}
              aria-pressed={picked}
              className={picked ? "is-armed" : undefined}
              onPointerDown={(event) => onToolPointerDown(item, event)}
              onPointerMove={onToolPointerMove}
              onPointerUp={onToolPointerUp}
              onPointerCancel={() => {
                ignorePointerUp.current = false;
                clearPlacement();
              }}
              onClick={() => onToolClick(item)}
            >
              <item.icon size={16} strokeWidth={1.8} />
            </button>
          );
        })}
      </aside>

      {pointer && (armed || dragItem) ? (
        <div
          className="pc-place-ghost glass"
          style={{
            left: pointer.clientX,
            top: pointer.clientY,
            transform: pointer.clientY < 92 ? "translate(-50%, 16px)" : undefined,
          }}
          role="status"
        >
          <strong>{(dragItem ?? armed)?.title}</strong>
          <span>{dragItem ? t("dragHint") : t("placeHint")}</span>
        </div>
      ) : null}

      <Dialog
        open={Boolean(proposal)}
        onOpenChange={(open) => {
          if (open || !proposal || resolving.current) {
            resolving.current = false;
            return;
          }
          void onSurfaceAction({ name: "dismiss_layout", context: { proposalId: proposal.id } });
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>建议的排布（尚未应用）</DialogTitle>
            <DialogDescription>确认之后画布才会移动。</DialogDescription>
          </DialogHeader>
          {proposal ? (
            <A2uiView messages={proposal.messages} onAction={(action) => void onSurfaceAction(action)} />
          ) : null}
        </DialogContent>
      </Dialog>

      <div className="pc-board-scroll" ref={containerRef}>
        {mounted ? (
          <div className="pc-grid-frame" ref={gridFrameRef} style={{ zoom }}>
          <GridLayout
            width={width}
            layout={layout}
            compactor={canvasCompactor}
            gridConfig={{
              cols,
              rowHeight: CANVAS_GRID.rowHeight,
              margin: CANVAS_GRID.margin,
              containerPadding: CANVAS_GRID.padding,
              maxRows: Number.POSITIVE_INFINITY,
            }}
            dragConfig={{
              enabled: cols > 1,
              handle: ".canvas-drag",
              cancel: "button, a, input, textarea, select",
              threshold: 4,
            }}
            resizeConfig={{ enabled: cols > 1, handles: ["se"] }}
            onDragStart={() => setLayoutPacking(true)}
            onDragStop={(next) => {
              setLayoutPacking(false);
              void persistLayout(next);
            }}
            onResizeStart={() => setLayoutPacking(true)}
            onResizeStop={(next) => {
              setLayoutPacking(false);
              void persistLayout(next);
            }}
          >
            {widgets.map((widget) => (
              <div key={widget.id}>
                <article className="pc-node" data-kind={widget.kind}>
                  <header className="pc-node-head canvas-drag">
                    <span className="pc-node-dot" />
                    <h2>{widget.title}</h2>
                    {state && widget.kind !== "coding" && widget.kind !== "agent-work" ? (
                      <select
                        className="h-6 max-w-24 rounded-md border px-1 text-[11px]"
                        value={widget.sourceId}
                        aria-label={t("sources")}
                        onChange={(event) => void retarget(widget, event.target.value)}
                      >
                        <option value="all">全部来源</option>
                        {state.connectors
                          .filter((connector) => sourceMatches(widget.kind, connector.kind))
                          .map((connector) => (
                            <option key={connector.id} value={connector.id}>
                              {connector.label}
                            </option>
                          ))}
                      </select>
                    ) : null}
                    <span className="pc-node-kind">{KIND_LABEL[widget.kind]}</span>
                  </header>
                  <div className="pc-node-body">
                    {widget.kind === "coding" ? (
                      <CodingPanel canvasId={canvas.id} coding={canvas.coding} />
                    ) : widget.table ? (
                      <SheetTable name={widget.table.name} columns={widget.table.columns} rows={widget.table.rows} />
                    ) : (
                      <A2uiView
                        messages={widget.messages}
                        onAction={(action) => void onSurfaceAction(action)}
                      />
                    )}
                  </div>
                </article>
              </div>
            ))}
          </GridLayout>
          {preview ? (
            <div
              className="pc-drop-preview"
              style={{ left: preview.left, top: preview.top, width: preview.width, height: preview.height }}
            />
          ) : null}
          {armed ? (
            <div
              className="pc-place-layer"
              tabIndex={0}
              role="button"
              aria-label={t("placeHint")}
              onClick={onCanvasClick}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                confirmArmed();
              }}
            />
          ) : null}
          </div>
        ) : (
          <div className="h-40" />
        )}
      </div>

      <div className="pc-zoom">
        <div className="pc-minimap glass" aria-hidden="true">
          {canvas.layout.map((item) => (
            <i
              key={item.i}
              style={{
                left: `${(item.x / span.w) * 100}%`,
                top: `${(item.y / span.h) * 100}%`,
                width: `${(item.w / span.w) * 100}%`,
                height: `${(item.h / span.h) * 100}%`,
              }}
            />
          ))}
        </div>
        <div className="pc-zoom-pills glass">
          <button type="button" aria-label="缩小" onClick={() => setZoom((value) => Math.max(0.7, Number((value - 0.1).toFixed(2))))}>
            <Minus size={12} />
          </button>
          <button type="button" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="放大" onClick={() => setZoom((value) => Math.min(1.4, Number((value + 0.1).toFixed(2))))}>
            <Plus size={12} />
          </button>
        </div>
      </div>

      <form
        className="pc-composer glass"
        onSubmit={(event) => {
          event.preventDefault();
          void arrange();
        }}
      >
        <div className="pc-chips">
          {examples.map((example, index) => (
            <button
              key={example}
              type="button"
              className="pc-chip"
              style={{ ["--tint" as string]: ["#5fd2c2", "#e8b84a", "#7cbff0"][index] }}
              onClick={() => setPrompt(example)}
            >
              {example}
            </button>
          ))}
          <button type="button" className="pc-chip" style={{ ["--tint" as string]: "#4fc08d" }} onClick={() => void send("/api/refresh", { method: "POST" })}>
            {t("refresh")}
          </button>
          <button type="button" className="pc-chip" style={{ ["--tint" as string]: "#e8b84a" }} onClick={() => void remember()}>
            {t("remember")}
          </button>
        </div>
        <div className="pc-composer-row">
          <input
            value={prompt}
            placeholder={t("agentPlaceholder")}
            onChange={(event) => setPrompt(event.target.value)}
          />
          <Button type="submit" disabled={arranging}>
            {arranging ? t("arranging") : t("arrange")}
          </Button>
        </div>
      </form>
    </div>
  );
}

function SheetTable({
  name,
  columns,
  rows,
}: {
  name: string;
  columns: string[];
  rows: string[][];
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">{name}</p>
      <div className="overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} className="border-b px-2 py-1 font-medium whitespace-nowrap">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${name}-${index}`}>
                {columns.map((column, cell) => (
                  <td key={`${column}-${cell}`} className="border-b px-2 py-1 align-top">
                    {row[cell] || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function sourceMatches(widget: WidgetKind, connector: string) {
  if (widget === "notes") return connector === "mcp" || connector === "notes";
  if (widget === "checklist" || widget === "report") {
    return connector === "calendar" || connector === "tasks" || connector === "mail" || connector === "spreadsheet";
  }
  return widget === connector;
}
