/* ============================================================
 * Hoop Havoc: Court Kings — 全局配置
 * 所有可调参数集中在此，修改后刷新即生效（数值全部不写死在逻辑里）
 * ============================================================ */
window.HH_CONFIG = {
  /* ---- 基础信息 ---- */
  gameId: 'hoop-havoc',
  gameName: 'Hoop Havoc: Court Kings',
  /* 语言：'en' 英文（默认） / 'zh' 中文；也支持 ?lang=zh 临时覆盖 */
  language: 'en',
  shareUrl: 'https://pipygames.com/game/hoop-havoc',
  version: '1.0.0',

  /* ---- 画布（固定横屏 16:9，禁止竖屏） ---- */
  designWidth: 1280,
  designHeight: 720,
  background: '#050a1c',

  /* ---- 存档 ---- */
  save: { key: 'hh_hoop_havoc_save_v1' },

  /* ---- 场地几何（设计分辨率坐标） ---- */
  court: {
    floorY: 596,                 // 球员脚底基准线
    hoopY: 302,                  // 篮筐圆心高度
    hoopDrawH: 300,              // 篮架贴图绘制高度
    hoopDrawW: 183,              // 篮架贴图绘制宽度（比例 341/560）
    hoopLeftX: 20,               // 左篮架贴图左上角
    hoopRightX: 1077,            // 右篮架贴图左上角（水平镜像）
    hoopTopY: 176,               // 篮架贴图顶部
    rimOffsetX: 0.76,            // 贴图内篮筐圆心的横向比例
    rimOffsetY: 0.42,            // 贴图内篮筐圆心的纵向比例
    rimHalf: 40,                 // 篮筐半宽（碰撞用）
    rimNodeR: 6,                 // 篮筐两侧碰撞圆半径
    scoreWindow: 26,             // 球心与筐心的水平容差（判定进球）
    backboardGap: 48,            // 篮板相对筐心（朝底线方向）的距离
    threePointDist: 430,         // 出手点到篮筐水平距离 >= 此值算 3 分
    dunkRange: 108,              // 可扣篮的水平距离
    playerScale: 1.0,            // 球员精灵缩放
    centerX: 640,
  },

  /* ---- 物理（手感参数，严格对齐原作街机节奏） ---- */
  physics: {
    gravity: 2050,               // 球员重力 px/s^2
    moveAccel: 2900,             // 起步加速度
    moveMax: 355,                // 最大水平速度
    friction: 2400,              // 松键减速度
    airControl: 0.72,            // 空中操控系数
    jumpVel: 930,                // 起跳初速度（跳高约 211px）
    ballGravity: 1500,           // 篮球重力
    fixedStep: 1 / 120,          // 固定物理步长：保证不同帧率下投篮/碰撞判定一致
    maxSubSteps: 12,             // 单帧最大补算步数（后台切回防卡死）
    ballAirDrag: 0.9995,         // 空气阻力（每帧，按 60Hz 归一）
    ballBounce: 0.60,            // 落地反弹系数
    ballR: 16,                   // 篮球半径
    rimBounce: 0.56,             // 碰筐反弹系数
    backboardBounce: 0.62,       // 碰板反弹系数
    wallBounce: 0.55,            // 碰边线反弹系数
    pickupDist: 40,              // 拾球距离
    stealDist: 74,               // 抢断距离
    blockDist: 70,               // 盖帽距离
    dribbleBob: 5,               // 持球时球的上下浮动
  },

  /* ---- 比赛规则 ---- */
  match: {
    quarters: 4,
    quarterSeconds: 60,          // 每节 1:00
    points2: 2,
    points3: 3,
    overtimeSeconds: 30,
    tipoffPause: 0.85,           // 开球停顿
    afterScorePause: 0.90,       // 进球后重新发球停顿
    shotCooldown: 0.42,
    stealCooldown: 0.55,
    stealChanceBase: 0.62,       // 抢断基础成功率
    dunkGuaranteed: true,
    shotFlightMin: 0.68,
    shotFlightPerPx: 0.00072,
    shotFlightMax: 1.30,
    aiReactionBase: 0.24,        // AI 反应延迟（秒），难度越高越小
  },

  /* ---- 球员名单（4 基础 + 4 黄金传奇，属性 1..10） ---- */
  roster: [
    { id: 'volt',       name: 'VOLT',   zh: '电光',   sprite: 'volt',       color: '#59c8ff', speed: 8, jump: 7, shoot: 9, defense: 6, paintedBall: false },
    { id: 'titan',      name: 'TITAN',  zh: '巨神',   sprite: 'titan',      color: '#a978ff', speed: 5, jump: 6, shoot: 6, defense: 10, paintedBall: true },
    { id: 'nova',       name: 'NOVA',   zh: '星弧',   sprite: 'nova',       color: '#ff5fb8', speed: 10, jump: 8, shoot: 7, defense: 5, paintedBall: false },
    { id: 'rook',       name: 'ROOK',   zh: '新秀',   sprite: 'rook',       color: '#6ee08a', speed: 7, jump: 9, shoot: 8, defense: 6, paintedBall: false },
    { id: 'aurel',      name: 'AUREL',  zh: '金焰',   sprite: 'volt_gold',  color: '#ffcb52', speed: 9, jump: 8, shoot: 10, defense: 7, paintedBall: false, legend: true },
    { id: 'maxim',      name: 'MAXIM',  zh: '金塔',   sprite: 'titan_gold', color: '#ffd166', speed: 6, jump: 7, shoot: 8, defense: 10, paintedBall: true, legend: true },
    { id: 'sable',      name: 'SABLE',  zh: '金影',   sprite: 'nova_gold',  color: '#ffc85c', speed: 10, jump: 9, shoot: 9, defense: 7, paintedBall: false, legend: true },
    { id: 'zenith',     name: 'ZENITH', zh: '金顶',   sprite: 'rook_gold',  color: '#ffdc7a', speed: 8, jump: 10, shoot: 9, defense: 8, paintedBall: false, legend: true },
  ],
  /* 默认选项 */
  defaultPlayer: 'volt',
  defaultOpponent: 'titan',

  /* ---- 引导动画（按键执行后自动进入下一步） ---- */
  guide: {
    steps: ['move', 'jump', 'shoot', 'steal'],
    autoStartOnFirstMatch: true,
  },

  /* ---- 音频 ---- */
  audio: {
    masterVolume: 0.85,
    bgmVolume: 0.32,
    sfxVolume: 0.85,
    crowdVolume: 0.10,
  },
};
