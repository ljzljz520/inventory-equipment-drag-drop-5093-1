import { $, $$, el, esc, icon, toast, dnd, setDraggable, hint, petalSvg, phaseBadge } from '../ui-common.js';
import { createGame, dispatch, PHASE_LABELS, juiceLayer } from '../engine.js';
import { loadSettings, loadOpening } from '../storage.js';

let state = null;

export function renderWorkshop(root) {
  const settings = loadSettings();
  const opening = loadOpening();
  if (!state || state._openingSig !== JSON.stringify(opening)) {
    try { state = createGame(opening); state._openingSig = JSON.stringify(opening); }
    catch (err) { toast(`开场样本无法开局：${err.message}`, 'error'); location.hash = '#/opening'; return; }
  }
  draw(root, settings);
}

function draw(root, settings) {
  const s = state;
  root.innerHTML = `
    <section class="panel workshop">
      <header class="panel-head">
        <h2>${esc(s.scenarioName)} · 早餐工坊</h2>
        <div class="head-actions">
          <span class="clock">第 <b>${s.time}</b> 分钟 / 铃 ${s.bellAt} · 打烊 ${s.hardTimeout}</span>
          <button class="btn" id="btn-restart">重新开局</button>
        </div>
      </header>
      ${hint(settings.hints, '把果汁/馅料卡片拖到冰模上完成倒模与灌馅；冰模之间或与操作台之间可拖动换架。')}
      <div class="ws-grid">
        <div class="ws-left">
          <h3 class="col-title">冷台（两只冰模共用）</h3>
          <div class="cold-table" id="cold-table"></div>
          <div class="bench" id="bench">
            <h4>操作台（室温，换架暂存）</h4>
          </div>
          <h3 class="col-title">材料架（拖到冰模上使用）</h3>
          <div class="material-rack" id="material-rack"></div>
        </div>
        <aside class="ws-right">
          <div class="sub-panel">
            <h4>订单与验收</h4>
            <div id="order-list"></div>
          </div>
          <div class="sub-panel">
            <h4>开柜测温 <small>剩余 ${s.cabinet.openingsLeft} 次</small></h4>
            ${settings.hints ? hint(true, '开柜耗时 0.5 分钟，并让靠门位的邻模升温；整桌只有一次机会。') : ''}
            <button class="btn btn-warn" id="btn-open" ${s.cabinet.openingsLeft <= 0 ? 'disabled' : ''}>开柜抄录实测温度</button>
            <div id="temp-record"></div>
          </div>
          <div class="sub-panel">
            <h4>时间推进</h4>
            <div class="wait-row">
              ${[0.5, 1, 3].map((m) => `<button class="btn wait-btn" data-min="${m}">等 ${m} 分钟</button>`).join('')}
            </div>
          </div>
          ${settings.traceAllowed ? '<div class="sub-panel" id="trace-panel"><h4>材料追查（已获授权）</h4><div id="trace-list"></div></div>' : ''}
          <div class="sub-panel"><h4>操作流水</h4><ol class="log-list" id="log-list"></ol></div>
        </aside>
      </div>
      <div class="settlement" id="settlement" hidden></div>
    </section>`;

  drawColdTable(root, settings);
  drawMaterials(root);
  drawOrders(root, settings);
  drawTempRecord(root);
  drawLog(root);
  if (settings.traceAllowed) drawTrace(root);
  drawSettlement(root);

  $('#btn-restart', root).addEventListener('click', () => { state = createGame(loadOpening()); state._openingSig = JSON.stringify(loadOpening()); draw(root, settings); });
  $('#btn-open', root).addEventListener('click', () => act(root, 'open_cabinet', {}));
  $$('.wait-btn', root).forEach((b) => b.addEventListener('click', () => act(root, 'wait', { minutes: Number(b.dataset.min) })));
}

function act(root, type, payload) {
  const settings = loadSettings();
  try {
    state = dispatch(state, type, payload);
    draw(root, settings);
  } catch (err) { toast(err.message, 'error'); }
}

function drawColdTable(root, settings) {
  const table = $('#cold-table', root);
  table.innerHTML = '';
  for (const slot of state.slots) {
    const mold = state.molds.find((m) => m.slot === slot.id);
    const zone = el('div', 'slot-zone', `
      <div class="slot-head">${esc(slot.name)}<span class="slot-temp">架温 ${slot.temp}°C</span></div>
      <div class="slot-mold"></div>`);
    const body = $('.slot-mold', zone);
    if (mold) body.appendChild(moldCard(mold, root, settings));
    else body.innerHTML = '<div class="slot-empty wide">空架位（可把冰模换到这里）</div>';
    dnd(zone, {
      onDrop: (data) => {
        if (data.kind === 'mold') act(root, 'swap', { moldId: data.id, targetSlot: slot.id });
        else toast('材料请直接拖到冰模上', 'error');
      },
    });
    table.appendChild(zone);
  }
  const bench = $('#bench', root);
  dnd(bench, {
    onDrop: (data) => {
      if (data.kind === 'mold') act(root, 'swap', { moldId: data.id, targetSlot: 'bench' });
      else toast('材料请直接拖到冰模上', 'error');
    },
  });
  const benchMold = state.molds.find((m) => m.slot === 'bench');
  if (benchMold) bench.appendChild(moldCard(benchMold, root, settings));
  else bench.appendChild(el('div', 'slot-empty wide bench-note', '把冰模拖到这里暂存（室温融化更快）'));
}

function moldCard(mold, root, settings) {
  const juice = juiceLayer(mold);
  const order = state.orders.find((o) => o.moldId === mold.id);
  const card = el('div', `mold-card phase-${mold.phase}`);
  card.dataset.mold = mold.id;
  const fill = [...mold.layers].reverse().find((l) => l.kind === 'filling');
  const tempWarn = settings.hints && mold.temp > state.softeningPoint && mold.phase !== 'served' && mold.phase !== 'empty';
  card.innerHTML = `
    <div class="mold-head"><b>${esc(mold.name)}</b>${phaseBadge(PHASE_LABELS[mold.phase])}
      ${order ? `<span class="tag tag-${order.kind}">${order.kind === 'bell' ? '赶铃' : '看图案'}</span>` : ''}</div>
    <div class="mold-temp ${tempWarn ? 'temp-danger' : ''}">冰模温度 ${mold.temp}°C${tempWarn ? ' ⚠ 高于软化点' : ''}</div>
    <div class="mold-layers">
      ${mold.layers.map((l) => `<div class="layer layer-${l.kind}">
        ${l.kind === 'juice' ? icon('flask') : icon('box')}
        ${esc(l.name)}<small>${esc(l.lot)}${l.kind === 'juice' && l.frozen ? ` · 完整度 ${Math.round(l.integrity)}%${l.deepCrack ? ' · 深裂' : ''}` : ''}${l.kind === 'filling' ? ` · ${l.heat}°C` : ''}</small></div>`).join('') || '<div class="layer layer-empty">空模，等待倒入果汁</div>'}
    </div>
    ${mold.phase === 'prefreezing' || mold.phase === 'refreezing'
      ? `<div class="freeze-bar"><i style="width:${Math.min(100, (mold.freezeProgress / mold.freezeNeeded) * 100)}%"></i></div>
         <small>冻结进度 ${Math.round((mold.freezeProgress / mold.freezeNeeded) * 100)}%${settings.hints ? `（需 ≤ ${state.freezeThreshold}°C，当前 ${mold.temp}°C）` : ''}</small>` : ''}
    ${mold.lastShock != null && settings.hints ? `<small class="shock">上次灌馅热冲击 ${mold.lastShock}${mold.lastShock > 55 ? '，暗层已深裂' : ''}</small>` : ''}
    ${mold.cutResult ? `<div class="cut-preview">${petalSvg(mold.cutResult.pattern, mold.cutResult.total, mold.cutResult.intact, 72)}</div>` : ''}
    <div class="mold-actions"></div>`;

  setDraggable(card, { kind: 'mold', id: mold.id });
  const actions = $('.mold-actions', card);
  if (mold.phase === 'ready') {
    const cutBtn = el('button', 'btn btn-primary', '厨师切开实际成品');
    cutBtn.addEventListener('click', () => act(root, 'cut', { moldId: mold.id }));
    actions.appendChild(cutBtn);
  }
  if (mold.phase === 'cut') {
    const serveBtn = el('button', 'btn btn-go', `上桌（${esc(order.title)}）`);
    serveBtn.addEventListener('click', () => act(root, 'serve', { orderId: order.id }));
    actions.appendChild(serveBtn);
  }
  if (mold.phase === 'served') card.classList.add('done');
  return card;
}

function drawMaterials(root) {
  const rack = $('#material-rack', root);
  rack.innerHTML = '';
  for (const j of state.materials.juices) {
    const c = el('div', 'mat-card mat-juice', `<div class="mat-ic">${icon('flask')}</div><b>${esc(j.name)}</b><small>${esc(j.lot)} · ${esc(j.patternName)}${j.petals}瓣 · 预冻留花</small>`);
    setDraggable(c, { kind: 'material', type: 'juice', lot: j.lot });
    rack.appendChild(c);
  }
  for (const f of state.materials.fillings) {
    const c = el('div', 'mat-card mat-filling', `<div class="mat-ic">${icon('box')}</div><b>${esc(f.name)}</b><small>${esc(f.lot)} · 入模 ${f.heat}°C</small>`);
    rack.appendChild(c);
    setDraggable(c, { kind: 'material', type: 'filling', lot: f.lot });
  }
  // 材料落到冰模：倒果汁 / 灌热馅
  $$('.mold-card', root).forEach((card) => {
    dnd(card, {
      onDrop: (data) => {
        if (data.kind !== 'material') return;
        const moldId = card.dataset.mold;
        if (data.type === 'juice') act(root, 'pour_juice', { moldId, lot: data.lot });
        else act(root, 'pour_filling', { moldId, lot: data.lot });
      },
    });
  });
}

function drawOrders(root, settings) {
  const box = $('#order-list', root);
  box.innerHTML = '';
  for (const o of state.orders) {
    const node = el('div', `order-card ${o.result ? (o.result.accepted ? 'ok' : 'bad') : ''}`);
    node.innerHTML = `
      <div class="order-title">${esc(o.title)} <span class="tag tag-${o.kind}">${o.kind === 'bell' ? '按上桌时刻' : '按切面花瓣'}</span></div>
      <small>截止第 ${o.dueAt} 分钟 · 验收需 ≥ ${o.minIntactPetals} 片完整花瓣</small>
      ${settings.hints ? hint(true, o.kind === 'bell' ? '迟到每分钟扣 15 分，时间权重 70%' : `完整花瓣不足 ${o.minIntactPetals} 会被退回`) : ''}
      <div class="order-result"></div>`;
    if (o.result) {
      $('.order-result', node).innerHTML = o.result.accepted
        ? `<div class="pass">验收通过 · ${o.result.score} 分（时刻 ${o.result.timeScore} / 图案 ${o.result.patternScore}）· 第 ${o.result.servedAt} 分钟上桌</div>`
        : `<div class="fail">退回：${esc(o.result.reason)}</div>`;
    }
    box.appendChild(node);
  }
}

function drawTempRecord(root) {
  const box = $('#temp-record', root);
  const rec = state.cabinet.measured;
  if (!rec) { box.innerHTML = '<small class="muted">尚未开柜，订单背面没有实测温度。</small>'; return; }
  box.innerHTML = `<div class="temp-slip">订单背面抄录 · 第 ${rec.t} 分钟
    <table>${rec.molds.map((m) => `<tr><td>${esc(m.name)}</td><td>${m.temp}°C</td><td>${esc(PHASE_LABELS[m.phase])}</td></tr>`).join('')}</table></div>`;
}

function drawLog(root) {
  const list = $('#log-list', root);
  list.innerHTML = state.log.slice(-12).reverse().map((l) => `<li><span class="log-t">${l.t}</span> ${esc(l.action)} · ${esc(l.detail)}</li>`).join('');
}

function drawTrace(root) {
  const box = $('#trace-list', root);
  box.innerHTML = state.molds.map((m) => `
    <div class="trace-mold"><b>${esc(m.name)}</b>
      ${m.trace.length ? `<ul>${m.trace.map((t) => `<li>第 ${t.t} 分钟 ${esc(t.action)}：${esc(t.lot)} ${esc(t.name)}${t.shock != null ? `（热冲击 ${t.shock}）` : ''}</li>`).join('')}</ul>` : '<small class="muted">还没有使用任何材料</small>'}
    </div>`).join('');
}

function drawSettlement(root) {
  const box = $('#settlement', root);
  if (!state.finished) { box.hidden = true; return; }
  box.hidden = false;
  const total = state.orders.reduce((a, o) => a + (o.result?.score ?? 0), 0);
  box.innerHTML = `
    <h3>${state.verdict === 'pass' ? '本桌验收通过' : '本桌验收未通过'} · 总分 ${total}</h3>
    <div class="settle-grid">
      ${state.orders.map((o) => {
        const r = o.result;
        return `<div class="settle-card ${r.accepted ? 'ok' : 'bad'}">
          <b>${esc(o.title)}</b>
          ${r.cut ? petalSvg(r.cut.pattern, r.cut.total, r.cut.intact, 80) : ''}
          <div>${r.accepted ? '通过' : '退回'}：${esc(r.reason)}</div>
          <small>上桌时刻 ${r.servedAt ?? '—'}（时刻分 ${r.timeScore}）· 图案分 ${r.patternScore} · 合计 ${r.score}</small>
        </div>`;
      }).join('')}
    </div>
    <div class="settle-actions">
      <button class="btn btn-primary" id="btn-again">再开一桌</button>
      <button class="btn" id="btn-back-preview">回试映台</button>
    </div>`;
  $('#btn-again', box).addEventListener('click', () => { state = createGame(loadOpening()); state._openingSig = JSON.stringify(loadOpening()); draw(root, loadSettings()); });
  $('#btn-back-preview', box).addEventListener('click', () => { location.hash = '#/preview'; });
}
