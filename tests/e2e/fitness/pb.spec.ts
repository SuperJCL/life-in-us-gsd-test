// 健身页「估算 PB 和体重」的用例（quick-261208-wrm，FIT-PB）。
// 力量目标卡和趋势图改用 Wathan 公式估算只做一次能举多重；体重按日期记在 state.body（kg 存储），自重动作按「体重 + 配重」估算。
// 单元用例用 loadAppPure 在 Node 的 vm 里求值纯函数；页面用例用合成 state 和示例计划里的动作 id。
// 期望值在本文件里手写（用 node 另算过，不照抄公式），不读应用的实现；失败消息只写变体名、id、日期、个数和布尔，不带计划文字。
import { test, expect } from '../../support/test';
import { loadAppPure } from '../../support/app-source';
import { FROZEN_TODAY } from '../../support/constants';
import {
  BTN_UNDO_DELETE,
  FC_EMPTY_NEED,
  FC_METRIC,
  FC_MNOTE_E1RM,
  FC_MNOTE_MAX,
  FC_MNOTE_NEED,
  FC_MNOTE_TOT,
  FC_SRC_HAND,
  FC_SRC_WO,
  FW_NEED,
  FW_NO_TRAINING,
  FW_NO_VALUE,
  FW_PB_HAND,
  FW_REACHED,
  FW_REPS_UNIT,
  FW_TGT_LOW,
  flBodyErr,
  flBodyLabel,
  flBodyNear,
  flBodySaved,
  FL_BODY_HAVE,
  FL_BODY_NONE,
  fcRead,
  fcSub,
  fcTarget,
  fwBodyweight,
  fwLast,
  fwPb,
  fwPbBwSet,
  fwPct,
} from '../../support/strings';
import { serveAppVariant } from '../../support/app-variant';
import { flAddLift, flBodyFill, flFillSet, flSave, gotoFitness, readBodyRow, readCharts, readLiftGoals, setMetric } from '../../support/fitness';

const plain = (v: any): any => (v === null || v === undefined ? v : JSON.parse(JSON.stringify(v)));
const wo = (lifts: Record<string, Array<[number, number]>>) => ({
  lifts: Object.entries(lifts).map(([id, sets]) => ({ id, sets: sets.map(([w, r]) => ({ w, r })) })),
  cardio: [],
});
const T = '2026-03-18';
const LIFT_IDS = ['bench', 'squat', 'dead', 'pull'] as const;

test('FIT-PB pbOf follows the Wathan formula with one rep as the actual weight, isBw reads the plan flag with the pull fallback and bodyAt picks the nearest earlier body weight then the earliest later one', async () => {
  const { pbOf, isBw, bodyAt } = loadAppPure(['pbOf', 'isBw', 'bodyAt']);

  // 公式：一次（和 0 次）等于实际重量；其余按 Wathan，一位小数，不封顶
  expect(pbOf(70, 8), '70 kg x 8').toBe(89.4);
  expect(pbOf(70, 10), '70 kg x 10').toBe(94.3);
  expect(pbOf(70, 12), '70 kg x 12').toBe(99);
  expect(pbOf(70, 15), '70 kg x 15').toBe(105.6);
  expect(pbOf(70, 20), '70 kg x 20').toBe(115.1);
  expect(pbOf(100, 1), 'one rep is the weight').toBe(100);
  expect(pbOf(22.25, 1), 'one rep keeps two decimals').toBe(22.25);
  expect(pbOf(80, 0), 'zero reps returns the total').toBe(80);
  expect(pbOf(0, 8), 'zero total').toBe(0);
  expect(pbOf(1000, 999), 'upper bound of reps').toBe(2049.2);
  let strict = true;
  for (let r = 1; r < 20; r++) if (!(pbOf(1000, r + 1) > pbOf(1000, r))) strict = false;
  expect(strict, 'strictly increasing for 1..20 reps at 1000').toBe(true);
  let down = 0;
  for (let r = 1; r < 999; r++) if (pbOf(100, r + 1) < pbOf(100, r)) down++;
  expect(down, 'never decreases over 1..999 reps').toBe(0);

  // 自重标记：true 才算；没写这个字段时只有 id 为 pull 的按自重处理；写了 false 或不是布尔都不算
  expect(isBw({ id: 'pull' }), 'pull without a flag').toBe(true);
  expect(isBw({ id: 'pull', bw: false }), 'pull with an explicit false').toBe(false);
  expect(isBw({ id: 'bench', bw: true }), 'a flagged lift').toBe(true);
  expect(isBw({ id: 'bench' }), 'an unflagged lift').toBe(false);
  expect(isBw({ id: 'l-x', bw: 'yes' }), 'a non-boolean flag').toBe(false);
  expect(isBw(null), 'null').toBe(false);

  // 体重：训练当天及之前最近一条；没有就用之后最早一条；晚于今天的忽略
  const s = { body: { '2026-03-01': 70, '2026-03-10': 72, '2026-03-25': 75 } };
  expect(plain(bodyAt(s, '2026-03-05', T)), 'nearest earlier').toEqual({ date: '2026-03-01', kg: 70 });
  expect(plain(bodyAt(s, '2026-03-10', T)), 'the same day').toEqual({ date: '2026-03-10', kg: 72 });
  expect(plain(bodyAt(s, '2026-02-01', T)), 'earliest later when none before').toEqual({ date: '2026-03-01', kg: 70 });
  expect(plain(bodyAt(s, '2026-03-18', T)), 'a record after today is ignored').toEqual({ date: '2026-03-10', kg: 72 });
  expect(bodyAt({ body: { '2026-03-25': 75 } }, '2026-03-16', T), 'only a future record').toBe(null);
  expect(bodyAt({}, T, T), 'no body key').toBe(null);
  expect(bodyAt({ body: 'x' }, T, T), 'body is not an object').toBe(null);
  expect(bodyAt({ body: [70] }, T, T), 'body is an array').toBe(null);
});

test('FIT-PB liftNow shows the best estimated PB over all trainings up to today, counts bodyweight lifts as body plus added weight and keeps the old fallbacks', async () => {
  const { liftNow, DEFAULT_PLAN } = loadAppPure(['liftNow', 'DEFAULT_PLAN']);
  const bench = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'bench');
  const pull = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'pull');
  const now = (s: any, L: any) => plain(liftNow(s, L, T));

  // 所有训练里估算最高的一组：40 × 8 = 51.1，最近一次训练的日期照样是 3月16日
  const two = { workouts: { '2026-03-09': wo({ bench: [[30, 5]] }), '2026-03-16': wo({ bench: [[35, 5], [40, 3], [40, 8]] }) } };
  expect(now(two, bench), 'best set of the best day').toEqual({
    v: 51.1,
    date: '2026-03-16',
    bare: false,
    reps: 0,
    est: true,
    need: false,
    pb: { date: '2026-03-16', w: 40, r: 8 },
  });
  // 更早、更重的一天赢（90 × 5 = 104.9），日期仍是最近一次训练
  const rev = { workouts: { '2026-03-16': wo({ bench: [[35, 5]] }), '2026-03-09': wo({ bench: [[90, 5]] }) } };
  const r = now(rev, bench);
  expect([r.v, r.date, r.pb.date], 'older heavier day wins').toEqual([104.9, '2026-03-16', '2026-03-09']);
  // 晚于今天的训练不算
  const future = { workouts: { '2026-03-16': wo({ bench: [[35, 5]] }), '2026-03-20': wo({ bench: [[90, 5]] }) } };
  const f = now(future, bench);
  expect([f.v, f.date], 'a training after today is ignored').toEqual([40.8, '2026-03-16']);

  // 手填的旧点按 1 次：50 比 40 × 3 的 43.6 高；和训练同一天的手填点不算
  const hand = { workouts: { '2026-03-16': wo({ bench: [[40, 3]] }) }, lifts: { bench: { cur: 27.5, hist: [{ date: '2026-02-01', v: 50 }] } } };
  const h = now(hand, bench);
  expect([h.v, h.date, h.est, h.pb], 'a hand-entered point counts as one rep').toEqual([50, '2026-03-16', true, { date: '2026-02-01', w: 50, r: 1, old: true }]);
  const sameDay = { workouts: { '2026-03-16': wo({ bench: [[40, 3]] }) }, lifts: { bench: { hist: [{ date: '2026-03-16', v: 90 }] } } };
  expect(now(sameDay, bench).v, 'a hand point on a training day is ignored').toBe(43.6);

  // 没有训练：手填的 cur，再没有就是计划起始值，都不是估算
  expect(now({ lifts: { bench: { cur: 27.5, hist: [] } } }, bench), 'falls back to the hand-entered value').toEqual({ v: 27.5, date: null, bare: false, reps: 0, est: false, need: false });
  expect(now({}, bench), 'falls back to the plan start value').toEqual({ v: 20, date: null, bare: false, reps: 0, est: false, need: false });

  // 自重动作有体重：体重 + 配重。徒手 10 个 = 70 × 10 → 94.3；3月16日带 5 kg × 6 的一组是 75 × 6 → 90.2，较低
  const body = { '2026-03-01': 70 };
  const bw = { workouts: { '2026-01-19': wo({ pull: [[0, 8]] }), '2026-03-16': wo({ pull: [[0, 10], [5, 6]] }) }, body };
  expect(now(bw, pull), 'bodyweight lift with a body weight').toEqual({
    v: 94.3,
    date: '2026-03-16',
    bare: false,
    reps: 0,
    est: true,
    need: false,
    pb: { date: '2026-03-16', w: 0, r: 10, b: 70 },
  });
  // 只有晚于今天的体重等于没有：liftNow 的 v 仍是最近一次最重的配重 5（卡片不把它当数字显示，显示次数），不估算，不显示 pbOf(5, 6)
  const noBody = { workouts: bw.workouts, body: { '2026-03-25': 70 } };
  expect(now(noBody, pull), 'a future body weight counts as none').toEqual({ v: 5, date: '2026-03-16', bare: false, reps: 10, est: false, need: true });
  const only5 = now({ workouts: { '2026-03-16': wo({ pull: [[5, 8]] }) } }, pull);
  expect([only5.v, only5.est, only5.need], 'added weight alone never becomes an estimate').toEqual([5, false, true]);
  expect(Object.prototype.hasOwnProperty.call(only5, 'pb'), 'no pb without a body weight').toBe(false);
  const zero = now({ workouts: { '2026-03-16': wo({ pull: [[0, 8], [0, 12]] }) } }, pull);
  expect([zero.bare, zero.v, zero.reps, zero.need], 'all-zero sets without a body weight').toEqual([true, 0, 12, true]);
  const notBw = now({ workouts: { '2026-03-16': wo({ pull: [[0, 8]] }) } }, { ...pull, bw: false });
  expect([notBw.bare, notBw.need, notBw.est], 'a lift flagged not bodyweight keeps the bare line').toEqual([true, false, false]);

  // 单位不是重量单位（次）：保持原来的值，不估算
  const reps = now({ workouts: { '2026-03-16': wo({ 'l-r': [[10, 8]] }) } }, { id: 'l-r', n: 'SYNTH-reps', unit: '次', def: 5, target: 20 });
  expect([reps.v, reps.est], 'a lift counted in reps').toEqual([10, false]);
  // 自重动作的单位是 lbs：70 kg 的体重换成 154.32 lb，再估算 10 个
  const lbs = now({ workouts: { '2026-03-16': wo({ 'l-p': [[0, 10]] }) }, body }, { id: 'l-p', n: 'SYNTH-lbs', unit: 'lbs', bw: true, def: 45, target: 300 });
  expect([lbs.v, lbs.pb.b], 'a lbs bodyweight lift').toEqual([207.9, 154.32]);
});

test('FIT-PB normalize keeps valid body weights, importProblem rejects body keys that are not dates and the body writers are idempotent', async () => {
  const { normalize, importProblem, LEGACY_KEYS, bodyPut, bodyDel } = loadAppPure(['normalize', 'importProblem', 'LEGACY_KEYS', 'bodyPut', 'bodyDel']);
  const base = { arrival: '2026-01-12', logs: [], custom: [], tasks: {}, lifts: {}, reviews: {}, presets: {} };
  const has = (o: any, k: string) => Object.prototype.hasOwnProperty.call(o, k);

  const input = {
    ...base,
    body: {
      '2026-03-01': 70,
      '2026-03-04': 300,
      '2026-03-07': 70.255,
      '2026-03-02': '72',
      '2026-02-31': 70,
      x: 70,
      '2026-03-03': 19.99,
      '2026-03-05': 300.01,
      '2026-03-06': NaN,
    },
  };
  const out = plain(normalize(input));
  expect(out.body, 'valid dates with finite values in 20..300 kg are kept unchanged').toEqual({ '2026-03-01': 70, '2026-03-04': 300, '2026-03-07': 70.255 });
  expect(plain(normalize(normalize(input))), 'normalize is idempotent').toEqual(out);
  expect(has(normalize({ ...base }), 'body'), 'no body in, no body out').toBe(false);
  expect(has(normalize({ ...base, body: { x: 1, '2026-03-02': 19 } }), 'body'), 'only invalid entries leave no key').toBe(false);
  expect(has(normalize({ ...base, body: 'x' }), 'body'), 'a string body leaves no key').toBe(false);
  const proto = JSON.parse('{"__proto__":70,"2026-03-01":70}');
  const p = normalize({ ...base, body: proto });
  expect(plain(p.body), 'a JSON own __proto__ key is dropped').toEqual({ '2026-03-01': 70 });
  expect(Object.keys(p.body), 'no __proto__ key left').toEqual(['2026-03-01']);

  // 导入检查：键不是真实日期才拒绝；值的好坏交给 normalize
  expect(importProblem({ body: { '2026-02-31': 70 } }), 'impossible date').toBe('body');
  expect(importProblem({ body: { x: 1 } }), 'not a date').toBe('body');
  expect(importProblem({ body: [70] }), 'an array body').toBe('body');
  expect(importProblem({ body: { '2026-03-01': 'abc' } }), 'a bad value is left to normalize').toBe(null);
  expect(importProblem({ body: 'x' }), 'a string body').toBe(null);
  expect(importProblem({ body: { '2026-03-01': 70 } }), 'a good body').toBe(null);
  expect(Object.keys(LEGACY_KEYS), 'legacy keys unchanged').toEqual(['arrival', 'tasks', 'lifts', 'reviews', 'custom', 'logs', 'presets', 'workouts']);

  // 写入函数：重复执行结果相同，只碰这一天，删到最后一条连键一起去掉
  const s: any = {};
  bodyPut(s, '2026-03-18', 70);
  bodyPut(s, '2026-03-18', 70);
  expect(plain(s.body), 'put twice').toEqual({ '2026-03-18': 70 });
  bodyPut(s, '2026-03-10', 71);
  bodyDel(s, '2026-03-10');
  bodyDel(s, '2026-03-10');
  expect(plain(s.body), 'deleting another date leaves the rest').toEqual({ '2026-03-18': 70 });
  bodyDel(s, '2026-03-18');
  expect(has(s, 'body'), 'the last delete removes the key').toBe(false);
});

test('FIT-PB recording a body weight turns bodyweight pull-up reps into an estimated total on the lift goal card', async ({ page, app }) => {
  await app.open({ seed: { _synthetic: true, workouts: { '2026-01-19': wo({ pull: [[0, 8]] }) } } });
  await gotoFitness(page);
  const card = async (id: string) => (await readLiftGoals(page, LIFT_IDS)).find((c) => c.lift === id)!;

  // 还没有体重：卡片大数字是最多的次数 8（quick-261217-d0f），没有进度条，提示记一次体重；体重一行是空的
  let pull = await card('pull');
  expect([pull.value, pull.unit], 'pull value without a body weight').toEqual(['8', ' ' + FW_REPS_UNIT]);
  expect(pull.dataW, 'no progress bar without a body weight').toBe(null);
  expect(await page.locator('.fw-lift[data-lift="pull"] [role="progressbar"]').count(), 'no progressbar role').toBe(0);
  expect(pull.captions?.slice(0, 3), 'pull captions without a body weight').toEqual([fwLast('1月19日'), fwBodyweight(8), FW_NEED]);
  const benchBefore = (await card('bench')).value;
  expect(await readBodyRow(page), 'body row before').toEqual({ present: true, label: flBodyLabel('kg'), value: '', hint: FL_BODY_NONE, err: '', invalid: false });

  // 记 70 kg：立刻存进 state.body，读屏播报，卡片变成估算总重量 89.4（8 个）
  await flBodyFill(page, '70');
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === 70, 'wait for the body weight');
  expect((await app.saved()).body, 'saved body').toEqual({ [FROZEN_TODAY]: 70 });
  await expect(page.locator('#fl-live'), 'live region').toHaveText(flBodySaved('3月18日'));
  pull = await card('pull');
  expect([pull.value, pull.unit, pull.target, pull.now], 'pull card with a body weight').toEqual(['89.4', ' kg', '目标 100 kg', '89']);
  expect(pull.captions?.slice(0, 3), 'pull captions with a body weight').toEqual([fwPct(89), fwLast('1月19日'), fwPb('1月19日', fwPbBwSet(null, 8, '70', 'kg'))]);

  // 今天徒手 10 个：估算涨到 94.3
  await flAddLift(page, 'pull');
  await flFillSet(page, 'pull', 0, '0', '10');
  await flSave(page);
  await expect.poll(async () => (await card('pull')).value, { message: 'pull value after a 10-rep training' }).toBe('94.3');
  pull = await card('pull');
  expect(pull.captions?.slice(0, 3), 'pull captions after the training').toEqual([fwPct(94), fwLast('3月18日'), fwPb('3月18日', fwPbBwSet(null, 10, '70', 'kg'))]);
  expect((await card('bench')).value, 'bench is not changed by a body weight').toBe(benchBefore);

  // 刷新后体重和卡片都在，体重一行显示 70 和「按这个体重」的提示
  await app.reload();
  await gotoFitness(page);
  expect((await card('pull')).value, 'pull value after a reload').toBe('94.3');
  expect(await readBodyRow(page), 'body row after a reload').toEqual({ present: true, label: flBodyLabel('kg'), value: '70', hint: FL_BODY_HAVE, err: '', invalid: false });
});

test('FIT-PB the body weight row uses the chosen unit, rejects out-of-range values and clearing it deletes that day with undo', async ({ page, app }) => {
  await app.open({ seed: { _synthetic: true, wu: 'lb', workouts: { '2026-03-16': wo({ pull: [[0, 8]] }) }, body: { '2026-03-10': 70 } } });
  await gotoFitness(page);
  const pullValue = async () => (await readLiftGoals(page, LIFT_IDS)).find((c) => c.lift === 'pull')!.value;
  const bodyNow = async () => (await app.saved())?.body ?? { '2026-03-10': 70 };

  // 这一天没记体重：用 3月10日 的 70 kg（154.3 lb），估算 70 kg × 8 = 89.4 kg = 197.1 lb
  expect(await readBodyRow(page), 'row in lb').toEqual({ present: true, label: flBodyLabel('lb'), value: '', hint: flBodyNear('3月10日', '154.3', 'lb'), err: '', invalid: false });
  expect(await pullValue(), 'pull value in lb').toBe('197.1');

  // 超出范围：1000 lb 超过 300 kg，显示范围错误，什么都不存
  await flBodyFill(page, '1000');
  const bad = await readBodyRow(page);
  expect([bad.err, bad.invalid], 'out-of-range text').toEqual([flBodyErr('44.1', '661.4', 'lb'), true]);
  await page.waitForTimeout(800);
  expect(await bodyNow(), 'nothing saved with an error').toEqual({ '2026-03-10': 70 });

  // 165 lb 存成 74.84 kg；训练日（3月16日）最近的体重仍是 3月10日 的 70 kg，所以卡片不变
  await flBodyFill(page, '165');
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === 74.84, 'wait for 165 lb');
  expect((await app.saved()).body, 'stored in kg').toEqual({ '2026-03-10': 70, [FROZEN_TODAY]: 74.84 });
  const ok = await readBodyRow(page);
  expect([ok.err, ok.invalid], 'error cleared after a good value').toEqual(['', false]);
  expect(await pullValue(), 'the training still uses the nearest earlier weight').toBe('197.1');
  await app.reload();
  await gotoFitness(page);
  expect((await readBodyRow(page)).value, 'reads back as typed').toBe('165');

  // 清空就是删除这一天的体重，toast 带撤销；撤销写回同一个值
  await flBodyFill(page, '');
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === undefined, 'wait for the delete');
  expect((await app.saved()).body, 'only the earlier record is left').toEqual({ '2026-03-10': 70 });
  const undoBtn = page.locator('#toast.act button');
  await expect(undoBtn, 'undo offered').toHaveText(BTN_UNDO_DELETE);
  await undoBtn.click();
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === 74.84, 'wait for the undo');
  expect((await readBodyRow(page)).value, 'undo restores the value').toBe('165');

  // 换到 3月16日：这天没有体重记录，提示按 3月10日 估算
  await page.locator('#fl-date').fill('2026-03-16');
  await expect.poll(async () => (await readBodyRow(page)).hint, { message: 'hint on another day' }).toBe(flBodyNear('3月10日', '154.3', 'lb'));
  expect((await readBodyRow(page)).value, 'no record on that day').toBe('');
});

test('FIT-PB seriesOf charts the Wathan estimate, counts hand-entered points as one rep and uses body plus added weight for bodyweight lifts in every metric', async () => {
  const { seriesOf, DEFAULT_PLAN } = loadAppPure(['seriesOf', 'DEFAULT_PLAN']);
  const run = (s: any, id: string, metric: string, p: any = DEFAULT_PLAN) => plain(seriesOf(s, p, id, metric, 'all', T));
  const pts = (r: any) => r.pts.map((q: any) => (q.old ? [q.date, q.v, 'old'] : [q.date, q.v]));

  // 普通力量项：每个训练日取估算最高的一组（Wathan）；手填的点按 1 次，只在有训练的日子之外出现，只在 max 和估算里画，总训练量里没有
  const bench = {
    workouts: {
      '2026-03-02': wo({ bench: [[20, 8], [22.5, 6]] }),
      '2026-03-09': wo({ bench: [[22.5, 8], [22.5, 8]] }),
      '2026-03-16': wo({ bench: [[25, 5]] }),
    },
    lifts: { bench: { cur: 25, hist: [{ date: '2026-02-20', v: 18 }, { date: '2026-03-09', v: 21 }] } },
  };
  const be = run(bench, 'bench', 'e1rm');
  expect(pts(be), 'bench estimate points').toEqual([['2026-02-20', 18, 'old'], ['2026-03-02', 27.1], ['2026-03-09', 28.7], ['2026-03-16', 29.1]]);
  expect(be.mode, 'bench mode').toBe('weight');
  expect(Object.prototype.hasOwnProperty.call(be, 'bw'), 'a normal lift has no bw key').toBe(false);
  expect(pts(run(bench, 'bench', 'vol')), 'bench volume has no hand point').toEqual([['2026-03-02', 295], ['2026-03-09', 360], ['2026-03-16', 125]]);

  // 自重动作有体重：每组按「体重 + 配重」算。3月2日用之后最早的体重 70，3月9日用 3月8日 的 71
  const days = { '2026-03-02': wo({ pull: [[0, 8]] }), '2026-03-09': wo({ pull: [[5, 6], [0, 9]] }) };
  const withBody = { workouts: days, body: { '2026-03-05': 70, '2026-03-08': 71 } };
  const e = run(withBody, 'pull', 'e1rm');
  expect([e.mode, e.bw], 'total weight mode').toEqual(['weight', 'tot']);
  expect(pts(e), 'estimate of the total').toEqual([['2026-03-02', 89.4], ['2026-03-09', 93.2]]);
  expect(pts(run(withBody, 'pull', 'max')), 'heaviest total').toEqual([['2026-03-02', 70], ['2026-03-09', 76]]);
  expect(pts(run(withBody, 'pull', 'vol')), 'volume of totals').toEqual([['2026-03-02', 560], ['2026-03-09', 1095]]);

  // 没有体重：每个指标都看次数，不从配重算出任何点（5 kg 的配重不会变成 6 或 6.4）
  const noBody = { workouts: days };
  for (const [metric, want] of [
    ['e1rm', [['2026-03-02', 8], ['2026-03-09', 9]]],
    ['max', [['2026-03-02', 8], ['2026-03-09', 9]]],
    ['vol', [['2026-03-02', 8], ['2026-03-09', 15]]],
  ] as const) {
    const r = run(noBody, 'pull', metric);
    expect([r.mode, r.bw], `${metric} without a body weight`).toEqual(['reps', 'need']);
    expect(pts(r), `${metric} reps points`).toEqual(want);
  }
  const hist = run({ ...noBody, lifts: { pull: { hist: [{ date: '2026-02-01', v: 5 }] } } }, 'pull', 'max');
  expect(pts(hist), 'a hand point adds nothing in reps mode').toEqual([['2026-03-02', 8], ['2026-03-09', 9]]);
  const zero = run({ workouts: { '2026-03-16': wo({ pull: [[0, 8]] }) } }, 'pull', 'max');
  expect([zero.mode, zero.bw], 'only zero sets without a body weight').toEqual(['reps', 'need']);
  const future = run({ workouts: days, body: { '2026-03-25': 70 } }, 'pull', 'e1rm');
  expect([future.mode, future.bw], 'a body weight after today counts as none').toEqual(['reps', 'need']);
  // 从没训练过的自重动作：什么都不画，也不算「需要体重」
  const empty = run({}, 'pull', 'e1rm');
  expect([empty.mode, empty.any, Object.prototype.hasOwnProperty.call(empty, 'bw')], 'no training at all').toEqual(['weight', false, false]);
});

test('FIT-PB the lift goal card value equals the highest estimated PB point of the all-time chart for every kind of lift', async () => {
  const { liftNow, seriesOf, DEFAULT_PLAN } = loadAppPure(['liftNow', 'seriesOf', 'DEFAULT_PLAN']);
  const bench = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'bench');
  const pull = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'pull');
  const custom = { id: 'l-c', n: 'SYNTH-c', unit: 'kg', def: 10, target: 80 };
  const lbs = { id: 'l-p', n: 'SYNTH-lbs', unit: 'lbs', bw: true, def: 45, target: 300 };
  const reps = { id: 'l-r', n: 'SYNTH-reps', unit: '次', def: 5, target: 20 };
  const check = (s: any, L: any) => {
    const now = plain(liftNow(s, L, T));
    const chart = plain(seriesOf(s, { lifts: [L] }, L.id, 'e1rm', 'all', T));
    return { est: now.est, v: now.v, top: Math.max(...chart.pts.map((p: any) => p.v)), mode: chart.mode };
  };

  // 训练 + 比训练更高的手填点
  const a = check({ workouts: { '2026-03-16': wo({ bench: [[40, 3]] }) }, lifts: { bench: { hist: [{ date: '2026-02-01', v: 50 }] } } }, bench);
  expect([a.est, a.v, a.top], 'bench with a higher hand point').toEqual([true, 50, 50]);
  // 自重动作有体重（kg）
  const b = check({ workouts: { '2026-01-19': wo({ pull: [[0, 8]] }), '2026-03-16': wo({ pull: [[0, 10]] }) }, body: { '2026-03-01': 70 } }, pull);
  expect([b.est, b.v, b.top], 'pull with a body weight').toEqual([true, 94.3, 94.3]);
  // 自重动作的单位是 lbs
  const c = check({ workouts: { '2026-03-16': wo({ 'l-p': [[0, 10]] }) }, body: { '2026-03-01': 70 } }, lbs);
  expect([c.est, c.v, c.top], 'lbs bodyweight lift').toEqual([true, 207.9, 207.9]);
  // 自定义的 kg 力量项，最好的是训练
  const d = check({ workouts: { '2026-03-02': wo({ 'l-c': [[30, 5]] }), '2026-03-16': wo({ 'l-c': [[20, 5]] }) }, lifts: { 'l-c': { hist: [{ date: '2026-02-01', v: 20 }] } } }, custom);
  expect([d.est, d.v, d.top], 'custom kg lift').toEqual([true, 35, 35]);
  // 单位是「次」：不估算，卡片保持原来的值
  const e = check({ workouts: { '2026-03-16': wo({ 'l-r': [[10, 8]] }) } }, reps);
  expect([e.est, e.v], 'a lift counted in reps is not an estimate').toEqual([false, 10]);

  // 自重动作没有体重：liftNow 的 v 是记录的最大配重 5，不是估算（卡片显示次数，不显示这个 5）；图是次数，单点 10
  const s = { workouts: { '2026-03-16': wo({ pull: [[5, 8], [0, 10]] }) } };
  const now = plain(liftNow(s, pull, T));
  expect([now.est, now.v], 'pull without a body weight shows the recorded added weight').toEqual([false, 5]);
  const chart = plain(seriesOf(s, DEFAULT_PLAN, 'pull', 'e1rm', 'all', T));
  expect([chart.mode, chart.bw, chart.pts.map((p: any) => [p.date, p.v])], 'and the chart is in reps').toEqual(['reps', 'need', [['2026-03-16', 10]]]);
});

test('FIT-PB the charts open on the estimated PB, explain the estimate and chart a bodyweight lift as total weight once a body weight exists', async ({ page, app }) => {
  await app.open({
    seed: {
      _synthetic: true,
      workouts: { '2026-02-23': wo({ pull: [[0, 8]] }), '2026-03-16': wo({ pull: [[0, 10]], bench: [[25, 5]] }) },
      body: { '2026-03-01': 70 },
    },
  });
  await gotoFitness(page);
  const pullChart = async () => (await readCharts(page)).find((c) => c.lift === 'pull')!;
  const note = () => page.locator('#fc-mnote');

  // 芯片顺序：估算 PB、最大重量、总训练量；默认按下估算 PB
  const chips = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('#fc [data-fc-metric]')).map((b) => [b.dataset.fcMetric, b.getAttribute('aria-pressed'), b.textContent]),
  );
  expect(chips, 'metric chips in order').toEqual([
    ['e1rm', 'true', FC_METRIC.e1rm],
    ['max', 'false', FC_METRIC.max],
    ['vol', 'false', FC_METRIC.vol],
  ]);
  await expect(note(), 'estimate note names the formula and says bodyweight lifts use body plus added weight').toHaveText(FC_MNOTE_E1RM + FC_MNOTE_TOT);

  // 引体的估算曲线画总重量：体重 70 kg，8 个 89.4、10 个 94.3，目标线 100 kg
  let pull = await pullChart();
  expect(pull.mode, 'pull mode').toBe('weight');
  expect(pull.sub, 'pull sub label').toBe(fcSub('e1rm', 'kg'));
  expect(pull.pts.map((p) => [p.date, p.v]), 'pull estimate points').toEqual([['2026-02-23', '89.4'], ['2026-03-16', '94.3']]);
  expect(pull.targetText, 'pull target line').toBe(fcTarget('100', 'kg'));
  expect(pull.read, 'pull reading').toBe(fcRead('3月16日', '94.3', 'kg'));

  // 最大重量和总训练量也是总重量：徒手最重的总重量是体重 70，总训练量 70 × 8 = 560、70 × 10 = 700
  await setMetric(page, 'max');
  pull = await pullChart();
  expect(pull.pts.map((p) => p.v), 'pull heaviest total').toEqual(['70', '70']);
  await expect(note()).toHaveText(FC_MNOTE_MAX + FC_MNOTE_TOT);
  await setMetric(page, 'vol');
  pull = await pullChart();
  expect(pull.pts.map((p) => p.v), 'pull volume of totals').toEqual(['560', '700']);

  // 刷新后回到估算 PB
  await app.reload();
  await gotoFitness(page);
  await expect(page.locator('#fc [data-fc-metric="e1rm"]')).toHaveAttribute('aria-pressed', 'true');
});

test('FIT-PB a bodyweight lift whose target is not above the body weight shows a hint to restate the target as total weight in the plan editor', async ({ page, app }) => {
  const { tgtLow } = loadAppPure(['tgtLow']);
  const s = { body: { '2026-03-01': 70 } };
  const pullOld = { id: 'pull', n: 'SYNTH-pull', unit: 'kg', def: 4, target: 12 };

  // 旧计划（没有自重标记，id 是 pull）的目标 12 和默认起始值 4 是配重口径：不高于体重，提示
  expect(tgtLow(s, pullOld, T), 'old added-weight target').toBe(true);
  expect(tgtLow(s, { ...pullOld, target: 70 }, T), 'target equal to the body weight').toBe(true);
  expect(tgtLow(s, { ...pullOld, target: 70.01 }, T), 'target just above the body weight').toBe(false);
  expect(tgtLow(s, { ...pullOld, target: 100 }, T), 'a total-weight target').toBe(false);
  expect(tgtLow(s, { id: 'bench', unit: 'kg', target: 12 }, T), 'not a bodyweight lift').toBe(false);
  expect(tgtLow(s, { ...pullOld, bw: false }, T), 'flag turned off').toBe(false);
  expect(tgtLow(s, { id: 'l-r', unit: '次', bw: true, target: 12 }, T), 'not a weight unit').toBe(false);
  expect(tgtLow({}, pullOld, T), 'no body weight at all').toBe(false);
  expect(tgtLow({ body: { '2026-03-25': 70 } }, pullOld, T), 'only a body weight after today').toBe(false);
  // 单位是 lbs：70 kg 是 154.32 lb
  const lbs = { id: 'l-p', unit: 'lbs', bw: true, target: 150 };
  expect(tgtLow(s, lbs, T), 'lbs target below the body weight in lb').toBe(true);
  expect(tgtLow(s, { ...lbs, target: 160 }, T), 'lbs target above the body weight in lb').toBe(false);

  // 页面：把示例计划的引体改回旧计划的样子（目标 12、起始值 4、没有自重标记），已有体重 70 kg，今天以前徒手 10 个
  await serveAppVariant(page, [
    {
      find: 'function normalizePlan(',
      replace: '(()=>{const L=DEFAULT_PLAN.lifts.find(x=>x.id==="pull");L.target=12;L.def=4;delete L.bw})();\nfunction normalizePlan(',
    },
  ]);
  await app.open({ seed: { _synthetic: true, workouts: { '2026-03-16': wo({ pull: [[0, 10]], bench: [[25, 5]] }) }, body: { '2026-03-01': 70 } } });
  await gotoFitness(page);
  const cards = await readLiftGoals(page, LIFT_IDS);
  const pull = cards.find((c) => c.lift === 'pull')!;
  const bench = cards.find((c) => c.lift === 'bench')!;
  expect(pull.value, 'pull value is the estimated total').toBe('94.3');
  expect(pull.target, 'pull target is the old added-weight value').toBe('目标 12 kg');
  expect(pull.captions, 'pull card carries the hint').toContain(FW_TGT_LOW);
  expect(bench.captions, 'bench card has no hint').not.toContain(FW_TGT_LOW);
});

test('FIT-PB hand-entered points on the same date are merged to the largest value, so the lift goal card and every chart metric read the same point', async () => {
  const { liftData, liftNow, seriesOf, DEFAULT_PLAN } = loadAppPure(['liftData', 'liftNow', 'seriesOf', 'DEFAULT_PLAN']);
  const bench = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'bench');
  const pull = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'pull');
  const pts = (r: any) => r.pts.map((q: any) => (q.old ? [q.date, q.v, 'old'] : [q.date, q.v]));
  const series = (s: any, id: string, metric: string) => plain(seriesOf(s, DEFAULT_PLAN, id, metric, 'all', T));

  // 同一天两条手填点，不论谁先谁后，只留大的那条：liftData、卡片的值和两个曲线指标都读同一个点
  for (const order of [[45, 50], [50, 45]]) {
    const s = { workouts: { '2026-03-16': wo({ bench: [[40, 3]] }) }, lifts: { bench: { cur: 45, hist: order.map((v) => ({ date: '2026-02-01', v })) } } };
    const tag = `hand points in order ${order.join(',')}`;
    expect(plain(liftData(s, bench, 'bench', T).hist), `${tag}: merged hist`).toEqual([{ date: '2026-02-01', v: 50, a: 50 }]);
    expect(plain(liftNow(s, bench, T)), `${tag}: card`).toEqual({
      v: 50,
      date: '2026-03-16',
      bare: false,
      reps: 0,
      est: true,
      need: false,
      pb: { date: '2026-02-01', w: 50, r: 1, old: true },
    });
    expect(pts(series(s, 'bench', 'e1rm')), `${tag}: estimate points`).toEqual([['2026-02-01', 50, 'old'], ['2026-03-16', 43.6]]);
    expect(pts(series(s, 'bench', 'max')), `${tag}: heaviest points`).toEqual([['2026-02-01', 50, 'old'], ['2026-03-16', 40]]);
  }

  // 自重动作有体重（总重量口径）：同一天体重相同，加配重 30 的总重量 100 比配重 4 的 74 大
  const s = {
    workouts: { '2026-03-16': wo({ pull: [[0, 8]] }) },
    body: { '2026-03-01': 70 },
    lifts: { pull: { hist: [{ date: '2026-02-01', v: 4 }, { date: '2026-02-01', v: 30 }] } },
  };
  expect(plain(liftData(s, pull, 'pull', T).hist), 'bodyweight lift: merged hist').toEqual([{ date: '2026-02-01', v: 100, b: 70, a: 30 }]);
  const now = plain(liftNow(s, pull, T));
  expect([now.v, now.est, now.pb], 'bodyweight lift: card').toEqual([100, true, { date: '2026-02-01', w: 30, r: 1, old: true, b: 70 }]);
  const e = series(s, 'pull', 'e1rm');
  expect(pts(e), 'bodyweight lift: estimate points').toEqual([['2026-02-01', 100, 'old'], ['2026-03-16', 89.4]]);
  expect(now.v, 'card equals the top estimate point').toBe(Math.max(...e.pts.map((q: any) => q.v)));
});

test('FIT-PB two hand-entered points on one date show the larger one on the lift goal card, on the estimate and heaviest-set charts and once in the data table', async ({ page, app }) => {
  await app.open({
    seed: {
      _synthetic: true,
      workouts: { '2026-03-16': wo({ bench: [[40, 3]] }) },
      lifts: { bench: { cur: 45, hist: [{ date: '2026-03-02', v: 45 }, { date: '2026-03-02', v: 50 }] } },
    },
  });
  await gotoFitness(page);
  const bench = (await readLiftGoals(page, LIFT_IDS)).find((c) => c.lift === 'bench')!;
  expect(bench.value, 'bench card value is the larger hand point').toBe('50');
  expect(bench.captions?.slice(0, 3), 'bench captions').toEqual([fwPct(100) + '　' + FW_REACHED, fwLast('3月16日'), fwPb('3月2日', FW_PB_HAND)]);

  const benchChart = async () => (await readCharts(page)).find((c) => c.lift === 'bench')!;
  let ch = await benchChart();
  expect(ch.pts.map((p) => [p.date, p.v, p.old]), 'estimate points').toEqual([['2026-03-02', '50', true], ['2026-03-16', '43.6', false]]);
  await page.locator('#fc figure.fc[data-lift="bench"] .fc-data summary').click();
  ch = await benchChart();
  expect([ch.rows, ch.sources], 'one table row per date').toEqual([2, [FC_SRC_WO, FC_SRC_HAND]]);

  await setMetric(page, 'max');
  ch = await benchChart();
  expect(ch.pts.map((p) => [p.date, p.v, p.old]), 'heaviest-set points').toEqual([['2026-03-02', '50', true], ['2026-03-16', '40', false]]);
});

test('FIT-PB a bodyweight lift with only hand-entered points has no number and a reps chart without a body weight and counts them as totals once one exists, while the other fallbacks stay', async () => {
  const { liftNow, seriesOf, DEFAULT_PLAN } = loadAppPure(['liftNow', 'seriesOf', 'DEFAULT_PLAN']);
  const bench = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'bench');
  const pull = DEFAULT_PLAN.lifts.find((L: any) => L.id === 'pull');
  const now = (s: any, L: any = pull) => plain(liftNow(s, L, T));
  const run = (s: any, metric: string) => plain(seriesOf(s, DEFAULT_PLAN, 'pull', metric, 'all', T));
  const pts = (r: any) => r.pts.map((q: any) => (q.old ? [q.date, q.v, 'old'] : [q.date, q.v]));

  // 没有体重：旧点是配重口径，不显示数字，也不画成重量；图是次数模式，没有点，但 any 为真
  const handOnly = { lifts: { pull: { cur: 4, hist: [{ date: '2026-02-01', v: 4 }] } } };
  expect(now(handOnly), 'hand points only, no body weight').toEqual({ v: null, date: null, bare: false, reps: 0, est: false, need: true });
  for (const metric of ['e1rm', 'max', 'vol']) {
    const r = run(handOnly, metric);
    expect([r.mode, r.bw, r.pts, r.any], `${metric} without a body weight`).toEqual(['reps', 'need', [], true]);
  }

  // 有体重 70：手填的配重 4 按「体重 + 配重」是 74，按 1 次；卡片是总重量
  const body = { '2026-03-01': 70 };
  expect(now({ ...handOnly, body }), 'hand points with a body weight').toEqual({
    v: 74,
    date: null,
    bare: false,
    reps: 0,
    est: true,
    need: false,
    pb: { date: '2026-02-01', w: 4, r: 1, old: true, b: 70 },
  });
  // 多个旧点：取总重量最高的（10 kg 配重 = 80），卡片等于估算曲线上最高的点；总训练量里没有手填点
  const two = { lifts: { pull: { hist: [{ date: '2026-02-01', v: 4 }, { date: '2026-02-15', v: 10 }] } }, body };
  const n2 = now(two);
  expect([n2.v, n2.pb.date, n2.pb.w, n2.est], 'the best hand point wins').toEqual([80, '2026-02-15', 10, true]);
  const e = run(two, 'e1rm');
  expect([e.mode, e.bw, e.any], 'estimate series with a body weight').toEqual(['weight', 'tot', true]);
  expect(pts(e), 'hand points as totals').toEqual([['2026-02-01', 74, 'old'], ['2026-02-15', 80, 'old']]);
  expect(n2.v, 'card equals the top point').toBe(Math.max(...e.pts.map((q: any) => q.v)));
  expect(run(two, 'vol').pts, 'no hand point in the volume series').toEqual([]);

  // 其余退路不变：只有 cur、没有旧点；旧点晚于今天；普通动作不会改成取旧点里最好的
  expect(now({ lifts: { pull: { cur: 4, hist: [] } } }), 'cur only').toEqual({ v: 4, date: null, bare: false, reps: 0, est: false, need: false });
  const future = { lifts: { pull: { cur: 4, hist: [{ date: '2026-03-20', v: 4 }] } } };
  const f = now(future);
  expect([f.v, f.need, f.est], 'a hand point after today counts as none').toEqual([4, false, false]);
  const fs = run(future, 'e1rm');
  expect([fs.any, Object.prototype.hasOwnProperty.call(fs, 'bw')], 'and charts nothing').toEqual([false, false]);
  const plainLift = { lifts: { bench: { cur: 27.5, hist: [{ date: '2026-02-01', v: 50 }] } } };
  expect(now(plainLift, bench), 'a normal lift keeps the hand-entered value').toEqual({ v: 27.5, date: null, bare: false, reps: 0, est: false, need: false });
});

test('FIT-PB a bodyweight lift with trainings but no body weight shows its most reps instead of the added weight as the lift goal card number', async ({ page, app }) => {
  await app.open({ seed: { _synthetic: true, workouts: { '2026-03-16': wo({ pull: [[5, 8]] }) } } });
  await gotoFitness(page);
  const card = async () => (await readLiftGoals(page, LIFT_IDS)).find((c) => c.lift === 'pull')!;

  // 没有体重：大数字是最多的次数 8（不是配重 5），单位是次，没有换算小字，没有进度条
  let pull = await card();
  expect([pull.value, pull.unit, pull.valueAlt], 'pull number without a body weight').toEqual(['8', ' ' + FW_REPS_UNIT, '']);
  expect(pull.dataW, 'no progress bar without a body weight').toBe(null);
  expect(await page.locator('.fw-lift[data-lift="pull"] [role="progressbar"]').count(), 'no progressbar role').toBe(0);
  expect(pull.captions?.slice(0, 2), 'pull captions').toEqual([fwLast('3月16日'), FW_NEED]);
  expect(pull.captions, 'not a bare-hands line').not.toContain(fwBodyweight(8));

  // 记 70 kg：75 kg × 8 的估算 95.8，卡片换成总重量
  await flBodyFill(page, '70');
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === 70, 'wait for the body weight');
  await expect.poll(async () => (await card()).value, { message: 'pull value after the body weight' }).toBe('95.8');
  pull = await card();
  expect([pull.unit, pull.now], 'pull unit and progress with a body weight').toEqual([' kg', '96']);
  expect(pull.captions?.slice(0, 3), 'pull captions with a body weight').toEqual([fwPct(96), fwLast('3月16日'), fwPb('3月16日', fwPbBwSet('5', 8, '70', 'kg'))]);
});

test('FIT-PB a bodyweight lift with only hand-entered points shows a dash and the body weight hint until a body weight turns them into totals on the card and the chart', async ({ page, app }) => {
  await app.open({ seed: { _synthetic: true, lifts: { pull: { cur: 4, hist: [{ date: '2026-03-02', v: 4 }] } } } });
  await gotoFitness(page);
  const card = async () => (await readLiftGoals(page, LIFT_IDS)).find((c) => c.lift === 'pull')!;
  const chart = async () => (await readCharts(page)).find((c) => c.lift === 'pull')!;
  const note = () => page.locator('#fc-mnote');

  // 没有体重：卡片是一字线，没有单位和进度条，说明「还没有训练记录」和记体重的提示；图是次数模式，没有点，空状态说明要先记体重
  let pull = await card();
  expect([pull.value, pull.unit, pull.valueAlt], 'pull number without a body weight').toEqual([FW_NO_VALUE, '', '']);
  expect(pull.dataW, 'no progress bar').toBe(null);
  expect(pull.captions?.slice(0, 2), 'pull captions').toEqual([FW_NO_TRAINING, FW_NEED]);
  let ch = await chart();
  expect([ch.mode, ch.pts.length, ch.empty], 'pull chart without a body weight').toEqual(['reps', 0, FC_EMPTY_NEED]);
  await expect(note()).toHaveText(FC_MNOTE_E1RM + FC_MNOTE_NEED);

  // 记 70 kg：旧点 4 按「体重 + 配重」是 74，卡片和图是同一个点
  await flBodyFill(page, '70');
  await app.expectSaved((s) => s.body?.[FROZEN_TODAY] === 70, 'wait for the body weight');
  await expect.poll(async () => (await card()).value, { message: 'pull value after the body weight' }).toBe('74');
  pull = await card();
  expect([pull.unit, pull.now], 'pull unit and progress with a body weight').toEqual([' kg', '74']);
  expect(pull.captions?.slice(0, 3), 'pull captions with a body weight').toEqual([fwPct(74), FW_NO_TRAINING, fwPb('3月2日', FW_PB_HAND)]);
  ch = await chart();
  expect([ch.mode, ch.empty], 'pull chart with a body weight').toEqual(['weight', null]);
  expect(ch.pts.map((p) => [p.date, p.v, p.old]), 'pull hand point as a total').toEqual([['2026-03-02', '74', true]]);
  await expect(note()).toHaveText(FC_MNOTE_E1RM + FC_MNOTE_TOT);
});
