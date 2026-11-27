/* ============================================================
 * UI 层：开屏动画 / 主菜单 / 选人 / HUD / 暂停 / 结算 / 引导 / 分享 / 天梯
 * 所有面板与按钮均使用成套原创美术贴图，禁止极简线条占位
 * ============================================================ */
import { $, $$, show, hide, clamp, escapeHtml, pad2 } from '../core/utils.js';
import { i18n } from '../core/i18n.js';
import { store } from '../core/storage.js';
import { audio } from '../core/audio.js';
import { analytics } from '../core/analytics.js';
import { ads } from '../core/ads.js';
import { sdk, PLATFORMS } from '../sdk/sdk.js';
import { game, input } from '../game/engine.js';
import { portraitImage, assetUrl } from '../art/assets.js';

const CFG = window.HH_CONFIG;
const L = window.HH_LEVELS;

const SCREENS = ['splash', 'menu'];
const MODALS = ['select', 'pause', 'result', 'howto', 'share', 'ladder', 'tutorial'];

function fmtScore(s) { return String(s).padStart(2, '0'); }

export const ui = {
  canvas: null,
  engine: null,
  splashStart: 0,
  splashProgress: 0,
  splashDone: false,
  splashResolve: null,
  guide: { active: false, step: 0, skipped: false, t: 0 },
  pendingMode: 'quick',
  pendingOpponent: CFG.defaultOpponent,
  lastResult: null,

  init(canvas) {
    this.canvas = canvas;
    this.engine = game;
    this._wireMenu();
    this._wireHud();
    this._wireModals();
    this._wireShare();
    this._wireGuide();
    this._wireGameEvents();
    this.updateMenuStats();
    i18n.apply();
  },

  /* ==================================================== 屏幕切换 */
  showScreen(id) {
    SCREENS.forEach((s) => toggleScreen(s, s === id));
  },
  openModal(id) {
    MODALS.forEach((m) => toggleScreen(m, m === id));
    if (id === 'share') this._openShare();
    if (id === 'ladder') this._renderLadder();
  },
  closeModal(id) { toggleScreen(id, false); },
  closeAllModals() { MODALS.forEach((m) => toggleScreen(m, false)); },
  showHud(v) { toggleScreen('hud', v); },
  toast(text, ms = 1900) {
    const t = $('toast');
    t.textContent = text;
    show(t);
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => hide(t), ms);
  },

  /* ==================================================== 开屏加载 */
  startSplash() {
    this.splashStart = performance.now();
    this.splashProgress = 0;
    this.splashDone = false;
    this.showScreen('splash');
    hide('menu');
    this.showHud(false);

    /* 提前单飞预载篮球贴图：开屏动画从第一帧就有游戏风格主角，
       不必等到全部资源加载完（那时开屏已接近结束） */
    if (!window.__HH_BALL_IMG) {
      const pre = new Image();
      pre.onload = () => { window.__HH_BALL_IMG = pre; };
      pre.src = assetUrl('assets/images/ball.png');
    }

    const cv = $('splash-canvas');
    const ctx = cv.getContext('2d');
    const loop = () => {
      if (this.splashDone) return;
      this._drawSplash(ctx, (performance.now() - this.splashStart) / 1000);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    /* main.js 在资源加载过程中调用 setProgress()，完成后调用 finishSplash() */
  },

  setProgress(p) { this.splashProgress = clamp(p, 0, 1); },

  finishSplash() {
    const elapsed = performance.now() - this.splashStart;
    const wait = Math.max(0, 1400 - elapsed);
    setTimeout(() => {
      this.splashProgress = 1;
      setTimeout(() => {
        this.splashDone = true;
        $('splash').classList.add('fade-out');
        setTimeout(() => {
          hide('splash');
          this.showScreen('menu');
          this.updateMenuStats();
          audio.startBgm('menu');
        }, 520);
      }, 260);
    }, wait);
  },

  _drawSplash(ctx, t) {
    const W = 560, H = 320;
    ctx.clearRect(0, 0, W, H);

    /* 舞台灯束 */
    for (let i = 0; i < 3; i++) {
      const a = -0.5 + i * 0.5 + Math.sin(t * 0.7 + i) * 0.16;
      const gx = W / 2 + Math.cos(a) * 210;
      const g = ctx.createLinearGradient(W / 2, -40, gx, H);
      g.addColorStop(0, 'rgba(120,170,255,0.20)');
      g.addColorStop(1, 'rgba(120,170,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 26, -10);
      ctx.lineTo(W / 2 + 26, -10);
      ctx.lineTo(gx + 78, H);
      ctx.lineTo(gx - 78, H);
      ctx.closePath(); ctx.fill();
    }

    /* 弹跳 + 自转的篮球（用生成的球贴图，不是几何占位） */
    const ball = window.__HH_BALL_IMG;
    const bounce = Math.abs(Math.sin(t * 3.1));
    const bx = W / 2, by = 176 - bounce * 62;
    ctx.save();
    ctx.globalAlpha = 0.30 * (1 - bounce * 0.6);
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(bx, 250, 54 * (0.6 + bounce * 0.4), 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (ball) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(t * 2.6);
      ctx.shadowColor = 'rgba(255,140,40,0.85)';
      ctx.shadowBlur = 30;
      ctx.drawImage(ball, -46, -46, 92, 92);
      ctx.restore();
    }

    /* 环形加载光圈（旋转而非静态进度条） */
    const cx = W / 2, cy = 176;
    ctx.save();
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.arc(cx, cy, 84, 0, Math.PI * 2); ctx.stroke();
    const p = clamp(this.splashProgress, 0.06, 1);
    const grad = ctx.createLinearGradient(cx - 84, cy, cx + 84, cy);
    grad.addColorStop(0, '#ff7a1a'); grad.addColorStop(0.5, '#ffd34d'); grad.addColorStop(1, '#59c8ff');
    ctx.strokeStyle = grad;
    ctx.shadowColor = '#ff9b2e'; ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, 84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.stroke();
    ctx.restore();

    /* 环绕火花 */
    for (let i = 0; i < 7; i++) {
      const a = t * 1.5 + i * (Math.PI * 2 / 7);
      const rr = 100 + Math.sin(t * 3 + i) * 6;
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t * 4 + i);
      ctx.fillStyle = i % 2 ? '#8ee0ff' : '#ffc46a';
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  },

  /* ==================================================== 菜单 */
  updateMenuStats() {
    const d = store.data;
    $('menu-wins').textContent = d.wins || 0;
    $('menu-losses').textContent = d.losses || 0;
    $('menu-streak').textContent = d.bestStreak || 0;
    $('menu-ladder').textContent = d.ladderStage || 1;
    $('menu-trophies').textContent = d.trophies || 0;
    $('menu-coins').textContent = d.coins || 0;
    $('btn-sound').textContent = i18n.t(audio.enabled ? 'soundOn' : 'soundOff');
    $('btn-sound').classList.toggle('off', !audio.enabled);
  },

  _wireMenu() {
    const click = () => audio.play('ui_click', 0.8);
    $('btn-play').addEventListener('click', () => { click(); this.openSelect('quick'); });
    $('btn-2p').addEventListener('click', () => { click(); this.openSelect('twoPlayer'); });
    $('btn-franchise').addEventListener('click', () => { click(); this.openSelect('franchise'); });
    $('btn-practice').addEventListener('click', () => { click(); this.openSelect('practice'); });
    $('btn-ladder').addEventListener('click', () => { click(); this.openModal('ladder'); });
    $('btn-howto').addEventListener('click', () => { click(); this.openModal('howto'); });
    $('btn-share').addEventListener('click', () => { click(); this.openModal('share'); });
    $('btn-sound').addEventListener('click', () => {
      click(); audio.toggle(); this.updateMenuStats();
      this.toast(i18n.t(audio.enabled ? 'toastSoundOn' : 'toastSoundOff'));
    });
    $('menu-reset').addEventListener('click', () => {
      click(); store.reset(); this.updateMenuStats(); this.toast(i18n.t('toastReset'));
    });
    $$('.btn, .share-btn, .pcard').forEach((b) => {
      b.addEventListener('mouseenter', () => audio.play('ui_hover', 0.35));
    });
  },

  /* ==================================================== 选人 */
  openSelect(mode) {
    this.pendingMode = mode;
    const title = $('select-title');
    title.textContent = i18n.t(mode === 'twoPlayer' ? 'selectPlayer' : 'selectPlayer');
    this._renderRoster();
    this.openModal('select');
  },

  _renderRoster() {
    const grid = $('roster-grid');
    grid.innerHTML = '';
    CFG.roster.forEach((c) => {
      const unlocked = store.isUnlocked(c.id) || !c.legend;
      const card = document.createElement('button');
      card.className = 'pcard' + (unlocked ? '' : ' locked') + (c.legend ? ' legend' : '');
      card.style.setProperty('--accent', c.color);
      const port = portraitImage(c.sprite);
      const portHtml = port ? '<img class="pcard-img" src="' + port.src + '" alt="">' : '';
      card.innerHTML =
        '<div class="pcard-portrait">' + portHtml + (unlocked ? '' : '<div class="pcard-lock">🔒</div>') + '</div>' +
        '<div class="pcard-name">' + escapeHtml(i18n.playerName(c)) + '</div>' +
        (c.legend ? '<div class="pcard-legend">' + i18n.t('legend') + '</div>' : '') +
        '<div class="pcard-stats">' +
        statBar(i18n.t('statSpeed'), c.speed) + statBar(i18n.t('statJump'), c.jump) +
        statBar(i18n.t('statShoot'), c.shoot) + statBar(i18n.t('statDefense'), c.defense) +
        '</div>';
      card.addEventListener('click', () => {
        if (!unlocked) { this.toast(i18n.t('unlockHint')); return; }
        audio.play('ui_click', 0.8);
        store.set('selected', c.id);
        this._launch(c.id);
      });
      grid.appendChild(card);
    });
  },

  _launch(playerId) {
    const mode = this.pendingMode;
    this.closeAllModals();
    hide('menu');
    this.showHud(true);
    let opt;
    if (mode === 'quick') {
      opt = { mode, p1: playerId, p2: pickOpponent(playerId), difficulty: 3 };
    } else if (mode === 'twoPlayer') {
      opt = { mode, p1: playerId, p2: pickOpponent(playerId), difficulty: 3 };
    } else if (mode === 'franchise') {
      const round = clamp(store.get('franchiseRound', 1), 1, L.franchiseRounds);
      const r = L.franchise[round - 1];
      opt = { mode, p1: playerId, p2: r.opponent, difficulty: r.difficulty, round };
    } else {
      game.startDrill({ mode: 'practice', p1: playerId });
      this._afterLaunch();
      return;
    }
    game.startMatch(opt);
    this._afterLaunch();
  },

  _afterLaunch() {
    ads.newRun();
    this.closeModal('tutorial');
    if (!store.get('guideDone', false) && !this.guide.skipped && CFG.guide.autoStartOnFirstMatch)
      this.startGuide();
  },

  /* ==================================================== HUD */
  _wireHud() {
    $('btn-pause').addEventListener('click', () => {
      audio.play('ui_click'); game.pause(); this.openModal('pause');
    });
    $('btn-share-hud').addEventListener('click', () => {
      audio.play('ui_click'); game.pause(); this.openModal('share');
    });
    $('btn-guide').addEventListener('click', () => {
      audio.play('ui_click'); this.startGuide(true);
    });
    /* 触屏虚拟按键 */
    $$('[data-vbtn]').forEach((btn) => {
      const p = Number(btn.getAttribute('data-player') || 0);
      const act = btn.getAttribute('data-vbtn');
      const on = (e) => { e.preventDefault(); btn.classList.add('pressed'); input.setVirtual(p, act, true); };
      const off = (e) => { e.preventDefault(); btn.classList.remove('pressed'); input.setVirtual(p, act, false); };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
      btn.addEventListener('pointerleave', off);
    });
  },

  /* ==================================================== 模态框 */
  _wireModals() {
    const back = (id) => $('' + id + '-back');
    $('select-back').addEventListener('click', () => { audio.play('ui_click'); this.closeModal('select'); });
    $('howto-close').addEventListener('click', () => { audio.play('ui_click'); this.closeModal('howto'); });
    $('pause-resume').addEventListener('click', () => { audio.play('ui_click'); this.closeModal('pause'); game.resume(); });
    $('pause-restart').addEventListener('click', () => {
      audio.play('ui_click'); this.closeModal('pause'); game.resume();
      const s = game.state; if (!s) return;
      if (s.mode === 'practice' || s.mode === 'ladder') {
        game.startDrill({ mode: s.mode, stage: s.drill ? s.drill.stage : 1, p1: s.players[0].char.id });
      } else {
        game.startMatch({ mode: s.mode, p1: s.players[0].char.id,
          p2: s.players[1] ? s.players[1].char.id : CFG.defaultOpponent,
          difficulty: s.difficulty, round: s.franchiseRound });
      }
    });
    $('pause-menu').addEventListener('click', () => { audio.play('ui_click'); this._toMenu(); });
    $('pause-sound').addEventListener('click', () => {
      audio.toggle(); $('pause-sound').textContent = i18n.t(audio.enabled ? 'soundOn' : 'soundOff');
      this.updateMenuStats();
    });

    $('result-primary').addEventListener('click', () => { audio.play('ui_click'); this._resultPrimary(); });
    $('result-secondary').addEventListener('click', () => { audio.play('ui_click'); this._resultSecondary(); });
    $('result-menu').addEventListener('click', () => { audio.play('ui_click'); this._toMenu(); });
    $('result-share').addEventListener('click', () => { audio.play('ui_click'); this.openModal('share'); });
    $('result-double').addEventListener('click', async () => {
      audio.play('ui_click');
      const ok = await ads.showRewarded('doubleCoins');
      if (ok && this.lastResult) {
        store.addCoins(this.lastResult.reward || 0);
        this.toast('+' + (this.lastResult.reward || 0) + ' ' + i18n.t('coins'));
        $('result-double').classList.add('hidden');
        this.updateMenuStats();
      } else this.toast(i18n.t('adNotReady'));
    });

    $('ladder-back').addEventListener('click', () => { audio.play('ui_click'); this.closeModal('ladder'); });
  },

  _toMenu() {
    this.closeAllModals();
    game.quit();
    this.showHud(false);
    this.showScreen('menu');
    this.updateMenuStats();
  },

  /* ==================================================== 结算 */
  _wireGameEvents() {
    game.onEvent((type, p) => {
      if (type === 'gameOver') this.onGameOver(p);
      else if (type === 'drillEnd') this.onDrillEnd(p);
      else if (type === 'guide') this.onGuideAction(p.action);
    });
  },

  onGameOver(p) {
    const s = game.state;
    const win = p.win, draw = p.draw;
    this.lastResult = p;

    /* 存档 */
    const d = store.data;
    d.plays = (d.plays || 0) + 1;
    if (p.mode !== 'twoPlayer') {
      if (win) {
        d.wins = (d.wins || 0) + 1;
        d.streak = (d.streak || 0) + 1;
        d.bestStreak = Math.max(d.bestStreak || 0, d.streak);
      } else {
        d.losses = (d.losses || 0) + 1;
        d.streak = 0;
      }
    }
    const reward = p.reward || 0;
    d.coins = (d.coins || 0) + reward;
    d.bestScore = Math.max(d.bestScore || 0, p.score[0]);

    let unlockMsg = '';
    if (p.mode === 'franchise' && win) {
      const next = (p.round || 1) + 1;
      if (next > L.franchiseRounds) {
        d.trophies = (d.trophies || 0) + 1;
        d.franchiseRound = 1;
      } else d.franchiseRound = next;
      const legend = CFG.roster.filter((r) => r.legend);
      const should = Math.min(legend.length, Math.floor(d.wins / 3));
      for (let i = 0; i < should; i++) if (store.unlock(legend[i].id)) unlockMsg = i18n.t('toastUnlocked');
    }
    store.save();
    if (unlockMsg) this.toast(unlockMsg, 2600);

    const isFranchise = p.mode === 'franchise';
    const champ = isFranchise && win && p.round >= L.franchiseRounds;
    $('result-title').textContent = champ ? i18n.t('champion') :
      draw ? i18n.t('draw') : win ? i18n.t('victory') : i18n.t('defeat');
    $('result-title').className = 'panel-title ' + (win ? 'win' : 'lose');
    $('result-sub').textContent = champ ? i18n.t('trophyWon') :
      (isFranchise && !win ? i18n.t('franchiseLost') : (i18n.t('resultScore') + '  ' + fmtScore(p.score[0]) + ' : ' + fmtScore(p.score[1])));
    $('result-score').textContent = fmtScore(p.score[0]) + '  :  ' + fmtScore(p.score[1]);
    $('result-reward').textContent = '+' + reward + ' ' + i18n.t('coins');
    $('result-fg').textContent = p.stats.fg[0];
    $('result-steals').textContent = p.stats.steals[0];
    $('result-blocks').textContent = p.stats.blocks[0];
    $('result-trophy').classList.toggle('hidden', !champ);

    $('result-primary').textContent = champ ? i18n.t('quitToMenu') :
      (isFranchise ? (win ? i18n.t('nextRound') : i18n.t('retry')) :
        (win ? i18n.t('nextMatch') : i18n.t('rematch')));
    $('result-secondary').textContent = i18n.t('rematch');
    const showAd = ads.canShow('doubleCoins') && win;
    toggleScreenEl($('result-double'), showAd);
    this.openModal('result');
    this.updateMenuStats();
    if (ads.canShow('matchEnd')) ads.showInterstitial('matchEnd');
  },

  onDrillEnd(p) {
    this.lastResult = p;
    const d = store.data;
    if (p.win && p.mode === 'ladder') {
      d.ladderStage = Math.min(L.ladderCount, (d.ladderStage || 1) + 1);
      d.ladderCleared = Math.max(d.ladderCleared || 0, p.stage);
      d.coins = (d.coins || 0) + (p.reward || 0);
      const legends = CFG.roster.filter((r) => r.legend);
      const should = Math.min(legends.length, Math.floor(p.stage / 12));
      for (let i = 0; i < should; i++) store.unlock(legends[i].id);
    }
    store.save();
    const complete = p.win && p.mode === 'ladder' && p.stage >= L.ladderCount;
    $('result-title').textContent = complete ? i18n.t('ladderComplete') :
      (p.win ? i18n.t('stageClear') : i18n.t('stageFailed'));
    $('result-title').className = 'panel-title ' + (p.win ? 'win' : 'lose');
    $('result-sub').textContent = i18n.t('makes') + '  ' + p.makes +
      (p.target ? ' / ' + p.target : '');
    $('result-score').textContent = i18n.stageText(p.stage || 1);
    $('result-reward').textContent = p.win ? '+' + (p.reward || 0) + ' ' + i18n.t('coins') : '—';
    $('result-fg').textContent = p.makes;
    $('result-steals').textContent = '—';
    $('result-blocks').textContent = '—';
    $('result-trophy').classList.add('hidden');
    $('result-primary').textContent = p.win ? i18n.t('nextStage') : i18n.t('retry');
    $('result-secondary').textContent = i18n.t('quitToMenu');
    $('result-double').classList.add('hidden');
    this.openModal('result');
    this.updateMenuStats();
  },

  _resultPrimary() {
    const r = this.lastResult;
    if (!r) { this._toMenu(); return; }
    const s = game.state;
    const playerId = s && s.players[0] ? s.players[0].char.id : store.get('selected', CFG.defaultPlayer);
    const isDrill = r.mode === 'ladder' || r.mode === 'practice';
    this.closeAllModals();
    if (isDrill) {
      if (r.mode === 'ladder') {
        const st = r.win ? Math.min(L.ladderCount, r.stage + 1) : r.stage;
        game.startDrill({ mode: 'ladder', stage: st, p1: playerId });
      } else game.startDrill({ mode: 'practice', p1: playerId });
      return;
    }
    if (r.mode === 'franchise') {
      if (r.win && r.round >= L.franchiseRounds) { this._toMenu(); return; }
      const round = r.win ? r.round + 1 : 1;
      const rr = L.franchise[round - 1];
      if (!r.win) store.set('franchiseRound', 1);
      game.startMatch({ mode: 'franchise', p1: playerId, p2: rr.opponent, difficulty: rr.difficulty, round });
    } else {
      game.startMatch({ mode: r.mode, p1: playerId,
        p2: pickOpponent(playerId), difficulty: 3 });
    }
  },

  _resultSecondary() {
    const r = this.lastResult;
    if (!r) { this._toMenu(); return; }
    if (r.mode === 'ladder' || r.mode === 'practice') { this._toMenu(); return; }
    const s = game.state;
    const playerId = s && s.players[0] ? s.players[0].char.id : store.get('selected', CFG.defaultPlayer);
    this.closeAllModals();
    game.startMatch({ mode: r.mode, p1: playerId,
      p2: pickOpponent(playerId), difficulty: 3 });
  },

  /* ==================================================== 天梯 */
  _renderLadder() {
    const grid = $('ladder-grid');
    grid.innerHTML = '';
    const cur = clamp(store.get('ladderStage', 1), 1, L.ladderCount);
    L.ladder.forEach((lv) => {
      const b = document.createElement('button');
      const state = lv.stage < cur ? 'done' : lv.stage === cur ? 'current' : 'future';
      b.className = 'stage-cell ' + state;
      b.textContent = String(lv.stage).padStart(2, '0');
      b.title = i18n.stageText(lv.stage) + ' · ' + i18n.t('target') + ' ' + lv.target;
      b.disabled = lv.stage > cur;
      b.addEventListener('click', () => {
        audio.play('ui_click', 0.8);
        this.closeAllModals();
        hide('menu');
        this.showHud(true);
        game.startDrill({ mode: 'ladder', stage: lv.stage,
          p1: store.get('selected', CFG.defaultPlayer) });
      });
      grid.appendChild(b);
    });
    $('ladder-progress').textContent = store.get('ladderCleared', 0) + ' / ' + L.ladderCount;
  },

  /* ==================================================== 分享 */
  _wireShare() {
    $('share-go').addEventListener('click', () => {
      audio.play('ui_click', 0.8);
      const nick = ($('share-nick').value || 'Player').trim().slice(0, 16) || 'Player';
      store.set('nick', nick);
      this._nick = nick;
      $('share-step1').classList.add('hidden');
      $('share-step2').classList.remove('hidden');
      $('share-tip').textContent = '';
      $('share-invite').textContent = '@' + nick + ' ' +
        i18n.t('shareText', { game: i18n.t('gameTitle') });
    });
    $('share-copy').addEventListener('click', async () => {
      audio.play('ui_click', 0.8);
      await sdk.copyLink(CFG.shareUrl + '\n' + $('share-invite').textContent);
      this.toast(i18n.t('shareCopied'));
    });
    $('share-back').addEventListener('click', () => {
      audio.play('ui_click');
      this.closeModal('share');
      if (game.isPlaying() && game.paused) game.resume();
    });
    $('share-toggle').addEventListener('click', () => {
      const g = $('share-platforms');
      const collapsed = g.classList.toggle('collapsed');
      $('share-toggle').textContent = i18n.t(collapsed ? 'shareExpand' : 'shareCollapse');
      audio.play('ui_click', 0.6);
    });

    const grid = $('share-platforms');
    PLATFORMS.forEach((p) => {
      const b = document.createElement('button');
      b.className = 'share-btn';
      b.style.setProperty('--brand', p.color);
      b.innerHTML = '<span class="share-ico">' + p.icon + '</span>' +
        '<span class="share-name">' + escapeHtml(p.name) + '</span>';
      b.addEventListener('click', () => this._doShare(p));
      grid.appendChild(b);
    });
    if (navigator.share) {
      const b = document.createElement('button');
      b.className = 'share-btn native';
      b.style.setProperty('--brand', '#ff9f2e');
      b.innerHTML = '<span class="share-ico">⤴</span><span class="share-name">' +
        escapeHtml(i18n.t('shareNative')) + '</span>';
      b.addEventListener('click', () => this._doShare(null));
      grid.insertBefore(b, grid.firstChild);
    }
  },

  _openShare() {
    $('share-step1').classList.remove('hidden');
    $('share-step2').classList.add('hidden');
    $('share-tip').textContent = '';
    $('share-nick').value = store.get('nick', '');
    $('share-platforms').classList.remove('collapsed');
    $('share-toggle').textContent = i18n.t('shareCollapse');
  },

  async _doShare(platform) {
    const nick = this._nick || store.get('nick', '') || 'Player';
    const res = await sdk.share(platform, nick, this.canvas);
    if (res && res.card) $('share-tip').textContent = i18n.t('shareCardTip');
    else if (res && res.native) $('share-tip').textContent = i18n.t('shareNativeTip');
  },

  /* ==================================================== 引导动画 */
  _wireGuide() {
    $('tut-skip').addEventListener('click', () => {
      audio.play('ui_click', 0.8);
      this.skipGuide();
    });
  },

  startGuide(fromButton) {
    const g = this.guide;
    g.active = true; g.step = 0; g.t = 0; g.skipped = false;
    store.set('guideDone', false);
    $('btn-guide').classList.add('hidden');
    this.openModal('tutorial');
    game.tutorial = true;
    this._renderGuideStep();
    analytics.custom('guide_start', { fromButton: !!fromButton });
  },

  _renderGuideStep() {
    const g = this.guide;
    const steps = CFG.guide.steps;
    const step = steps[g.step];
    if (!step) { this.finishGuide(); return; }
    const two = false;
    const keys = {
      move: two ? 'guideMove2' : 'guideMove',
      jump: two ? 'guideJump2' : 'guideJump',
      shoot: two ? 'guideShoot2' : 'guideShoot',
      steal: two ? 'guideSteal2' : 'guideSteal'
    };
    const keycaps = { move: 'A  D', jump: 'W', shoot: 'G', steal: 'S' };
    $('tut-text').textContent = i18n.t(keys[step]);
    $('tut-key').textContent = keycaps[step];
    $('tut-step').textContent = (g.step + 1) + ' / ' + steps.length;
    $('tut-bar-fill').style.width = ((g.step) / steps.length * 100) + '%';
    $('tutorial').classList.remove('pop');
    void $('tutorial').offsetWidth;
    $('tutorial').classList.add('pop');
  },

  onGuideAction(action) {
    const g = this.guide;
    if (!g.active) return;
    const steps = CFG.guide.steps;
    if (steps[g.step] !== action) return;
    g.step += 1;
    audio.play('ui_click', 0.55);
    if (g.step >= steps.length) {
      $('tut-bar-fill').style.width = '100%';
      $('tut-text').textContent = i18n.t('guideDone');
      setTimeout(() => this.finishGuide(), 700);
    } else {
      this._renderGuideStep();
    }
  },

  skipGuide() {
    const g = this.guide;
    g.active = false; g.skipped = true;
    store.set('guideDone', true);
    this.closeModal('tutorial');
    $('btn-guide').classList.remove('hidden');
    game.tutorial = false;
    game.resume();
    analytics.custom('guide_skip', {});
  },

  finishGuide() {
    const g = this.guide;
    g.active = false;
    store.set('guideDone', true);
    this.closeModal('tutorial');
    $('btn-guide').classList.remove('hidden');
    game.tutorial = false;
    game.resume();
    this.toast(i18n.t('guideDone'));
    analytics.custom('guide_done', {});
  },

  update(dt) {
    if (this.guide.active) {
      this.guide.t += dt;
      const hand = $('tut-hand');
      if (hand) hand.style.transform = 'translateY(' + (Math.sin(this.guide.t * 4) * 9) + 'px) rotate(-8deg)';
    }
  }
};

function toggleScreen(id, on) {
  const e = typeof id === 'string' ? $(id) : id;
  if (!e) return;
  e.classList.toggle('hidden', !on);
}
function toggleScreenEl(el, on) { if (el) el.classList.toggle('hidden', !on); }

function statBar(label, value) {
  return '<div class="stat-row"><span>' + label + '</span><i><b style="width:' +
    (value * 10) + '%"></b></i></div>';
}
function pickOpponent(pid) {
  const others = CFG.roster.filter((r) => r.id !== pid && !r.legend);
  return others.length ? others[Math.floor(Math.random() * others.length)].id : CFG.defaultOpponent;
}
