import { $, el, esc, icon, toast, dnd, setDraggable, hint } from '../ui-common.js';
import { loadBackpack, saveBackpack, loadSettings, saveSettings } from '../storage.js';

const SLOT_META = {
  hand: { name: '手持位', accept: 'tool', icon: 'knife' },
  accessory: { name: '配饰位', accept: 'ice-mold', icon: 'ice' },
  wear: { name: '穿戴位', accept: 'gear', icon: 'scarf' },
};

export function renderBackpack(root) {
  let bag = loadBackpack();
  const settings = loadSettings();

  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <h2>背包装备拖放</h2>
        <div class="head-actions">
          <label class="switch"><input type="checkbox" id="opt-hints" ${settings.hints ? 'checked' : ''}><span>辅助提示</span></label>
          <label class="switch"><input type="checkbox" id="opt-trace" ${settings.traceAllowed ? 'checked' : ''}><span>允许追查材料去向</span></label>
        </div>
      </header>
      ${hint(settings.hints, '把背包里的装备拖到下方三个装备位；带「试玩」角标的冰模也可以拖进试映台入口。')}
      <div class="bp-layout">
        <div class="bp-inventory" id="bp-inventory"></div>
        <div class="bp-side">
          <div class="equip-rack" id="equip-rack"></div>
          <div class="trial-entry" id="trial-entry">
            <div class="trial-title">游戏界面试映台</div>
            <div class="trial-sub">把「雨城旅店的早餐冰模」拖到这里，进入早餐工坊试玩</div>
          </div>
        </div>
      </div>
    </section>`;

  const inv = $('#bp-inventory', root);
  const rack = $('#equip-rack', root);
  const trial = $('#trial-entry', root);

  function persist() { saveBackpack(bag); }

  function renderInventory() {
    inv.innerHTML = '<h3 class="col-title">背包物品</h3>';
    for (const item of bag.items) {
      const card = el('div', 'item-card', `
        <div class="item-icon">${icon(item.icon)}</div>
        <div class="item-body">
          <div class="item-name">${esc(item.name)}${item.trial ? '<span class="corner">试玩</span>' : ''}</div>
          <div class="item-desc">${esc(item.desc)}</div>
        </div>`);
      setDraggable(card, { from: 'inventory', uid: item.uid });
      inv.appendChild(card);
    }
  }

  function renderRack() {
    rack.innerHTML = '<h3 class="col-title">装备位</h3>';
    for (const [slotId, meta] of Object.entries(SLOT_META)) {
      const equippedUid = bag.slots[slotId];
      const item = bag.items.find((i) => i.uid === equippedUid);
      const zone = el('div', 'equip-slot', `
        <div class="slot-label">${esc(meta.name)}<small>仅接受${meta.accept === 'ice-mold' ? '冰模/配饰' : meta.accept === 'tool' ? '工具' : '穿戴'}</small></div>
        <div class="slot-body ${item ? '' : 'slot-empty'}">
          ${item ? `<div class="item-icon">${icon(item.icon)}</div><div class="item-name">${esc(item.name)}</div>` : '拖拽装备到此处'}
        </div>`);
      dnd(zone, {
        onDrop: (data) => {
          if (data.from !== 'inventory') { toast('只能从背包拖入装备', 'error'); return; }
          const candidate = bag.items.find((i) => i.uid === data.uid);
          if (!candidate) return;
          if (candidate.kind !== meta.accept) {
            if (!settings.hints) { toast('装备与装备位不匹配', 'error'); return; }
            toast(`${meta.name}不接受「${candidate.name}」`, 'error'); return;
          }
          for (const sid of Object.keys(bag.slots)) if (bag.slots[sid] === candidate.uid) bag.slots[sid] = null;
          bag.slots[slotId] = candidate.uid;
          persist(); renderRack();
          toast(`「${candidate.name}」已装备到${meta.name}`);
        },
      });
      zone.addEventListener('dblclick', () => {
        if (bag.slots[slotId]) { bag.slots[slotId] = null; persist(); renderRack(); }
      });
      rack.appendChild(zone);
    }
  }

  dnd(trial, {
    onDrop: (data) => {
      const item = bag.items.find((i) => i.uid === data.uid);
      if (!item) return;
      if (item.trial !== 'workshop') { toast('只有「雨城旅店的早餐冰模」能进入试映台', 'error'); return; }
      location.hash = '#/preview';
    },
  });

  $('#opt-hints', root).addEventListener('change', (e) => {
    const s = loadSettings(); s.hints = e.target.checked; saveSettings(s);
    toast(e.target.checked ? '辅助提示已开启' : '辅助提示已关闭，可从游戏界面试映台检验');
    renderBackpack(root);
  });
  $('#opt-trace', root).addEventListener('change', (e) => {
    const s = loadSettings(); s.traceAllowed = e.target.checked; saveSettings(s);
    toast(e.target.checked ? '已允许追查冰模用过哪份材料' : '材料追查已关闭');
  });

  renderInventory();
  renderRack();
}
