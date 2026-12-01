import { calcGridItemPosition, calcXY, verticalCompactor } from "react-grid-layout/core";
import type { Compactor, Layout } from "react-grid-layout";
import type { LayoutBox } from "@/lib/types";

export const DRAG_THRESHOLD_PX = 6;

export const CANVAS_GRID = {
  rowHeight: 28,
  margin: [12, 12] as const,
  padding: [0, 0] as const,
};

export type GridMetrics = {
  gridWidth: number;
  cols: number;
  rowHeight: number;
  margin: readonly [number, number];
  padding: readonly [number, number];
  zoom: number;
};

export type GridPoint = { x: number; y: number };

type Size = { w: number; h: number };

type Rect = { left: number; top: number; right: number; bottom: number };

const MAX_ROWS = 10_000;

let packing = false;

/**
 * Vertical packing runs only while the user is dragging or resizing a block
 * that is already on the canvas. Opening a saved layout leaves each block on
 * the cell that was stored, including one just dropped into a gap.
 */
export function setLayoutPacking(active: boolean) {
  packing = active;
}

export const canvasCompactor: Compactor = {
  type: "vertical",
  allowOverlap: false,
  compact(layout: Layout, cols: number) {
    if (!packing) return layout.map((item) => ({ ...item }));
    return verticalCompactor.compact(layout, cols);
  },
};

/** One-column display keeps the saved row instead of restacking from zero. */
export function narrowLayout<T extends LayoutBox>(items: readonly T[]): T[] {
  return items.map((item) => ({ ...item, x: 0, w: 1, minW: 1 }));
}

export function pointerGesture(distancePx: number, threshold = DRAG_THRESHOLD_PX): "click" | "drag" {
  return distancePx >= threshold ? "drag" : "click";
}

export function armTool<T extends { kind: string }>(current: T | null, next: T): T | null {
  if (current?.kind === next.kind) return null;
  return next;
}

export function spanForGrid(tool: Size, cols: number): Size {
  if (cols <= 1) return { w: 1, h: tool.h };
  return { w: Math.min(tool.w, cols), h: tool.h };
}

function positionParams(metrics: GridMetrics) {
  return {
    margin: metrics.margin,
    containerPadding: metrics.padding,
    containerWidth: Math.max(1, metrics.gridWidth),
    cols: Math.max(1, metrics.cols),
    rowHeight: metrics.rowHeight,
    maxRows: MAX_ROWS,
  };
}

export function cellFromPointer(
  clientX: number,
  clientY: number,
  origin: { left: number; top: number },
  metrics: GridMetrics,
  tool: Size,
): GridPoint {
  const span = spanForGrid(tool, metrics.cols);
  const scale = metrics.zoom > 0 ? metrics.zoom : 1;
  const localX = (clientX - origin.left) / scale;
  const localY = (clientY - origin.top) / scale;
  const params = positionParams(metrics);
  const left = Math.max(0, localX);
  const top = Math.max(0, localY);
  return calcXY(params, top, left, span.w, span.h);
}

/** The block stays on the cell under the pointer, even when that cell overlaps another block. */
export function placeWithoutOverlap<T extends LayoutBox>(_existing: readonly T[], next: T): T {
  return { ...next };
}

export function pointInRect(clientX: number, clientY: number, rect: Rect) {
  return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
}

export function previewRect(metrics: GridMetrics, cell: GridPoint & Size) {
  const box = calcGridItemPosition(positionParams(metrics), cell.x, cell.y, cell.w, cell.h);
  return { left: box.left, top: box.top, width: box.width, height: box.height };
}

export function resolvePlacement(
  clientX: number,
  clientY: number,
  origin: Rect,
  metrics: GridMetrics,
  tool: Size,
  existing: readonly LayoutBox[],
): (GridPoint & Size) | null {
  if (!pointInRect(clientX, clientY, origin)) return null;
  const cell = cellFromPointer(clientX, clientY, origin, metrics, tool);
  const span = spanForGrid(tool, metrics.cols);
  const placed = placeWithoutOverlap(existing, {
    i: "__next__",
    x: cell.x,
    y: cell.y,
    w: span.w,
    h: span.h,
  });
  return { x: placed.x, y: placed.y, w: placed.w, h: placed.h };
}
