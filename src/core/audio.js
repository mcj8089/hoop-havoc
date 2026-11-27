/* ============================================================
 * 音频管理：HTMLAudioElement 池（file:// 双击也可播放）
 *  - 音效：assets/audio/*.wav；single.html 下自动改用内联 base64
 *  - BGM：原创合成循环（tools/make_audio.py 生成）
 *  - 观众底噪：低音量循环
 * ============================================================ */
import { store } from './storage.js';

const CFG = (window.HH_CONFIG && window.HH_CONFIG.audio) || {};
const NAMES = [
  'ui_click', 'ui_hover', 'jump', 'land', 'bounce', 'dribble', 'shoot', 'swish',
  'rim', 'steal', 'block', 'cheer', 'defense', 'win', 'lose', 'whistle', 'buzzer', 'crowd',
  'bgm_game', 'bgm_menu'
];

let pool = {};
let bgm = null;
let crowd = null;
let enabled = true;
let started = false;
let bgmKind = '';

function url(name) {
  const data = window.HH_AUDIO_DATA;
  if (data && data[name]) return data[name];
  return 'assets/audio/' + name + '.wav';
}

export const audio = {
  init() {
    enabled = store.get('sound', true) !== false;
    for (const n of NAMES) {
      const a = new Audio();
      a.src = url(n);
      a.preload = 'auto';
      a.volume = 1;
      pool[n] = a;
    }
    started = true;
    return this;
  },

  get enabled() { return enabled; },

  toggle() {
    enabled = !enabled;
    store.set('sound', enabled);
    if (!enabled) {
      this.stopBgm();
      if (crowd) { try { crowd.pause(); } catch (e) {} }
    } else {
      this.startBgm(bgmKind || 'menu');
    }
    return enabled;
  },

  setEnabled(v) { if (v !== enabled) this.toggle(); },

  play(name, vol = 1, rate = 1) {
    if (!enabled || !started || !pool[name]) return;
    try {
      /* 克隆节点允许同一音效叠播（抢断 + 落地等） */
      const a = pool[name].cloneNode();
      a.src = pool[name].src;
      a.volume = Math.max(0, Math.min(1, vol * (CFG.sfxVolume || 0.85) * (CFG.masterVolume || 0.85)));
      a.playbackRate = rate;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
      a.onended = () => { a.src = ''; };
    } catch (e) { /* 自动播放策略拦截时静默 */ }
  },

  startBgm(kind) {
    if (!started) return;
    bgmKind = kind || 'menu';
    if (!enabled) return;
    if (bgm) { try { bgm.pause(); } catch (e) {} }
    bgm = pool[bgmKind === 'game' ? 'bgm_game' : 'bgm_menu'].cloneNode();
    bgm.src = pool[bgmKind === 'game' ? 'bgm_game' : 'bgm_menu'].src;
    bgm.loop = true;
    bgm.volume = (CFG.bgmVolume || 0.32) * (CFG.masterVolume || 0.85);
    const p = bgm.play();
    if (p && p.catch) p.catch(() => {});
    this.startCrowd();
  },

  stopBgm() {
    if (bgm) { try { bgm.pause(); } catch (e) {} bgm = null; }
  },

  startCrowd() {
    if (!enabled || !started || crowd) return;
    try {
      crowd = pool.crowd.cloneNode();
      crowd.src = pool.crowd.src;
      crowd.loop = true;
      crowd.volume = (CFG.crowdVolume || 0.10) * (CFG.masterVolume || 0.85);
      const p = crowd.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  },

  /* 首次用户交互后解锁浏览器自动播放 */
  unlock() {
    if (!started) return;
    for (const n of ['ui_click', 'bgm_menu']) {
      const a = pool[n];
      if (a && a.paused && a.readyState === 0) { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
    }
  },

  mute(v) {
    if (bgm) bgm.muted = !!v;
    if (crowd) crowd.muted = !!v;
  }
};
