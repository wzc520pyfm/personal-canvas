import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/archivo";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Shell } from "@/components/shell";
import { WorkspaceProvider } from "@/components/workspace";
import "./globals.css";
import "./canvas-chrome.css";

export const metadata: Metadata = {
  title: "Personal Canvas",
  description: "暂定名称。一块放得下日程、邮件、表格和编程的个人画布。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh">
      <body>
        <TooltipProvider>
          <WorkspaceProvider>
            <Shell>{children}</Shell>
          </WorkspaceProvider>
          <Toaster position="top-center" />
        </TooltipProvider>
      </body>
    </html>
  );
}
