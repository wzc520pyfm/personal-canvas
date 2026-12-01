import { callMcpTool, connectDemoMcp, connectMcp, removeConnector } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      label?: string;
      command?: string;
      args?: string[];
      id?: string;
      tool?: string;
      toolArgs?: Record<string, unknown>;
      confirmed?: boolean;
    };
    if (body.action === "demo-mcp") return json(await connectDemoMcp());
    if (body.action === "mcp-add") {
      if (!body.command) throw new Error("需要可执行文件路径");
      return json(await connectMcp(body.label || "MCP", body.command, body.args ?? []));
    }
    if (body.action === "mcp-call") {
      if (!body.id || !body.tool) throw new Error("缺少工具");
      return json(await callMcpTool(body.id, body.tool, body.toolArgs ?? {}, Boolean(body.confirmed)));
    }
    throw new Error("不认识的操作");
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new Error("缺少连接");
    return json(await removeConnector(id));
  } catch (error) {
    return fail(error);
  }
}
