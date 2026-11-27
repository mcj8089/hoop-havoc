/* ============================================================
 * 资源加载：开发版读相对路径，single.html 读内联 base64 映射
 * 所有图片均为原创 AI 生成并经色度键处理的干净透明 PNG
 * ============================================================ */
const P = 'assets/images/';

export const STATIC_ASSETS = {
  arena: P + 'bg-arena.jpg',
  menu: P + 'bg-menu.jpg',
  ball: P + 'ball.png',
  hoop: P + 'hoop.png',
  button: P + 'ui_button.png',
  panel: P + 'ui_panel.png',
  scoreboard: P + 'ui_scoreboard.png',
  crest: P + 'crest.png',
  trophy: P + 'trophy.png',
  hand: P + 'hand.png',
  keycap: P + 'keycap.png',
  favicon: P + 'favicon.png'
};

export const POSES = ['idle', 'run', 'jump', 'shoot', 'dunk', 'defend'];
export const SPRITES = ['volt', 'titan', 'nova', 'rook',
  'volt_gold', 'titan_gold', 'nova_gold', 'rook_gold'];

export const images = {};
export const charImages = {};

export function assetUrl(path) {
  const map = window.HH_IMAGE_DATA;
  return (map && map[path]) ? map[path] : path;
}

function loadOne(path) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => { console.warn('[HH] image missing:', path); resolve(null); };
    im.src = assetUrl(path);
  });
}

export async function loadAssets(onProgress) {
  const jobs = [];
  for (const key in STATIC_ASSETS) {
    jobs.push({ key, path: STATIC_ASSETS[key], target: images });
  }
  SPRITES.forEach((sp) => {
    charImages[sp] = {};
    POSES.forEach((pose) => {
      jobs.push({ key: pose, path: P + 'char/' + sp + '/' + pose + '.png', target: charImages[sp] });
    });
    jobs.push({ key: 'portrait', path: P + 'char/' + sp + '/portrait.png', target: charImages[sp] });
  });

  let done = 0;
  const total = jobs.length;
  /* 并发加载，进度回调用于开屏动画 */
  await Promise.all(jobs.map(async (j) => {
    j.target[j.key] = await loadOne(j.path);
    done += 1;
    if (onProgress) onProgress(done / total);
  }));
  return images;
}

export function img(name) { return images[name] || null; }
export function poseImage(sprite, pose) {
  const set = charImages[sprite] || charImages.volt || {};
  return set[pose] || set.idle || null;
}
export function portraitImage(sprite) {
  const set = charImages[sprite] || {};
  return set.portrait || null;
}
