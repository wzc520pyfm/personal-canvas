import { propose } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { canvasId?: string; prompt?: string };
    if (!body.canvasId) throw new Error("缺少画布");
    return json(await propose(body.canvasId, body.prompt || ""));
  } catch (error) {
    return fail(error);
  }
}
