import { importFile } from "@/server/actions";
import { fail, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = new Set(["ics", "spreadsheet", "tasks", "mail"]);

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const kind = String(form.get("kind") || "");
    const file = form.get("file");
    if (!KINDS.has(kind)) throw new Error("不认识的文件类型");
    if (!(file instanceof File)) throw new Error("请选择文件");
    const raw = await file.text();
    if (raw.length > 1_000_000) throw new Error("文件超过 1MB");
    return json(await importFile(kind as "ics" | "spreadsheet" | "tasks" | "mail", file.name, raw));
  } catch (error) {
    return fail(error);
  }
}
