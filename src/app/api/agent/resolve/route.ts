import { resolveProposal } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { proposalId?: string; decision?: "apply" | "dismiss" };
    if (!body.proposalId || (body.decision !== "apply" && body.decision !== "dismiss")) {
      throw new Error("缺少建议或决定");
    }
    return json(await resolveProposal(body.proposalId, body.decision));
  } catch (error) {
    return fail(error);
  }
}
