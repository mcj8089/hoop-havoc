/* 通用工具（无业务依赖） */
export const $ = (id) => document.getElementById(id);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function show(el) {
  const e = typeof el === 'string' ? $(el) : el;
  if (e) e.classList.remove('hidden');
}
export function hide(el) {
  const e = typeof el === 'string' ? $(el) : el;
  if (e) e.classList.add('hidden');
}
export function toggle(el, force) {
  const e = typeof el === 'string' ? $(el) : el;
  if (!e) return;
  if (force === undefined) e.classList.toggle('hidden');
  else e.classList.toggle('hidden', !force);
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const chance = (p) => Math.random() < p;
export const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
export const fmtTime = (sec) => pad2(Math.max(0, Math.ceil(sec)) / 60 | 0) + ':' + pad2(Math.ceil(sec) % 60);
export const dist = (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
export const isTouch = () => ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

/* 圆角矩形路径（不 beginPath，可追加多个子路径用于 even-odd 环形） */
export function pathRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function formatNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
