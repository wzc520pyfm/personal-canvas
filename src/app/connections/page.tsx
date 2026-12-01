"use client";

import { Suspense } from "react";
import { ConnectionsView } from "@/components/connections-view";

export default function ConnectionsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">正在打开连接…</p>}>
      <ConnectionsView />
    </Suspense>
  );
}
