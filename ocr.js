/* 页边 · Margin — 本地图片文字识别（Tesseract.js 懒加载、自托管，照片不上传） */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;

  var CDN = {
    js: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    worker: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    core: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    lang: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int'
  };

  var scriptPromise = null;
  var worker = null;
  var workerPromise = null;
  var activeLog = null;

  function abs(path) {
    try { return new URL(path, document.baseURI).href; } catch (e) { return path; }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(window.Tesseract); };
      s.onerror = function () { s.remove(); reject(new Error('OCR 引擎脚本加载失败')); };
      document.head.appendChild(s);
    });
  }

  function loadLib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!scriptPromise) {
      var local = /^https?:$/.test(location.protocol);
      scriptPromise = (local
        ? loadScript(abs('vendor/tesseract/tesseract.min.js')).catch(function () { return loadScript(CDN.js); })
        : loadScript(CDN.js)
      ).catch(function (err) {
        scriptPromise = null;
        throw err;
      });
    }
    return scriptPromise;
  }

  function workerOptions(useLocal) {
    if (useLocal) {
      return {
        workerPath: abs('vendor/tesseract/worker.min.js'),
        corePath: abs('vendor/tesseract'),
        langPath: abs('vendor/tesseract/lang'),
        workerBlobURL: true
      };
    }
    return {
      workerPath: CDN.worker,
      corePath: CDN.core,
      langPath: CDN.lang,
      workerBlobURL: true
    };
  }

  function createWorker(useLocal) {
    return loadLib().then(function (Tess) {
      var opts = workerOptions(useLocal);
      opts.logger = function (m) { if (activeLog) { try { activeLog(m); } catch (e) { /* ignore */ } } };
      opts.errorHandler = function () { /* 错误通过 promise 返回 */ };
      return Tess.createWorker('eng', 1, opts);
    }).then(function (w) {
      return Promise.resolve(w.setParameters({
        tessedit_pageseg_mode: '6',
        preserve_interword_spaces: '1'
      })).catch(function () { /* 参数不兼容时继续 */ }).then(function () { return w; });
    });
  }

  function getWorker() {
    if (!workerPromise) {
      var useLocal = /^https?:$/.test(location.protocol);
      var p = useLocal
        ? createWorker(true).catch(function () { return createWorker(false); })
        : createWorker(false);
      workerPromise = p.then(function (w) {
        worker = w;
        return w;
      }).catch(function (err) {
        worker = null;
        workerPromise = null;
        throw err;
      });
    }
    return workerPromise;
  }

  function cancel() {
    var w = worker;
    worker = null;
    workerPromise = null;
    activeLog = null;
    if (w && w.terminate) {
      try { w.terminate(); } catch (e) { /* ignore */ }
    }
  }

  function enhanceCanvas(canvas) {
    try {
      var w = canvas.width, h = canvas.height;
      if (!w || !h) return canvas;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      var img = ctx.getImageData(0, 0, w, h);
      var d = img.data, n = w * h;
      var hist = new Uint32Array(256);
      var i, p;
      for (i = 0, p = 0; i < n; i++, p += 4) {
        var g = Math.round(d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114);
        d[p] = d[p + 1] = d[p + 2] = g;
        hist[g]++;
      }
      var loCut = Math.floor(n * 0.02), hiCut = Math.floor(n * 0.02);
      var acc = 0, lo = 0, hi = 255;
      for (i = 0; i < 256; i++) { acc += hist[i]; if (acc > loCut) { lo = i; break; } }
      acc = 0;
      for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc > hiCut) { hi = i; break; } }
      if (hi - lo < 24) { lo = 0; hi = 255; }
      var span = hi - lo;
      var lut = new Uint8Array(256);
      for (i = 0; i < 256; i++) {
        var v = Math.round((i - lo) * 255 / span);
        lut[i] = v < 0 ? 0 : (v > 255 ? 255 : v);
      }
      for (i = 0, p = 0; i < n; i++, p += 4) {
        var nv = lut[d[p]];
        d[p] = d[p + 1] = d[p + 2] = nv;
        d[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) { /* 无法处理像素时直接用原图识别 */ }
    return canvas;
  }

  function cleanText(raw) {
    var text = String(raw == null ? '' : raw).replace(/\r\n?/g, '\n');
    var lines = text.split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); });
    var paras = [], cur = [];
    function flush() {
      if (cur.length) {
        paras.push(cur.join(' ').replace(/\s+([,.;:!?])/g, '$1'));
        cur = [];
      }
    }
    lines.forEach(function (line) {
      if (!line) { flush(); return; }
      if (cur.length && /-$/.test(cur[cur.length - 1]) && /^[a-z]/.test(line)) {
        cur[cur.length - 1] = cur[cur.length - 1].slice(0, -1) + line;
      } else {
        cur.push(line);
      }
    });
    flush();
    return paras.join('\n\n').trim();
  }

  function recognize(canvas, onProgress) {
    activeLog = function (m) { if (onProgress) onProgress(m || {}); };
    return getWorker().then(function (w) {
      return w.recognize(canvas);
    }).then(function (res) {
      var data = (res && res.data) || {};
      return {
        text: cleanText(data.text || ''),
        confidence: typeof data.confidence === 'number' ? data.confidence : 0
      };
    }).catch(function (err) {
      var msg = String((err && err.message) || err || '');
      if (/terminate|cancel/i.test(msg)) throw new Error('已取消识别');
      if (/fetch|network|load|importScripts|Failed/i.test(msg)) throw new Error('识别引擎或语言模型加载失败');
      throw new Error(msg || '识别失败');
    });
  }

  M.ocr = {
    recognize: recognize,
    enhanceCanvas: enhanceCanvas,
    cleanText: cleanText,
    cancel: cancel
  };
})();
