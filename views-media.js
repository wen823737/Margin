/* 页边 · Margin — 视图：首页、视频列表、视频详情、404 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var esc = M.esc;

  var VIDEO_GROUPS = [
    { key: 'all', label: '全部' },
    { key: 'nature', label: '自然与科学' },
    { key: 'ideas', label: '思想与历史' },
    { key: 'people', label: '人物与成长' }
  ];
  var GROUP_LABEL = { nature: '自然与科学', ideas: '思想与历史', people: '人物与成长' };
  var KIND_LABEL = { video: '视频', article: '文章', news: '新闻', listening: '听力' };
  var COMPANIONS = {
    'to-know-a-place': { href: '#/article/meadow', label: '伴读文章 · 用一生去认识一个地方', desc: '配合短片写的原创随笔：认识一个地方，不是收集 facts，而是像陪伴一个人那样。' }
  };

  var videoGroup = 'all';

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function normUrl(u) {
    return String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
  }

  function accentLabel(a) {
    return /gb/i.test(a || '') ? '英音' : '美音';
  }

  function freshLive(kind) {
    var curated = M.curatedUrls();
    return M.live.getItems().filter(function (it) {
      if (kind && it.kind !== kind) return false;
      if (curated[normUrl(it.url)]) return false;
      if (M.marks.isRead(it.id)) return false;
      return true;
    });
  }

  function liveStatusHtml() {
    var status = M.live.getStatus();
    var updated = M.fmtUpdated(M.live.getUpdatedAt());
    var via = M.live.getVia();
    var chips = status.map(function (s) {
      return '<span class="src-pill ' + (s.ok ? 'ok' : 'fail') + '" title="' + esc(s.message || '') + '">' +
        esc(s.source) + ' · ' + (s.ok ? '已更新 ' + s.count + ' 条' : '未连上') + '</span>';
    }).join('');
    var fails = status.filter(function (s) { return !s.ok; });
    return '' +
      '<div class="live-bar">' +
        '<div class="live-meta"><span class="live-dot" aria-hidden="true"></span>最近更新：<b>' + esc(updated) + '</b><span class="live-via">来自 ' + esc(via) + '</span></div>' +
        '<button type="button" class="btn btn-primary btn-sm js-refresh-live">检查更新</button>' +
      '</div>' +
      (chips ? '<div class="src-pills">' + chips + '</div>' : '') +
      (fails.length ? '<p class="live-fail-note">未连上：' + fails.map(function (s) { return esc(s.source) + '（' + esc(s.message || '网络不可用') + '）'; }).join('；') + '（继续使用缓存）</p>' : '');
  }

  function liveItemCard(it) {
    return '' +
      '<article class="live-item">' +
        '<a class="live-item-link" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' +
          '<div class="live-item-top">' +
            '<span class="live-kind k-' + esc(it.kind) + '">' + esc(KIND_LABEL[it.kind] || '外链') + '</span>' +
            '<span class="live-source">' + esc(it.source) + '</span>' +
            '<span class="live-date">' + esc(M.fmtDateShort(it.date || '')) + '</span>' +
          '</div>' +
          '<h3>' + esc(it.title) + '</h3>' +
          (it.summary ? '<p>' + esc(clip(it.summary, 118)) + '</p>' : '') +
          '<span class="live-ext">去原站阅读 / 收听 ↗</span>' +
        '</a>' +
        '<div class="live-item-actions">' +
          '<button type="button" class="live-read-btn" data-live-read="' + esc(it.id) + '">看过 · 隐藏</button>' +
        '</div>' +
      '</article>';
  }

  function externalVideoStrip() {
    var items = freshLive('video');
    return '' +
      '<section class="section external-section">' +
        '<div class="section-head"><div><div class="section-kicker">最新更新</div><h2>站外最新视频</h2></div></div>' +
        liveStatusHtml() +
        (items.length
          ? '<div class="live-grid">' + items.slice(0, 6).map(liveItemCard).join('') + '</div>'
          : '<div class="empty-note">暂无未看的站外视频条目，点击“检查更新”获取。</div>') +
      '</section>';
  }

  function getBatch() {
    var today = M.todayKey();
    var b = M.store.get(M.K.batch, null);
    if (!b || b.date !== today || typeof b.n !== 'number') b = { date: today, n: 0 };
    return b;
  }

  function dailyPick(list, salt, batchN) {
    if (!list || !list.length) return null;
    var h = M.hashStr(M.todayKey() + '|' + salt);
    return list[(h + batchN) % list.length];
  }

  function dailyPickUnseen(list, salt, batchN, isDone) {
    var arr = list || [];
    if (!arr.length) return null;
    var pool = arr.filter(function (it) { return !isDone(it); });
    if (!pool.length) pool = arr;
    var h = M.hashStr(M.todayKey() + '|' + salt);
    return pool[(h + batchN) % pool.length];
  }

  function notFoundOut(title) {
    return {
      title: title || '页面不存在',
      html: '' +
        '<div class="empty-card">' +
          '<div class="empty-num">404</div>' +
          '<h2>这一页没有找到</h2>' +
          '<p>链接可能写错了，或者内容已经换了位置。</p>' +
          '<div class="empty-actions"><a class="btn btn-primary" href="#/">回到首页</a><a class="btn btn-ghost" href="#/articles">看看文章</a></div>' +
        '</div>'
    };
  }

  /* ================= 首页 ================= */
  function homeView() {
    var batch = getBatch();
    var date = M.todayKey();
    var quotes = M.data.quotes || [];
    var q = dailyPick(quotes, 'quote', 0) || { en: '', zh: '', by: '', from: '' };
    var vp = dailyPickUnseen(M.data.videos, 'video', batch.n, function (v) { return M.marks.isWatched(v.id); });
    var newsPool = (M.data.news || []).concat(M.data.briefs || []);
    var np = dailyPickUnseen(newsPool, 'news', batch.n, function (n) { return M.marks.isRead(n.id); });
    var ap = dailyPickUnseen(M.data.articles, 'article', batch.n, function (a) { return M.marks.isRead(a.id); });
    var lp = dailyPickUnseen(M.data.listening, 'listen', batch.n, function (l) { return M.marks.isListened(l.id); });

    var vocab = M.vocab.all();
    var readIds = M.store.get(M.K.read, []);
    var listenedIds = M.store.get(M.K.listened, []);
    var watchedN = readIds.filter(function (id) { return id.indexOf('video:') === 0; }).length;
    var readN = readIds.filter(function (id) {
      return id.indexOf('video:') !== 0 && !!(M.find.reading(id) || M.find.newsItem(id));
    }).length;
    var drafts = M.getDrafts();
    var stats = [
      { n: vocab.length, label: '收藏表达' },
      { n: readN + watchedN, label: '读完 / 看完' },
      { n: listenedIds.length, label: '听完听力课' },
      { n: Object.keys(drafts).length, label: '仿写草稿' }
    ];

    var listens = M.data.listening || [];
    var themedN = listens.filter(function (l) { return l.category === 'themed'; }).length;
    var dailyN = listens.filter(function (l) { return l.category === 'daily'; }).length;

    var liveItems = freshLive(null).slice(0, 6);
    var liveHtml = liveItems.length
      ? '<div class="live-grid">' + liveItems.map(liveItemCard).join('') + '</div>'
      : '<div class="empty-note">暂无未看的站外新条目，点击“检查更新”获取。</div>';

    var picks = [
      {
        cls: 'p1', num: '01', kind: '视频', href: vp ? '#/videos/' + vp.id : '#/videos',
        title: vp ? vp.title : '精选短片', sub: vp ? vp.zhTitle : '',
        desc: vp ? vp.blurbZh : '', meta: vp ? [vp.source, vp.duration, vp.level] : [], cta: '看视频 →'
      },
      {
        cls: 'p2', num: '02', kind: np && np.type === 'brief' ? '新闻 · 简报' : '新闻 · 深读', href: np ? '#/news/' + np.id : '#/news',
        title: np ? np.title : '今日新闻', sub: np ? np.zhTitle : '',
        desc: np ? (np.summaryZh || np.zhDek || '') : '', meta: np ? [np.source, np.level, np.topic] : [], cta: '读新闻 →'
      },
      {
        cls: 'p3', num: '03', kind: '文章', href: ap ? '#/article/' + ap.id : '#/articles',
        title: ap ? ap.title : '深度文章', sub: ap ? ap.zhTitle : '',
        desc: ap ? (ap.zhDek || '') : '', meta: ap ? [ap.source, ap.readMinutes + ' 分钟', ap.level] : [], cta: '读文章 →'
      }
    ];

    var html = '' +
      '<section class="home-hero">' +
        '<div class="hero-copy">' +
          '<div class="eyebrow">' + esc(M.fmtToday()) + '</div>' +
          '<h1>每天一点，<br>读进英文的<span class="hl">缝隙</span>里。</h1>' +
          '<div class="hero-actions">' +
            '<a class="btn btn-primary" href="#/articles">从一篇文章开始</a>' +
            '<a class="btn btn-ghost" href="#/listening">去练听力</a>' +
          '</div>' +
          '<div class="hero-stats">' +
            stats.map(function (s) { return '<div class="stat"><b>' + s.n + '</b><span>' + esc(s.label) + '</span></div>'; }).join('') +
          '</div>' +
        '</div>' +
        '<aside class="hero-quote" aria-label="今日摘句">' +
          '<div class="quote-label">今日摘句 · Daily Lines</div>' +
          '<blockquote>“' + esc(q.en) + '”</blockquote>' +
          '<p class="quote-zh">' + esc(q.zh) + '</p>' +
          '<div class="quote-by">— ' + esc(q.by) + (q.from ? '<span>' + esc(q.from) + '</span>' : '') + '</div>' +
          '<div class="quote-mark" aria-hidden="true">”</div>' +
        '</aside>' +
      '</section>' +

      '<section class="section">' +
        '<div class="section-head">' +
          '<div><div class="section-kicker">Daily Three</div><h2>今日三选</h2></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="pickShuffle">换一批</button>' +
        '</div>' +
        '<div class="pick-grid">' +
          picks.map(function (p) {
            return '' +
              '<a class="pick-card ' + p.cls + '" href="' + esc(p.href) + '">' +
                '<div class="pick-top"><span class="pick-num">' + p.num + '</span><span class="pick-kind">' + esc(p.kind) + '</span></div>' +
                '<h3 class="pick-title">' + esc(p.title) + '</h3>' +
                (p.sub ? '<div class="pick-sub">' + esc(p.sub) + '</div>' : '') +
                '<p class="pick-desc">' + esc(clip(p.desc || '', 96)) + '</p>' +
                '<div class="pick-foot">' +
                  '<div class="pick-meta">' + p.meta.filter(Boolean).map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' +
                  '<span class="pick-cta">' + esc(p.cta) + '</span>' +
                '</div>' +
              '</a>';
          }).join('') +
        '</div>' +
      '</section>' +

      '<section class="section">' +
        '<div class="section-head">' +
          '<div><div class="section-kicker">Listen</div><h2>今日磨耳朵</h2></div>' +
          '<a class="btn btn-ghost btn-sm" href="#/listening">全部听力 →</a>' +
        '</div>' +
        '<div class="listen-teaser-grid">' +
          (lp ? '' +
            '<a class="listen-teaser" href="#/listening/' + esc(lp.id) + '">' +
              '<div class="lt-top"><span class="lt-chip">' + (lp.category === 'daily' ? '日常英语' : '主题精听') + '</span><span>' + esc(lp.level) + ' · ' + accentLabel(lp.accent) + ' · ' + lp.sentences.length + ' 句</span></div>' +
              '<h3>' + esc(lp.title) + '</h3>' +
              '<div class="lt-zh">' + esc(lp.zh) + '</div>' +
              '<p>' + esc(clip(lp.summaryZh || '', 116)) + '</p>' +
              '<span class="lt-cta">去听这一课 →</span>' +
            '</a>' : '') +
          '<div class="listen-paths">' +
            '<div class="lp-item"><div class="lp-info"><b>主题精听</b><span>' + themedN + ' 课</span></div><a class="btn btn-ghost btn-sm" href="#/listening">去看看</a></div>' +
            '<div class="lp-item"><div class="lp-info"><b>日常英语</b><span>' + dailyN + ' 课</span></div><a class="btn btn-ghost btn-sm" href="#/listening">去看看</a></div>' +
            '<div class="lp-item"><div class="lp-info"><b>站外原声</b><span>BBC · VOA</span></div><a class="btn btn-ghost btn-sm" href="#/listening">打开原声</a></div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="section">' +
        '<div class="section-head">' +
          '<div><div class="section-kicker">Fresh from the sources</div><h2>更新动态</h2></div>' +
        '</div>' +
        '<div class="live-panel" id="livePanel">' + liveStatusHtml() + liveHtml + '</div>' +
      '</section>';

    return {
      title: '',
      html: html,
      bind: function (app) {
        var sh = app.querySelector('#pickShuffle');
        if (sh) sh.addEventListener('click', function () {
          var cur = getBatch();
          M.store.set(M.K.batch, { date: date, n: cur.n + 1 });
          M.handleRoute.keepScroll = true;
          M.handleRoute();
        });
      }
    };
  }

  /* ================= 视频列表 ================= */
  var videoShowDone = false;

  function videosView() {
    var all = (M.data.videos || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var doneN = all.filter(function (v) { return M.marks.isWatched(v.id); }).length;
    var base = videoShowDone ? all : all.filter(function (v) { return !M.marks.isWatched(v.id); });
    var list = base.filter(function (v) { return videoGroup === 'all' || v.group === videoGroup; });
    var toggleChip = doneN
      ? '<button type="button" class="filter-chip filter-chip-toggle' + (videoShowDone ? ' is-active' : '') + '" data-vshowdone="1" aria-pressed="' + (videoShowDone ? 'true' : 'false') + '">含已看 ' + doneN + '</button>'
      : '';
    var emptyHtml;
    if (list.length) {
      emptyHtml = '<div class="video-grid">' +
        list.map(function (v) {
          var done = M.marks.isWatched(v.id);
          return '' +
            '<a class="video-card' + (done ? ' is-done' : '') + '" href="#/videos/' + esc(v.id) + '">' +
              '<div class="video-thumb">' +
                (v.poster ? '<img loading="lazy" src="' + esc(v.poster) + '" alt="" onerror="this.style.display=\'none\'">' : '') +
                '<span class="thumb-dur">' + esc(v.duration) + '</span>' +
                '<span class="thumb-level">' + esc(v.level) + '</span>' +
                '<span class="thumb-play" aria-hidden="true">▶</span>' +
              '</div>' +
              '<div class="video-card-body">' +
                '<div class="card-meta"><span>' + esc(v.source) + '</span><span>' + esc(v.topic) + '</span></div>' +
                '<h3>' + esc(v.title) + '</h3>' +
                '<div class="video-zh">' + esc(v.zhTitle) + '</div>' +
                '<p>' + esc(clip(v.blurbZh || '', 86)) + '</p>' +
                '<div class="video-card-foot"><span>' + esc(GROUP_LABEL[v.group] || v.topic) + '</span>' +
                  (done ? '<span class="done-tag">已看 ✓</span>' : '<span>精读稿</span>') + '</div>' +
              '</div>' +
            '</a>';
        }).join('') +
      '</div>';
    } else if (all.length && !videoShowDone && doneN === all.length) {
      emptyHtml = '<div class="empty-note">内置短片已全部看完 ✓ 下方“站外最新视频”还有新内容，也可以把已看过的重新打开复习。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-vshowdone="1">显示已看</button></div></div>';
    } else {
      emptyHtml = '<div class="empty-note">这个筛选下暂时没有未看的短片。' + (doneN ? '<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-vshowdone="1">显示已看</button></div>' : '') + '</div>';
    }
    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">视频 · Videos</div>' +
        '<h1>看一段短片，<br>把耳朵交给英语。</h1>' +
      '</section>' +
      '<div class="filter-row" role="group" aria-label="按主题筛选视频">' +
        VIDEO_GROUPS.map(function (g) {
          return '<button type="button" class="filter-chip' + (videoGroup === g.key ? ' is-active' : '') + '" data-vgroup="' + g.key + '">' + g.label + '</button>';
        }).join('') + toggleChip +
      '</div>' +
      emptyHtml +
      externalVideoStrip();

    return {
      title: '视频',
      html: html,
      bind: function (app) {
        app.querySelectorAll('[data-vgroup]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            videoGroup = btn.getAttribute('data-vgroup');
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
        app.querySelectorAll('[data-vshowdone]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            videoShowDone = !videoShowDone;
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
      }
    };
  }

  /* ================= 视频详情 ================= */
  var vimeoCbs = [];
  function loadVimeoSdk(cb) {
    if (window.Vimeo && window.Vimeo.Player) { cb(true); return; }
    var existing = document.getElementById('vimeoSdk');
    if (existing && existing.getAttribute('data-failed') === '1') { cb(false); return; }
    vimeoCbs.push(cb);
    if (existing) return;
    var s = document.createElement('script');
    s.id = 'vimeoSdk';
    s.src = 'https://player.vimeo.com/api/player.js';
    s.onload = function () {
      var cbs = vimeoCbs; vimeoCbs = [];
      cbs.forEach(function (f) { try { f(true); } catch (e) { /* ignore */ } });
    };
    s.onerror = function () {
      s.setAttribute('data-failed', '1');
      var cbs = vimeoCbs; vimeoCbs = [];
      cbs.forEach(function (f) { try { f(false); } catch (e) { /* ignore */ } });
    };
    document.head.appendChild(s);
  }

  function videoView(route) {
    var v = M.find.video(route.id);
    if (!v) return notFoundOut('视频不存在');
    var all = M.data.videos || [];
    var idx = all.indexOf(v);
    var prev = all[(idx - 1 + all.length) % all.length];
    var next = all[(idx + 1) % all.length];
    var subs = v.subtitles || { note: '', lines: [], words: [] };
    var comp = COMPANIONS[v.id];
    var origin = /^https?:/.test(location.protocol) ? location.origin : '';
    var watched = M.marks.isWatched(v.id);

    var ytId = (v.embed && v.embed.type === 'youtube') ? v.embed.id : '';
    var vimeoId = (v.embed && v.embed.type === 'vimeo') ? v.embed.id : '';
    var officialLinks = [];
    if (ytId) officialLinks.push({
      href: 'https://www.youtube.com/watch?v=' + encodeURIComponent(ytId),
      label: 'YouTube 官方完整字幕稿 ↗',
      hint: '打开后点视频下方“更多…”→“显示字幕稿”（Show transcript）；字幕设置里可自动翻译成中文。'
    });
    if (v.lessonUrl) officialLinks.push({
      href: v.lessonUrl,
      label: 'TED-Ed 原课页 ↗',
      hint: 'TED-Ed 官方课程页，提供多语言字幕与课程资料。'
    });
    if (vimeoId) officialLinks.push({
      href: 'https://vimeo.com/' + encodeURIComponent(vimeoId),
      label: 'Vimeo 原片 ↗',
      hint: '若上传者提供了字幕，可在播放器里用 CC 开启；上方“字幕”开关也会自动请求 Vimeo 原生字幕。'
    });
    if (v.sourceUrl) officialLinks.push({
      href: v.sourceUrl,
      label: 'Aeon 原页 ↗',
      hint: '原片介绍、创作者信息与官方播放器。'
    });

    var html = '' +
      '<div class="reader-top">' +
        '<a class="back-link" href="#/videos">← 全部视频</a>' +
        '<div class="reader-tools">' +
          '<button type="button" class="btn btn-ghost btn-sm js-watched-toggle' + (watched ? ' is-read' : '') + '" aria-pressed="' + (watched ? 'true' : 'false') + '">' + (watched ? '已看过 ✓' : '标记看过') + '</button>' +
        '</div>' +
      '</div>' +
      '<header class="video-head">' +
        '<div class="eyebrow">' + esc(v.source) + ' · ' + esc(v.topic) + ' · ' + esc(v.level) + ' · ' + esc(v.duration) + '</div>' +
        '<h1>' + esc(v.title) + '</h1>' +
        '<div class="article-zh">' + esc(v.zhTitle) + '</div>' +
        '<p class="video-heading">' + esc(v.heading || '') + '</p>' +
      '</header>' +

      '<section class="video-stage" id="videoStage" aria-label="视频播放器">' +
        (v.poster ? '<img class="stage-bg" src="' + esc(v.poster) + '" alt="" onerror="this.style.display=\'none\'">' : '') +
        '<div class="stage-cover" id="stageCover">' +
          '<div class="stage-badge">' + esc(v.source) + ' · ' + esc(v.duration) + '</div>' +
          '<button type="button" class="play-btn" id="playBtn">' +
            '<span class="play-icon" aria-hidden="true">▶</span>' +
            '<span class="play-text"><b>播放影片</b><em>' + (v.embed && v.embed.type === 'vimeo' ? 'Vimeo' : 'YouTube') + '</em></span>' +
          '</button>' +
        '</div>' +
        '<div class="stage-fallback" id="stageFallback" hidden>' +
          '<div class="fallback-card">' +
            '<b>播放器暂时无法加载</b>' +
            '<p>可继续等待，或去来源网站观看。</p>' +
            '<div class="fallback-actions">' +
              (v.sourceUrl ? '<a class="btn btn-primary btn-sm" href="' + esc(v.sourceUrl) + '" target="_blank" rel="noopener noreferrer">去来源网站观看 ↗</a>' : '') +
              '<button type="button" class="btn btn-ghost btn-sm" id="fallbackWait">继续等待</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="fallbackSubs">用精读稿学习 ↓</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="full-script" id="fullScript" aria-label="完整中英字幕稿">' +
        '<div class="subs-title">完整中英字幕稿</div>' +
        '<p class="full-script-note">原片完整逐字稿属 Aeon / TED-Ed / Pioneer Works 的版权内容，这里不转存；可点下方官方入口看完整稿，或在播放器里开启原生字幕。也可以把自己从官方页面复制的字幕放在下方“我的字幕稿”里（仅保存在当前浏览器，不上传云端）。下面的“精读稿”是编辑整理的浓缩中英对照稿（非逐字），删去语气词与重复，保留影片内容主线与关键表达。若原片没有旁白或未上传字幕，则不存在逐字稿。</p>' +
        '<div class="official-links">' +
          officialLinks.map(function (l) {
            return '<a class="official-link" href="' + esc(l.href) + '" target="_blank" rel="noopener noreferrer">' +
              '<b>' + esc(l.label) + '</b>' +
              (l.hint ? '<span>' + esc(l.hint) + '</span>' : '') +
            '</a>';
          }).join('') +
        '</div>' +
        '<div class="user-script" id="userScript">' +
          '<div class="user-script-head">' +
            '<b>我的字幕稿</b>' +
            '<span class="user-script-tag">仅存本机</span>' +
            '<span class="user-script-count" id="userScriptCount"></span>' +
          '</div>' +
          '<div id="userScriptBody"></div>' +
        '</div>' +
      '</section>' +

      '<div class="sub-toolbar">' +
        '<label class="switch-wrap" for="subToggle">' +
          '<input type="checkbox" id="subToggle" checked>' +
          '<span class="switch" aria-hidden="true"></span>' +
          '<span class="switch-label">字幕 <b id="subState">开启</b></span>' +
        '</label>' +
        '<span class="cc-status" id="ccStatus">精读稿已就绪</span>' +
      '</div>' +

      '<section class="study-subs" id="studySubs" aria-label="精读稿">' +
        '<div class="subs-head">' +
          '<div>' +
            '<div class="subs-title">精读稿 <span class="subs-tag">浓缩</span></div>' +
            (subs.note ? '<div class="subs-note">' + esc(subs.note) + '</div>' : '') +
          '</div>' +
          '<label class="mini-check"><input type="checkbox" id="zhToggle" checked><span>显示中文</span></label>' +
        '</div>' +
        '<ol class="sub-lines" id="subLines">' +
          (subs.lines || []).map(function (l, i) {
            return '<li class="sub-line" data-line="' + i + '">' +
              '<button type="button" class="sub-play" data-play-line="' + i + '" aria-label="朗读第 ' + (i + 1) + ' 句">▶</button>' +
              '<div class="sub-body"><p class="sub-en">' + esc(l.en) + '</p><p class="sub-zh">' + esc(l.zh || '') + '</p></div>' +
            '</li>';
          }).join('') +
        '</ol>' +
        ((subs.words && subs.words.length) ? '<div class="word-bank"><div class="subs-title">关键词</div><div class="word-chips">' +
          subs.words.map(function (w) { return '<span class="word-chip"><b>' + esc(w.en) + '</b><em>' + esc(w.zh) + '</em></span>'; }).join('') +
          '</div></div>' : '') +
      '</section>' +

      '<div class="video-detail-grid">' +
        '<article class="video-main">' +
          '<section class="prose-block">' +
            '<h2 class="block-title">为什么值得看</h2>' +
            '<p>' + esc(v.whyWatch || '') + '</p>' +
          '</section>' +
          (v.blurbEn ? '<section class="prose-block"><h2 class="block-title">影片简介</h2><p class="en-quote">' + esc(v.blurbEn) + '</p><p>' + esc(v.blurbZh || '') + '</p></section>' : '') +
        '</article>' +
        '<aside class="video-side">' +
          (comp ? '<div class="side-card side-companion"><h3>配套阅读</h3><a href="' + esc(comp.href) + '">' + esc(comp.label) + ' →</a></div>' : '') +
          '<div class="side-card">' +
            '<h3>影片信息</h3>' +
            '<dl class="meta-list">' +
              '<div><dt>来源</dt><dd>' + esc(v.source) + '</dd></div>' +
              '<div><dt>时长</dt><dd>' + esc(v.duration) + '</dd></div>' +
              '<div><dt>日期</dt><dd>' + esc(M.fmtDate(v.date)) + '</dd></div>' +
              '<div><dt>主题</dt><dd>' + esc(v.topic) + '</dd></div>' +
              '<div><dt>难度</dt><dd>' + esc(v.level) + '</dd></div>' +
              (v.credits ? '<div><dt>制作</dt><dd>' + esc(v.credits) + '</dd></div>' : '') +
            '</dl>' +
            (v.sourceUrl ? '<a class="btn btn-ghost btn-sm btn-block" href="' + esc(v.sourceUrl) + '" target="_blank" rel="noopener noreferrer">去原页面观看 ↗</a>' : '') +
          '</div>' +
        '</aside>' +
      '</div>' +

      '<nav class="prev-next" aria-label="上一部 / 下一部视频">' +
        (prev && prev.id !== v.id ? '<a class="pn-card" href="#/videos/' + esc(prev.id) + '"><span>← 上一部</span><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
        (next && next.id !== v.id ? '<a class="pn-card pn-next" href="#/videos/' + esc(next.id) + '"><span>下一部 →</span><b>' + esc(next.title) + '</b></a>' : '<span></span>') +
      '</nav>';

    return {
      title: v.title,
      html: html,
      bind: function (app) {
        bindVideo(app, v, subs, origin);
        bindWatchedToggle(app, v);
        bindUserScript(app, v);
      }
    };
  }

  function bindWatchedToggle(app, v) {
    var btn = app.querySelector('.js-watched-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var now = !M.marks.isWatched(v.id);
      M.marks.setWatched(v.id, now);
      btn.classList.toggle('is-read', now);
      btn.setAttribute('aria-pressed', now ? 'true' : 'false');
      btn.textContent = now ? '已看过 ✓' : '标记看过';
      M.showToast(now ? '已标记为看过' : '已取消看过标记');
    });
  }

  function cleanSubtitleText(raw) {
    var text = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var out = [];
    text.split('\n').forEach(function (line) {
      var s = line.trim();
      if (!s) return;
      if (/^WEBVTT/i.test(s) || /^NOTE(\s|$)/i.test(s) || /^STYLE(\s|$)/i.test(s)) return;
      if (/^\d+$/.test(s)) return;
      if (/^\d{1,2}:\d{2}(:\d{2})?[.,]\d{1,3}\s*-->\s*\d{1,2}:\d{2}(:\d{2})?[.,]\d{1,3}/.test(s)) return;
      s = s.replace(/^\d{1,2}:\d{2}(?::\d{2})?\s+/, '');
      s = s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
        .replace(/&#0?39;|&#x27;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
      if (!s) return;
      if (out.length && out[out.length - 1].toLowerCase() === s.toLowerCase()) return;
      out.push(s);
    });
    var merged = [];
    out.forEach(function (s) {
      var last = merged[merged.length - 1];
      if (last && !/[.!?;:。！？…"”’']$/.test(last) && (last + ' ' + s).length <= 260) {
        merged[merged.length - 1] = last + ' ' + s;
      } else {
        merged.push(s);
      }
    });
    return merged;
  }

  function bindUserScript(app, v) {
    var root = app.querySelector('#userScript');
    var body = app.querySelector('#userScriptBody');
    var countEl = app.querySelector('#userScriptCount');
    if (!root || !body) return;
    var editing = false;

    function readRaw() {
      var map = M.store.get(M.K.userSubs, {});
      if (!map || typeof map !== 'object' || Array.isArray(map)) return '';
      return typeof map[v.id] === 'string' ? map[v.id] : '';
    }
    function writeRaw(text) {
      var map = M.store.get(M.K.userSubs, {});
      if (!map || typeof map !== 'object' || Array.isArray(map)) map = {};
      if (String(text || '').trim()) map[v.id] = String(text);
      else delete map[v.id];
      M.store.set(M.K.userSubs, map);
    }
    function render() {
      var raw = readRaw();
      if (!raw && !editing) editing = true;
      if (countEl) countEl.textContent = raw ? '已保存' : '';
      if (!editing && raw) {
        var lines = cleanSubtitleText(raw);
        body.innerHTML =
          '<div class="user-script-tools">' +
            '<button type="button" class="btn btn-ghost btn-sm" id="userScriptEdit">编辑 / 替换</button>' +
            '<button type="button" class="btn btn-text btn-sm btn-danger-text" id="userScriptClear">清空</button>' +
          '</div>' +
          '<div class="user-script-lines">' + (lines.length
            ? lines.map(function (l) { return '<p class="user-sub-line">' + esc(l) + '</p>'; }).join('')
            : '<p class="empty-inline">没有识别到可用字幕行。</p>') + '</div>';
        if (countEl) countEl.textContent = '共 ' + lines.length + ' 段';
        return;
      }
      body.innerHTML =
        '<p class="user-script-hint">从 YouTube「显示字幕稿」、TED-Ed 或 Vimeo 复制完整字幕，或导入 SRT / VTT 文件；保存后只存在当前浏览器，不上传、不同步。</p>' +
        '<textarea id="userScriptInput" class="user-script-input" rows="6" placeholder="粘贴英文字幕或 SRT / VTT 内容…" spellcheck="false">' + esc(raw) + '</textarea>' +
        '<div class="user-script-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" id="userScriptSave">保存字幕</button>' +
          '<label class="btn btn-ghost btn-sm user-script-file">导入 .srt / .vtt / .txt<input type="file" id="userScriptFile" accept=".srt,.vtt,.txt,text/plain,text/vtt" hidden></label>' +
          (raw ? '<button type="button" class="btn btn-text btn-sm" id="userScriptCancel">取消</button>' : '') +
        '</div>';
    }

    root.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#userScriptEdit')) {
        editing = true;
        render();
        return;
      }
      if (t.closest('#userScriptCancel')) {
        editing = false;
        render();
        return;
      }
      if (t.closest('#userScriptSave')) {
        var ta = body.querySelector('#userScriptInput');
        var val = ta ? ta.value : '';
        if (!val.trim()) { M.showToast('请先粘贴字幕内容', 'warn'); return; }
        if (val.length > 400000) { M.showToast('字幕文件太大了，请换小一点的文件', 'warn'); return; }
        writeRaw(val);
        editing = false;
        render();
        M.showToast('字幕已保存到本机');
        return;
      }
      if (t.closest('#userScriptClear')) {
        if (window.confirm('清空这篇视频的本机字幕稿吗？')) {
          writeRaw('');
          editing = true;
          render();
          M.showToast('已清空本机字幕稿');
        }
      }
    });
    root.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.id !== 'userScriptFile') return;
      var f = t.files && t.files[0];
      if (!f) return;
      if (f.size > 400000) { M.showToast('字幕文件太大了（超过 400 KB）', 'warn'); t.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || '');
        writeRaw(text);
        editing = false;
        render();
        M.showToast('已导入字幕到本机');
      };
      reader.onerror = function () { M.showToast('读取字幕文件失败', 'warn'); };
      reader.readAsText(f);
      t.value = '';
    });
    render();
  }

  function bindVideo(app, v, subs, origin) {
    var stage = app.querySelector('#videoStage');
    var cover = app.querySelector('#stageCover');
    var playBtn = app.querySelector('#playBtn');
    var fallback = app.querySelector('#stageFallback');
    var subsPanel = app.querySelector('#studySubs');
    var subToggle = app.querySelector('#subToggle');
    var subState = app.querySelector('#subState');
    var zhToggle = app.querySelector('#zhToggle');
    var ccStatus = app.querySelector('#ccStatus');
    var linesEl = app.querySelector('#subLines');

    var embedLoaded = false;
    var nativeCtl = null;
    var fallbackTimer = null;
    var speakingBtn = null;
    var destroyed = false;

    function marker(text, kind) {
      if (!ccStatus) return;
      ccStatus.textContent = text;
      ccStatus.className = 'cc-status' + (kind ? ' is-' + kind : '');
    }

    function stopSpeak() {
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      if (speakingBtn) {
        speakingBtn.classList.remove('speaking');
        speakingBtn.textContent = '▶';
        speakingBtn = null;
      }
      if (linesEl) linesEl.querySelectorAll('.is-speaking').forEach(function (li) { li.classList.remove('is-speaking'); });
    }

    function speakLine(i, btn) {
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        M.showToast('当前浏览器不支持语音朗读，可以直接跟读字幕稿', 'warn');
        return;
      }
      if (speakingBtn === btn) { stopSpeak(); return; }
      stopSpeak();
      var line = (subs.lines || [])[i];
      if (!line) return;
      var synth = window.speechSynthesis;
      var u = new SpeechSynthesisUtterance(line.en);
      u.lang = 'en-US';
      u.rate = 0.95;
      var voices = [];
      try { voices = synth.getVoices() || []; } catch (e) { voices = []; }
      for (var k = 0; k < voices.length; k++) if (/^en(-|_)/i.test(voices[k].lang)) { u.voice = voices[k]; break; }
      speakingBtn = btn;
      btn.classList.add('speaking');
      btn.textContent = '■';
      var li = btn.closest('.sub-line');
      if (li) li.classList.add('is-speaking');
      u.onend = u.onerror = function () {
        if (speakingBtn === btn) {
          speakingBtn = null;
          btn.classList.remove('speaking');
          btn.textContent = '▶';
          if (li) li.classList.remove('is-speaking');
        }
      };
      try { synth.speak(u); } catch (e2) { stopSpeak(); M.showToast('朗读启动失败，请检查系统语音设置', 'warn'); }
    }

    function applyVimeo(iframe, player, wantOn) {
      try {
        player.getTextTracks().then(function (tracks) {
          if (destroyed) return;
          if (!tracks || !tracks.length) {
            marker('无原生字幕，使用下方字幕稿', 'warn');
            return;
          }
          var en = tracks.filter(function (t) { return /^en/i.test(t.language || ''); })[0] || tracks[0];
          if (wantOn) {
            player.enableTextTrack(en.language, en.label || 'English').then(function () {
              if (!destroyed) marker('已开启 Vimeo 原生字幕');
            }, function () {
              if (!destroyed) marker('原生字幕未开启，使用下方字幕稿', 'warn');
            });
          } else {
            player.disableTextTrack().then(function () {
              if (!destroyed) marker('字幕已关闭');
            }, function () {
              if (!destroyed) marker('精读稿已关闭');
            });
          }
        }, function () {
          if (!destroyed) marker('无法读取原生字幕，使用下方字幕稿', 'warn');
        });
      } catch (e) {
        marker('无法控制原生字幕，使用下方字幕稿', 'warn');
      }
    }

    function sendYT(iframe, func, args) {
      try {
        iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), 'https://www.youtube.com');
      } catch (e) { /* ignore */ }
    }

    function applyYouTube(iframe, on) {
      sendYT(iframe, 'loadModule', ['captions']);
      if (on) {
        setTimeout(function () {
          if (destroyed) return;
          sendYT(iframe, 'setOption', ['captions', 'track', { languageCode: 'en' }]);
        }, 400);
        marker('已请求 YouTube 原生字幕');
      } else {
        sendYT(iframe, 'unloadModule', ['captions']);
        marker('字幕已关闭');
      }
    }

    function setupNative(iframe) {
      if (v.embed.type === 'vimeo') {
        loadVimeoSdk(function (ok) {
          if (destroyed) return;
          if (!ok) { marker('无法加载原生字幕控制', 'warn'); return; }
          try {
            var player = new window.Vimeo.Player(iframe);
            nativeCtl = { set: function (on) { applyVimeo(iframe, player, on); } };
            applyVimeo(iframe, player, subToggle.checked);
          } catch (e) {
            marker('无法连接播放器', 'warn');
          }
        });
      } else {
        nativeCtl = { set: function (on) { applyYouTube(iframe, on); } };
        applyYouTube(iframe, subToggle.checked);
      }
    }

    function loadEmbed() {
      if (embedLoaded) return;
      embedLoaded = true;
      var iframe = document.createElement('iframe');
      iframe.className = 'stage-frame';
      iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('title', v.title);
      if (v.embed.type === 'vimeo') {
        iframe.src = 'https://player.vimeo.com/video/' + encodeURIComponent(v.embed.id) +
          '?autoplay=1&title=0&byline=0&portrait=0&dnt=1&playsinline=1';
      } else {
        iframe.src = 'https://www.youtube.com/embed/' + encodeURIComponent(v.embed.id) +
          '?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&cc_load_policy=1&cc_lang_pref=en' +
          (origin ? '&origin=' + encodeURIComponent(origin) : '');
      }
      cover.hidden = true;
      stage.classList.add('is-playing');
      stage.appendChild(iframe);
      marker('播放器加载中…');
      var loaded = false;
      iframe.addEventListener('load', function () {
        if (destroyed) return;
        loaded = true;
        if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
        fallback.hidden = true;
        setupNative(iframe);
      });
      fallbackTimer = setTimeout(function () {
        if (destroyed || loaded) return;
        fallback.hidden = false;
        marker('播放器加载超时', 'warn');
      }, 8000);
    }

    playBtn.addEventListener('click', loadEmbed);

    var waitBtn = app.querySelector('#fallbackWait');
    if (waitBtn) waitBtn.addEventListener('click', function () {
      fallback.hidden = true;
      marker('仍在等待播放器加载…');
    });
    var subsBtn = app.querySelector('#fallbackSubs');
    if (subsBtn) subsBtn.addEventListener('click', function () {
      fallback.hidden = true;
      if (!subToggle.checked) { subToggle.checked = true; subToggle.dispatchEvent(new Event('change')); }
      try { subsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
    });

    subToggle.addEventListener('change', function () {
      var on = subToggle.checked;
      subsPanel.hidden = !on;
      subState.textContent = on ? '开启' : '关闭';
      if (nativeCtl) nativeCtl.set(on);
      else if (!embedLoaded) marker(on ? '精读稿已开启' : '字幕已关闭');
      else marker(on ? '精读稿已开启' : '精读稿已关闭');
    });

    if (zhToggle) zhToggle.addEventListener('change', function () {
      subsPanel.classList.toggle('hide-zh', !zhToggle.checked);
    });

    if (linesEl) linesEl.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-play-line]') : null;
      if (!btn) return;
      speakLine(parseInt(btn.getAttribute('data-play-line'), 10), btn);
    });

    M.registerCleanup(function () {
      destroyed = true;
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      stopSpeak();
    });
  }

  M.registerView('home', homeView);
  M.registerView('videos', videosView);
  M.registerView('video', videoView);
  M.registerView('notFound', notFoundOut);

  M.media = {
    freshLive: freshLive,
    liveStatusHtml: liveStatusHtml,
    liveItemCard: liveItemCard,
    accentLabel: accentLabel,
    clip: clip,
    notFoundOut: notFoundOut
  };
})();
