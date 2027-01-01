/* 页边 · Margin — 启动 */
(function () {
  'use strict';
  var M = window.MarginApp;
  if (!M) return;
  function boot() {
    if (M.sync && M.sync.init) M.sync.init();
    if (M.pwa && M.pwa.init) M.pwa.init();
    M.init();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
