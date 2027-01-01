/* 页边 · Margin — 视图：我的页边（收藏、草稿、备份、同步与设置） */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var esc = M.esc;

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function draftMeta(id) {
    var r = M.find.reading(id);
    if (r) return { title: r.item.title, zh: r.item.zhTitle || '', href: (r.section === 'news' ? '#/news/' : '#/article/') + id };
    var nb = M.find.newsItem(id);
    if (nb) return { title: nb.item.title, zh: nb.item.zhTitle || '', href: '#/news/' + id };
    return { title: '仿写草稿 · ' + id, zh: '', href: '' };
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtSyncTime(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    if (isNaN(d.getTime())) return '';
    var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (M.todayKey(d) === M.todayKey()) return hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }

  function syncView(st) {
    if (st.syncing) {
      return { badge: '同步中…', badgeCls: '', text: '正在与云端合并学习记录…', textCls: '' };
    }
    if (st.lastError) {
      return { badge: '同步失败', badgeCls: 'is-err', text: '同步失败：' + st.lastError + '。修改设置后可点“保存并立即同步”重试。', textCls: 'is-err' };
    }
    if (!st.configured) {
      return { badge: '本机模式', badgeCls: '', text: '尚未开启同步：学习记录只保存在本机。', textCls: '' };
    }
    var when = st.lastSyncAt ? ('上次同步 ' + fmtSyncTime(st.lastSyncAt)) : '点“保存并立即同步”完成首次同步';
    return { badge: '已连接', badgeCls: 'is-on', text: '已开启自动同步 · ' + when + '。', textCls: 'is-ok' };
  }

  function syncPanelHtml() {
    var sc = M.sync.getConfig();
    var st = M.sync.getStatus();
    var sv = syncView(st);
    var provider = sc.provider === 'local' ? 'local' : 'gist';
    var canInstall = !!(M.pwa && M.pwa.canInstall());
    var hint = M.pwa ? M.pwa.installHint() : '';
    return '' +
      '<section class="nb-panel sync-panel" id="syncPanel">' +
        '<div class="nb-panel-head sync-head">' +
          '<h2>手机 App 与云端同步</h2>' +
          '<span class="sync-badge' + (sv.badgeCls ? ' ' + sv.badgeCls : '') + '" id="syncBadge">' + esc(sv.badge) + '</span>' +
        '</div>' +
        '<p class="nb-hint">安卓手机用浏览器打开部署后的网址，选择“安装应用 / 添加到主屏幕”，就能像 App 一样使用。开启同步后，电脑和手机上的表达收藏、仿写草稿、已读 / 听完记录会自动合并。</p>' +
        '<div class="install-row">' +
          '<button type="button" class="btn btn-primary btn-sm" data-pwa-install' + (canInstall ? '' : ' hidden') + '>安装到手机 / 电脑</button>' +
          '<span class="install-hint" id="pwaInstallHint">' + esc(hint) + '</span>' +
        '</div>' +
        '<div class="sync-form">' +
          '<div class="sync-provider" role="group" aria-label="同步方式">' +
            '<button type="button" class="sync-tab' + (provider === 'gist' ? ' is-active' : '') + '" data-sync-provider="gist" aria-pressed="' + (provider === 'gist' ? 'true' : 'false') + '">GitHub 云端同步</button>' +
            '<button type="button" class="sync-tab' + (provider === 'local' ? ' is-active' : '') + '" data-sync-provider="local" aria-pressed="' + (provider === 'local' ? 'true' : 'false') + '">本机 / 自建服务</button>' +
          '</div>' +
          '<div class="sync-field" id="syncGistFields"' + (provider === 'gist' ? '' : ' hidden') + '>' +
            '<label for="syncGithubToken">GitHub Token（Classic Token，勾选 gist 权限即可）</label>' +
            '<input type="password" id="syncGithubToken" placeholder="ghp_…" value="' + esc(sc.githubToken || '') + '" autocomplete="off" spellcheck="false">' +
            '<p class="nb-hint">在 GitHub → Settings → Developer settings → Personal access tokens (classic) 生成，只勾选 <code>gist</code>。Token 只保存在本机；它会在你的账号下创建或读写一个私密 Gist，两台设备填同一个 Token 和同步口令即可互通。</p>' +
          '</div>' +
          '<div class="sync-field" id="syncLocalFields"' + (provider === 'local' ? '' : ' hidden') + '>' +
            '<label for="syncEndpoint">同步服务地址</label>' +
            '<input type="text" id="syncEndpoint" placeholder="/api/sync 或 https://你的服务/api/sync" value="' + esc(sc.endpoint || '') + '" autocomplete="off" spellcheck="false">' +
            '<p class="nb-hint">电脑运行 <code>node update-server.mjs</code> 时留空即可（自动使用同源 <code>/api/sync</code>）；同一 Wi-Fi 下的手机访问电脑的局域网地址也能同步。</p>' +
          '</div>' +
          '<div class="sync-field">' +
            '<label for="syncRoom">同步口令（电脑和手机填同一个，相当于密码）</label>' +
            '<div class="sync-room-row">' +
              '<input type="text" id="syncRoom" placeholder="点“生成”创建一串口令" value="' + esc(sc.room || '') + '" autocomplete="off" spellcheck="false">' +
              '<button type="button" class="btn btn-ghost btn-sm" id="syncGenRoom">生成</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="syncCopyRoom">复制</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" id="syncCopyLink">复制配对链接</button>' +
            '</div>' +
          '</div>' +
          '<div class="sync-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="syncNowBtn">保存并立即同步</button>' +
            '<button type="button" class="btn btn-text btn-sm btn-danger-text" id="syncDisconnect">关闭同步</button>' +
          '</div>' +
          '<p class="sync-status' + (sv.textCls ? ' ' + sv.textCls : '') + '" id="syncStatus">' + esc(sv.text) + '</p>' +
        '</div>' +
      '</section>';
  }

  function collectLearned() {
    var allReadIds = M.store.get(M.K.read, []);
    var watchedIds = allReadIds.filter(function (id) { return typeof id === 'string' && id.indexOf('video:') === 0; });
    var readIds = allReadIds.filter(function (id) {
      return typeof id === 'string' && id.indexOf('video:') !== 0 && !!(M.find.reading(id) || M.find.newsItem(id));
    });
    var listenedIds = M.store.get(M.K.listened, []).filter(function (id) { return typeof id === 'string'; });

    var read = [];
    readIds.slice().reverse().forEach(function (id) {
      var found = M.find.reading(id);
      if (found) {
        var it = found.item;
        read.push({
          kind: found.section === 'news' ? '新闻' : '文章',
          meta: [it.sourceName || it.source, it.topic, it.level, it.readMinutes ? '约 ' + it.readMinutes + ' 分钟' : ''],
          title: it.title,
          zh: it.zhTitle || '',
          desc: it.zhDek || it.briefZh || '',
          href: (found.section === 'news' ? '#/news/' : '#/article/') + id,
          status: '已读完 ✓',
          go: '回到原文'
        });
        return;
      }
      var nb = M.find.newsItem(id);
      if (nb) {
        var b = nb.item;
        read.push({
          kind: '简报',
          meta: [b.source, b.topic, b.level],
          title: b.title,
          zh: b.zhTitle || '',
          desc: b.summaryZh || '',
          href: '#/news/' + id,
          status: '已读完 ✓',
          go: '回到简报'
        });
      }
    });

    var watched = [];
    watchedIds.slice().reverse().forEach(function (rawId) {
      var vid = rawId.slice(6);
      var v = M.find.video(vid);
      if (!v) return;
      watched.push({
        kind: '视频',
        meta: [v.source, v.topic, v.level, v.duration],
        title: v.title,
        zh: v.zhTitle || '',
        desc: v.blurbZh || '',
        href: '#/videos/' + vid,
        status: '已看完 ✓',
        go: '再看一遍'
      });
    });

    var listened = [];
    listenedIds.slice().reverse().forEach(function (id) {
      var l = M.find.listening(id);
      if (!l) return;
      var total = Number(l.duration) || 0;
      var ss = l.sentences || [];
      if (!total && ss.length) {
        var a = Number(ss[0].start), z = Number(ss[ss.length - 1].end);
        if (isFinite(a) && isFinite(z) && z > a) total = z - a;
      }
      var mins = total ? Math.round(total / 60) : 0;
      listened.push({
        kind: l.category === 'daily' ? '日常英语' : '主题精听',
        meta: [l.topic, l.level, mins ? '约 ' + mins + ' 分钟' : ''],
        title: l.title,
        zh: l.zh || '',
        desc: l.summaryZh || '',
        href: '#/listening/' + id,
        status: '已听完 ✓',
        go: '再听一遍'
      });
    });

    return { read: read, watched: watched, listened: listened };
  }

  function learnedCard(r) {
    return '' +
      '<article class="learned-card">' +
        '<div class="learned-top">' +
          '<span class="learned-tag">' + esc(r.kind) + '</span>' +
          (r.meta.filter(Boolean).length ? '<span class="learned-meta">' + r.meta.filter(Boolean).map(function (m) { return esc(m); }).join(' · ') + '</span>' : '') +
        '</div>' +
        '<a class="learned-title" href="' + esc(r.href) + '">' + esc(r.title) + '</a>' +
        (r.zh ? '<div class="learned-zh">' + esc(r.zh) + '</div>' : '') +
        (r.desc ? '<p class="learned-desc">' + esc(clip(r.desc, 140)) + '</p>' : '') +
        '<div class="learned-foot">' +
          '<span class="learned-status">' + esc(r.status) + '</span>' +
          '<a class="learned-go" href="' + esc(r.href) + '">' + esc(r.go) + ' →</a>' +
        '</div>' +
      '</article>';
  }

  function learnedTabs(groups) {
    return [
      {
        key: 'read', label: '读完文章 / 新闻', eyebrow: '学习记录 · 已读', records: groups.read,
        empty: '还没有标记读完的内容，读完文章或新闻后点「标记已读」就会出现在这里。',
        cta: '去读文章', ctaHref: '#/articles'
      },
      {
        key: 'watched', label: '看完视频', eyebrow: '学习记录 · 已看', records: groups.watched,
        empty: '还没有标记看过的视频，在视频页点「标记看过」就会出现在这里。',
        cta: '去看视频', ctaHref: '#/videos'
      },
      {
        key: 'listened', label: '听完听力课', eyebrow: '学习记录 · 已听', records: groups.listened,
        empty: '还没有听完的听力课，完整听完一课会自动记录在这里。',
        cta: '去练听力', ctaHref: '#/listening'
      }
    ];
  }

  function learnedDetailView(sub) {
    var tabs = learnedTabs(collectLearned());
    var cur = tabs.filter(function (t) { return t.key === sub; })[0] || tabs[0];
    var listHtml = cur.records.length
      ? cur.records.map(learnedCard).join('')
      : '<div class="learned-empty"><p>' + esc(cur.empty) + '</p><a class="btn btn-primary btn-sm" href="' + cur.ctaHref + '">' + esc(cur.cta) + '</a></div>';
    var html = '' +
      '<section class="page-head nb-detail-head">' +
        '<a class="back-link" href="#/notebook">← 我的页边</a>' +
        '<div class="eyebrow">' + esc(cur.eyebrow) + '</div>' +
        '<h1>' + esc(cur.label) + ' <span class="nb-count nb-detail-count">' + cur.records.length + '</span></h1>' +
      '</section>' +
      '<nav class="filter-row nb-detail-tabs" aria-label="学习记录分类">' +
        tabs.map(function (t) {
          var on = t.key === cur.key;
          return '<a class="filter-chip' + (on ? ' is-active' : '') + '" href="#/notebook/' + t.key + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(t.label) + ' ' + t.records.length + '</a>';
        }).join('') +
      '</nav>' +
      '<div class="learned-list">' + listHtml + '</div>';
    return { title: cur.label + ' · 学习记录', html: html };
  }

  function notebookView(route) {
    var parts = String((route && route.raw) || '').split('?')[0].split('/').filter(Boolean);
    var sub = parts[1] || '';
    if (sub === 'read' || sub === 'watched' || sub === 'listened') return learnedDetailView(sub);

    var vocab = M.vocab.all();
    var draftsMap = M.getDrafts();
    var drafts = Object.keys(draftsMap).map(function (id) {
      return { id: id, text: draftsMap[id].text || '', updatedAt: draftsMap[id].updatedAt || '' };
    }).sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
    var learned = collectLearned();
    var rssKey = M.store.get(M.K.rssKey, '') || '';

    var stats = [
      { n: vocab.length, label: '收藏表达', jump: 'nbVocab' },
      { n: drafts.length, label: '仿写草稿', jump: 'nbDrafts' },
      { n: learned.read.length, label: '读完文章 / 新闻', href: '#/notebook/read' },
      { n: learned.watched.length, label: '看完视频', href: '#/notebook/watched' },
      { n: learned.listened.length, label: '听完听力课', href: '#/notebook/listened' }
    ];

    var vocabHtml = vocab.length ? vocab.map(function (v) {
      var found = M.find.reading(v.itemId);
      var href = '';
      if (found) href = (found.section === 'news' ? '#/news/' : '#/article/') + v.itemId;
      else if (v.section === 'news') href = '#/news/' + v.itemId;
      else href = '#/article/' + v.itemId;
      return '' +
        '<article class="vocab-card">' +
          '<div class="vocab-top">' +
            '<div class="vocab-headline"><b class="vocab-term">' + esc(v.term) + '</b>' +
              (v.pos ? '<span class="vocab-pos">' + esc(v.pos) + '</span>' : '') +
              (v.ipa ? '<span class="vocab-ipa">' + esc(v.ipa) + '</span>' : '') +
            '</div>' +
            '<button type="button" class="icon-btn" data-vocab-remove="' + esc(v.key) + '" title="移除收藏" aria-label="移除 ' + esc(v.term) + '">×</button>' +
          '</div>' +
          '<div class="vocab-cn">' + esc(v.cn || '') + '</div>' +
          (v.en ? '<p class="vocab-en">' + esc(v.en) + '</p>' : '') +
          (v.note ? '<p class="vocab-note"><span>用法</span>' + esc(v.note) + '</p>' : '') +
          (v.example ? '<p class="vocab-ex">“' + esc(v.example) + '”</p>' : '') +
          '<div class="vocab-foot"><a href="' + href + '">来自《' + esc(v.sourceTitle || v.source || '原文') + '》 · 回到原文 →</a></div>' +
        '</article>';
    }).join('') : '<div class="empty-note">还没有收藏表达，在文章里点开带虚线的词即可收藏。</div>';

    var draftsHtml = drafts.length ? drafts.map(function (d) {
      var meta = draftMeta(d.id);
      return '' +
        '<article class="draft-card">' +
          '<div class="draft-head">' +
            '<div class="draft-title"><b>' + esc(meta.title) + '</b>' + (meta.zh ? '<span>' + esc(meta.zh) + '</span>' : '') + '</div>' +
            '<span class="draft-meta">' + M.wordCount(d.text) + ' 词 · ' + esc(M.fmtUpdated(d.updatedAt)) + '</span>' +
          '</div>' +
          '<p class="draft-preview">' + esc(clip(d.text.replace(/\s+/g, ' '), 220)) + '</p>' +
          '<div class="draft-actions">' +
            (meta.href ? '<a class="btn btn-primary btn-sm" href="' + meta.href + '">继续写 / 去批改 →</a>' : '') +
            '<button type="button" class="btn btn-text btn-sm" data-draft-del="' + esc(d.id) + '">删除草稿</button>' +
          '</div>' +
        '</article>';
    }).join('') : '<div class="empty-note">还没有仿写草稿，在文章页打开「仿写批改」开始写。</div>';

    var records = learned.read.map(function (r) {
      return '<a class="record-chip" href="' + esc(r.href) + '">' + esc(r.title) + '</a>';
    });
    var watchedChips = learned.watched.map(function (r) {
      return '<a class="record-chip" href="' + esc(r.href) + '">' + esc(r.title) + '</a>';
    });
    var lessonChips = learned.listened.map(function (r) {
      return '<a class="record-chip" href="' + esc(r.href) + '">' + esc(r.title) + '</a>';
    });

    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">我的页边 · Notebook</div>' +
        '<h1>你收藏的表达，<br>和你写过的句子。</h1>' +
      '</section>' +

      '<div class="nb-stats">' +
        stats.map(function (s) {
          if (s.href) {
            return '<a class="stat nb-stat nb-stat-link" href="' + s.href + '"><b>' + s.n + '</b><span>' + esc(s.label) + '</span></a>';
          }
          return '<button type="button" class="stat nb-stat nb-stat-link" data-nb-jump="' + s.jump + '"><b>' + s.n + '</b><span>' + esc(s.label) + '</span></button>';
        }).join('') +
      '</div>' +

      syncPanelHtml() +

      '<div class="nb-grid nb-sync-gap">' +
        '<section class="nb-panel" id="nbVocab">' +
          '<div class="nb-panel-head"><h2>表达收藏夹 <span class="nb-count">' + vocab.length + '</span></h2></div>' +
          (vocab.length ? '<div class="vocab-grid">' + vocabHtml + '</div>' : vocabHtml) +
        '</section>' +
        '<section class="nb-panel" id="nbDrafts">' +
          '<div class="nb-panel-head"><h2>我的仿写 <span class="nb-count">' + drafts.length + '</span></h2></div>' +
          (drafts.length ? '<div class="draft-list">' + draftsHtml + '</div>' : draftsHtml) +
        '</section>' +
      '</div>' +

      '<div class="nb-grid nb-grid-even">' +
        '<section class="nb-panel">' +
          '<div class="nb-panel-head"><h2>学习记录</h2></div>' +
          '<div class="record-block"><h3>读完的文章 / 新闻</h3>' + (records.length ? '<div class="record-chips">' + records.join('') + '</div>' : '<p class="empty-inline">还没有标记读完的内容。</p>') + '</div>' +
          '<div class="record-block"><h3>看完的视频</h3>' + (watchedChips.length ? '<div class="record-chips">' + watchedChips.join('') + '</div>' : '<p class="empty-inline">还没有标记看过的视频。</p>') + '</div>' +
          '<div class="record-block"><h3>听完的听力课</h3>' + (lessonChips.length ? '<div class="record-chips">' + lessonChips.join('') + '</div>' : '<p class="empty-inline">还没有听完的听力课。</p>') + '</div>' +
        '</section>' +
        '<section class="nb-panel">' +
          '<div class="nb-panel-head"><h2>备份与更新设置</h2></div>' +
          '<div class="backup-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" id="exportData">导出学习记录（JSON）</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" id="importData">导入备份</button>' +
            '<input type="file" id="importDataInput" class="sr-only" accept="application/json,.json" tabindex="-1">' +
            '<button type="button" class="btn btn-text btn-sm btn-danger-text" id="wipeData">清空全部学习记录</button>' +
          '</div>' +
          '<p class="nb-hint">记录默认只保存在当前浏览器；换设备、换网址时可以先导出备份，再在新设备导入。开启上方云端同步后会自动合并。</p>' +
          '<div class="rss-key-box">' +
            '<label for="rssKeyInput">rss2json API Key（可选）</label>' +
            '<div class="rss-key-row">' +
              '<input type="text" id="rssKeyInput" placeholder="粘贴 rss2json API Key" value="' + esc(rssKey) + '" autocomplete="off" spellcheck="false">' +
              '<button type="button" class="btn btn-ghost btn-sm" id="saveRssKey">保存</button>' +
            '</div>' +
            '<p class="nb-hint">公共接口容易限流；填写自己的 Key，或运行 <code>node update-server.mjs</code> 更稳定。Key 只保存在本机。</p>' +
          '</div>' +
        '</section>' +
      '</div>';

    function rerender() {
      M.handleRoute.keepScroll = true;
      M.handleRoute();
    }

    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext !== false) {
        return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
      }
      return Promise.resolve(fallbackCopy(text));
    }

    function fallbackCopy(text) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }

    return {
      title: '我的页边',
      html: html,
      bind: function (app) {
        var statusEl = app.querySelector('#syncStatus');
        var badgeEl = app.querySelector('#syncBadge');
        var syncBtn = app.querySelector('#syncNowBtn');
        var roomInput = app.querySelector('#syncRoom');
        var tokenInput = app.querySelector('#syncGithubToken');
        var endpointInput = app.querySelector('#syncEndpoint');
        var gistFields = app.querySelector('#syncGistFields');
        var localFields = app.querySelector('#syncLocalFields');
        var provider = M.sync.getConfig().provider === 'local' ? 'local' : 'gist';

        function applySyncStatus(st) {
          if (!statusEl) return;
          var sv = syncView(st);
          statusEl.textContent = sv.text;
          statusEl.className = 'sync-status' + (sv.textCls ? ' ' + sv.textCls : '');
          if (badgeEl) {
            badgeEl.textContent = sv.badge;
            badgeEl.className = 'sync-badge' + (sv.badgeCls ? ' ' + sv.badgeCls : '');
          }
          if (syncBtn) {
            syncBtn.disabled = !!st.syncing;
            if (!st.syncing) syncBtn.textContent = '保存并立即同步';
          }
        }

        var offStatus = M.sync.onStatus(applySyncStatus);
        M.registerCleanup(offStatus);
        applySyncStatus(M.sync.getStatus());

        var installBtn = app.querySelector('[data-pwa-install]');
        var installHintEl = app.querySelector('#pwaInstallHint');
        function applyPwa(st) {
          if (installBtn) installBtn.hidden = !(st && st.canInstall);
          if (installHintEl && st && st.hint) installHintEl.textContent = st.hint;
        }
        if (M.pwa) {
          var offPwa = M.pwa.onChange(applyPwa);
          M.registerCleanup(offPwa);
          applyPwa({ canInstall: M.pwa.canInstall(), hint: M.pwa.installHint() });
        }

        function onSyncData() {
          if (M.currentRoute && M.currentRoute.name === 'notebook') rerender();
        }
        document.addEventListener('margin:sync-data', onSyncData);
        M.registerCleanup(function () { document.removeEventListener('margin:sync-data', onSyncData); });

        function setProvider(p) {
          provider = p === 'local' ? 'local' : 'gist';
          var tabs = app.querySelectorAll('[data-sync-provider]');
          for (var i = 0; i < tabs.length; i++) {
            var on = tabs[i].getAttribute('data-sync-provider') === provider;
            tabs[i].classList.toggle('is-active', on);
            tabs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
          }
          if (gistFields) gistFields.hidden = provider !== 'gist';
          if (localFields) localFields.hidden = provider !== 'local';
        }

        var clickHandler = function (e) {
          var t = e.target;
          if (!t || !t.closest) return;

          var tab = t.closest('[data-sync-provider]');
          if (tab) {
            setProvider(tab.getAttribute('data-sync-provider'));
            return;
          }
          var jump = t.closest('[data-nb-jump]');
          if (jump) {
            var target = app.querySelector('#' + jump.getAttribute('data-nb-jump'));
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }

          if (t.closest('#syncGenRoom')) {
            var code = M.sync.generateRoom();
            if (roomInput) roomInput.value = code;
            M.showToast('已生成同步口令，记得点“保存并立即同步”');
            return;
          }
          if (t.closest('#syncCopyRoom')) {
            var roomVal = roomInput ? roomInput.value.trim() : '';
            if (!roomVal) { M.showToast('先点“生成”或输入同步口令', 'warn'); return; }
            copyText(roomVal).then(function (ok) {
              M.showToast(ok ? '同步口令已复制' : '复制失败，请手动选取复制', ok ? '' : 'warn');
            });
            return;
          }
          if (t.closest('#syncCopyLink')) {
            var linkRoom = roomInput ? roomInput.value.trim() : '';
            if (!linkRoom) { M.showToast('先点“生成”或输入同步口令', 'warn'); return; }
            var link = M.sync.pairLink(provider, linkRoom);
            copyText(link).then(function (ok) {
              M.showToast(ok ? '配对链接已复制，发给另一台设备打开' : '复制失败，请手动选取复制', ok ? '' : 'warn');
            });
            return;
          }
          if (t.closest('#syncNowBtn')) {
            var btn = t.closest('#syncNowBtn');
            if (btn.disabled) return;
            var roomInputVal = roomInput ? roomInput.value.trim() : '';
            if (!roomInputVal) {
              roomInputVal = M.sync.generateRoom();
              if (roomInput) roomInput.value = roomInputVal;
              M.showToast('已自动生成同步口令，另一台设备填同一串');
            }
            M.sync.saveConfig({
              provider: provider,
              room: roomInputVal,
              githubToken: tokenInput ? tokenInput.value : '',
              endpoint: endpointInput ? endpointInput.value : ''
            });
            btn.disabled = true;
            btn.textContent = '同步中…';
            M.sync.syncNow().then(function (res) {
              if (res && res.ok) {
                var n = res.changedRecords || 0;
                M.showToast(n ? ('同步完成：更新了 ' + n + ' 条记录') : '同步完成，已是最新');
              } else if (res && res.error) {
                M.showToast(res.error, 'warn');
              }
              if (document.body.contains(btn)) {
                btn.disabled = false;
                btn.textContent = '保存并立即同步';
              }
            });
            return;
          }
          if (t.closest('#syncDisconnect')) {
            if (!window.confirm('关闭同步吗？\n本机保存的同步口令和 GitHub Token 会被清除，本机学习记录不受影响，云端数据也不会删除。')) return;
            M.sync.disconnect();
            M.showToast('已关闭同步，本机记录不受影响');
            rerender();
            return;
          }
          if (t.closest('[data-pwa-install]')) {
            if (M.pwa) M.pwa.promptInstall();
            return;
          }

          var rm = t.closest('[data-vocab-remove]');
          if (rm) {
            M.vocab.remove(rm.getAttribute('data-vocab-remove'));
            M.showToast('已从收藏中移除');
            rerender();
            return;
          }
          var del = t.closest('[data-draft-del]');
          if (del) {
            var id = del.getAttribute('data-draft-del');
            var meta = draftMeta(id);
            if (window.confirm('删除这篇仿写草稿吗？\n《' + meta.title + '》的草稿将被移除，且无法恢复。')) {
              M.deleteDraft(id);
              M.showToast('草稿已删除');
              rerender();
            }
            return;
          }
          if (t.closest('#importData')) {
            var importInput = app.querySelector('#importDataInput');
            if (importInput) importInput.click();
            return;
          }
          if (t.closest('#exportData')) {
            var payload = {
              app: '页边 Margin',
              exportedAt: new Date().toISOString(),
              vocab: M.vocab.all(),
              drafts: M.getDrafts(),
              read: M.store.get(M.K.read, []),
              listened: M.store.get(M.K.listened, []),
              font: M.store.get(M.K.font, 'm')
            };
            try {
              var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = 'margin-backup-' + M.todayKey() + '.json';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
              M.showToast('学习记录已导出');
            } catch (err) {
              M.showToast('导出失败：' + (err && err.message || err), 'warn');
            }
            return;
          }
          if (t.closest('#wipeData')) {
            if (!window.confirm('确定清空全部学习记录吗？\n收藏表达、仿写草稿、已读 / 已看 / 听完标记和本机导入的字幕都会被删除，且无法恢复。')) return;
            [M.K.vocab, M.K.drafts, M.K.read, M.K.listened, M.K.userSubs].forEach(function (k) { M.store.remove(k); });
            M.showToast('已清空全部学习记录');
            rerender();
            return;
          }
          if (t.closest('#saveRssKey')) {
            var input = app.querySelector('#rssKeyInput');
            var val = input ? input.value.trim() : '';
            if (val) M.store.set(M.K.rssKey, val);
            else M.store.remove(M.K.rssKey);
            M.showToast(val ? '已保存 rss2json API Key（仅存本机）' : '已清除 rss2json API Key');
          }
        };
        app.addEventListener('click', clickHandler);
        M.registerCleanup(function () { app.removeEventListener('click', clickHandler); });

        var importInputEl = app.querySelector('#importDataInput');
        var onImportChange = function () {
          var f = importInputEl && importInputEl.files && importInputEl.files[0];
          if (!f) return;
          var reader = new FileReader();
          reader.onload = function () {
            try {
              var obj;
              try { obj = JSON.parse(String(reader.result || '')); }
              catch (parseErr) { throw new Error('文件不是合法的备份 JSON'); }
              var sum = M.sync.importBackup(obj);
              var parts = [];
              if (sum.vocab) parts.push('收藏 +' + sum.vocab);
              if (sum.drafts) parts.push('草稿 +' + sum.drafts);
              if (sum.read) parts.push('已读 +' + sum.read);
              if (sum.listened) parts.push('听力 +' + sum.listened);
              if (sum.font) parts.push('字号设置');
              M.showToast(parts.length ? ('已导入：' + parts.join('，')) : '备份里没有新增内容');
              rerender();
            } catch (err) {
              M.showToast('导入失败：' + (err && err.message || err), 'warn');
            }
            importInputEl.value = '';
          };
          reader.onerror = function () {
            M.showToast('读取备份文件失败', 'warn');
            importInputEl.value = '';
          };
          reader.readAsText(f);
        };
        if (importInputEl) {
          importInputEl.addEventListener('change', onImportChange);
          M.registerCleanup(function () { importInputEl.removeEventListener('change', onImportChange); });
        }
      }
    };
  }

  M.registerView('notebook', notebookView);
})();
