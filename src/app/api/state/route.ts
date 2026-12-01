import { getState } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return json(await getState());
  } catch (error) {
    return fail(error, 500);
  }
}
