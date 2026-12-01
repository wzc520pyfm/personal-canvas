import fs from "node:fs";
import path from "node:path";
import type { CalendarEvent, MailItem } from "@/lib/types";
import { dataDir, usingMemoryData, writeDataFile } from "./store";

type Token = {
  access_token: string;
  refresh_token?: string;
  expiry: number;
  scope: string;
};

type Secrets = {
  google?: Partial<Record<"calendar" | "mail", Token>>;
};

const SCOPES = {
  calendar: "https://www.googleapis.com/auth/calendar.readonly",
  mail: "https://www.googleapis.com/auth/gmail.readonly",
} as const;

function secretsPath() {
  return path.join(dataDir(), "secrets.json");
}

const memorySecrets = new Map<string, Secrets>();

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function readSecrets(): Secrets {
  const dir = dataDir();
  if (usingMemoryData("secrets.json", dir)) return structuredClone(memorySecrets.get(dir) ?? {});
  const file = secretsPath();
  if (!fs.existsSync(file)) return {};
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Secrets;
  } catch {
    return {};
  }
}

function writeSecrets(secrets: Secrets) {
  const dir = dataDir();
  if (writeDataFile("secrets.json", JSON.stringify(secrets, null, 2))) {
    memorySecrets.delete(dir);
    return;
  }
  memorySecrets.set(dir, secrets);
}

export function authUrl(origin: string, product: "calendar" | "mail", state: string) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: `${origin}/api/connectors/google/callback`,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    scope: SCOPES[product],
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: URLSearchParams) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || "Google 没有返回访问令牌");
  }
  return json;
}

export async function exchangeCode(origin: string, product: "calendar" | "mail", code: string) {
  const json = await tokenRequest(
    new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirect_uri: `${origin}/api/connectors/google/callback`,
      grant_type: "authorization_code",
    }),
  );
  const secrets = readSecrets();
  const previous = secrets.google?.[product];
  secrets.google = {
    ...secrets.google,
    [product]: {
      access_token: json.access_token!,
      refresh_token: json.refresh_token || previous?.refresh_token,
      expiry: Date.now() + (json.expires_in ?? 3600) * 1000,
      scope: json.scope || SCOPES[product],
    },
  };
  writeSecrets(secrets);
}

export async function accessToken(product: "calendar" | "mail") {
  const secrets = readSecrets();
  const token = secrets.google?.[product];
  if (!token?.refresh_token && !token?.access_token) {
    throw new Error(product === "calendar" ? "还没有连接日历" : "还没有连接邮件");
  }
  if (token.access_token && token.expiry > Date.now() + 30_000) return token.access_token;
  if (!token.refresh_token) throw new Error("登录已过期，请重新连接");
  const json = await tokenRequest(
    new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
      refresh_token: token.refresh_token,
      grant_type: "refresh_token",
    }),
  );
  token.access_token = json.access_token!;
  token.expiry = Date.now() + (json.expires_in ?? 3600) * 1000;
  secrets.google = { ...secrets.google, [product]: token };
  writeSecrets(secrets);
  return token.access_token;
}

export async function fetchGoogleEvents(token: string, now: Date): Promise<CalendarEvent[]> {
  const start = new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString();
  const end = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString();
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  url.searchParams.set("timeMin", start);
  url.searchParams.set("timeMax", end);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "20");
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("读取日历失败");
  const json = (await response.json()) as {
    items?: Array<{
      id?: string;
      summary?: string;
      location?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };
  return (json.items ?? []).map((item, index) => {
    const startAt = item.start?.dateTime || (item.start?.date ? `${item.start.date}T00:00:00+08:00` : now.toISOString());
    const endAt = item.end?.dateTime || startAt;
    return {
      id: item.id || `gcal_${index}`,
      title: item.summary || "未命名日程",
      start: new Date(startAt).toISOString(),
      end: new Date(endAt).toISOString(),
      location: item.location || "",
      sourceId: "google-calendar",
    };
  });
}

export async function fetchGmail(token: string): Promise<MailItem[]> {
  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.searchParams.set("maxResults", "8");
  const listResponse = await fetch(listUrl, { headers: { authorization: `Bearer ${token}` } });
  if (!listResponse.ok) throw new Error("读取邮件失败");
  const list = (await listResponse.json()) as { messages?: Array<{ id: string }> };
  const messages = list.messages ?? [];
  const items: MailItem[] = [];
  for (const message of messages) {
    const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`;
    const detailResponse = await fetch(detailUrl, { headers: { authorization: `Bearer ${token}` } });
    if (!detailResponse.ok) continue;
    const detail = (await detailResponse.json()) as {
      snippet?: string;
      internalDate?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const headers = detail.payload?.headers ?? [];
    const from = headers.find((header) => header.name.toLowerCase() === "from")?.value || "";
    const subject = headers.find((header) => header.name.toLowerCase() === "subject")?.value || "(无主题)";
    items.push({
      id: message.id,
      from,
      subject,
      snippet: detail.snippet || "",
      at: detail.internalDate ? new Date(Number(detail.internalDate)).toISOString() : new Date().toISOString(),
      sourceId: "google-mail",
    });
  }
  return items;
}

export function disconnectGoogle(product: "calendar" | "mail") {
  const secrets = readSecrets();
  if (secrets.google) delete secrets.google[product];
  writeSecrets(secrets);
}
