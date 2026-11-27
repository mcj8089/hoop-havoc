/* ============================================================
 * 国际化：单一语言渲染，禁止中英文混排
 * 语言来源优先级：?lang=xx  >  config/game.config.js language  >  en
 * 游戏内不显示语言切换按钮
 * ============================================================ */
import { $$ } from './utils.js';

let LANG = 'en';
let DICT = {};

export const i18n = {
  init() {
    const cfg = window.HH_CONFIG || {};
    const url = new URLSearchParams(location.search);
    const want = url.get('lang') || cfg.language || 'en';
    LANG = String(want).toLowerCase().startsWith('zh') ? 'zh' : 'en';
    const all = window.HH_LOCALES || {};
    DICT = all[LANG] || all.en || {};
    document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en';
    this.apply();
    return LANG;
  },

  get lang() { return LANG; },

  t(key, vars) {
    let s = DICT[key];
    if (s === undefined) s = (window.HH_LOCALES && window.HH_LOCALES.en[key]) || key;
    if (vars) {
      for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
    }
    return s;
  },

  /* 把 DOM 上所有 data-i18n / data-i18n-ph / data-i18n-title 一次性渲染 */
  apply(root = document) {
    $$('[data-i18n]', root).forEach((el) => {
      const v = this.t(el.getAttribute('data-i18n'));
      if (el.tagName === 'INPUT' && el.getAttribute('data-i18n-ph')) return;
      el.textContent = v;
    });
    $$('[data-i18n-ph]', root).forEach((el) => {
      el.setAttribute('placeholder', this.t(el.getAttribute('data-i18n-ph')));
    });
    $$('[data-i18n-title]', root).forEach((el) => {
      el.setAttribute('title', this.t(el.getAttribute('data-i18n-title')));
    });
  },

  quarter(n) {
    return LANG === 'zh' ? this.t('quarter') + ' ' + n + ' 节' : this.t('quarter') + ' ' + n;
  },
  roundText(n) {
    return LANG === 'zh' ? this.t('round') + ' ' + n + ' 轮' : this.t('round') + ' ' + n;
  },
  stageText(n) {
    return LANG === 'zh' ? this.t('stage') + ' ' + n + ' 关' : this.t('stage') + ' ' + n;
  },
  playerName(entry) {
    return LANG === 'zh' ? entry.zh : entry.name;
  }
};
