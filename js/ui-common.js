export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function el(tag, cls = '', html = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== '') node.innerHTML = html;
  return node;
}

export function toast(msg, kind = 'info') {
  const box = $('#toast-stack');
  const t = el('div', `toast toast-${kind}`, msg);
  box.appendChild(t);
  setTimeout(() => { t.classList.add('fade'); setTimeout(() => t.remove(), 400); }, 3200);
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ICONS = {
  ice: '<svg viewBox="0 0 24 24"><path d="M12 2v20M4 6l16 12M20 6L4 18M8.5 3.5l7 17M15.5 3.5l-7 17M2.5 9l3 3-3 3M21.5 9l-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  knife: '<svg viewBox="0 0 24 24"><path d="M3 17c4 0 9-3 12-7 1.5-2 4-5 5-6 .4-.4 1 0 .8.6-.8 3-3 7-6 9.5C11 17.5 7.5 21 5 21c-1.4 0-2-1.5-2-4z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 17l4-4" stroke="currentColor" stroke-width="1.5"/></svg>',
  clip: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="9" y="2.5" width="6" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 10h8M8 13.5h8M8 17h5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  scarf: '<svg viewBox="0 0 24 24"><path d="M4 9c3-3 13-3 16 0M5 9v4c2 2 5 3 7 3s5-1 7-3V9M12 16v3M10 21l2-2 2 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v8l-8 4-8-4V8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4 8l8 4 8-4M12 12v8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  flask: '<svg viewBox="0 0 24 24"><path d="M10 3h4M11 3v5l-5 9a3 3 0 002.7 4.5h6.6A3 3 0 0018 17l-5-9V3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 15h7" stroke="currentColor" stroke-width="1.4"/></svg>',
};

export function icon(name) { return ICONS[name] ?? ICONS.box; }

// 切面花瓣：深色暗层 + 按完整度显示的花瓣
export function petalSvg(pattern, total, intact, size = 96) {
  const cx = 50, cy = 50, r = 30;
  let petals = '';
  for (let i = 0; i < total; i++) {
    const ang = (Math.PI * 2 * i) / total - Math.PI / 2;
    const px = cx + Math.cos(ang) * r * 0.62;
    const py = cy + Math.sin(ang) * r * 0.62;
    const rot = (ang * 180) / Math.PI + 90;
    const ok = i < intact;
    petals += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="11" ry="17"
      transform="rotate(${rot.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)})"
      class="petal ${ok ? 'petal-ok' : 'petal-broken'}"/>`;
  }
  const center = `<circle cx="${cx}" cy="${cy}" r="9" class="petal-core"/>`;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" class="cut-svg pattern-${esc(pattern)}">
    <circle cx="50" cy="50" r="46" class="cut-disc"/>${petals}${center}</svg>`;
}

export function dnd(node, { onDrop, effect = 'move' }) {
  node.addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('text/plain')) { e.preventDefault(); e.dataTransfer.dropEffect = effect; node.classList.add('drop-hover'); }
  });
  node.addEventListener('dragleave', () => node.classList.remove('drop-hover'));
  node.addEventListener('drop', (e) => {
    e.preventDefault();
    node.classList.remove('drop-hover');
    try { onDrop(JSON.parse(e.dataTransfer.getData('text/plain')), e); } catch (err) { toast('拖放数据无法识别', 'error'); }
  });
}

export function setDraggable(node, data) {
  node.draggable = true;
  node.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', JSON.stringify(data));
    e.dataTransfer.effectAllowed = 'move';
    node.classList.add('dragging');
  });
  node.addEventListener('dragend', () => node.classList.remove('dragging'));
}

export function hint(on, text) {
  return on ? `<div class="hint-line">※ ${esc(text)}</div>` : '';
}

export function phaseBadge(label) {
  return `<span class="badge">${esc(label)}</span>`;
}
