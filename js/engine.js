// 雨城旅店的早餐冰模 —— 纯模拟引擎（无 DOM 依赖，可在 Node 中单测）

export const DEFAULT_OPENING = {
  scenarioId: 'rain-inn-breakfast',
  scenarioName: '雨城旅店的早餐冰模',
  bellAt: 12,
  hardTimeout: 26,
  roomTemp: 18,
  freezeThreshold: -4,
  softeningPoint: -2,
  juiceFreezeMinutes: 2,
  coreFreezeMinutes: 3,
  cabinet: { openingsLeft: 1, neighborWarmGain: 5, swapWarmGain: 1.5 },
  slots: [
    { id: 'inner', name: '冷台内层', baseTemp: -18 },
    { id: 'door', name: '冷台靠门位', baseTemp: -10 },
  ],
  materials: {
    juices: [
      { lot: 'J-07', name: '晨露紫葡萄汁', pattern: 'peony', patternName: '牡丹', petals: 6 },
      { lot: 'J-12', name: '青苔薄荷汁', pattern: 'fern', patternName: '蕨叶', petals: 5 },
    ],
    fillings: [
      { lot: 'F-03', name: '现熬热奶黄馅', heat: 65 },
      { lot: 'F-08', name: '温炖豆沙馅', heat: 38 },
      { lot: 'F-11', name: '微凉莲蓉馅', heat: 15 },
    ],
  },
  molds: [
    { id: 'mold-a', name: '冰模甲', initialSlot: 'inner' },
    { id: 'mold-b', name: '冰模乙', initialSlot: 'door' },
  ],
  orders: [
    { id: 'order-a', title: '赶早餐铃的一批', kind: 'bell', moldId: 'mold-a', dueAt: 12, minIntactPetals: 3, timeWeight: 0.7 },
    { id: 'order-b', title: '在意切面图案的一批', kind: 'pattern', moldId: 'mold-b', dueAt: 24, minIntactPetals: 5, timeWeight: 0.2 },
  ],
};

const SLOT_RATE = 0.6;
const BENCH_RATE = 0.2;

export function validateOpening(o) {
  const need = ['bellAt', 'hardTimeout', 'cabinet', 'slots', 'materials', 'molds', 'orders'];
  if (!o || typeof o !== 'object') throw new Error('开场样本必须是对象');
  for (const k of need) if (!(k in o)) throw new Error(`开场样本缺少字段：${k}`);
  if (!Array.isArray(o.slots) || o.slots.length < 1) throw new Error('冷台至少需要一个架位');
  if (!Array.isArray(o.molds) || o.molds.length < 1) throw new Error('至少需要一只冰模');
  if (!Array.isArray(o.orders) || o.orders.length < 1) throw new Error('至少需要一张订单');
  if (!o.materials.juices?.length || !o.materials.fillings?.length) throw new Error('材料清单不完整');
  for (const m of o.molds) if (!o.slots.some((s) => s.id === (m.initialSlot ?? o.slots[0].id)) && m.initialSlot != null)
    throw new Error(`冰模 ${m.id} 的初始架位不存在`);
  for (const ord of o.orders) if (!o.molds.some((m) => m.id === ord.moldId))
    throw new Error(`订单 ${ord.id} 绑定的冰模不存在`);
  if (o.bellAt >= o.hardTimeout) throw new Error('早餐铃必须早于打烊时刻');
}

export function createGame(opening) {
  const o = opening ?? DEFAULT_OPENING;
  validateOpening(o);
  const state = {
    ...structuredClone(o),
    time: 0,
    log: [],
    cabinet: { openingsLeft: o.cabinet.openingsLeft, measured: null },
    slots: o.slots.map((s) => ({ ...s, temp: s.baseTemp })),
    molds: o.molds.map((m) => ({
      id: m.id,
      name: m.name,
      slot: m.initialSlot ?? o.slots[0].id,
      temp: 8,
      layers: [],
      phase: 'empty',
      freezeProgress: 0,
      freezeNeeded: 0,
      lastShock: null,
      cutResult: null,
      served: null,
      trace: [],
    })),
    orders: o.orders.map((x) => ({ ...structuredClone(x), result: null, backMeasured: null })),
    finished: false,
    verdict: null,
  };
  pushLog(state, '开场', `早餐铃将在第 ${o.bellAt} 分钟响起，两只冰模共用同一座冷台`);
  return state;
}

function pushLog(state, action, detail) {
  state.log.push({ t: round1(state.time), action, detail });
}

function round1(n) { return Math.round(n * 10) / 10; }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function getMold(state, moldId) {
  const mold = state.molds.find((m) => m.id === moldId);
  if (!mold) throw new Error('找不到这只冰模');
  return mold;
}

function findMaterial(state, type, lot) {
  const list = state.materials[type === 'juice' ? 'juices' : 'fillings'];
  const mat = list.find((x) => x.lot === lot);
  if (!mat) throw new Error(`材料批次 ${lot} 不存在`);
  return mat;
}

function juiceLayer(mold) { return mold.layers.find((l) => l.kind === 'juice') ?? null; }
function fillingLayer(mold) { return [...mold.layers].reverse().find((l) => l.kind === 'filling') ?? null; }

function advance(state, minutes) {
  if (minutes <= 0) return;
  state.time = round1(state.time + minutes);
  for (const mold of state.molds) {
    if (mold.phase === 'served') continue;
    const slot = state.slots.find((s) => s.id === mold.slot);
    const target = slot ? slot.temp : state.roomTemp;
    const rate = slot ? SLOT_RATE : BENCH_RATE;
    mold.temp = round1(mold.temp + (target - mold.temp) * rate * Math.min(minutes, 1) * 1);
    // 长等待按分钟逐分钟逼近，保证指数曲线正确
    for (let i = 1; i < minutes; i++) {
      mold.temp = round1(mold.temp + (target - mold.temp) * rate);
    }
    mold.temp = clamp(mold.temp, -40, state.roomTemp + 5);

    const juice = juiceLayer(mold);
    if (juice?.frozen && mold.phase !== 'empty') {
      if (mold.temp > state.softeningPoint) {
        const ratePerDeg = mold.temp > 0 ? 4 : 1.6;
        juice.integrity = clamp(
          juice.integrity - ratePerDeg * (mold.temp - state.softeningPoint) * minutes,
          0, 100,
        );
      }
    }

    if (mold.phase === 'prefreezing' || mold.phase === 'refreezing') {
      if (mold.temp <= state.freezeThreshold) {
        mold.freezeProgress = round1(mold.freezeProgress + minutes);
        if (mold.freezeProgress >= mold.freezeNeeded) {
          if (mold.phase === 'prefreezing') {
            mold.phase = 'prefrozen';
            juice.frozen = true;
            juice.frozenAt = state.time;
            juice.integrity = 100;
            pushLog(state, '预冻完成', `${mold.name} 的${juice.name}花纹已留住`);
          } else {
            mold.phase = 'ready';
            fillingLayer(mold).frozen = true;
            pushLog(state, '复冻完成', `${mold.name} 冻芯成型，可以切开`);
          }
        }
      }
    }
  }

  if (state.time >= state.hardTimeout) {
    for (const order of state.orders) {
      if (!order.result) {
        const mold = getMold(state, order.moldId);
        order.result = { servedAt: null, accepted: false, reason: '打烊仍未上桌', score: 0, timeScore: 0, patternScore: 0 };
        mold.phase = mold.phase === 'served' ? mold.phase : 'empty';
      }
    }
    finalize(state);
  }
}

function pourJuice(state, { moldId, lot }) {
  const mold = getMold(state, moldId);
  if (mold.phase !== 'empty') throw new Error(`${mold.name} 里已有半成品，不能再倒果汁`);
  const mat = findMaterial(state, 'juice', lot);
  advance(state, 0.5);
  mold.layers.push({
    kind: 'juice', lot: mat.lot, name: mat.name, pattern: mat.pattern,
    patternName: mat.patternName, petals: mat.petals,
    frozen: false, integrity: 0, pouredAt: state.time, deepCrack: false,
  });
  mold.phase = 'prefreezing';
  mold.freezeProgress = 0;
  mold.freezeNeeded = state.juiceFreezeMinutes;
  mold.trace.push({ t: state.time, action: '倒模（果汁）', lot: mat.lot, name: mat.name });
  pushLog(state, '倒模', `${mold.name} 倒入 ${mat.name}（${mat.lot}），开始预冻`);
}

function pourFilling(state, { moldId, lot }) {
  const mold = getMold(state, moldId);
  if (mold.phase !== 'prefrozen') throw new Error('必须先把果汁预冻成暗层，才能换入热馅');
  const mat = findMaterial(state, 'filling', lot);
  const juice = juiceLayer(mold);
  advance(state, 0.5);
  const coldness = Math.max(0, state.freezeThreshold - mold.temp);
  const shock = clamp((mat.heat * mat.heat) / 85 + coldness * 0.5, 0, 100);
  juice.integrity = clamp(juice.integrity - shock, 0, 100);
  if (shock > 55) juice.deepCrack = true;
  mold.lastShock = round1(shock);
  mold.layers.push({
    kind: 'filling', lot: mat.lot, name: mat.name, heat: mat.heat,
    frozen: false, pouredAt: state.time,
  });
  mold.phase = 'refreezing';
  mold.freezeProgress = 0;
  mold.freezeNeeded = state.coreFreezeMinutes + Math.round(mat.heat / 30);
  mold.trace.push({ t: state.time, action: '换入热馅', lot: mat.lot, name: mat.name, shock: mold.lastShock });
  pushLog(state, '灌馅', `${mold.name} 换入 ${mat.name}（${mat.lot}），暗层热冲击 ${mold.lastShock}${juice.deepCrack ? '，出现深裂' : ''}`);
}

function swapRack(state, { moldId, targetSlot }) {
  const mold = getMold(state, moldId);
  if (mold.phase === 'served') throw new Error('这只冰模已经上桌');
  if (targetSlot !== 'bench' && !state.slots.some((s) => s.id === targetSlot)) throw new Error('架位不存在');
  if (mold.slot === targetSlot) return;
  const occupant = state.molds.find((m) => m.id !== moldId && m.slot === targetSlot);
  advance(state, 1);
  const gain = state.cabinet.swapWarmGain ?? 1.5;
  mold.temp = round1(mold.temp + gain);
  const oldSlot = mold.slot;
  mold.slot = targetSlot;
  if (occupant) {
    occupant.temp = round1(occupant.temp + gain);
    occupant.slot = oldSlot;
    pushLog(state, '换架', `${mold.name} 与 ${occupant.name} 交换架位，各升温 ${gain}°C`);
  } else {
    pushLog(state, '换架', `${mold.name} 移至${targetSlot === 'bench' ? '操作台' : state.slots.find((s) => s.id === targetSlot).name}`);
  }
}

function openCabinet(state) {
  if (state.cabinet.openingsLeft <= 0) throw new Error('开柜测温的机会已经用完');
  state.cabinet.openingsLeft -= 1;
  advance(state, 0.5);
  const snapshot = {
    t: state.time,
    slots: state.slots.map((s) => ({ id: s.id, name: s.name, temp: s.temp })),
    molds: state.molds.map((m) => ({ id: m.id, name: m.name, temp: m.temp, phase: m.phase })),
  };
  state.cabinet.measured = snapshot;
  for (const order of state.orders) order.backMeasured = snapshot;
  const neighbor = state.molds.find((m) => m.slot === 'door');
  if (neighbor) {
    const gain = state.cabinet.neighborWarmGain ?? 5;
    neighbor.temp = round1(neighbor.temp + gain);
    pushLog(state, '开柜', `实测温度已抄到订单背面；靠门位的 ${neighbor.name} 受邻模升温影响 +${gain}°C`);
  } else {
    pushLog(state, '开柜', '实测温度已抄到订单背面');
  }
}

function cutMold(state, { moldId }) {
  const mold = getMold(state, moldId);
  if (mold.phase !== 'ready') throw new Error('冻芯尚未成型，现在切开只会得到一摊半成品');
  const juice = juiceLayer(mold);
  const total = juice.petals;
  const intact = clamp(Math.round((total * juice.integrity) / 100), 0, total);
  mold.cutResult = {
    pattern: juice.pattern,
    patternName: juice.patternName,
    total,
    intact,
    integrityAtCut: round1(juice.integrity),
    deepCrack: juice.deepCrack,
    lot: juice.lot,
  };
  mold.phase = 'cut';
  pushLog(state, '切开', `${mold.name} 切出${juice.patternName}花纹：${intact}/${total} 片花瓣完整`);
}

function serveOrder(state, { orderId }) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('找不到这张订单');
  if (order.result) throw new Error('这张订单已经上桌');
  const mold = getMold(state, order.moldId);
  if (mold.phase !== 'cut') throw new Error('厨师还没有切开实际成品，不能上桌');
  const cut = mold.cutResult;
  const late = Math.max(0, round1(state.time - order.dueAt));
  const timeScore = order.kind === 'bell'
    ? clamp(100 - late * 15, 0, 100)
    : clamp(late === 0 ? 100 : 100 - late * 8, 0, 100);
  const patternScore = round1((cut.intact / cut.total) * 100);
  const score = Math.round(timeScore * order.timeWeight + patternScore * (1 - order.timeWeight));
  const onTime = state.time <= order.dueAt;
  const petalsOk = cut.intact >= order.minIntactPetals;
  const accepted = onTime && petalsOk;
  const reasons = [];
  if (!onTime) reasons.push(`迟了 ${late} 分钟`);
  if (!petalsOk) reasons.push(`完整花瓣 ${cut.intact}/${cut.total}，不足 ${order.minIntactPetals}`);
  order.result = {
    servedAt: state.time, accepted, score,
    timeScore: round1(timeScore), patternScore,
    reason: accepted ? '验收通过' : reasons.join('；'),
    cut: { ...cut },
  };
  mold.served = state.time;
  mold.phase = 'served';
  pushLog(state, '上桌', `${order.title} 于第 ${state.time} 分钟上桌，${accepted ? '验收通过' : '被退回：' + reasons.join('，')}`);
  finalize(state);
}

function finalize(state) {
  if (state.orders.every((o) => o.result)) {
    state.finished = true;
    state.verdict = state.orders.every((o) => o.result.accepted) ? 'pass' : 'fail';
    pushLog(state, '结算', state.verdict === 'pass' ? '两批冰模全部验收通过' : '存在被退回的订单，本桌验收未通过');
  }
}

export function dispatch(state, type, payload = {}) {
  if (state.finished) throw new Error('本桌已结算，请重新开局');
  const next = structuredClone(state);
  switch (type) {
    case 'pour_juice': pourJuice(next, payload); break;
    case 'pour_filling': pourFilling(next, payload); break;
    case 'swap': swapRack(next, payload); break;
    case 'open_cabinet': openCabinet(next); break;
    case 'cut': cutMold(next, payload); break;
    case 'serve': serveOrder(next, payload); break;
    case 'wait': advance(next, Math.min(30, Number(payload.minutes) || 0)); break;
    default: throw new Error(`未知操作：${type}`);
  }
  return next;
}

export const PHASE_LABELS = {
  empty: '空模',
  prefreezing: '果汁预冻中',
  prefrozen: '暗层已预冻',
  refreezing: '灌馅复冻中',
  ready: '冻芯成型',
  cut: '已切开',
  served: '已上桌',
};

export { juiceLayer, fillingLayer };
