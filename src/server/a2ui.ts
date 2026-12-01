import type { A2uiMessage } from "@/lib/types";

export const BASIC_CATALOG =
  "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

type Component = Record<string, unknown>;

export function createSurface(
  surfaceId: string,
  components: Component[],
  dataModel: Record<string, unknown> = {},
): A2uiMessage[] {
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId,
        catalogId: BASIC_CATALOG,
        sendDataModel: false,
        components,
        dataModel,
      },
    },
  ];
}

export function text(id: string, value: string, variant?: "body" | "caption"): Component {
  return variant
    ? { id, component: "Text", text: value, variant }
    : { id, component: "Text", text: value };
}

export function column(id: string, children: string[]): Component {
  return { id, component: "Column", children, align: "stretch" };
}

export function row(id: string, children: string[]): Component {
  return { id, component: "Row", children, align: "center" };
}

export function card(id: string, child: string): Component {
  return { id, component: "Card", child };
}

export function divider(id: string): Component {
  return { id, component: "Divider" };
}

export function button(
  id: string,
  labelId: string,
  name: string,
  context: Record<string, unknown>,
  variant: "default" | "primary" | "borderless" = "primary",
): Component {
  return {
    id,
    component: "Button",
    child: labelId,
    variant,
    action: { event: { name, context } },
  };
}

export function proposalSurface(input: {
  id: string;
  summary: string;
  changed: boolean;
  locale: "zh" | "en";
}): A2uiMessage[] {
  const apply = input.locale === "en" ? "Apply this arrangement" : "应用到画布";
  const dismiss = input.locale === "en" ? "Not now" : "先不改";
  const components: Component[] = [
    card("root", "col"),
    column("col", ["summary", "divider", "actions"]),
    text("summary", input.summary, "body"),
    divider("divider"),
    row("actions", input.changed ? ["apply_btn", "dismiss_btn"] : ["dismiss_btn"]),
    text("dismiss_label", dismiss),
    button("dismiss_btn", "dismiss_label", "dismiss_layout", { proposalId: input.id }, "borderless"),
  ];
  if (input.changed) {
    components.push(text("apply_label", apply));
    components.push(
      button("apply_btn", "apply_label", "apply_layout", { proposalId: input.id }, "primary"),
    );
  }
  return createSurface(`proposal_${input.id}`, components, { proposalId: input.id });
}
