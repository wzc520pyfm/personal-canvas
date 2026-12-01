import { NextResponse } from "next/server";
import { attachGoogle } from "@/server/actions";
import { exchangeCode } from "@/server/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = readCookie(request.headers.get("cookie") || "", "pc_oauth");
  const [saved, productRaw] = (cookie || "").split(":");
  const product = productRaw === "mail" ? "mail" : "calendar";
  const back = new URL("/connections", url.origin);
  if (!code || !state || !saved || saved !== state) {
    back.searchParams.set("error", "登录状态对不上，请重新连接");
    return NextResponse.redirect(back);
  }
  try {
    await exchangeCode(url.origin, product, code);
    await attachGoogle(product);
    back.searchParams.set("connected", product);
  } catch (error) {
    back.searchParams.set("error", error instanceof Error ? error.message : "连接失败");
  }
  const response = NextResponse.redirect(back);
  response.cookies.set("pc_oauth", "", { path: "/", maxAge: 0 });
  return response;
}

function readCookie(header: string, name: string) {
  const parts = header.split(";").map((part) => part.trim());
  const found = parts.find((part) => part.startsWith(`${name}=`));
  return found ? decodeURIComponent(found.slice(name.length + 1)) : "";
}
