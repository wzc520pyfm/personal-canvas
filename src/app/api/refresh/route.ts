import { refreshLive } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    return json(await refreshLive());
  } catch (error) {
    return fail(error);
  }
}
