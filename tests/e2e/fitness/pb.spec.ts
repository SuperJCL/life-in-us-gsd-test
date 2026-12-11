// 健身页「估算 PB 和体重」的用例（quick-261208-wrm，FIT-PB）。
// 力量目标卡和趋势图改用 Wathan 公式估算只做一次能举多重；体重按日期记在 state.body（kg 存储），自重动作按「体重 + 配重」估算。
// 单元用例用 loadAppPure 在 Node 的 vm 里求值纯函数；页面用例用合成 state 和示例计划里的动作 id。
// 期望值在本文件里手写（用 node 另算过，不照抄公式），不读应用的实现；失败消息只写变体名、id、日期、个数和布尔，不带计划文字。
import { test, expect } from '../../support/test';
import { loadAppPure } from '../../support/app-source';
import { FROZEN_TODAY } from '../../support/constants';
import {
  BTN_UNDO_DELETE,
  FW_NEED,
  flBodyErr,
  flBodyLabel,
  flBodyNear,
  flBodySaved,
  FL_BODY_HAVE,
  FL_BODY_NONE,
  fwBodyweight,
  fwLast,
  fwPb,
  fwPbBwSet,
  fwPct,
} from '../../support/strings';
import { flAddLift, flBodyFill, flFillSet, flSave, gotoFitness, readBodyRow, readLiftGoals } from '../../support/fitness';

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
  // 只有晚于今天的体重等于没有：保持原来的退路（最近一次最重的配重 5），不估算，不显示 pbOf(5, 6)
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

  // 还没有体重：卡片保持原来的退路（0，徒手最多 8 次），没有进度条，提示记一次体重；体重一行是空的
  let pull = await card('pull');
  expect(pull.value, 'pull value without a body weight').toBe('0');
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
