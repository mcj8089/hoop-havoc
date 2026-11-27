/* ============================================================
 * 广告 / 平台 SDK 配置
 * 线上 SDK 优先，加载失败自动回落本地 src/sdk/pipysdk.min.js
 * 目前尚无广告账号：enabled=false，界面不出现任何广告按钮，
 * 所有广告调用直接降级为「不展示且不发奖」，流程稳定无阻塞。
 * 拿到账号后把 enabled 改为 true 即可，业务代码零改动。
 * ============================================================ */
window.HH_ADS = {
  enabled: false,
  sdk: {
    src: 'https://pipygames.com/sdk/pipysdk.min.js',
    localSrc: 'src/sdk/pipysdk.min.js',
    gameId: 'hoop-havoc',
    timeoutMs: 3500
  },
  analytics: {
    enabled: true,
    debug: false,
    bufferSize: 200,
    storageKey: 'hh_events'
  },
  /* 广告位提前预置（与站方 SDK placement 约定一致） */
  slots: {
    revive:        { format: 'rewarded',     id: 'revive',        enabled: true,  maxPerRun: 1 },
    doubleCoins:   { format: 'rewarded',     id: 'doubleCoins',   enabled: true,  maxPerRun: 1 },
    stageClear:    { format: 'interstitial', id: 'stageClear',    enabled: true,  everyNStages: 3 },
    matchEnd:      { format: 'interstitial', id: 'gameOver',      enabled: false, everyNMatches: 3 },
  },
  provider: 'pipygames',   // 只走站方广告桥，不接 Poki / CrazyGames 等第三方
  mockText: 'AD BREAK',
};
