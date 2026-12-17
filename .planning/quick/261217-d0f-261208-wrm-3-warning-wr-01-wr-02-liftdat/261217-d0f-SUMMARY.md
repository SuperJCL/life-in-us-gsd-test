---
phase: quick-261217-d0f
plan: 01
subsystem: fitness-estimated-pb
tags: [fitness, liftData, liftNow, bodyweight, review-fix, playwright]
requires:
  - quick-261208-wrm
provides:
  - "同一天多条手填旧点在 liftData 里合并，卡片、曲线、数据表读同一个点"
  - "自重动作没有体重时，卡片和已归档区显示次数或一字线，不显示配重"
affects:
  - us-journey-tracker.html
  - tests/e2e/fitness
  - tests/cloud/fitness-sync.spec.ts
status: complete
commits: 3
plan_head_before: e0933bc
plan_head_after: 237182b132cac5a41ed7940329abcce83b5928f9
key-files:
  modified:
    - us-journey-tracker.html
    - tests/support/constants.ts
    - tests/support/strings.ts
    - tests/e2e/fitness/pb.spec.ts
    - tests/e2e/fitness/goals.spec.ts
    - tests/cloud/fitness-sync.spec.ts
    - tests/README.md
decisions:
  - "need 有训练时 liftNow 的 v 仍是最重的配重（只改显示，不改纯函数的返回值）"
  - "新增 T_FC_EMPTY_NEED：只有手填点的自重动作没有体重时，图的空状态不再说「选更长的时间范围」"
actuals:
  tokens: 60000
  tasks: 3
  commits: 3
completed: 2026-12-17
---

# Quick 261217-d0f：修 261208-wrm 审查的 3 条 Warning

三条边角问题（WR-01、WR-02、WR-03）都已修好：卡片永远是估算曲线上的一个点，自重动作没有体重时不会显示错口径的数字。没有部署，没有动服务器。

## 每条修了什么

**WR-02（同一天两条手填旧点）**：`liftData` 按日期合并手填点，只留 `v` 最大的一条（同值取先出现的）。卡片本来就取大的，曲线原来画先出现的，现在两边读同一个点，数据表里这一天只有一行。`liftData` 仍然只读，存的旧点历史没动，已归档区的 `.hist` 仍列出每一条。

**WR-03（只有手填点的自重动作）**：`need` 现在也覆盖「自重动作、没有体重、只有手填旧点」。
- `liftNow` 无训练：need 返回 `v: null`、`need: true`；有体重（tot）且有旧点时，按总重量取最高的旧点（`est` 为真，`date` 是 null，`pb.old`）；其余退路（只有 cur、旧点晚于今天、非自重动作）不变。
- 曲线是次数模式、没有点，但 `any` 为真，空状态用新文字 `T_FC_EMPTY_NEED`。
- 记一次体重后，旧点按「体重 + 配重」换算，卡片和曲线是同一个总重量。

**WR-01（卡片和已归档区显示配重）**：新增 `needBig`。need 有训练时大数字是最多的次数加「次」，没有训练是一字线（没有单位、没有换算小字、没有进度条）。已归档区同样处理，进度条宽度为 0，不会再出现 `null` 或配重对着总重量目标。

## 要告诉所有者的口径变化

自重动作以前手填的旧点是旧的配重口径。现在没有体重记录时，它们不再显示成数字，也不画在图上，直到记了一次体重。记了体重之后按「体重 + 配重」换算，比如手填 4、体重 70 kg，卡片和曲线都显示 74。

## 规划时定下的两件事

- need 有训练时，`liftNow` 的 `v` 仍是最重的配重，原来的纯函数期望不动。只改显示，注释里写明这个 `v` 不当数字显示。
- 图的空状态：只有手填点时用 `T_FC_EMPTY_RANGE` 是错的（换更长范围没有用），所以新增 `T_FC_EMPTY_NEED`。只在 need 且全部范围没有点时显示；有训练但这段范围里没有点，仍是 `T_FC_EMPTY_RANGE`。

## 保留的重复（设计如此）

每组都是 0 时，大数字写「10 次」，下面的说明仍是「徒手完成，最多 10 次」，两处内容重复。

## 没动的

IN-01 到 IN-04 没碰。没有部署：上线是另一步，要所有者批准，每台设备都要点「有新版本」。

## 改过的旧期望

| 文件 | 改动 | 原因 |
|---|---|---|
| `pb.spec.ts`（引体记体重主流程） | 没有体重时 `'0'` 改 `'8'`，单位 `' 次'` | 卡片大数字是最多的次数 |
| `goals.spec.ts`（卡片综合用例） | `'0'` 改 `'10'`，单位 `' 次'` | 同上 |
| `tests/cloud/fitness-sync.spec.ts` | B 设备没有体重时 `'0'` 改 `'10'` | 同上 |

另有 `pb.spec.ts` 里两处注释说明 `liftNow` 的 `v` 仍是配重。

## 新增用例

- `pb.spec.ts` 新增 5 条：同一天合并（纯函数）、同一天合并（页面，含数据表）、只有手填点的自重动作（纯函数）、有训练没体重显示次数（页面）、只有手填点显示一字线并在记体重后换算（页面）。
- `goals.spec.ts` 新增 1 条：已归档的自重动作没有体重时显示次数或一字线，进度条为 0。
- 默认套件 257 增加到 263，云端套件 290 不变。`tests/README.md` 的 pb.spec 条数改为 14，并补了说明。

## 验证结果

| 套件 | 总数 | 通过 | flaky | 失败 |
|---|---|---|---|---|
| 默认（全量，BELOW_NORMAL，1 worker） | 263 | 263 | 0 | 0 |
| 云端（全量） | 290 | 290 | 0 | 0 |

分任务的定向运行：任务 1 的 fitness 目录 55 条通过；任务 2 的 fitness、security、synthetic-data、stable-ids、clean-clone 共 81 条通过，云端 fitness-sync、plan-archive-view、account-data 共 19 条通过。两条新用例（任务 1）和四条新用例（任务 2）都先看到变红再变绿。

## 提交

| 任务 | 提交 |
|---|---|
| 1 同一天手填旧点合并（WR-02） | 0abebbb |
| 2 need 覆盖只有手填点的自重动作、卡片和已归档区显示次数或一字线（WR-03、WR-01） | afba33f |
| 3 README 用例数和说明 | 237182b |

每次改应用都在同一提交里重新记录了 `APP_SHA256`。

## 偏离计划

无。计划按原样执行。唯一的小调整：本地 `tests/support/strings.ts` 等文件的工作区换行是 CRLF（`core.autocrlf`），用脚本按原有换行改写，提交内容在索引里仍是 LF。

## Threat Flags

无新增攻击面：没有新端点、存储字段或信任边界。`needBig` 里次数经过 `esc()`，新文字是常量，SEC-01 和安全目录用例通过。

## Known Stubs

无。

## Self-Check: PASSED

三个提交都在当前分支，`APP_SHA256` 与应用文件一致，两个套件的 REPORT 都是 OK。

## 上线（2026-12-17）

- 构建：`node deploy/build-site.mjs` 得到 BUILD_VERSION `9f99916500ee`（线上旧版本 `739aa048b51a`），`verify-site --check-bundle` 输出 BUNDLE OK (9 checks)。和上次发布的 `SHA256SUMS` 相比只变了 `BUILD_VERSION`、`server/nginx/usj-csp.conf`（页面内联块的哈希）、`site/index.html`、`site/sw.js`；`deploy/` 代码、迁移和钩子没改。
- 上线前只读状态：`SITE_VERSION=739aa048b51a`、`PB_SERVICE_ACTIVE=active`、`PB_HEALTH=ok`、`NGINX_TEST=ok`、`UPLOAD_DIRS=0`。
- 批准清单：13 行（`SHA256SUMS` 自身 `516236a8…80e15e` 加 `BUILD_VERSION`、`server/06-install-site.sh`、`server/nginx/usj-csp.conf` 和 9 个 `site/` 文件），只运行 06，不运行 03。命令文件 sha256 `b1856cb4…16df79`，做法和 quick-261208-wrm 的上线相同。
- 所有者批准：2026-12-17 展示清单和六条命令，所有者选择「批准」后按编号执行。
- 结果：命令 1、2 正常（本机核对 13 行 OK）；命令 3 `UPLOAD_CHECK=ok FILES=13`；命令 4（06）`SITE_VERSION=9f99916500ee`、`SITE_FILES=9`、`SITE_SWAP=done`、`CSP_CONF=installed`、`CSP_TRANSITION=done`、`NGINX_RELOAD=done`；命令 5 删除上传目录；命令 6 `VERIFY OK (19 checks)`，第一次运行即通过。
- 之后的只读状态（约 18:23 UTC）：`SITE_VERSION=9f99916500ee`、`PB_SERVICE_ACTIVE=active`、`PB_HEALTH=ok`、`NGINX_TEST=ok`、`UPLOAD_DIRS=0`。PocketBase 全程没有停，账号数据没有动。
- 所有输出都经过 `tools/privacy/redact.mjs`，`--check` 干净。
- 还要所有者做：每台设备点「有新版本」更新。
