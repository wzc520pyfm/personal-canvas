import { deleteMemory, editMemory, restoreMemory } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json()) as { title?: string; body?: string; restore?: boolean };
    if (body.restore) return json(await restoreMemory(id));
    return json(await editMemory(id, body));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    return json(await deleteMemory(id));
  } catch (error) {
    return fail(error);
  }
}
