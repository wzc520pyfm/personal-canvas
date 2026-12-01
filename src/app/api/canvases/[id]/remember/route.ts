import { rememberCanvas } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { note?: string };
    return json(await rememberCanvas(id, body.note));
  } catch (error) {
    return fail(error);
  }
}
