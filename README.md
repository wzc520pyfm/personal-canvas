# Personal Canvas

暂定名称。这是一块给自己用的工作画布：同一块板子上可以放日程、邮件或任务、表格，以及一个编程面板。界面以中文为主，设置里可以切到英文。

没有正式产品名，界面和本文都只用 **Personal Canvas** 这个工作标题，并标成「暂定名称」。

This is a self-hosted personal board. The same canvas holds everyday work widgets and a coding panel. The interface is Chinese first, with an English toggle. The name above is a working title only.

## 不登录也能走完的演示

不需要任何云账号或密钥。

```bash
npm install
npm run dev
```

浏览器打开 [http://127.0.0.1:43123](http://127.0.0.1:43123)。

1. 打开已经放好的画布「今天」。上面有演示日程、表格「本周重点」、任务，以及编程面板。演示日程按亚洲/上海的「今天」生成，所以「今天下午」每天都对得上。
2. 在底部输入：`把今天下午的日程和这张表放在一起`，点「让画布排布」。画布先不动，上面会出现一块建议。点「应用到画布」之后位置才会变。顶栏的「记住这个布局」会把当前排布记成一条记忆；这块画布已经有记忆时，按钮写成「更新这个布局」，再点会改同一条。到「记忆」页可以查看、修改或删除。
3. 也可以直接拖标题条。拖完会写进这块画布，下次打开还在。拖动和确认排布都不会再弹出询问。要记成一条可删除的布局记忆，用顶栏那个按钮。
4. 编程面板选「本地演示助手」，文件夹保持 `demo-workspace`，点「连接」。输入框里的示例会要求先给你看差异。拒绝则文件不变；允许后才会写入 `notes.md`。
5. 「连接」页可以上传 `fixtures/sample.ics` 或 `fixtures/sheet.csv`。演示笔记服务也在这一页，追加笔记前会再问一次。

数据写在本机 `data/store.json`（已忽略，不进 git）。删掉这个文件会在下次启动时重新放上示例画布。

部署到 Vercel 时不是这样。Serverless 函数的当前目录是只读的 `/var/task`，在那里创建 `data/` 会得到 `ENOENT`，站点原先因此打不开。这种环境下不再写磁盘，而是在当前函数进程的内存里放同一套示例画布（「今天」和「周报草稿」），页面可以打开。这块内存只跟着这一次函数实例：冷启动、实例回收，或请求落到另一台实例上，画布会回到刚种下的示例。拖动、确认排布、记忆、上传和 Google 令牌都不会留下来，令牌也不会写到部署机器的磁盘上。本机 `npm install && npm run dev` 仍把数据写到仓库里的 `data/`（含 `data/secrets.json`）。`DATA_DIR` 指向一个真正可写的目录时，同样继续写文件。

On Vercel the serverless filesystem cannot create `data/`, so the deployment keeps that demo board in memory for the current function instance only. Self-hosting still writes `data/store.json` and `data/secrets.json` on disk.

## 本地运行

需要 Node.js 22 或更新版本。

```bash
npm install
npm run dev      # http://127.0.0.1:43123
npm test
npm run lint
npm run build
npm start
```

可选环境变量见 `.env.example`。复制成 `.env.local` 后由 Next.js 读入。没有这些变量时，演示路径仍然可用。

## 画布在记什么

- 多块画布：新建、改名、复制、删除、切换。
- 工作布局会在拖动或确认排布后写入画布，第二天打开还在。
- 顶栏的「记住这个布局」另外记一条可删除的记忆。这块画布已经有布局记忆时，按钮写成「更新这个布局」，再点会更新同一条，不会另存一份，也不会移动画布上的块。拖动和确认排布都不会自动询问。
- 左侧工具可以拖到画布上放下。单击只是拿起，指针旁会跟着一块预览，再到画布上点一次才放下。按 Esc，或再点同一个工具，会取消。
- 记忆页列出角色、默认编程助手、今天优先看的信息类型，以及每块画布记住的布局。都可以查看、编辑、删除。删掉角色记忆后，角色会清空。
- 新建画布时可以选择带上「今天优先看」的那些块，以及编程面板。

## 排布助手

底部那一句自然语言由本地规则理解，不调用付费模型。它会生成 [A2UI](https://a2ui.org/) v1.0 消息，由 `@a2ui/react` 画成格子里的块，而不是在白板上自由涂画。

已经能识别的说法包括：

- `把今天下午的日程和这张表放在一起`
- `生成今天的清单和日报`
- `把编程面板放在底部`

清单、简报、日程、邮件、表格、任务、笔记和「排布记录」都是 A2UI 表面。清单的勾选会写回本地，刷新后还在。简报在每次打开时按当前数据重画。

还没有接一个通用大模型。认不出的句子不会移动画布，只会说明可以怎么说。

## 连接日历、邮件和表格

产品里的说法是「连接我的日历 / 邮件 / 应用」。一块画布可以同时用来自不同来源的块，每一块也能改来源。

| 方式 | 状态 |
| --- | --- |
| 演示日历、邮件、任务、表格 | 可用，标成演示数据 |
| 上传 ICS / CSV | 可用，见 `fixtures/` |
| 你自己的 Google 日历、Gmail（只读） | 代码是真的，需要你自己的 OAuth 客户端 |
| 本地 MCP 进程 | 可用。仓库里带了一个演示笔记服务 |

Google 不使用本项目的账号。在 Google Cloud 建一个 OAuth 客户端，类型选 Web，重定向 URI 填：

`http://127.0.0.1:43123/api/connectors/google/callback`

然后在 `.env.local` 里写上 `GOOGLE_CLIENT_ID` 和 `GOOGLE_CLIENT_SECRET`。日历按钮申请 `calendar.readonly`，邮件按钮申请 `gmail.readonly`。令牌只放在本机 `data/secrets.json`。

打开画布时会尝试刷新已经连上的 Google 和 MCP 来源。失败会留在连接页的状态里，不会悄悄改布局。

MCP：连接页的「连接演示笔记服务」会启动 `scripts/demo-mcp-server.mjs`（stdio，`tools/list` 与 `tools/call`）。读取 `list_notes` 直接执行；`add_note` 必须在对话框里确认。自定义来源填可执行文件的绝对路径和参数。

## 编程面板

界面上写的是「使用我已登录的 Claude / Codex」或「请我的编程助手处理这个文件夹」。主界面不出现协议名字。

底层是 [Agent Client Protocol](https://agentclientprotocol.com/) v1，JSON-RPC，经标准输入输出连接子进程：

- 本地演示：`node scripts/mock-coding-agent.mjs`。不需要登录。改文件前会发权限请求，并带上 diff。
- Claude：默认 `npx --yes @agentclientprotocol/claude-agent-acp`。用你本机已经登录的 Claude Code。可用 `CODING_ASSISTANT_CLAUDE_COMMAND` 换成别的命令（空格分隔，不经过 shell）。
- Codex：默认 `npx --yes @agentclientprotocol/codex-acp`，同样可用 `CODING_ASSISTANT_CODEX_COMMAND` 覆盖。

客户端会先 `initialize`（协议版本 1），再 `session/new`。任何写入都要先给你看差异：助手发出的权限请求，以及 `fs/write_text_file`，都会停住等你点允许或拒绝。读文件只允许当前文件夹之内。会话记录保存在这块画布上；进程本身在服务重启后需要重新连接。

如果这台机器上没有登录过的 Claude 或 Codex，请用「本地演示助手」。云端构建环境也是这样。

## 还没做的部分

- 排布助手没有外接大模型，只识别上面那类句子。
- 不发送邮件，也不改 Google 日历。写操作默认先确认。
- 编程助手不会替你完成登录。终端登录要在你自己的机器上做。
- 没有多人协作，也没有一键生成并托管一个新应用。
- 草图组件没有放进这一版。布局用的是 MIT 许可的 `react-grid-layout`，不是整站套一个现成白板。

## 外观

画布的视觉语言参考 [Orkestrai](https://orkestrai.app/en) 0.43 的画布壳（Apache-2.0）：深色底板、半透明玻璃顶栏、左侧工具轨、底部消息条、节点卡片、缩放和缩略图。本应用仍叫 Personal Canvas，不使用对方的名称、标志或品牌图标。

抄来的是配色、玻璃表面和节点尺寸这些已公开的视觉规则，写在 `src/app/canvas-chrome.css`，并标明改过。没有搬他们的组件、仓库或品牌目录。格子仍是 react-grid-layout，块仍是本应用自己的日程、表格、任务、简报和编程面板。说明见 `THIRD_PARTY_NOTICES.md` 和 `third_party/orkestrai/NOTICE`。

## 许可

本仓库使用 MIT，见 `LICENSE`。A2UI 相关包是 Apache-2.0，许可证副本在 `third_party/a2ui/`。画布外观参考 Orkestrai（Apache-2.0）。`react-grid-layout` 是 MIT，`diff` 是 BSD-3-Clause。说明见 `THIRD_PARTY_NOTICES.md`。
