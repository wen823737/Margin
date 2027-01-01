/* 页边 · Margin — 视图：听力列表、真人音频逐句播放器 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var esc = M.esc;

  var listenFilter = 'all';
  var listenLength = 'all';
  var listenShowDone = false;
  var LONG_MIN_MINUTES = 3.5;
  var END_EPS = 0.03;

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function accentLabel(a) {
    return /gb/i.test(a || '') ? '英音' : '美音';
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function lessonLength(lesson) {
    var ss = lesson.sentences || [];
    var dur = 0;
    if (ss.length) {
      var a = Number(ss[0].start), b = Number(ss[ss.length - 1].end);
      if (isFinite(a) && isFinite(b) && b > a) dur = b - a;
    }
    if (!dur) dur = Number(lesson.duration) || 0;
    var minutes = dur / 60;
    var isLong = minutes >= LONG_MIN_MINUTES;
    var rounded = Math.round(minutes * 2) / 2;
    var mins = rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1);
    return {
      seconds: dur,
      minutes: minutes,
      isLong: isLong,
      key: isLong ? 'long' : 'short',
      label: (isLong ? '偏长' : '偏短') + ' · 约 ' + mins + ' 分钟'
    };
  }

  function categoryMatch(l, key) {
    if (key === 'themed') return l.category === 'themed';
    if (key === 'daily') return l.category === 'daily';
    return true;
  }

  function lengthMatch(l, key) {
    if (key === 'long') return lessonLength(l).isLong;
    if (key === 'short') return !lessonLength(l).isLong;
    return true;
  }

  function liveAudioCard(it) {
    return '' +
      '<div class="audio-ext-card">' +
        '<div class="live-item-top">' +
          '<span class="live-kind k-listening">听力</span>' +
          '<span class="live-source">' + esc(it.source) + '</span>' +
          '<span class="live-date">' + esc(M.fmtDateShort(it.date || '')) + '</span>' +
        '</div>' +
        '<h3><a href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + '</a></h3>' +
        (it.summary ? '<p>' + esc(clip(it.summary, 110)) + '</p>' : '') +
        (it.audio
          ? '<audio controls preload="none" src="' + esc(it.audio) + '"></audio>'
          : '<a class="btn btn-ghost btn-sm" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer">去原站听原声 ↗</a>') +
        '<div class="live-item-actions">' +
          '<button type="button" class="live-read-btn" data-live-read="' + esc(it.id) + '">看过 · 隐藏</button>' +
        '</div>' +
      '</div>';
  }

  /* ================= 听力列表 ================= */
  function listeningView() {
    var all = M.data.listening || [];
    var doneN = all.filter(function (l) { return M.marks.isListened(l.id); }).length;
    var base = listenShowDone ? all : all.filter(function (l) { return !M.marks.isListened(l.id); });
    var list = base.filter(function (l) {
      return categoryMatch(l, listenFilter) && lengthMatch(l, listenLength);
    });
    var catBase = base.filter(function (l) { return lengthMatch(l, listenLength); });
    var lenBase = base.filter(function (l) { return categoryMatch(l, listenFilter); });
    var themedN = catBase.filter(function (l) { return l.category === 'themed'; }).length;
    var dailyN = catBase.filter(function (l) { return l.category === 'daily'; }).length;
    var shortN = lenBase.filter(function (l) { return !lessonLength(l).isLong; }).length;
    var longN = lenBase.length - shortN;
    var filters = [
      { key: 'all', label: '全部' },
      { key: 'themed', label: '主题精听 ' + themedN },
      { key: 'daily', label: '日常英语 ' + dailyN }
    ];
    var lenFilters = [
      { key: 'all', label: '全部', title: '全部篇幅' },
      { key: 'short', label: '偏短 ' + shortN, title: '约 2–3 分钟' },
      { key: 'long', label: '偏长 ' + longN, title: '约 3.5–4.5 分钟' }
    ];
    var toggleChip = doneN
      ? '<button type="button" class="filter-chip filter-chip-toggle' + (listenShowDone ? ' is-active' : '') + '" data-lshowdone="1" aria-pressed="' + (listenShowDone ? 'true' : 'false') + '">含已听 ' + doneN + '</button>'
      : '';

    var ext = M.media.freshLive('listening');
    var extHtml = ext.length
      ? '<div class="audio-ext-grid">' + ext.slice(0, 8).map(liveAudioCard).join('') + '</div>'
      : '<div class="empty-note">暂无未看的站外听力条目，点击“检查更新”获取。</div>';

    var listHtml;
    if (list.length) {
      listHtml = '<div class="lesson-grid">' +
        list.map(function (l, i) {
          var done = M.marks.isListened(l.id);
          var len = lessonLength(l);
          return '' +
            '<a class="lesson-card' + (done ? ' is-done' : '') + '" href="#/listening/' + esc(l.id) + '">' +
              '<div class="lesson-main">' +
                '<div class="lesson-cat-row">' +
                  '<span class="lesson-cat ' + (l.category === 'daily' ? 'c-daily' : 'c-themed') + '">' + (l.category === 'daily' ? '日常英语' : '主题精听') + '</span>' +
                  '<span class="lesson-topic">' + esc(l.topic || '') + '</span>' +
                '</div>' +
                '<h3>' + esc(l.title) + '</h3>' +
                '<div class="lesson-zh">' + esc(l.zh || '') + '</div>' +
                '<p>' + esc(clip(l.summaryZh || '', 104)) + '</p>' +
                '<div class="lesson-meta">' +
                  '<span class="lesson-len' + (len.isLong ? ' is-long' : '') + '">' + esc(len.label) + '</span>' +
                  '<span>' + esc(l.level) + '</span><span>' + accentLabel(l.accent) + '</span>' +
                  '<span>' + (l.sentences || []).length + ' 句</span><span>' + (l.phrases || []).length + ' 个短语</span>' +
                '</div>' +
              '</div>' +
              '<div class="lesson-side">' +
                '<span class="lesson-play" aria-hidden="true">▶</span>' +
                (done ? '<span class="done-tag">已听完 ✓</span>' : '<span class="lesson-num">' + (i < 9 ? '0' : '') + (i + 1) + '</span>') +
              '</div>' +
            '</a>';
        }).join('') +
      '</div>';
    } else if (base.length || doneN === 0) {
      listHtml = '<div class="empty-note">这个筛选组合下暂时没有听力课程。</div>';
    } else if (!listenShowDone && doneN === all.length) {
      listHtml = '<div class="empty-note">全部听力课都已听完 ✓ 下方“站外原声”还有新内容，也可以显示已听回顾。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-lshowdone="1">显示已听</button></div></div>';
    } else {
      listHtml = '<div class="empty-note">这里暂时没有未听的听力课。<div class="empty-actions"><button type="button" class="btn btn-ghost btn-sm" data-lshowdone="1">显示已听</button></div></div>';
    }

    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">听力 · Listening</div>' +
        '<h1>一句一句听，<br>把声音听成自己的。</h1>' +
        '<p class="listen-intro">内置 ' + all.length + ' 课均为 VOA Learning English 真人录音，逐句对齐时间轴，播放后自动缓存到本机，可离线收听。</p>' +
      '</section>' +
      '<div class="filter-stack">' +
        '<div class="filter-row" role="group" aria-label="筛选听力类型">' +
          '<span class="filter-label" aria-hidden="true">类型</span>' +
          filters.map(function (f) {
            return '<button type="button" class="filter-chip' + (listenFilter === f.key ? ' is-active' : '') + '" aria-pressed="' + (listenFilter === f.key ? 'true' : 'false') + '" data-lfilter="' + f.key + '">' + esc(f.label) + '</button>';
          }).join('') + toggleChip +
        '</div>' +
        '<div class="filter-row filter-row-len" role="group" aria-label="筛选听力篇幅">' +
          '<span class="filter-label" aria-hidden="true">篇幅</span>' +
          lenFilters.map(function (f) {
            return '<button type="button" class="filter-chip' + (listenLength === f.key ? ' is-active' : '') + '" title="' + esc(f.title) + '" aria-pressed="' + (listenLength === f.key ? 'true' : 'false') + '" data-llenfilter="' + f.key + '">' + esc(f.label) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      listHtml +
      '<section class="section" id="liveAudio">' +
        '<div class="section-head"><div><div class="section-kicker">Real Voices</div><h2>站外原声 · 最新听力</h2></div></div>' +
        M.media.liveStatusHtml() +
        extHtml +
      '</section>';

    return {
      title: '听力',
      html: html,
      bind: function (app) {
        app.querySelectorAll('[data-lfilter]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            listenFilter = btn.getAttribute('data-lfilter');
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
        app.querySelectorAll('[data-llenfilter]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            listenLength = btn.getAttribute('data-llenfilter');
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
        app.querySelectorAll('[data-lshowdone]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            listenShowDone = !listenShowDone;
            M.handleRoute.keepScroll = true;
            M.handleRoute();
          });
        });
        M.registerCleanup(function () {
          app.querySelectorAll('audio').forEach(function (a) { try { a.pause(); } catch (e) { /* ignore */ } });
        });
      }
    };
  }

  /* ================= 听力课程详情 ================= */
  function lessonView(route) {
    var lesson = M.find.listening(route.id);
    if (!lesson) return M.media.notFoundOut('听力课程不存在');
    var sentences = lesson.sentences || [];
    var n = sentences.length;
    var len = lessonLength(lesson);
    var all = (M.data.listening || []).filter(function (l) {
      return categoryMatch(l, listenFilter) && lengthMatch(l, listenLength);
    });
    var idx = all.indexOf(lesson);
    if (idx < 0) {
      all = M.data.listening || [];
      idx = all.indexOf(lesson);
    }
    var prev = idx > 0 ? all[idx - 1] : null;
    var next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
    var isDone = M.marks.isListened(lesson.id);
    var totalEnd = n ? (Number(sentences[n - 1].end) || 0) : 0;
    var totalStart = n ? (Number(sentences[0].start) || 0) : 0;
    var totalSpan = totalEnd > totalStart ? totalEnd - totalStart : (Number(lesson.duration) || 0);

    var linesHtml = sentences.map(function (s, i) {
      return '' +
        '<li class="tl-line" data-line="' + i + '">' +
          '<button type="button" class="tl-num" data-line="' + i + '" aria-label="播放第 ' + (i + 1) + ' 句">' + (i + 1) + '</button>' +
          '<div class="tl-text">' +
            (s.speaker ? '<span class="spk-tag">' + esc(s.speaker) + '</span>' : '') +
            '<p class="tl-en">' + esc(s.text) + '</p>' +
            '<p class="tl-zh">' + esc(s.zh || '') + '</p>' +
          '</div>' +
          '<button type="button" class="tl-loop" data-loop-line="' + i + '" title="循环听这一句" aria-label="循环听第 ' + (i + 1) + ' 句">↻</button>' +
        '</li>';
    }).join('');

    var phrasesHtml = (lesson.phrases || []).map(function (p) {
      return '<div class="phrase-item"><b>' + esc(p.en) + '</b><span>' + esc(p.zh) + '</span>' + (p.note ? '<em>' + esc(p.note) + '</em>' : '') + '</div>';
    }).join('');

    var html = '' +
      '<div class="listen-wrap blind" id="listenWrap">' +
        '<div class="reader-top">' +
          '<a class="back-link" href="#/listening">← 全部听力</a>' +
          '<div class="reader-tools">' +
            '<button type="button" class="btn btn-ghost btn-sm js-listened-toggle' + (isDone ? ' is-read' : '') + '" aria-pressed="' + (isDone ? 'true' : 'false') + '">' + (isDone ? '已听完 ✓' : '标记已听完') + '</button>' +
          '</div>' +
        '</div>' +
        '<header class="lesson-head">' +
          '<div class="eyebrow">' + (lesson.category === 'daily' ? '日常英语' : '主题精听') + ' · ' + esc(lesson.topic || '') + ' · ' + esc(lesson.level) + ' · ' + accentLabel(lesson.accent) + ' · ' + esc(len.label) + '</div>' +
          '<h1>' + esc(lesson.title) + '</h1>' +
          '<div class="article-zh">' + esc(lesson.zh || '') + '</div>' +
          (lesson.summaryZh ? '<p class="lesson-summary">' + esc(lesson.summaryZh) + '</p>' : '') +
        '</header>' +
        '<div class="listen-grid">' +
          '<div class="listen-main">' +
            '<section class="audio-player" id="audioPlayer" aria-label="逐句听力播放器">' +
              '<div class="np-head">' +
                '<span class="np-label">当前句 · <b id="npPos">1 / ' + n + '</b></span>' +
                '<span class="np-tags">' +
                  '<span class="np-time" id="npTime">0:00 / ' + fmtTime(totalSpan) + '</span>' +
                  '<span class="np-speaker" id="npSpeaker" hidden></span>' +
                '</span>' +
              '</div>' +
              '<p class="np-text" id="npText"></p>' +
              '<p class="np-zh" id="npZh" hidden></p>' +
              '<div class="np-progress"><i id="listenProgress" style="width:0%"></i></div>' +
              '<p class="np-status" id="npStatus" hidden></p>' +
              '<div class="player-controls">' +
                '<button type="button" class="pc-btn" id="btnPrev" title="上一句">⏮<span>上一句</span></button>' +
                '<button type="button" class="pc-btn pc-main" id="btnPlay">▶ 播放</button>' +
                '<button type="button" class="pc-btn" id="btnNext" title="下一句"><span>下一句</span>⏭</button>' +
                '<button type="button" class="pc-btn pc-sub" id="btnReplay" title="重听本句">↻<span>重听本句</span></button>' +
              '</div>' +
              '<div class="player-options">' +
                '<label class="opt">语速 <select id="rateSel"><option value="0.7">0.7× 慢速</option><option value="0.85">0.85× 稍慢</option><option value="1" selected>1.0× 正常</option><option value="1.15">1.15× 稍快</option><option value="1.3">1.3× 快速</option></select></label>' +
                '<label class="check-opt"><input type="checkbox" id="loopToggle"><span>循环本句</span></label>' +
                '<label class="check-opt"><input type="checkbox" id="autoToggle" checked><span>连续播放下一句</span></label>' +
                '<label class="check-opt"><input type="checkbox" id="textToggle"><span>显示文本</span></label>' +
                '<label class="check-opt"><input type="checkbox" id="zhToggle" disabled><span>显示译文</span></label>' +
              '</div>' +
            '</section>' +
            '<section class="transcript-card">' +
              '<div class="subs-head">' +
                '<div class="subs-title">逐句文本</div>' +
              '</div>' +
              '<div class="blind-veil" id="blindVeil">' +
                '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>' +
                '<div><b>文本已隐藏</b><p>勾选上方「显示文本」后显示逐句原文。</p></div>' +
              '</div>' +
              '<ol class="tl-lines" id="tlLines">' + linesHtml + '</ol>' +
            '</section>' +
          '</div>' +
          '<aside class="listen-side">' +
            '<section class="side-card">' +
              '<h3>值得记住的短语</h3>' +
              '<div class="phrase-list">' + phrasesHtml + '</div>' +
            '</section>' +
            (lesson.tip ? '<section class="side-card"><h3>听音提示</h3><p>' + esc(lesson.tip) + '</p></section>' : '') +
            '<p class="source-note">' + esc(lesson.sourceNote || '') + '</p>' +
            (lesson.sourceUrl ? '<a class="source-link" href="' + esc(lesson.sourceUrl) + '" target="_blank" rel="noopener noreferrer">查看原页与文字稿 ↗</a>' : '') +
          '</aside>' +
        '</div>' +
        '<nav class="prev-next" aria-label="上一课 / 下一课">' +
          (prev ? '<a class="pn-card" href="#/listening/' + esc(prev.id) + '"><span>← 上一课</span><b>' + esc(prev.title) + '</b></a>' : '<span></span>') +
          (next ? '<a class="pn-card pn-next" href="#/listening/' + esc(next.id) + '"><span>下一课 →</span><b>' + esc(next.title) + '</b></a>' : '<span></span>') +
        '</nav>' +
      '</div>';

    return {
      title: lesson.title,
      html: html,
      bind: function (app) { bindLesson(app, lesson); }
    };
  }

  function bindLesson(app, lesson) {
    var sentences = lesson.sentences || [];
    var n = sentences.length;

    var wrap = app.querySelector('#listenWrap');
    var playBtn = app.querySelector('#btnPlay');
    var prevBtn = app.querySelector('#btnPrev');
    var nextBtn = app.querySelector('#btnNext');
    var replayBtn = app.querySelector('#btnReplay');
    var rateSel = app.querySelector('#rateSel');
    var loopToggle = app.querySelector('#loopToggle');
    var autoToggle = app.querySelector('#autoToggle');
    var textToggle = app.querySelector('#textToggle');
    var zhToggle = app.querySelector('#zhToggle');
    var npPos = app.querySelector('#npPos');
    var npSpeaker = app.querySelector('#npSpeaker');
    var npText = app.querySelector('#npText');
    var npZh = app.querySelector('#npZh');
    var npTime = app.querySelector('#npTime');
    var npStatus = app.querySelector('#npStatus');
    var progress = app.querySelector('#listenProgress');
    var linesEl = app.querySelector('#tlLines');
    var doneBtn = app.querySelector('.js-listened-toggle');

    var firstStart = n ? (Number(sentences[0].start) || 0) : 0;
    var lastEnd = n ? (Number(sentences[n - 1].end) || 0) : 0;
    var totalSpan = lastEnd > firstStart ? lastEnd - firstStart : (Number(lesson.duration) || 0);

    var state = {
      idx: 0, playing: false, paused: false, loop: false, auto: true,
      showText: false, showZh: false, rate: 1,
      ready: false, loading: false, error: '', pendingIdx: -1, token: 0
    };

    var audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    try {
      audio.preservesPitch = true;
      audio.mozPreservesPitch = true;
      audio.webkitPreservesPitch = true;
    } catch (e0) { /* ignore */ }

    var blobUrl = '';
    var loadSeq = 0;
    var destroyed = false;
    var tickTimer = null;

    function applyRate() {
      var r = state.rate || 1;
      try { audio.playbackRate = r; } catch (e) { /* ignore */ }
    }

    function setStatus(text, isError) {
      if (!npStatus) return;
      if (!text) {
        npStatus.hidden = true;
        npStatus.textContent = '';
        npStatus.classList.remove('is-error');
        return;
      }
      npStatus.hidden = false;
      npStatus.textContent = text;
      npStatus.classList.toggle('is-error', !!isError);
    }

    function updatePlayBtn() {
      if (!playBtn) return;
      if (state.error) {
        playBtn.disabled = false;
        playBtn.textContent = '↻ 重试';
        playBtn.classList.remove('is-playing');
        return;
      }
      if (state.playing && state.loading) {
        playBtn.disabled = true;
        playBtn.textContent = '⏳ 加载中';
        playBtn.classList.remove('is-playing');
        return;
      }
      playBtn.disabled = false;
      if (!state.playing) playBtn.textContent = '▶ 播放';
      else if (state.paused) playBtn.textContent = '▶ 继续';
      else playBtn.textContent = '⏸ 暂停';
      playBtn.classList.toggle('is-playing', state.playing && !state.paused && !state.loading);
    }

    function updateProgress() {
      var t = 0;
      if (state.ready) {
        try { t = audio.currentTime || 0; } catch (e) { t = 0; }
      }
      var span = totalSpan > 0 ? totalSpan : 0;
      var pct = span > 0 ? ((t - firstStart) / span) * 100 : 0;
      pct = Math.max(0, Math.min(100, pct));
      if (progress) progress.style.width = pct.toFixed(1) + '%';
      if (npTime) npTime.textContent = fmtTime(Math.max(0, t - firstStart)) + ' / ' + fmtTime(span);
    }

    function renderUI() {
      var s = sentences[state.idx] || {};
      if (npPos) npPos.textContent = (state.idx + 1) + ' / ' + n;
      if (npSpeaker) {
        if (s.speaker) { npSpeaker.hidden = false; npSpeaker.textContent = s.speaker; }
        else { npSpeaker.hidden = true; npSpeaker.textContent = ''; }
      }
      if (npText) {
        if (state.showText) {
          npText.textContent = s.text || '';
          npText.classList.remove('is-blind');
        } else {
          npText.textContent = '盲听模式 · 文本已隐藏';
          npText.classList.add('is-blind');
        }
      }
      if (npZh) {
        npZh.textContent = s.zh || '';
        npZh.hidden = !(state.showZh && state.showText);
      }
      if (zhToggle) zhToggle.disabled = !state.showText;
      if (state.loading && !state.error) setStatus('正在加载真人音频…');
      else if (state.error) setStatus(state.error, true);
      else setStatus('');
      if (wrap) {
        wrap.classList.toggle('blind', !state.showText);
        wrap.classList.toggle('show-zh', state.showZh);
      }
      updatePlayBtn();
      updateProgress();
      var items = linesEl ? linesEl.querySelectorAll('.tl-line') : [];
      for (var i = 0; i < items.length; i++) items[i].classList.toggle('is-current', i === state.idx);
      var cur = items[state.idx];
      if (state.showText && cur && cur.scrollIntoView && state.playing && !state.paused) {
        try { cur.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e2) { /* ignore */ }
      }
    }

    function updateDoneBtn() {
      if (!doneBtn) return;
      var on = M.marks.isListened(lesson.id);
      doneBtn.classList.toggle('is-read', on);
      doneBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      doneBtn.textContent = on ? '已听完 ✓' : '标记已听完';
    }

    function markDone(silent) {
      if (!M.marks.isListened(lesson.id)) {
        M.marks.setListened(lesson.id, true);
        updateDoneBtn();
        if (!silent) M.showToast('已标记为听完');
      } else if (!silent) {
        M.marks.setListened(lesson.id, false);
        updateDoneBtn();
        M.showToast('已取消听完标记');
      }
    }

    function stopTick() {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    }

    function startTick() {
      stopTick();
      tickTimer = setInterval(tick, 40);
    }

    function finishAtEnd() {
      state.token++;
      state.playing = false;
      state.paused = false;
      stopTick();
      try { audio.pause(); } catch (e) { /* ignore */ }
      renderUI();
      if (!M.marks.isListened(lesson.id)) {
        M.marks.setListened(lesson.id, true);
        updateDoneBtn();
        M.showToast('这一课听完啦，已记入学习记录');
      }
    }

    function stopAtSentenceEnd() {
      state.token++;
      state.playing = false;
      state.paused = false;
      stopTick();
      try { audio.pause(); } catch (e) { /* ignore */ }
      renderUI();
    }

    function tick() {
      if (destroyed || !state.playing || state.paused) return;
      var s = sentences[state.idx];
      if (!s) return;
      var t = 0;
      try { t = audio.currentTime || 0; } catch (e) { return; }
      if (t >= (Number(s.end) || 0) - END_EPS) {
        if (state.loop) {
          try { audio.currentTime = Math.max(0, (Number(s.start) || 0) - 0.02); } catch (e2) { /* ignore */ }
          try { var lp = audio.play(); if (lp && lp.catch) lp.catch(function () {}); } catch (e3) { /* ignore */ }
          updateProgress();
          return;
        }
        if (state.auto && state.idx < n - 1) {
          startSentence(state.idx + 1);
          return;
        }
        if (!state.auto) {
          stopAtSentenceEnd();
          return;
        }
        finishAtEnd();
        return;
      }
      updateProgress();
    }

    function seekPlay(token) {
      var s = sentences[state.idx];
      if (!s) return;
      try { audio.currentTime = Math.max(0, (Number(s.start) || 0) - 0.02); } catch (e) { /* ignore */ }
      applyRate();
      startTick();
      var p = null;
      try { p = audio.play(); } catch (e2) { p = null; }
      if (p && typeof p.then === 'function') {
        p.catch(function (err) {
          if (destroyed || token !== state.token) return;
          var name = err && err.name;
          if (name === 'AbortError') return;
          stopTick();
          state.playing = false;
          state.paused = false;
          if (name === 'NotSupportedError') {
            state.error = '当前浏览器无法播放这个音频。';
            renderUI();
          } else {
            renderUI();
            if (name === 'NotAllowedError') M.showToast('浏览器阻止了播放，请再点一次播放', 'warn');
            else M.showToast('播放中断了，请再点一次播放', 'warn');
          }
        });
      }
    }

    function startSentence(i) {
      if (i < 0 || i >= n) return;
      var token = ++state.token;
      state.idx = i;
      state.playing = true;
      state.paused = false;
      if (state.error) state.error = '';
      if (!state.ready) {
        state.pendingIdx = i;
        renderUI();
        if (!state.loading) loadAudio();
        return;
      }
      renderUI();
      seekPlay(token);
    }

    function onLoaded() {
      if (destroyed) return;
      state.loading = false;
      state.ready = true;
      state.error = '';
      applyRate();
      if (state.pendingIdx >= 0 && state.playing) {
        var i = state.pendingIdx;
        state.pendingIdx = -1;
        startSentence(i);
      } else {
        renderUI();
      }
    }

    function onAudioError() {
      if (destroyed) return;
      state.loading = false;
      state.ready = false;
      state.playing = false;
      state.paused = false;
      state.pendingIdx = -1;
      stopTick();
      state.error = '音频加载失败。首次播放需要联网加载一次（约 2–3 MB），加载后即可离线收听；网络恢复后再点“重试”。';
      renderUI();
    }

    function onEnded() {
      if (destroyed || !state.playing) return;
      if (state.loop) {
        try { audio.currentTime = Math.max(0, (Number(sentences[state.idx].start) || 0) - 0.02); } catch (e) { /* ignore */ }
        try { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e2) { /* ignore */ }
        return;
      }
      if (state.auto && state.idx < n - 1) { startSentence(state.idx + 1); return; }
      if (!state.auto) { stopAtSentenceEnd(); return; }
      finishAtEnd();
    }

    function revokeBlob() {
      if (blobUrl) {
        try { URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
        blobUrl = '';
      }
    }

    function attachSrc(src) {
      try {
        audio.src = src;
        audio.load();
        applyRate();
      } catch (e) {
        onAudioError();
      }
    }

    function loadAudio() {
      if (state.loading || state.ready) return;
      var seq = ++loadSeq;
      state.loading = true;
      state.error = '';
      renderUI();
      var src = lesson.audio || '';
      if (!src) {
        state.loading = false;
        state.error = '这一课缺少音频文件。';
        renderUI();
        return;
      }
      fetch(src, { credentials: 'same-origin' }).then(function (res) {
        if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
        return res.blob();
      }).then(function (blob) {
        if (destroyed || seq !== loadSeq) return;
        if (!blob || !blob.size) throw new Error('empty');
        revokeBlob();
        blobUrl = URL.createObjectURL(blob);
        attachSrc(blobUrl);
      }).catch(function () {
        if (destroyed || seq !== loadSeq) return;
        attachSrc(src);
      });
    }

    function retryAfterError() {
      state.error = '';
      state.ready = false;
      state.loading = false;
      state.playing = true;
      state.paused = false;
      state.pendingIdx = state.idx;
      loadAudio();
    }

    function togglePlay() {
      if (state.error) { retryAfterError(); return; }
      if (!state.playing) { startSentence(state.idx); return; }
      if (state.paused) {
        state.paused = false;
        applyRate();
        startTick();
        var p = null;
        try { p = audio.play(); } catch (e) { p = null; }
        if (p && typeof p.then === 'function') {
          p.catch(function (err) {
            if (destroyed) return;
            if (err && err.name === 'AbortError') return;
            state.paused = true;
            stopTick();
            updatePlayBtn();
            M.showToast('播放中断了，请再点一次播放', 'warn');
          });
        }
        updatePlayBtn();
        return;
      }
      try { audio.pause(); } catch (e2) { /* ignore */ }
      state.paused = true;
      stopTick();
      updatePlayBtn();
    }

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('error', onAudioError);
    audio.addEventListener('ended', onEnded);

    playBtn.addEventListener('click', togglePlay);
    prevBtn.addEventListener('click', function () {
      startSentence(state.idx > 0 ? state.idx - 1 : 0);
    });
    nextBtn.addEventListener('click', function () {
      if (state.idx < n - 1) startSentence(state.idx + 1);
      else stopAtSentenceEnd();
    });
    replayBtn.addEventListener('click', function () { startSentence(state.idx); });

    rateSel.addEventListener('change', function () {
      var r = parseFloat(rateSel.value);
      state.rate = isFinite(r) && r > 0.3 && r < 2.5 ? r : 1;
      applyRate();
    });

    if (loopToggle) loopToggle.addEventListener('change', function () { state.loop = loopToggle.checked; });
    if (autoToggle) autoToggle.addEventListener('change', function () { state.auto = autoToggle.checked; });
    if (textToggle) textToggle.addEventListener('change', function () { state.showText = textToggle.checked; renderUI(); });
    if (zhToggle) zhToggle.addEventListener('change', function () { state.showZh = zhToggle.checked; renderUI(); });

    if (doneBtn) doneBtn.addEventListener('click', function () { markDone(false); });

    if (linesEl) linesEl.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var loopBtn = t.closest('[data-loop-line]');
      if (loopBtn) {
        var li = parseInt(loopBtn.getAttribute('data-loop-line'), 10);
        if (isFinite(li)) {
          state.loop = true;
          if (loopToggle) loopToggle.checked = true;
          startSentence(li);
        }
        return;
      }
      var line = t.closest('.tl-line');
      if (line) {
        var i2 = parseInt(line.getAttribute('data-line'), 10);
        if (isFinite(i2)) startSentence(i2);
      }
    });

    M.registerCleanup(function () {
      destroyed = true;
      loadSeq++;
      state.token++;
      stopTick();
      try { audio.pause(); } catch (e) { /* ignore */ }
      try { audio.removeAttribute('src'); audio.load(); } catch (e2) { /* ignore */ }
      revokeBlob();
    });

    renderUI();
    loadAudio();
  }

  M.registerView('listening', listeningView);
  M.registerView('lesson', lessonView);
})();
