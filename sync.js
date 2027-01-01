/* 页边 · Margin — 学习记录多设备同步（逐条时间戳合并；支持同源 /api/sync 与 GitHub Gist） */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;

  var K = M.K;
  var CFG_KEY = K.sync || 'margin.sync.v1';
  var META_KEY = K.syncMeta || 'margin.sync.meta.v1';
  var DATA_KEYS = [K.vocab, K.drafts, K.read, K.listened, K.font];
  var GIST_FILE = 'margin-sync-v1.json';
  var GIST_DESC = '页边 Margin 学习记录同步（请勿删除；secret gist）';
  var GH_API = 'https://api.github.com';
  var ROOM_RE = /^[A-Za-z0-9_-]{6,80}$/;

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function nowMs() { return Date.now(); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function trimStr(v) { return String(v == null ? '' : v).trim(); }

  function randomId(bytes) {
    var n = bytes || 16;
    var arr = new Uint8Array(n);
    try { window.crypto.getRandomValues(arr); }
    catch (e) { for (var i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256); }
    var s = '';
    for (var j = 0; j < arr.length; j++) s += String.fromCharCode(arr[j]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function validRoom(code) { return ROOM_RE.test(trimStr(code)); }

  function defaultProvider() {
    var h = location.hostname || '';
    return (h === '127.0.0.1' || h === 'localhost') ? 'local' : 'gist';
  }

  function loadCfg() {
    var c = M.store.get(CFG_KEY, null);
    if (!c || typeof c !== 'object' || Array.isArray(c)) c = {};
    c.provider = (c.provider === 'local' || c.provider === 'gist') ? c.provider : defaultProvider();
    c.room = trimStr(c.room);
    c.endpoint = trimStr(c.endpoint);
    c.githubToken = trimStr(c.githubToken);
    c.gistId = trimStr(c.gistId);
    c.lastSyncAt = Number(c.lastSyncAt) || 0;
    c.lastError = String(c.lastError || '');
    if (!c.device) {
      c.device = randomId(8);
      try { M.store.set(CFG_KEY, c); } catch (e) { /* ignore */ }
    }
    return c;
  }

  var cfg = loadCfg();
  var meta = {};
  var applying = false;
  var syncing = false;
  var syncAgain = false;
  var currentPromise = null;
  var debounceTimer = null;
  var statusFns = [];
  var initDone = false;
  var pairNotice = '';

  function loadMeta() {
    try {
      var m = JSON.parse(localStorage.getItem(META_KEY) || '{}');
      return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
    } catch (e) { return {}; }
  }
  meta = loadMeta();

  function saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignore */ }
  }

  function persistCfg() {
    try { M.store.set(CFG_KEY, cfg); } catch (e) { /* ignore */ }
  }

  function vocabList() {
    var v = M.store.get(K.vocab, []);
    return Array.isArray(v) ? v : [];
  }
  function draftsMap() {
    var d = M.store.get(K.drafts, {});
    return (d && typeof d === 'object' && !Array.isArray(d)) ? d : {};
  }
  function idList(key) {
    var a = M.store.get(key, []);
    return Array.isArray(a) ? a : [];
  }

  function localEndpoint() {
    var e = trimStr(cfg.endpoint);
    if (e) return e;
    if (/^https?:$/.test(location.protocol)) return location.origin + '/api/sync';
    return '';
  }

  function providerReady() {
    if (cfg.provider === 'gist') return !!cfg.githubToken;
    return !!localEndpoint();
  }

  function isConfigured() {
    return !!(validRoom(cfg.room) && providerReady());
  }

  /* ---------- 本地记录 -> 带时间戳的记录表 ---------- */
  function getLocalRecordValue(rk) {
    if (rk === 'font') {
      var f = M.store.get(K.font, undefined);
      return f == null ? undefined : f;
    }
    var p = rk.slice(0, 2), id = rk.slice(2);
    if (p === 'v:') {
      var list = vocabList();
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].key === id) return list[i];
      }
      return undefined;
    }
    if (p === 'd:') {
      var dm = draftsMap();
      var d = dm[id];
      return d ? { text: String(d.text || ''), updatedAt: String(d.updatedAt || '') } : undefined;
    }
    if (p === 'r:') return idList(K.read).indexOf(id) >= 0 ? true : undefined;
    if (p === 'l:') return idList(K.listened).indexOf(id) >= 0 ? true : undefined;
    return undefined;
  }

  function bootstrapMeta() {
    var changed = false;
    function def(rk, t) {
      if (!hasOwn(meta, rk)) {
        var ts = Number(t);
        meta[rk] = { t: (isFinite(ts) && ts > 0) ? ts : 0, d: cfg.device };
        changed = true;
      }
    }
    vocabList().forEach(function (v) {
      if (v && v.key) def('v:' + v.key, Date.parse(v.savedAt) || 0);
    });
    var dm = draftsMap();
    Object.keys(dm).forEach(function (id) {
      if (dm[id]) def('d:' + id, Date.parse(dm[id].updatedAt) || 0);
    });
    idList(K.read).forEach(function (id) { if (id) def('r:' + id, 0); });
    idList(K.listened).forEach(function (id) { if (id) def('l:' + id, 0); });
    try { if (localStorage.getItem(K.font) != null) def('font', 0); } catch (e) { /* ignore */ }
    if (changed) saveMeta();
  }

  function buildLocalRecords() {
    bootstrapMeta();
    var out = {};
    Object.keys(meta).forEach(function (rk) {
      var m = meta[rk] || {};
      var val = getLocalRecordValue(rk);
      var rec = { t: Number(m.t) || 0, d: String(m.d || cfg.device) };
      rec.v = val === undefined ? null : clone(val);
      out[rk] = rec;
    });
    return out;
  }

  function isNewer(a, b) {
    if (!a) return false;
    if (!b) return true;
    var at = Number(a.t) || 0, bt = Number(b.t) || 0;
    if (at !== bt) return at > bt;
    var ad = String(a.d || ''), bd = String(b.d || '');
    if (ad !== bd) return ad > bd;
    return false;
  }

  function mergeRecords(a, b) {
    var out = {};
    Object.keys(a || {}).forEach(function (k) { out[k] = a[k]; });
    Object.keys(b || {}).forEach(function (k) {
      var cur = out[k], inc = b[k];
      if (!cur) out[k] = inc;
      else if (isNewer(inc, cur)) out[k] = inc;
    });
    return out;
  }

  function validRecordKey(rk) {
    if (rk === 'font') return true;
    if (typeof rk !== 'string' || rk.length < 3 || rk.length > 240) return false;
    return /^[vdrl]:/.test(rk);
  }

  function sanitizeRecords(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach(function (rk) {
      if (!validRecordKey(rk)) return;
      var r = raw[rk];
      if (!r || typeof r !== 'object') return;
      var t = Number(r.t);
      if (!isFinite(t) || t < 0) t = 0;
      var v = r.v === undefined ? null : r.v;
      out[rk] = { t: t, d: String(r.d || ''), v: v };
    });
    return out;
  }

  function recEqual(a, b) {
    if (!a || !b) return false;
    var av = a.v === undefined ? null : a.v, bv = b.v === undefined ? null : b.v;
    return (Number(a.t) === Number(b.t)) && String(a.d || '') === String(b.d || '') && same(av, bv);
  }

  function recordsEqual(a, b) {
    var ka = Object.keys(a || {}), kb = Object.keys(b || {});
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) {
      if (!hasOwn(b, ka[i]) || !recEqual(a[ka[i]], b[ka[i]])) return false;
    }
    return true;
  }

  /* ---------- 本地变更 -> 时间戳 ---------- */
  function setChangedMeta(rk, removed, ts) {
    if (removed) meta[rk] = { t: ts, d: cfg.device, del: 1 };
    else meta[rk] = { t: ts, d: cfg.device };
  }

  function arrToSet(arr) {
    var s = {};
    (Array.isArray(arr) ? arr : []).forEach(function (x) { if (typeof x === 'string' && x) s[x] = true; });
    return s;
  }

  function onStoreChange(key, oldVal, newVal) {
    if (applying || DATA_KEYS.indexOf(key) < 0) return;
    var ts = nowMs(), changed = false, rk, i;
    if (key === K.vocab) {
      var oldV = {}, newV = {};
      (Array.isArray(oldVal) ? oldVal : []).forEach(function (v) { if (v && v.key) oldV[v.key] = v; });
      (Array.isArray(newVal) ? newVal : []).forEach(function (v) { if (v && v.key) newV[v.key] = v; });
      Object.keys(oldV).concat(Object.keys(newV)).forEach(function (id) {
        if (oldV[id] === undefined && hasOwn(newV, id)) { rk = 'v:' + id; setChangedMeta(rk, false, ts); changed = true; }
      });
      Object.keys(oldV).forEach(function (id) {
        if (!hasOwn(newV, id)) { setChangedMeta('v:' + id, true, ts); changed = true; }
        else if (!same(oldV[id], newV[id])) { setChangedMeta('v:' + id, false, ts); changed = true; }
      });
    } else if (key === K.drafts) {
      var oldD = (oldVal && typeof oldVal === 'object' && !Array.isArray(oldVal)) ? oldVal : {};
      var newD = (newVal && typeof newVal === 'object' && !Array.isArray(newVal)) ? newVal : {};
      var ids = {};
      Object.keys(oldD).concat(Object.keys(newD)).forEach(function (id) { ids[id] = true; });
      Object.keys(ids).forEach(function (id) {
        var od = oldD[id] ? { text: String(oldD[id].text || ''), updatedAt: String(oldD[id].updatedAt || '') } : undefined;
        var nd = newD[id] ? { text: String(newD[id].text || ''), updatedAt: String(newD[id].updatedAt || '') } : undefined;
        if (!same(od, nd)) {
          setChangedMeta('d:' + id, nd === undefined, ts);
          changed = true;
        }
      });
    } else if (key === K.read || key === K.listened) {
      var p = key === K.read ? 'r:' : 'l:';
      var os = arrToSet(oldVal), ns = arrToSet(newVal);
      var all = {};
      Object.keys(os).concat(Object.keys(ns)).forEach(function (id) { all[id] = true; });
      Object.keys(all).forEach(function (id) {
        if (!!os[id] !== !!ns[id]) {
          setChangedMeta(p + id, !ns[id], ts);
          changed = true;
        }
      });
    } else if (key === K.font) {
      if (!same(oldVal, newVal)) {
        setChangedMeta('font', newVal == null, ts);
        changed = true;
      }
    }
    if (changed) {
      saveMeta();
      scheduleAutoSync(1800);
    }
  }

  try { M.store.subscribe(onStoreChange); } catch (e) { /* ignore */ }

  /* ---------- 远端结果合并回本机 ---------- */
  function applyMerged(merged) {
    var vocab = vocabList().map(clone);
    var drafts = clone(draftsMap());
    var read = idList(K.read).slice();
    var listened = idList(K.listened).slice();
    var fontNow = M.store.get(K.font, undefined);
    var vocabChanged = false, draftsChanged = false, readChanged = false, listenedChanged = false, fontChanged = false;
    var count = 0;

    applying = true;
    try {
      Object.keys(merged).forEach(function (rk) {
        if (!validRecordKey(rk)) return;
        var r = merged[rk] || {};
        var t = Number(r.t) || 0, d = String(r.d || ''), v = r.v === undefined ? null : r.v;
        meta[rk] = v === null ? { t: t, d: d, del: 1 } : { t: t, d: d };
        if (rk === 'font') {
          if (v === null) {
            if (fontNow !== undefined) { fontNow = undefined; fontChanged = true; count++; }
          } else if (typeof v === 'string' && v !== fontNow) {
            fontNow = v; fontChanged = true; count++;
          }
          return;
        }
        var p = rk.slice(0, 2), id = rk.slice(2);
        if (p === 'v:') {
          var idx = -1, i;
          for (i = 0; i < vocab.length; i++) if (vocab[i] && vocab[i].key === id) { idx = i; break; }
          if (v === null) {
            if (idx >= 0) { vocab.splice(idx, 1); vocabChanged = true; count++; }
          } else if (v && typeof v === 'object') {
            var item = clone(v);
            if (!item.key) item.key = id;
            if (idx < 0) { vocab.push(item); vocabChanged = true; count++; }
            else if (!same(vocab[idx], item)) { vocab[idx] = item; vocabChanged = true; count++; }
          }
        } else if (p === 'd:') {
          if (v === null) {
            if (hasOwn(drafts, id)) { delete drafts[id]; draftsChanged = true; count++; }
          } else if (v && typeof v === 'object' && typeof v.text === 'string') {
            var dv = { text: v.text, updatedAt: String(v.updatedAt || '') };
            if (!same(drafts[id], dv)) { drafts[id] = dv; draftsChanged = true; count++; }
          }
        } else if (p === 'r:' || p === 'l:') {
          var arr = p === 'r:' ? read : listened;
          var pos = arr.indexOf(id);
          if (v === null) {
            if (pos >= 0) {
              arr.splice(pos, 1);
              if (p === 'r:') readChanged = true; else listenedChanged = true;
              count++;
            }
          } else if (v === true && pos < 0) {
            arr.push(id);
            if (p === 'r:') readChanged = true; else listenedChanged = true;
            count++;
          }
        }
      });

      if (vocabChanged) {
        vocab.sort(function (a, b) {
          return String((b && b.savedAt) || '').localeCompare(String((a && a.savedAt) || ''));
        });
        M.store.set(K.vocab, vocab);
      }
      if (draftsChanged) M.store.set(K.drafts, drafts);
      if (readChanged) M.store.set(K.read, read);
      if (listenedChanged) M.store.set(K.listened, listened);
      if (fontChanged) {
        if (fontNow === undefined) M.store.remove(K.font);
        else M.store.set(K.font, fontNow);
      }
      saveMeta();
    } finally {
      applying = false;
    }

    var keys = [];
    if (vocabChanged) keys.push(K.vocab);
    if (draftsChanged) keys.push(K.drafts);
    if (readChanged) keys.push(K.read);
    if (listenedChanged) keys.push(K.listened);
    if (fontChanged) keys.push(K.font);
    return { keys: keys, count: count };
  }

  function notifyDataApplied(keys) {
    try {
      document.dispatchEvent(new CustomEvent('margin:sync-data', { detail: { keys: keys } }));
    } catch (e) { /* ignore */ }
  }

  /* ---------- 传输：同源 /api/sync ---------- */
  function syncLocal(records) {
    var url = localEndpoint();
    if (!url) return Promise.reject(new Error('当前页面没有同步服务，请改用 GitHub 同步'));
    return M.fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: cfg.room, records: records })
    }, 18000).then(function (res) {
      if (!res.ok) {
        if (res.status === 404) throw new Error('当前网站没有同步服务（/api/sync 不存在）');
        if (res.status === 413) throw new Error('同步数据太大，服务器拒绝接收');
        if (res.status === 400) throw new Error('同步口令或数据格式不正确');
        throw new Error('同步服务返回 HTTP ' + res.status);
      }
      return res.json();
    }, function (err) {
      if (err && err.name === 'AbortError') throw new Error('同步请求超时');
      throw new Error('无法连接同步服务（请检查网络或服务地址）');
    }).then(function (j) {
      if (!j || !j.ok || !j.records) throw new Error((j && j.error) || '同步服务返回异常');
      return sanitizeRecords(j.records);
    });
  }

  /* ---------- 传输：GitHub Gist ---------- */
  function mapGithubStatus(res, txt) {
    var errMsg = '';
    try { errMsg = JSON.parse(txt).message || ''; } catch (e) { /* ignore */ }
    if (res.status === 401) return new Error('GitHub Token 无效或已过期');
    if (res.status === 403) return new Error('GitHub 拒绝访问：' + (errMsg || '权限不足或触发限流') + '（Token 需要 gist 权限）');
    if (res.status === 404) return new Error('找不到 GitHub 同步数据（请确认 Token 所属账号）');
    return new Error('GitHub 接口错误 HTTP ' + res.status + (errMsg ? '：' + errMsg : ''));
  }

  function ghFetch(path, opts) {
    var token = trimStr(cfg.githubToken);
    if (!token) return Promise.reject(new Error('请先填写 GitHub Token'));
    var o = opts ? Object.assign({}, opts) : {};
    o.headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, o.headers || {});
    return M.fetchWithTimeout(GH_API + path, o, 20000).then(function (res) {
      if (res.ok) return res;
      return res.text().then(function (txt) { throw mapGithubStatus(res, txt); });
    }, function (err) {
      if (err && err.name === 'AbortError') throw new Error('连接 GitHub 超时');
      throw new Error('无法连接 GitHub（请检查网络后重试）');
    });
  }

  function fetchGist(id) {
    return ghFetch('/gists/' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (g) {
      if (!g || !g.files || !g.files[GIST_FILE]) throw new Error('找不到 GitHub 同步数据（请确认 Token 所属账号）');
      return g;
    });
  }

  function createGist() {
    var files = {};
    files[GIST_FILE] = { content: JSON.stringify({ version: 1, rooms: {} }) };
    return ghFetch('/gists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: GIST_DESC, public: false, files: files })
    }).then(function (r) { return r.json(); }).then(function (g) {
      if (!g || !g.id) throw new Error('创建 GitHub 同步数据失败');
      cfg.gistId = g.id;
      persistCfg();
      return g;
    });
  }

  function findOrCreateGist() {
    return ghFetch('/gists?per_page=100').then(function (r) { return r.json(); }).then(function (list) {
      var id = '';
      if (Array.isArray(list)) {
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i].files && list[i].files[GIST_FILE]) { id = list[i].id; break; }
        }
      }
      if (id) {
        cfg.gistId = id;
        persistCfg();
        return fetchGist(id);
      }
      return createGist();
    });
  }

  function ensureGist() {
    if (cfg.gistId) {
      return fetchGist(cfg.gistId).catch(function (err) {
        if (/找不到/.test(err.message)) {
          cfg.gistId = '';
          persistCfg();
          return findOrCreateGist();
        }
        throw err;
      });
    }
    return findOrCreateGist();
  }

  function syncGist(records) {
    return ensureGist().then(function (g) {
      var file = g && g.files && g.files[GIST_FILE];
      var content = (file && typeof file.content === 'string') ? file.content : '';
      var doc;
      if (!content.trim()) doc = { version: 1, rooms: {} };
      else {
        try { doc = JSON.parse(content); }
        catch (e) { throw new Error('GitHub 同步文件内容无法解析'); }
      }
      if (!doc || typeof doc !== 'object' || Array.isArray(doc)) doc = { version: 1, rooms: {} };
      if (!doc.rooms || typeof doc.rooms !== 'object' || Array.isArray(doc.rooms)) doc.rooms = {};
      doc.version = 1;
      var roomData = doc.rooms[cfg.room];
      var serverRecs = sanitizeRecords(roomData && roomData.records);
      var merged = sanitizeRecords(mergeRecords(records, serverRecs));
      if (recordsEqual(merged, serverRecs)) return serverRecs;
      doc.rooms[cfg.room] = { records: merged, updatedAt: new Date().toISOString() };
      var files = {};
      files[GIST_FILE] = { content: JSON.stringify(doc) };
      return ghFetch('/gists/' + encodeURIComponent(g.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: files })
      }).then(function (r) { return r.json(); }).then(function () { return merged; });
    });
  }

  /* ---------- 状态 ---------- */
  function emitStatus() {
    var st = getStatus();
    statusFns.slice().forEach(function (fn) {
      try { fn(st); } catch (e) { /* ignore */ }
    });
  }

  function getStatus() {
    return {
      configured: isConfigured(),
      syncing: syncing,
      provider: cfg.provider,
      room: cfg.room,
      validRoom: validRoom(cfg.room),
      endpoint: localEndpoint(),
      lastSyncAt: Number(cfg.lastSyncAt) || 0,
      lastError: cfg.lastError || '',
      device: cfg.device
    };
  }

  function scheduleAutoSync(ms) {
    if (!isConfigured()) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      debounceTimer = null;
      if (!isConfigured()) return;
      syncNow({ auto: true });
    }, typeof ms === 'number' ? ms : 1600);
  }

  /* ---------- 同步主流程 ---------- */
  function syncNow(opts) {
    opts = opts || {};
    if (syncing) {
      syncAgain = true;
      return currentPromise || Promise.resolve({ ok: false, skipped: true });
    }
    if (!validRoom(cfg.room)) {
      var msgRoom = '同步口令格式不正确：请用 6–80 位字母、数字、- 或 _（可点“生成”）。';
      cfg.lastError = msgRoom;
      persistCfg();
      emitStatus();
      return Promise.resolve({ ok: false, error: msgRoom });
    }
    if (!providerReady()) {
      var msgCfg = cfg.provider === 'gist' ? '请先填写 GitHub Token' : '请填写同步服务地址，或改用 GitHub 同步';
      cfg.lastError = msgCfg;
      persistCfg();
      emitStatus();
      return Promise.resolve({ ok: false, error: msgCfg });
    }

    bootstrapMeta();
    var local = buildLocalRecords();
    syncing = true;
    cfg.lastError = '';
    emitStatus();

    var runner = cfg.provider === 'gist' ? syncGist(local) : syncLocal(local);
    currentPromise = runner.then(function (serverRaw) {
      var server = sanitizeRecords(serverRaw);
      var merged = mergeRecords(buildLocalRecords(), server);
      var applied = applyMerged(merged);
      var after = buildLocalRecords();
      var needPush = !recordsEqual(after, server);

      syncing = false;
      currentPromise = null;
      cfg.lastSyncAt = nowMs();
      cfg.lastError = '';
      persistCfg();
      emitStatus();
      if (applied.keys.length) notifyDataApplied(applied.keys);

      var res = { ok: true, changed: applied.keys, changedRecords: applied.count, needPush: needPush };
      if (needPush) scheduleAutoSync(900);
      if (syncAgain) { syncAgain = false; scheduleAutoSync(350); }
      return res;
    }).catch(function (err) {
      var msg = trimStr((err && err.message) || err) || '同步失败';
      syncing = false;
      currentPromise = null;
      cfg.lastError = msg;
      persistCfg();
      emitStatus();
      if (syncAgain) { syncAgain = false; scheduleAutoSync(1500); }
      return { ok: false, error: msg };
    });
    return currentPromise;
  }

  /* ---------- 配置 ---------- */
  function saveConfig(patch) {
    patch = patch || {};
    var oldToken = cfg.githubToken;
    if (hasOwn(patch, 'provider')) cfg.provider = patch.provider === 'local' ? 'local' : 'gist';
    if (hasOwn(patch, 'room')) cfg.room = trimStr(patch.room);
    if (hasOwn(patch, 'endpoint')) cfg.endpoint = trimStr(patch.endpoint);
    if (hasOwn(patch, 'githubToken')) cfg.githubToken = trimStr(patch.githubToken);
    if (cfg.githubToken !== oldToken) cfg.gistId = '';
    cfg.lastError = '';
    persistCfg();
    emitStatus();
    return clone(cfg);
  }

  function disconnect() {
    cfg.room = '';
    cfg.githubToken = '';
    cfg.gistId = '';
    cfg.lastSyncAt = 0;
    cfg.lastError = '';
    persistCfg();
    emitStatus();
  }

  function generateRoom() {
    return randomId(18);
  }

  function pairLink(provider, room) {
    var base = location.href.split('#')[0];
    var r = trimStr(room || cfg.room);
    var pv = provider === 'local' ? 'local' : 'gist';
    return base + '#/notebook?sync=' + encodeURIComponent(r) + '&provider=' + pv;
  }

  function onStatus(fn) {
    if (typeof fn !== 'function') return function () {};
    statusFns.push(fn);
    return function () {
      var i = statusFns.indexOf(fn);
      if (i >= 0) statusFns.splice(i, 1);
    };
  }

  /* ---------- 备份导入 ---------- */
  function importBackup(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('备份文件格式不正确');
    var hasAny = ['vocab', 'drafts', 'read', 'listened', 'font'].some(function (k) { return hasOwn(raw, k); });
    if (!hasAny) throw new Error('备份文件里没有学习记录');
    var summary = { vocab: 0, drafts: 0, read: 0, listened: 0, font: false };

    if (Array.isArray(raw.vocab)) {
      var cur = vocabList();
      var map = {};
      cur.forEach(function (v, idx) { if (v && v.key) map[v.key] = { item: v, idx: idx }; });
      raw.vocab.forEach(function (v) {
        if (!v || typeof v !== 'object' || !v.key) return;
        var item = clone(v);
        var old = map[item.key];
        if (!old) {
          cur.push(item);
          map[item.key] = { item: item, idx: cur.length - 1 };
          summary.vocab++;
        } else {
          var oldAt = String((old.item && old.item.savedAt) || '');
          var newAt = String(item.savedAt || '');
          if (newAt > oldAt) {
            cur[old.idx] = item;
            summary.vocab++;
          }
        }
      });
      cur.sort(function (a, b) { return String((b && b.savedAt) || '').localeCompare(String((a && a.savedAt) || '')); });
      if (!same(cur, vocabList())) M.store.set(K.vocab, cur);
    }

    if (raw.drafts && typeof raw.drafts === 'object' && !Array.isArray(raw.drafts)) {
      var dm = draftsMap();
      Object.keys(raw.drafts).forEach(function (id) {
        var d = raw.drafts[id];
        if (!d || typeof d !== 'object' || typeof d.text !== 'string') return;
        var dv = { text: d.text, updatedAt: String(d.updatedAt || '') };
        var oldD = dm[id];
        if (!oldD || String(dv.updatedAt) >= String(oldD.updatedAt || '')) {
          if (!same(oldD, dv)) { dm[id] = dv; summary.drafts++; }
        }
      });
      if (summary.drafts) M.store.set(K.drafts, dm);
    }

    [['read', K.read], ['listened', K.listened]].forEach(function (pair) {
      var arrVal = raw[pair[0]];
      if (!Array.isArray(arrVal)) return;
      var curA = idList(pair[1]);
      var set = {};
      curA.forEach(function (id) { if (typeof id === 'string') set[id] = true; });
      var added = 0;
      arrVal.forEach(function (id) {
        if (typeof id === 'string' && id && !set[id]) { curA.push(id); set[id] = true; added++; }
      });
      if (added) {
        M.store.set(pair[1], curA);
        summary[pair[0]] = added;
      }
    });

    if (typeof raw.font === 'string' && raw.font && M.store.get(K.font, undefined) === undefined) {
      M.store.set(K.font, raw.font);
      summary.font = true;
    }

    if (isConfigured()) scheduleAutoSync(1200);
    return summary;
  }

  /* ---------- 配对链接 ---------- */
  function readPairParams() {
    var raw = location.hash || '';
    var qi = raw.indexOf('?');
    if (qi < 0) return null;
    var params = {};
    raw.slice(qi + 1).split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      try { params[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); }
      catch (e) { /* ignore */ }
    });
    return params;
  }

  function checkPairLink() {
    var params = readPairParams();
    if (!params || !params.sync) return;
    var code = trimStr(params.sync);
    if (!validRoom(code)) return;
    var hadSame = cfg.room === code;
    var patch = { room: code };
    if (params.provider === 'gist' || params.provider === 'local') patch.provider = params.provider;
    saveConfig(patch);
    try {
      var clean = rawPathHash();
      history.replaceState(null, '', location.pathname + location.search + clean);
    } catch (e) { /* ignore */ }
    var targetProvider = patch.provider || cfg.provider;
    pairNotice = hadSame
      ? '已打开配对链接'
      : (targetProvider === 'gist' && !cfg.githubToken
        ? '已带入同步口令，填写 GitHub Token 后点“保存并立即同步”'
        : (isConfigured() ? '已带入同步口令，正在自动同步…' : '已带入同步口令，点“保存并立即同步”'));
  }

  function rawPathHash() {
    var raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return '#/' + raw;
  }

  function init() {
    if (initDone) return;
    initDone = true;
    bootstrapMeta();
    checkPairLink();
    if (pairNotice) {
      setTimeout(function () { if (M.showToast) M.showToast(pairNotice); }, 900);
    }
    window.addEventListener('online', function () {
      if (isConfigured()) scheduleAutoSync(900);
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && isConfigured() && nowMs() - (Number(cfg.lastSyncAt) || 0) > 12000) scheduleAutoSync(400);
    });
    window.addEventListener('focus', function () {
      if (isConfigured() && nowMs() - (Number(cfg.lastSyncAt) || 0) > 12000) scheduleAutoSync(500);
    });
    setInterval(function () {
      if (document.hidden || !isConfigured() || syncing) return;
      if (nowMs() - (Number(cfg.lastSyncAt) || 0) > 45000) scheduleAutoSync(150);
    }, 30000);
    if (isConfigured()) scheduleAutoSync(900);
  }

  M.sync = {
    init: init,
    getConfig: function () {
      return {
        provider: cfg.provider, room: cfg.room, endpoint: cfg.endpoint,
        githubToken: cfg.githubToken, gistId: cfg.gistId, device: cfg.device,
        lastSyncAt: cfg.lastSyncAt,
        defaultEndpoint: /^https?:$/.test(location.protocol) ? location.origin + '/api/sync' : ''
      };
    },
    getStatus: getStatus,
    saveConfig: saveConfig,
    disconnect: disconnect,
    generateRoom: generateRoom,
    validRoom: validRoom,
    pairLink: pairLink,
    syncNow: syncNow,
    scheduleAutoSync: scheduleAutoSync,
    onStatus: onStatus,
    importBackup: importBackup
  };
})();
