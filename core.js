/* 页边 · Margin — 核心：工具、存储、实时更新、表达弹窗、路由 */
(function () {
  'use strict';

  var cfg = window.MARGIN_CONFIG || {};
  var data = {
    videos: window.MARGIN_VIDEOS || [],
    articles: window.MARGIN_ARTICLES || [],
    news: window.MARGIN_NEWS || [],
    briefs: window.MARGIN_BRIEFS || [],
    listening: window.MARGIN_LISTENING || [],
    quotes: window.MARGIN_QUOTES || [],
    liveSeed: window.MARGIN_LIVE_SEED || { items: [], updatedAt: '' }
  };

  var K = {
    vocab: 'margin.vocab.v1',
    drafts: 'margin.drafts.v1',
    read: 'margin.read.v1',
    listened: 'margin.listened.v1',
    batch: 'margin.batch.v1',
    live: 'margin.live.v1',
    voice: 'margin.voice.v1',
    font: 'margin.font.v1',
    rssKey: 'margin.rsskey.v1',
    trans: 'margin.translate.v1',
    sync: 'margin.sync.v1',
    syncMeta: 'margin.sync.meta.v1',
    userSubs: 'margin.usersubs.v1',
    liveAuto: 'margin.liveauto.v1'
  };

  var storeSubs = [];
  function notifyStore(key, oldVal, newVal) {
    for (var i = 0; i < storeSubs.length; i++) {
      try { storeSubs[i](key, oldVal, newVal); } catch (e) { /* ignore */ }
    }
  }

  var store = {
    get: function (key, fb) {
      try {
        var raw = localStorage.getItem(key);
        return raw == null ? fb : JSON.parse(raw);
      } catch (e) { return fb; }
    },
    set: function (key, val) {
      var oldVal = store.get(key);
      try {
        localStorage.setItem(key, JSON.stringify(val));
        notifyStore(key, oldVal, val);
        return true;
      } catch (e) { return false; }
    },
    remove: function (key) {
      var oldVal = store.get(key);
      try {
        localStorage.removeItem(key);
        notifyStore(key, oldVal, undefined);
      } catch (e) { /* ignore */ }
    },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      storeSubs.push(fn);
      return function () {
        var i = storeSubs.indexOf(fn);
        if (i >= 0) storeSubs.splice(i, 1);
      };
    }
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function stripHtml(html) {
    return String(html == null ? '' : html)
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&#x27;|&apos;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fmtDate(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    return (+m[1]) + '年' + (+m[2]) + '月' + (+m[3]) + '日';
  }

  function fmtDateShort(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    return (+m[2]) + '月' + (+m[3]) + '日';
  }

  function fmtUpdated(iso) {
    if (!iso) return '未知';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtToday() {
    var d = new Date();
    var week = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()];
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' + week;
  }

  function hashStr(str) {
    var h = 5381, s = String(str || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h;
  }

  function escapeRe(s) {
    return String(s == null ? '' : s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function wordCount(text) {
    var m = String(text || '').match(/[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*/g);
    return m ? m.length : 0;
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  }

  function fetchWithTimeout(url, opts, ms) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms);
    var o = {};
    if (opts) for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k];
    o.signal = ctrl.signal;
    return fetch(url, o).then(function (res) {
      clearTimeout(timer);
      return res;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function normUrl(u) {
    return String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
  }

  function parseRssDate(str) {
    var s = String(str || '').trim();
    if (!s) return '';
    var d = new Date(s.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z'));
    if (isNaN(d.getTime())) d = new Date(s);
    if (isNaN(d.getTime())) {
      var m = s.match(/(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : '';
    }
    return todayKey(d);
  }

  /* ---------- 数据查找 ---------- */
  function findById(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  var find = {
    video: function (id) { return findById(data.videos, id); },
    article: function (id) { return findById(data.articles, id); },
    newsFull: function (id) { return findById(data.news, id); },
    brief: function (id) { return findById(data.briefs, id); },
    listening: function (id) { return findById(data.listening, id); },
    reading: function (id) {
      var item = findById(data.news, id) || findById(data.articles, id);
      if (!item) return null;
      return { item: item, section: item.type === 'news' ? 'news' : 'articles' };
    },
    newsItem: function (id) {
      var full = findById(data.news, id);
      if (full) return { item: full, brief: false };
      var brief = findById(data.briefs, id);
      if (brief) return { item: brief, brief: true };
      return null;
    }
  };

  function curatedUrls() {
    var set = {};
    [data.videos, data.articles, data.news, data.briefs].forEach(function (list) {
      (list || []).forEach(function (it) {
        if (it.sourceUrl) set[normUrl(it.sourceUrl)] = true;
        if (it.sourceUrls) it.sourceUrls.forEach(function (u) { set[normUrl(u)] = true; });
      });
    });
    return set;
  }

  /* ---------- 本地学习记录 ---------- */
  function getArr(key) {
    var v = store.get(key, []);
    return Array.isArray(v) ? v : [];
  }

  var marks = {
    isRead: function (id) { return getArr(K.read).indexOf(id) >= 0; },
    setRead: function (id, on) {
      var a = getArr(K.read).filter(function (x) { return x !== id; });
      if (on) a.push(id);
      store.set(K.read, a);
    },
    isListened: function (id) { return getArr(K.listened).indexOf(id) >= 0; },
    setListened: function (id, on) {
      var a = getArr(K.listened).filter(function (x) { return x !== id; });
      if (on) a.push(id);
      store.set(K.listened, a);
    },
    isWatched: function (id) { return getArr(K.read).indexOf('video:' + id) >= 0; },
    setWatched: function (id, on) {
      var key = 'video:' + id;
      var a = getArr(K.read).filter(function (x) { return x !== key; });
      if (on) a.push(key);
      store.set(K.read, a);
    }
  };

  function getDrafts() {
    var d = store.get(K.drafts, {});
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  }

  function saveDraft(id, text) {
    var all = getDrafts();
    if (!String(text || '').trim()) {
      delete all[id];
      store.set(K.drafts, all);
      return;
    }
    all[id] = { text: text, updatedAt: new Date().toISOString() };
    store.set(K.drafts, all);
  }

  function deleteDraft(id) {
    var all = getDrafts();
    delete all[id];
    store.set(K.drafts, all);
  }

  function getVocab() {
    var v = store.get(K.vocab, []);
    return Array.isArray(v) ? v : [];
  }

  /* ---------- 实时更新 ---------- */
  function mapFeedItem(it, def) {
    if (!it) return null;
    var link = it.link || it.guid || '';
    if (!link || !it.title) return null;
    var title = stripHtml(it.title);
    var summary = stripHtml(it.description || it.content || '');
    if (summary.length > 220) summary = summary.slice(0, 217).replace(/\s+\S*$/, '') + '…';
    var date = it.pubDate ? parseRssDate(it.pubDate) : '';
    return {
      id: 'live-' + hashStr(link + '|' + title),
      kind: def.kindOf(link, it),
      source: def.source,
      title: title,
      author: it.author || '',
      summary: summary,
      url: link,
      date: date || String(it.pubDate || '').slice(0, 10),
      audio: (it.enclosure && (it.enclosure.link || it.enclosure.url)) || '',
      image: it.thumbnail || ''
    };
  }

  function dedupeLive(items) {
    var seen = {}, out = [];
    items.forEach(function (it) {
      if (!it || !it.url) return;
      var k = normUrl(it.url);
      if (seen[k]) return;
      seen[k] = true;
      out.push(it);
    });
    out.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
    return out;
  }

  var savedRemote = store.get(K.live, null);
  if (savedRemote && !Array.isArray(savedRemote.items)) savedRemote = null;

  var live = {
    cache: null,
    remote: savedRemote,
    cacheStamp: function () {
      if (!live.cache) return '';
      return String(live.cache.updatedAt || '') + '|' + (live.cache.items || []).length;
    },
    loadCache: function () {
      if (!/^https?:/.test(location.protocol)) return Promise.resolve(false);
      var prevStamp = live.cacheStamp();
      return fetchWithTimeout('live-cache.json?ts=' + Date.now(), { cache: 'no-store' }, 4000)
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (json) {
          if (json && Array.isArray(json.items)) {
            live.cache = { items: json.items, status: Array.isArray(json.status) ? json.status : [], updatedAt: json.updatedAt || '' };
            return live.cacheStamp() !== prevStamp;
          }
          return false;
        })
        .catch(function () { return false; /* 静态打开时没有缓存文件，忽略 */ });
    },
    getItems: function () {
      var all = [];
      if (live.remote) all = all.concat(live.remote.items || []);
      if (live.cache) all = all.concat(live.cache.items || []);
      all = all.concat(data.liveSeed.items || []);
      return dedupeLive(all);
    },
    getStatus: function () {
      if (live.remote && live.remote.status && live.remote.status.length) return live.remote.status;
      if (live.cache && live.cache.status && live.cache.status.length) return live.cache.status;
      return [];
    },
    getUpdatedAt: function () {
      var stamps = [];
      if (live.remote && live.remote.updatedAt) stamps.push(live.remote.updatedAt);
      if (live.cache && live.cache.updatedAt) stamps.push(live.cache.updatedAt);
      if (data.liveSeed && data.liveSeed.updatedAt) stamps.push(data.liveSeed.updatedAt);
      stamps = stamps.map(function (s) { return { raw: s, t: new Date(s).getTime() || 0 }; });
      stamps.sort(function (a, b) { return b.t - a.t; });
      return stamps.length ? stamps[0].raw : '';
    },
    getVia: function () {
      if (live.remote && live.remote.via) return live.remote.via === 'server' ? '本地更新服务' : '浏览器直连 rss2json';
      if (live.cache) return 'live-cache.json';
      return '内置快照';
    },
    refresh: function () {
      var status = [];
      var newItems = [];
      var prevItems = (live.remote && live.remote.items) || [];

      if (/^https?:/.test(location.protocol)) {
        return fetchWithTimeout('/api/refresh', { method: 'POST', headers: { 'Accept': 'application/json' } }, 90000)
          .then(function (res) {
            if (!res.ok) throw new Error('no-server');
            return res.json();
          })
          .then(function (json) {
            if (!json || !Array.isArray(json.status)) throw new Error('no-server');
            var items = Array.isArray(json.items) ? json.items : [];
            var merged = dedupeLive(items.concat(prevItems));
            var out = { items: merged, status: json.status, updatedAt: json.updatedAt || new Date().toISOString(), via: 'server' };
            live.remote = out;
            store.set(K.live, out);
            return { ok: json.status.some(function (s) { return s.ok; }), via: 'server', status: json.status, items: merged };
          })
          .catch(function () { return clientRefresh(status, newItems, prevItems); });
      }
      return clientRefresh(status, newItems, prevItems);
    }
  };

  function clientRefresh(status, newItems, prevItems) {
    var defs = [
      { key: 'aeon', label: 'Aeon RSS', url: cfg.feeds && cfg.feeds.aeon, source: 'Aeon', kindOf: function (link) { return /\/videos\//i.test(link) ? 'video' : 'article'; } },
      { key: 'bbc6', label: 'BBC 6 Minute English', url: cfg.feeds && cfg.feeds.bbc6, source: 'BBC Learning English', kindOf: function () { return 'listening'; } },
      { key: 'voa', label: 'VOA Learning English', url: cfg.feeds && cfg.feeds.voa, source: 'VOA Learning English', kindOf: function () { return 'listening'; } }
    ];
    var apiKey = store.get(K.rssKey, '');
    var chain = Promise.resolve();
    defs.forEach(function (def) {
      chain = chain.then(function () {
        if (!def.url) return;
        var api = (cfg.rss2json || 'https://api.rss2json.com/v1/api.json?rss_url=') + encodeURIComponent(def.url);
        if (apiKey) api += '&api_key=' + encodeURIComponent(apiKey);
        return fetchWithTimeout(api, { headers: { 'Accept': 'application/json' } }, 15000)
          .then(function (res) {
            return res.text().then(function (txt) {
              var json = null;
              try { json = JSON.parse(txt); } catch (e) { /* ignore */ }
              if (!res.ok) {
                var m = json && json.message ? json.message : ('HTTP ' + res.status);
                throw new Error(m);
              }
              if (!json || json.status !== 'ok') throw new Error((json && json.message) || '转换服务返回异常');
              var mapped = (json.items || []).map(function (it) { return mapFeedItem(it, def); }).filter(Boolean);
              if (!mapped.length) throw new Error('返回了 0 条内容');
              newItems = newItems.concat(mapped);
              status.push({ source: def.label, ok: true, count: mapped.length, message: '已更新 ' + mapped.length + ' 条' });
            });
          })
          .catch(function (err) {
            var raw = String((err && err.message) || err);
            var msg = raw;
            if (/429|short period|api key|too many/i.test(raw)) msg = '公共转换接口限流（rss2json 免费额度），请稍后再试，或使用本地更新服务';
            else if (/abort|timeout/i.test(raw)) msg = '请求超时，当前网络可能无法访问该来源';
            else if (/Failed to fetch|NetworkError|Load failed|network/i.test(raw)) msg = '网络请求失败（可能是网络屏蔽或 CORS 限制）';
            status.push({ source: def.label, ok: false, count: 0, message: msg });
          });
      });
    });
    return chain.then(function () {
      var merged = dedupeLive(newItems.concat(prevItems));
      var out = { items: merged, status: status, updatedAt: new Date().toISOString(), via: 'client' };
      live.remote = out;
      store.set(K.live, out);
      return { ok: status.some(function (s) { return s.ok; }), via: 'client', status: status, items: merged };
    });
  }

  /* ---------- 表达弹窗 ---------- */
  var popCtx = null;

  function popEl() { return document.getElementById('exprPopover'); }
  function backdropEl() { return document.getElementById('exprBackdrop'); }

  function resetFloating(el) {
    if (!el) return;
    el.style.left = '';
    el.style.top = '';
    el.style.right = '';
    el.style.bottom = '';
    el.style.maxHeight = '';
    el.style.removeProperty('--arrow-x');
    el.classList.remove('is-anchored', 'is-below', 'is-above');
  }

  function placeFloating(el, rect, gap, scrollBody, maxCardH) {
    if (!el || !rect) return;
    var vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    var vh = window.innerHeight || document.documentElement.clientHeight || 768;
    var margin = 10;
    var body = scrollBody || el;
    var cap = maxCardH || 340;
    body.style.maxHeight = '';
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    var cw = el.offsetWidth || 320;
    var ch = el.offsetHeight || 0;
    var anchorCenter = (rect.left || 0) + (rect.width || 0) / 2;
    var left = anchorCenter - cw / 2;
    left = Math.max(margin, Math.min(left, Math.max(margin, vw - cw - margin)));
    var spaceBelow = vh - (rect.bottom || 0);
    var spaceAbove = rect.top || 0;
    var side;
    if (spaceBelow >= ch + gap + margin) side = 'below';
    else if (spaceAbove >= ch + gap + margin) side = 'above';
    else side = spaceBelow >= spaceAbove ? 'below' : 'above';
    var avail = side === 'below' ? spaceBelow : spaceAbove;
    var maxH = Math.min(cap, vh - margin * 2, vh * 0.6, avail - gap - margin);
    maxH = Math.max(110, Math.round(maxH));
    body.style.maxHeight = maxH + 'px';
    ch = el.offsetHeight || ch;
    var top = side === 'below' ? (rect.bottom || 0) + gap : (rect.top || 0) - ch - gap;
    top = Math.max(margin, Math.min(top, Math.max(margin, vh - margin - ch)));
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.classList.add('is-anchored');
    el.classList.toggle('is-below', side === 'below');
    el.classList.toggle('is-above', side === 'above');
    var arrowX = anchorCenter - left;
    arrowX = Math.max(18, Math.min(arrowX, Math.max(18, cw - 18)));
    el.style.setProperty('--arrow-x', Math.round(arrowX) + 'px');
  }

  function refreshPopAnchor() {
    if (!popCtx) return null;
    if (popCtx.anchorEl && document.body && document.body.contains && document.body.contains(popCtx.anchorEl)) {
      popCtx.anchorRect = popCtx.anchorEl.getBoundingClientRect();
    }
    return popCtx.anchorRect;
  }

  function positionPopover() {
    var el = popEl();
    if (!el || !popCtx) return;
    var vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    if (vw <= 640 || !popCtx.anchorRect) {
      resetFloating(el);
      return;
    }
    var vh = window.innerHeight || document.documentElement.clientHeight || 768;
    el.classList.add('is-anchored');
    placeFloating(el, popCtx.anchorRect, 12, el, Math.min(560, Math.max(260, Math.round(vh * 0.72))));
  }

  function renderPopover() {
    var el = popEl();
    if (!el || !popCtx) return;
    var item = popCtx.item, g = popCtx.entry;
    var saved = vocabApi.isSaved(item.id, g.id);
    el.innerHTML =
      '<button type="button" class="pop-close" data-close-pop aria-label="关闭释义">×</button>' +
      '<div class="pop-kicker">' + esc(item.sourceName || item.source || '') + ' · ' + esc(item.title || '') + '</div>' +
      '<div class="pop-term">' + esc(g.term) + '</div>' +
      '<div class="pop-meta">' + (g.pos ? '<span>' + esc(g.pos) + '</span>' : '') + (g.ipa ? '<span class="ipa">' + esc(g.ipa) + '</span>' : '') + '</div>' +
      '<div class="pop-cn">' + esc(g.cn || '') + '</div>' +
      (g.en ? '<p class="pop-en">' + esc(g.en) + '</p>' : '') +
      (g.note ? '<p class="pop-note"><span class="pop-label">用法</span>' + esc(g.note) + '</p>' : '') +
      (g.example ? '<p class="pop-ex">“' + esc(g.example) + '”</p>' : '') +
      '<div class="pop-actions">' +
        '<button type="button" class="btn btn-primary btn-sm js-save-expr" data-saved="' + (saved ? '1' : '0') + '">' + (saved ? '已收藏到页边 ✓' : '收藏到我的页边') + '</button>' +
      '</div>';
    if (!el.hidden) positionPopover();
  }

  function openPopover(item, gid, triggerEl) {
    var entry = null;
    (item.glossary || []).forEach(function (g) { if (g.id === gid) entry = g; });
    if (!entry) return;
    if (selCtx) hideSelCard();
    var anchorRect = null;
    if (triggerEl && triggerEl.getBoundingClientRect) anchorRect = triggerEl.getBoundingClientRect();
    popCtx = { item: item, entry: entry, anchorRect: anchorRect, anchorEl: triggerEl || null };
    var el = popEl(), bd = backdropEl();
    if (el) { el.hidden = false; el.classList.add('show'); }
    renderPopover();
    if (bd) bd.hidden = false;
    document.body.classList.add('pop-open');
  }

  function closePopover() {
    var el = popEl(), bd = backdropEl();
    if (el) { el.hidden = true; el.classList.remove('show'); resetFloating(el); }
    if (bd) bd.hidden = true;
    document.body.classList.remove('pop-open');
    popCtx = null;
  }

  var vocabApi = {
    all: getVocab,
    isSaved: function (itemId, exprId) {
      var key = itemId + '::' + exprId;
      return getVocab().some(function (v) { return v.key === key; });
    },
    toggle: function (item, entry) {
      var key = item.id + '::' + entry.id;
      var list = getVocab();
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].key === key) { idx = i; break; }
      var saved;
      if (idx >= 0) {
        list.splice(idx, 1);
        saved = false;
      } else {
        list.unshift({
          key: key, itemId: item.id, exprId: entry.id, term: entry.term, pos: entry.pos || '',
          ipa: entry.ipa || '', cn: entry.cn || '', en: entry.en || '', note: entry.note || '',
          example: entry.example || '', source: item.sourceName || item.source || '',
          sourceTitle: item.title || '', section: item.type === 'news' ? 'news' : 'articles',
          savedAt: new Date().toISOString()
        });
        saved = true;
      }
      store.set(K.vocab, list);
      return saved;
    },
    remove: function (key) {
      store.set(K.vocab, getVocab().filter(function (v) { return v.key !== key; }));
    }
  };

  /* ---------- 划词翻译卡片 ---------- */
  var translateCfg = cfg.translate || {};
  var selCtx = null;
  var selToken = 0;
  var selPointerDown = false;
  var selDownInReadable = false;
  var selChangeTimer = null;
  var selMouseTimer = null;
  var selCardGuardUntil = 0;

  function selCardEl() { return document.getElementById('selCard'); }
  function selInnerEl() {
    var card = selCardEl();
    return card ? card.querySelector('.sel-card-inner') : null;
  }

  function cleanSelText(text) {
    return String(text == null ? '' : text).replace(/\u00a0/g, ' ').replace(/[ \t\r\n]+/g, ' ').trim();
  }

  function normSelKey(text) {
    return cleanSelText(text).toLowerCase().replace(/[’]/g, "'");
  }

  function decodeEntities(s) {
    return String(s == null ? '' : s)
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;|&#x27;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  function selNodeAllowed(node) {
    var el = node && node.nodeType === 1 ? node : (node ? (node.parentElement || node.parentNode) : null);
    if (!el || el.nodeType !== 1 || !el.closest) return false;
    if (!el.closest('#articleMain')) return false;
    return !!el.closest('.article-body, .article-head');
  }

  function getReadableSelection() {
    var sel = window.getSelection ? window.getSelection() : null;
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0);
    if (!range || range.collapsed) return null;
    if (!selNodeAllowed(range.startContainer) || !selNodeAllowed(range.endContainer)) return null;
    var text = cleanSelText(sel.toString());
    if (!text) return null;
    var rect = range.getBoundingClientRect ? range.getBoundingClientRect() : null;
    if ((!rect || (!rect.width && !rect.height)) && range.getClientRects && range.getClientRects().length) {
      rect = range.getClientRects()[0];
    }
    if (!rect || (!rect.width && !rect.height)) return null;
    return { text: text, rect: rect };
  }

  function normGlossary(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[’]/g, "'")
      .replace(/^[\s"'“”‘’.,;:!?()\[\]{}—–-]+|[\s"'“”‘’.,;:!?()\[\]{}—–-]+$/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  function findGlossaryForText(text) {
    var norm = normGlossary(text);
    if (!norm) return null;
    var pools = [data.articles || [], data.news || []];
    for (var p = 0; p < pools.length; p++) {
      var list = pools[p];
      for (var i = 0; i < list.length; i++) {
        var gs = list[i].glossary || [];
        for (var j = 0; j < gs.length; j++) {
          var g = gs[j];
          if (!g || !g.term) continue;
          if (normGlossary(g.term) === norm) return { item: list[i], entry: g };
          if (g.match) {
            try {
              if (new RegExp('^(?:' + g.match + ')$', 'i').test(String(text).trim())) {
                return { item: list[i], entry: g };
              }
            } catch (e) { /* ignore invalid glossary pattern */ }
          }
        }
      }
    }
    return null;
  }

  function transCache() {
    var c = store.get(K.trans, {});
    return c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  }

  function cacheGet(text) {
    var key = normSelKey(text);
    var val = transCache()[key];
    return typeof val === 'string' && val ? val : '';
  }

  function cacheSet(text, val) {
    var key = normSelKey(text);
    if (!key || !val) return;
    var c = transCache();
    c[key] = val;
    var keys = Object.keys(c);
    if (keys.length > 160) {
      for (var i = 0; i < keys.length - 120; i++) delete c[keys[i]];
    }
    store.set(K.trans, c);
  }

  function selLoadingHtml(text) {
    return '<div class="sel-kicker">划词翻译</div>' +
      '<div class="sel-src">' + esc(text) + '</div>' +
      '<div class="sel-result sel-loading"><span class="sel-spin" aria-hidden="true"></span>正在翻译…</div>';
  }

  function selResultHtml(text, trans) {
    return '<div class="sel-kicker">划词翻译</div>' +
      '<div class="sel-src">' + esc(text) + '</div>' +
      '<div class="sel-result">' + esc(trans) + '</div>';
  }

  function selErrorHtml(text, msg) {
    return '<div class="sel-kicker">划词翻译</div>' +
      '<div class="sel-src">' + esc(text) + '</div>' +
      '<div class="sel-err">' + esc(msg) + '</div>' +
      '<div class="sel-actions"><button type="button" class="btn btn-ghost btn-xs" data-sel-retry>重试</button></div>';
  }

  function selInfoHtml(text, msg) {
    return '<div class="sel-kicker">划词翻译</div>' +
      '<div class="sel-src">' + esc(text) + '</div>' +
      '<div class="sel-err">' + esc(msg) + '</div>';
  }

  function selLocalHtml(g) {
    var meta = '';
    if (g.pos || g.ipa) {
      meta = '<div class="sel-meta">' + (g.pos ? '<span>' + esc(g.pos) + '</span>' : '') +
        (g.ipa ? '<span class="ipa">' + esc(g.ipa) + '</span>' : '') + '</div>';
    }
    return '<div class="sel-kicker">本文表达</div>' +
      '<div class="sel-src">' + esc(g.term) + '</div>' +
      meta +
      '<div class="sel-result">' + esc(g.cn || '') + '</div>' +
      (g.en ? '<p class="sel-def">' + esc(g.en) + '</p>' : '') +
      (g.note ? '<p class="sel-note"><span class="sel-label">用法</span>' + esc(g.note) + '</p>' : '') +
      (g.example ? '<p class="sel-ex">“' + esc(g.example) + '”</p>' : '');
  }

  function placeSelCard(rect) {
    var card = selCardEl();
    var inner = selInnerEl();
    if (!card || !inner || card.hidden) return;
    placeFloating(card, rect, 10, inner, 340);
  }

  function selScrollPos() {
    return {
      x: (typeof window.scrollX === 'number' ? window.scrollX : window.pageXOffset) || 0,
      y: (typeof window.scrollY === 'number' ? window.scrollY : window.pageYOffset) || 0
    };
  }

  function showSelCard(html, rect) {
    var card = selCardEl();
    var inner = selInnerEl();
    if (!card || !inner) return;
    if (selCtx) {
      var pos = selScrollPos();
      selCtx.scrollX = pos.x;
      selCtx.scrollY = pos.y;
    }
    inner.innerHTML = html;
    card.hidden = false;
    placeSelCard(rect);
  }

  function hideSelCard() {
    selToken++;
    selCtx = null;
    if (selChangeTimer) { clearTimeout(selChangeTimer); selChangeTimer = null; }
    if (selMouseTimer) { clearTimeout(selMouseTimer); selMouseTimer = null; }
    var card = selCardEl();
    if (!card) return;
    card.hidden = true;
    card.classList.remove('is-below', 'is-above');
    card.style.left = '';
    card.style.top = '';
    card.style.removeProperty('--arrow-x');
    var inner = selInnerEl();
    if (inner) {
      inner.style.maxHeight = '';
      inner.innerHTML = '';
    }
  }

  function fetchTranslationJson(url, ms) {
    return fetchWithTimeout(url, { headers: { 'Accept': 'application/json' } }, ms)
      .then(function (res) {
        if (res.status === 429) throw new Error('RATE');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      });
  }

  function translateMyMemory(text) {
    var endpoint = translateCfg.endpoint || 'https://api.mymemory.translated.net/get';
    var pair = (translateCfg.from || 'en') + '|' + (translateCfg.to || 'zh-CN');
    var url = endpoint + (endpoint.indexOf('?') >= 0 ? '&' : '?') +
      'q=' + encodeURIComponent(text) + '&langpair=' + encodeURIComponent(pair);
    return fetchTranslationJson(url, 8000).then(function (json) {
      var raw = json && json.responseData && typeof json.responseData.translatedText === 'string'
        ? json.responseData.translatedText : '';
      var trans = cleanSelText(decodeEntities(raw));
      var status = json && json.responseStatus;
      var quota = !!(json && (json.quotaFinished === true || json.quotaFinished === 'true'));
      var warning = /MYMEMORY WARNING|USED ALL AVAILABLE|QUOTA/i.test(raw + ' ' + String((json && json.responseDetails) || ''));
      if (!trans || warning || quota || (status != null && Number(status) !== 200)) {
        throw new Error((quota || warning) ? 'QUOTA' : 'EMPTY');
      }
      return trans;
    });
  }

  function extractGoogleClient(json) {
    if (!Array.isArray(json)) return '';
    var parts = [];
    json.forEach(function (item) {
      if (typeof item === 'string') parts.push(item);
      else if (Array.isArray(item) && typeof item[0] === 'string') parts.push(item[0]);
    });
    return cleanSelText(decodeEntities(parts.join('')));
  }

  function extractGoogleAlt(json) {
    if (!Array.isArray(json) || !Array.isArray(json[0])) return '';
    var parts = [];
    json[0].forEach(function (seg) {
      if (Array.isArray(seg) && typeof seg[0] === 'string') parts.push(seg[0]);
    });
    return cleanSelText(decodeEntities(parts.join('')));
  }

  function translateGoogleClient(text) {
    var base = translateCfg.googleEndpoint || 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex';
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') +
      'sl=' + encodeURIComponent(translateCfg.from || 'en') +
      '&tl=' + encodeURIComponent(translateCfg.to || 'zh-CN') +
      '&q=' + encodeURIComponent(text);
    return fetchTranslationJson(url, 7000).then(function (json) {
      var trans = extractGoogleClient(json);
      if (!trans) throw new Error('EMPTY');
      return trans;
    });
  }

  function translateGoogleAlt(text) {
    var base = translateCfg.googleAltEndpoint || 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';
    var url = base + (base.indexOf('?') >= 0 ? '&' : '?') +
      'sl=' + encodeURIComponent(translateCfg.from || 'en') +
      '&tl=' + encodeURIComponent(translateCfg.to || 'zh-CN') +
      '&q=' + encodeURIComponent(text);
    return fetchTranslationJson(url, 7000).then(function (json) {
      var trans = extractGoogleAlt(json);
      if (!trans) throw new Error('EMPTY');
      return trans;
    });
  }

  function requestTranslation(text, rect, token) {
    var providers = [translateMyMemory, translateGoogleClient, translateGoogleAlt];
    var errors = [];
    function tryNext(i) {
      if (token !== selToken) return Promise.reject({ all: errors });
      if (i >= providers.length) return Promise.reject({ all: errors });
      return providers[i](text).catch(function (err) {
        errors.push(err);
        return tryNext(i + 1);
      });
    }
    tryNext(0).then(function (trans) {
      if (token !== selToken || !trans) return;
      cacheSet(text, trans);
      if (!selCtx || selCtx.text !== text) return;
      selCtx.loading = false;
      selCtx.translated = trans;
      showSelCard(selResultHtml(text, trans), selCtx.rect || rect);
    }).catch(function (err) {
      if (token !== selToken || !selCtx || selCtx.text !== text) return;
      var list = err && err.all ? err.all : [err];
      var joined = list.map(function (e) { return String((e && e.message) || e || ''); }).join(' ');
      var msg;
      if (/abort|timeout|超时/i.test(joined)) msg = '翻译超时，请检查网络后重试。';
      else if (/Failed to fetch|NetworkError|Load failed|network/i.test(joined)) msg = '没连上翻译服务，请检查网络后重试。';
      else if (/^HTTP 5\d\d/m.test(joined)) msg = '翻译服务暂时不可用，请稍后重试。';
      else if (/RATE|QUOTA|429/i.test(joined)) msg = '翻译服务有点忙，请稍等几秒再试。';
      else msg = '翻译失败，请稍后重试。';
      selCtx.loading = false;
      selCtx.error = true;
      showSelCard(selErrorHtml(text, msg), selCtx.rect || rect);
    });
  }

  function retrySelTranslation() {
    if (!selCtx || !selCtx.error) return;
    var text = selCtx.text;
    var rect = selCtx.rect;
    var token = ++selToken;
    selCtx = { text: text, rect: rect, loading: true };
    showSelCard(selLoadingHtml(text), rect);
    requestTranslation(text, rect, token);
  }

  function showSelFor(text, rect) {
    var clean = cleanSelText(text);
    if (!clean) { hideSelCard(); return; }
    if (selCtx && selCtx.text === clean) {
      var openCard = selCardEl();
      if (openCard && !openCard.hidden) {
        selCtx.rect = rect;
        placeSelCard(rect);
        return;
      }
    }
    if (popCtx) closePopover();
    var maxChars = Number(translateCfg.maxChars) || 280;
    if (clean.length > maxChars) {
      selCtx = { text: clean, rect: rect, invalid: true };
      showSelCard(selInfoHtml(clean, '选中的内容较长，请控制在 ' + maxChars + ' 个字符以内。'), rect);
      return;
    }
    if (!/[A-Za-z]/.test(clean)) {
      selCtx = { text: clean, rect: rect, invalid: true };
      showSelCard(selInfoHtml(clean, '请选中英文单词或句子。'), rect);
      return;
    }
    var local = findGlossaryForText(clean);
    if (local) {
      selCtx = { text: clean, rect: rect, local: true };
      showSelCard(selLocalHtml(local.entry), rect);
      return;
    }
    var cached = cacheGet(clean);
    if (cached) {
      selCtx = { text: clean, rect: rect, translated: cached };
      showSelCard(selResultHtml(clean, cached), rect);
      return;
    }
    var token = ++selToken;
    selCtx = { text: clean, rect: rect, loading: true };
    showSelCard(selLoadingHtml(clean), rect);
    requestTranslation(clean, rect, token);
  }

  function maybeShowSelFromSelection() {
    if (!document.getElementById('articleMain')) {
      if (selCtx) hideSelCard();
      return;
    }
    var picked = getReadableSelection();
    if (!picked) {
      if (selCtx) hideSelCard();
      return;
    }
    showSelFor(picked.text, picked.rect);
  }

  function queueSelectionCheck(delay) {
    if (selMouseTimer) clearTimeout(selMouseTimer);
    selMouseTimer = setTimeout(function () {
      selMouseTimer = null;
      if (selPointerDown) return;
      maybeShowSelFromSelection();
    }, delay);
  }

  function selTargetReadable(t) {
    if (!t || !t.closest) return false;
    if (!t.closest('#articleMain')) return false;
    return !!t.closest('.article-body, .article-head');
  }

  function onDocMouseDown(e) {
    var t = e.target;
    if (t && t.closest && t.closest('#selCard')) {
      selCardGuardUntil = Date.now() + 600;
      e.preventDefault();
      return;
    }
    selCardGuardUntil = 0;
    selPointerDown = true;
    selDownInReadable = selTargetReadable(t);
    if (selCtx) hideSelCard();
  }

  function onDocTouchStart(e) {
    var t = e.target;
    if (t && t.closest && t.closest('#selCard')) {
      selCardGuardUntil = Date.now() + 600;
      return;
    }
    selCardGuardUntil = 0;
    selPointerDown = true;
    selDownInReadable = selTargetReadable(t);
    if (selCtx) hideSelCard();
  }

  function onDocMouseUp(e) {
    var t = e.target;
    if (t && t.closest && t.closest('#selCard')) { selPointerDown = false; return; }
    selPointerDown = false;
    if (selDownInReadable) queueSelectionCheck(10);
    selDownInReadable = false;
  }

  function onDocTouchEnd(e) {
    var t = e.target;
    if (t && t.closest && t.closest('#selCard')) { selPointerDown = false; return; }
    selPointerDown = false;
    if (selDownInReadable) queueSelectionCheck(260);
    selDownInReadable = false;
  }

  function onDocTouchCancel() {
    selPointerDown = false;
    selDownInReadable = false;
  }

  function onSelChange() {
    if (selPointerDown || Date.now() < selCardGuardUntil) return;
    if (selChangeTimer) clearTimeout(selChangeTimer);
    selChangeTimer = setTimeout(function () {
      selChangeTimer = null;
      if (selPointerDown || Date.now() < selCardGuardUntil) return;
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || !cleanSelText(sel.toString())) {
        if (selCtx) hideSelCard();
        return;
      }
      maybeShowSelFromSelection();
    }, 260);
  }

  function onSelScroll(e) {
    var t = e && e.target;
    if (t && t.nodeType === 1 && t.closest && (t.closest('#selCard') || t.closest('#exprPopover'))) return;
    if (selCtx && typeof selCtx.scrollY === 'number') {
      var pos = selScrollPos();
      if (Math.abs(pos.y - selCtx.scrollY) > 0.5 || Math.abs(pos.x - (selCtx.scrollX || 0)) > 0.5) {
        hideSelCard();
      }
    }
    if (popCtx && (window.innerWidth || document.documentElement.clientWidth || 1024) > 640) {
      var r = refreshPopAnchor();
      var vh = window.innerHeight || document.documentElement.clientHeight || 768;
      if (!r || r.bottom < 0 || r.top > vh) closePopover();
      else positionPopover();
    }
  }

  function onWinResize() {
    if (selCtx) {
      var card = selCardEl();
      if (card && !card.hidden) placeSelCard(selCtx.rect);
    }
    if (popCtx) {
      refreshPopAnchor();
      positionPopover();
    }
  }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function showToast(msg, kind) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (kind === 'warn' ? ' toast-warn' : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); el.hidden = true; }, 3600);
  }

  /* ---------- 路由 ---------- */
  var cleanupFns = [];
  var views = {};

  function registerCleanup(fn) { if (typeof fn === 'function') cleanupFns.push(fn); }

  function runCleanup() {
    while (cleanupFns.length) {
      var fn = cleanupFns.pop();
      try { fn(); } catch (e) { /* ignore */ }
    }
  }

  function parseHash() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var clean = raw.split('?')[0];
    var parts = clean.split('/').filter(Boolean).map(function (p) {
      try { return decodeURIComponent(p); } catch (e) { return p; }
    });
    if (!parts.length) return { name: 'home', raw: raw };
    var a = parts[0], id = parts[1] || '';
    if (a === 'videos' || a === 'video') return id ? { name: 'video', id: id, raw: raw } : { name: 'videos', raw: raw };
    if (a === 'news') return id ? { name: 'newsItem', id: id, raw: raw } : { name: 'news', raw: raw };
    if (a === 'articles' || a === 'article') return id ? { name: 'article', id: id, raw: raw } : { name: 'articles', raw: raw };
    if (a === 'listening') return id ? { name: 'lesson', id: id, raw: raw } : { name: 'listening', raw: raw };
    if (a === 'notebook') return { name: 'notebook', raw: raw };
    return { name: 'notFound', raw: raw };
  }

  var NAV_MAP = { home: '', videos: 'videos', video: 'videos', news: 'news', newsItem: 'news', articles: 'articles', article: 'articles', listening: 'listening', lesson: 'listening', notebook: 'notebook', notFound: '' };

  function updateNav(route) {
    var key = NAV_MAP[route.name] || '';
    var links = document.querySelectorAll('.site-nav a[data-nav]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-nav') === key) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
  }

  function handleRoute() {
    var app = document.getElementById('app');
    if (!app) return;
    runCleanup();
    closePopover();
    hideSelCard();
    document.body.classList.remove('drawer-open');
    var route = parseHash();
    M.currentRoute = route;
    var view = views[route.name] || views.notFound;
    var out;
    try {
      out = view ? view(route) : { html: '<div class="empty-card"><h2>页面不存在</h2><p><a href="#/">回到首页</a></p></div>' };
    } catch (err) {
      if (window.console) console.error(err);
      out = { html: '<div class="empty-card"><h2>页面加载出错了</h2><p>' + esc(err && err.message || err) + '</p><p><a href="#/">返回首页</a></p></div>' };
    }
    app.innerHTML = out.html || '';
    document.title = (out.title ? out.title + ' · ' : '') + (cfg.siteName || '页边 · Margin');
    updateNav(route);
    if (!handleRoute.keepScroll) window.scrollTo(0, 0);
    handleRoute.keepScroll = false;
    if (out.bind) {
      try { out.bind(app); } catch (err2) {
        if (window.console) console.error(err2);
        showToast('页面交互初始化失败：' + (err2 && err2.message || err2), 'warn');
      }
    }
  }

  function handleRefreshClick(btn) {
    if (!btn || btn.dataset.busy) return;
    btn.dataset.busy = '1';
    var old = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '更新中…';
    live.refresh().then(function (res) {
      var st = (res && res.status) || [];
      var okN = st.filter(function (s) { return s.ok; }).length;
      var failN = st.filter(function (s) { return !s.ok; }).length;
      showToast('更新完成：' + okN + ' 个来源成功' + (failN ? '，' + failN + ' 个失败（已保留缓存）' : ''), failN ? 'warn' : 'ok');
    }).catch(function () {
      showToast('更新失败，已继续使用缓存内容', 'warn');
    }).then(function () {
      btn.disabled = false;
      btn.innerHTML = old;
      delete btn.dataset.busy;
      if (M.currentRoute) {
        handleRoute.keepScroll = true;
        handleRoute();
      }
    });
  }

  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#selCard')) {
      if (t.closest('[data-sel-close]')) {
        e.preventDefault();
        hideSelCard();
      } else if (t.closest('[data-sel-retry]')) {
        e.preventDefault();
        retrySelTranslation();
      }
      return;
    }
    var expr = t.closest('.expr, .g-chip');
    if (expr) {
      var sel = window.getSelection ? window.getSelection() : null;
      if (sel && !sel.isCollapsed && cleanSelText(sel.toString())) return;
      e.preventDefault();
      var itemId = expr.getAttribute('data-item-id');
      var exprId = expr.getAttribute('data-expr-id');
      var found = find.reading(itemId);
      if (found) openPopover(found.item, exprId, expr);
      return;
    }
    if (t.closest('.js-save-expr')) {
      e.preventDefault();
      if (popCtx) {
        var saved = vocabApi.toggle(popCtx.item, popCtx.entry);
        renderPopover();
        showToast(saved ? '已收藏到“我的页边”' : '已取消收藏');
      }
      return;
    }
    if (t.closest('[data-close-pop]') || t.id === 'exprBackdrop') {
      closePopover();
      return;
    }
    if (t.closest('#exprPopover')) return;
    if (popCtx) closePopover();

    var refreshBtn = t.closest('.js-refresh-live');
    if (refreshBtn) {
      e.preventDefault();
      handleRefreshClick(refreshBtn);
      return;
    }

    var liveReadBtn = t.closest('[data-live-read]');
    if (liveReadBtn) {
      e.preventDefault();
      var liveId = liveReadBtn.getAttribute('data-live-read');
      if (liveId) {
        marks.setRead(liveId, true);
        showToast('已标记看过，自动补充下一条');
        if (M.currentRoute) {
          handleRoute.keepScroll = true;
          handleRoute();
        }
      }
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      closePopover();
      hideSelCard();
      if (typeof M.onEscape === 'function') M.onEscape();
    }
  }

  function refreshLiveView() {
    var r = M.currentRoute;
    if (!r || ['home', 'videos', 'articles', 'news', 'listening'].indexOf(r.name) < 0) return;
    handleRoute.keepScroll = true;
    handleRoute();
  }

  function checkLiveCacheAuto() {
    return live.loadCache().then(function (changed) {
      if (changed) {
        showToast('已同步网站最新内容');
        refreshLiveView();
      }
      return changed;
    });
  }

  function autoServerRefresh() {
    if (!/^https?:/.test(location.protocol)) return;
    var last = Number(store.get(K.liveAuto, 0)) || 0;
    if (Date.now() - last < 6 * 3600 * 1000) return;
    store.set(K.liveAuto, Date.now());
    var prevItems = (live.remote && live.remote.items) || [];
    fetchWithTimeout('/api/refresh', { method: 'POST', headers: { 'Accept': 'application/json' } }, 30000)
      .then(function (res) {
        if (!res.ok) throw new Error('no-server');
        return res.json();
      })
      .then(function (json) {
        if (!json || !Array.isArray(json.status)) return;
        var items = Array.isArray(json.items) ? json.items : [];
        var merged = dedupeLive(items.concat(prevItems));
        var out = { items: merged, status: json.status, updatedAt: json.updatedAt || new Date().toISOString(), via: 'server' };
        live.remote = out;
        store.set(K.live, out);
        showToast('已自动更新站外内容');
        refreshLiveView();
      })
      .catch(function () { /* 静态站点没有 /api/refresh，由 live-cache.json 或手动检查补上 */ });
  }

  function startLiveAuto() {
    var lastCheck = Date.now();
    var tick = function () {
      if (document.hidden) return;
      if (Date.now() - lastCheck < 60000) return;
      lastCheck = Date.now();
      checkLiveCacheAuto();
    };
    setInterval(function () {
      if (document.hidden) return;
      lastCheck = Date.now();
      checkLiveCacheAuto();
    }, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('online', function () {
      lastCheck = 0;
      tick();
      autoServerRefresh();
    });
    autoServerRefresh();
  }

  function init() {
    document.addEventListener('click', onDocClick);
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('touchstart', onDocTouchStart);
    document.addEventListener('mouseup', onDocMouseUp);
    document.addEventListener('touchend', onDocTouchEnd);
    document.addEventListener('touchcancel', onDocTouchCancel);
    document.addEventListener('selectionchange', onSelChange);
    window.addEventListener('scroll', onSelScroll, true);
    document.addEventListener('scroll', onSelScroll, true);
    window.addEventListener('resize', onWinResize);
    window.addEventListener('blur', function () { selPointerDown = false; selDownInReadable = false; });
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', function () { handleRoute(); });
    window.addEventListener('beforeunload', function () {
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    });
    var start = function () { handleRoute(); startLiveAuto(); };
    if (/^https?:/.test(location.protocol)) live.loadCache().then(start, start);
    else start();
  }

  var M = {
    cfg: cfg,
    data: data,
    K: K,
    store: store,
    live: live,
    find: find,
    marks: marks,
    vocab: vocabApi,
    views: views,
    currentRoute: null,
    onEscape: null,
    esc: esc,
    stripHtml: stripHtml,
    fmtDate: fmtDate,
    fmtDateShort: fmtDateShort,
    fmtUpdated: fmtUpdated,
    fmtToday: fmtToday,
    todayKey: todayKey,
    hashStr: hashStr,
    escapeRe: escapeRe,
    wordCount: wordCount,
    debounce: debounce,
    fetchWithTimeout: fetchWithTimeout,
    curatedUrls: curatedUrls,
    getDrafts: getDrafts,
    saveDraft: saveDraft,
    deleteDraft: deleteDraft,
    registerCleanup: registerCleanup,
    runCleanup: runCleanup,
    registerView: function (name, fn) { views[name] = fn; },
    handleRoute: handleRoute,
    showToast: showToast,
    closePopover: closePopover,
    closeSelCard: hideSelCard,
    init: init
  };

  window.MarginApp = M;
})();
