import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, dispatch, DEFAULT_OPENING, validateOpening, juiceLayer } from '../js/engine.js';

function play(state, steps) {
  let s = state;
  for (const [type, payload] of steps) s = dispatch(s, type, payload);
  return s;
}

function finishOrder(state, orderId, moldId, juiceLot, fillingLot, { preWait = 1.8, temper = 0 } = {}) {
  let s = state;
  s = dispatch(s, 'pour_juice', { moldId, lot: juiceLot });
  s = dispatch(s, 'wait', { minutes: preWait });
  assert.equal(s.molds.find((m) => m.id === moldId).phase, 'prefrozen');
  if (temper) s = dispatch(s, 'wait', { minutes: temper });
  s = dispatch(s, 'pour_filling', { moldId, lot: fillingLot });
  s = dispatch(s, 'wait', { minutes: 4 });
  assert.equal(s.molds.find((m) => m.id === moldId).phase, 'ready');
  s = dispatch(s, 'cut', { moldId });
  s = dispatch(s, 'serve', { orderId });
  return s;
}

test('完整流程：两批冰模全部验收通过', () => {
  let s = createGame();
  s = finishOrder(s, 'order-a', 'mold-a', 'J-07', 'F-11', { preWait: 2.5 });
  const ra = s.orders[0].result;
  assert.equal(ra.accepted, true);
  assert.ok(ra.servedAt <= DEFAULT_OPENING.orders[0].dueAt, `赶铃订单应准时，实际 ${ra.servedAt}`);

  s = finishOrder(s, 'order-b', 'mold-b', 'J-12', 'F-11', { preWait: 3.5 });
  const rb = s.orders[1].result;
  assert.equal(rb.accepted, true);
  assert.ok(rb.cut.intact >= 5, `图案订单花瓣应完整，实际 ${rb.cut.intact}/${rb.cut.total}`);
  assert.equal(s.finished, true);
  assert.equal(s.verdict, 'pass');
});

test('热馅直接灌入暗层会开裂，深裂导致图案订单被退回', () => {
  let s = createGame();
  s = dispatch(s, 'pour_juice', { moldId: 'mold-a', lot: 'J-07' });
  s = dispatch(s, 'wait', { minutes: 3 });
  const before = juiceLayer(s.molds[0]);
  assert.equal(before.frozen, true);
  s = dispatch(s, 'pour_filling', { moldId: 'mold-a', lot: 'F-03' });
  const after = juiceLayer(s.molds[0]);
  assert.ok(after.integrity < before.integrity);
  assert.equal(after.deepCrack, true);
  s = dispatch(s, 'wait', { minutes: 6 });
  s = dispatch(s, 'cut', { moldId: 'mold-a' });
  assert.ok(s.molds[0].cutResult.intact < 5);
});

test('开柜只有一次机会，且让靠门位邻模比不开柜更暖', () => {
  const baseline = dispatch(createGame(), 'wait', { minutes: 0.5 });
  let s = createGame();
  s = dispatch(s, 'open_cabinet');
  assert.ok(s.cabinet.measured, '订单背面应抄到实测温度');
  const openedDoor = s.molds.find((m) => m.slot === 'door').temp;
  const baseDoor = baseline.molds.find((m) => m.slot === 'door').temp;
  assert.ok(openedDoor > baseDoor, `开柜后邻模 ${openedDoor}°C 应高于不开柜基线 ${baseDoor}°C`);
  assert.throws(() => dispatch(s, 'open_cabinet'), /机会已经用完/);
});

test('操作顺序受阶段限制', () => {
  let s = createGame();
  assert.throws(() => dispatch(s, 'pour_filling', { moldId: 'mold-a', lot: 'F-08' }), /预冻/);
  s = dispatch(s, 'pour_juice', { moldId: 'mold-a', lot: 'J-07' });
  assert.throws(() => dispatch(s, 'pour_juice', { moldId: 'mold-a', lot: 'J-12' }), /已有半成品/);
  assert.throws(() => dispatch(s, 'cut', { moldId: 'mold-a' }), /冻芯/);
  assert.throws(() => dispatch(s, 'serve', { orderId: 'order-a' }), /没有切开/);
});

test('换架会交换架位并留下材料追查记录', () => {
  let s = createGame();
  s = dispatch(s, 'pour_juice', { moldId: 'mold-a', lot: 'J-07' });
  s = dispatch(s, 'swap', { moldId: 'mold-a', targetSlot: 'door' });
  assert.equal(s.molds[0].slot, 'door');
  assert.equal(s.molds[1].slot, 'inner');
  assert.equal(s.molds[0].trace[0].lot, 'J-07');
});

test('赶铃订单迟到会被退回', () => {
  let s = createGame();
  s = dispatch(s, 'wait', { minutes: 13 }); // 已过早餐铃
  s = finishOrder(s, 'order-a', 'mold-a', 'J-07', 'F-11', { preWait: 2.5 });
  assert.equal(s.orders[0].result.accepted, false);
  assert.match(s.orders[0].result.reason, /迟了/);
});

test('打烊仍未上桌自动判负', () => {
  let s = createGame();
  s = dispatch(s, 'wait', { minutes: 26 });
  assert.equal(s.finished, true);
  assert.equal(s.verdict, 'fail');
  assert.ok(s.orders.every((o) => o.result && !o.result.accepted));
});

test('可编辑开场样本：改早餐铃与验收标准后按新开局', () => {
  const custom = structuredClone(DEFAULT_OPENING);
  custom.bellAt = 8;
  custom.orders[0].dueAt = 8;
  custom.orders[1].minIntactPetals = 6;
  validateOpening(custom);
  const s = createGame(custom);
  assert.equal(s.bellAt, 8);
  assert.equal(s.orders[1].minIntactPetals, 6);
});

test('非法开场样本会被拒绝', () => {
  assert.throws(() => validateOpening({}), /缺少字段/);
  const bad = structuredClone(DEFAULT_OPENING);
  bad.bellAt = 30;
  assert.throws(() => validateOpening(bad), /早餐铃/);
  const bad2 = structuredClone(DEFAULT_OPENING);
  bad2.orders[0].moldId = 'nope';
  assert.throws(() => validateOpening(bad2), /冰模不存在/);
});

test('高于软化点等待会融化花纹、降低完整度', () => {
  let s = createGame();
  s = dispatch(s, 'pour_juice', { moldId: 'mold-b', lot: 'J-12' });
  s = dispatch(s, 'wait', { minutes: 3 });
  const frozen = juiceLayer(s.molds[1]);
  assert.equal(frozen.frozen, true);
  const integrity = frozen.integrity;
  s = dispatch(s, 'swap', { moldId: 'mold-b', targetSlot: 'bench' });
  s = dispatch(s, 'wait', { minutes: 5 });
  assert.ok(juiceLayer(s.molds[1]).integrity < integrity);
});

test('dispatch 不修改原状态（不可变更新）', () => {
  const s0 = createGame();
  const s1 = dispatch(s0, 'pour_juice', { moldId: 'mold-a', lot: 'J-07' });
  assert.equal(s0.molds[0].phase, 'empty');
  assert.equal(s1.molds[0].phase, 'prefreezing');
});
