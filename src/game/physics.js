/* ============================================================
 * 纯物理工具：抛物线求解、圆碰撞、反弹
 * 不含状态，方便单独调手感 / 单测
 * ============================================================ */
import { clamp } from '../core/utils.js';

const P = window.HH_CONFIG.physics;

/** 求把球从 (x0,y0) 送到 (x1,y1) 的初速度（给定飞行时间与重力） */
export function solveArc(x0, y0, x1, y1, t, g) {
  return {
    vx: (x1 - x0) / t,
    vy: (y1 - y0 - 0.5 * g * t * t) / t
  };
}

/** 选择飞行时间：越远越久，但限制在手感区间 */
export function flightTime(dx, cfg) {
  return clamp(cfg.shotFlightMin + Math.abs(dx) * cfg.shotFlightPerPx,
    cfg.shotFlightMin, cfg.shotFlightMax);
}

/** 球与圆形碰撞体（篮筐两侧）碰撞，返回是否碰撞 */
export function collideCircle(ball, cx, cy, r, restitution) {
  const dx = ball.x - cx, dy = ball.y - cy;
  const d = Math.hypot(dx, dy);
  const minD = ball.r + r;
  if (d >= minD || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  /* 推出穿透 */
  const pen = minD - d;
  ball.x += nx * pen;
  ball.y += ny * pen;
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= (1 + restitution) * dot * nx;
    ball.vy -= (1 + restitution) * dot * ny;
    ball.vx *= 0.92;
    ball.vy *= 0.92;
  }
  return true;
}

/** 球与地面 */
export function collideFloor(ball, floorY, cfg) {
  if (ball.y + ball.r < floorY) return false;
  ball.y = floorY - ball.r;
  if (ball.vy > 0) {
    ball.vy = -ball.vy * cfg.ballBounce;
    ball.vx *= 0.86;
    if (Math.abs(ball.vy) < 60) ball.vy = 0;
    return true;
  }
  return false;
}

/** 球与左右边线 */
export function collideWalls(ball, minX, maxX, cfg) {
  let hit = false;
  if (ball.x - ball.r < minX) { ball.x = minX + ball.r; ball.vx = Math.abs(ball.vx) * cfg.wallBounce; hit = true; }
  if (ball.x + ball.r > maxX) { ball.x = maxX - ball.r; ball.vx = -Math.abs(ball.vx) * cfg.wallBounce; hit = true; }
  return hit;
}

/** 球与篮板（竖直平面，只在篮板高度范围内生效） */
export function collideBackboard(ball, planeX, topY, bottomY, cfg) {
  if (ball.y < topY || ball.y > bottomY) return false;
  const movingOut = (planeX < 640 && ball.vx < 0) || (planeX > 640 && ball.vx > 0);
  if (!movingOut) return false;
  const reached = (planeX < 640 && ball.x - ball.r <= planeX) ||
    (planeX > 640 && ball.x + ball.r >= planeX);
  if (!reached) return false;
  ball.x = planeX < 640 ? planeX + ball.r : planeX - ball.r;
  ball.vx = -ball.vx * cfg.backboardBounce;
  ball.vy *= 0.9;
  return true;
}

/** 空气阻力 + 重力积分（半隐式欧拉） */
export function integrate(ball, dt) {
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.vy += P.ballGravity * dt;
  ball.vx *= Math.pow(P.ballAirDrag, dt * 60);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.angle += (ball.vx / Math.max(20, P.ballR)) * dt * 0.9;
}

/** 线段下穿检测（球心从上往下穿过篮筐平面） */
export function crossedDown(ball, planeY) {
  return ball.vy > 0 && ball.prevY <= planeY && ball.y > planeY;
}
