/* ============================================================
 * 域名锁：仅白名单域名可正常运行
 * 其他域名：加载完成后等待 3 秒自动跳转 redirectUrl
 * 本地 localhost / 127.0.0.1 / file://（双击 single.html）放行
 * ============================================================ */
window.HH_DOMAINS = {
  enabled: true,
  whitelist: [
    'localhost', '127.0.0.1', '::1',
    'pipygames.com', 'www.pipygames.com'
  ],
  redirectUrl: 'https://pipygames.com',
  redirectDelay: 3000,
  allowFileProtocol: true,
  /* 调试用：?host=evil.com 可模拟非法域名（不影响真实上线） */
  debugHostParam: 'host'
};
