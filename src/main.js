/* ============================================================
 * Hoop Havoc: Court Kings — 启动入口（ES Module）
 * 顺序：多语言 → 存档 → 域名锁 → SDK → 音频 → 资源 → UI → 主循环
 * ============================================================ */
import { i18n } from './core/i18n.js';
import { store } from './core/storage.js';
import { initDomainGuard } from './core/domain-guard.js';
import { analytics } from './core/analytics.js';
import { audio } from './core/audio.js';
import { ads } from './core/ads.js';
import { loadAssets, img, assetUrl } from './art/assets.js';
import { game, input } from './game/engine.js';
import { ui } from './ui/ui.js';
import { sdk } from './sdk/sdk.js';
import { $ } from './core/utils.js';

const CFG = window.HH_CONFIG;
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false });
canvas.width = CFG.designWidth;
canvas.height = CFG.designHeight;

/* ---------------------------------------------------------- 舞台等比缩放（固定横屏） */
function resize() {
  const stage = $('stage');
  const s = Math.min(window.innerWidth / CFG.designWidth, window.innerHeight / CFG.designHeight);
  stage.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
  document.body.style.background = CFG.background;
}
window.addEventListener('resize', resize);
resize();

/* ---------------------------------------------------------- 启动 */
async function boot() {
  i18n.init();
  store.load();

  /* 域名授权：非法域名显示倒计时遮罩并停止初始化 */
  const allowed = initDomainGuard();
  if (!allowed) return;

  audio.init();
  ui.init(canvas);
  input.attach();
  ui.startSplash();

  /* 平台 SDK 与资源并行加载：SDK 超时不阻塞开屏与游戏可玩 */
  sdk.boot().catch((e) => { console.warn('[HH] sdk fallback', e); });
  await loadAssets((p) => ui.setProgress(p * 0.98));

  /* 开屏动画用的篮球贴图 */
  window.__HH_BALL_IMG = img('ball');
  const fav = $('favicon-link');
  if (fav) fav.href = assetUrl('assets/images/favicon.png');

  ui.setProgress(1);
  ui.finishSplash();
  analytics.load({ assets: 'ready' });
  ads.init();

  /* 首次交互解锁浏览器音频 */
  const unlock = () => { audio.unlock(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.isPlaying() && !game.paused) {
      game.pause();
      ui.openModal('pause');
    }
  });

  /* 暴露给验收脚本 / 调试 */
  window.__HH = { game, ui, sdk, store, input, i18n, audio, analytics, ads, img };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ui.update(dt);
    game.update(dt);
    game.render(ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error('[HH] boot failed', e);
  const s = $('splash');
  if (s) s.innerHTML = '<div class="boot-error">LOADING FAILED<br><small>' +
    String(e && e.message || e) + '</small></div>';
});
