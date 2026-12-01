import { addCanvas } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      withPriorities?: boolean;
      withCoding?: boolean;
    };
    return json(
      await addCanvas(body.name || "", body.withPriorities !== false, body.withCoding !== false),
    );
  } catch (error) {
    return fail(error);
  }
}
