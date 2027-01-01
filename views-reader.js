/* 页边 · Margin — 视图：新闻/文章列表、阅读器（点词查义 + 仿写批改）、外链简报 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var esc = M.esc;

  var FONT_ORDER = ['s', 'm', 'l', 'xl'];
  var FONT_LABEL = { s: '小', m: '中', l: '大', xl: '特大' };
  var newsFilter = 'all';
  var articleShowDone = false;
  var newsShowDone = false;

  function bindReadToggle(app, item) {
    var readBtn = app.querySelector('.js-read-toggle');
    if (!readBtn) return;
    readBtn.addEventListener('click', function () {
      var now = !M.marks.isRead(item.id);
      M.marks.setRead(item.id, now);
      readBtn.classList.toggle('is-read', now);
      readBtn.setAttribute('aria-pressed', now ? 'true' : 'false');
      readBtn.textContent = now ? '已读完 ✓' : '标记已读';
      M.showToast(now ? '已标记为读完' : '已取消读完标记');
    });
  }

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function byDateDesc(a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  }

  /* ---------- 正文自动挂接表达 ---------- */
  function linkifyParagraph(text, item) {
    var gs = item.glossary || [];
    if (!gs.length) return esc(text);
    var pats = [];
    gs.forEach(function (g) {
      var raw = g.match ? g.match : M.escapeRe(g.term).replace(/\s+/g, '\\s+');
      var pat = '\\b(?:' + raw + ')\\b';
      try {
        pats.push({ g: g, re: new RegExp(pat, 'gi'), pat: pat, len: raw.length });
      } catch (e) { /* 忽略无法编译的规则 */ }
    });
    pats.sort(function (a, b) { return b.len - a.len; });
    if (!pats.length) return esc(text);
    var combined;
    try { combined = new RegExp(pats.map(function (p) { return p.pat; }).join('|'), 'gi'); }
    catch (e2) { return esc(text); }
    var out = '', last = 0, m, guard = 0;
    while ((m = combined.exec(text)) !== null && guard++ < 500) {
      if (m[0].length === 0) { combined.lastIndex++; continue; }
      var start = m.index, end = start + m[0].length;
      var entry = null;
      for (var i = 0; i < pats.length; i++) {
        var re = pats[i].re;
        re.lastIndex = start;
        var mm = re.exec(text);
        if (mm && mm.index === start) { entry = pats[i].g; break; }
      }
      out += esc(text.slice(last, start));
      if (entry) {
        out += '<button type="button" class="expr" data-item-id="' + esc(item.id) + '" data-expr-id="' + esc(entry.id) + '" title="点击查看释义">' + esc(text.slice(start, end)) + '</button>';
      } else {
        out += esc(text.slice(start, end));
      }
      last = end;
    }
    out += esc(text.slice(last));
    return out;
  }

  function pullQuoteHtml(pq) {
    if (!pq || !pq.en) return '';
    return '<figure class="pull-quote"><blockquote>“' + esc(pq.en) + '”</blockquote>' + (pq.zh ? '<figcaption>' + esc(pq.zh) + '</figcaption>' : '') + '</figure>';
  }

  function externalStrip(kind, heading) {
    var items = M.media.freshLive(kind);
    if (!items.length) return '';
    return '' +
      '<section class="section external-section">' +
        '<div class="section-head"><div><div class="section-kicker">最新更新</div><h2>' + esc(heading) + '</h2></div></div>' +
        M.media.liveStatusHtml() +
        '<div class="live-grid">' + items.slice(0, 8).map(M.media.liveItemCard).join('') + '</div>' +
      '</section>';
  }

  /* ================= 文章列表 ================= */
  function articlesView() {
    var all = (M.data.articles || []).slice().sort(byDateDesc);
    var doneN = all.filter(function (it) { return M.marks.isRead(it.id); }).length;
    var base = articleShowDone ? all : all.filter(function (it) { return !M.marks.isRead(it.id); });
    var listHtml;
    if (base.length) {
      listHtml = '<div class="article-list">' +
        base.map(function (it) {
          var orig = it.source === '页边原创';
          var done = M.marks.isRead(it.id);
          return '' +
            '<a class="article-card' + (done ? ' is-done' : '') + '" href="#/article/' + esc(it.id) + '">' +
              '<div class="ac-main">' +
                '<div class="card-meta">' +
                  '<span>' + esc(it.sourceName || it.source) + '</span><span>' + esc(it.topic) + '</span><span>' + esc(it.level) + '</span>' +
                  (orig ? '<span class="orig-badge">原创伴读</span>' : '') +
                '</div>' +
                '<h3>' + esc(it.title) + '</h3>' +
                '<div class="ac-zh">' + esc(it.zhTitle || '') + '</div>' +
                '<p>' + esc(clip(it.zhDek || it.dek || '', 118)) + '</p>' +
                '<div class="ac-tags">' +
                  '<span>约 ' + (it.readMinutes || 6) + ' 分钟</span>' +
                  '<span>' + (it.glossary || []).length + ' 个表达</span>' +
                  (done ? '<span class="done-badge">已读 ✓</span>' : '') +
                '</div>' +
              '</div>' +
              '<div class="ac-side"><span class="ac-date">' + esc(M.fmtDateShort(it.date)) + '</span><span class="ac-arrow" aria-hidden="true">→</span></div>' +
            '</a>';
        }).join('') +
      '</div>';
    } else if (all.length && !articleShowDone && doneN === all.length) {
      listHtml = '<div class="empty-note">文章已全部读完 ✓ 下方“站外最新文章”还有新内容，也可以显示已读回顾。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-ashowdone="1">显示已读</button></div></div>';
    } else if (doneN) {
      listHtml = '<div class="empty-note">这里暂时没有未读文章。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-ashowdone="1">显示已读</button></div></div>';
    } else {
      listHtml = '<div class="empty-note">暂时没有文章。</div>';
    }
    var toggleRow = doneN
      ? '<div class="filter-row filter-row-compact" role="group" aria-label="是否显示已读文章">' +
          '<button type="button" class="filter-chip filter-chip-toggle' + (articleShowDone ? ' is-active' : '') + '" data-ashowdone="1" aria-pressed="' + (articleShowDone ? 'true' : 'false') + '">含已读 ' + doneN + '</button>' +
        '</div>'
      : '';
    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">文章 · Articles</div>' +
        '<h1>慢读一篇，<br>把表达带回自己的句子。</h1>' +
      '</section>' +
      toggleRow +
      listHtml +
      externalStrip('article', '站外最新文章');

    return {
      title: '文章',
      html: html,
      bind: function (app) {
        app.querySelectorAll('[data-ashowdone]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            articleShowDone = !articleShowDone;
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
      }
    };
  }

  /* ================= 新闻列表 ================= */
  function newsView() {
    var all = (M.data.news || []).map(function (n) { return { item: n, brief: false }; })
      .concat((M.data.briefs || []).map(function (b) { return { item: b, brief: true }; }));
    all.sort(function (a, b) { return byDateDesc(a.item, b.item); });
    var doneN = all.filter(function (x) { return M.marks.isRead(x.item.id); }).length;
    var base = newsShowDone ? all : all.filter(function (x) { return !M.marks.isRead(x.item.id); });
    var fullN = base.filter(function (x) { return !x.brief; }).length;
    var briefN = base.length - fullN;
    var list = base.filter(function (x) {
      if (newsFilter === 'full') return !x.brief;
      if (newsFilter === 'brief') return x.brief;
      return true;
    });

    var filters = [
      { key: 'all', label: '全部 ' + base.length },
      { key: 'full', label: '站内深读 ' + fullN },
      { key: 'brief', label: '外链简报 ' + briefN }
    ];
    var toggleChip = doneN
      ? '<button type="button" class="filter-chip filter-chip-toggle' + (newsShowDone ? ' is-active' : '') + '" data-nshowdone="1" aria-pressed="' + (newsShowDone ? 'true' : 'false') + '">含已读 ' + doneN + '</button>'
      : '';
    var listHtml;
    if (list.length) {
      listHtml = '<div class="news-list">' +
        list.map(function (x) {
          var it = x.item;
          var done = M.marks.isRead(it.id);
          if (x.brief) {
            return '' +
              '<a class="news-card is-brief' + (done ? ' is-done' : '') + '" href="#/news/' + esc(it.id) + '">' +
                '<div class="news-top">' +
                  '<span class="news-badge b-brief">外链简报</span>' +
                  (done ? '<span class="news-badge b-done">已读 ✓</span>' : '') +
                  '<span>' + esc(it.source) + '</span><span>' + esc(M.fmtDateShort(it.date)) + '</span><span>' + esc(it.topic) + '</span><span>' + esc(it.level) + '</span>' +
                '</div>' +
                '<h3>' + esc(it.title) + '</h3>' +
                '<div class="news-zh">' + esc(it.zhTitle || '') + '</div>' +
                '<p>' + esc(clip(it.summaryZh || '', 122)) + '</p>' +
                '<div class="brief-peek">' + (it.keyPhrases || []).slice(0, 3).map(function (p) { return '<span>' + esc(p.en) + '</span>'; }).join('') + '</div>' +
                '<div class="news-foot"><span>原文在外站</span><span>看简报 →</span></div>' +
              '</a>';
          }
          return '' +
            '<a class="news-card' + (done ? ' is-done' : '') + '" href="#/news/' + esc(it.id) + '">' +
              '<div class="news-top">' +
                '<span class="news-badge b-full">站内深读</span>' +
                (done ? '<span class="news-badge b-done">已读 ✓</span>' : '') +
                '<span>' + esc(it.sourceName || it.source) + '</span><span>' + esc(M.fmtDateShort(it.date)) + '</span><span>' + esc(it.topic) + '</span><span>' + esc(it.level) + '</span>' +
              '</div>' +
              '<h3>' + esc(it.title) + '</h3>' +
              '<div class="news-zh">' + esc(it.zhTitle || '') + '</div>' +
              '<p>' + esc(clip(it.zhDek || '', 128)) + '</p>' +
              '<div class="news-foot"><span>约 ' + (it.readMinutes || 7) + ' 分钟 · ' + (it.glossary || []).length + ' 个表达</span><span>读全文 →</span></div>' +
            '</a>';
        }).join('') +
      '</div>';
    } else if (base.length || doneN === 0) {
      listHtml = '<div class="empty-note">这个筛选条件下暂时没有未读新闻。</div>';
    } else if (!newsShowDone && doneN === all.length) {
      listHtml = '<div class="empty-note">新闻已全部读完 ✓ 下方“站外最新新闻”还有新内容，也可以显示已读回顾。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-nshowdone="1">显示已读</button></div></div>';
    } else {
      listHtml = '<div class="empty-note">这里暂时没有未读新闻。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-nshowdone="1">显示已读</button></div></div>';
    }

    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">新闻 · News</div>' +
        '<h1>先知道发生了什么，<br>再学会怎么用英文说。</h1>' +
      '</section>' +
      '<div class="filter-row" role="group" aria-label="筛选新闻类型">' +
        filters.map(function (f) {
          return '<button type="button" class="filter-chip' + (newsFilter === f.key ? ' is-active' : '') + '" data-nfilter="' + f.key + '">' + esc(f.label) + '</button>';
        }).join('') + toggleChip +
      '</div>' +
      listHtml +
      externalStrip('news', '站外最新新闻');

    return {
      title: '新闻',
      html: html,
      bind: function (app) {
        app.querySelectorAll('[data-nfilter]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            newsFilter = btn.getAttribute('data-nfilter');
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
        app.querySelectorAll('[data-nshowdone]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            newsShowDone = !newsShowDone;
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
      }
    };
  }

  /* ================= 外链简报详情 ================= */
  function briefView(item) {
    var isRead = M.marks.isRead(item.id);
    var html = '' +
      '<div class="reader-top">' +
        '<a class="back-link" href="#/news">← 全部新闻</a>' +
        '<div class="reader-tools">' +
          '<button type="button" class="btn btn-ghost btn-sm js-read-toggle' + (isRead ? ' is-read' : '') + '" aria-pressed="' + (isRead ? 'true' : 'false') + '">' + (isRead ? '已读完 ✓' : '标记已读') + '</button>' +
        '</div>' +
      '</div>' +
      '<article class="brief-page">' +
        '<header class="article-head">' +
          '<div class="eyebrow">外链简报 · ' + esc(item.source) + ' · ' + esc(item.topic) + ' · ' + esc(item.level) + ' · ' + esc(M.fmtDate(item.date)) + '</div>' +
          '<h1>' + esc(item.title) + '</h1>' +
          '<div class="article-zh">' + esc(item.zhTitle || '') + '</div>' +
        '</header>' +
        '<div class="brief-block">' +
          '<div class="task-label">内容摘要</div>' +
          '<p class="brief-summary">' + esc(item.summaryZh || '') + '</p>' +
        '</div>' +
        (item.whyRead ? '<div class="brief-block brief-why"><div class="task-label">推荐理由</div><p>' + esc(item.whyRead) + '</p></div>' : '') +
        ((item.keyPhrases && item.keyPhrases.length) ? '<section class="brief-phrases">' +
          '<h2 class="block-title">重点短语</h2>' +
          '<div class="phrase-cards">' +
            item.keyPhrases.map(function (p) {
              return '<div class="phrase-card"><b>' + esc(p.en) + '</b><span>' + esc(p.zh) + '</span></div>';
            }).join('') +
          '</div>' +
        '</section>' : '') +
        '<div class="brief-cta">' +
          (item.sourceUrl ? '<a class="btn btn-primary" href="' + esc(item.sourceUrl) + '" target="_blank" rel="noopener noreferrer">去 ' + esc(item.source) + ' 看原文 / 听原声 ↗</a>' : '') +
          '<a class="btn btn-ghost btn-sm" href="#/news">← 回新闻列表</a>' +
        '</div>' +
      '</article>';

    return {
      title: item.title,
      html: html,
      bind: function (app) { bindReadToggle(app, item); }
    };
  }

  /* ================= 完整阅读器（文章 / 新闻深读） ================= */
  function fullReaderView(item, section) {
    var list = (section === 'news' ? M.data.news : M.data.articles).slice().sort(byDateDesc);
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === item.id) { idx = i; break; }
    var prev = idx > 0 ? list[idx - 1] : null;
    var next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
    var base = section === 'news' ? '#/news/' : '#/article/';
    var backHref = section === 'news' ? '#/news' : '#/articles';
    var backLabel = section === 'news' ? '全部新闻' : '全部文章';

    var fontKey = M.store.get(M.K.font, 'm');
    if (FONT_ORDER.indexOf(fontKey) < 0) fontKey = 'm';
    var isRead = M.marks.isRead(item.id);

    var bodyHtml = '';
    (item.paragraphs || []).forEach(function (p, pi) {
      bodyHtml += '<p class="para' + (pi === 0 ? ' first' : '') + '">' + linkifyParagraph(p, item) + '</p>';
      if (item.pullQuote && item.pullQuote.after === pi + 1) bodyHtml += pullQuoteHtml(item.pullQuote);
    });

    var epigraph = '';
    if (item.epigraph && (item.epigraph.en || typeof item.epigraph === 'string')) {
      var epEn = typeof item.epigraph === 'string' ? item.epigraph : item.epigraph.en;
      var epZh = typeof item.epigraph === 'string' ? '' : item.epigraph.zh;
      epigraph = '<figure class="epigraph"><blockquote>“' + esc(epEn) + '”</blockquote>' + (epZh ? '<figcaption>' + esc(epZh) + '</figcaption>' : '') + '</figure>';
    }

    var chips = (item.glossary || []).map(function (g) {
      return '<button type="button" class="g-chip" data-item-id="' + esc(item.id) + '" data-expr-id="' + esc(g.id) + '" title="点击查看释义">' +
        '<b>' + esc(g.term) + '</b><span>' + esc(g.cn) + '</span></button>';
    }).join('');

    var prevNext = '<nav class="prev-next" aria-label="上一篇 / 下一篇">' +
      (prev ? '<a class="pn-card" href="' + base + esc(prev.id) + '"><span>← 上一篇</span><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
      (next ? '<a class="pn-card pn-next" href="' + base + esc(next.id) + '"><span>下一篇 →</span><b>' + esc(next.title) + '</b></a>' : '<span></span>') +
      '</nav>';

    var html = '' +
      '<div class="reader-wrap font-' + fontKey + '" id="readerWrap" data-font="' + fontKey + '">' +
        '<div class="reader-top">' +
          '<a class="back-link" href="' + backHref + '">← ' + backLabel + '</a>' +
          '<div class="reader-tools">' +
            '<button type="button" class="btn btn-text btn-sm" id="fontCycle" title="切换正文字号">字号 · <span id="fontLabel">' + FONT_LABEL[fontKey] + '</span></button>' +
            '<button type="button" class="btn btn-ghost btn-sm js-read-toggle' + (isRead ? ' is-read' : '') + '" aria-pressed="' + (isRead ? 'true' : 'false') + '">' + (isRead ? '已读完 ✓' : '标记已读') + '</button>' +
            '<button type="button" class="btn btn-primary btn-sm coach-open-btn" data-coach-open>✎ 仿写批改</button>' +
          '</div>' +
        '</div>' +

        '<div class="reader-grid">' +
          '<article class="reader-main" id="articleMain">' +
            '<header class="article-head">' +
              '<div class="eyebrow">' + esc(item.sourceName || item.source) + ' · ' + esc(item.topic) + ' · ' + esc(item.level) + (item.readMinutes ? ' · 约 ' + item.readMinutes + ' 分钟' : '') + '</div>' +
              '<h1>' + esc(item.title) + '</h1>' +
              (item.zhTitle ? '<div class="article-zh">' + esc(item.zhTitle) + '</div>' : '') +
              epigraph +
              (item.dek ? '<p class="article-dek">' + esc(item.dek) + '</p>' : '') +
              '<div class="byline">' + (item.author ? esc(item.author) + ' · ' : '') + esc(M.fmtDate(item.date)) + '</div>' +
              (item.zhDek ? '<div class="zh-dek"><span class="zh-dek-label">导读</span><p>' + esc(item.zhDek) + '</p></div>' : '') +
            '</header>' +
            '<div class="article-body" id="articleBody">' + bodyHtml + '</div>' +
            '<footer class="article-source">' +
              (item.sourceNote ? '<p class="source-note">' + esc(item.sourceNote) + '</p>' : '') +
              (item.sourceUrl ? '<a class="btn btn-ghost btn-sm" href="' + esc(item.sourceUrl) + '" target="_blank" rel="noopener noreferrer">查看原文 / 来源页面 ↗</a>' : '') +
            '</footer>' +
            '<section class="glossary-section">' +
              '<div class="glossary-head"><h2>本文表达</h2></div>' +
              '<div class="glossary-chips">' + chips + '</div>' +
            '</section>' +
            prevNext +
          '</article>' +
          M.coach.html(item) +
        '</div>' +
        '<div class="coach-backdrop" data-coach-close aria-hidden="true"></div>' +
        '<button type="button" class="coach-fab" data-coach-open aria-label="打开仿写批改">✎ 仿写批改</button>' +
      '</div>';

    return {
      title: item.title,
      html: html,
      bind: function (app) {
        var wrap = app.querySelector('#readerWrap');
        var fontBtn = app.querySelector('#fontCycle');
        var fontLabel = app.querySelector('#fontLabel');
        if (fontBtn && wrap) {
          fontBtn.addEventListener('click', function () {
            var cur = wrap.getAttribute('data-font') || 'm';
            var nextKey = FONT_ORDER[(FONT_ORDER.indexOf(cur) + 1) % FONT_ORDER.length];
            wrap.setAttribute('data-font', nextKey);
            FONT_ORDER.forEach(function (k) { wrap.classList.remove('font-' + k); });
            wrap.classList.add('font-' + nextKey);
            if (fontLabel) fontLabel.textContent = FONT_LABEL[nextKey];
            M.store.set(M.K.font, nextKey);
          });
        }
        bindReadToggle(app, item);
        M.coach.mount(app, item);
      }
    };
  }

  function articleView(route) {
    var item = M.find.article(route.id);
    if (!item) return M.media.notFoundOut('文章不存在');
    return fullReaderView(item, 'articles');
  }

  function newsItemView(route) {
    var res = M.find.newsItem(route.id);
    if (!res) return M.media.notFoundOut('新闻不存在');
    if (res.brief) return briefView(res.item);
    return fullReaderView(res.item, 'news');
  }

  M.registerView('articles', articlesView);
  M.registerView('article', articleView);
  M.registerView('news', newsView);
  M.registerView('newsItem', newsItemView);

  M.reader = {
    externalStrip: externalStrip,
    linkifyParagraph: linkifyParagraph,
    clip: clip
  };
})();
