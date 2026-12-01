import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { MessageProcessor } from "@a2ui/web_core/v1_0";
import { basicCatalog } from "@a2ui/web_core/v1_0";
import { buildWidgetMessages, toPublicState } from "../src/server/hydrate";
import { parseIcs } from "../src/server/ics";
import { csvTable } from "../src/server/csv";
import { interpret, planCanvas } from "../src/server/planner";
import { proposalSurface } from "../src/server/a2ui";
import { layoutSaveChoice } from "../src/lib/layout-save";
import { createCanvas, readStore, rememberLayout, syncPrefs } from "../src/server/store";
import { atShanghai, dayKey } from "../src/server/time";
import { attachAssistant, decidePermission, detachAssistant, promptAssistant } from "../src/server/acp/manager";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "personal-canvas-"));
process.env.DATA_DIR = dataDir;

describe("personal canvas", { concurrency: false }, () => {
test("afternoon prompt places calendar beside the sheet and waits for confirm", () => {
  const now = new Date("2026-12-01T09:00:00+08:00");
  const data = readStore();
  const canvas = data.canvases[0];
  const proposal = planCanvas(data, canvas, "把今天下午的日程和这张表放在一起", now);
  assert.equal(proposal.changed, true);
  assert.equal(proposal.status, "pending");
  const calendar = proposal.widgets.find((widget) => widget.kind === "calendar");
  const sheet = proposal.widgets.find((widget) => widget.kind === "spreadsheet");
  assert.ok(calendar);
  assert.ok(sheet);
  assert.equal(calendar.partOfDay, "afternoon");
  const calendarBox = proposal.layout.find((item) => item.i === calendar.id);
  const sheetBox = proposal.layout.find((item) => item.i === sheet.id);
  assert.ok(calendarBox && sheetBox);
  assert.equal(calendarBox.y, sheetBox.y);
  assert.equal(calendarBox.x + calendarBox.w, sheetBox.x);
  assert.match(proposal.summary, /确认前不会改动/);
  assert.equal(JSON.stringify(canvas.layout), JSON.stringify(data.canvases[0].layout));
});

test("unrecognized prompt does not rearrange", () => {
  const data = readStore();
  const canvas = data.canvases[0];
  const proposal = planCanvas(data, canvas, "随便说点什么");
  assert.equal(proposal.changed, false);
  assert.deepEqual(proposal.layout, canvas.layout);
});

test("intent recognizes checklist and report together", () => {
  const intent = interpret("生成今天的清单和日报");
  assert.equal(intent.checklist, true);
  assert.equal(intent.report, true);
});

test("ics and csv parse local files", () => {
  const day = dayKey(new Date());
  const start = atShanghai(day, 15, 0);
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "UID:evt-1",
    `DTSTART:${start.toISOString().replace(/[-:]/g, "").replace(".000", "")}`,
    "SUMMARY:下午对表",
    "LOCATION:会议室",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");
  const events = parseIcs(ics, "upload");
  assert.equal(events.length, 1);
  assert.equal(events[0].title, "下午对表");
  assert.equal(events[0].location, "会议室");
  const table = csvTable("事项,状态\n写周报,未开始\n");
  assert.deepEqual(table.columns, ["事项", "状态"]);
  assert.equal(table.rows[0][0], "写周报");
});

test("A2UI host accepts widget and proposal messages", () => {
  const data = readStore();
  const processor = new MessageProcessor([basicCatalog]);
  const widget = data.canvases[0].widgets.find((item) => item.kind === "calendar");
  assert.ok(widget);
  const messages = [
    ...buildWidgetMessages(data, widget, new Date()),
    ...proposalSurface({
      id: "p1",
      summary: "把今天下午的日程和表格并排放在一起。",
      changed: true,
      locale: "zh",
    }),
  ];
  const errors = processor.processMessagesWithErrors(messages);
  assert.deepEqual(errors, []);
  assert.ok(processor.getSurfaces().size >= 2);
});

test("memories can be edited and removed", () => {
  const data = readStore();
  const role = data.memories.find((memory) => memory.kind === "role");
  assert.ok(role);
  role.body = "编辑后的角色";
  syncPrefs(data);
  assert.equal(data.preferences.role, "编辑后的角色");
  const canvas = createCanvas("临时", data.preferences);
  data.canvases.push(canvas);
  const memory = rememberLayout(data, canvas, "测试布局");
  assert.equal(memory.canvasId, canvas.id);
  data.memories = data.memories.filter((item) => item.id !== role.id);
  syncPrefs(data);
  assert.equal(data.preferences.role, "");
});

test("saving a layout updates the existing memory and leaves the canvas where it is", () => {
  const data = readStore();
  const today = data.canvases[0];
  const weekly = data.canvases[1];
  assert.equal(layoutSaveChoice(data.memories, today.id).mode, "update");
  assert.equal(layoutSaveChoice(data.memories, weekly.id).mode, "create");
  assert.equal(layoutSaveChoice(data.memories, weekly.id).note, "从画布上记住的布局。");

  const existing = data.memories.find(
    (memory) => memory.kind === "canvas-layout" && memory.canvasId === today.id,
  );
  assert.ok(existing);
  const originalId = existing.id;
  const originalBody = existing.body;
  const widgetsBefore = structuredClone(today.widgets);
  today.layout = today.layout.map((box) => ({ ...box, y: box.y + 3 }));
  const moved = structuredClone(today.layout);
  const updated = rememberLayout(data, today);
  assert.equal(updated.id, originalId);
  assert.equal(updated.body, originalBody);
  assert.equal(updated.title, `布局 · ${today.name}`);
  assert.equal(JSON.stringify(today.layout), JSON.stringify(moved));
  assert.equal(JSON.stringify(updated.payload.layout), JSON.stringify(moved));
  assert.equal(JSON.stringify(today.widgets), JSON.stringify(widgetsBefore));
  assert.equal(
    data.memories.filter((memory) => memory.kind === "canvas-layout" && memory.canvasId === today.id).length,
    1,
  );

  const created = rememberLayout(data, weekly, "从画布上记住的布局。");
  const again = rememberLayout(data, weekly);
  assert.equal(created.id, again.id);
  assert.equal(again.body, "从画布上记住的布局。");
  assert.equal(layoutSaveChoice(data.memories, weekly.id).mode, "update");
  assert.equal(layoutSaveChoice(data.memories, weekly.id).note, undefined);
  assert.equal(
    data.memories.filter((memory) => memory.kind === "canvas-layout" && memory.canvasId === weekly.id).length,
    1,
  );
  assert.equal(
    data.memories.filter((memory) => memory.kind === "canvas-layout" && memory.canvasId === today.id).length,
    1,
  );
  assert.equal(JSON.stringify(weekly.layout), JSON.stringify(again.payload.layout));
});

test("coding assistant shows a diff and waits before writing", async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-code-"));
  fs.writeFileSync(path.join(workspace, "notes.md"), "原有一行\n");
  const data = readStore();
  const canvas = data.canvases[0];
  fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify(data));
  await attachAssistant(canvas.id, "mock", workspace);
  const rejected = promptAssistant(canvas.id, "请在 notes.md 里加一行今天的重点");
  const pending = await waitForPending(canvas.id);
  assert.ok(pending.diffs.some((diff) => diff.path.endsWith("notes.md")));
  assert.ok(pending.diffs[0].lines.some((line) => line.kind === "add"));
  await decidePermission(canvas.id, pending.requestId, "reject-once");
  await rejected;
  assert.equal(fs.readFileSync(path.join(workspace, "notes.md"), "utf8"), "原有一行\n");

  const accepted = promptAssistant(canvas.id, "请在 notes.md 里加一行今天的重点");
  const again = await waitForPending(canvas.id);
  await decidePermission(canvas.id, again.requestId, "allow-once");
  await accepted;
  const next = fs.readFileSync(path.join(workspace, "notes.md"), "utf8");
  assert.match(next, /今天的重点/);
  detachAssistant(canvas.id);
  const fresh = readStore();
  const saved = fresh.canvases.find((item) => item.id === canvas.id);
  assert.ok(saved);
  assert.ok(saved.coding.messages.length >= 2);
  assert.equal(toPublicState(fresh).canvases.length, fresh.canvases.length);
});

});

async function waitForPending(canvasId: string) {
  const started = Date.now();
  while (Date.now() - started < 8000) {
    const canvas = readStore().canvases.find((item) => item.id === canvasId);
    if (canvas?.coding.pending) return canvas.coding.pending;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("没有出现待确认的修改");
}
