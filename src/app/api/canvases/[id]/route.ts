import { removeCanvas, updateCanvas } from "@/server/actions";
import { fail, json } from "@/server/http";
import type { LayoutBox, WidgetSpec } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json()) as {
      name?: string;
      layout?: LayoutBox[];
      widgets?: WidgetSpec[];
    };
    return json(await updateCanvas(id, body));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    return json(await removeCanvas(id));
  } catch (error) {
    return fail(error);
  }
}
