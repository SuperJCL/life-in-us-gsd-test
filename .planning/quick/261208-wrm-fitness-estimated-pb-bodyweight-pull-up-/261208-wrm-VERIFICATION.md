---
phase: quick-261208-wrm
verified: 2026-12-10T00:00:00Z
status: passed
score: 9/9 must-haves verified
covered_files:
  - ".planning/quick/261208-wrm-fitness-estimated-pb-bodyweight-pull-up-/261208-wrm-PLAN.md"
  - ".planning/quick/261208-wrm-fitness-estimated-pb-bodyweight-pull-up-/261208-wrm-SUMMARY.md"
  - "tests/e2e/fitness/pb.spec.ts"
  - "tests/support/constants.ts"
  - "us-journey-tracker.html"
covered_digest: "v4:sha256:5711d95a676ac0d13b74b3324daefb3dcdfb1e28d8cff2e50ae1e0dfec0b77a4"
behavior_unverified: 0
overrides_applied: 0
re_verification: false
advisory:
  - finding: "同一天有两条手填旧点时，卡片取较大的一条，趋势图只画数组里的第一条（审查 WR-02，已用 node 复现：卡片 130，图上 2026-11-01 是 100）"
    category: other
    reason: "只影响旧版 Artifact 留下的手填历史（现在的代码不再写 hist）；修复是在 liftData 里按日期合并，补一条用例"
    evidence_status: "node 复现"
  - finding: "自重动作没有训练、没有体重、只有手填旧点时，卡片按 cur 显示（例如 4 对目标 100 = 4%），图上旧点按配重原样画（审查 WR-03，node 复现）"
    category: other
    reason: "plan 的 need 状态只在有训练时成立；影响面是只有手填旧点的自重动作，所有者已有训练记录时不会遇到"
    evidence_status: "node 复现"
  - finding: "need 状态下卡片大数字仍显示最近一次的最重配重（例如 5 kg 对目标 100 kg），只是去掉了进度条和百分比并加提示行（审查 WR-01）"
    category: other
    reason: "这是 PLAN 明确写下的决定（OQ-3，真值 3 要求「5 kg × 8 没体重时卡片显示 5、图显示 8 次，绝不是 6.4」），代码完全按此实现；是否改成显示次数留给所有者"
    evidence_status: "代码与 PLAN 一致，node 复现"
---

# 快速任务 261208-wrm 验证报告

**任务目标：** 健身页的力量目标和趋势图改用「估算 PB（单次最大）」：Wathan 公式（1 次取实际重量，不封顶）；新增体重记录；引体等自重动作按「体重 + 配重」估算；力量目标卡只显示历史最好的估算 PB；趋势图默认看估算 PB。
**验证时间：** 2026-12-10
**状态：** passed（有 3 条非阻塞提示，见下）
**重新验证：** 否，首次验证

验证方法：读 `git diff 2576da7..HEAD` 涉及的代码，不信任 SUMMARY；把 `us-journey-tracker.html` 里的纯函数（`pbOf`、`isBw`、`bodyKeys`/`bodyPick`、`liftData`、`liftNow`、`tgtLow`、`seriesOf`，第 913–1042 行）原样抽出，用 node 在合成数据上实算；按要求没有运行 Playwright，只用 `npx playwright test --list` 核对用例数量和标题。

## 目标达成情况

### 可观察的真值

| # | 真值 | 状态 | 证据 |
|---|------|------|------|
| 1 | [卡片] 大数字 = 截至今天所有训练里估算 PB 最高的一个，进度条按它和目标的比值，「最近一次训练」仍显示，新增「估算依据」说明 | ✓ VERIFIED | `liftNow`（第 999–1011 行）遍历 `liftData` 的所有组取 `pbOf` 最大值（平手取最早），返回 `date` 为最近训练日、`pb` 为依据；`renderFw`（第 2975–2980 行）用 `liftNow(state,L,today())` 渲染大数字和进度条，并输出 `T_FW_LAST` 与 `T_FW_PB` 两行。node：100 kg×5 次的深蹲 = 116.6，另有手填 130 时卡片 = 130、依据 `old:true` |
| 2 | [自重] 有体重时每组按体重 + 配重计；70 kg、徒手 8 次 = 89.4，10 次 = 94.3 | ✓ VERIFIED | node 实算：体重 70、2026-10-10 徒手 8 次、2026-12-08 徒手 10 次，卡片 `v=94.3`（依据 `{w:0,r:10,b:70}`），e1rm 图两个点 89.4 / 94.3，最大重量图 70/70，总训练量 560/700。`pbOf(70,[8,10,12,15,20])` = 89.4/94.3/99/105.6/115.1，与 PLAN 一致（CONTEXT 的 115.2 只是约数）。lb 单位：70 kg 换成 154.32 lb，8 次得 197。`isBw` 对 `bw:true` 和（`bw` 缺失且 id 为 `pull`）为真 |
| 3 | [自重] 没有体重记录：保持现在的退路（最近训练的最大配重，徒手写「最多 N 次」），无进度条和百分比，加「记一次体重」提示，图三个指标都看次数，绝不出现从配重算出的估算 | ✓ VERIFIED | node：5 kg × 8、无体重 → 卡片 `{v:5, est:false, need:true, reps:8}`，图 `{mode:"reps", pts:[8], bw:"need"}`，不是 6.4。`renderFw` 中 `v.need?"":` 去掉进度条与百分比，`v.need` 时输出 `T_FW_NEED`；`renderFc` 在 need 时输出 `T_FC_MNOTE_NEED`。晚于今天的体重被忽略（node：未来体重 2027-01-01 → 仍是 `need:true`） |
| 4 | [自重] 目标不高于体重时给「改成总重量」提示，不静默把旧的配重目标读成达成 | ✓ VERIFIED | `tgtLow`（第 1013–1017 行），node：体重 70、目标 12 → true，目标 100 → false；`renderFw` 在 `tgtLow(state,L,today())` 为真时输出 `T_FW_TGT_LOW`。没有任何代码改写已保存的计划（`bw` 只在 `normalizePlan` 和编辑计划勾选框处写） |
| 5 | [兜底] 体重按所选单位输入、`commit(["body:"+date],...)` 立即保存为 `state.body`；`normalize` 保留（真实日期、20..300 kg）；`importProblem` 拒绝非日期键；取训练日当天及之前最近一条，没有则取之后最早一条，忽略晚于今天的 | ✓ VERIFIED | `flBodySave`（第 2917–2941 行）：换算成 kg、范围校验、`commit(["body:"+date],s=>bodyPut/bodyDel)`、清空时删除并带撤销；`normalize`（第 1182–1185 行）只留真实日期且 20..300 的条目，空则不输出 `body` 键；`importProblem` 第 1110 行对非日期键返回 `"body"`；`bodyKeys`/`bodyPick`（第 919–926 行）实现向前再向后兜底并过滤晚于 t 的记录。测试：`pb.spec.ts` 里 normalize/import/写入幂等用例、体重行用例，`fitness-sync.spec.ts:486` 两台设备同步用例 |
| 6 | [兜底] 手填旧点（`s.lifts[id].hist`）在有训练时按 1 次参与卡片 PB 和估算图；没有训练时卡片回落到 `cur`，再回落到 `def` | ✓ VERIFIED | node：有训练 + 手填 130 → 卡片 130（`r:1, old:true`）；无训练、`cur:77` → 77；无训练无 `cur` → `def` 50。`seriesOf` 在 e1rm/max 中带 `old:true` 的点。（同一天多条手填点的边角不一致，见提示 1） |
| 7 | [趋势图] 默认指标估算 PB（含退出登录重置）；标签「估算 PB / 最大重量 / 总训练量」；说明用平实说法并提 Wathan；自重有体重时三个指标都用体重 + 配重并有说明；自重无体重时三个指标显示次数并有说明 | ✓ VERIFIED | `let fc={metric:"e1rm",...}`（第 3240 行）；`resetSession` 里 `fc.metric="e1rm"`（第 2448 行）；`FC_METRICS=["e1rm","max","vol"]`；`T_FC_METRIC` 三个名字；`T_FC_MNOTE.e1rm` 提到 Wathan 并说「次数越多越不准，只是估算」，全文无 Epley；`T_FC_MNOTE_TOT` / `T_FC_MNOTE_NEED` 由 `renderFc` 按 `tot` / `need` 追加。node：有体重时 max=70、vol=560/700；无体重时 `mode:"reps"` |
| 8 | [自重] `normalizePlan` 保留布尔 `bw`，其他值拒绝；编辑计划有「自重动作」勾选框并写 `bw`；示例计划 pull 为 `bw:true, def:60, target:100`；不改写已保存的计划 | ✓ VERIFIED | 第 809–810 行：`bw` 存在且不是布尔则返回 null，只在定义时输出；第 778 行示例计划；第 3720 行勾选框（`isBw(L)` 决定勾选状态）、第 4014 行 `L.bw=e.target.checked`。测试 `PLAN-05 normalizePlan keeps a boolean bodyweight flag...` 和 `FIT-PB the plan editor bodyweight checkbox...` 存在 |
| 9 | 非重量单位（如「次」）保持原来的卡片值；默认套件 ≥ 257，cloud 套件 ≥ 290；`APP_SHA256` 与应用一致 | ✓ VERIFIED | node：单位「次」、20×3 → 卡片 `{v:20, est:false}`。`npx playwright test --list`：默认 257 条 / 51 个文件，cloud 290 条 / 36 个文件，与 PLAN 下限一致。`sha256sum us-journey-tracker.html` = `fa7ca236…19a3c`，与 `tests/support/constants.ts:38` 的 `APP_SHA256` 相同。（通过与否来自执行者已跑过的全量套件，本次没有重跑） |

**得分：** 9/9 真值验证通过，0 条行为未验证。

### 关键连线

| 起点 | 终点 | 方式 | 状态 |
|------|------|------|------|
| `renderFw` 力量目标卡 | `liftNow(state,L,today())` | 第 2975 行，`liftNow` 读 `liftData` | WIRED |
| 归档里的力量项行 | `liftNow(...)` | 第 2695 行 | WIRED |
| 趋势图 `fcSer` | `seriesOf` → `liftData` | 共用同一份 days / 体重总重量 | WIRED |
| 体重输入 `#fl-bw` | `state.body` | `commit(["body:"+date],...)`（第 2924/2927/2939 行） | WIRED |
| `normalize` | `state.body` | 第 1185 行 `...(Object.keys(bd).length?{body:bd}:{})` | WIRED |
| 卡片说明 | `tgtLow(...)` | 第 2980 行 | WIRED |
| `renderFc` 说明行 | `T_FC_MNOTE_NEED` | 第 3264 行 | WIRED |
| 编辑计划勾选框 | `normalizePlan` / `planCommit` | 第 4014 行 + 第 810 行 | WIRED |

### 数据流（第 4 级）

卡片和图都由 `liftData` 从 `state.workouts` / `state.body` / `state.lifts.hist` 现算，没有静态返回或写死的空值；体重输入经 `commit` 进入 `state` 后 `renderAll()` 重画，node 实算确认数值随体重和次数变化（89.4 → 94.3）。

### 行为抽查

| 行为 | 方式 | 结果 | 状态 |
|------|------|------|------|
| 70 kg 徒手 8 / 10 次 | node 抽出原函数实算 | 89.4 / 94.3 | ✓ PASS |
| `pbOf` 在 1..999 次上单调不减，`pbOf(100,1)=100`，`pbOf(100,0)=100` | node | 单调；999 次约 2.05 倍 | ✓ PASS |
| 无体重 5 kg × 8 | node | 卡片 5，图 8 次，没有 6.4 | ✓ PASS |
| 未来日期体重被忽略 | node | 仍为 need | ✓ PASS |
| 非重量单位保持原值 | node | v=20 | ✓ PASS |
| 用例数量 | `playwright --list` | 257 / 290 | ✓ PASS |

### 需求覆盖

QUICK-261208-wrm：满足（见上）。没有孤立的需求。

### 反模式扫描

在 `git diff 2576da7..HEAD` 涉及的应用代码里没有发现 `TBD` / `FIXME` / `XXX` 标记，没有 Epley 残留，没有硬编码的空数据流向渲染。

## 非阻塞提示（来自审查，已用 node 复现，不是真值失败）

1. **同一天有两条手填旧点**（审查 WR-02）：`liftNow` 取最大值，`seriesOf` 的 `have` 去重只画第一条，所以卡片 130、图上那天是 100，违反「卡片是曲线上的一个点」。现在的代码不会再写手填点，只有旧 Artifact 导入的历史才会这样；建议在 `liftData` 里按日期合并，并补一条用例。
2. **自重动作只有手填旧点、没有训练和体重**（审查 WR-03）：卡片按 `cur` 显示（4 对目标 100 = 4%），图上按配重画空心点；一旦有了训练和体重，这些点会被当总重量换算。所有者已有训练记录，一般遇不到。
3. **无体重时大数字仍是配重**（审查 WR-01）：这是 PLAN 真值 3 和 OQ-3 明确写下并用测试固定的行为，代码与计划一致，所以不算失败；如果所有者觉得「5 kg 对着 100 kg」容易误读，可以改成显示次数。

另有审查里的 Info 项（覆盖已有体重没有撤销、导入确认框不提体重、勾选再取消会显示「有改动」），都是体验细节，不影响目标。

## 延后到整体验收的人工检查（所有者已免去逐阶段验收）

- 手机和电脑上看一遍力量目标卡的排版：大数字、「估算依据」、「记一次体重」、「目标不高于体重」几行同时出现时是否挤。
- 趋势图在默认「估算 PB」下，自重动作的曲线和说明文字读起来是否直观（体重 70 kg、徒手 8 → 10 的上升）。
- 用自己的真实计划验证：编辑计划里引体勾上「自重动作」，目标从配重改成总重量（SUMMARY 已写明这一步，代码不会替他改）。
- 体重输入行（kg/lb 切换、清空后撤销）的手感。

这些都是视觉和手感，不是代码或测试能证明的缺失，所以不让状态变成 `human_needed`。

---

_验证者：Claude (gsd-verifier)_
