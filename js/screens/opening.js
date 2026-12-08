import { $, el, toast, hint } from '../ui-common.js';
import { validateOpening } from '../engine.js';
import { loadOpening, saveOpening, resetOpening } from '../storage.js';

export function renderOpening(root) {
  const settings = loadSettingsSafe();
  const current = loadOpening();
  root.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <h2>开场样本（可编辑）</h2>
        <div class="head-actions">
          <button class="btn" id="btn-format">格式化</button>
          <button class="btn" id="btn-reset">恢复默认样本</button>
          <button class="btn btn-primary" id="btn-save">保存样本</button>
        </div>
      </header>
      ${hint(settings.hints, '「雨城旅店的早餐冰模」的开场以 JSON 存为可编辑样本：可调整早餐铃、架温、材料批次、订单标准等，保存后工坊按此开局。')}
      <div class="editor-grid">
        <textarea id="opening-editor" class="code-editor" spellcheck="false"></textarea>
        <div class="editor-side">
          <h4>校验结果</h4>
          <div id="editor-msg" class="editor-msg">尚未校验</div>
          <h4>样本要点</h4>
          <ul class="editor-notes">
            <li><code>bellAt / hardTimeout</code>：早餐铃与打烊时刻（分钟）</li>
            <li><code>slots[].baseTemp</code>：两只冰模共用冷台的各架位基础温度</li>
            <li><code>cabinet.openingsLeft</code>：开柜测温次数；<code>neighborWarmGain</code> 是开柜对靠门邻模的升温</li>
            <li><code>materials</code>：果汁批次（花瓣数）与热馅批次（入模温度）</li>
            <li><code>orders[].minIntactPetals</code>：验收要求的最少完整花瓣</li>
          </ul>
        </div>
      </div>
    </section>`;

  const ta = $('#opening-editor', root);
  const msg = $('#editor-msg', root);
  ta.value = JSON.stringify(current, null, 2);

  function validate(showOk = true) {
    try {
      const parsed = JSON.parse(ta.value);
      validateOpening(parsed);
      msg.className = 'editor-msg ok';
      msg.textContent = '样本合法，可保存并用于开局';
      return parsed;
    } catch (err) {
      msg.className = 'editor-msg bad';
      msg.textContent = err.message;
      if (showOk) toast(`样本有误：${err.message}`, 'error');
      return null;
    }
  }

  ta.addEventListener('input', () => validate(false));
  $('#btn-format', root).addEventListener('click', () => {
    const parsed = validate(false);
    if (parsed) { ta.value = JSON.stringify(parsed, null, 2); toast('已格式化'); }
  });
  $('#btn-save', root).addEventListener('click', () => {
    const parsed = validate();
    if (!parsed) return;
    saveOpening(parsed);
    toast('开场样本已保存，工坊将按此开局');
    location.hash = '#/preview';
  });
  $('#btn-reset', root).addEventListener('click', () => {
    const fresh = resetOpening();
    ta.value = JSON.stringify(fresh, null, 2);
    validate();
    toast('已恢复默认开场样本（尚未保存，点保存生效）');
  });
  validate(false);
}

function loadSettingsSafe() {
  try { return JSON.parse(localStorage.getItem('yucheng.settings.v1') || '{}'); }
  catch { return { hints: true }; }
}
