import type { CalendarEvent, MailItem, NoteItem, Sheet, TaskItem } from "@/lib/types";
import { atShanghai, dayKey } from "./time";

export const DEMO_CALENDAR = "demo-calendar";
export const DEMO_MAIL = "demo-mail";
export const DEMO_TASKS = "demo-tasks";
export const DEMO_SHEET = "demo-sheet";

export function demoEvents(now: Date): CalendarEvent[] {
  const day = dayKey(now);
  const items: Array<[number, number, number, string, string]> = [
    [9, 30, 10, "站会：对齐今天要推进的三件事", "线上"],
    [14, 0, 15, "和设计对一下画布上的信息架构", "会议室 B"],
    [16, 30, 17, "看本周表格里标成重点的行", ""],
    [19, 0, 20, "读书：把白天没看完的材料补上", ""],
  ];
  return items.map(([hour, minute, endHour, title, location], index) => ({
    id: `demo_evt_${index}`,
    title,
    start: atShanghai(day, hour, minute).toISOString(),
    end: atShanghai(day, endHour, minute).toISOString(),
    location,
    sourceId: DEMO_CALENDAR,
  }));
}

export function demoMail(now: Date): MailItem[] {
  const day = dayKey(now);
  return [
    {
      id: "demo_mail_1",
      from: "周报小组",
      subject: "请在下班前交一版今日进展",
      snippet: "三段就够：做了什么、卡在哪里、明天第一件事。",
      at: atShanghai(day, 8, 40).toISOString(),
      sourceId: DEMO_MAIL,
    },
    {
      id: "demo_mail_2",
      from: "财务",
      subject: "报销材料缺一张行程",
      snippet: "把今天下午的外出行程补在表格最后一行即可。",
      at: atShanghai(day, 11, 15).toISOString(),
      sourceId: DEMO_MAIL,
    },
    {
      id: "demo_mail_3",
      from: "自己",
      subject: "别忘了把编程笔记收进画布",
      snippet: "文件夹还开着，改文件之前先看差异。",
      at: atShanghai(day, 13, 5).toISOString(),
      sourceId: DEMO_MAIL,
    },
  ];
}

export function demoTasks(): TaskItem[] {
  return [
    { id: "demo_task_1", title: "把今天下午的两场会准备好材料", done: false, sourceId: DEMO_TASKS },
    { id: "demo_task_2", title: "回复周报邮件，先列三条", done: false, sourceId: DEMO_TASKS },
    { id: "demo_task_3", title: "核对表格里负责人一列", done: false, sourceId: DEMO_TASKS },
    { id: "demo_task_4", title: "早上的站会已开完", done: true, sourceId: DEMO_TASKS },
  ];
}

export function demoSheet(): Sheet {
  return {
    id: DEMO_SHEET,
    name: "本周重点",
    sourceId: DEMO_SHEET,
    columns: ["事项", "负责人", "状态", "备注"],
    rows: [
      ["画布信息架构", "自己", "进行中", "今天下午和设计对"],
      ["周报三段", "自己", "未开始", "下班前"],
      ["报销行程", "自己", "缺材料", "补在最后一行"],
      ["编程笔记", "自己", "待确认", "改文件前先看差异"],
    ],
  };
}

export function demoNotes(): NoteItem[] {
  return [
    {
      id: "demo_note_1",
      text: "演示笔记服务：可以把更多数据源以后再接进来。",
      sourceId: "demo-notes",
    },
  ];
}
