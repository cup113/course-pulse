# CoursePulse

把每一分算清楚的课程成绩册。按课程记录考核分项、权重、状态、实际分数或分数区间，以及考核时间、地点和 DDL；每门课独立给出最终分数预测，不提供跨课程的学期总览。

![CoursePulse 课程成绩册](design/app-desktop.png)

## 功能

- **一张紧凑成绩册**：课程与学分合并在一列，考核分项、权重、状态、分数 / 70% 预估、考核时间 / 地点 / DDL 各占一列。
- **三种分项状态**：`已公布`（填写实际分数）、`未公布`（成绩待公布）、`未完成`（待提交 / 待考试）。后两种使用三点估分，不要求一个确定分数。
- **逐门课程的预测**：每门课显示 `70% 预测区间`、迷你分布、`P1 / 中位 / P99`，以及已公布 / 未公布 / 未完成的权重拆分；鼠标悬停在 `70%` 标记上可看到区间含义。
- **课程与分项管理**：点击课程名打开编辑窗口，修改课程名称和学分；在同一个窗口里添加、编辑、移除考核分项。点击分项右侧的铅笔图标可单独编辑分项。
- **固定排序**：学分从高到低；学分相同的课程按课程名（中文拼音）排序。没有排序按钮。
- **本地优先**：所有数据只保存在当前浏览器的 `localStorage`，不发送到服务器。可以导出 JSON 手动备份，或导入之前导出的 JSON（覆盖前会要求确认）。导入会校验字段、权重、三点估计顺序和考核时间。
- **响应式**：手机上表格可横向滑动，并固定课程列；编辑窗口在手机上占满全屏。

## 估分方法

未公布 / 未完成的分项填写三个分位点：**保底 P15、预期 P50、冲高 P85**。新建分项时默认参考本课程已公布分项的加权平均（没有已公布成绩时使用 72 / 82 / 90），也可以手动修改或点击“参考已公布成绩填入”。

每门课独立模拟 **20,000 次**：

1. 已公布分项直接使用实际分数。
2. 未公布 / 未完成分项按以下方式抽取一个分数：
   - 相邻分位点之间拟合一段正态分布：`σ = (v₂ − v₁) / (z₂ − z₁)`，`μ = v₁ − σz₁`，其中 `z` 是标准正态分位点；
   - 随机抽取的分位落在一段内时，按对应的截断正态分布取值，并截断到该段的两个端点；
   - 低于 P15 或高于 P85 时复用最近一段的斜率外推，分别截断到 `[0, P15]` 和 `[P85, 100]`。
3. 按分项权重加权得到课程分数；权重合计不是 100% 时按已设权重的相对比例折算，权重合计为 0 时不生成预测。
4. 对 20,000 个结果排序，得到 **70% 预测区间（P15–P85）**、**中位 P50** 和 **尾部参考 P1 / P99**。

随机种子由课程 ID 固定生成，所以同一份数据每次计算出的区间一致。预估只作参考，不是成绩承诺。

估算思路参考 [cup113/G-Score](https://github.com/cup113/G-Score) 的百分位分段正态建模和 Monte Carlo 模拟，并从高考小题的七个分位点简化、重新设计为适合课程分项的三点估计。本项目为独立实现，未复制其代码；G-Score 以 AGPL-3.0 发布。

## 开发

环境：Node.js 24、pnpm 12（项目的 `package.json` 已声明版本要求）。

```sh
pnpm install
pnpm dev
```

打开终端里显示的本地地址（默认 `http://localhost:5173`）。

```sh
pnpm build       # 生成静态站点到 build/
pnpm preview     # 预览生产构建
pnpm check       # svelte-check 类型与可访问性检查
pnpm run test:unit --run
pnpm run test:e2e:local   # 使用已安装的浏览器运行；Windows 上使用本机 Edge
pnpm run test:e2e         # 先运行 playwright install，再跑端到端测试
pnpm lint        # Prettier 检查 + ESLint
pnpm format      # 格式化
pnpm run verify  # 类型检查 + 单元测试 + 端到端测试 + lint
```

`scripts/shoot.mjs` 和 `scripts/qa-shots.mjs` 是开发时的截图辅助脚本（`pnpm run shots`、`pnpm run qa:shots`）。

## 代码结构

```
src/
├── routes/
│   ├── +page.svelte           # 成绩册、顶部操作、弹窗状态、导入导出
│   ├── layout.css             # 全局视觉、表格、弹窗与响应式样式
│   └── page.svelte.e2e.ts     # Playwright 端到端流程
└── lib/
    ├── estimation.ts          # 三点采样、分段正态、Monte Carlo、统计和默认估分建议
    ├── sparkline.ts           # 把模拟直方图转成迷你分布 SVG
    ├── schema.ts              # 导入 / 存储数据校验与导出信封
    ├── gradebook.ts           # 固定排序、权重和学分汇总
    ├── format.ts              # 分数、日期、相对 DDL 和事件列展示
    ├── sample-data.ts         # 首次载入的四门示例课程
    ├── store.svelte.ts        # localStorage 状态
    ├── types.ts
    └── components/
        ├── CourseEditor.svelte   # 课程列表视图 + 分项表单
        ├── ForecastCell.svelte   # 预测区间、分布、P1/中位/P99、权重条
        ├── TimeCell.svelte       # 时间 / 地点 / 相对 DDL
        ├── Dialog.svelte         # 原生 <dialog> 封装
        ├── ConfirmDialog.svelte
        └── MethodDialog.svelte   # 估分方法说明与参考出处
```

设计迭代记录在 `design/`，最终采用的方向见 [round-a-v3.html](design/round-a-v3.html)。该文件是验收前的设计记录，仍保留三段式权重说明；最终实现已按验收反馈简化为“其中 N% 已公布”，以实际界面为准。

## 数据格式

导出文件是一个带版本号的 JSON 信封：

```json
{
	"app": "coursepulse",
	"version": 1,
	"exportedAt": "2026-12-28T13:45:00.000Z",
	"courses": [
		{
			"id": "course-example",
			"name": "课程名称",
			"credits": 3,
			"items": [
				{
					"id": "item-example",
					"name": "期末论文",
					"weight": 40,
					"status": "upcoming",
					"score": null,
					"estimate": { "low": 82, "likely": 88, "high": 93 },
					"dueAt": "2027-01-08T15:59:00.000Z",
					"location": "学习通"
				}
			]
		}
	]
}
```

`status` 可以是 `published`（已公布）、`pending`（未公布）或 `upcoming`（未完成）。已公布分项的 `score` 必填；未公布 / 未完成分项的 `estimate` 必填且必须满足 `low ≤ likely ≤ high`。`dueAt` 和 `location` 可选。
