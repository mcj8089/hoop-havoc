/* ============================================================
 * 域名授权（独立封装，不依赖 SDK 是否加载成功）
 * 白名单：localhost / 127.0.0.1 / ::1 / pipygames.com / www.pipygames.com
 * 其它域名：页面加载完成后等 3 秒自动跳转，并显示倒计时遮罩
 * file:// 双击 single.html 调试放行（由配置 allowFileProtocol 控制）
 * ============================================================ */
import { i18n } from './i18n.js';
import { analytics } from './analytics.js';

function hostAllowed(host, list) {
  const h = String(host || '').toLowerCase().replace(/:\d+$/, '');
  return list.some((rule) => {
    const r = String(rule).toLowerCase();
    if (r.startsWith('*.')) return h.endsWith(r.slice(1));
    return h === r || h.endsWith('.' + r);
  });
}

export function initDomainGuard() {
  const cfg = window.HH_DOMAINS || {};
  if (cfg.enabled === false) return true;

  const params = new URLSearchParams(location.search);
  const debugHost = cfg.debugHostParam ? params.get(cfg.debugHostParam) : null;
  const proto = location.protocol;
  const isFile = proto === 'file:';
  const host = debugHost || location.hostname || '';

  if (isFile && cfg.allowFileProtocol !== false) return true;

  const ok = hostAllowed(host, cfg.whitelist || []);
  if (ok) return true;

  analytics.custom('domain_blocked', { host });

  /* 倒计时遮罩：与游戏风格一致的金属质感面板 */
  const overlay = document.createElement('div');
  overlay.id = 'domain-overlay';
  overlay.innerHTML =
    '<div class="domain-card">' +
    '  <div class="domain-crest"></div>' +
    '  <h2>' + i18n.t('domainTitle') + '</h2>' +
    '  <p>' + i18n.t('domainMsg') + ' <b id="domain-count">3</b> ' + i18n.t('domainUnit') + '</p>' +
    '  <button id="domain-go" class="btn btn-primary btn-lg">' + i18n.t('domainBtn') + '</button>' +
    '  <div class="domain-brand">pipygames.com</div>' +
    '</div>';
  document.body.appendChild(overlay);
  document.documentElement.classList.add('domain-locked');

  const left = Math.ceil((cfg.redirectDelay || 3000) / 1000);
  const counter = overlay.querySelector('#domain-count');
  counter.textContent = String(left);
  const tick = setInterval(() => {
    const n = Number(counter.textContent) - 1;
    counter.textContent = String(Math.max(0, n));
    if (n <= 0) clearInterval(tick);
  }, 1000);

  const go = () => { window.location.href = cfg.redirectUrl || 'https://pipygames.com'; };
  overlay.querySelector('#domain-go').addEventListener('click', go);
  /* 加载完成后开始计时 */
  window.setTimeout(go, cfg.redirectDelay || 3000);
  return false;
}
