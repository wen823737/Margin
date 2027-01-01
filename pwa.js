/* 页边 · Margin — PWA：安装引导与离线外壳缓存 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;

  var deferred = null;
  var listeners = [];
  var initDone = false;

  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) { /* ignore */ }
    return window.navigator.standalone === true;
  }

  function canInstall() { return !!deferred && !isStandalone(); }

  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent || ''); }
  function isAndroid() { return /android/i.test(navigator.userAgent || ''); }

  function installHint() {
    if (isStandalone()) return '已作为独立应用运行。';
    if (deferred) return '点“安装到手机 / 电脑”按钮即可安装；安装后可离线打开已缓存的内容。';
    if (isIOS()) return 'iPhone / iPad：用 Safari 打开，点“分享”→“添加到主屏幕”。';
    if (isAndroid()) return '安卓：点浏览器右上角菜单 →“安装应用”或“添加到主屏幕”。';
    return '电脑：点地址栏右侧的安装图标，或浏览器菜单里的“安装页边”；手机同理。';
  }

  function snapshot() {
    return { canInstall: canInstall(), installed: isStandalone(), hint: installHint() };
  }

  function emit() {
    var st = snapshot();
    listeners.slice().forEach(function (fn) {
      try { fn(st); } catch (e) { /* ignore */ }
    });
  }

  function registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      try {
        if (reg && reg.update) {
          var p = reg.update();
          if (p && typeof p.catch === 'function') p.catch(function () { /* 离线时忽略 */ });
        }
      } catch (e) { /* ignore */ }
    }).catch(function () { /* 注册失败不影响在线使用 */ });
  }

  function init() {
    if (initDone) return;
    initDone = true;

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      emit();
    });
    window.addEventListener('appinstalled', function () {
      deferred = null;
      emit();
      if (M.showToast) M.showToast('已安装到桌面');
    });
    try {
      var mq = window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
      if (mq && mq.addEventListener) mq.addEventListener('change', emit);
      else if (mq && mq.addListener) mq.addListener(emit);
    } catch (e) { /* ignore */ }

    if (document.readyState === 'complete') registerSW();
    else window.addEventListener('load', registerSW);

    emit();
  }

  function promptInstall() {
    if (!deferred) {
      if (M.showToast) M.showToast(installHint());
      return Promise.resolve(false);
    }
    var ev = deferred;
    deferred = null;
    try { ev.prompt(); } catch (e) { /* ignore */ }
    return Promise.resolve(ev.userChoice).then(function (choice) {
      emit();
      return !!(choice && choice.outcome === 'accepted');
    }).catch(function () {
      emit();
      return false;
    });
  }

  M.pwa = {
    init: init,
    canInstall: canInstall,
    isStandalone: isStandalone,
    installHint: installHint,
    promptInstall: promptInstall,
    refresh: emit,
    onChange: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }
  };
})();
