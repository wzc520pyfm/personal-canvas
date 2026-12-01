import { duplicateCanvas } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return json(await duplicateCanvas(id));
  } catch (error) {
    return fail(error);
  }
}
