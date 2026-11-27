/* ============================================================
 * 画面渲染：球馆背景 / 篮架 / 球员 / 篮球 / 记分牌 / 氛围光
 * 所有角色与场景均为原创手绘位图，绝不使用几何图形拼接
 * ============================================================ */
import { img, poseImage } from './assets.js';
import { fx } from './fx.js';
import { i18n } from '../core/i18n.js';
import { clamp, rand } from '../core/utils.js';

const CFG = window.HH_CONFIG;
const C = CFG.court;
const W = CFG.designWidth;
const H = CFG.designHeight;

/* 观众席零星闪光点（程序生成的氛围，不是几何占位 UI） */
let twinkles = null;
function initTwinkles() {
  twinkles = [];
  for (let i = 0; i < 46; i++) {
    twinkles.push({ x: rand(30, W - 30), y: rand(40, 400), p: rand(0, 6.28), s: rand(0.6, 2.0) });
  }
}

export const renderer = {
  drawArena(ctx, time) {
    const bg = img('arena');
    if (bg) {
      ctx.drawImage(bg, 0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#101a48'); g.addColorStop(0.7, '#251543'); g.addColorStop(1, '#b45c19');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    /* 木地板暖光 + 边缘压暗，制造层次 */
    const fg = ctx.createLinearGradient(0, C.floorY - 130, 0, H);
    fg.addColorStop(0, 'rgba(255,150,40,0)');
    fg.addColorStop(0.42, 'rgba(255,146,36,0.10)');
    fg.addColorStop(1, 'rgba(120,40,0,0.20)');
    ctx.fillStyle = fg; ctx.fillRect(0, C.floorY - 130, W, H - C.floorY + 130);

    const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.26, W / 2, H * 0.46, H * 0.92);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(3,5,20,0.48)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    /* 观众席相机闪光 */
    if (!twinkles) initTwinkles();
    ctx.save();
    for (const t of twinkles) {
      const a = 0.16 + 0.34 * Math.pow(Math.max(0, Math.sin(time * 1.7 + t.p)), 8);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#dceaff';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    /* 缓慢扫过的舞台光束 */
    const sweepX = W * (0.5 + 0.36 * Math.sin(time * 0.28));
    const sg = ctx.createLinearGradient(sweepX - 150, 0, sweepX + 150, 0);
    sg.addColorStop(0, 'rgba(120,170,255,0)');
    sg.addColorStop(0.5, 'rgba(150,190,255,0.055)');
    sg.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(sweepX - 150, 0, 300, C.floorY - 40);
  },

  hoopRimX(side) {
    if (side === 0) return C.hoopLeftX + C.rimOffsetX * C.hoopDrawW;
    return C.hoopRightX + (1 - C.rimOffsetX) * C.hoopDrawW;
  },
  rimY() { return C.hoopTopY + C.rimOffsetY * C.hoopDrawH; },

  drawHoops(ctx) {
    const im = img('hoop');
    if (!im) return;
    const w = C.hoopDrawW, h = C.hoopDrawH;
    ctx.save();
    ctx.drawImage(im, C.hoopLeftX, C.hoopTopY, w, h);
    ctx.restore();
    ctx.save();
    ctx.translate(C.hoopRightX + w, C.hoopTopY);
    ctx.scale(-1, 1);
    ctx.drawImage(im, 0, 0, w, h);
    ctx.restore();

    /* 篮筐内圈的暖光，强化立体感 */
    for (const side of [0, 1]) {
      const rx = this.hoopRimX(side), ry = this.rimY();
      const g = ctx.createRadialGradient(rx, ry + 6, 4, rx, ry + 6, 62);
      g.addColorStop(0, 'rgba(255,146,42,0.20)');
      g.addColorStop(1, 'rgba(255,146,42,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(rx, ry + 6, 62, 0, Math.PI * 2); ctx.fill();
    }
  },

  drawShadow(ctx, x, floorY, height, width = 44) {
    const k = clamp(1 - height / 340, 0.28, 1);
    ctx.save();
    ctx.globalAlpha = 0.42 * k;
    const g = ctx.createRadialGradient(x, floorY + 3, 2, x, floorY + 3, width * k);
    g.addColorStop(0, 'rgba(14,6,0,0.85)');
    g.addColorStop(1, 'rgba(14,6,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, floorY + 3, width * k, 11 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  drawPlayer(ctx, p) {
    const im = poseImage(p.char.sprite, p.pose);
    if (!im) return;
    const s = C.playerScale;
    const w = im.width * s, h = im.height * s;
    const bob = p.onGround && Math.abs(p.vx) > 40 ? Math.sin(p.animTime * 18) * 2 : 0;
    const squash = p.squash || 1;

    this.drawShadow(ctx, p.x, C.floorY, C.floorY - p.y, 46);

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.scale(p.facing * squash, 1 / squash);
    /* 持球时的暖色轮廓光 */
    if (p.hasBall) {
      ctx.shadowColor = 'rgba(255,174,60,0.75)';
      ctx.shadowBlur = 18;
    }
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.shadowBlur = 0;
    ctx.restore();

    /* 脚下fast-break 速度线（仅高速时） */
    if (Math.abs(p.vx) > 250 && p.onGround) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#ffd9a0';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const yy = p.y - 14 - i * 13;
        ctx.beginPath();
        ctx.moveTo(p.x - p.facing * (28 + i * 9), yy);
        ctx.lineTo(p.x - p.facing * (58 + i * 16), yy);
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  drawBall(ctx, ball) {
    const im = img('ball');
    if (!im) return;
    const r = ball.r || 16;
    const d = r * 2.25;
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.angle || 0);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(im, -d / 2, -d / 2, d, d);
    ctx.restore();
  },

  drawScoreboard(ctx, st) {
    const im = img('scoreboard');
    const w = 300, h = w * (im ? im.height / im.width : 0.916);
    const x = W / 2 - w / 2, y = -16;
    if (im) ctx.drawImage(im, x, y, w, h);

    /* 屏幕区域（贴图比例 0.29..0.83 / 0.28..0.77） */
    const cx = x + w * 0.56;
    const sy = y + h * 0.28, sh = h * 0.49;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const minutes = Math.floor(Math.max(0, st.clock) / 60);
    const secs = Math.ceil(Math.max(0, st.clock) % 60);
    const timeStr = minutes + ':' + String(secs === 60 ? 59 : secs).padStart(2, '0');
    ctx.font = '900 34px Arial Black, Impact, sans-serif';
    ctx.shadowColor = '#ffe45c'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffe23d';
    ctx.fillText(timeStr, cx, sy + sh * 0.22);
    ctx.shadowBlur = 0;

    ctx.font = '800 11px Arial, sans-serif';
    ctx.fillStyle = '#ff9b3d';
    ctx.letterSpacing = '1px';
    ctx.fillText((st.overtime ? i18n.t('overtime') : i18n.quarter(st.quarter)).toUpperCase(), cx, sy + sh * 0.40);

    ctx.font = '900 46px Arial Black, Impact, sans-serif';
    ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff4b32';
    ctx.fillText(String(st.score[0]).padStart(2, '0'), cx - 56, sy + sh * 0.73);
    ctx.fillText(String(st.score[1]).padStart(2, '0'), cx + 56, sy + sh * 0.73);
    ctx.shadowBlur = 0;

    ctx.font = '800 9px Arial, sans-serif';
    ctx.fillStyle = '#7fd7ff';
    ctx.fillText(i18n.t('tryLabel'), cx - 56, sy + sh * 0.95);
    ctx.fillText(i18n.t('stopLabel'), cx + 56, sy + sh * 0.95);
    ctx.restore();
  },

  /* 训练/天梯模式的画面内计数条（DOM 之外，随舞台等比缩放） */
  drawDrillHud(ctx, st) {
    const bw = 420, bh = 58, bx = W / 2 - bw / 2, by = 14;
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,34,0.82)';
    ctx.strokeStyle = 'rgba(255,160,60,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 12); else ctx.rect(bx, by, bw, bh);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 20px Arial Black, Impact, sans-serif';
    ctx.fillStyle = '#ffd55c';
    ctx.fillText(i18n.t('makes') + '  ' + st.makes + ' / ' + st.target, bx + bw * 0.28, by + bh / 2);
    ctx.fillStyle = '#8ee0ff';
    ctx.fillText(i18n.t('timeLeft') + '  ' + Math.ceil(st.clock), bx + bw * 0.73, by + bh / 2);
    ctx.restore();
  },

  drawVignette(ctx) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.86);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,4,16,0.34)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
};
