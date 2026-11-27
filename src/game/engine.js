/* ============================================================
 * 核心引擎：1v1 街机篮球（严格对齐原作循环与判定）
 *  - 四节 × 1:00，平局加时；2 分 / 3 分；扣篮必进
 *  - 起跳、投篮、抢断、盖帽、篮板、球权转换、自由球争抢
 *  - 快速比赛 / 双人同屏 / 17 场冠军之路 / 投篮训练 / 60 关技巧天梯
 * ============================================================ */
import { clamp, rand, chance, dist, fmtTime } from '../core/utils.js';
import { i18n } from '../core/i18n.js';
import { audio } from '../core/audio.js';
import { analytics } from '../core/analytics.js';
import { ads } from '../core/ads.js';
import { renderer } from '../art/renderer.js';
import { fx } from '../art/fx.js';
import { poseImage } from '../art/assets.js';
import { solveArc, flightTime, collideCircle, collideFloor, collideWalls,
  collideBackboard, integrate, crossedDown } from './physics.js';
import { createAI, aiUpdate } from './ai.js';

const CFG = window.HH_CONFIG;
const C = CFG.court;
const PH = CFG.physics;
const M = CFG.match;
const W = CFG.designWidth;
const H = CFG.designHeight;

/* ---------------------------------------------------------- 输入 */
const KEYMAP = {
  KeyA: [0, 'left'], KeyD: [0, 'right'], KeyW: [0, 'jump'], KeyS: [0, 'steal'],
  KeyG: [0, 'shoot'], Space: [0, 'shoot'],
  ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'], ArrowUp: [1, 'jump'],
  ArrowDown: [1, 'steal'], KeyL: [1, 'shoot'], Period: [1, 'shoot'],
  Numpad0: [1, 'shoot']
};
const PREVENT = new Set(Object.keys(KEYMAP));

export const input = {
  down: new Set(),
  edge: new Set(),
  vDown: [{}, {}],
  vEdge: [{}, {}],
  enabled: true,

  attach() {
    if (this._on) return;
    this._on = true;
    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      if (!this.enabled) return;
      if (!this.down.has(e.code)) this.edge.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => { this.down.clear(); });
  },

  setVirtual(player, action, isDown) {
    const d = this.vDown[player];
    if (isDown && !d[action]) this.vEdge[player][action] = true;
    d[action] = isDown;
    if (!isDown) this.vEdge[player][action] = false;
  },

  action(player, act) {
    if (this.vDown[player][act]) return true;
    for (const code in KEYMAP) {
      const k = KEYMAP[code];
      if (k[0] === player && k[1] === act && this.down.has(code)) return true;
    }
    return false;
  },

  press(player, act) {
    if (this.vEdge[player][act]) return true;
    for (const code in KEYMAP) {
      const k = KEYMAP[code];
      if (k[0] === player && k[1] === act && this.edge.has(code)) return true;
    }
    return false;
  },

  endFrame() {
    this.edge.clear();
    this.vEdge[0] = {};
    this.vEdge[1] = {};
  }
};

/* ---------------------------------------------------------- 工具 */
function rosterById(id) {
  return CFG.roster.find((r) => r.id === id) || CFG.roster[0];
}
function statSpeed(c) { return 0.82 + c.speed * 0.026; }
function statJump(c) { return 0.88 + c.jump * 0.020; }
function statShoot(c) { return c.shoot; }

function makePlayer(id, charId, human, difficulty) {
  const ch = rosterById(charId);
  return {
    id, char: ch, human,
    attackSide: id === 0 ? 1 : 0,      // P1 打右筐，P2 打左筐
    x: id === 0 ? 430 : 850,
    y: C.floorY, vx: 0, vy: 0,
    onGround: true, facing: id === 0 ? 1 : -1,
    pose: 'idle', animTime: 0, squash: 1,
    hasBall: false,
    shootTimer: 0, stealTimer: 0, stealAnim: 0, shootWindup: 0,
    stun: 0, landFlash: 0,
    ai: human ? null : createAI(difficulty || 1),
    intent: { left: false, right: false, jump: false, shoot: false, steal: false }
  };
}

function makeBall() {
  return {
    x: C.centerX, y: 300, vx: 0, vy: 0, r: PH.ballR,
    angle: 0, prevX: C.centerX, prevY: 300,
    state: 'free', owner: null, shooter: null,
    value: 2, scored: false, guaranteed: false,
    noPickup: 0, visible: true, respawn: -1, flight: 0
  };
}

/* ---------------------------------------------------------- 引擎 */
let listeners = [];
export const game = {
  state: null,
  running: false,
  paused: false,
  tutorial: false,          // 引导期间冻结计时与 AI，但仍接受玩家输入
  time: 0,
  _acc: 0,                  // 固定步长物理累加器（消除帧率对判定/手感的影响）

  onEvent(cb) { listeners.push(cb); return () => { listeners = listeners.filter((f) => f !== cb); }; },
  emit(type, payload) { for (const f of listeners) { try { f(type, payload || {}); } catch (e) { console.warn(e); } } },

  /* ---------------- 启动比赛 ---------------- */
  startMatch(opt) {
    const o = opt || {};
    const mode = o.mode || 'quick';
    const difficulty = o.difficulty || 1;
    const twoHuman = mode === 'twoPlayer';
    const single = mode === 'practice' || mode === 'ladder';

    this.state = {
      mode,
      phase: 'tipoff',
      phaseTimer: M.tipoffPause,
      quarter: 1,
      overtime: false,
      clock: M.quarterSeconds,
      score: [0, 0],
      possession: o.possession !== undefined ? o.possession : (single ? 0 : Math.random() < 0.5 ? 0 : 1),
      players: [
        makePlayer(0, o.p1 || CFG.defaultPlayer, true, difficulty),
        makePlayer(1, o.p2 || CFG.defaultOpponent, twoHuman, difficulty)
      ],
      ball: makeBall(),
      stats: { fg: [0, 0], steals: [0, 0], blocks: [0, 0] },
      difficulty,
      franchiseRound: o.round || 1,
      drill: null,
      banner: '', bannerLife: 0,
      finished: false
    };
    if (single) this.state.players[1] = null;
    fx.clear();
    this._acc = 0;
    ads.newRun();
    this._giveBall(this.state.possession, true);
    this._banner(i18n.t('guideTitle'), 0.9);
    this.paused = false;
    this.tutorial = false;
    this.running = true;
    analytics.start({ mode, difficulty, round: o.round || 0, p1: o.p1, p2: o.p2 });
    audio.startBgm('game');
    this.emit('matchStart', { mode });
    return this.state;
  },

  /* ---------------- 投篮训练 / 天梯 ---------------- */
  startDrill(opt) {
    const o = opt || {};
    const stage = o.stage || 1;
    const level = (window.HH_LEVELS.ladder[stage - 1] || window.HH_LEVELS.ladder[0]);
    const isLadder = o.mode === 'ladder';
    this.startMatch({ mode: o.mode || 'practice', p1: o.p1 || CFG.defaultPlayer, possession: 0 });
    const s = this.state;
    s.phase = 'drill';
    s.phaseTimer = 0;
    s.drill = {
      isLadder, stage,
      target: isLadder ? level.target : 0,
      clock: isLadder ? level.seconds : 60,
      shots: isLadder ? level.shots : 999,
      makes: 0,
      startX: isLadder ? level.startX : 430,
      reward: isLadder ? level.reward : 0
    };
    s.players[0].x = s.drill.startX;
    s.clock = s.drill.clock;
    this._banner(i18n.t(isLadder ? 'ladder' : 'practice'), 1.0);
    analytics.start({ mode: o.mode, stage });
    return s;
  },

  pause() { if (this.state && this.running) this.paused = true; },
  resume() { this.paused = false; },
  quit() { this.running = false; this.paused = false; this.tutorial = false; this.state = null; audio.startBgm('menu'); },
  isPlaying() { return this.running && !!this.state; },

  /* ---------------- 主循环 ----------------
   * 固定步长推进：渲染帧率（30/60/120Hz 或掉帧）不再影响抛物线、
   * 碰撞与进球判定。原作街机手感在不同设备上保持一致。
   * maxSubSteps 防止后台标签页切回时一次性补算过多帧导致卡死。
   */
  update(dt) {
    if (!this.running || this.paused || !this.state) {
      this._acc = 0;
      input.endFrame();
      return;
    }
    const STEP = PH.fixedStep;
    const MAX = PH.maxSubSteps;
    this._acc += Math.min(dt, 0.1);
    let n = 0;
    while (this._acc >= STEP && n < MAX) {
      this._step(STEP);
      this._acc -= STEP;
      n++;
    }
    if (n >= MAX) this._acc = 0;
    input.endFrame();
  },

  _step(dt) {
    this.time += dt;
    const s = this.state;
    fx.update(dt);
    if (s.bannerLife > 0) s.bannerLife -= dt;

    if (s.phase === 'drill') this._updateDrill(dt);
    else if (s.phase === 'gameOver') { /* 等待 UI 接管 */ }
    else this._updateMatch(dt);
  },

  /* ---------------- 比赛推进 ---------------- */
  _updateMatch(dt) {
    const s = this.state;
    const ball = s.ball;

    /* 阶段冻结（开球 / 进球 / 节间） */
    if (s.phase === 'tipoff' || s.phase === 'scored' || s.phase === 'quarterEnd') {
      s.phaseTimer -= dt;
      this._tickPlayers(dt, true);
      this._updateHeldBall(dt);
      if (s.phaseTimer <= 0) {
        if (s.phase === 'quarterEnd') this._nextQuarter();
        else { s.phase = 'play'; s.phaseTimer = 0; }
      }
      input.endFrame();
      return;
    }

    /* 比赛计时（新手引导期间冻结时钟，输入照常响应） */
    if (this.tutorial) {
      s.clock = Math.max(s.clock, 0.1);
    } else {
      s.clock -= dt;
      if (s.clock <= 0) {
        s.clock = 0;
        audio.play('buzzer');
        this.emit('buzzer', {});
        if (s.quarter < M.quarters) {
          s.phase = 'quarterEnd';
          s.phaseTimer = 1.5;
          this._banner(i18n.quarter(s.quarter) + '  ' + i18n.t('final'), 1.5);
          analytics.quarter({ quarter: s.quarter, score: s.score.slice() });
        } else if (s.score[0] === s.score[1]) {
          s.overtime = true;
          s.phase = 'quarterEnd';
          s.phaseTimer = 1.6;
          s.clock = M.overtimeSeconds;
          this._banner(i18n.t('overtime'), 1.6);
        } else {
          this._finishMatch();
        }
        return;
      }
    }

    this._tickPlayers(dt, false);
    this._updateBall(dt);
  },

  _nextQuarter() {
    const s = this.state;
    s.quarter += 1;
    s.clock = M.quarterSeconds;
    s.phase = 'tipoff';
    s.phaseTimer = M.tipoffPause;
    s.possession = 1 - s.possession;
    this._resetPositions();
    this._giveBall(s.possession, true);
    this._banner(i18n.quarter(s.quarter), 1.1);
  },

  _resetPositions() {
    const s = this.state;
    const ps = s.players.filter(Boolean);
    ps.forEach((p, i) => {
      p.x = p.id === 0 ? 430 : 850;
      p.y = C.floorY; p.vx = 0; p.vy = 0; p.onGround = true;
      p.facing = p.id === 0 ? 1 : -1;
      p.hasBall = false; p.stun = 0; p.shootWindup = 0; p.stealAnim = 0;
      p.pose = 'idle';
    });
  },

  _giveBall(idx, silent) {
    const s = this.state;
    const p = s.players[idx];
    if (!p) return;
    s.ball = makeBall();
    s.ball.state = 'held';
    s.ball.owner = p;
    p.hasBall = true;
    s.possession = idx;
    if (!silent) audio.play('dribble', 0.5);
  },

  /* ---------------- 球员 ---------------- */
  _tickPlayers(dt, frozen) {
    const s = this.state;
    const ps = s.players.filter(Boolean);
    const ctx = { hoopX: (side) => renderer.hoopRimX(side) };

    for (const p of ps) {
      p.animTime += dt;
      p.shootTimer = Math.max(0, p.shootTimer - dt);
      p.stealTimer = Math.max(0, p.stealTimer - dt);
      p.stealAnim = Math.max(0, p.stealAnim - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.landFlash = Math.max(0, p.landFlash - dt);
      p.squash += (1 - p.squash) * Math.min(1, dt * 12);

      /* 取得本帧意图 */
      let it = p.intent;
      if (p.human) {
        it = {
          left: input.action(p.id, 'left'), right: input.action(p.id, 'right'),
          jump: input.press(p.id, 'jump'), shoot: input.press(p.id, 'shoot'),
          steal: input.press(p.id, 'steal')
        };
      } else if (s.phase === 'play' && !this.tutorial) {
        it = aiUpdate(p.ai, p, s.players[1 - p.id], s.ball, ctx, dt);
      } else {
        it = { left: false, right: false, jump: false, shoot: false, steal: false };
      }
      p.intent = it;

      if (frozen || p.stun > 0) {
        p.vx *= 0.82;
        this._applyGravity(p, dt);
        p.pose = p.stun > 0 ? 'defend' : 'idle';
        continue;
      }

      /* 水平移动 */
      const dir = (it.right ? 1 : 0) - (it.left ? 1 : 0);
      const acc = PH.moveAccel * (p.onGround ? 1 : PH.airControl);
      const top = PH.moveMax * statSpeed(p.char);
      if (dir !== 0) {
        p.vx += dir * acc * dt;
        p.vx = clamp(p.vx, -top, top);
        p.facing = dir;
        if (p.id === 0 && Math.abs(p.vx) > 120) this.emit('guide', { action: 'move' });
      } else {
        const f = PH.friction * dt;
        p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
      }

      /* 起跳 */
      if (it.jump && p.onGround) {
        p.vy = -PH.jumpVel * statJump(p.char);
        p.onGround = false;
        p.squash = 0.86;
        audio.play('jump', 0.65);
        fx.dust(p.x, C.floorY, 6);
        if (p.id === 0) this.emit('guide', { action: 'jump' });
      }

      /* 抢断 / 盖帽 */
      if (it.steal && p.stealTimer <= 0) {
        this._trySteal(p);
        if (p.id === 0) this.emit('guide', { action: 'steal' });
      }

      /* 投篮（起手动作） */
      if (it.shoot && p.hasBall && p.shootTimer <= 0 && p.shootWindup <= 0) {
        p.shootWindup = 0.15;
        const hoopDist = Math.abs(renderer.hoopRimX(p.attackSide) - p.x);
        p.dunkWindup = hoopDist < C.dunkRange && !p.onGround;
        p.pose = p.dunkWindup ? 'dunk' : 'shoot';
      }
      if (p.shootWindup > 0) {
        p.shootWindup -= dt;
        if (p.shootWindup <= 0) this._releaseShot(p);
      }

      this._applyGravity(p, dt);
      p.x = clamp(p.x + p.vx * dt, 46, W - 46);

      /* 姿态 */
      if (p.shootWindup > 0) p.pose = p.dunkWindup ? 'dunk' : 'shoot';
      else if (p.stealAnim > 0) p.pose = 'defend';
      else if (!p.onGround) p.pose = 'jump';
      else if (Math.abs(p.vx) > 55) p.pose = 'run';
      else p.pose = 'idle';
    }
  },

  _applyGravity(p, dt) {
    if (p.onGround) return;
    p.vy += PH.gravity * dt;
    p.y += p.vy * dt;
    if (p.y >= C.floorY) {
      p.y = C.floorY;
      p.vy = 0;
      p.onGround = true;
      p.squash = 1.18;
      audio.play('land', 0.45);
      fx.dust(p.x, C.floorY, 5);
    }
  },

  _trySteal(p) {
    const s = this.state;
    p.stealTimer = M.stealCooldown;
    p.stealAnim = 0.26;
    const opp = s.players[1 - p.id];
    audio.play('defense', 0.30);
    if (!opp || !opp.hasBall) return;
    if (Math.abs(opp.x - p.x) > PH.stealDist || Math.abs(opp.y - p.y) > 110) return;

    let prob = M.stealChanceBase + (p.char.defense - opp.char.speed) * 0.035;
    if (opp.stun > 0) prob += 0.2;
    if (!chance(clamp(prob, 0.12, 0.95))) return;

    const b = s.ball;
    opp.hasBall = false;
    opp.stun = 0.42;
    b.state = 'free'; b.owner = null; b.shooter = null;
    b.x = opp.x + (p.facing || 1) * 18;
    b.y = opp.y - 76;
    b.vx = (p.x < opp.x ? -1 : 1) * rand(190, 310);
    b.vy = -rand(210, 330);
    b.noPickup = 0.30;
    b.guaranteed = false;
    b.visible = true;
    s.stats.steals[p.id] += 1;
    audio.play('steal', 0.9);
    fx.spark(b.x, b.y, '#ffd34d', 12, 200);
    fx.popup(i18n.t('steal'), opp.x, opp.y - 205, '#ffd34d', 32);
    this.emit('steal', { by: p.id });
  },

  /* ---------------- 出手 ---------------- */
  _releaseShot(p) {
    const s = this.state;
    const b = s.ball;
    if (!p.hasBall) return;
    p.hasBall = false;
    p.shootTimer = M.shotCooldown;

    const hoopX = renderer.hoopRimX(p.attackSide);
    const rimY = renderer.rimY();
    const startX = p.x + p.facing * 8;
    const startY = p.y - 196;
    const horiz = Math.abs(hoopX - p.x);
    const dunk = horiz < C.dunkRange && p.y < C.floorY - 120 && !p.onGround;

    b.state = 'shot';
    b.owner = null;
    b.shooter = p;
    b.scored = false;
    b.noPickup = 0.45;
    b.visible = true;
    b.flight = 0;
    b.x = startX;
    b.y = startY;
    b.prevX = startX; b.prevY = startY;
    b.value = dunk ? M.points2 : (horiz >= C.threePointDist ? M.points3 : M.points2);
    b.dunk = dunk;
    b.guaranteed = !!dunk;
    s.possession = p.id;

    audio.play('shoot', 0.75);
    if (p.id === 0) this.emit('guide', { action: 'shoot' });

    if (dunk) {
      b.x = hoopX + rand(-5, 5);
      b.y = rimY - 74;
      b.vx = 0;
      b.vy = 640;
      b.prevY = b.y;
      fx.shake(11, 0.3);
      fx.flash('255,170,60', 0.22);
      fx.popup(i18n.t('dunk'), hoopX, rimY - 120, '#ffb638', 40);
      audio.play('rim', 0.7);
    } else {
      const t = flightTime(hoopX - startX, M);
      /* 命中误差：距离越远、投篮属性越低、被贴防越紧，偏差越大 */
      let err = (18 + horiz * 0.065) * (12 - statShoot(p.char)) / 6;
      const opp = s.players[1 - p.id];
      const contested = opp && Math.abs(opp.x - p.x) < 92 && opp.y < C.floorY - 55;
      if (contested) err += 16;
      if (!p.human && p.ai) err = (1 - p.ai.params.accuracy) * 90;
      const targetX = hoopX + rand(-err, err);
      const v = solveArc(startX, startY, targetX, rimY - 4, t, PH.ballGravity);
      b.vx = v.vx;
      b.vy = v.vy;
      if (b.value === M.points3) fx.popup(i18n.t('threePoint'), p.x, p.y - 240, '#8ee0ff', 24);
    }

    /* 贴身起跳封盖 */
    const opp = s.players[1 - p.id];
    if (opp && !dunk && Math.abs(opp.x - p.x) < PH.blockDist &&
      opp.y < C.floorY - 70 && (opp.stealAnim > 0 || opp.vy < -40)) {
      b.vx = -b.vx * 0.62 + rand(-90, 90);
      b.vy = -Math.abs(b.vy) * 0.42 - 120;
      b.guaranteed = false;
      b.value = 0;
      b.noPickup = 0.25;
      s.stats.blocks[opp.id] += 1;
      audio.play('block', 0.95);
      fx.spark(b.x, b.y, '#9ee8ff', 18, 280);
      fx.popup(i18n.t('block'), b.x, b.y - 60, '#9ee8ff', 32);
      this.emit('block', { by: opp.id });
    }

    analytics.custom('shot', { by: p.id, dunk, value: b.value, dist: Math.round(horiz) });
  },

  /* ---------------- 球 ---------------- */
  _holdPos(p) {
    if (p.shootWindup > 0) return { x: p.x + p.facing * 6, y: p.y - 198 };
    const bounce = Math.abs(Math.sin(this.time * 8.2)) * 44;
    return { x: p.x + p.facing * 25, y: p.y - 34 - bounce };
  },

  _updateHeldBall(dt) {
    const s = this.state;
    const b = s.ball;
    if (b.state !== 'held' || !b.owner) return;
    const p = b.owner;
    const pos = this._holdPos(p);
    b.x = pos.x; b.y = pos.y;
    b.prevX = b.x; b.prevY = b.y;
    b.angle += p.vx * dt * 0.012;
    /* 黄金球员的投篮起手帧自带绘制篮球，此时隐藏物理球避免重影 */
    b.visible = !(p.char.paintedBall && p.pose === 'shoot' && p.shootWindup > 0);
  },

  _updateBall(dt) {
    const s = this.state;
    const b = s.ball;
    this._updateHeldBall(dt);
    if (b.state === 'held') return;

    b.noPickup = Math.max(0, b.noPickup - dt);
    if (b.respawn > 0) {
      b.respawn -= dt;
      if (b.respawn <= 0 && s.phase === 'drill') this._respawnDrillBall();
      return;
    }

    if (b.state === 'shot') b.flight += dt;
    integrate(b, dt);

    /* 尾迹 */
    if (b.state === 'shot' && b.flight < 1.1) fx.trail(b.x, b.y, b.r * 0.9, b.dunk ? '255,110,40' : '255,180,70');

    /* 篮筐 / 篮板碰撞 */
    for (const side of [0, 1]) {
      const rx = renderer.hoopRimX(side);
      const ry = renderer.rimY();
      if (collideCircle(b, rx - C.rimHalf, ry, C.rimNodeR, PH.rimBounce) ||
          collideCircle(b, rx + C.rimHalf, ry, C.rimNodeR, PH.rimBounce)) {
        audio.play('rim', 0.45);
        fx.spark(b.x, b.y, '#ffc46a', 5, 120);
        b.guaranteed = false;
      }
      const plane = rx + (side === 0 ? -C.backboardGap : C.backboardGap);
      if (collideBackboard(b, plane, ry - 150, ry + 6, PH)) {
        audio.play('rim', 0.5);
        b.guaranteed = false;
      }

      /* 进球：球心自上而下穿过筐平面且水平落在筐内 */
      if (b.state === 'shot' && !b.scored && crossedDown(b, ry) &&
          Math.abs(b.x - rx) < C.scoreWindow) {
        this._onScore(side, b);
      }
    }

    /* 地板 / 边线 */
    if (collideFloor(b, C.floorY, PH)) {
      if (Math.abs(b.vy) > 90) audio.play('bounce', 0.55, rand(0.92, 1.08));
      if (b.state === 'shot') {
        b.state = 'free';
        b.guaranteed = false;
        if (s.phase === 'drill') b.respawn = 0.42;
      }
    }
    collideWalls(b, 24, W - 24, PH);

    /* 自由球拾取 */
    if (b.state !== 'held' && b.noPickup <= 0) {
      for (const p of s.players.filter(Boolean)) {
        if (p.stun > 0) continue;
        if (dist(b.x, b.y, p.x, p.y - 70) < PH.pickupDist + b.r ||
            (b.y > C.floorY - 70 && Math.abs(b.x - p.x) < PH.pickupDist + b.r)) {
          b.state = 'held'; b.owner = p; b.visible = true;
          b.shooter = null; b.guaranteed = false; b.respawn = -1;
          p.hasBall = true;
          s.possession = p.id;
          audio.play('dribble', 0.45);
          break;
        }
      }
    }
  },

  _onScore(side, b) {
    const s = this.state;
    if (b.scored) return;
    b.scored = true;
    b.state = 'free';
    const shooter = b.shooter;
    const scorer = shooter && shooter.attackSide === side ? shooter : s.players[1 - (shooter ? shooter.id : 0)];
    const value = b.value > 0 ? b.value : M.points2;
    if (scorer) {
      s.score[scorer.id] += value;
      s.stats.fg[scorer.id] += 1;
    }
    const rx = renderer.hoopRimX(side), ry = renderer.rimY();

    audio.play('swish', 0.9);
    audio.play('cheer', 0.75);
    fx.swish(rx, ry + 14);
    fx.confetti(rx, ry + 30, 34);
    fx.flash('255,196,90', 0.20);
    fx.shake(7, 0.22);
    fx.popup(value === M.points3 ? i18n.t('threePoint') : '+' + value,
      rx, ry - 80, value === M.points3 ? '#8ee0ff' : '#ffd34d', 44);
    analytics.score({ by: scorer ? scorer.id : -1, value, dunk: !!b.dunk, mode: s.mode });
    this.emit('score', { side, value, dunk: !!b.dunk, scorer: scorer ? scorer.id : -1 });

    if (s.phase === 'drill') {
      s.drill.makes += 1;
      if (s.drill.isLadder && s.drill.makes >= s.drill.target) {
        this._finishDrill(true);
        return;
      }
      b.respawn = 0.55;
      return;
    }

    s.phase = 'scored';
    s.phaseTimer = M.afterScorePause;
    s.possession = scorer ? 1 - scorer.id : 1 - side;
    this._banner('+' + value, 0.8);
    /* 暂停结束后重置 */
    setTimeout(() => {
      if (!this.running || !this.state || this.state !== s) return;
      if (s.phase !== 'scored') return;
      this._resetPositions();
      this._giveBall(s.possession, true);
      s.phase = 'play';
    }, M.afterScorePause * 1000);
  },

  /* ---------------- 训练 / 天梯 ---------------- */
  _updateDrill(dt) {
    const s = this.state;
    const d = s.drill;
    if (!this.tutorial) d.clock -= dt;
    s.clock = Math.max(0, d.clock);
    if (!this.tutorial && d.clock <= 0) {
      if (d.isLadder) this._finishDrill(false);
      else { d.clock = 60; d.shots = 999; }   // 原作：时间到可以一直练
    }
    this._tickPlayers(dt, false);
    this._updateBall(dt);
  },

  _respawnDrillBall() {
    const s = this.state;
    if (!s || s.phase !== 'drill') return;
    const d = s.drill;
    if (d.isLadder) {
      d.shots -= 1;
      if (d.shots <= 0) { this._finishDrill(false); return; }
    }
    this._giveBall(0, true);
    s.players[0].x = d.startX;
    s.players[0].vx = 0;
    s.ball.respawn = -1;
  },

  _finishDrill(win) {
    const s = this.state;
    if (s.finished) return;
    s.finished = true;
    s.phase = 'gameOver';
    const d = s.drill;
    audio.play(win ? 'win' : 'lose', 0.9);
    if (win) fx.confetti(C.centerX, 220, 70);
    ads.noteStageClear();
    const payload = {
      win, mode: s.mode, stage: d.stage, makes: d.makes,
      target: d.target, reward: win ? d.reward : 0,
      score: s.score.slice(), stats: s.stats
    };
    analytics.custom(win ? 'stage_clear' : 'stage_fail', payload);
    this.emit('drillEnd', payload);
  },

  _finishMatch() {
    const s = this.state;
    if (s.finished) return;
    s.finished = true;
    s.phase = 'gameOver';
    const win = s.score[0] > s.score[1];
    const draw = s.score[0] === s.score[1];
    audio.play(win ? 'win' : 'lose', 0.9);
    if (win) fx.confetti(C.centerX, 200, 78);
    fx.flash(win ? '255,200,90' : '90,130,255', 0.35);
    ads.noteMatchEnd();
    if (win) analytics.win({ mode: s.mode, score: s.score.slice(), round: s.franchiseRound });
    else analytics.fail({ mode: s.mode, score: s.score.slice(), round: s.franchiseRound });
    this.emit('gameOver', {
      win, draw, mode: s.mode, score: s.score.slice(),
      stats: s.stats, round: s.franchiseRound,
      reward: win ? 120 : 40
    });
  },

  _banner(text, life) {
    if (!this.state) return;
    this.state.banner = text;
    this.state.bannerLife = life;
  },

  /* ---------------- 渲染 ---------------- */
  render(ctx) {
    const s = this.state;
    renderer.drawArena(ctx, this.time);
    if (!s) { renderer.drawVignette(ctx); return; }

    renderer.drawHoops(ctx);
    fx.drawBack(ctx);

    const shake = fx.getShake();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    for (const p of s.players.filter(Boolean)) renderer.drawPlayer(ctx, p);
    const b = s.ball;
    if (b && b.visible !== false && (b.state !== 'held' || !b.owner || !b.owner.char.paintedBall || b.owner.pose !== 'shoot'))
      renderer.drawBall(ctx, b);

    fx.drawFront(ctx);
    ctx.restore();

    if (s.phase === 'drill') renderer.drawDrillHud(ctx, {
      makes: s.drill.makes, target: s.drill.target || s.drill.makes, clock: s.drill.clock
    });
    else renderer.drawScoreboard(ctx, s);

    /* 阶段横幅 */
    if (s.bannerLife > 0) {
      const a = clamp(s.bannerLife * 2, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 52px Arial Black, Impact, sans-serif';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(6,10,28,0.9)';
      ctx.strokeText(s.banner, W / 2, 300);
      const g = ctx.createLinearGradient(0, 270, 0, 330);
      g.addColorStop(0, '#fff0bd'); g.addColorStop(1, '#ff9f2e');
      ctx.fillStyle = g;
      ctx.fillText(s.banner, W / 2, 300);
      ctx.restore();
    }

    renderer.drawVignette(ctx);
    fx.drawFlash(ctx, W, H);
  },

  /* 供 UI 读取的快照 */
  snapshot() {
    const s = this.state;
    if (!s) return null;
    return {
      mode: s.mode, phase: s.phase, quarter: s.quarter,
      clock: s.clock, score: s.score.slice(),
      players: s.players.filter(Boolean).map((p) => ({ id: p.id, name: p.char.name, hasBall: p.hasBall })),
      drill: s.drill
    };
  }
};
