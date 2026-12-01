import { readStore } from "@/server/store";
import { attachAssistant, beginPrompt, decidePermission, detachAssistant } from "@/server/acp/manager";
import { fail, json } from "@/server/http";
import type { AssistantId } from "@/lib/types";
import { toPublicState } from "@/server/hydrate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("canvasId");
  const canvas = readStore().canvases.find((item) => item.id === id);
  if (!canvas) return fail(new Error("找不到这块画布"), 404);
  return json({ coding: canvas.coding });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      canvasId?: string;
      assistant?: AssistantId;
      cwd?: string;
      text?: string;
      requestId?: string;
      optionId?: string | null;
    };
    if (!body.canvasId) throw new Error("缺少画布");
    if (body.action === "attach") {
      const assistant = body.assistant === "claude" || body.assistant === "codex" ? body.assistant : "mock";
      await attachAssistant(body.canvasId, assistant, body.cwd || "");
    } else if (body.action === "prompt") {
      await beginPrompt(body.canvasId, body.text || "");
    } else if (body.action === "decide") {
      if (!body.requestId) throw new Error("缺少确认编号");
      await decidePermission(body.canvasId, body.requestId, body.optionId ?? null);
    } else if (body.action === "detach") {
      detachAssistant(body.canvasId);
    } else {
      throw new Error("不认识的操作");
    }
    return json(toPublicState(readStore()));
  } catch (error) {
    const message = error instanceof Error ? error.message : "请求失败";
    return json({ error: message, ...toPublicState(readStore()) }, 400);
  }
}
