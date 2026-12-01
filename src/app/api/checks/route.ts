import { toggleCheck } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { itemId?: string };
    if (!body.itemId) throw new Error("缺少事项");
    return json(await toggleCheck(body.itemId));
  } catch (error) {
    return fail(error);
  }
}
