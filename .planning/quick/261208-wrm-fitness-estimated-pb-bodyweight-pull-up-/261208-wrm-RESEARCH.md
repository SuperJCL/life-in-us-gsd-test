# Quick Task 261208-wrm: 估算 PB、体重记录、自重动作 - Research

**Researched:** 2026-12-10
**Domain:** 单次最大（1RM）估算公式 + 单文件应用 `us-journey-tracker.html` 的集成点
**Confidence:** 公式选择 MEDIUM（一手论文摘要 + 二手综述，没有读到 LeSuer 1997 原文）；代码集成点 HIGH（本次逐段读过源码）

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- 力量目标卡片的大数字是这个动作在所有训练记录里**估算 PB 最高**的那一次（历史最好），进度条也按它和目标的比值算。
- 不再显示「最近一次训练最重的一组」作为大数字；也不额外显示「最近一次的估算值」。
- 卡片上已有的「最近一次训练：日期」这类小字可以保留，由 Claude 决定要不要再加「PB 是哪天、哪一组」。
- 自重动作的大数字是「体重 + 配重」的**估算总重量**（例：体重 70 kg、徒手 10 个 → 估算总重量约 93 kg），不是「还能加多少配重」。
- 自重动作的**目标也按总重量**理解。默认计划里引体现在的 `target:12`、`def:4` 是按附加配重写的，要改成按总重量的合理默认值；已经保存了自己计划的用户，需要在「编辑计划」里自己改目标 —— 计划完成后要把这一点写进 SUMMARY 并告诉所有者，不在代码里偷偷改用户已保存的计划。
- 输入方式不变：训练记录里每组仍然填附加配重（徒手记 0）和次数。
- 没有任何体重记录时，自重动作没法估算总重量：要有清楚的提示（比如「记一次体重后才能估算」），并保持现在的退路（按次数显示），不能显示错的数字。
- 趋势图默认指标从「最大重量」改成「估算 PB」（现在 `let fc={metric:"max",...}`）。
- 自重动作的估算 PB 曲线画的是**估算总重量**（和卡片一致），有体重记录时不再退回去只数次数。
- 所有者**没有选**：标出历史最高点、点一下看那天最好的一组、体重曲线。这些不做。
- 「最大重量」「总训练量」两个指标保留。自重动作在有体重时这两个指标怎么算，由 Claude 决定，但要和估算 PB 的口径一致、说明文字写清楚。

### Claude's Discretion
- 体重在哪里记：倾向训练记录里加可选的「当天体重」输入，存成独立于训练的按日期记录（不塞进 `state.workouts[date]`）；估算时用训练当天或之前最近一次，再没有就用之后最早的一次（或判为没有体重）；按 `state.wu` 输入显示，存储单位固定。不做单独的体重卡片和曲线。
- 估算公式：由调研决定；公式必须随次数单调增加，1 次时等于实际重量；次数很高时是否截断、怎么提示由调研和计划决定。
- 哪些动作算自重动作：倾向给力量项加可选的「自重动作」标记（默认计划只有引体打开），编辑计划可开关；要通过 `normalizePlan`；老计划没有这个字段按「不是自重动作」，引体的兼容（例如按 id `pull` 兜底）由计划决定。
- 文案：「估算单次最大」是否改叫「估算 PB」、`T_FC_MNOTE` 怎么改，保持现有中文口吻。
- 手填旧力量记录（`s.lifts[id].hist`、`cur`，只有重量没有次数）怎么参与，由 Claude 决定，但不能丢数据。

### Deferred Ideas (OUT OF SCOPE)
- 标出历史最高点、点一下看当天最好的一组、体重曲线、单独的体重卡片。
</user_constraints>

## Project Constraints (from CLAUDE.md)
- 前端保持原生 HTML/JS、单文件，不引入框架或新依赖；本任务不装任何包（无需 Package Legitimacy Audit）。
- 保持现有代码风格：密集 IIFE 风格、`esc()` 过所有用户文本、改状态走 `commit(keys,fn)` 再 `renderAll()`。
- 测试只用合成数据，不连真实服务器；本机测试单 worker、低优先级；改应用后要在**同一次提交**里更新 `tests/support/constants.ts` 的 `APP_SHA256`。
- 公开仓库不放个人计划文字、真实数据（示例数字用合成值）。

## Summary

**公式：** 各 1RM 估算公式在 5～10 次范围内互相只差几个百分点，远小于人与人之间的个体差异；论文一致的结论是「次数越少越准、超过约 10 次明显变差」，而不是「哪个公式最准」。所以选公式主要看工程性质。推荐 **Epley，1 次时取实际重量，次数最多按 12 次算**：`pb = r<=1 ? w : w×(1+min(r,12)/30)`。理由：和应用现有趋势图完全同一个公式（所有 r=2..12 的历史点数值不变）、解释一句话讲清、单调不爆炸、在 5～10 次上与 NSCA 教科书表和 Brzycki 吻合（10 次时与 Brzycki 完全相同）。

**自重动作：** 引体徒手 8→10 次要看得出进步，必须用「系统总重量 = 体重 + 配重」代入同一个公式。有 JSCR 论文（Johnson 2009）把引体 1RM 定义成「体重加配重或减配重」，并测得 80% 1RM 时男生平均 8.1 次、女生 10.5 次，与教科书「80% ≈ 8 次」一致，说明总重量代入标准次数-百分比关系是合理的。示例：体重 70 kg、徒手，8 次 → 88.7 kg，10 次 → 93.3 kg（+4.7 kg）。

**集成：** 改动面集中在纯函数段（`liftNow`、`seriesOf`、`normalize`、`normalizePlan`）、`renderFw`、`fcDraw` 一带、计划编辑器的力量项卡、训练记录区；服务器端（`pb_hooks`、`pb_migrations`）**不校验**计划或状态的内部结构（只有 `data` JSON 字段，上限 4 MiB），新字段不会被服务器拒绝。必须同时改的：`normalize`（否则 `body` 每次载入都被丢掉）、`normalizePlan`（否则 `bw` 被丢掉）、`importProblem`、`LEGACY_KEYS`。会碰红的测试集中在 `tests/e2e/fitness/{goals,units,charts,charts-data}.spec.ts` 和 `tests/e2e/data/plan-normalize.spec.ts`，以及 `APP_SHA256`。

**Primary recommendation:** 估算统一走一个纯函数 `e1(total,r)`（Epley，r≤1 取原重，r>12 按 12），卡片和趋势图共用同一个「按天取估算 PB」的函数；`state.body={"YYYY-MM-DD":kg}`（kg 固定存储）；力量项加 `bw` 布尔，引体按 id `pull` 兜底；体重输入做成训练记录区里独立提交的一行，不进 `fl.draft`。

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| 估算 PB / 总重量计算 | Browser（纯函数，`loadAppPure` 段内） | — | 单文件应用没有服务端逻辑；放在纯函数段才能被单元用例直接求值 |
| 体重记录存储 | Browser state → 云端 `state` 文档 JSON | PocketBase（原样存 JSON） | 和 `workouts`、`wu` 一样是 state 的一个顶层键，服务器不解析 |
| 自重标记 `bw` | 计划文档（`normalizePlan`） | 计划编辑器 UI | 计划是独立文档，旧计划缺字段要兼容 |
| 体重输入 UI | 训练记录区 `#fl` | — | 与训练日期同处，用同一日期 |
| 趋势图默认指标 | Browser（`fc` 模块状态） | — | 指标不持久化，每次载入是默认值 |

## Part A：估算公式研究

### A1. 公式对照（r = 次数，w = 所举重量，估算 1RM = w × f(r)）

公式文本来自 Wikipedia 条目 One-repetition maximum 的原始 wikitext（本次下载逐条核对）[CITED: https://en.wikipedia.org/w/index.php?title=One-repetition_maximum&action=raw]，属二手汇总；各公式的一手出处（书、期刊）列在「Sources」，其中多数一手出处本次**没能读到原文**。下表 f 值是本次用 node 实际计算的结果。

| 公式 | f(r) | r=1 | r=5 | r=8 | r=10 | r=12 | r=15 | r=20 | 能否安全用于 r=1..999 | 备注 |
|------|------|-----|-----|-----|------|------|------|------|------------------------|------|
| Epley (1985) | 1 + r/30 | 1.033 | 1.167 | 1.267 | 1.333 | 1.400 | 1.500 | 1.667 | 是，但 r=999 给 34.3×，荒谬 | 条目明确写「assuming r>1」 |
| Brzycki (1998 书) | 36/(37−r) | 1.000 | 1.125 | 1.241 | 1.333 | 1.440 | 1.636 | 2.118 | **否**：r=37 除零，r>37 为负 | 与 Epley 在 10 次相同 |
| Lombardi | r^0.10 | 1.000 | 1.175 | 1.231 | 1.259 | 1.282 | 1.311 | 1.349 | 是，r=999 为 1.995 | 高次数偏低，低次数偏高 |
| Mayhew et al. | 1/(0.522 + 0.419·e^(−0.055r)) | 1.089 | 1.190 | 1.263 | 1.309 | 1.354 | 1.417 | 1.512 | 是，上限 1.916 | r=1 偏高 8.9% |
| O'Conner et al. | 1 + 0.025r | 1.025 | 1.125 | 1.200 | 1.250 | 1.300 | 1.375 | 1.500 | 是但线性无上限 | 偏保守 |
| Wathan（条目拼作 Wathen） | 1/(0.488 + 0.538·e^(−0.075r)) | 1.013 | 1.166 | 1.277 | 1.347 | 1.415 | 1.509 | 1.645 | 是，上限 2.049 | 逐渐饱和，最贴 NSCA 表在 15 次 |
| Landers | 1/(1.013 − 0.0267123r) | 1.014 | 1.137 | 1.251 | 1.341 | 1.444 | 1.633 | 2.089 | **否**：r≈38 附近分母为 0 | 与 Brzycki 同类 |
| NSCA 教科书表（%1RM → 次数，倒数） | 100/%：1→1.00，5→1.149，8→1.250，10→1.333，12→1.493，15→1.538 | 1.000 | 1.149 | 1.250 | 1.333 | 1.493 | 1.538 | — | — | 表值：10 次 = 75%，12 次 = 67%，15 次 = 65% [CITED: Nuzzo 2024 Table 1 via https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212] |

对 NSCA 表在 r≤12 上的平均绝对误差（本次计算）：Landers 1.0%、Brzycki 1.5%、Wathan 2.0%、Epley（r=1 取 w）2.0%、Epley 2.2%、Lombardi 4.2%、O'Conner 4.2%、Mayhew 4.6%。即 Epley、Brzycki、Wathan、Landers 在 5～10 次几乎重合。

### A2. 文献怎么说准确性

- **次数越少越准，约 10 次以上变差**：Reynolds, Gordon & Robergs 2006（70 人，卧推和腿举，测 1、5、10、20RM）：5RM 的预测精度最高（R² 卧推 0.993，10RM 0.976，20RM 0.955），结论原话「no more than 10 repetitions should be used in linear equations to estimate 1RM」[CITED: https://pubmed.ncbi.nlm.nih.gov/16937972/]。Mayhew et al. 2008（103 名年轻女性，60–90% 1RM 做力竭次数）：「Prediction equations were more accurate ... in which fewer than 10 RTF were used」[CITED: https://pubmed.ncbi.nlm.nih.gov/18714230/]。
- **没有哪个公式对所有动作最好**：LeSuer et al. 1997（二手综述概述：67 名未训练大学生，7 个公式，卧推、深蹲、硬拉）：卧推只有 Mayhew 和 Wathan 预测成功，深蹲只有 Wathan，硬拉所有公式都低估（约 9–14%）[CITED: 网络检索得到的二手摘要，原文 https://journals.lww.com/nsca-jscr 未能打开（HTTP 402）；PubMed 未收录此条]。
- **次数-百分比关系个体差异很大**：Nuzzo et al. 2024 元回归（269 项研究、7289 人）给出了「平均次数」和「个体间标准差」两个量，性别、年龄、训练水平对关系影响小，但个体间离散本身不小 [CITED: https://pubmed.ncbi.nlm.nih.gov/37792272/]。含义：公式之间 1–3% 的差别小于一个人和「平均人」的差别。
- Wikipedia 条目另引 Knutzen 1999：估算「may vary by 10% or more from the actual 1RM」；Chapman 1998：「specialized formula for the specific exercise improves accuracy」[CITED: 同 A1 的 wikitext，二手]。
- 2026 年预印本（单作者，未同行评审）称经典公式在 10 次以上退化，且提出随重量变化的新公式 [CITED: https://arxiv.org/abs/2603.17495，LOW，仅作旁证，不采用]。

### A3. 推荐：Epley，r=1 取原重，r>12 按 12 次算

```js
/* 估算单次最大。total 是这一组的总重量（普通力量项就是 w，自重动作是体重+配重），r 是次数（整数 1..999）。
   r=1 就是实际举起的重量；r>12 按 12 次算（次数多时估算不准，也防止轻重量高次数把估算抬得离谱）；取 1 位小数，和现有 e1rm 取整口径一致 */
const PB_CAP=12;
const pbOf=(total,r)=>Math.round((r<=1?total:total*(1+Math.min(r,PB_CAP)/30))*10)/10;
```

满足要求的逐条核对（数值为本次 node 计算）：
- r=1 → 原重（Epley 原式给 1.033，被特殊处理为 1.000）。
- 单调：r=1 → 1.000，r=2 → 1.067，之后逐次 +1/30 直到 r=12 的 1.400，再往上**不降但持平**（非严格单调，这是为了防高次数虚高；若计划坚持严格单调，去掉 `Math.min` 即可，代价是 r=999 给 34×）。
- 不除零、不为负、不为 NaN；5～12 次正是它的强项。
- 与现有数据连续：趋势图以前用 `w×(1+r/30)`，r 在 2..12 的历史点**数值完全不变**；只有 r=1（以前 ×1.033）和 r>12 的点会变。

备选（如所有者要「文献上验证过最多」的版本）：Wathan，只需把 `pbOf` 换掉，r=1 同样特殊处理、饱和到 2.05×，不需要截断；与 Epley 在 2..12 次相差 ≤1.5%。**本次不推荐**，因为 LeSuer 的结论只有二手来源，而换公式会让已有曲线的历史点全部漂移。

**次数多时的提示：** 说明文字（`T_FC_MNOTE.e1rm`）写明「次数超过 12 按 12 算」；不需要给每个点单独打记号（不做）。

### A4. 自重动作（引体、双杠臂屈伸）

- 把「体重 + 配重」当作被举的总重量，再代入同一个次数-百分比关系：Johnson et al. 2009（35 男 23 女大学生）把 1RM 引体定义为「PUmax was determined by adding to or counter-weighting the body mass to achieve one repetition」，男生 1RM 相对体重 1.16、女生 0.73（<1 说明女生是减重辅助，所以数字是**总重量**对体重的比）；80% 1RM 时引体次数男 8.1±1.9、女 10.5±2.2 [CITED: https://pubmed.ncbi.nlm.nih.gov/19387371/]。8～10 次对应约 80% 与教科书表（8 次 = 80%）一致，支持「总重量 × 同一个公式」。
- Halet et al. 2009（28 名游泳运动员，引体）：「引体次数 × 体重」预测 1RM 下拉的 r=0.86、SEE=4.4 kg，比单独次数或体重都好 [CITED: https://pubmed.ncbi.nlm.nih.gov/19620915/]，说明体重必须进入引体估算。
- 没找到「徒手引体次数 → 加重引体 1RM」的直接预测公式研究；一项 82 人的引体负荷-速度研究把负荷定义为「body mass plus external load」[CITED: 检索摘要，https://pmc.ncbi.nlm.nih.gov/articles/PMC10203840，LOW，未读全文]。
- 已知偏差（只记录，不改所有者的决定）：引体实际举起的质量略小于全部体重（手臂、手不随身体上升）、不同人臂长影响大，且次数 → 百分比关系在引体上的个体差异比卧推大 [ASSUMED]。所以说明文字应写「只是估算」。

**所有者的例子（体重 70 kg，配重 0 kg）：**

| 公式 | 8 次 | 10 次 | 进步 |
|------|------|-------|------|
| 推荐（Epley，r≤12） | 88.7 kg | 93.3 kg | +4.7 kg |
| Epley 原式 | 88.7 | 93.3 | +4.7（同上，r 在 2..12 无差别） |
| Brzycki（对比） | 86.9 | 93.3 | +6.4 |
| Wathan（对比） | 89.4 | 94.3 | +5.0 |
| 现状（只看配重） | 0 | 0 | 0（所有者看不到进步的原因） |

## Part B：代码集成

所有行号为当前 `us-journey-tracker.html` 的行号（本次读过）。**纯函数段**是 `const CATS=`（699 行）到 `/* ---------- saving ---------- */`（1283 行）之间，单元用例用 `loadAppPure` 在 `vm` 里求值这一段 [VERIFIED: tests/support/app-source.ts:15-16 `APP_PURE_START = 'const CATS='`、`APP_PURE_END = '/* ---------- saving ---------- */'`]：新的纯函数必须放在这一段里，不能碰 DOM、`state`、`localStorage`。

### B1. 当前值和估算的所有计算点

| 位置 | 现状 | 要做的事 |
|------|------|----------|
| `liftNow(s,L)` 951 行 | 取有组的**最近一天**，`v=Math.max(...sets.map(z=>z.w))`，返回 `{v,date,bw:v===0,reps}`；没训练回落 `s.lifts[id].cur`（原样）再回落 `L.def`；**不过滤今天之后的日期**（注释写明） | 改成：所有训练日里「按天估算 PB」的最大值；返回里加 `est`（是否估算）、`set`（{w,r,date}）、`needBw`（自重动作缺体重）。旧返回字段保留（`v`、`date`、`bw`、`reps`），因为调用方在 2639、2873 行 |
| `seriesOf(s,p,id,metric,range,t)` 975 行 | `one(sets)`：e1rm 为 `Math.max(...sets.map(z=>Math.round(z.w*(1+z.r/30)*10)/10))`；`mode="reps"` 当且仅当有训练、全部组 w 都是 0、手填历史没有 >0 的值；手填点（`old:true`）只在 `mode==="weight"&&metric==="max"` 时加入；只算 `d<=t` 的日期 | e1rm 走 `pbOf`；自重动作且有体重时 `mode` 恒为 `"weight"`，各指标按总重量算；手填点也加进 e1rm（见 B3）。卡片和图必须共用同一个「某天的 PB」函数，否则两处数不一致 |
| 卡片 `renderFw` 2873–2877 行 | `v=liftNow(state,L)`；`wuMain(v.v,L.unit,u)`；`T_FW_BW(v.reps)` 在 `v.bw` 时作为说明行 | 大数字改读新 `v`；`v.bw`（徒手）说明行只在「自重动作缺体重」的退路里保留 |
| 归档力量项 2639 行 | `v=liftNow(state,L).v`，不做单位换算，`${esc(String(v))}` 原样输出 | 自动跟着 `liftNow`；注意 PB 是小数（如 93.3），无需特殊处理；`n=Number(v)` 参与进度条 |
| `fc` 默认 3136 行 | `let fc={metric:"max",range:fcRangeLoad(),page:0,stale:false};` | 改 `metric:"e1rm"` |
| 退出登录重置 2392 行 | `...fc.page=0;fc.metric="max";` | **同步**改成 `"e1rm"`（容易漏） |
| `FC_METRICS` 3133 行 | `const FC_METRICS=["max","e1rm","vol"],...` | 建议改成 `["e1rm","max","vol"]`，让默认指标排第一；芯片文字由 `T_FC_METRIC` 决定 |
| 文案 3122–3129 行 | `T_FC_METRIC={max:"最大重量",e1rm:"估算单次最大",vol:"总训练量"}`；`T_FC_SUB.e1rm`；`T_FC_MNOTE.e1rm="按「重量 ×（1 + 次数 ÷ 30）」估算只做一次能举多重，只是估算。虚线是计划里的目标重量。"`；`T_FC_MNOTE_BW="徒手动作（重量都是 0）改看次数。"`；`T_FC_REPS`；3135 行注释写「每次打开页面是 max」 | 改叫「估算 PB」，说明写新口径：次数>12 按 12、1 次取原重、自重动作按体重+配重；`T_FC_MNOTE_BW` 只剩「缺体重」的退路含义，要换文案；注释更新 |
| `fcDraw` 3190–3214 行 | `showT=mode==="weight"&&(m==="max"||m==="e1rm")...` 目标线；`fcUnit` | 目标线口径对自重动作变成总重量，现有逻辑不用改 |
| `fcSer` 3142–3146 行 | `mode==="weight"` 且单位不同时 `r1(wuConv(p.v,k,du))` 换算 | 总重量在力量项自己的单位里算，所以这里自动正确 |

`liftNow`、`seriesOf` 只有上面这些调用方 [VERIFIED: grep `liftNow\|seriesOf` 只命中 951、975、2639、2873、3143]。

**非重量单位的力量项（单位是「次」之类，`wuKind(unit)===null`）不能走估算**：单位测试里有 `unit:'次'` 的「reps lift」，期望值原样显示（tests/e2e/fitness/units.spec.ts:281 `['10', ' 次', '', '', '目标 20 次']`）。规则：`wuKind(L.unit)===null` 时 `liftNow`、`seriesOf` 一律走旧算法。

### B2. 力量项的定义和 `bw` 标记怎么过关

- 引体默认定义（771 行）[VERIFIED: us-journey-tracker.html:771]：`{id:"pull",n:"引体",unit:"kg",def:4,target:12,note:"记录每组附加的配重，徒手完成时记 0"}`。
- `normalizePlan`（780 行起）[VERIFIED: 读过 780–822 行]：力量项**逐字段重建**：`const o={id:l.id,n:l.n,unit:l.unit,def:l.def,target:l.target,note:l.note===undefined?"":l.note};if(l.archived!==undefined)o.archived=l.archived;`，**不认识的字段一律丢掉**，所以 `bw` 必须在这里显式校验并输出，否则保存到云端再读回就没了。写法与 `archived` 完全一致：`if(l.bw!==undefined&&typeof l.bw!=="boolean")return null;`……`if(l.bw!==undefined)o.bw=l.bw;`（只在有定义时输出，旧计划深度相等不受影响）。
- 老计划兜底：建议 `const isBw=L=>L.bw===true||(L.bw===undefined&&L.id==="pull");`（放纯函数段）。因为 `normalizePlan` 把 `bw:false` 原样保留，所有者在编辑器里关掉后就是显式 `false`，不会被 id 兜底再打开。
- 默认计划：引体加 `bw:true`；`def`、`target` 改成总重量口径。建议值 `def:60,target:100`（体重 70 kg、徒手 12 次约 98 kg；仅是建议）[ASSUMED]。改默认值会连带改红 units.spec 里「pull start value 8.8 lb / alt 4 kg」的断言（units.spec.ts:146-147）。
- 计划编辑器：力量项卡 `peLiftCard`（3609–3617 行）每个字段是 `data-pefield="l:${i}:<字段>"` 的输入；`input` 监听（3883 行起）里 `p[0]==="l"` 分支对 `target`、`def` 用 `peNum`，其余 `L[p[2]]=e.target.value`。要加一个 `<label class="f"><input type="checkbox" data-pefield="l:${i}:bw" ${isBw(L)?"checked":""}> …</label>`，并在该分支里为 `bw` 写 `L.bw=e.target.checked`（checkbox 触发 `input` 事件）。`peAddLift`（3602 行）新建力量项 `{id,n:"",unit:"",def:0,target:"",note:""}`，不用改（缺省就是非自重）。
- 保存路径：草稿 → `normalizePlan(s.draft)`（4072 行）→ `planCommit`，所以只要 `normalizePlan` 认 `bw` 就能存、能同步；示例挑选（`pickSample`）从 DEFAULT_PLAN 深拷贝，会带上 `bw`。`tests/e2e/data/plan-normalize.spec.ts:446-459` 对 pickSample 的力量项只比较 `{n,unit,def,target,note}`，不会因为多一个 `bw` 红，但会因 `def/target` 改动而自动跟着示例值（它读示例，不写死）。
- 服务器端：`deploy/pb_hooks/` 只有 `backup-watch.pb.js`（备份看门狗，不碰计划或状态），`deploy/pb_migrations/` 只有 `1794096200_server_settings.js`、`1794096150_retire_probe.js`；集合定义在 `pb/pb_migrations/1794096100_journey_docs.js:21` [VERIFIED: `{ type: "json", name: "data", maxSize: 4194304 }`]。结论：**服务器不校验计划/状态内部字段**，新字段不会被拒绝，也不需要迁移；唯一约束是 `data` ≤ 4 MiB。

### B3. 体重存哪里、怎么进出

**推荐形状：`state.body = {"YYYY-MM-DD": kg}`，kg 固定存储，按两位小数（`woR2`）。** 和 `state.wu` 一样放在 state 顶层；`state.workouts` 不能用，因为 `normalize` 会丢掉没有力量和有氧的那一天 [VERIFIED: 1129 行 normalize 返回值 `...(Object.keys(wo).length?{workouts:wo}:{}),...(s.wu==="kg"||s.wu==="lb"?{wu:s.wu}:{})`，且 1113–1127 行 `if(ls.length||cs.length)wo[k]={lifts:ls,cardio:cs};`]。

| 位置 | 要做的事 |
|------|----------|
| `normalize`（1067–1129 行，**纯函数段**） | 新增：`const bd={};Object.keys(isObj(s.body)?s.body:{}).filter(k=>okDate(k)&&fin(s.body[k])&&s.body[k]>=BW_MIN&&s.body[k]<=BW_MAX).forEach(k=>{bd[k]=s.body[k]});`，返回对象里加 `...(Object.keys(bd).length?{body:bd}:{})`（空就不出这个键，和 `workouts`、`wu` 一致）。**不做 woR2 再舍入**，对合格数据保持恒等、重复执行不变（该函数注释的契约）。**不加这条，`body` 在每次载入和导入时都会被静默丢掉** |
| `importProblem`（1040–1063 行） | 加：`const B=raw.body;if(B!==null&&typeof B==="object")for(const k of Object.keys(B))if(!realDate(k))return "body";`（日期键是真实日期，数值范围留给 `normalize`，与 `workouts` 同一分工） |
| `LEGACY_KEYS`（1140 行）[VERIFIED: `const LEGACY_KEYS={arrival:v=>typeof v==="string",tasks:isObj,lifts:isObj,reviews:isObj,custom:Array.isArray,logs:Array.isArray,presets:v=>isObj(v)&&Object.values(v).every(isObj),workouts:isObj};`] | 加 `body:isObj`（有这个键就必须是对象，否则整份拒绝）。注意 `wu` 不在其中，所以这条是可选的一致性；不加也不会出错。加了的话 `tests` 里数「八个已知字段」的地方要看一下 |
| 导出（JSON） | 完整备份是 `JSON.stringify` 整个 state（格式 `BK_FORMAT=2` 不变，字段只增不减），`body` 自动进文件；旧版应用导入新文件时 `normalize` 会静默丢掉 `body`（可接受） |
| 写入 | 仿 `woPut`/`woDel`（873–883 行）写 `bwPut(s,date,kg)`、`bwDel(s,date)`：幂等、只碰这一天、删到空时连 `body` 键一起删；提交用 `commit(["bw:"+date],s=>bwPut(s,date,kg))`（键名与 `"wo:"+date` 同风格，云同步的 `touched` 就是字符串标签）[VERIFIED: 2997 行 `commit(["wo:"+date],s=>woPut(s,date,day));`] |
| 单位 | 输入用 `state.wu`（kg|lb）；存储前 `woR2(wuConv(v,wuOf(state),"kg"))`；回显用现有 `wuIn(kg,"kg",u)`（它找「换回 kg 并保存后正好等于存储值」的最短小数，打开再保存不会改值）。范围 BW_MIN..BW_MAX 建议 20..500 kg [ASSUMED]，换算成 kg 之后判断（与 `workoutProblems` 里 `wconv` 同思路） |
| 估算时的换算 | 体重 kg → 力量项自己的单位：`wuConv(bwKg,"kg",wuKind(L.unit))`；总重量 = 换算后体重 + 该组 `w`，全部在力量项自己的单位里算，显示层的 `fcSer`、`wuMain` 已有的换算原样适用 |

**体重取值规则（纯函数 `bwOn(s,date,t)`，放纯函数段）：**
1. 只看日期 ≤ `t`（今天）的记录；导入的未来日期一律忽略。
2. 取日期 ≤ `date` 里最近的一条；
3. 没有就取日期 > `date` 且 ≤ `t` 的最早一条（向后兜底）；
4. 都没有返回 `null`。
推荐保留第 3 条向后兜底：所有者的情形就是「现在才开始记体重，之前两个月的 8 次引体已经在 workouts 里」，没有向后兜底这些历史点就全部画不出来，看不到 8→10 的进步（这正是这次任务要的）。体重两个月变化一般几个百分点，误差远小于公式误差 [ASSUMED]。

**训练记录区怎么放体重输入：** `fl` 会话（2671 行起）的草稿机制很重：`flDraftOf`、`flDirty`/`orig`、`flKeep`（本地草稿留底，2739 行有校验形状）、`flReunit`（换单位重算）、`workoutProblems`、`woFromDraft`、保存时「没有动作就不存」的分支（`flSave` 里 `if(!day.lifts.length&&!day.cardio.length){...}`）。把体重塞进 `fl.draft` 要同时改这一串，风险高。**推荐做成独立的一行**：在 `renderFl` 的日期行下面加 `<label>体重（kg|lb）<input type="number" id="fl-bw" ...></label>`，值是 `fl.date` 当天的记录；`change` 事件（失焦或回车）时校验并 `commit(["bw:"+fl.date],...)`，清空即删除；不进 `fl.draft`、不进 `flKeep`，不影响「有没保存的内容」判断。输入框在 `.wrap` 里，云端「只读」门禁（`applyGate`，1518 行）会自动禁用，不用额外处理。没有当天记录时，可以用 placeholder 显示 `bwOn()` 取到的最近一次值。`renderFl` 每次整块重画 `$("fl").innerHTML`（2856 行），所以要避免在输入过程中被重画冲掉：用 `change` 而不是 `input`。

### B4. 要改的测试（只列，不跑）

| 文件 | 会红的断言（大意） |
|------|---------------------|
| `tests/support/constants.ts:38` | `APP_SHA256` 必须随应用文件更新（同一次提交）；`tests/e2e/platform/app-integrity.spec.ts` 校验 |
| `tests/e2e/fitness/goals.spec.ts` 107–135 行 | 卡片大数字：`bench.value` `'40'`、`squat.value` `'33'`、`dead.value` `'50'`（目前是最近一次最重的一组），改后是估算 PB；`pull.value` `'0'` 和 captions `[fwPct(0), fwLast('3月10日'), fwBodyweight(10)]`（无体重时走退路，值仍 0，但如果在中间插入新说明行会改顺序，建议新说明行追加在末尾）；135 行「记今天 45 × 3 后变 45」会变成估算值；312 行 `c.value === String(cur)`（手填 `cur` 回落，无训练时应保持不变） |
| `tests/e2e/fitness/units.spec.ts` 124–158、279–289 行 | `bench.value` `'40'`/`'88.2'`、`pull` 起始值 `'8.8'`（默认 `def` 改动）、`unit:'lbs'` 力量项 `['61.2',' kg',...]`、`unit:'次'` 的 reps 力量项必须保持原样（见 B1 末尾） |
| `tests/e2e/fitness/charts.spec.ts` 73、90、119–159、251–257、320、326 行 | 默认指标「最大重量」按下、`FC_MNOTE_MAX`、小标 `最大重量 · kg`、`fcAria(... FC_METRIC.max ...)`；刷新后「指标回到最大重量」；徒手：`FC_SUB_RMAX`、`FC_MNOTE_MAX + FC_MNOTE_BW`；326 行「估算单次最大：没有空心点、没有图例」（若手填点进了 e1rm 要翻转） |
| `tests/e2e/fitness/charts-data.spec.ts` 29–79 行 | `seriesOf` 的 e1rm 期望值（含「`e1rm has no hand-entered point`」50 行、徒手 `reps e1rm` 79 行 `[['2026-03-02', 6], ['2026-03-09', 7], ['2026-03-16', 8]]`）；r=1 或 r>12 的组数值会变 |
| `tests/support/strings.ts` 825、829、861、863 行 | 镜像文案常量：`FC_METRIC`、`fcSub`、`FC_MNOTE_E1RM`、`FC_MNOTE_BW`、`fwBodyweight`（891 行），改应用文案就要改这里 |
| `tests/e2e/data/plan-normalize.spec.ts` 38–45 行等 | 针对 `normalizePlan` 逐字段的用例；新增 `bw` 字段的接受/拒绝用例（非布尔拒绝、布尔原样保留、缺省不输出） |
| `tests/cloud/csp.spec.ts:114`、`tests/cloud/fitness-log.spec.ts:213` | 用 `setMetric(page,'e1rm')`/`vol` 点芯片，默认指标变化后看是否依赖默认是 max |
| 新增 | 单元：`pbOf`、`bwOn`、`liftNow`/`seriesOf` 的自重分支、`normalize`/`importProblem` 的 `body`；e2e：记体重后卡片大数字变化、无体重提示 |

### B5. 陷阱

1. **旧计划的引体目标仍是 12 且 `bw` 缺省 → 兜底成自重动作**：卡片 = 估算总重量（如 93 kg）除以目标 12 → 进度条封顶 100%、显示「已达到目标」，直到所有者在「编辑计划」里把目标改成总重量。必须写进 SUMMARY 并告诉所有者（CONTEXT 已要求）。
2. **`normalize` 不加 `body` 就丢数据**：载入、导入、云端读回都走 `normalize`（1698 行 `normalize(doc.data)`），新键不加进返回对象就永远存不住。`normalizePlan` 同理。
3. **没有体重记录**：自重动作退路 = 旧行为（`liftNow` 旧算法：按每天最大重量，w 全 0 时「徒手完成，最多 N 次」；趋势图 `mode:"reps"`）+ 新提示「记一次体重后才能估算」。非自重动作不受影响。**不要**在缺体重时用 0 或配重本身当总重量显示。
4. **体重只在训练日之后才记录**：按 B3 规则 3 向后兜底。只有未来日期（导入）的体重 → 当没有。
5. **手填旧点（`hist`、`cur`，有重量无次数）**：建议当作「1 次」，PB = 该重量（自重动作的手填值按配重，总重量 = 体重 + 值，没有体重时不参与）；同时进入 e1rm 曲线并标为 `old:true`（现有空心点和图例 `T_FC_LEGEND` 已有）；卡片大数字 = 训练里最好的估算 PB 与手填 `hist` 最大值中较大者；**没有任何训练记录时保持原行为**（回落 `cur`，再 `def`，原样），这样 `tests/e2e/security/escaping.spec.ts:148` 读 `.fw-lv` 以 `p.cur` 开头的断言和 goals.spec 312 行的回落断言不受影响。`cur` 在有训练记录之后不再参与（与现状一致，现状也是训练优先）。
6. **未来日期**：`liftNow` 现在不过滤 `d>today`，`seriesOf` 过滤。新规则统一：卡片和图的「按天 PB」都只看 ≤ 今天，避免卡片显示一个图上画不出的点。需要在测试里补一条。
7. **浮点和显示**：每组 PB 先 `Math.round(x*10)/10`（如 70×(1+8/30)=88.666…→88.7），再比较取最大；显示层继续用 `wuShow`（1 位小数）、`fcFmt`；不要在显示时再做一次 `toFixed`。lb 力量项（`unit:"lbs"`）：体重 kg → `wuConv` 成 lb 后再加配重，PB 以 lb 存入序列，显示换算沿用现有双舍入（误差 ≤0.05）。
8. **`bw` 重名**：`liftNow` 的返回字段 `bw`（现在表示「徒手」）和计划里的 `bw`（自重动作）含义不同，改的时候建议把返回字段改名（例如 `bare`）或在注释里写清，避免串。
9. **`seriesOf` 的 `reps` 模式判断**（w 全 0 就是次数模式）对自重动作且有体重时不再适用，要先判断自重+体重；对非自重动作保持原判断（用户把卧推记成 0 的极端情况仍走次数）。
10. **次数上限**：`WO_MAX={sets:20,w:1000,r:999,m:1440,d:1000}` [VERIFIED: us-journey-tracker.html:708]，所以 `r` 最大 999，`pbOf` 的 12 次截断是必须的，否则 r=999 给 34×。

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| kg/lb 换算和输入回显 | 新的换算和小数处理 | 现有 `wuConv`、`wuShow`、`wuIn`、`woR2`、`wuKind` | 已处理往返无损和 0.01 舍入 |
| 云同步的字段合并 | 自己写体重合并 | `commit([key],fn)` + 幂等 `fn` | 同步靠 `ops` 重放，`fn` 必须幂等、按键定位 |
| 导入校验 | 自写校验流程 | 扩展 `importProblem` + `normalize` | 加载和导入共用同一条修正路径 |

## Common Pitfalls
见 B5。

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | 各公式的一手出处年份（Epley 1985、Brzycki 1998/1993、Wathan 1994、Mayhew 1992、Lombardi 1989、O'Conner 1989、Landers 1985）来自 Wikipedia 与训练记忆，未读原文 | A1、Sources | 低：只影响引用文字，不影响数值（数值已核对 wikitext） |
| A2 | LeSuer 1997 的具体结论只来自二手摘要（Mayhew、Wathan 对卧推准；仅 Wathan 对深蹲准；硬拉全部低估 9–14%） | A2 | 低：不影响推荐，仅用于说明「没有哪个公式最好」 |
| A3 | 体重两个月内变化几个百分点，向后兜底的误差小于公式误差 | B3 | 中：若所有者体重变化大（减脂/增肌），历史点的总重量会偏；可接受 |
| A4 | 引体实际举起质量略小于全部体重等偏差说法 | A4 | 低：只写进说明文字的措辞 |
| A5 | `def:60,target:100` 作为引体默认总重量；体重输入范围 20–500 kg | B2、B3 | 中：属所有者可见的默认值/边界，请在计划阶段让所有者确认 |
| A6 | 手填旧点当作「1 次」、卡片取训练 PB 与手填最大值较大者 | B5-5 | 中：改变了「有训练后 `cur` 不参与」之外的行为（`hist` 现在会参与），需所有者认可 |

## Open Questions

1. **次数 >12 按 12 算，是否可接受（非严格单调）？**
   - 已知：论文一致认为 >10 次估算变差；严格单调版本在 r=999 时给 34×。
   - 建议：按 12 截断，说明文字写明。所有者引体 8～10 次，暂不会碰到。
2. **向后兜底体重是否采用？** 建议采用（见 B3）；所有者若更想要「严格不用之后的体重」，则历史引体点会画不出来，需要他补记过去某天的体重。
3. **手填 `hist` 是否参与卡片 PB？** 建议参与（见 B5-5）；若所有者不想动手填历史的显示，可保持「只有无训练时才用手填」。

## Security Domain

`security_enforcement` 为 true [VERIFIED: .planning/config.json:50]。

| ASVS 类别 | 适用 | 控制 |
|-----------|------|------|
| V5 输入校验 | 是 | 体重输入：有限数字、换算为 kg 后在 BW_MIN..BW_MAX、两位小数；导入 `body` 键必须是真实日期（`importProblem`），值范围由 `normalize` 兜底 |
| V5 输出编码 | 是 | 新增的文案、体重数字进 `innerHTML` 前一律 `esc()`；`bw` 只接受布尔，不拼进属性 |
| V2/V3/V4/V6 | 否 | 不涉及认证、会话、访问控制、加密 |

已知威胁：导入文件里 `body` 带非数字、负数、`__proto__` 键 → `normalize` 用 `okDate` 过滤键、`fin` 过滤值，结果在新对象上构建，与 `workouts` 同一做法；不要用 `Object.assign` 直接并入。

## Sources

### Primary（论文摘要，PubMed）
- Reynolds, Gordon, Robergs 2006, JSCR 20(3):584-92 — https://pubmed.ncbi.nlm.nih.gov/16937972/ （本次读到摘要）
- Mayhew et al. 2008, JSCR 22(5):1570-7 — https://pubmed.ncbi.nlm.nih.gov/18714230/ （读到摘要）
- Nuzzo, Pinto, Nosaka, Steele 2024, Sports Med 54(2):303-321 — https://pubmed.ncbi.nlm.nih.gov/37792272/ ；全文 https://pmc.ncbi.nlm.nih.gov/articles/PMC10933212 （Table 1 教科书表）
- Johnson et al. 2009, JSCR 23(3):1022-8（引体 1RM 与次数）— https://pubmed.ncbi.nlm.nih.gov/19387371/
- Halet et al. 2009, JSCR 23(5):1496-502 — https://pubmed.ncbi.nlm.nih.gov/19620915/

### Secondary（二手汇总，MEDIUM）
- Wikipedia: One-repetition maximum（公式文本，原始 wikitext 核对）— https://en.wikipedia.org/wiki/One-repetition_maximum
- LeSuer et al. 1997, JSCR 11(4):211-213 — 仅有网络检索得到的二手概述，原文未能获取

### Tertiary（LOW）
- Marzagao 2026 预印本（未同行评审）— https://arxiv.org/abs/2603.17495
- 引体负荷-速度研究（只读到检索摘要）— https://pmc.ncbi.nlm.nih.gov/articles/PMC10203840

## Metadata

**Confidence breakdown:**
- 公式选择：MEDIUM —— 数值和性质已本地计算核对，准确性结论来自两篇一手摘要加二手概述
- 自重动作口径：MEDIUM —— Johnson 2009 支持总重量口径，无直接的引体次数预测公式研究
- 代码集成点：HIGH —— 逐段读过源码并对行号

**Research date:** 2026-12-10
**Valid until:** 公式部分长期有效；行号在应用文件下次改动后失效
