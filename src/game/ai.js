/* ============================================================
 * AI 对手：反应延迟 + 站位 + 出手时机 + 抢断/盖帽
 * 难度来自 config/levels.js，逐级提升反应、侵略性与命中率
 * 输出 intent（与键盘输入同构），不直接改玩家状态
 * ============================================================ */
import { clamp, rand, chance } from '../core/utils.js';

const CFG = window.HH_CONFIG;
const L = window.HH_LEVELS;

export function difficultyParams(level) {
  const i = clamp(Math.round((level - 1) * 0.9), 0, 9);
  const d = L.difficulty;
  return {
    reaction: d.reaction[i],
    aggression: d.aggression[i],
    accuracy: d.accuracy[i],
    level: level
  };
}

export function createAI(level) {
  return {
    params: difficultyParams(level),
    think: 0,
    holdJump: false,
    wantShoot: false,
    shootDelay: 0,
    drift: rand(-40, 40),
    jitter: 0
  };
}

/** @returns {{left:boolean,right:boolean,jump:boolean,shoot:boolean,steal:boolean}} */
export function aiUpdate(ai, p, opp, ball, ctx, dt) {
  const intent = { left: false, right: false, jump: false, shoot: false, steal: false };
  if (p.stun > 0) return intent;

  const P = ai.params;
  ai.think -= dt;
  ai.jitter -= dt;
  if (ai.jitter <= 0) { ai.drift = rand(-55, 55); ai.jitter = rand(0.5, 1.4); }

  const hoopX = ctx.hoopX(p.attackSide);
  const toHoop = hoopX - p.x;
  const hoopDist = Math.abs(toHoop);
  const dirToHoop = Math.sign(toHoop) || 1;

  if (p.hasBall) {
    /* 进攻：推进到自己舒服的出手距离 */
    const sweet = 250 + p.char.shoot * 16 + ai.drift;
    if (hoopDist > sweet + 45) {
      if (dirToHoop > 0) intent.right = true; else intent.left = true;
    } else if (hoopDist < 120) {
      /* 太贴身，后撤一点再起手 */
      if (dirToHoop > 0) intent.left = true; else intent.right = true;
    }

    /* 起跳 -> 顶点附近出手 */
    if (hoopDist < sweet + 130 || hoopDist < CFG.court.dunkRange + 40) {
      if (p.onGround && ai.think <= 0) {
        intent.jump = true;
        ai.wantShoot = true;
        ai.shootDelay = rand(0.13, 0.26) + P.reaction * 0.5;
        ai.think = rand(0.5, 1.0);
      }
    }
    if (ai.wantShoot) {
      ai.shootDelay -= dt;
      if (ai.shootDelay <= 0) {
        intent.shoot = true;
        ai.wantShoot = false;
        ai.think = rand(0.5, 0.9);
      }
    }
  } else if (opp && opp.hasBall) {
    /* 防守：贴身 + 时机性抢断 / 起跳封盖 */
    const dx = opp.x - p.x;
    const target = opp.x - Math.sign(opp.facing || 1) * 34;
    if (Math.abs(target - p.x) > 16) {
      if (target > p.x) intent.right = true; else intent.left = true;
    }
    if (ai.think <= 0) {
      ai.think = P.reaction * rand(0.8, 1.5);
      if (Math.abs(dx) < 96 && chance(P.aggression * 0.55)) intent.steal = true;
      if (opp.vy < -60 || !opp.onGround) {
        if (Math.abs(dx) < 110 && chance(P.aggression * 0.7)) intent.jump = true;
      }
    }
  } else {
    /* 争抢自由球 */
    const bx = ball ? ball.x : CFG.court.centerX;
    if (Math.abs(bx - p.x) > 18) {
      if (bx > p.x) intent.right = true; else intent.left = true;
    }
    if (ball && ball.y > CFG.court.floorY - 150 && Math.abs(bx - p.x) < 90 && ai.think <= 0) {
      intent.steal = true;   // 顺手拨球
      ai.think = 0.4;
    }
  }

  /* 别走出界 */
  if (p.x < 90) { intent.left = false; intent.right = true; }
  if (p.x > CFG.designWidth - 90) { intent.right = false; intent.left = true; }
  return intent;
}
