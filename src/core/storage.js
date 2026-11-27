/* ============================================================
 * 存档：金币 / 胜场 / 连胜 / 天梯 / 锦标赛 / 解锁 / 设置
 * 平台 SDK 若提供 save，则同步走 SDK（含防作弊 Shield）
 * ============================================================ */
const KEY = (window.HH_CONFIG && window.HH_CONFIG.save.key) || 'hh_save_v1';

const DEFAULT_SAVE = {
  coins: 0,
  wins: 0,
  losses: 0,
  bestStreak: 0,
  trophies: 0,
  ladderStage: 1,
  ladderCleared: 0,
  franchiseRound: 1,
  bestScore: 0,
  unlocked: ['volt', 'titan', 'nova', 'rook'],
  selected: 'volt',
  sound: true,
  guideDone: false,
  nick: '',
  plays: 0
};

export const store = {
  data: { ...DEFAULT_SAVE },

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...DEFAULT_SAVE, ...JSON.parse(raw) };
    } catch (e) { /* 隐私模式：内存存档 */ }
    if (!Array.isArray(this.data.unlocked) || !this.data.unlocked.length)
      this.data.unlocked = [...DEFAULT_SAVE.unlocked];
    return this.data;
  },

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    try { window.HHPlatform && window.HHPlatform.save && window.HHPlatform.save.set(this.data); }
    catch (e) { /* ignore */ }
    return this.data;
  },

  get(k, fallback) { return this.data[k] === undefined ? fallback : this.data[k]; },
  set(k, v) { this.data[k] = v; return this.save(); },
  addCoins(n) { this.data.coins = Math.max(0, (this.data.coins || 0) + n); return this.save(); },
  isUnlocked(id) { return this.data.unlocked.indexOf(id) >= 0; },
  unlock(id) {
    if (this.isUnlocked(id)) return false;
    this.data.unlocked.push(id);
    this.save();
    return true;
  },
  reset() {
    this.data = { ...DEFAULT_SAVE, unlocked: [...DEFAULT_SAVE.unlocked] };
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    return this.save();
  }
};
