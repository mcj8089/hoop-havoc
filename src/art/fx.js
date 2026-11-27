/* ============================================================
 * 粒子 / 演出效果：火花、尘土、彩带、球尾迹、得分飘字、震屏、闪光
 * 全部为程序绘制（非几何占位角色），叠加在原创位图之上
 * ============================================================ */
import { rand, randInt, clamp } from '../core/utils.js';

let parts = [];
let popups = [];
let trails = [];
let shakeAmount = 0;
let shakeTime = 0;
let flashTime = 0;
let flashColor = '255,190,80';

export const fx = {
  clear() { parts = []; popups = []; trails = []; shakeAmount = 0; shakeTime = 0; flashTime = 0; },

  spark(x, y, color, count = 12, power = 240) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2), s = rand(0.35, 1) * power;
      parts.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        life: rand(0.30, 0.72), max: 0.72, size: rand(2.5, 6),
        color: color || '#ffb638', grav: 620, kind: 'spark', rot: rand(0, 6), spin: rand(-8, 8)
      });
    }
  },

  dust(x, y, count = 7) {
    for (let i = 0; i < count; i++) {
      parts.push({
        x: x + rand(-18, 18), y: y - rand(0, 5),
        vx: rand(-120, 120), vy: rand(-130, -30),
        life: rand(0.22, 0.5), max: 0.5, size: rand(5, 13),
        color: '#ffd9a0', grav: 90, kind: 'dust', rot: 0, spin: 0
      });
    }
  },

  confetti(x, y, count = 46) {
    const cols = ['#ff8a2b', '#ffd34d', '#56d8ff', '#ff5fb8', '#8affc1', '#ffffff'];
    for (let i = 0; i < count; i++) {
      parts.push({
        x: x + rand(-140, 140), y: y - rand(0, 90),
        vx: rand(-190, 190), vy: rand(-420, -160),
        life: rand(1.1, 2.2), max: 2.2, size: rand(5, 11),
        color: cols[randInt(0, cols.length - 1)], grav: 520, kind: 'confetti',
        rot: rand(0, 6), spin: rand(-11, 11)
      });
    }
  },

  swish(x, y) {
    for (let i = 0; i < 16; i++) {
      parts.push({
        x: x + rand(-24, 24), y: y + rand(-6, 16),
        vx: rand(-70, 70), vy: rand(80, 240),
        life: rand(0.35, 0.75), max: 0.75, size: rand(2, 5),
        color: '#eaf6ff', grav: 380, kind: 'spark', rot: 0, spin: 0
      });
    }
  },

  trail(x, y, r, color) {
    trails.push({ x, y, r, color: color || '255,150,40', life: 0.26, max: 0.26 });
    if (trails.length > 34) trails.shift();
  },

  popup(text, x, y, color = '#ffd34d', size = 42) {
    popups.push({ text, x, y, color, size, life: 1.15, max: 1.15, vy: -78 });
  },

  shake(amount = 9, time = 0.28) {
    shakeAmount = Math.max(shakeAmount, amount);
    shakeTime = Math.max(shakeTime, time);
  },

  flash(color = '255,190,80', time = 0.24) { flashColor = color; flashTime = time; },

  update(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.rot += p.spin * dt;
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.life -= dt;
      if (p.life <= 0) { popups.splice(i, 1); continue; }
      p.y += p.vy * dt;
      p.vy *= 0.94;
    }
    for (let i = trails.length - 1; i >= 0; i--) {
      trails[i].life -= dt;
      if (trails[i].life <= 0) trails.splice(i, 1);
    }
    if (shakeTime > 0) { shakeTime -= dt; if (shakeTime <= 0) shakeAmount = 0; }
    if (flashTime > 0) flashTime -= dt;
  },

  getShake() {
    if (shakeTime <= 0) return { x: 0, y: 0 };
    const k = clamp(shakeTime / 0.28, 0, 1) * shakeAmount;
    return { x: rand(-k, k), y: rand(-k, k) };
  },

  drawBack(ctx) {
    /* 球尾迹画在球员之后、球之前 */
    for (const t of trails) {
      const a = t.life / t.max;
      ctx.save();
      ctx.globalAlpha = a * 0.38;
      const g = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r * 2.1);
      g.addColorStop(0, 'rgba(' + t.color + ',0.85)');
      g.addColorStop(1, 'rgba(' + t.color + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r * 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  },

  drawFront(ctx) {
    for (const p of parts) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * (p.kind === 'dust' ? 0.4 : 0.95);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.shadowBlur = p.kind === 'spark' ? 12 : 0;
      ctx.shadowColor = p.color;
      if (p.kind === 'confetti') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.kind === 'dust') { ctx.beginPath(); ctx.arc(0, 0, p.size * (1.4 - a * 0.4), 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, p.size * a, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    for (const p of popups) {
      const t = 1 - p.life / p.max;
      const scale = t < 0.18 ? 0.6 + t * 2.4 : 1.03 - (t - 0.18) * 0.08;
      ctx.save();
      ctx.globalAlpha = clamp(p.life / 0.35, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + p.size + 'px Arial Black, Impact, sans-serif';
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(8,12,32,0.92)';
      ctx.strokeText(p.text, 0, 0);
      const g = ctx.createLinearGradient(0, -p.size / 2, 0, p.size / 2);
      g.addColorStop(0, '#fff3c4'); g.addColorStop(1, p.color);
      ctx.fillStyle = g;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  },

  drawFlash(ctx, W, H) {
    if (flashTime <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(flashTime / 0.24, 0, 1) * 0.30;
    ctx.fillStyle = 'rgb(' + flashColor + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
};
