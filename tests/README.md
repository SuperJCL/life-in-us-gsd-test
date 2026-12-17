# 测试使用说明

## 1. 这是什么

这里是对单文件网页应用 `us-journey-tracker.html` 的本地黑盒浏览器测试。测试用 Playwright Test 驱动本机 Edge，只使用合成数据，不连接任何线上服务。应用从 v2.0 起按阶段计划修改，每次修改都要同步更新 sha256 基线。

## 2. 准备

- 需要 Node.js 20 或更高版本，以及系统自带的 Microsoft Edge。
- 应用文件 `us-journey-tracker.html` 就在仓库根目录，里面只有合成的示例计划（见 `PRIVACY.md`），克隆后直接 `npm ci --ignore-scripts` 和 `npm test` 即可。缺少它说明检出不完整，`npm test` 会在启动阶段用中文提示你检查检出，而不是报出看不懂的错误。
- 所有者另有本机的 `private/plan-seed.json`（原计划，不进仓库）。没有它时，不涉及应用文件的提交照常检查（规则 D 跳过）；提交或推送应用文件会被隐私检查以退出码 2 阻止。没有个人计划的人可以建一份空种子 `{"v":1,"plan":{}}` 选择加入（见 `PRIVACY.md` § 5）。
- 克隆后先运行一次 `git config core.hooksPath .githooks`，启用隐私钩子，详见 `PRIVACY.md`。这条命令只影响本仓库。
- 安装依赖用 `npm ci --ignore-scripts`。它只按 lockfile 安装项目内依赖，不运行安装脚本，不会下载浏览器。

## 3. 运行

- `npm test`：无界面跑完全部用例。
- `npm run test:ui`：Playwright UI 模式，可以逐步回放每个用例的动作和页面快照。它会打开一个使用本机 Edge 或 Chrome 的窗口。如果提示需要安装浏览器，不要安装，按第 8 节“浏览器出问题时”处理。

- `npm run test:cloud`：跑 `tests/cloud/` 下的 cloud 用例（真实 PocketBase SDK 对 Node 侧的假 PocketBase），同样低优先级、1 个 worker。它和 `npm test` 共用 4789 端口，所以不能同时跑（本来也不应并发）；只在阶段收尾和发布前手动跑，日常不需要。换 PocketBase 或 SDK 的版本、或怀疑假服务器与真实实例漂移时：先经所有者批准，再用 `node tools/pb/record-samples.mjs` 重新录制协议样本、`node tools/pb/record-samples.mjs --check` 扫描样本目录，最后跑 `npm run test:cloud`（其中 `tests/cloud/pb-contract.spec.ts` 逐场景比对假服务器与样本）。

- `npm run pb:isolation`：手动运行的账号隔离脚本。需要先按 `tools/pb/PB-LOCAL.md` 完成所有者批准的下载；它在一次性本机 PocketBase 上用合成账号逐条断言账号隔离（注册关闭、只能读写自己的数据、实时事件不外泄、令牌和改密码），输出只有 PASS/FAIL 和规则名，最后一行 `ISOLATION OK N/N`；`node tools/pb/isolation-check.mjs --self-test` 不需要程序。它不在 `npm test` 和 `npm run test:cloud` 里。

只跑部分用例时，把参数接在 `--` 后面，例如 `npm test -- -g "IO-01"`。

需要机器判定“没有失败、没有 flaky、指定的用例都实际运行”时，用 `PW_JSON_REPORT=test-results/<名字>.json` 前缀运行（同时加 `--workers=1` 最省资源），再用 `node tools/test-report/check-report.mjs <报告> "<标题>" …` 检查，通过时输出 `REPORT OK`；报告里任何不带 known-bug 注解的 skipped 用例、没有 test 的 spec、同标题一过一败都会判为失败；全量回归再加 `--min-expected N`（至少跑了 N 条），否则被过滤或被中断的部分运行也会得到 `REPORT OK`；`node tools/test-report/check-report.mjs --self-test` 是它的反向对照，证明脚本在该失败时会失败。原因：配置里 `retries: 1`，单看退出码分不出“重试后才通过”的用例，也看不出用例是不是被过滤掉没跑。报告只放在已被 git 忽略的 `test-results/` 下，只在本机读，只打印计数和标题。

## 4. 看报告

- HTML 报告生成在 `playwright-report/`，不会自动弹出。用 `npx playwright show-report` 打开：它只在本机起一个查看服务，使用项目内已装好的 Playwright，不安装任何东西。看完在终端按 Ctrl+C 结束查看服务。
- 如果运行 `npx playwright show-report` 后没有自动打开浏览器（例如在内嵌终端里），终端会打印一个 `http://localhost:9323` 形式的地址，手动在浏览器里打开它即可。查看服务会一直运行，直到你按 Ctrl+C。
- 失败时的截图和 trace 只保存在 `test-results/`，已被 git 忽略。里面可能拍到个人计划文字，不要上传，也不要提交。

## 5. 目录结构

| 路径 | 放什么 |
|------|--------|
| `tests/support/` | 常量、界面文案、`test.ts`（唯一的测试入口和 fixture）、`app.ts`（AppHarness）、`composer.ts`（记一笔）、`editor.ts`（编辑弹窗）、`toast.ts`（toast）、`calendar.ts`（日历视图读回）、`goals.ts`（目标视图读回和内置任务的页面内操作，含读「已归档」区的 `readArchived`）、`plan-editor.ts`（编辑计划页的 helper，见“Phase 12 的云端用例”一节）、`plan-picker.ts`（「从示例里挑」挑选对话框的 helper，见“Phase 14 的云端用例”一节）、`timeline.ts`（时间线读回）、`import-file.ts`（内存导入文件和确认框处理）、零依赖静态服务器 |
| `tests/e2e/` | 面向功能的用例，例如 `smoke.spec.ts` |
| `tests/e2e/platform/` | 测试平台自身的用例：护栏自检、固定时钟、应用完整性、仓库卫生、干净克隆（SEC-04）、运行时探针、已知 bug 登记护栏；Phase 13 的 `site-assets.spec.ts`（清单和图标的文件级检查）和 `deploy-tools.spec.ts`（部署工具自检和上传包离线核对，见“Phase 13 的用例”一节） |
| `tests/e2e/storage/` | 存储模式用例，例如账户模式 `account-mode.spec.ts`，以及 USJ_CONFIG 配置缝 |
| `tests/e2e/data/` | 合成数据用例：完整 fixture、旧类别名、最小状态在三个视图里的呈现，以及冻结 id 和旧备份映射、normalizePlan 单元用例 |
| `tests/e2e/week/` | 本周视图：渲染、周导航、记一笔、预设标签、拖放、复盘，以及已知 bug 的成对用例 |
| `tests/e2e/editor/` | 编辑弹窗：从本周、日历、时间线三个入口修改，删除加撤销，完成计划的弹窗 |
| `tests/e2e/calendar/` | 日历视图：月历网格、月份导航、日面板、删除加撤销和 toast 过期，以及 B1（日面板草稿）、N1（日面板删除）已知 bug 的对照加标记用例 |
| `tests/e2e/goals/` | 目标视图：目标组和力量卡、力量值保存、任务勾选、截止日期和自定义待办，以及 N1（目标页勾选任务）已知 bug 的对照加标记用例；`plan-entry.spec.ts`：本地版没有编辑计划入口，`#plan` 显示目标页（D-13） |
| `tests/e2e/io/` | 导出与导入：日历 CSV、JSON 备份，导入的确认、取消、错误文件、往返和旧类别迁移，以及 B2、N3 修复后的回归用例；导出内容读 Playwright 下载事件（`downloadOf`） |
| `tests/e2e/security/` | 转义、导入白名单和加载修正：渲染防线（`escaping.spec.ts`：入口检查绕过的变体、计划值变体、检测器反向对照、源码门槛，以及两道防线合在一起的真实应用用例）、入口防线（`id-whitelist.spec.ts` 的页面用例和 `state-validation.spec.ts` 的 Node 侧单元用例）；两道防线各自独立成立，也要合在一起成立 |
| `tests/e2e/timeline/` | 时间线：按月倒序、类别和“完成的计划”筛选、空状态、跨年、新增内容的联动 |
| `tests/e2e/narrow/` | 窄屏（520 × 900）：编辑弹窗底部面板、日历圆点、本周纵向排列、选日后滚动 |
| `tests/mocks/` | 账户模式用的 `window.claude` mock：页面侧 `claude-runtime.ts`、Node 侧 `claude-backend.ts`（`MockBackend`），以及契约对齐说明 `CONTRACT.md`；cloud 用的假 PocketBase：Node 侧 `pb-server.ts`（`FakePbServer`，门面同 `MockBackend`）和页面侧 `pb-runtime.ts`（假 EventSource）；`PB-CONTRACT.md`（服务器 0.41.1 配 SDK 0.28.1 的协议契约：版本、归一化、已实现端点、有意偏差、规则语义）；`pb-samples/`（从本机真实实例录下、归一化后的协议样本，`rest.json` 和 `realtime.json` 共 28 个场景，只能由 `record-samples.mjs` 重新录制，不手改） |
| `tests/cloud/` | cloud 专属用例，只在 `npm run test:cloud` 里运行：harness（`cloud-harness.spec.ts`）、登录与云端存取（`login.spec.ts`）、会话与登录过期（`session.spec.ts`）、对账与编辑门控（`reconcile-gate.spec.ts`）、冲突留底（`conflict-snapshot.spec.ts`）、容量上限（`capacity.spec.ts`）、账号数据隔离（`account-data.spec.ts`）、退出登录（`logout.spec.ts`：清除顺序、重复点击、离线退出、工具栏账号提示、跨标签页退出）、错误注入开关自检（`pb-faults.spec.ts`）、多设备（`multi-device.spec.ts`：第二台设备读到第一台保存的数据，第二台设备的外部请求经共享护栏报告）、同源与 SDK 完整性（`same-origin.spec.ts`：INFRA-03 的同源请求、SRI、篡改对照）、cloud 护栏自检（`guard-cloud.spec.ts`）、PROBE-9（`probes-cloud.spec.ts`）、契约自测（`pb-contract.spec.ts`：对场景表的每个场景在全新的假服务器上执行同一组请求，与真实样本比较状态码、键集合、归一化后的正文和令牌声明，再加一条版本一致性用例）、Phase 11 的五个 spec（`import.spec.ts`、`import-sync.spec.ts`、`import-undo.spec.ts`、`export.spec.ts`、`migration.spec.ts`，见“Phase 11 的云端用例”一节）、Phase 12 的六个 spec（`plan-archive-view.spec.ts`、`plan-editor.spec.ts`、`plan-editor-groups.spec.ts`、`plan-editor-fit.spec.ts`、`plan-editor-archive.spec.ts`、`plan-editor-sync.spec.ts`，见“Phase 12 的云端用例”一节）、Phase 13 的三个 spec（`sw-offline.spec.ts`、`sw-update.spec.ts`、`csp.spec.ts`，见“Phase 13 的用例”一节）、Phase 14 的一个 spec（`plan-onboarding.spec.ts`，见“Phase 14 的云端用例”一节） |
| `tests/fixtures/` | 合成数据，每个 fixture 都带 `_synthetic` 标记：`full-state.json`（完整状态，后续阶段共用）、`legacy-categories.json`（旧类别名映射）、`minimal-state.json`（最小空状态）、`local-seed.json`（本地与账户模式的小种子）、`malformed-imports.ts`（畸形导入内容，只是内存常量） |
| `tools/plan/` | 本地计划工具：`extract-plan.mjs` 只读 `private/` 下的原件副本，检查示例计划与种子没有共享内容；`migrate-backup.mjs` 把种子计划和原 Artifact 的旧备份合成一个新格式文件（用法见“Phase 11 的云端用例”一节，默认模式和 `--plan-only` 只由所有者运行） |
| `tests/PROBES.md` | 运行时探针的结论 |
| `tests/KNOWN-BUGS.md` | 已知 bug 登记表：编号、出处、对照用例和标记用例的标题、期望行为和现状 |

## 6. 约定

- 用例标题用英文，以需求编号或 `PROBE` 开头，例如 `IO-01 ...`、`PROBE-3 ...`。
- 注释和说明文档用中文；变量名、函数名、文件名用英文。
- 界面中文文案只放在 `tests/support/strings.ts`，用例里不写死。
- spec 只从 `tests/support/test.ts` 导入 `test` 和 `expect`，不直接导入 `@playwright/test`。
- 种子数据用“没有才写”的 init 函数写入 localStorage，防止 `reload` 时覆盖刚保存的新数据。
- 持久化断言按固定顺序：先 `expect.poll` 到 localStorage 里有数据，再 `reload`，最后断言 DOM。不要用固定睡眠。
- 护栏自检只用 `guard.remove(kind, match)` 删掉自己制造的那一条违规，删除前先断言该类记录恰好是预期的那几条；不提供清空全部记录的方法。
- cloud 配置（`playwright.cloud.config.ts`）把 `USJ_TEST_MODE` 设为 `cloud`，护栏随之换成 cloud 策略：应用来源下只放行页面、应用文件和同源的 SDK（`/vendor/pocketbase.iife.js`），假服务器没接住的 `/api/*` 和所有其他来源都记为违规。默认 `npm test` 用 v1 策略：应用来源下只放行 `/` 和 `/us-journey-tracker.html`。
- cloud 模式下应用自己同源加载 SDK 并显示登录页，AppHarness 只负责打开页面、登录和等就绪（`open({ mode: 'cloud', login: 0 })`）；Phase 8 的设施用例（只验证假服务器和 harness 本身）用 `backend: null` 打开，应用走本地路径，harness 自己注入 SDK。故意让 SDK 加载失败的用例加 `sdkRefused: true`，就绪只等登录页。
- `USJ_TEST_MODE=cloud` 时 AppHarness 把 `account` 模式映射成 `cloud`（Phase 9 应用接上云端后才对 v1 的账户用例生效）；默认配置下 `account` 和 `local` 不变。
- 用例不稳定（flaky）就是缺陷。配置里 `retries` 是 1，但一次重试通过也要查明原因，不能靠重试掩盖。

## 7. 护栏

每次 `npm test` 都自动生效，下面每一项都有对应的用例证明它会在该失败的时候失败：

- **网络拦截**（`tests/e2e/platform/guardrails.spec.ts`、`tests/e2e/platform/probes.spec.ts`）：分几道。
  1. `context.route` 只放行应用自己的来源；v1 策略下两个字体主机直接中止并记为“已预期拦截”（应用自己已不再请求它们，护栏自检用页面主动 fetch 来证明这一支）；其他外部 HTTP 请求会让用例失败。Phase 9 起应用不加载任何外部资源，cloud 策略把字体主机也记为违规。
  2. `--host-resolver-rules` 让除 `127.0.0.1` 之外的主机名都解析失败。
  3. 死代理 `127.0.0.1:9` 让所有非回环连接只能连到本机一个关闭的端口。

  `route` 只看得到 HTTP 请求，看不到浏览器直接发起的 socket 连接（例如 WebSocket）。后两道（第 2、3 道）就是为这类连接准备的。哪一层已被证明，以 `tests/PROBES.md` 的 PROBE-2 为准：
  - 解析层已证明：直连的名字（实测只有回环名 `localhost`、`probe.localhost`）除 `127.0.0.1` 外都解析失败（`ERR_NAME_NOT_RESOLVED`）；经过代理的名字（例如 `.invalid` 主机）浏览器不在本机解析，由代理层保证，表现为 `ERR_PROXY_CONNECTION_FAILED`。
  - 代理层已证明：`.invalid` 地址和 WebSocket 都只到达代理，页面请求以 `ERR_PROXY_CONNECTION_FAILED` 失败。
  - 应用不再有 `preconnect`：PROBE-2c 断言应用打开后录制代理里没有任何字体主机连接（INFRA-03 的回归检查）；route 看不到的其他 socket 连接由已证明的两层（解析规则加死代理）挡住。
  - 探针里观察到 Edge 自己的后台流量（`bing.com`、`edge.microsoft.com`）也只到达了本机的录制代理，没有到达任何真实主机。
- **两档策略**（`tests/support/test.ts` 的 `classifyRequest`、`guardPolicy`、`attachGuard`）：v1 策略（默认 `npm test`）在应用来源下只放行 `/`、`/us-journey-tracker.html`、`/manifest.webmanifest` 和 4 个主屏图标（`/icons/` 下的 `icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon-180.png`），其他路径（例如 `/package.json`）记为违规；cloud 策略（`npm run test:cloud`）在应用来源下只放行 `/`、`/us-journey-tracker.html`、`/vendor/pocketbase.iife.js`、`/sw.js`、`/manifest.webmanifest` 和同样的 4 个主屏图标。两档都有故意违规的自检（v1 在 `guardrails.spec.ts`，cloud 在 `tests/cloud/guard-cloud.spec.ts`）。第二台“设备”（第二个 context）用 `attachGuard` 复用同一套策略（由 `openDevice` 完成，见 § 13）。
- **guard 能报警的范围**（`tests/support/test.ts`）：route 看得到的 HTTP 请求、页面发起的 WebSocket、同一 context 里任何 page（包括用例后开的）的未捕获异常和 `console.error`，都会让用例失败。route 看不到的 socket 连接（例如 WebSocket）这类不产生 Playwright 事件的连接，guard 无法报警，只能由解析层和死代理挡住（PROBE-2 证明）。
- **固定时钟**（`tests/e2e/platform/environment.spec.ts`）：页面时间固定在 2026-03-18 中午（UTC），时区 `America/New_York`，语言 `zh-CN`，结果与机器设置无关。
- **页面错误**（`tests/e2e/platform/guardrails.spec.ts`）：页面里未捕获的异常和 `console.error` 会让用例失败，不会被悄悄吞掉；已预期拦截的字体请求产生的噪音会被过滤。
- **应用完整性**（`tests/e2e/platform/app-integrity.spec.ts`）：测试记录了应用文件的 sha256 基线，基线随每次应用改动在同一次提交里有意识地更新；改了不更新时 SAFE-02 变红。
- **合成标记**（`tests/e2e/platform/repo-hygiene.spec.ts`）：fixture 必须带 `_synthetic`，报告和截图目录必须被 git 忽略。

## 8. 浏览器出问题时

- 绝对不要运行 `npx playwright install`，任何形式都不要，也不要运行 `npm init playwright`。测试使用系统自带的 Edge，不需要下载浏览器；安装命令会往你的机器上装东西，也可能装错包。
- Edge 启动失败时，可以临时改用本机 Chrome：PowerShell 里运行 `$env:PW_CHANNEL='chrome'; npm test`，Git Bash 里运行 `PW_CHANNEL=chrome npm test`。
- 两个都不行时，停下来排查，不要安装浏览器。

## 9. 隐私

本仓库会公开，所以：

- 只用合成数据，fixture 必须带 `_synthetic` 标记。
- 不复制个人计划文字到测试、fixture 或文档里。应用里只有合成的示例计划，所有者的原计划只在本机种子里。
- 不提交报告、截图和 trace。
- 不使用 `--no-verify` 跳过隐私钩子。
- 详见 `PRIVACY.md`。

## 10. 探针结论

PROBE-1 到 PROBE-9 的结论、证据和采用的方案见 `tests/PROBES.md`；其中 PROBE-8 是 B2（取消导入后再选同一个文件）的 spike。PROBE-1 到 PROBE-8 每次 `npm test` 都会重新运行，PROBE-9 起在 `npm run test:cloud` 里运行，假设不成立时用例会变红。

## 11. 账户模式

应用在 Claude Artifact 里通过 `window.claude` 的 `db` 存数据；在本地直接打开时没有它，会退回 localStorage。账户模式就是在页面里装上 mock，让应用走 `db` 这条路，并且把读写和导出都记在 Node 侧，用例可以直接读到。

- **怎么打开：** `await app.open({ mode: 'account', seed, userId, expectStore })`。`mode` 默认是 `'local'`，所以本地模式的用例不用改。`seed` 写进 Node 侧的 `MockBackend`，不写 localStorage；`userId` 缺省是合成用户 `synth-user-0001`，显式传 `null` 表示没有身份；`expectStore` 只给下面的反向对照用例用。
- **就绪条件（D-08）：** 状态栏显示账户同步文案；导出按钮（`#exportCsv`、`#exportJson`）自 Phase 11 起在所有环境里总是显示，`app.open()` 和 `app.reload()` 内部仍会等它们可见，用例不用自己再等。
- **怎么读记录（D-09）：** 用 `app.backend.reads`（每次读取的路径）、`app.backend.writes`（每次写入的路径和内容）、`app.backend.downloads`（Claude 的 downloads 能力收到的文件，应用自 Phase 11 起不再调用它，所以一直是空的）、`app.backend.lastState()`（账户文档的当前内容，还没有文档时是 `null`）。不要用 `page.evaluate` 去读 mock 的数据。保存有 600 ms 防抖，等写入落盘用 `app.expectPersisted(...)`，它内部是 `expect.poll`，不用固定睡眠。
- **`app.expectAccountMode()` 和反向对照（D-07）：** 它检查三件事：状态栏是账户同步文案；mock 恰好记录到预期次数的读取，且路径是账户文档路径；页面 localStorage 里没有应用的键。`reload` 之后读取次数会变多，用 `app.expectAccountMode({ reads: 2 })`。为了证明这个检查不是永远通过，`tests/e2e/storage/account-mode.spec.ts` 里有一条常驻的反向对照用例：用 `userId: null` 打开应用，应用会静默退回 localStorage，这时 `expectAccountMode()` 必须失败。它每次 `npm test` 都会运行。
- **mock 只做正常路径：** 没有拒绝、错误码、限流和延迟（它们是 v2 的 ERR-01 到 ERR-04）。对齐的契约版本、已实现和未实现的条目、mock 的结构和重新核对的步骤都写在 `tests/mocks/CONTRACT.md` 里，契约自测在 `tests/e2e/platform/mock-contract.spec.ts`。
- **网络：** binding 是页面和本机 Node 进程之间的往返，不走网络，所以 guard 和第 7 节的网络兜底都不变。

## 12. 合成数据与导出

- **四个 fixture 的用途：** `full-state.json` 是 Phase 2 到 5 共用的完整状态（各类别的记录、任务状态、自定义待办、力量历史、复盘、预设标签增删）；`legacy-categories.json` 检查旧类别名迁移；`minimal-state.json` 是只有标记的最小状态，用来测空导出和空视图；`malformed-imports.ts` 是畸形导入内容，只是内存常量，不落盘，避免被误认成真实备份（D-11）。`local-seed.json` 是本地与账户模式冒烟用的小种子。
- **读取和推导：** `loadFixture(name)` 与 `withoutSynthetic(state)` 在 `tests/support/fixture-files.ts`；应用的 normalize 会丢掉 `_synthetic`，所以导出的备份要和去掉它的 fixture 比较。`tests/support/expect-from-fixture.ts` 里是按规格独立写的推导函数。期望值一律从 fixture 推导，不在用例里抄数字（D-13）。
- **位置 id：** 内置任务 id 自 Phase 7 起冻结在示例计划里，不再随顺序变化（PLAN-05）；`tests/support/task-ids.ts` 里记录的就是这组冻结 id。
- **内置任务文字：** 只在运行时从目标页的 aria-label 读取，放在单个用例的内存里，不写进任何文件、annotation 或报告（D-14）。
- **导出用例：** 读 Playwright 的下载事件（`tests/support/download.ts` 的 `downloadOf(page, click)`）：内容只在内存里比较，临时文件读完即删，不写文件、不附加到报告（D-16）；需要读下载的 spec 自己写 `test.use({ acceptDownloads: true })`，`playwright.config.ts` 和 `playwright.cloud.config.ts` 的默认值不变。JSON 是新格式的完整备份（旧路径也是，D-10），日历 CSV 的期望由独立生成器 `expectedCalendarCsv` 算出，再用用例里手写的金标准行锚定转义规则、80 字符截断和日期格式（D-15）；金标准与应用不一致时先按规格核对金标准，不要把它改成应用的输出。B7（CSV 公式注入）的规则：以 `=`、`+`、`-`、`@`、制表符、回车开头的单元格前面多一个英文单引号，再按原来的规则加引号（回车也触发加引号）；金标准行在 `IO-06 calendar cells that start with a formula character get a leading quote (B7)`，同时约束应用的 `csvCell` 和独立生成器的 `csvCell`。云端版的导出用例（桌面和手机宽度、不含账号标识、375 宽工具栏、计划留底导回）在 `tests/cloud/export.spec.ts`。
- **合成文字的写法：** 以 `SYNTH-` 开头，中英混合，中文只用短词。

## 13. 共享 helper

这些 helper 都只依赖 `@playwright/test` 和 `./strings`，不从 `./test` 导入（避免循环引用）；它们只返回定位器和动作，不持有元素句柄，因为应用每次重绘都会重建 DOM。

- **`composer(page, 'w' | 'c')`（记一笔）：** `'w'` 是本周视图的实例，`'c'` 是日历日面板的实例，共用一套选择器。常用成员：`text`、`addButton`、`pickCategory(name)`、`type(s)`、`append(s)`、`submit('click' | 'keyboard')`、`draft()`、`addPreset(name)`、`toggleEditMode()`。内置预设标签是个人计划文字（D-14）：只按序号选，点选、删除和读取都用 `presetIndexes / clickPreset / deletePreset` 在页面内完成，文字只在 Node 侧做布尔比较，不打印、不拼进选择器或断言消息。fixture 里的合成标签和 `SYNTH-` 开头的新标签可以真实点击。
- **失败输出脱敏要覆盖 Playwright 的调用日志（D-14）：** 动作和单元素断言失败时，日志会打印命中元素的预览（属性加文字），被遮挡时还会打印遮挡元素的预览，定位器命中多个元素时 strict mode 报错会列出每一个。所以属性或文字带个人计划原文的元素（内置预设、内置任务条目、力量备注）不做 Playwright 动作和单元素断言，只用 `toHaveCount` 计数，或用 `page.evaluate` 读回序号、id、布尔；定位器要精确到合成 id。
- **`editor(page)`（编辑弹窗）：** 从记录打开用 `ed.openLog(entry)`，从已完成的计划打开用 `ed.openTask(entry)`，两者都会确认弹窗已打开且标题对。日面板的条目里还有删除按钮，要传条目里的 `.li-text`，不要传整条。常用成员：`setText`、`setCategory`（点完确认 `aria-pressed`，整个表单会被重绘）、`setDate`、`save('click' | 'keyboard')`、`deleteEntry`、`cancel`、`markUndone`、`expectOpen`、`expectClosed`。弹窗是 `showModal` 打开的，背景不可交互：操作弹窗以外的元素之前先 `expectClosed`。Escape 和点遮罩走浏览器原生关闭，用例直接按键或点击。完成计划的弹窗会显示计划原文，所以只为合成的自定义计划（`c-synth-2`）打开。
- **toast（`toast.ts`）：** `expectToast(page, text)`、`expectToastPrefix(page, prefix)`、`expectUndoOffered(page)`、`undo(page)`、`expectToastGone(page)`，以及带力量名称的 toast 用的 `expectToastSuffix`、`expectToastContains`（只在 Node 侧比较后缀或片段，失败消息固定为“内容已隐藏”）。是否显示只看 `#toast` 的 `.on` 类（D-04）：toast 消失后文字仍留在 DOM 里，元素在 Playwright 看来仍然可见，所以引用 toast 的 spec 里不用可见性断言（`tests/support/toast.ts` 本身也不用）。比较都在 Node 侧用 `expect.poll` 完成，失败消息只含期望值或“内容已隐藏”。带撤销的 toast 只显示 5 秒，所以点撤销前不要做别的耗时操作。
- **`app.saved()` 和 `app.expectSaved(predicate, message?)`（统一的“已保存”）：** 账户模式只认应用发出的写入，`saved()` 返回 `app.backend.writes` 最后一条的内容，还没有写入时是 `null`，mock 里的种子文档不算保存；本地模式读 localStorage，键不存在或内容与 `open()` 写入的种子原文相同时是 `null`。`expectSaved` 用 `expect.poll` 等 predicate 成立，默认 message 不含状态内容。新用例用它们；Phase 1、2 的 `persisted()`、`expectPersisted()` 保留不动。
- **`calendar.ts`（日历视图读回）：** `gotoCalendar`、`readMonth`、`readCellLogClasses`、`readDayPanelLogClasses`、`readDayPanel` 等，一次 `page.evaluate` 读回整月或整个日面板，再在 Node 侧与 `expect-from-fixture.ts` 的独立推导比较。只读日期、类名、aria-label、id、组号和数量，不读到期和完成 chip、日面板计划条目的文字（它们是个人计划原文）。
- **`goals.ts`（目标视图读回和任务操作）：** `gotoGoals`、`readGroups`、`readLifts`、`liftHistoryEquals`、`checkTask`、`setDue`、`readTaskRow`。内置任务的复选框和截止日期只在页面内按位置 id 操作和读回（`checkTask`、`setDue`、`readTaskRow`），不做定位器动作、文字断言或可见性断言，因为它们的 aria-label 是任务原文，Playwright 的调用日志会打印；只有合成的自定义任务才用真实点击和填写。
- **`timeline.ts`（时间线读回）：** `gotoTimeline`、`pickFilter`、`readTimeline`。一次 `page.evaluate` 读回筛选按钮状态、月份标题、条目的 id、日期、所属月份、记录的类别标签和固定文案；完成计划条目的文字是个人计划原文，不读，只读 id 和日期。
- **`import-file.ts`（导入文件和确认框）：** `jsonImportFile`、`textImportFile`、`chooseImportFile`、`answerNextDialog`、`recordDialogs`。文件只存在于内存（`{ name, mimeType, buffer }`），文件名必须以 `synth-` 开头，helper 会检查；`answerNextDialog` 预先登记下一次对话框的处理并记录文案，`recordDialogs` 只记录、用来断言“没有弹对话框”。`tests/support/confirm.ts` 的 `confirmMid` 点三按钮确认框（`dialog#confirm`）中间那个按钮（Phase 12：编辑页的“三选一”和 D-08 复查）。
- **`app-source.ts`（`loadAppPure`，白盒）：** 在 Node 里用 `node:vm` 求值应用的纯函数段（第一个常量声明到 saving 横幅之间，只含常量和纯函数，不碰 DOM），返回需要的绑定，给 normalizePlan、normalize、导入检查这类分支多的单元用例用，不开浏览器。期望值仍在用例里独立写出，不读应用的实现；页面路径（加载、导入、渲染）仍由浏览器用例覆盖，两条路径不互相替代。
- **`app-variant.ts`（`serveAppVariant`，白盒）：** 只在内存里提供改过的应用：读应用文件，把每处查找文字恰好替换一次，再用 `page.route` 只给这一个 page 提供改过的页面；磁盘上的应用文件和静态服务器不变，SAFE-02 照旧通过。用来分别证明两道防线：`BYPASS_NORMALIZE` 绕过入口检查才看得到渲染防线，`DISABLE_ESCAPING` 关掉转义证明检测器不是空转，`planValueEdit` 只在内存里改 DEFAULT_PLAN 来放计划值载荷。必须在 `app.open()` 之前调用；两道防线合在一起的用例不使用它。
- **cloud 用例的三类设施（只在 `npm run test:cloud` 里用，只用合成账号）：**
  - **注入开关：** `app.fake.fault({ method, path, mode: 'refuse' | 'status' | 'hold', status?, times? })`、`clearFaults()`、`revokeTokens`、`beforeNext`、`dropDocs` 等，由用例显式打开，只作用于页面请求，不用计时器；它们是测试脚手架，不是录制的协议契约，说明和每个开关的依据见 `tests/mocks/PB-CONTRACT.md` § 10，自检在 `tests/cloud/pb-faults.spec.ts`。
  - **`openDevice({ browser, guard, fake, clock?, acceptDownloads?, viewport? })`（`tests/support/devices.ts`，第二台设备）：** 新建独立的浏览器上下文，带与 `playwright.config.ts` 相同的区域、时区、视口、浅色、减少动效、屏蔽 service worker 和不接受下载设置，导航之前用 `attachGuard` 挂上同一个 `guard.state` 和策略，时钟缺省固定；返回 `{ context, page, app }`，其中 `app` 是共用同一个假服务器的 `AppHarness`（构造函数的 `fake` 选项：共用时 `open()` 默认不新增账号，也不重复接管已接管的 context）。**调用方负责在 `finally` 里关闭 context**；第二台设备的违规记进同一个 guard.state，teardown 一样会让用例失败。用法见 `tests/cloud/multi-device.spec.ts`。
  - **`acknowledgeConsoleErrors(guard, { 片段: 条数 })`（`tests/support/guard-ack.ts`）：** 故意制造的 4xx、5xx、被拒连接和被护栏 abort 的请求，浏览器会各写一条 console.error；先按精确片段（如 `status of 429 `、`ERR_CONNECTION_REFUSED`、`ERR_BLOCKED_BY_CLIENT`）和条数断言，再删除，其他任何 console.error 仍会让用例失败。
- **期望值从 fixture 推导（D-10）：** 本周的标题、范围、计数、7 列内容、时间线日期标签等都由 `expect-from-fixture.ts` 的函数独立算出（`weekCountsByCategory`、`weekDayColumns`、`mdLabel`、`timelineDateLabel`、`expectedTimeline`、`expectedNormalize` 等），缺的推导函数加在那里，用例里不抄数字。
- **时间与保存：** 输入复盘之后，先 `expectSaved` 等保存完成再做别的操作，防止防抖期间的重绘把文本框还原（N2，D-03）。manual 时钟（`test.use({ clockMode: 'manual' })`，`page.clock.install({ time })` 加 `pauseAt`，再用 `runFor` 推进）现在有三类用途：(1) 证明“没有保存”（含力量输入框失焦、空白待办）：`runFor` 推过 600 ms 防抖后比较 `app.backend.writes.length`，再用一次哨兵写入证明这个窗口确实推进了防抖（D-05、D-15）；(2) 撤销窗口和 toast 过期：撤销用例的顺序是 install、open、`expectAccountMode`、`pauseAt`、动作、`runFor(1_000)` 推过防抖、再 undo；过期用例再推过 5 秒，看 `#toast` 的 `.on` 消失、`#toast.act button` 为 0 个；(3) 带计时器的刷新（B4）：暂停时钟后输入、不推进防抖就刷新。同一个用例里不混用 `setFixedTime`，不用固定睡眠。

### Phase 9 的云端用例

Phase 9 的云端用例（登录、会话、对账、留底、容量、退出）只在 `npm run test:cloud` 里运行，只用合成账号（`FakePbServer.addUser`：`example.com` 邮箱、运行时随机口令）和合成数据。

- **`AppHarness.open` 的 cloud 选项：** `mode: 'cloud'`；`backend` 缺省为 `'pocketbase'`（应用自己同源加载真实 SDK、走云端路径），传 `null` 保持 Phase 8 的设施用法（应用走本地路径）；`users` 是合成账号个数；`seed`、`plan` 写给第 0 个账号的 state、plan 文档（其他账号用 `app.fake.seed(state, { userIndex, plan })`）；`login` 是打开后立刻用第几个合成账号登录（序号），或 `'session'`，表示页面里已有会话（例如带着存储状态的新 context、同一个 context 的第二个标签页），不出现登录页、不填表单，就绪条件直接按应用视图等已同步。`app.login(i)` 在登录页登录并等到已同步，`app.submitLogin(i)` 只提交不等待。
- **`openDevice`（`tests/support/devices.ts`）：** 同一个假服务器上的第二台设备（独立的浏览器上下文），带同一套护栏；同一个浏览器里的第二个标签页则用 `page.context().newPage()`，自己固定时钟，再用 `new AppHarness(page2, { fake: app.fake })` 以 `login: 'session'` 打开。
- **注入开关：** `app.fake.fault({ method, path, mode })`、`clearFaults()`、`revokeTokens`、`beforeNext`、`dropDocs`，由用例显式打开；服务器连不上一律用这些开关制造，不用计时器，也不用 `context.setOffline`。
- **`acknowledgeConsoleErrors(guard, { 片段: 条数 })`：** 故意制造的被拒连接和 4xx 会让浏览器各写一条 console.error，先按精确片段和条数确认，其他 console.error 仍会让用例失败。
- **manual 时钟：** 涉及 3 秒（网络较慢提示）和 15 秒（放弃等待、转为只读或重试）的用例用 `test.use({ clockMode: 'manual' })`，`page.clock.install` 加 `pauseAt`，再用 `runFor` 推进，不真的等。
- **本机缓存键（应用在 localStorage 里写的键）：** `usj:v2:<id>:state` 和 `usj:v2:<id>:plan` 是这个账号的记录缓存和计划缓存（含基准、是否有没上传的修改、序号）；`usj:v2:<id>:snapshot` 是冲突时留下的另一台设备上的旧版本；`usj:v2:lastUser` 是最近一次登录的账号 id，用来判断本机有没有没上传的修改；`usj:v2:lastEmail` 是最近一次登录用的邮箱，登录页用它预填（退出后也保留，所有者选定的行为）。退出登录会删掉该账号的前三类键和 `lastUser`，最后清令牌，只留 `lastEmail`。`usj:v2:authExpired` 是登录过期的标记：发现过期的标签页先写它再清令牌，其他标签页据此显示“登录已过期”而不是“已在另一个标签页退出登录”；下一次登录成功时删除。过期不清账号的缓存。
- **范围：** v1 四个视图的整套用例映射到 `test:cloud` 不在 Phase 9，留给 Phase 13 的 TEST-02 收口。

### Phase 10 的云端用例

Phase 10 的云端用例（离线、重试、远端更新、实时、写入方 id）同样只在 `npm run test:cloud` 里运行，只用合成账号和合成数据，全部在假服务器上做，不连任何真实服务器。

- **新的 spec：**
  - `tests/cloud/offline-sync.spec.ts`：连不上服务器时照常记录、状态行的离线数量（同一条目只算 1 项）、保存失败按递增间隔自动重试和“立即重试”、保存没有答复时约 15 秒放弃并重试、带缓存打开时浏览器报告断网就立即可编辑、断网期间刷新后数量还在、离线记录之后遇到别的设备的新版本按 D-03 整份覆盖加留底、同一浏览器两个标签页同时离线时收敛到双方修改的并集。
  - `tests/cloud/remote-update.spec.ts`：另一台设备的修改在下一次拉取、回到前台、重新联网时到达；用户忙时先挂起、空闲后再应用；结束忙碌的操作先应用远端再重做（D-04）；点“现在更新”保留草稿（D-05）；编辑中的记录在别处被删（D-06）；上传途中到达的远端更新和 `rebaseState` 的重做。
  - `tests/cloud/realtime-sync.spec.ts`：实时事件触发整份对账、自己的写入不回声、实时断开重连后补上断开期间的修改、首次实时连接失败后由应用在下一次成功对账后重新订阅。
  - `tests/cloud/writer-id.spec.ts`：写入方 id 每个标签页一个、刷新后不变、复制标签页时重新生成。
- **假服务器的新开关（`tests/mocks/pb-server.ts`，测试设施，不是录制契约）：** `dropRealtime(target?)` 断开目标页面的实时连接（SDK 自己重连）；`refuseRealtime(on, target?)` 打开或撤销“拒绝实时握手”，`realtimeRefusals` 是被拒次数，`connectionCount()` 是当前登记的连接数；`fault({ ..., context })` 只让一个浏览器上下文的请求失败（制造“只有一台设备连不上”）；`writes[].writer` 是每次写入带的写入方；`emit` 向订阅者推一条事件。`beforeNext(method, path, fn)` 的钩子里可以用 `app.fake.request(...)` 模拟“另一台设备抢先写入”：下一个匹配的页面请求先等钩子，再照常处理。
- **`tests/support/online.ts`：** `installOnlineSwitch`（作为 init script 在任何页面脚本之前把 `navigator.onLine` 改成读一个页面变量）和 `setPageOnline(page, on)`（改变量并派发 online 或 offline 事件）。`context.setOffline` 只改在线状态并派发事件，管不到假服务器；而且在它的离线状态下刷新，页面文档本身也加载不出来。所以需要刷新页面的离线用例用 `installOnlineSwitch` 加按 context 的 fault。
- **`tests/support/edits.ts`：** `makeOneEditOfEachKind(page, label)` 经界面把每种条目各改一次（记录、删除后撤销、任务勾选后取消、力量值、自定义待办、预设标签、开始日期、周复盘），返回每一项的 id 和值，用来核对“每个条目只算 1 项”和上传后服务器上的内容。
- **`open({ realtime })` 与就绪等待：** cloud 应用视图的 `ready()` 在状态为已同步之外还等 `body` 的 `data-rt` 为 `live`（实时订阅成功、补对账完成）。要让这台设备“听不到”另一台设备时，先 `refuseRealtime(true, page)`，再用 `open({ ..., realtime: false })` 打开（`data-rt` 是 `off`，不等 live），这样拉取、回到前台、重新联网这些触发才是唯一的途径；离线构造里同样 `refuseRealtime` 加 `dropRealtime`，恢复时放开。
- **manual 时钟下的写法：** `test.use({ clockMode: 'manual' })`，`page.clock.install({ time })` 在 open 之前，登录后 `pauseAt`，再用 `runFor` 推进：保存防抖 600 毫秒、重试退避 1、2、5、10、30、60 秒、60 秒拉取、SDK 重连间隔（200 到 2000 毫秒）都是页面定时器，都靠 `runFor`。60 秒拉取从登录那一刻起算，要自己推进时钟又不想让它落进范围时，把暂停点设在“现在”之后一点点。同一个 context 的两个标签页共用一个时钟（`page.clock` 就是 `context.clock`），只 install 一次。
- **缓存记录的新字段：** `usj:v2:<id>:state` 的值现在是 `{ id, base, dirty, seq, touched, data }`，`touched` 是自上次上传成功以来改动过的条目键（如 `log:<记录 id>`，同一条目只出现一次），状态行离线数量就是它的长度；上传成功后清空。写入方 id 存在 `sessionStorage` 的 `usj:v2:writer`（每个标签页一个，刷新后不变）。
- **远端更新的挂起槽：** 另一台设备的版本不会直接进入工作数据：对账把它放进挂起槽，屏幕在用户空闲、点“现在更新”或做完下一个本机操作之前保持不变；用例断言“远端版本在空闲前不出现在页面里”，用的就是这条不变式。
- **同一浏览器两个标签页：** 两个标签页写同一份缓存，靠 `storage` 事件收敛：一个标签页把另一个写的记录当成远端版本放进挂起槽，叠加自己尚未上传的操作，并集和记录不同时才写回，所以不会来回写；用例用 `context.newPage()` 加 `login: 'session'` 打开第二个标签页，用 init script 数 state 缓存键的写入次数来证明不来回写。

### Phase 10 的已知限制

- **断网期间刷新（D-08）：** 按所有者 2026-11-10 确认的映射，本阶段的“断网期间刷新”用例在服务器连不上、页面文档仍从本机静态服务器加载、浏览器在线状态由初始化脚本模拟的条件下验证。真正断网时刷新需要页面文档本身离线可用，由 Phase 13 的 Service Worker 提供（ROADMAP 的 Phase 10 SC1 和 Phase 13 描述已写明）。
- **标签页采纳了别的标签页尚未上传的修改之后：** 它的操作记录覆盖不了那些修改，所以这之后重新联网若遇到别的设备的新版本，一律按 D-03 整份覆盖加留底，不做“先应用远端再重做”（离线重连本来就按 D-03，CONTEXT 的 Deferred Ideas）。
- **每次拉取和对账都整份读取两份文档：** REST 的 `fields` 参数没有录制样本，假服务器不支持，文档很大时流量较多；Phase 13 可用真实实例录样本后再优化。
- **慢线路上的大文档：** 一轮同步要整份读两份文档再上传，超时限制是 15 秒，外加每 100 KB 多 3 秒（最多多 60 秒），连续超时的轮次再放宽到最多 4 倍基础值。接近 4 MB 上限的文档在有效吞吐很低的线路上仍可能一直超时：修改留在本机，状态行反复显示“保存失败，修改仍在本机”，直到线路好转。
- **一个标签页发现登录过期时，同一浏览器的其他标签页会被送回登录页：** 它们没提交的草稿和内存里的操作记录会丢，已写进本机缓存的修改不丢；“过期后仍可继续记”只对发现过期的那个标签页成立。
- **实时的“几秒内”只在本机假服务器上验证：** 真实网络下的延迟和真实服务器是否补发断线期间的事件无法本地验证，设计不依赖补发（每次 `PB_CONNECT` 都整份对账，60 秒拉取兜底），由 Phase 13 的真机验收确认。

### Phase 11 的云端用例

Phase 11 的云端用例（导入、导入与同步、撤销导入、导出、合成迁移演练）同样只在 `npm run test:cloud` 里运行，只用合成账号和合成数据，全部在假服务器上做，不连任何真实服务器；导入文件只在内存里构造（文件名以 `synth-` 开头），下载的文件只在内存里读。

- **五个新的 spec：**
  - `tests/cloud/import.spec.ts`：云端导入的三种文件和摘要确认框——原 Artifact 的旧备份（只替换记录，计划不变）、新格式完整备份（计划和记录一起替换，先计划后记录）、只含计划的文件（记录不变）；摘要的文件类型、替换范围、记录条数和日期范围、复盘周数、完成的任务数、力量记录数、计划规模、当前记录数、对不上计划的进度（醒目行，D-07）和撤销说明；先导计划再导旧备份时进度全部保留；取消和拒绝（格式错误、超过 5 MB、超过 4 MB 容量上限）不改任何数据。
  - `tests/cloud/import-sync.spec.ts`：导入与同步的规则——挂起的远端更新被导入取代（IN-05）、导入遇到另一台设备的新版本时的冲突处理（计划和记录同一次导入都冲突的情形也有用例）、同一浏览器两个标签页：一个标签页导入，另一个标签页按新计划显示而不丢进度。
  - `tests/cloud/import-undo.spec.ts`：导入前在本机留的数据和“撤销导入”——撤销后服务器回到导入前、另一台设备随后跟着恢复；导入之后又有修改时先确认；确认框打开期间又同步来修改时再确认（D-05）；存不下导入前的数据就拒绝导入；撤销副本刷新后保留、被下一次导入取代、退出和换账号时清除（退出确认框多一行提示）；另一个标签页同步显示或隐藏按钮；导入时挂起的远端版本在撤销时恢复。
  - `tests/cloud/export.spec.ts`：桌面和手机宽度下下载账号的 JSON 备份和日历 CSV（读下载事件）、导出文件不含账号标识、375 px 宽度下工具栏每个按钮都显示、留底的计划版本导出为只含计划的文件并能被导入接受。
  - `tests/cloud/migration.spec.ts`：合成迁移演练（IO-09，D-08）——子进程运行迁移脚本的 `--demo`，把它写出的合成好的文件导入新账号，摘要计数、计划、记录、复盘、任务进度、力量历史、目标页和时间线都与从合成输入独立算出的值一致，再撤销导入、核对服务器回到导入前；另有一条脚本自检用例。
- **迁移脚本 `tools/plan/migrate-backup.mjs`：** 本地脚本，把种子计划和原 Artifact 的旧备份合成一个新格式的完整备份。输出只打印计数，不打印任何计划或记录的文字。
  - `node tools/plan/migrate-backup.mjs --self-test`：只读应用文件，跑内置自检，最后一行是“自检通过：N 项”。
  - `node tools/plan/migrate-backup.mjs --demo [目录]`：不读任何私有文件，用内置的合成种子和合成旧备份写出 `synth-legacy-backup.json`、`synth-plan-seed.json`、`synth-migrated.json`、`synth-plan-only.json`；仓库内的目录只接受 `private/` 和 `test-results/` 下的路径，缺省是 `private/migration-demo`；最后一行是 `MIGRATION OK`。用完可以删除这个目录。
  - 默认模式（`node tools/plan/migrate-backup.mjs <旧备份.json>`）和 `--plan-only` 会读 `private/plan-seed.json` 和真实备份，只由所有者在 Phase 13 运行（见 `PRIVACY.md`）；测试和执行者从不运行这两种模式，`migration.spec.ts` 只以 `--demo` 和 `--self-test` 调用脚本。
- **和旧路径的分工：** 没有账号、不保存计划的旧版本的导入用例在 `tests/e2e/io/import.spec.ts`（原生 `confirm()`、拒绝只含计划的文件、5 MB 上限、新格式备份只导入记录）；云端路径的用例都在上面的五个 spec 里。

### Phase 12 的云端用例

Phase 12 的云端用例（编辑计划页）同样只在 `npm run test:cloud` 里运行，只用合成账号和合成计划，全部在假服务器上做，不连任何真实服务器；另有一条默认套件的用例证明本地版没有编辑入口。

- **六个新的 cloud spec：**
  - `tests/cloud/plan-archive-view.spec.ts`：读侧——服务器上的计划带归档的组、任务、力量项时，目标页主列表隐藏它们、其余的组按 P1、P2… 自动编号、底部「已归档」区灰色只读；日面板、时间线、日历 CSV 的组标签（P 编号、归档组的组名、找不到组的待办显示“未知目标组”）；归档任务的完成记录照常显示、不计入分类计数，截止提醒不再出现在日历和日历 CSV 里；找不到组的自定义待办（WR-02）列在「已归档」区、可以删除。
  - `tests/cloud/plan-editor.spec.ts`：入口和外壳——改组名保存后服务器和另一台设备都更新（D-10）；有未保存修改时从标签页、返回键、放弃按钮离开都先确认，没有修改直接离开；关闭页面时的浏览器离开提示（beforeunload）；退出和重新登录前先确认；编辑期间到达的远端更新挂起、用无按钮的横幅提示、离开后再应用；在 `#plan` 上刷新后等对账完成再打开新草稿；读不出来的账号计划先留底（可下载）再替换；保存时上传失败自动重试、服务器上只落一份。
  - `tests/cloud/plan-editor-groups.spec.ts`：组和任务——新增的组和任务拿到新的 `g-`、`t-` id，已有 id 不变；上移下移只在自己的列表里动，保存后目标页按新顺序编号；删除没有进度的项直接从草稿移除并给撤销，有进度的项先询问再归档；空的组名或任务文字阻止保存、错误显示在字段旁并展开卡片；添加按钮停在 20 个组和每组 50 项任务；带标记的计划文字在编辑页里按文本显示；编辑后导出的备份再导入，每条任务进度仍在对的任务上。
  - `tests/cloud/plan-editor-fit.spec.ts`：健身分区——每周健身目标、健身备注和新力量项保存后目标页和本周页显示新值；力量项和健身目标的数值超出规则时阻止保存、力量项停在 8 个；已有计划里不合编辑规则的值照原样显示、编辑页立刻标出并阻止保存（所有者决定：数值规则只在编辑页）；删除没有历史的力量项给撤销，有历史的先询问再归档；基础预设标签按类别增改排序删除，重复或空标签阻止保存，用户自己的记一笔标签不动，两层都有的标签只显示一次；力量项的「自重动作」勾选框随计划保存，引体没有这个字段时显示为勾上，取消勾选保存成明确的 false（quick-261208-wrm）。
  - `tests/cloud/plan-editor-archive.spec.ts`：编辑页的「已归档」区——恢复归档的任务（回到组末尾，进度和截止提醒都在）；彻底删除归档的任务、组或力量项要再确认一次并写明损失，保存后进度、自定义待办、力量历史才被删；归档的组带着它的自定义待办，单独归档的任务在组恢复时仍归档，列表满时恢复按钮禁用；清空后的空计划卡片、本周页提示和“载入示例计划”（新 id）。
  - `tests/cloud/plan-editor-sync.spec.ts`：同时编辑——别的设备在编辑期间保存了计划时草稿不变、显示提示，保存时三选一（覆盖、采用新版本、返回）；覆盖时对方的版本在本机留底、可下载为计划留底文件；采用新版本丢掉草稿；D-08 复查——草稿里移除的项在别的设备上刚有了进度时，先列出再选择归档或连同进度删除；断网和登录过期时保存按钮不可用、草稿保留；超过 4 MB 容量的计划不保存并提示；同一浏览器另一个标签页保存了计划时，这个标签页的编辑页也出提示。
- **默认套件的一个 spec：** `tests/e2e/goals/plan-entry.spec.ts` 一条用例：本地版没有「编辑计划」入口，`#plan` 显示目标页（D-13）。另外 `tests/e2e/data/plan-normalize.spec.ts` 加了四条 normalizePlan 的单元用例（归档字段和空计划、数量上限和 id、力量项和健身目标的规则）。quick-261208-wrm 又加了一条 PLAN-05 用例：力量项的 `bw`（自重动作）只接受布尔值，别的类型整份拒绝，不写就没有这个键，示例计划的引体是 `bw: true`、起始值 60、目标 100。
- **`tests/support/plan-editor.ts`（编辑页 helper）：** `openEditor`、`card(page, key)`、`expand`、`field`、`act`、`savePlan`、`discardPlan`、`readEditor`。它和 `goals.ts` 一样只依赖 `@playwright/test` 和 `./strings`。
- **编辑页用例的写法：**
  - 字段按 `data-pefield` 的键定位：`g:<组 id>:name`（组名）、`t:<任务 id>:text`（任务文字）、`l:<力量项 id>:target`（力量目标，同一张卡里还有 `:n`、`:unit`、`:def`、`:note`）、`fit:min` 和 `fit:max`（每周健身目标，另有 `fit:note`）、`p:<类别键>:<序号>`（基础预设标签）。卡片按 `data-key`（`g:<id>`、`l:<id>`）取。
  - 动作按 `data-peact` 加 `data-pekey` 取（例如 `toggle`、`addgroup`），用 `act(page, 动作, 键?)` 拼选择器；操作卡片里的字段前先 `expand` 展开。
  - `readEditor` 一次 `page.evaluate` 读回编辑页，只返回键、计数、布尔和界面文案：组和任务的键与顺序、是否展开、类别、显示中的错误（字段键加错误文字）、保存按钮的禁用和忙碌状态、「已归档」区的键、被禁用的恢复按钮的键；不读组名、任务文字和力量项名，它们是个人计划文字，失败输出里也不能出现。
  - `readGroups` 只读目标页主列表（不含已归档的组）；底部「已归档」区用 `readArchived` 读（归档的组、任务、力量项和没有所属目标组的待办，只读 id、数量和界面文案）。
  - 三按钮确认框（归档确认、三选一、D-08 复查）用 `confirmMid` 点中间的按钮。
  - 另一个写入方改服务器文档：`app.fake.request(0, 'PATCH', 路径, { data, writer: 'synth-other-writer' })`，写入方 id 与本页不同，应用把它当作别的设备的保存。
  - 编辑页用例里的计划文字都以 `SYNTH-` 开头；不打印、不拼进断言消息。
- **已修复的已知 bug：** Phase 7 代码审查登记的 WR-02（找不到组的自定义待办看不到也删不掉）和 IN-05（任务的 `archived` 没有任何行为）已在 Phase 12 修复，见 `tests/KNOWN-BUGS.md` 的“已修复”。

### Phase 14 的云端用例

Phase 14（新账号的计划起步）的云端用例同样只在 `npm run test:cloud` 里运行，只用合成账号和合成计划，全部在假服务器上做，不连任何真实服务器；另有两条默认套件的单元用例（`tests/e2e/data/plan-normalize.spec.ts` 里的 `emptyPlan`、`pickSample`），本地版仍显示示例计划由原有的 GOAL-01、SEC-04 用例证明。

- **一个新的 cloud spec：** `tests/cloud/plan-onboarding.spec.ts`，18 条用例，按下面的分组：
  - 首次登录的空计划与 D-01 的四种情况：没有文档没有缓存时建空计划（`login.spec.ts` 的 PLAN-01）；已有计划文档的账号登录时计划逐字不变且不写；文档缺失但本机有缓存时按缓存重建；撞唯一索引时重读服务器（`reconcile-gate.spec.ts` 里原有的用例）；空计划下「记一笔」没有基础快捷词、记录照常上传。
  - 卡片模式挑选与直接保存：从空计划卡片挑一个目标组和一个力量项，保存后是新 id、不带快捷词、目标页马上显示、焦点回「编辑计划」。
  - 卡片模式的断网、过期、冲突、容量、门控、会话结束：断网和登录过期时卡片按钮变灰加说明、对话框里的确认被挡住；挑选期间别的设备保存了计划时三选一；超过容量上限不写；启动对账门控时按钮是真 disabled；别的标签页退出登录时对话框被关掉。
  - 编辑页模式：编辑计划页的「从示例添加」把勾选的项按示例顺序追加到草稿末尾、新卡片折叠、焦点移到第一个新卡片的折叠开关，点「保存计划」才写入；断网时也能用，放弃草稿时一起撤回。
  - 同名与名额：计划里已有同名的组和力量项（比较未归档的项，去首尾空格）带标记、仍可勾选、副本有新 id；剩余名额（目标组 20、力量项 8，归档项不占）用完后其余行 disabled 并说明原因。
  - 键盘与窄屏：打开时焦点在第一个复选框、空格勾选、Enter 不提交、Esc 和点遮罩和「先不添加」都关闭并把焦点还给打开它的按钮、每次打开全不勾；375 px 下是贴底面板、列表可滚动、按钮不低于 44 px。
  - 第二台设备：设备一从空计划卡片挑完保存，同一账号的设备二登录后看到同一份计划。
- **`tests/support/plan-picker.ts`（挑选对话框 helper）：** `openPicker`（点空计划卡片的「从示例里挑」）、`openPickerFromEditor`（点编辑页的「从示例添加」）、`pick`、`readPicker`、`readCardEntry`。它和 `plan-editor.ts` 一样只从 `@playwright/test` 和 `./strings` 导入，不从 `./test` 导入（避免循环引用）；`readPicker` 只返回键、计数、布尔和界面文案。
- **复选框的定位：** 按 `data-pk="g:<示例组 id>"`、`l:<示例力量项 id>` 取（例如 `g:P3`、`l:bench`）。这些键只用来对应示例里的哪一项，不会写进用户的计划；写进计划的项一律换成新的 `g-`、`t-`、`l-` id。
- **D-01 之后的写用例规则：** 云端新账号首次登录建的是空计划，不再是示例计划。要示例计划的用例，必须在 `app.open` 里显式给 `plan: SEED_PLAN`（`SEED_PLAN` 用 `loadAppPure(['normalizePlan', 'DEFAULT_PLAN'])` 生成，写法见 `login.spec.ts`）；只给 seed 时，首登建出来的是空计划。
- **用例里的计划文字：** 一律以 `SYNTH-` 开头；示例里的名称只做布尔比较，不拼进失败消息。

### 健身页（Phase 15）的用例

Phase 15 给应用加了第五个标签「健身」：记录区（记一次训练）、本周训练和力量目标卡、趋势图、训练历史，本周、日历、时间线里多了「健身」行。下面这些用例和约定都只用示例名称（卧推、深蹲、硬拉、引体、跑步、骑行、快走）和 `SYNTH-` 合成文字，云端用例只连假服务器。

- **默认套件的 spec（`tests/e2e/fitness/`）：**
  - `workouts-data.spec.ts`：数据层的单元用例，`normalize`、`importProblem`、`workoutProblems` 对训练的修正、整份拒绝和每条规则的边界（不开页面）。
  - `charts-data.spec.ts`：趋势图的纯函数（`seriesOf`、`cardioWeeks`、`niceMax`、`rangeStart`）。
  - `log.spec.ts`：记录区（加动作、填组、校验、保存、草稿、换日期、删除）。
  - `charts.spec.ts`：趋势图的画法（折线、目标线、读数、翻页、指标和范围、数据表、有氧周图）。
  - `goals.spec.ts`：力量目标卡和本周训练块（当前值是训练里估算最高的一组、进度条、本周天数）。quick-261208-wrm 起，`goals.spec.ts`、`charts-data.spec.ts`、`charts.spec.ts` 和 `units.spec.ts` 里的期望按估算 PB 改过：卡片大数字、默认指标、Wathan 数值，引体示例的起始值 60 和目标 100。另有一条覆盖已归档的自重动作没有体重时显示次数或一字线、进度条为 0（quick-261217-d0f）。
  - `history.spec.ts`：训练历史（按月、每次 20 条、展开、编辑、删除加撤销）。
  - `views.spec.ts`：本周、日历、日面板、时间线里的训练行和它们打开健身页的行为。
  - `pb.spec.ts`（quick-261208-wrm、quick-261217-d0f，14 条）：估算 PB 和体重。Wathan 公式 `pbOf`（一次等于实际重量、不封顶）、自重标记 `isBw`（没写字段时只有 id 为 pull 的算）和体重查找 `bodyAt`（先取当天及之前最近一条，再取之后最早一条，晚于今天的不算）；`liftNow` 取所有训练里估算最高的一组；`normalize` 和 `importProblem` 对 `state.body` 的处理和写入函数；记一次体重让引体从次数变成估算总重量的主流程；记录区体重一行按所选单位输入、范围错误、清空删除加撤销；同一天多条手填旧点只取最大的一条（卡片、估算和最大重量曲线、数据表一致）；自重动作没有体重时卡片大数字显示次数、只有手填点时显示一字线且不画旧点，记了体重后按「体重 + 配重」换算；`seriesOf` 的估算点、手填点按 1 次、自重动作有体重时三个指标都按体重加配重、没有体重时三个指标都看次数；卡片的数等于全部范围估算曲线的最高点；图表页默认估算 PB 和说明文字；体重不高于目标时提示改成总重量（`tgtLow`）。
  - `units.spec.ts`：重量单位 kg | lb（8 条）：单位纯函数和来回换算的穷举性质、`normalize` 与备份识别、开关与力量目标卡、用 lb 输入的保存和重新打开（含未保存草稿跟着换）、次数项和 lbs 力量项、训练历史和趋势图、375 px、导出导入。
- **云端 spec（`tests/cloud/`）：**
  - `fitness-sync.spec.ts`：训练按 `wo:<日期>` 上传、第二台设备看到同一行；备份和导入带训练；两台设备不同日子都保留、同一天以后保存的为准；一台设备保存后另一台不刷新就出现（含草稿保留）；一台设备切换重量单位后，另一台不刷新就换成同一单位，未保存的草稿跟着换；一台设备记的体重随 state 上传，另一台不刷新就显示估算总重量（quick-261208-wrm）。
  - `fitness-log.spec.ts`：空计划的说明和入口、草稿在远端更新和刷新后保留、离线保存、对账门控下记录区的写入控件是真 disabled。
  - `plan-editor-cardio.spec.ts`：编辑计划页的有氧项（名称、备注、每次目标、校验、上限 20、删除、归档、恢复、彻底删除）。
- **其他 spec 里的健身页部分：** `tests/e2e/security/escaping.spec.ts`（恶意训练和有氧项名称，绕过入口检查的渲染，源码门槛加了 Phase 15 的字段）、`tests/e2e/security/state-validation.spec.ts`（本机存着的坏训练载入时修正、带坏训练的备份整份拒绝）、`tests/e2e/narrow/narrow.spec.ts`（375 px 五个标签一行、健身页单列）、`tests/cloud/csp.spec.ts`（严格 CSP 下走完五个视图）。
- **helper（`tests/support/fitness.ts`）：** 操作有 `gotoFitness`、`flAddLift`、`flAddCardio`、`flFillSet`、`flFillCardio`、`flSave`、`flCopySet`、`flDeleteSet`、`flRemoveEx`、`setMetric`、`setRange`；读回有 `readFl`（记录区草稿）、`readCharts`（每张折线图的点、读数、数据表）、`readCardioChart`、`readPager`、`readLiftGoals`（力量目标卡）、`readFitWeek`（本周训练块）、`readHistory`（训练历史）、`readWeekWo`（本周页某天的训练行）、`savedWorkouts`、`hasWoDraft`、`fcStyled`。读回只返回文字、布尔和数，不返回元素句柄。
- **数据形状：** `state.workouts[<日期>] = { lifts: [{ id, sets: [{ w, r }] }], cardio: [{ id, m, d? }] }`，只在非空时出现（一天的两个数组都空就去掉这一天，最后一天也没有时连 `workouts` 键一起去掉）。计划里可选的 `cardio`：`[{ id, n, note, target? }]`，id 以 `r-` 开头，示例计划有 `r-run`、`r-bike`、`r-walk`。力量项的当前值完全由训练算出，没有训练时回落到手填的 `state.lifts`。
- **键名：** 同步键 `wo:<日期>`（每一天一个键，经 commit 重放合并）；本机草稿键 `usj:v2:<用户 id>:wodraft`（随账号清理，退出登录时删）；设备偏好 `usj:fit:range`（趋势图范围）和 `usj:fit:note`（健身说明展开状态），不随账号清理；编辑页字段键新增 `r:<id>:n`、`r:<id>:note`、`r:<id>:tv`；示例挑选对话框的有氧项复选框键是 `r:<示例有氧项 id>`；账号 state 的 `wu`（`"kg"` 或 `"lb"`，没有就是 kg，其他值被 `normalize` 丢掉）用同步键 `wu`；账号 state 的 `body`（`{YYYY-MM-DD: kg}`，kg 固定存储，每条 20 到 300，`normalize` 丢掉不合格的条目）用同步键 `body:<日期>`（每一天一个键）；计划里力量项的可选布尔 `bw`（自重动作，不写就不是自重动作，只有 id 恰好是 `pull` 的按自重处理，写了别的类型整份计划被拒绝）。
- **被删除和被取代的：** 目标页手填力量值的五条 GOAL-02 用例按 D-15 删除；helper `readLifts` 和 `liftHistoryEquals` 已由 `readLiftGoals` 和趋势图读点（`readCharts`）取代。
- **同步规则（两台设备）：** 一台设备的上传被服务器错误（5xx）挡住时，联网后会在对方的新版本上重放自己的按天写入，两边的日子都保留；真正断网（连接被拒）后应用不再确定自己的操作记录完整，走 Phase 10 的 D-03（整份上传、对方的版本留底，见「Phase 10 的已知限制」）。所以跨设备用例用 503 而不是拒绝连接来制造“A 暂时传不上去”。
- **注入检测器的例外：** `escaping.spec.ts` 的检测器不把健身页自己画的 `#fh` 下的 `details.fh-item`、`#fc` 下的 `details.fc-data` 和 `.fc-pl` 下的 `svg.fc-svg` 当作外来元素，用例另外断言它们的个数；注入的同类元素在别处仍会被发现。
- **文字与隐私：** 失败消息只写 id、日期、计数和布尔；动作名、有氧项名只做相等比较，不拼进消息。

### Phase 13 的用例

Phase 13（部署、加固与验收）的用例：Service Worker 和 CSP 的三个 spec 在 `tests/cloud/`（只在 `npm run test:cloud` 里运行），文件检查和部署工具的两个 spec 在 `tests/e2e/platform/`（默认套件，不开浏览器）。全部只用合成数据，不连任何真实服务器。

- **`tests/cloud/sw-offline.spec.ts`、`tests/cloud/sw-update.spec.ts`：** 全仓库只有这两个文件放开 Service Worker（`test.use({ serviceWorkers: 'allow' })`，作用于默认的 context fixture；`playwright.config.ts` 和 `playwright.cloud.config.ts` 的默认值不变，其余 spec 仍然屏蔽）。
  - 断网只证明**外壳来自缓存**（页面、SDK、清单和图标）；`/api` 不经过 Service Worker，也不会缓存。
  - “连不上服务器”一律用假服务器的 refuse 开关（`app.fake.fault({ …, mode: 'refuse' })`），因为 `context.setOffline` 管不到 `context.route` 应答的请求（PROBE-9）。
  - 更新用例靠静态服务器的版本开关换版本：带 `x-usj-test: 1` 头的 `GET /__test/sw-version/<版本>`（不带头回 403）（用例经 `request` fixture 调它，再在页面里 `registration.update()` 让浏览器取一次）。静态服务器在整个运行里共用，所以**每条用例的 `finally` 里都要把版本调回** `test`（`SW_TEST_VERSION`），否则后面的用例缓存名对不上。
- **`tests/cloud/csp.spec.ts`：** 用 `node deploy/build-site.mjs` 的真实产物——发布版页面和构建生成的 `usj-csp.conf` 里的同一条头——再用页面级 route 把 `/` 换成这份页面、给它挂上这条头，页面和策略就是线上 nginx 发的那一对。正向用例走完登录、五个视图（含一次训练和它的趋势图）、编辑计划、导出和导入，零 CSP 违规；反向对照用例故意去掉一个样式哈希，证明违规事件和 console.error 都会出现（零违规的断言不是空转）。不手抄策略。
- **`tests/e2e/platform/site-assets.spec.ts`：** 清单和主屏图标的文件级检查（名称、图标尺寸和用途、页面里的 link 和 noindex、Service Worker 预缓存恰好是外壳）。
- **`tests/e2e/platform/deploy-tools.spec.ts`：** 两条 OPS-03 用例：五个部署工具（`build-site`、`server-check`、`server-config-check`、`verify-site`、`make-acceptance-data`）的 `--self-test` 都通过；新构建的上传包用 `verify-site.mjs --check-bundle` 离线核对（不联网，输出写在 `testInfo.outputPath('bundle')`）。线上阶段 `--stage baseline|full` 不在测试里，只在批准的步骤里对真实站点运行。

## 14. 已知 bug

已知 bug 在修复它的那个阶段之前保持现状，只在测试侧标记和登记（BUG-01）。

- **一条或多条对照用例加一条 `test.fail`（D-11）：** 每个已知 bug 是同一个 `test.describe` 里的几条用例，多数是一条对照加一条标记，B4 有两条对照用例。对照用例不带标记，走完全相同的准备和触发，断言前提成立；标记用例第一句调用 `knownBug(id, summary, opts?)`（来自 `tests/support/test.ts`），只断言一条期望的正确行为。分成两条，是因为 `test.fail` 会把同一条用例里任何原因的失败都当成预期失败。
- **`test.fail` 还是 `test.fixme`：** 默认 `test.fail`。只有无法稳定复现、或期望行为未定时才用 fixme（`{ fixme: '<原因>' }`），并在登记表的“现状”里写明原因。
- **先确认复现：** 标记前先去掉标记运行一次，确认失败点正是那条期望断言，再恢复。没有亲眼复现的问题不标成已知 bug。
- **登记：** 在 `tests/KNOWN-BUGS.md` 的登记表里加一行，写明编号、`.planning/codebase/CONCERNS.md` 的出处、两个用例的完整标题、期望行为和现状（D-12）。`tests/e2e/platform/known-bugs-registry.spec.ts` 的护栏用例会双向核对 spec 里的编号和登记行、用例标题，漏登记或写错标题都会变红。
- **预期现象：** 跑全部用例时，登记的标记用例在列表里带 x 标记，但汇总计为通过（预期失败），这是正常的；应用修好之后它们会变红，提醒去掉标记。

B2、N3 已在 Phase 11 修复，见 `tests/KNOWN-BUGS.md` 的“已修复”：原来的标记用例和已知 bug 文件 `tests/e2e/io/known-bugs.spec.ts` 已删除，变成 `tests/e2e/io/import.spec.ts` 里的回归用例（B2：`IO-10 the file input is cleared after cancelling the import confirm (B2 fixed)`；N3：`IO-07 importing an empty JSON object is rejected with the format error (N3 fixed)`）。其余已知 bug 的写法不变。

## 15. 导入和窄屏用例的注意事项

- **导入文件都是内存里的文件：** 用 `setInputFiles` 的 `{ name, mimeType, buffer }` 形式，磁盘上不放任何像备份的文件；文件名一律以 `synth-` 开头（helper 会检查）。
- **先注册对话框处理，再选文件：** 用 `answerNextDialog` 登记处理，再 `chooseImportFile`；确认框的文案放在 `strings.ts`，逐字比较。不应弹对话框的用例用 `recordDialogs` 断言记录为空。
- **FileReader 是异步的：** confirm 在读完文件之后才弹出，要用 `expect.poll` 等，不能在 `setInputFiles` 返回后立刻断言。
- **B2（已在 Phase 11 修复）：** 两条路径共用的识别入口 `onImportFile` 在 finally 里一律清空 `#importJson`（成功、取消、被拒绝之后都清空）；断言用 `#importJson` 的 value 为空，不断言“change 会再次触发”，原因见 PROBE-8（Playwright 每次都会自己派发 change）。
- **N3（已在 Phase 11 修复）：** 导入文件先过 `classifyBackup`：`{}`、`[]`、`null`、字段类型错误的对象和没有任何已知字段的 JSON 现在在弹确认框之前就用格式错误提示拒绝，数据不变。旧路径（没有账号、不保存计划的版本）的确认仍是原生 `confirm()`，只含计划的文件在旧路径上被拒绝（提示见 `TOAST_IMPORT_PLAN_LOCAL`），新格式完整备份在旧路径上只导入其中的记录；云端路径的确认是摘要确认框（`dialog#confirm`，见“Phase 11 的云端用例”）。
- **导入白名单（SEC-01）：** 备份里有一项 id 或日期不合格，整份拒绝：显示同一条格式错误提示，不弹确认框、不保存、数据不变。容器里能识别出条目就检查，只剩两条豁免：顶层不是普通对象（`null`、`[]`），以及非字符串的 arrival。导入检查里原来保持 v1 结果的 `{}`、`null`、`[]` 和字段类型错误的 `synth-wrong-types.json` 已随 N3 在 Phase 11 改为被拒绝；`{ logs: [] }` 含一个已知字段，仍然走到确认框。加载已存数据时只修正、不拒绝：坏 id 换新 id 并迁移进度、坏日期回落、孤儿进度键丢弃，记录文字一条不删，加载本身不触发保存。
- **窄屏只用 viewport：** 文件顶层 `test.use({ viewport: { width: 520, height: 900 } })`，不用设备描述符；断言经 `page.evaluate` 读计算样式和位置，不截图、不测拖拽，也不读日历 chip 或条目的文字。滚动用例先瞬时滚到确定的位置，点击后用 `expect.poll` 等平滑滚动结束，不用固定睡眠。
