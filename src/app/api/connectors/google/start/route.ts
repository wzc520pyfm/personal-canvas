import { NextResponse } from "next/server";
import { authUrl, googleConfigured } from "@/server/google";
import { uid } from "@/server/ids";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!googleConfigured()) {
    return NextResponse.json(
      { error: "还没有配置你自己的 Google 客户端。见 README 的连接说明。" },
      { status: 400 },
    );
  }
  const url = new URL(request.url);
  const product = url.searchParams.get("product") === "mail" ? "mail" : "calendar";
  const state = uid("oauth");
  const response = NextResponse.redirect(authUrl(url.origin, product, state));
  response.cookies.set("pc_oauth", `${state}:${product}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return response;
}
