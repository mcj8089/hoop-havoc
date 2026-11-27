/* ============================================================
 * 关卡 / 赛程配置
 *  - ladder：60 关投篮挑战阶梯（逐关加难度，满足 >=50 关）
 *  - franchise：原作 17 场淘汰锦标赛（一场定胜负，输了即结束）
 *  - quickMatch / twoPlayer / practice：无关卡限制的常规模式
 * 所有数值为数据，逻辑只读，不写死在引擎里
 * ============================================================ */
window.HH_LEVELS = (function () {
  /* 60 关投篮挑战：目标命中数、时限、出手点距离、奖励 */
  var ladder = [];
  for (var i = 1; i <= 60; i++) {
    var tier = Math.floor((i - 1) / 10);           // 0..5 六个段位
    ladder.push({
      stage: i,
      tier: tier,
      target: 2 + Math.floor(i / 4) + tier,        // 需要命中的球数
      seconds: Math.max(30, 60 - Math.floor(i / 4)),
      startX: 300 + (i % 5) * 78,                  // 出手位置（左侧半场）
      shots: 8 + Math.floor(i / 6),                // 可用球数
      reward: 20 + i * 6,
      label: 'STAGE ' + String(i).padStart(2, '0')
    });
  }

  /* 原作 17 场锦标赛：对手依次变强，AI 难度逐级上升 */
  var pool = ['rook', 'volt', 'nova', 'titan', 'aurel', 'sable', 'maxim', 'zenith'];
  var franchise = [];
  for (var j = 1; j <= 17; j++) {
    franchise.push({
      round: j,
      opponent: pool[(j - 1) % pool.length],
      difficulty: 1 + (j - 1) * 0.55,             // 1 .. 9.8
      reward: 80 + j * 35,
      label: 'ROUND ' + String(j).padStart(2, '0')
    });
  }

  return {
    ladder: ladder,
    ladderCount: ladder.length,
    franchise: franchise,
    franchiseRounds: franchise.length,
    /* 难度 -> AI 行为参数 */
    difficulty: {
      reaction: [0.34, 0.30, 0.27, 0.24, 0.21, 0.18, 0.15, 0.13, 0.11, 0.09],
      aggression: [0.35, 0.42, 0.49, 0.56, 0.63, 0.70, 0.76, 0.82, 0.88, 0.94],
      accuracy: [0.52, 0.58, 0.64, 0.70, 0.76, 0.81, 0.86, 0.90, 0.94, 0.97]
    }
  };
})();
