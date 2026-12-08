// 极简 DOM 垫片：仅用于在 Node 中跑通界面渲染冒烟测试，捕获模块导入/顶层渲染错误
class El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attributes = {};
    this.style = {};
    this._listeners = {};
    this._html = '';
    this.className = '';
    this.textContent = '';
    this.draggable = false;
    this.hidden = false;
    this.value = '';
    this.dataset = {};
  }
  set innerHTML(v) { this._html = v; this.children = []; }
  get innerHTML() { return this._html; }
  get classList() {
    const self = this;
    return {
      add: (...c) => { self.className = [...new Set(self.className.split(/\s+/).concat(c).filter(Boolean))].join(' '); },
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => !c.includes(x)).join(' '); },
      toggle: (c, on) => { on ? this.add(c) : this.remove(c); },
    };
  }
  appendChild(c) { this.children.push(c); return c; }
  remove() {}
  addEventListener() {}
  querySelector(sel) {
    if (!this._selCache) this._selCache = new Map();
    if (!this._selCache.has(sel)) this._selCache.set(sel, new El('div'));
    return this._selCache.get(sel);
  }
  querySelectorAll() { return []; }
}

const idCache = new Map();
global.document = {
  createElement: (t) => new El(t),
  querySelector(sel) {
    if (sel.startsWith('#')) {
      const id = sel.slice(1);
      if (!idCache.has(id)) idCache.set(id, new El('div'));
      return idCache.get(id);
    }
    return null;
  },
  querySelectorAll: () => [],
};
global.window = { addEventListener: () => {} };
global.location = { hash: '#/backpack' };
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

const root = new El('main');
const { renderBackpack } = await import('../js/screens/backpack.js');
const { renderPreview } = await import('../js/screens/preview.js');
const { renderOpening } = await import('../js/screens/opening.js');
const { renderWorkshop } = await import('../js/screens/workshop.js');

renderBackpack(root);
console.log('backpack rendered, child nodes:', root.children.length);
renderPreview(root);
console.log('preview rendered');
renderWorkshop(root);
console.log('workshop rendered');
renderOpening(root);
console.log('opening editor rendered');

// 关闭辅助提示 + 开启材料追查后，工坊仍应可渲染
global.localStorage.setItem('yucheng.settings.v1', JSON.stringify({ hints: false, traceAllowed: true }));
renderWorkshop(root);
renderPreview(root);
console.log('hints-off + trace-on rendered');

// 工坊整局流程（引擎层）冒烟
const { createGame, dispatch } = await import('../js/engine.js');
let s = createGame();
const flow = [
  ['pour_juice', { moldId: 'mold-a', lot: 'J-07' }],
  ['wait', { minutes: 2.5 }],
  ['pour_filling', { moldId: 'mold-a', lot: 'F-11' }],
  ['wait', { minutes: 4 }],
  ['cut', { moldId: 'mold-a' }],
  ['serve', { orderId: 'order-a' }],
  ['pour_juice', { moldId: 'mold-b', lot: 'J-12' }],
  ['wait', { minutes: 3.5 }],
  ['pour_filling', { moldId: 'mold-b', lot: 'F-11' }],
  ['wait', { minutes: 4 }],
  ['cut', { moldId: 'mold-b' }],
  ['serve', { orderId: 'order-b' }],
];
for (const [t, p] of flow) s = dispatch(s, t, p);
if (!s.finished || s.verdict !== 'pass') throw new Error('整局流程未达成 pass');
console.log('full engine flow finished, verdict:', s.verdict);
console.log('SMOKE_OK');
