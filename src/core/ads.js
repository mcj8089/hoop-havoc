/* ============================================================
 * 广告门面：接口与平台 SDK 一致，未启用时全部自动降级
 * enabled=false（当前无广告账号）时：
 *   - canShow 恒 false → UI 不渲染任何广告按钮
 *   - showRewarded 直接 resolve(false)，不发奖、不阻塞、不弹窗
 * enabled=true 时优先走 PipyGames（站方广告桥），SDK 缺失则本地 mock
 * ============================================================ */
import { analytics } from './analytics.js';

const CFG = window.HH_ADS || {};

let perRun = {};
let matches = 0;
let stages = 0;

function sdkReady() {
  return !!(window.PipyGames && window.PipyGames.showRewarded && window.PipyGames.showInterstitial);
}

export const ads = {
  get enabled() { return CFG.enabled === true; },

  init() {
    perRun = {};
    if (this.enabled && window.PipyGames && window.PipyGames.newRun) {
      try { window.PipyGames.newRun(); } catch (e) { /* ignore */ }
    }
  },

  newRun() {
    perRun = {};
    if (this.enabled && window.PipyGames && window.PipyGames.newRun) {
      try { window.PipyGames.newRun(); } catch (e) { /* ignore */ }
    }
  },

  canShow(slot) {
    if (!this.enabled) return false;
    const s = (CFG.slots || {})[slot];
    if (!s || s.enabled === false) return false;
    if (perRun[slot]) return false;
    if (slot === 'stageClear' && stages % (s.everyNStages || 3) !== 0) return false;
    if (slot === 'matchEnd' && matches % (s.everyNMatches || 3) !== 0) return false;
    if (sdkReady() && window.PipyGames.canShowAd) {
      try { return !!window.PipyGames.canShowAd(slot); } catch (e) { return true; }
    }
    return true;
  },

  async showRewarded(slot) {
    if (!this.canShow(slot)) { analytics.ad({ slot, result: 'unavailable' }); return false; }
    perRun[slot] = true;
    analytics.ad({ slot, result: 'start' });
    let ok = false;
    if (sdkReady()) {
      try { ok = !!(await window.PipyGames.showRewarded(slot)); }
      catch (e) { ok = false; }
    } else {
      ok = await this._mockAd(slot);
    }
    analytics.ad({ slot, result: ok ? 'reward' : 'skip' });
    return ok;
  },

  async showInterstitial(slot) {
    if (!this.canShow(slot)) { analytics.ad({ slot, result: 'unavailable' }); return false; }
    perRun[slot] = true;
    analytics.ad({ slot, result: 'start' });
    if (sdkReady()) {
      try { await window.PipyGames.showInterstitial(slot); } catch (e) { /* ignore */ }
    } else {
      await this._mockAd(slot);
    }
    analytics.ad({ slot, result: 'shown' });
    return true;
  },

  noteMatchEnd() { matches += 1; },
  noteStageClear() { stages += 1; },

  async _mockAd(slot) {
    /* 本地调试：短暂遮罩，不产生真实收益 */
    const el = document.createElement('div');
    el.className = 'ad-overlay';
    el.innerHTML = '<div class="ad-box"><div class="ad-spinner"></div><span>' +
      (CFG.mockText || 'AD BREAK') + '</span></div>';
    document.body.appendChild(el);
    await new Promise((r) => setTimeout(r, 900));
    el.remove();
    return true;
  }
};
