# Compose Timeline / 拾历

把多个网页里的事件采集成时间线卡片，本地汇编成一份按年月分组、每条带来源编号的可读文档。第三系列「拾 Compose」第三款。

**一句话**：从网页采事件 → 确认或补全日期 → 自动按年月编排 → 导出带来源的 Markdown / HTML 时间线——全程在本机完成。

---

## 与拾程 Extract Events 的边界

- **拾程**：单页事件 → ICS 日历，喂给日历软件。
- **拾历**：多源事件 → 时间线文档，给人读。输入粒度（多页）与交付物（可读文档）都不同。

## 与竞品的差别

时间线工具本身是红海（Diagramium、Timeline Maker Pro 等），但它们的输入几乎都是手工录入或 CSV 导入；浏览器扩展里的时间线产品记录的是浏览行为，不是网页内容里的事件。拾历的切口：

- **采集入口**：从 schema.org/Event、微数据、页面元信息里读事件，一页可采多条；选中文字也可作为事件采集
- **不猜日期**：结构化数据给出的日期直接使用；缺失或推断的日期进入「日期待确认」分组，提供页面里的日期候选供你选用，但绝不自动插入
- **交付物是文档**：按年月分组的时间线，每条附来源编号与采集日期，而非可视化图表（图表交给 Diagramium）

注：该细分需求强度待市场验证，属于"切口明确、市场待验证"型产品。

## 功能

- **事件采集**：JSON-LD Event 递归解析（覆盖 `@graph` / `@type` 数组 / `subEvent`），微数据与 OpenGraph 回退；右键采选中文字生成事件卡；按「URL + 标题 + 日期」去重
- **事件卡**：标题、日期（支持范围）、地点、描述、来源站点与时间；可编辑、启用/停用、手动排序；来源类型徽章（JSON-LD / META / DOM / SELECTION）
- **日期确认**：日期缺失或来自推断时标为「待确认」；页面文本里扫到的日期片段作为可点击候选，采用后即确认
- **编排**：时间正序 / 倒序 / 手动顺序；无日期事件始终排在末尾，不猜测位置
- **汇编**：按年月生成目录锚点；每条事件带编号来源；可开关目录与来源清单
- **导出**：Markdown（.md）与 HTML（自带时间轴样式、可打印为 PDF）；可复制 Markdown

## 权限设计（审核友好）

| 权限 | 用途 |
|---|---|
| `activeTab` `scripting` | 点击采集时只读注入，读取页面已有结构化数据与元信息 |
| `storage` | 存事件卡与时间线草稿 |
| `downloads` | 保存 .md / .html |
| `contextMenus` | 右键采集选中文字 |

另有 `sidePanel` / `tabs` 用于打开侧栏。**零 host 权限、零可选权限**——不 fetch 任何页面，不上传任何内容。

## 快捷键与 ID

- 快捷键：**Alt+Shift+T**
- Firefox ID：`compose-timeline@localfirst.dev`

## 开发

```bash
npm install
npm run typecheck        # tsc 严格模式
npm run build:all        # Chrome + Firefox 双产物
node build.mjs --out=dist-opera --no-minify   # Opera 未压缩产物
npm run pack             # 四渠道 zip
node scripts/pack-source.mjs                  # 源码包
node scripts/make-icons.mjs                   # 纯代码绘制图标
node scripts/make-store-shots.mjs             # 四张商店宣传图
node scripts/verify-preview.mjs               # 预览主链路自动验证（需本机 Chrome）
```

预览：`python -m http.server 9361` 后访问 `preview/index.html`；`?view=preview` 跑采集→汇编预览全链路，`?lang=zh` 切中文，`?ads=0` 关赞助位。

## 目录

- `src/reader.ts` — 注入脚本，只读抓 JSON-LD / 微数据 / 元信息 / 日期候选
- `src/lib/event-parser.ts` — 从拾程移植的 Event 解析器，支持一页多事件与无日期事件
- `src/lib/store.ts` — 事件卡本地库、去重、排序、年月分组
- `src/lib/composer.ts` — 时间线汇编：年月锚点、待确认分组、编号来源、Markdown/HTML 生成
- `src/views/list.ts` — 事件 / 预览双页主界面

## 明确不做

- 不做可视化时间线图表（Diagramium 已做得更好）
- 不做 ICS 导出（拾程的职责）
- 不做 AI 摘要、去重判断、事件真伪判断
- 不猜日期：没有就是没有，由你决定
- 不做账号、云同步、跨设备

## 发布状态

四渠道包 + 源码包 + 四张商店图齐备；已纳入 `release-kit/` 作为第十二款发布材料。商店上传需账号持有人登录。
