import { $, el, esc, icon, toast, hint, petalSvg } from '../ui-common.js';
import { loadSettings, loadOpening } from '../storage.js';
import { validateOpening } from '../engine.js';

export function renderPreview(root) {
  const settings = loadSettings();
  const opening = loadOpening();

  root.innerHTML = `
    <section class="panel preview-panel">
      <header class="panel-head">
        <h2>游戏界面试映台</h2>
        <div class="head-actions">
          <button class="btn" id="btn-edit-opening">编辑开场样本</button>
          <button class="btn btn-primary" id="btn-enter-workshop">进入早餐工坊</button>
        </div>
      </header>
      ${settings.hints ? '' : '<div class="muted-banner">辅助提示已关闭：工坊内不再显示温度警戒线、成功率与操作建议，按真实手感验收。</div>'}
      <div class="preview-grid">
        <div class="preview-poster">
          <div class="poster-icon">${icon('ice')}</div>
          <h3>${esc(opening.scenarioName)}</h3>
          <p>两只冰模共用一座冷台。预冻果汁会留住花纹，换入热馅后，先冻好的暗层却可能被热冲击开裂。</p>
          <p>一批要赶在早餐铃（第 ${opening.bellAt} 分钟）前送到；另一批在意客人切开时的花瓣图案。订单背面的实测温度只有一次开柜机会，而开柜会让靠门的邻模升温。</p>
        </div>
        <div class="preview-facts">
          <h4>本桌规则</h4>
          <ul>
            <li>早餐铃：第 <b>${opening.bellAt}</b> 分钟；打烊：第 <b>${opening.hardTimeout}</b> 分钟</li>
            <li>冷台架位：${opening.slots.map((s) => `${esc(s.name)} ${s.baseTemp}°C`).join('、')}</li>
            <li>开柜测温机会：<b>${opening.cabinet.openingsLeft}</b> 次，开柜令靠门位邻模 +${opening.cabinet.neighborWarmGain}°C</li>
            <li>果汁预冻需 ${opening.juiceFreezeMinutes} 分钟、低于 ${opening.freezeThreshold}°C；高于 ${opening.softeningPoint}°C 花纹开始融化</li>
          </ul>
          <h4>订单</h4>
          <div id="preview-orders"></div>
          <h4>材料批次</h4>
          <div class="mats">
            ${opening.materials.juices.map((j) => `<span class="mat-chip juice">${esc(j.lot)} ${esc(j.name)} · ${esc(j.patternName)}${j.petals}瓣</span>`).join('')}
            ${opening.materials.fillings.map((f) => `<span class="mat-chip filling">${esc(f.lot)} ${esc(f.name)} · ${f.heat}°C</span>`).join('')}
          </div>
        </div>
      </div>
      <div class="preview-samples" id="preview-samples">
        ${petalSvg('peony', 6, 6, 84)}
        ${petalSvg('fern', 5, 3, 84)}
        <div class="sample-caption">左：完整牡丹 6/6；右：蕨叶开裂仅剩 3/5</div>
      </div>
    </section>`;

  const orderBox = $('#preview-orders', root);
  for (const o of opening.orders) {
    const mold = opening.molds.find((m) => m.id === o.moldId);
    orderBox.appendChild(el('div', 'order-mini', `
      <b>${esc(o.title)}</b>（${esc(mold.name)}）
      <span class="tag tag-${o.kind}">${o.kind === 'bell' ? '赶时间' : '看图案'}</span>
      <small>截止第 ${o.dueAt} 分钟 · 至少 ${o.minIntactPetals} 片完整花瓣</small>`));
  }

  $('#btn-enter-workshop', root).addEventListener('click', () => { location.hash = '#/workshop'; });
  $('#btn-edit-opening', root).addEventListener('click', () => { location.hash = '#/opening'; });

  // 校验当前样本，坏样本时提示
  try { validateOpening(opening); }
  catch (err) { toast(`开场样本有误：${err.message}`, 'error'); }
}
