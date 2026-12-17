---
phase: quick-261208-wrm
plan: 01
subsystem: fitness
tags: [fitness, estimated-pb, wathan, body-weight, pull-up, charts, plan-editor]
status: complete
requires:
  - phase: quick-261121-uax
    provides: kg / lb 单位辅助函数（wuKind、wuConv、wuMain、wuIn 等）
  - phase: 15
    provides: 健身页、liftNow、seriesOf、趋势图
provides:
  - 力量目标卡的大数字改成历史最好的估算 PB（Wathan 公式，一次等于实际重量）
  - state.body（按日期的体重，kg 存储，同步键 body:<日期>）和记录区的体重一行
  - 自重动作（计划里的 bw 标记）按「体重 + 配重」估算
  - 趋势图默认看估算 PB，卡片和图共用 liftData
  - 编辑计划里的「自重动作」勾选框，目标不高于体重时卡片提示
affects: [fitness, plan-editor, charts]
actuals:
  tokens: 34000
  tasks: 3
  commits: 3
plan_head_before: 2576da70bdd9f0524ca879a80338f4b6ecbbe8de
plan_head_after: 811a41758c7057d2716945539828146ff66a3c11
key-files:
  created:
    - tests/e2e/fitness/pb.spec.ts
  modified:
    - us-journey-tracker.html
    - tests/support/constants.ts
    - tests/support/strings.ts
    - tests/support/fitness.ts
    - tests/e2e/fitness/goals.spec.ts
    - tests/e2e/fitness/units.spec.ts
    - tests/e2e/fitness/charts.spec.ts
    - tests/e2e/fitness/charts-data.spec.ts
    - tests/e2e/data/plan-normalize.spec.ts
    - tests/cloud/account-data.spec.ts
    - tests/cloud/fitness-sync.spec.ts
    - tests/cloud/plan-editor-fit.spec.ts
    - tests/README.md
key-decisions:
  - "Wathan 公式 f(r)=100/(48.8+53.8×e^(−0.075r))，r≤1 取实际重量，不封顶（所有者选定，推翻 RESEARCH.md 的 Epley 建议）"
  - "卡片和图共用 liftData，卡片的数永远是全部范围估算曲线的最高点"
  - "自重动作没有体重记录时不估算：卡片保持原来的退路并提示，图改看次数"
  - "体重存 state.body（kg，20 到 300），同步键 body:<日期>，不进 state.workouts"
  - "不在代码里改任何已保存的计划；目标不高于体重时只在卡片上提示"
---

# Quick 261208-wrm：健身页改用估算 PB，新增体重记录，引体按体重加配重估算

**一句话：** 力量目标卡和趋势图都改成 Wathan 公式的「估算只做一次能举多重」，记录区新增按日期的体重，引体这类自重动作按「体重 + 配重」估算，徒手从 8 个练到 10 个，70 kg 体重下卡片从 89.4 涨到 94.3。

## 计划体量（已接受的 checker 警告）

14 个文件、3 个任务、估计 200k token。快速任务最多 3 个任务（编排器的决定），所以没有再拆成更多任务或计划。为了降低任务 1 的负担，把计划里的自重标记（normalizePlan 的 bw、示例计划的引体、PLAN-05 用例）和新增的「目标不高于体重」提示都放到了任务 3，和编辑计划的勾选框一起做。在任务 3 之前，示例计划的引体靠 isBw 按 id 兜底就是自重动作，任务 1 和任务 2 的行为和之后一致。

## 三个提交

| 任务 | 提交 | 内容 |
| --- | --- | --- |
| 1 tracer | `9dc0ab7` | pbOf、isBw、体重辅助函数、liftData 和 liftNow、normalize 和导入检查里的 body、记录区体重一行、卡片的估算依据和提示，goals / units 和两个云端用例改期望 |
| 2 | `ead1425` | seriesOf 改用 liftData、默认指标估算 PB、指标顺序、说明文字，charts / charts-data / units 和云端用例改期望 |
| 3 | `811a417` | normalizePlan 的 bw、示例计划引体、tgtLow 提示、编辑计划勾选框、PLAN-05、两条云端用例、README |

提交 `commits:` 是用计划开始时记在 git 目录里的起点（`2576da7`）量出来的：3 个，没有未提交的代码改动。

## 按决定标签说明改了什么

- **[卡片]** 每张力量目标卡的大数字是这个动作所有训练（不晚于今天）里估算 PB 最高的一次，进度条按它和目标的比值；「最近一次训练：日期」保留；新增一行「估算依据：日期　某一组」，写明最好成绩来自哪一天哪一组（例：`40 × 3`、`徒手 × 10（体重 70 kg）`、`配重 5 kg × 8（体重 70 kg）`、手填的叫「以前手填的记录」）。归档区的力量项那一行也用同一个值。
- **[自重]** 自重动作（计划里 `bw` 为 true，没写这个字段时只有 id 恰好是 `pull` 的按自重处理）有体重记录时，每一组按「体重 + 配重」算总重量再估算：70 kg 体重徒手 8 个是 89.4 kg，10 个是 94.3 kg。目标也按总重量。输入方式没变（每组仍填配重，徒手填 0）。
- **[自重，没有体重]** 有训练但没有任何体重记录时，卡片保持原来的退路（最近一次训练里最重的配重，徒手显示「徒手完成，最多 N 次」），不显示估算依据、不显示进度条和百分比，加一行「记一次体重后，才能按「体重 + 配重」估算」；趋势图的三个指标都改看次数，说明里写明。任何卡片数字和图上的点都不会由配重单独算出（5 kg × 8 没有体重时卡片是 5，图是 8 次，不会是 6.4）。
- **[自重，目标口径]** 示例计划里引体的起始值 60、目标 100（总重量）。已保存的计划一个字都没改；自重动作的目标不高于（换成力量项自己单位的）体重时，卡片加一行「目标不高于体重，可能还是按配重填的，可以在「编辑计划」里改成「体重 + 配重」的总重量」。
- **[兜底]** 体重录入在记录区一行（按所选单位 kg | lb 输入，kg 存进 `state.body`，范围 20 到 300 kg），失焦或回车就保存，清空就删除那一天并带撤销。查找规则：训练当天及之前最近一条，没有就用之后最早一条，晚于今天的忽略。`normalize` 保留真实日期、有限数、20 到 300 kg 的条目；`importProblem` 拒绝键不是真实日期的 body。手填的旧力量点按 1 次参与卡片 PB，完全没有训练记录时仍回落 cur，再回落 def。
- **[趋势图]** 默认指标是估算 PB（刷新和退出登录之后也是），芯片顺序估算 PB、最大重量、总训练量；估算点用 Wathan，手填点按 1 次画成空心点（最大重量和估算 PB 两个指标里，总训练量没有）；自重动作有体重时三个指标都按「体重 + 配重」，图下说明写「自重动作按「体重 + 配重」算。」；说明文字不再写 Epley，改成平实说法并提到 Wathan 公式。
- **[公式]** `pbOf(total,r)`：r ≤ 1 取原重量，否则 `Math.round(total × 100 / (48.8 + 53.8 × e^(−0.075r)) × 10) / 10`。不封顶、不截断。

## 我在 [Discretion] 里定的事（节选，细节见计划）

- 卡片和图共用 `liftData(s,L,id,t)`，卡片的数永远是全部范围估算曲线的最高点（pb.spec 里有不变量用例钉住）。
- 总重量 = `woR2(体重换成力量项自己的单位 + 配重)`，所以 lbs 力量项也对：70 kg 体重在 lbs 引体里是 154.32，10 个估算 207.9。
- 体重是独立一行，不进训练草稿（不动 flDirty、flKeep 的逻辑）；这一行只在计划里有自重动作（且是重量单位）或这一天已有体重时才显示。
- 同步键 `body:<日期>`，没有扩展 `LEGACY_KEYS`（和 `wu` 一样，FIT-UNIT 用例钉着它的八个键）。
- `liftNow` 返回里原来叫 `bw`（所有组都是 0）的字段改名成 `bare`，免得和计划里的 `bw` 标记混淆。
- node 实算过的数字：70 kg 体重下 8 个 89.4、10 个 94.3、12 个 99、15 个 105.6、20 个 115.1（CONTEXT 里的 115.2 是手算的四舍五入，按 node 值为准）；卧推 40 × 8 是 51.1，40 × 3 是 43.6；135 lb × 5 是 157.4 lb = 71.4 kg。

## 与计划的偏差

**1. [Rule 1 - 行为] 「需要体重」只在有训练时才成立**
- **发现于：** 任务 2 写 seriesOf 时
- **问题：** 计划写的是自重动作没有体重记录就是 `need`，不看有没有训练。这样示例计划里从没练过的引体，空图的小标会变成「单组最多次数 · 次」，而且和卡片「没有训练就回落到起始值」不一致，也会让现有的「总训练量」等用例里引体的小标变掉。
- **修法：** `liftData` 里 `bw: "need"` 只在有训练日时才给；从没训练过的引体仍是重量模式的空图，卡片仍显示起始值。有训练的自重动作没有体重时的所有行为和计划完全一致。
- **提交：** `ead1425`

**2. [记录] 示例挑选带着 bw 标记**
`pickSample` 是整条深拷贝示例计划的力量项，所以通过「载入示例计划」或卡片挑选加进来的引体（id 以 `l-` 开头）会自带 `bw: true`，不需要手动勾选。计划里预想的是需要手动勾，下面所有者的步骤按实际行为写。

**3. [过程] 红绿顺序**
任务 1 的五条用例先写、跑出了 5 条失败（缺函数和缺界面），再实现、跑绿。任务 2 和任务 3 的用例也是先写，但我是先实现再第一次运行，没有单独观察到它们先失败的那一次；这些用例断言的数值（Wathan 估算点、体重总重量、`bw` 标记）在旧代码下不可能成立。

**4. [范围] 任务 2 的云端校验多跑了两个 spec**
任务 2 的云端校验除了 `fitness-sync.spec.ts` 还跑了 `fitness-log.spec.ts` 和 `migration.spec.ts`（它们读趋势图，默认指标变了，值得确认），都通过，没有因此改任何东西。

没有别的偏差；没有认证关卡；没有碰服务器、`deploy/`、`private/`、真实数据；没有 Rule 4 架构变更。

## 要所有者在发布后决定或确认的问题

- **OQ-1** 示例计划里引体的默认起始值 60、目标 100（kg，总重量口径）是合成的示例值。你自己保存的计划代码没有动，需要你自己改。
- **OQ-2** 体重的可接受范围 20 到 300 kg（研究里写的是 20 到 500，我收窄到 300 是为了多拦一些手滑）。
- **OQ-3** 引体有训练但还没有任何体重记录时，卡片显示的是以前的退路（记录过的最大配重，不标成估算）加一行「记一次体重」的提示，图改看次数；只要记过一次体重，全部历史都按总重量估算。

## 发布之后所有者要做的事（没有部署，发布是单独的、要你批准的一步）

1. 打开「编辑计划」，进「引体」：如果「自重动作」没勾就勾上（保存的计划里引体没有这个字段时，代码把 id 恰好是 `pull` 的当成自重动作，所以一般已经是勾着的；通过「载入示例计划」加进来的引体会自带标记）。然后把它的「目标值」和「默认起始值」改成总重量（体重 + 配重）。你已保存的目标 12 是配重口径，改之前卡片会显示「目标不高于体重…」那一行，进度会显示成已达到。
2. 在「健身」页记一次体重（记录区新增的「当天体重」一行）；以前的引体历史会按这个体重一起估算。
3. 先在每一台设备上接受「有新版本」的提示，再记体重：还停在旧页面的设备保存时会丢掉 `state.body` 和计划里的 `bw`（和 quick-261121-uax 里 `wu` 的情形一样，是已接受的过渡；训练数据不受影响）。

## 测试情况（实际观察到的）

- 默认套件整套：**257 条通过**（改动前 247，新增 10：pb.spec 9 条和 PLAN-05 一条），报告 REPORT OK，无 flaky。
- cloud 整套：**290 条通过**（改动前 288，新增 2），报告 REPORT OK，无 flaky。
- 各任务的定向运行：任务 1 默认 84 条、云端两个 spec 12 条；任务 2 默认 75 条、云端三个 spec 16 条；任务 3 默认 20 条、云端六个 spec 30 条，都是 REPORT OK。
- `APP_SHA256` 每个改了应用的提交里都重新记录，和最终文件一致。

**因新行为改过期望的现有用例（标题或数值）：**

| 文件 | 改了什么，为什么 |
| --- | --- |
| `goals.spec.ts` FIT-04（已改标题） | liftNow 的新形状：最好的估算（51.1、104.9、全 0 的最近一天不拉低历史最好的 23.3），回落值带 est/need/bare |
| `goals.spec.ts` FIT-01 卡片（已改标题） | 卧推 43.6、深蹲 33、硬拉 50、引体 0 没有进度条加「记一次体重」，保存 45 × 3 后 49；归档深蹲那行 38.1 |
| `units.spec.ts` | 卡片 43.6 / 96.1 lb，引体起始值 60 kg = 132.3 lb，lbs 力量项 71.4 kg / 157.4 lbs，卧推 72.1 lb；趋势图断言先切到最大重量 |
| `charts-data.spec.ts` 第一条（已改标题） | 估算点换成 Wathan（27.1、28.7、29.1），手填点在估算里变成一个空心点；第二条用一份引体标成非自重的计划，原来的全 0 次数规则不变 |
| `charts.spec.ts` | 讲最大重量的用例先切到最大重量；默认按下估算 PB；引体没有体重的次数图说明改成 NEED 那句；手填空心点用例（已改标题）加上估算 PB 的空心点和图例 |
| `account-data.spec.ts`（云端） | 15 × 5 的卡片值 17.5 |
| `fitness-sync.spec.ts`（云端） | 50 × 3 的卡片值和默认估算曲线的最后一个点都是 54.5 |

## 自检

- 没有留下占位或空实现（stub）；没有新的网络入口或服务器端改动。新的信任边界（`state.body`、计划里的 `bw`）按计划的威胁清单处理：`importProblem` 拒绝非日期键，`normalize` 只留合格条目，`normalizePlan` 拒绝非布尔，所有新增文字走 `esc()`，SEC-01 源码门槛和恶意渲染用例在整套里通过。
- 应用文件仍是纯 LF、没有 `style=` 属性。

## Self-Check: PASSED

- 文件存在：`us-journey-tracker.html`、`tests/e2e/fitness/pb.spec.ts`、本文件。
- 提交存在：`9dc0ab7`、`ead1425`、`811a417`，都是 HEAD 的祖先；`git status` 里没有未提交的代码改动（只有不属于本任务的未跟踪文件）。

## 上线（2026-12-16）

- 构建：`node deploy/build-site.mjs` 得到 BUILD_VERSION `739aa048b51a`（线上旧版本 `f99fb5fa3d7d`），`verify-site --check-bundle` 输出 BUNDLE OK (9 checks)。和上次发布的 `SHA256SUMS` 相比只变了 `BUILD_VERSION`、`server/nginx/usj-csp.conf`（页面内联块的哈希）、`site/index.html`、`site/sw.js`；`deploy/` 代码自上次发布以来没改。
- 上线前只读状态：`SITE_VERSION=f99fb5fa3d7d`、`PB_SERVICE_ACTIVE=active`、`PB_HEALTH=ok`、`NGINX_TEST=ok`、`UPLOAD_DIRS=0`。
- 批准清单：13 行（`SHA256SUMS` 自身 `111b3577…0086c` 加 `BUILD_VERSION`、`server/06-install-site.sh`、`server/nginx/usj-csp.conf` 和 9 个 `site/` 文件），只运行 06，不运行 03（没有迁移、钩子和环境变量的变化）。命令文件 sha256 `f30e5d4b…8a2f`，做法和 quick-261121-uax 的上线相同。
- 所有者批准：2026-12-16 展示清单、四个变化文件的白话说明和六条命令，所有者回复「批准」后按编号执行。
- 结果：命令 1、2 正常（本机核对 13 行 OK）；命令 3 `UPLOAD_CHECK=ok FILES=13`；命令 4（06）`SITE_VERSION=739aa048b51a`、`SITE_FILES=9`、`SITE_SWAP=done`、`CSP_CONF=installed`、`CSP_TRANSITION=done`、`NGINX_RELOAD=done`；命令 5 删除上传目录；命令 6 `VERIFY OK (19 checks)`，第一次运行即通过。
- 之后的只读状态（约 07:34 UTC）：`SITE_VERSION=739aa048b51a`、`PB_SERVICE_ACTIVE=active`、`PB_HEALTH=ok`、`NGINX_TEST=ok`、`UPLOAD_DIRS=0`。PocketBase 全程没有停，账号数据没有动。
- 所有输出都经过 `tools/privacy/redact.mjs`，`--check` 干净。
- 还要所有者做：每台设备点「有新版本」更新后，在「编辑计划」里确认引体勾了「自重动作」，把目标和起始值改成「体重 + 配重」的总重量，然后记一次体重。
