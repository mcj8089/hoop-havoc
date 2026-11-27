/* ============================================================
 * 埋点：本地环形缓冲 + 转发平台 SDK
 * 关键时机：load / start / quarter / score / win / fail / revive / ad / share
 * ============================================================ */
const CFG = (window.HH_ADS && window.HH_ADS.analytics) || {};
const KEY = CFG.storageKey || 'hh_events';

let buffer = [];
try { buffer = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { buffer = []; }
if (!Array.isArray(buffer)) buffer = [];

export const analytics = {
  enabled: CFG.enabled !== false,

  _push(name, payload) {
    if (!this.enabled) return;
    const item = { n: name, t: Date.now(), p: payload || {} };
    buffer.push(item);
    if (buffer.length > (CFG.bufferSize || 200)) buffer = buffer.slice(-(CFG.bufferSize || 200));
    try { localStorage.setItem(KEY, JSON.stringify(buffer)); } catch (e) { /* ignore */ }
    if (CFG.debug) console.log('[HH track]', name, payload || {});
    try {
      const P = window.HHPlatform;
      if (P && P.track) P.track(name, payload || {});
      else if (window.PipyGames && window.PipyGames.track) window.PipyGames.track(name, payload || {});
    } catch (e) { /* 上报失败不影响游戏 */ }
  },

  pageView(name) { this._push('page_view', { screen: name, lang: window.HH_CONFIG.language }); },
  load(p) { this._push('load', p); },
  start(p) { this._push('start', p); },
  quarter(p) { this._push('quarter', p); },
  score(p) { this._push('score', p); },
  win(p) { this._push('win', p); },
  fail(p) { this._push('fail', p); },
  revive(p) { this._push('revive', p); },
  ad(p) { this._push('ad', p); },
  share(p) { this._push('share', p); },
  stage(p) { this._push('stage', p); },
  custom(name, p) { this._push(name, p); },

  recent(n = 20) { return buffer.slice(-n); }
};
