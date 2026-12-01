import { randomUUID } from "node:crypto";

export function uid(prefix = "id") {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}
