---
phase: 261208-wrm-fitness-estimated-pb-bodyweight-pull-up
reviewed: 2026-12-10T00:00:00Z
depth: quick
files_reviewed: 14
files_reviewed_list:
  - us-journey-tracker.html
  - tests/README.md
  - tests/cloud/account-data.spec.ts
  - tests/cloud/fitness-sync.spec.ts
  - tests/cloud/plan-editor-fit.spec.ts
  - tests/e2e/data/plan-normalize.spec.ts
  - tests/e2e/fitness/charts-data.spec.ts
  - tests/e2e/fitness/charts.spec.ts
  - tests/e2e/fitness/goals.spec.ts
  - tests/e2e/fitness/pb.spec.ts
  - tests/e2e/fitness/units.spec.ts
  - tests/support/constants.ts
  - tests/support/fitness.ts
  - tests/support/strings.ts
findings:
  critical: 0
  warning: 3
  info: 4
  total: 7
status: issues_found
---

# Quick 261208-wrm: 代码审查报告

**审查时间：** 2026-12-10
**深度：** quick（按任务说明改为读 `git diff 2576da7..HEAD` 的改动块和它们周围的代码；没有运行 Playwright 套件）
**审查文件数：** 14
**状态：** issues_found

## 摘要

审查范围是估算 PB（Wathan）、`state.body` 体重记录、自重动作按「体重 + 配重」估算、趋势图默认估算 PB、计划 `bw` 标记和低目标提示。

没有发现严重问题（Critical）。逐项核对的结果：

- **转义**：新增的 `innerHTML` 模板里，用户文字（计划单位 `L.unit`、力量项名称）都经过 `esc()`。`T_FW_PB*` 拼出的整行文字在最外层 `esc()` 一次，没有二次转义，也没有漏掉。`T_FC_MNOTE*` 和 `T_FL_BW*` 是常量。
- **normalize / 导入**：`normalize` 里的 `body` 是只读过滤，输出新对象不改数值，重复执行结果相同，没有丢数据的路径。`importProblem` 对 `body` 的校验和 `reviews` 一致。
- **换算和取整**：`kg` 固定存储，存入时 `woR2(wuConv(n,u,"kg"))`，显示用 `wuIn` 取回。我手算了 `pbOf(70,8/10/12/15/20)`，测试里的 89.4 / 94.3 / 99 / 105.6 / 115.1 都对（CONTEXT 里写的 115.2 只是约数）。`pbOf(1000,999)=2049.2` 也对。
- **同步键和撤销**：`commit(["body:"+date], fn)` 的 `fn` 只碰这一天，重复执行结果相同，撤销闭包带着旧值。`touched` 只用来计数，新前缀不需要登记。
- **云端门控**：`#fl-bw` 带 `data-fl`，被 `GATE_BLOCK` 拦住，门控期间不能写。
- **应用哈希基线**：`APP_SHA256` 与当前 `us-journey-tracker.html` 的 sha256 一致。

下面三条 Warning 都是「没有体重」或「手填旧点」这类边角路径上，卡片或趋势图可能给出口径不一致的数字，和 CONTEXT 里「没有体重时不能显示错的数字」「卡片永远是曲线上的点」这两条要求有出入。

## Warnings

### WR-01: 自重动作没有体重时，卡片大数字显示的是配重，却对着总重量目标

**文件：** `us-journey-tracker.html:1003-1005`（`liftNow` 的 need 分支）和 `us-journey-tracker.html:2975-2980`（`renderFw`）

**问题：** 自重动作有训练记录但一条体重也没有时（`D.bw==="need"`），`liftNow` 返回最近一次训练里最重一组的配重 `v`。卡片仍然把它当大数字显示（例如「5 kg」），旁边是「目标 100 kg」，只是隐藏了进度条和百分比，并多一行「记一次体重后，才能按「体重 + 配重」估算」。CONTEXT 规定「没有任何体重记录时……保持现在的退路（按次数显示），不能显示错的数字」。配重 5 kg 对着总重量目标 100 kg，会被读成「这个动作只有 5 kg」。`pb.spec.ts:134-136` 把 `v: 5, need: true` 固定成了预期，所以测试不会发现这一点。徒手（配重 0）时还有「徒手完成，最多 N 次」那一行，所以显示「0 kg」问题不大；有配重时才有问题。

**修复：** need 状态下不要显示重量大数字。可以把大数字换成次数，例如「最多 N 次」，或者留空并只保留提示行。示例：

```js
// renderFw：need 时大数字用次数
const big = v.need ? esc(v.reps) + "<small> 次</small>" : esc(wuMain(v.v,L.unit,u)) + "<small> " + esc(wuLbl(L.unit,u)) + "</small>" + wuAltH(n,L.unit,u);
```

同时把 `pb.spec.ts:134-136` 和 `goals.spec.ts:150` 的期望改成和新显示一致。

### WR-02: 同一天有多条手填旧点时，卡片取最大值，趋势图只画第一条

**文件：** `us-journey-tracker.html:1009`（`liftNow` 的 `D.hist.forEach`）和 `us-journey-tracker.html:1038`（`seriesOf` 的 `have` 去重）

**问题：** 代码注释说「卡片的数永远是估算曲线上的一个点」。但 `liftNow` 对每一条没有训练的手填点都调用 `take`，同一天有两条手填记录时取较大的那条。`seriesOf` 用 `have.add(h.date)` 去重，同一天只画数组里的第一条。第二条更大时，卡片的数在曲线上找不到对应的点。旧版 Artifact 同一天多次保存力量值是可能的，所以不只是理论情况。测试里没有这个用例。

**修复：** 两边用同一种去重。更简单的是让 `liftData` 的 `hist` 在返回前按日期合并，同一天只保留最大的 `v`：

```js
// liftData 里，hist 生成之后
const byDate=new Map();
hist.forEach(h=>{const o=byDate.get(h.date);if(!o||h.v>o.v)byDate.set(h.date,h)});
const histU=[...byDate.values()];
```

之后 `liftNow` 和 `seriesOf` 都读 `histU`，并补一条「同一天两条手填点」的用例。

### WR-03: 自重动作没有训练、没有体重、只有手填旧点时，这些点按配重原样显示，对着总重量目标

**文件：** `us-journey-tracker.html:989`（`liftData` 的 `need`）、`us-journey-tracker.html:1038`（`seriesOf` 的手填点）、`us-journey-tracker.html:999-1002`（`liftNow` 无训练回落到 `cur` / `def`）

**问题：** `need` 只在 `days.length>0` 时成立。如果自重动作（例如服务器上老计划里的 `pull`）只有手填旧点（`s.lifts.pull.hist` / `cur`，旧口径是附加配重）、没有训练也没有体重，会出现：

- 趋势图的 `mode` 是 `weight`，旧点按原值（配重）画成空心点，对着总重量目标；
- 卡片回落到 `cur` / `def`，按旧配重值算百分比，例如 `cur=4` 对目标 100 显示 4%。

一旦有了训练和体重，这些旧点会被当成「体重 + 配重」换算，口径就变了：同一个手填点先画成 4，记了体重后变成 74。CONTEXT 只要求「不丢数据」，但「没有体重时不显示错的数字」同样适用于这里。

**修复：** 让 `need` 也覆盖「自重动作有手填点但没有体重」的情况（`bwl&&!ks.length&&(days.length||hist.length)`），或者没有体重时不画自重动作的旧点。`SUMMARY` 里也要写明这种口径变化。

## Info

### IN-01: 改体重只有「删除」可以撤销，覆盖一个已有的值没有撤销

**文件：** `us-journey-tracker.html:2917-2941`（`flBodySave` 的保存分支）

**问题：** 清空输入框会删除当天体重，并带撤销 toast。把 70 改成 7（少打一位）会直接覆盖，toast 里没有撤销。体重会影响所有自重动作的历史点，覆盖错了的代价比删除大。

**修复：** 保存分支在 `old!==null` 时也给一个「撤销」，闭包里带着 `old`，用 `bodyPut(s,date,old)` 还原。

### IN-02: 导入的摘要和确认框没有提到体重

**文件：** `us-journey-tracker.html:1234-1235`（导入统计）、`us-journey-tracker.html:2089` 和 `2102`（确认框行）

**问题：** 导入会整体替换 `state`。训练天数有 `T_IMP_WO` 单独一行，体重没有。导入一个没有 `body` 的旧备份会把现有体重全部清掉，确认框里看不出来。另外 `importProblem` 只要 `body` 里有一个非日期键就整个文件报「文件格式不对」，而 `normalize` 本来会自己丢掉坏键，两处宽严不一致（和 `reviews` 的写法一致，所以不算新增缺陷）。

**修复：** 在导入统计里加 `body: Object.keys(bodyMap(s)).length`，大于 0 时多一行「体重记录 N 条」；`importProblem` 对 `body` 的校验是否保留，由所有者决定。

### IN-03: 计划编辑页里勾选再取消自重标记，会让没有 `bw` 字段的力量项显示为「有改动」

**文件：** `us-journey-tracker.html:4014`（`peRoot` 的 `input` 处理 `p[2]==="bw"`）

**问题：** 没有 `bw` 字段的 `pull` 显示为已勾选（兜底）。取消再重新勾选后，草稿里是 `bw:true`，原计划里是 `undefined`，`canon` 比较不相等，页面显示有未保存的修改，实际含义没变。

**修复：** 勾选回到和兜底一致的状态时，如果原项没有 `bw` 字段就 `delete L.bw`。

### IN-04: `pb.spec.ts` 里有一处固定等待

**文件：** `tests/e2e/fitness/pb.spec.ts:256`

**问题：** 用 `waitForTimeout(800)` 验证「出错时什么都没保存」，依赖防抖（600 ms）比 800 ms 短。这是一条「没有发生」的断言，换用 `expect.poll` 也做不到更准，但机器慢时它不会变得更可靠。其余断言都用具体值（`toEqual` / `toBe`），没有发现过弱的断言。

**修复：** 可以保留，在注释里写明它依赖 `persist` 的 600 ms 防抖；也可以改成先 `app.saved()` 取一次，再触发一次别的保存并 `expectSaved`，确认没有带上 `body`。

---

_审查：2026-12-10_
_审查者：Claude (gsd-code-reviewer)_
_深度：quick_
