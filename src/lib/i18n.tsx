"use client";

import { createContext, useContext } from "react";

const zh = {
  appName: "Personal Canvas",
  provisional: "暂定名称",
  tagline: "把日程、邮件、表格和编程放在同一块画布上。",
  canvases: "画布",
  connections: "连接",
  memories: "记忆",
  newCanvas: "新建画布",
  open: "打开",
  duplicate: "复制",
  rename: "改名",
  delete: "删除",
  remember: "记住这个布局",
  remembered: "这块布局已经记下来了，可以在记忆里查看或删除。",
  updateLayout: "更新这个布局",
  layoutUpdated: "这块画布的布局记忆已更新，可以在记忆里查看或删除。",
  rememberHint: "记成一条可删除的布局记忆。画布上的块不会因此移动。",
  updateLayoutHint: "这块画布已有布局记忆，再点会更新它，不会另存一份。",
  placeHint: "点击放下 · Esc 取消",
  dragHint: "松开放下",
  cancelPlace: "再点一次取消",
  codingExists: "编程面板已经在这块画布上",
  agentPlaceholder: "告诉画布怎么排，例如：把今天下午的日程和这张表放在一起",
  arrange: "让画布排布",
  arranging: "正在想怎么排…",
  refresh: "刷新实时数据",
  addBlock: "加一块",
  emptyCanvases: "还没有画布",
  emptyCanvasesBody: "先建一块。默认会放上你优先看的内容和编程面板。",
  settingsLead: "这里列出记住的角色、默认编程助手、今天优先看什么，以及每块画布的布局。可以查看、修改或删除。",
  role: "角色",
  assistant: "默认编程助手",
  priorities: "今天优先看",
  language: "界面语言",
  save: "保存",
  restore: "恢复这块布局",
  connectLead: "连接我的日历、邮件或其他应用。没有云账号时，用演示数据或上传文件即可。",
  demo: "演示数据",
  upload: "上传",
  google: "用我自己的 Google 账号",
  mcp: "以后还能加的数据源",
  codingTitle: "编程",
  connectAssistant: "连接",
  disconnect: "断开",
  folder: "文件夹",
  askAssistant: "请我的编程助手处理这个文件夹",
  useClaude: "使用我已登录的 Claude",
  useCodex: "使用我已登录的 Codex",
  useMock: "本地演示助手",
  allow: "允许这一次",
  reject: "拒绝",
  confirmWrite: "改动文件之前，先看差异",
  loading: "正在打开画布…",
  retry: "重试",
  withPriorities: "带上今天要优先看的内容",
  withCoding: "放上编程面板",
  cancel: "取消",
  confirmDelete: "删除这块画布？里面的布局和编程记录会一起去掉。",
  noProposal: "还没有待确认的排布。",
  sources: "来源",
  back: "回到画布列表",
};

const en: typeof zh = {
  appName: "Personal Canvas",
  provisional: "Working title",
  tagline: "Keep calendar, mail, sheets, and coding on one board.",
  canvases: "Canvases",
  connections: "Connections",
  memories: "Memory",
  newCanvas: "New canvas",
  open: "Open",
  duplicate: "Duplicate",
  rename: "Rename",
  delete: "Delete",
  remember: "Remember this layout",
  remembered: "This layout is now a memory you can view or delete.",
  updateLayout: "Update this layout",
  layoutUpdated: "The saved layout for this canvas was updated. You can view or delete it in Memory.",
  rememberHint: "Save this as a layout memory you can delete later. Blocks stay where they are.",
  updateLayoutHint: "This canvas already has a layout memory. Clicking updates it instead of saving another copy.",
  placeHint: "Click to place · Esc cancels",
  dragHint: "Release to place",
  cancelPlace: "Click again to cancel",
  codingExists: "This canvas already has a coding panel",
  agentPlaceholder: "Ask for a layout, for example: put this afternoon next to this sheet",
  arrange: "Arrange the board",
  arranging: "Thinking about the layout…",
  refresh: "Refresh live data",
  addBlock: "Add a block",
  emptyCanvases: "No canvases yet",
  emptyCanvasesBody: "Create one. It starts with your priority sources and a coding panel.",
  settingsLead: "Role, default coding assistant, what today’s canvas should favor, and each saved layout. View, edit, or delete them here.",
  role: "Role",
  assistant: "Default coding assistant",
  priorities: "Favor on a new today-canvas",
  language: "Language",
  save: "Save",
  restore: "Restore this layout",
  connectLead: "Connect my calendar, mail, or other apps. Without a cloud account, use the demo data or upload a file.",
  demo: "Demo data",
  upload: "Upload",
  google: "Use my own Google account",
  mcp: "More sources later",
  codingTitle: "Coding",
  connectAssistant: "Connect",
  disconnect: "Disconnect",
  folder: "Folder",
  askAssistant: "Ask my coding assistant to handle this folder",
  useClaude: "Use the Claude I am already logged into",
  useCodex: "Use the Codex I am already logged into",
  useMock: "Local demo assistant",
  allow: "Allow once",
  reject: "Reject",
  confirmWrite: "Review the diff before any file change",
  loading: "Opening the canvas…",
  retry: "Retry",
  withPriorities: "Include what today should prioritize",
  withCoding: "Include a coding panel",
  cancel: "Cancel",
  confirmDelete: "Delete this canvas? Its layout and coding notes go with it.",
  noProposal: "No arrangement is waiting for confirmation.",
  sources: "Source",
  back: "All canvases",
};

const dictionaries = { zh, en };

export type MessageKey = keyof typeof zh;
export type Locale = "zh" | "en";

const I18nContext = createContext<{ locale: Locale; t: (key: MessageKey) => string }>({
  locale: "zh",
  t: (key) => zh[key],
});

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const table = dictionaries[locale] ?? zh;
  return (
    <I18nContext.Provider value={{ locale, t: (key) => table[key] ?? zh[key] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
