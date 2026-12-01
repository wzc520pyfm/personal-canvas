import { savePreferences } from "@/server/actions";
import { fail, json } from "@/server/http";
import type { AssistantId, PriorityKind } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      locale?: "zh" | "en";
      role?: string;
      defaultAssistant?: AssistantId;
      todayPriorities?: PriorityKind[];
    };
    return json(await savePreferences(body));
  } catch (error) {
    return fail(error);
  }
}
