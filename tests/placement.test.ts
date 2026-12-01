import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import {
  armTool,
  canvasCompactor,
  cellFromPointer,
  narrowLayout,
  placeWithoutOverlap,
  pointerGesture,
  resolvePlacement,
  setLayoutPacking,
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

  test("a saved gap stays put until the user is dragging a block", () => {
    const layout = [
      { i: "a", x: 0, y: 0, w: 6, h: 4 },
      { i: "b", x: 6, y: 8, w: 4, h: 4 },
    ];
    setLayoutPacking(false);
    const kept = canvasCompactor.compact(layout, 12);
    assert.equal(canvasCompactor.type, "vertical");
    assert.equal(kept.find((item) => item.i === "b")?.y, 8);
    assert.equal(layout[1].y, 8);
    setLayoutPacking(true);
    const packed = canvasCompactor.compact(layout, 12);
    assert.equal(packed.find((item) => item.i === "b")?.y, 0);
    setLayoutPacking(false);
  });

  test("a narrow layout keeps the saved row", () => {
    const narrow = narrowLayout([
      { i: "low", x: 4, y: 12, w: 6, h: 9, minW: 3, minH: 4 },
      { i: "high", x: 0, y: 2, w: 6, h: 8 },
    ]);
    assert.deepEqual(
      narrow.map((item) => ({ i: item.i, x: item.x, y: item.y, w: item.w })),
      [
        { i: "low", x: 0, y: 12, w: 1 },
        { i: "high", x: 0, y: 2, w: 1 },
      ],
    );
  });

  test("the layout prompt copy is unchanged", () => {
    const root = path.join(import.meta.dirname, "..");
    const i18n = fs.readFileSync(path.join(root, "src/lib/i18n.tsx"), "utf8");
    const board = fs.readFileSync(path.join(root, "src/components/canvas-board.tsx"), "utf8");
    assert.match(i18n, /记住这个布局/);
    assert.match(i18n, /拖动已写进这块画布，下次打开还在。要不要也记成一条可删除的布局记忆？/);
    assert.match(board, /排布已经应用到这块画布。要不要记住这个布局？/);
    assert.match(board, /pc-offer/);
    assert.doesNotMatch(board, /pc-banner/);
    assert.match(board, /armTool/);
    assert.match(board, /resolvePlacement/);
  });
});
