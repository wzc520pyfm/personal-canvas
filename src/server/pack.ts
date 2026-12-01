import type { LayoutBox, WidgetKind, WidgetSpec } from "@/lib/types";

const SIZE: Record<WidgetKind, { w: number; h: number }> = {
  calendar: { w: 6, h: 10 },
  spreadsheet: { w: 6, h: 10 },
  mail: { w: 5, h: 8 },
  tasks: { w: 4, h: 8 },
  checklist: { w: 4, h: 9 },
  report: { w: 7, h: 9 },
  "agent-work": { w: 5, h: 8 },
  coding: { w: 12, h: 12 },
  notes: { w: 4, h: 8 },
};

function box(widget: WidgetSpec, x: number, y: number, w: number, h: number): LayoutBox {
  return { i: widget.id, x, y, w, h, minW: 3, minH: 4 };
}

export function packLayout(widgets: WidgetSpec[], focusIds: string[] = []): LayoutBox[] {
  const focus = widgets.filter((widget) => focusIds.includes(widget.id) && widget.kind !== "coding");
  const rest = widgets.filter((widget) => !focusIds.includes(widget.id) && widget.kind !== "coding");
  const coding = widgets.filter((widget) => widget.kind === "coding");
  const layout: LayoutBox[] = [];
  let y = 0;

  const placeRow = (group: WidgetSpec[]) => {
    if (group.length === 2 && group.every((widget) => SIZE[widget.kind].w <= 6)) {
      const height = Math.max(SIZE[group[0].kind].h, SIZE[group[1].kind].h);
      layout.push(box(group[0], 0, y, 6, height));
      layout.push(box(group[1], 6, y, 6, height));
      y += height;
      return;
    }
    let x = 0;
    let rowH = 0;
    for (const widget of group) {
      const size = SIZE[widget.kind];
      const width = Math.min(12, size.w);
      if (x + width > 12) {
        y += rowH;
        x = 0;
        rowH = 0;
      }
      layout.push(box(widget, x, y, width, size.h));
      x += width;
      rowH = Math.max(rowH, size.h);
      if (x >= 12) {
        y += rowH;
        x = 0;
        rowH = 0;
      }
    }
    if (x !== 0) y += rowH;
  };

  placeRow(focus);
  placeRow(rest);
  for (const widget of coding) {
    layout.push(box(widget, 0, y, 12, SIZE.coding.h));
    y += SIZE.coding.h;
  }
  return layout;
}
