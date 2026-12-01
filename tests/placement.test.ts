import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { canvasIdFromPath, layoutSaveChoice } from "../src/lib/layout-save";
import {
  armTool,
  canvasCompactor,
  cellFromPointer,
  clearPins,
  pinPlacement,
  placeWithoutOverlap,
  pointerGesture,
  resolvePlacement,
  spanForGrid,
} from "../src/lib/placement";

const metrics = {
  gridWidth: 1200,
  cols: 12,
  rowHeight: 28,
  margin: [12, 12] as const,
  padding: [0, 0] as const,
  zoom: 1,
};

const tool = { kind: "notes", title: "笔记", w: 6, h: 4 };
const origin = { left: 100, top: 50, right: 1300, bottom: 850 };

describe("widget placement", () => {
  test("a small pointer movement is a click and a longer one is a drag", () => {
    assert.equal(pointerGesture(0), "click");
    assert.equal(pointerGesture(5), "click");
    assert.equal(pointerGesture(6), "drag");
    assert.equal(pointerGesture(40), "drag");
  });

  test("clicking a tool arms it, clicking it again cancels, and another tool switches", () => {
    const notes = { kind: "notes", title: "笔记" };
    const calendar = { kind: "calendar", title: "日程" };
    const armed = armTool(null, notes);
    assert.deepEqual(armed, notes);
    assert.equal(armTool(armed, notes), null);
    assert.deepEqual(armTool(armed, calendar), calendar);
  });

  test("the pointer maps to the grid cell under the cursor", () => {
    assert.deepEqual(cellFromPointer(100, 50, origin, metrics, tool), { x: 0, y: 0 });
    assert.deepEqual(cellFromPointer(100 + 499, 50 + 200, origin, metrics, tool), { x: 5, y: 5 });
  });

  test("a widget dropped at the right edge stays inside the columns", () => {
    const cell = cellFromPointer(100 + 1200, 50 + 10, origin, metrics, tool);
    assert.equal(cell.x, 6);
    assert.equal(cell.y, 0);
    assert.ok(cell.x + tool.w <= metrics.cols);
  });

  test("zoom scales pointer coordinates back into grid space", () => {
    const zoomed = { ...metrics, zoom: 2 };
    const atOne = cellFromPointer(100 + 499, 50 + 200, origin, metrics, tool);
    const atTwo = cellFromPointer(100 + 499 * 2, 50 + 200 * 2, origin, zoomed, tool);
    assert.deepEqual(atOne, atTwo);
  });

  test("a drop stays on the cell under the pointer when that cell is busy", () => {
    const existing = [
      { i: "a", x: 0, y: 0, w: 6, h: 4 },
      { i: "c", x: 0, y: 4, w: 6, h: 4 },
    ];
    const free = placeWithoutOverlap(existing, { i: "b", x: 6, y: 2, w: 4, h: 4 });
    assert.deepEqual(free, { i: "b", x: 6, y: 2, w: 4, h: 4 });
    const blocked = placeWithoutOverlap(existing, { i: "b", x: 2, y: 1, w: 4, h: 4 });
    assert.equal(blocked.x, 2);
    assert.equal(blocked.y, 1);
    assert.equal(existing[0].y, 0);
  });

  test("a narrow board places a single-column block at the row under the pointer", () => {
    const narrow = { ...metrics, cols: 1, gridWidth: 360 };
    assert.deepEqual(spanForGrid(tool, 1), { w: 1, h: 4 });
    const cell = cellFromPointer(20, 50 + 154, { left: 0, top: 50 }, narrow, tool);
    assert.equal(cell.x, 0);
    assert.equal(cell.y, 4);
  });

  test("a pointer outside the canvas does not resolve to a cell", () => {
    assert.equal(resolvePlacement(10, 10, origin, metrics, tool, []), null);
    const placed = resolvePlacement(100 + 499, 50 + 200, origin, metrics, tool, [
      { i: "a", x: 2, y: 3, w: 6, h: 4 },
    ]);
    assert.ok(placed);
    assert.equal(placed.x, 5);
    assert.equal(placed.w, 6);
    assert.equal(placed.y, 5);
  });

  test("a pinned block stays where it was dropped and an unpinned gap still closes", () => {
    clearPins();
    const layout = [
      { i: "a", x: 0, y: 0, w: 6, h: 4 },
      { i: "b", x: 6, y: 8, w: 4, h: 4 },
    ];
    const packed = canvasCompactor.compact(layout, 12);
    assert.equal(canvasCompactor.type, "vertical");
    assert.equal(packed.find((item) => item.i === "b")?.y, 0);
    pinPlacement("b", { x: 6, y: 8, w: 4, h: 4 });
    const kept = canvasCompactor.compact(layout, 12);
    const pinned = kept.find((item) => item.i === "b");
    assert.equal(pinned?.y, 8);
    assert.equal(pinned?.static, false);
    assert.equal(layout[1].y, 8);
    clearPins();
  });

  test("the save entry is for the open canvas and updates a memory that already exists", () => {
    assert.equal(canvasIdFromPath("/canvas/today"), "today");
    assert.equal(canvasIdFromPath("/canvas/a%2Fb"), "a/b");
    assert.equal(canvasIdFromPath("/"), null);
    assert.equal(canvasIdFromPath("/settings"), null);
    assert.equal(canvasIdFromPath("/connections"), null);
    const fresh = layoutSaveChoice([], "canvas-1");
    assert.equal(fresh.mode, "create");
    assert.equal(fresh.labelKey, "remember");
    assert.equal(fresh.note, "从画布上记住的布局。");
    const again = layoutSaveChoice(
      [{ kind: "canvas-layout", canvasId: "canvas-1" }, { kind: "role" }],
      "canvas-1",
    );
    assert.equal(again.mode, "update");
    assert.equal(again.labelKey, "updateLayout");
    assert.equal(again.note, undefined);
    assert.equal(layoutSaveChoice([{ kind: "canvas-layout", canvasId: "other" }], "canvas-1").mode, "create");
  });

  test("a layout change does not ask to remember, and save stays in the chrome", () => {
    const root = path.join(import.meta.dirname, "..");
    const i18n = fs.readFileSync(path.join(root, "src/lib/i18n.tsx"), "utf8");
    const board = fs.readFileSync(path.join(root, "src/components/canvas-board.tsx"), "utf8");
    const shell = fs.readFileSync(path.join(root, "src/components/shell.tsx"), "utf8");
    const css = fs.readFileSync(path.join(root, "src/app/canvas-chrome.css"), "utf8");
    assert.match(i18n, /记住这个布局/);
    assert.match(i18n, /更新这个布局/);
    assert.doesNotMatch(i18n, /要不要也记成一条可删除的布局记忆/);
    assert.doesNotMatch(i18n, /先不用/);
    assert.doesNotMatch(board, /pc-offer|pc-banner|setOffer|先不用|要不要记住这个布局/);
    assert.doesNotMatch(board, /\/remember/);
    assert.doesNotMatch(css, /pc-offer/);
    assert.match(shell, /pc-save-layout/);
    assert.match(shell, /layoutSaveChoice/);
    assert.match(shell, /data-save-layout/);
    assert.match(board, /armTool/);
    assert.match(board, /resolvePlacement/);
  });
});
