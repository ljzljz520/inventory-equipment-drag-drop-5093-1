import { DEFAULT_OPENING } from './engine.js';

const KEYS = {
  settings: 'yucheng.settings.v1',
  backpack: 'yucheng.backpack.v1',
  opening: 'yucheng.opening.v1',
};

export const DEFAULT_SETTINGS = {
  hints: true,
  traceAllowed: false,
};

export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEYS.settings) || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(s) {
  localStorage.setItem(KEYS.settings, JSON.stringify(s));
}

export const DEFAULT_BACKPACK = {
  items: [
    { uid: 'itm-1', name: '雨城旅店的早餐冰模', kind: 'ice-mold', icon: 'ice', desc: '两只冰模共用一座冷台的早餐工坊试玩', trial: 'workshop' },
    { uid: 'itm-2', name: '铜柄主厨刀', kind: 'tool', icon: 'knife', desc: '切开冻芯、检验花瓣的主厨刀' },
    { uid: 'itm-3', name: '订单背夹', kind: 'tool', icon: 'clip', desc: '实测温度只能抄一次的订单背夹' },
    { uid: 'itm-4', name: '绒线围巾', kind: 'gear', icon: 'scarf', desc: '雨城清晨的旧围巾' },
    { uid: 'itm-5', name: '保温提盒', kind: 'gear', icon: 'box', desc: '赶在早餐铃前送到的提盒' },
  ],
  slots: { hand: null, accessory: null, wear: null },
};

export function loadBackpack() {
  try {
    const raw = localStorage.getItem(KEYS.backpack);
    if (!raw) return structuredClone(DEFAULT_BACKPACK);
    const data = JSON.parse(raw);
    return { items: data.items ?? structuredClone(DEFAULT_BACKPACK).items, slots: { ...DEFAULT_BACKPACK.slots, ...(data.slots || {}) } };
  } catch { return structuredClone(DEFAULT_BACKPACK); }
}

export function saveBackpack(b) {
  localStorage.setItem(KEYS.backpack, JSON.stringify(b));
}

export function loadOpening() {
  try {
    const raw = localStorage.getItem(KEYS.opening);
    if (!raw) return structuredClone(DEFAULT_OPENING);
    return { ...structuredClone(DEFAULT_OPENING), ...JSON.parse(raw) };
  } catch { return structuredClone(DEFAULT_OPENING); }
}

export function saveOpening(o) {
  localStorage.setItem(KEYS.opening, JSON.stringify(o));
}

export function resetOpening() {
  localStorage.removeItem(KEYS.opening);
  return structuredClone(DEFAULT_OPENING);
}
