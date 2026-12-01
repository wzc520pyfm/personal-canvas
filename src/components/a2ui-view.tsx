"use client";

import { useEffect, useMemo, useRef } from "react";
import { A2uiSurface, type ReactCatalogComponent } from "@a2ui/react";
import { renderMarkdown } from "@a2ui/markdown-it";
import {
  basicCatalog,
  injectBasicCatalogStyles,
  MessageProcessor,
  setMarkdownRenderer,
  type ActionPayload,
} from "@a2ui/web_core/v1_0";
import type { A2uiMessage } from "@/lib/types";

let stylesReady = false;

export function A2uiView({
  messages,
  onAction,
}: {
  messages: A2uiMessage[];
  onAction?: (action: ActionPayload) => void;
}) {
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const signature = JSON.stringify(messages);

  const built = useMemo(() => {
    const processor = new MessageProcessor<ReactCatalogComponent>([basicCatalog], (action) => {
      onActionRef.current?.(action);
    });
    try {
      processor.processMessages(messages as never);
      return { processor, error: null as string | null };
    } catch (error) {
      return {
        processor,
        error: error instanceof Error ? error.message : "这块界面没有渲染出来",
      };
    }
    // The signature is the real dependency; messages is captured from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    if (stylesReady) return;
    injectBasicCatalogStyles();
    setMarkdownRenderer(renderMarkdown);
    stylesReady = true;
  }, []);

  if (built.error) {
    return <p className="text-sm text-destructive">{built.error}</p>;
  }
  const surfaces = Array.from(built.processor.getSurfaces().values());
  return (
    <div className="a2ui-host flex flex-col gap-2">
      {surfaces.map((surface) => (
        <A2uiSurface key={surface.id} surface={surface} />
      ))}
    </div>
  );
}
