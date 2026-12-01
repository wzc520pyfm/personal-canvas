"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MenuIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useWorkspace } from "@/components/workspace";
import { useI18n } from "@/lib/i18n";
import { canvasIdFromPath, layoutSaveChoice } from "@/lib/layout-save";

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, loading, error, reload } = useWorkspace();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const closeIfWide = () => {
      if (media.matches) setOpen(false);
    };
    media.addEventListener("change", closeIfWide);
    return () => media.removeEventListener("change", closeIfWide);
  }, []);

  const onCanvas = pathname.startsWith("/canvas/");
  const modes = [
    { href: onCanvas ? pathname : "/", label: t("canvases"), active: pathname === "/" || onCanvas },
    { href: "/settings", label: t("memories"), active: pathname === "/settings" },
    { href: "/connections", label: t("connections"), active: pathname === "/connections" },
  ];

  return (
    <div className="pc-app">
      <header className="pc-topbar glass">
        <div className="pc-brand">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger render={<Button type="button" variant="ghost" size="icon" className="md:hidden" />}>
              <MenuIcon />
              <span className="sr-only">菜单</span>
            </SheetTrigger>
            <SheetContent side="left">
              <SheetHeader>
                <SheetTitle>{t("appName")}</SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-2 px-4" onClick={() => setOpen(false)}>
                {state?.canvases.map((canvas) => (
                  <Link key={canvas.id} href={`/canvas/${canvas.id}`} className="pc-tab">
                    {canvas.name}
                  </Link>
                ))}
              </div>
            </SheetContent>
          </Sheet>
          <span className="pc-wordmark">{t("appName")}</span>
          <span className="pc-provisional">{t("provisional")}</span>
        </div>
        <nav className="pc-tabs" aria-label={t("canvases")}>
          {state?.canvases.map((canvas) => (
            <Link
              key={canvas.id}
              href={`/canvas/${canvas.id}`}
              className={`pc-tab ${pathname === `/canvas/${canvas.id}` ? "active" : ""}`}
            >
              {canvas.name}
            </Link>
          ))}
          <CreateCanvas />
        </nav>
        <div className="pc-top-actions">
          <SaveLayout pathname={pathname} />
          <nav className="pc-modes" aria-label="模式">
            {modes.map((mode) => (
              <Link key={mode.href} href={mode.href} className={`pc-mode ${mode.active ? "active" : ""}`}>
                {mode.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <div className={`pc-stage ${onCanvas ? "canvas" : ""}`}>
        {loading ? <p className="px-6 py-4 text-sm text-muted-foreground">{t("loading")}</p> : null}
        {error ? (
          <div className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-xl glass px-3 py-2 text-sm">
            <p>{error}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void reload()}>
              {t("retry")}
            </Button>
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

function SaveLayout({ pathname }: { pathname: string }) {
  const canvasId = canvasIdFromPath(pathname);
  const { state, send } = useWorkspace();
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const canvas = canvasId ? state?.canvases.find((item) => item.id === canvasId) : undefined;
  if (!canvasId || !canvas || !state) return null;
  const choice = layoutSaveChoice(state.memories, canvas.id);

  async function save() {
    setSaving(true);
    try {
      await send(`/api/canvases/${canvasId}/remember`, {
        method: "POST",
        body: JSON.stringify(choice.note ? { note: choice.note } : {}),
      });
      toast.success(t(choice.toastKey));
    } catch {
      // The workspace already surfaces the request error.
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      className="pc-save-layout"
      data-save-layout={choice.mode}
      title={t(choice.hintKey)}
      disabled={saving}
      onClick={() => void save()}
    >
      {t(choice.labelKey)}
    </button>
  );
}

function CreateCanvas() {
  const { t } = useI18n();
  const { send } = useWorkspace();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("今天的另一块");
  const [priorities, setPriorities] = useState(true);
  const [coding, setCoding] = useState(true);

  async function create() {
    const next = await send("/api/canvases", {
      method: "POST",
      body: JSON.stringify({ name, withPriorities: priorities, withCoding: coding }),
    });
    setOpen(false);
    const created = next.canvases[0];
    if (created) router.push(`/canvas/${created.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" size="sm" variant="outline" className="h-7 rounded-full" onClick={() => setOpen(true)}>
        {t("newCanvas")}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("newCanvas")}</DialogTitle>
          <DialogDescription>起一个你明天还能认出来的名字。</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={priorities} onChange={(event) => setPriorities(event.target.checked)} />
            {t("withPriorities")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={coding} onChange={(event) => setCoding(event.target.checked)} />
            {t("withCoding")}
          </label>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("cancel")}
          </Button>
          <Button type="button" onClick={() => void create()}>
            {t("newCanvas")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
