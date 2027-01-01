/* 页边 · Margin — 视图：听力列表、逐句听力播放器 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var esc = M.esc;

  var listenFilter = 'all';
  var listenLength = 'all';
  var WORDS_PER_MIN = 145;
  var LONG_MIN_MINUTES = 3.5;

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function accentLabel(a) {
    return /gb/i.test(a || '') ? '英音' : '美音';
  }

  function lessonLength(lesson) {
    var words = 0;
    (lesson.sentences || []).forEach(function (s) {
      var t = String(s.text || '').trim();
      if (t) words += t.split(/\s+/).length;
    });
    var minutes = words / WORDS_PER_MIN;
    var isLong = minutes >= LONG_MIN_MINUTES;
    return {
      words: words,
      minutes: minutes,
      isLong: isLong,
      key: isLong ? 'long' : 'short',
      label: (isLong ? '偏长' : '偏短') + ' · 约 ' + Math.max(1, Math.round(minutes)) + ' 分钟'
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
      '</div>';
  }

  /* ================= 听力列表 ================= */
  function listeningView() {
    var all = M.data.listening || [];
    var list = all.filter(function (l) {
      return categoryMatch(l, listenFilter) && lengthMatch(l, listenLength);
    });
    var catBase = all.filter(function (l) { return lengthMatch(l, listenLength); });
    var lenBase = all.filter(function (l) { return categoryMatch(l, listenFilter); });
    var themedN = catBase.filter(function (l) { return l.category === 'themed'; }).length;
    var dailyN = catBase.filter(function (l) { return l.category === 'daily'; }).length;
    var shortN = lenBase.filter(function (l) { return !lessonLength(l).isLong; }).length;
    var longN = lenBase.length - shortN;
    var filters = [
      { key: 'all', label: '全部' },
      { key: 'themed', label: '主题精听 ' + themedN },
      { key: 'daily', label: '日常对话 ' + dailyN }
    ];
    var lenFilters = [
      { key: 'all', label: '全部', title: '全部篇幅' },
      { key: 'short', label: '偏短 ' + shortN, title: '约 1–3 分钟' },
      { key: 'long', label: '偏长 ' + longN, title: '约 3–5 分钟' }
    ];

    var ext = M.media.freshLive('listening');
    var extHtml = ext.length
      ? '<div class="audio-ext-grid">' + ext.slice(0, 8).map(liveAudioCard).join('') + '</div>'
      : '<div class="empty-note">暂无站外听力条目，点击“检查更新”获取。</div>';

    var html = '' +
      '<section class="page-head">' +
        '<div class="eyebrow">听力 · Listening</div>' +
        '<h1>一句一句听，<br>把声音听成自己的。</h1>' +
      '</section>' +
      '<div class="filter-stack">' +
        '<div class="filter-row" role="group" aria-label="筛选听力类型">' +
          '<span class="filter-label" aria-hidden="true">类型</span>' +
          filters.map(function (f) {
            return '<button type="button" class="filter-chip' + (listenFilter === f.key ? ' is-active' : '') + '" aria-pressed="' + (listenFilter === f.key ? 'true' : 'false') + '" data-lfilter="' + f.key + '">' + esc(f.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div class="filter-row filter-row-len" role="group" aria-label="筛选听力篇幅">' +
          '<span class="filter-label" aria-hidden="true">篇幅</span>' +
          lenFilters.map(function (f) {
            return '<button type="button" class="filter-chip' + (listenLength === f.key ? ' is-active' : '') + '" title="' + esc(f.title) + '" aria-pressed="' + (listenLength === f.key ? 'true' : 'false') + '" data-llenfilter="' + f.key + '">' + esc(f.label) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      (list.length ? '<div class="lesson-grid">' +
        list.map(function (l, i) {
          var done = M.marks.isListened(l.id);
          var len = lessonLength(l);
          return '' +
            '<a class="lesson-card' + (done ? ' is-done' : '') + '" href="#/listening/' + esc(l.id) + '">' +
              '<div class="lesson-main">' +
                '<div class="lesson-cat-row">' +
                  '<span class="lesson-cat ' + (l.category === 'daily' ? 'c-daily' : 'c-themed') + '">' + (l.category === 'daily' ? '日常对话' : '主题精听') + '</span>' +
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
      '</div>' : '<div class="empty-note">这个筛选组合下暂时没有听力课程。</div>') +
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
    var canTTS = ('speechSynthesis' in window) && (typeof SpeechSynthesisUtterance !== 'undefined');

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
          '<div class="eyebrow">' + (lesson.category === 'daily' ? '日常对话' : '主题精听') + ' · ' + esc(lesson.topic || '') + ' · ' + esc(lesson.level) + ' · ' + accentLabel(lesson.accent) + ' · ' + esc(len.label) + '</div>' +
          '<h1>' + esc(lesson.title) + '</h1>' +
          '<div class="article-zh">' + esc(lesson.zh || '') + '</div>' +
          (lesson.summaryZh ? '<p class="lesson-summary">' + esc(lesson.summaryZh) + '</p>' : '') +
        '</header>' +
        (!canTTS ? '<div class="warn-banner">当前浏览器不支持语音朗读，可打开文本阅读，或换用 Chrome / Edge / Safari。</div>' : '') +
        '<div class="listen-grid">' +
          '<div class="listen-main">' +
            '<section class="audio-player" id="audioPlayer" aria-label="逐句听力播放器">' +
              '<div class="np-head">' +
                '<span class="np-label">当前句 · <b id="npPos">1 / ' + n + '</b></span>' +
                '<span class="np-speaker" id="npSpeaker" hidden></span>' +
              '</div>' +
              '<p class="np-text" id="npText"></p>' +
              '<p class="np-zh" id="npZh" hidden></p>' +
              '<div class="np-progress"><i id="listenProgress" style="width:0%"></i></div>' +
              '<div class="player-controls">' +
                '<button type="button" class="pc-btn" id="btnPrev" title="上一句">⏮<span>上一句</span></button>' +
                '<button type="button" class="pc-btn pc-main" id="btnPlay">▶ 播放</button>' +
                '<button type="button" class="pc-btn" id="btnNext" title="下一句"><span>下一句</span>⏭</button>' +
                '<button type="button" class="pc-btn pc-sub" id="btnReplay" title="重听本句">↻<span>重听本句</span></button>' +
              '</div>' +
              '<div class="player-options">' +
                '<label class="opt">语速 <select id="rateSel"><option value="0.7">0.7× 慢速</option><option value="0.85">0.85× 稍慢</option><option value="1" selected>1.0× 正常</option><option value="1.15">1.15× 稍快</option><option value="1.3">1.3× 快速</option></select></label>' +
                '<label class="opt">声音 <select id="voiceSel"><option value="">自动选择</option></select></label>' +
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
      bind: function (app) { bindLesson(app, lesson, canTTS); }
    };
  }

  function bindLesson(app, lesson, canTTS) {
    var sentences = lesson.sentences || [];
    var n = sentences.length;
    var synth = canTTS ? window.speechSynthesis : null;

    var wrap = app.querySelector('#listenWrap');
    var playBtn = app.querySelector('#btnPlay');
    var prevBtn = app.querySelector('#btnPrev');
    var nextBtn = app.querySelector('#btnNext');
    var replayBtn = app.querySelector('#btnReplay');
    var rateSel = app.querySelector('#rateSel');
    var voiceSel = app.querySelector('#voiceSel');
    var loopToggle = app.querySelector('#loopToggle');
    var autoToggle = app.querySelector('#autoToggle');
    var textToggle = app.querySelector('#textToggle');
    var zhToggle = app.querySelector('#zhToggle');
    var npPos = app.querySelector('#npPos');
    var npSpeaker = app.querySelector('#npSpeaker');
    var npText = app.querySelector('#npText');
    var npZh = app.querySelector('#npZh');
    var progress = app.querySelector('#listenProgress');
    var linesEl = app.querySelector('#tlLines');
    var doneBtn = app.querySelector('.js-listened-toggle');

    var speakerOrder = {};
    var spkCount = 0;
    sentences.forEach(function (s) {
      if (s.speaker && !(s.speaker in speakerOrder)) speakerOrder[s.speaker] = spkCount++;
    });

    var state = {
      idx: 0, playing: false, paused: false, token: 0, rate: 1, voiceURI: '',
      loop: false, auto: true, showText: false, showZh: false
    };
    var speakTimer = null;
    var voices = [];
    var autoVoice = null;

    function normLang(l) { return String(l || '').replace('_', '-').toLowerCase(); }

    function pickAutoVoice() {
      if (!voices.length) return null;
      var want = normLang(lesson.accent || 'en-US');
      var best = null, bestScore = -1;
      voices.forEach(function (v) {
        var lang = normLang(v.lang);
        var sc = 0;
        if (lang === want) sc += 6;
        else if (lang.indexOf(want.slice(0, 2)) === 0) sc += 1;
        if (/natural|neural|premium|enhanced/i.test(v.name || '')) sc += 4;
        if (/google/i.test(v.name || '')) sc += 3;
        if (/samantha|daniel|sonia|libby|ryan|guy|jenny|aria|zira|david|mark|karen|moira|tessa/i.test(v.name || '')) sc += 2;
        if (v.localService === false) sc += 1;
        if (sc > bestScore) { bestScore = sc; best = v; }
      });
      return best;
    }

    function findVoice(uri) {
      for (var i = 0; i < voices.length; i++) if (voices[i].voiceURI === uri) return voices[i];
      return null;
    }

    function populateVoices() {
      if (!voiceSel) return;
      var saved = M.store.get(M.K.voice, {}) || {};
      var savedUri = saved[lesson.accent || 'en-US'] || '';
      var html = '<option value="">自动选择' + (autoVoice ? '（' + esc(autoVoice.name) + ' · ' + esc(autoVoice.lang) + '）' : '') + '</option>';
      voices.forEach(function (v) {
        html += '<option value="' + esc(v.voiceURI) + '">' + esc(v.name) + ' (' + esc(v.lang) + ')</option>';
      });
      voiceSel.innerHTML = html;
      if (savedUri && findVoice(savedUri)) {
        state.voiceURI = savedUri;
        voiceSel.value = savedUri;
      } else {
        state.voiceURI = '';
        voiceSel.value = '';
      }
    }

    function loadVoices() {
      if (!synth) return;
      var all = [];
      try { all = synth.getVoices() || []; } catch (e) { all = []; }
      voices = all.filter(function (v) { return /^en(-|_)/i.test(v.lang || ''); });
      autoVoice = pickAutoVoice();
      populateVoices();
    }

    function currentVoice() {
      if (state.voiceURI) {
        var v = findVoice(state.voiceURI);
        if (v) return v;
      }
      return autoVoice;
    }

    function updatePlayBtn() {
      if (!playBtn) return;
      if (!state.playing) playBtn.textContent = '▶ 播放';
      else if (state.paused) playBtn.textContent = '▶ 继续';
      else playBtn.textContent = '⏸ 暂停';
      playBtn.classList.toggle('is-playing', state.playing && !state.paused);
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
      if (progress && n) {
        var pct = ((state.idx + (state.playing && !state.paused ? 0.55 : 1)) / n) * 100;
        progress.style.width = Math.max(4, Math.min(100, pct)) + '%';
      }
      if (wrap) {
        wrap.classList.toggle('blind', !state.showText);
        wrap.classList.toggle('show-zh', state.showZh);
      }
      updatePlayBtn();
      var items = linesEl ? linesEl.querySelectorAll('.tl-line') : [];
      for (var i = 0; i < items.length; i++) items[i].classList.toggle('is-current', i === state.idx);
      var cur = items[state.idx];
      if (state.showText && cur && cur.scrollIntoView && state.playing) {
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

    function clearTimer() {
      if (speakTimer) { clearTimeout(speakTimer); speakTimer = null; }
    }

    function cancelSpeech() {
      if (!synth) return;
      try { synth.cancel(); } catch (e) { /* ignore */ }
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

    function finishAtEnd() {
      state.playing = false;
      state.paused = false;
      renderUI();
      if (!M.marks.isListened(lesson.id)) {
        M.marks.setListened(lesson.id, true);
        updateDoneBtn();
        M.showToast('这一课听完啦，已记入学习记录');
      }
    }

    function speak(i) {
      if (!canTTS) {
        M.showToast('当前浏览器不支持语音朗读，可以看文本跟读', 'warn');
        return;
      }
      if (i < 0 || i >= n) return;
      var token = ++state.token;
      clearTimer();
      cancelSpeech();
      state.idx = i;
      state.playing = true;
      state.paused = false;
      renderUI();

      var s = sentences[i];
      var u = new SpeechSynthesisUtterance(s.text);
      var v = currentVoice();
      if (v) u.voice = v;
      u.lang = v ? v.lang : (lesson.accent || 'en-US');
      u.rate = state.rate;
      if (s.speaker != null) {
        var order = speakerOrder[s.speaker] || 0;
        u.pitch = order % 2 === 0 ? 1.0 : 0.82;
      } else {
        u.pitch = 1;
      }
      u.onstart = function () {
        if (token !== state.token) return;
        state.playing = true;
        state.paused = false;
        updatePlayBtn();
      };
      u.onend = function () {
        if (token !== state.token) return;
        if (state.loop) { speak(state.idx); return; }
        if (state.auto && state.idx < n - 1) { speak(state.idx + 1); return; }
        finishAtEnd();
      };
      u.onerror = function (ev) {
        if (token !== state.token) return;
        var err = ev && ev.error;
        if (err === 'canceled' || err === 'interrupted') return;
        state.playing = false;
        state.paused = false;
        renderUI();
        if (err === 'not-allowed') M.showToast('浏览器阻止了自动朗读，请再点一次播放', 'warn');
        else if (err === 'synthesis-unavailable' || err === 'language-unavailable' || err === 'voice-unavailable') M.showToast('设备缺少可用的英语语音，换个“声音”试试', 'warn');
        else M.showToast('朗读中断了，请再点一次播放', 'warn');
      };
      speakTimer = setTimeout(function () {
        speakTimer = null;
        if (token !== state.token) return;
        try {
          synth.speak(u);
        } catch (e) {
          state.playing = false;
          renderUI();
          M.showToast('朗读启动失败，请检查系统语音设置', 'warn');
        }
      }, 60);
    }

    function togglePlay() {
      if (!canTTS) return;
      if (!state.playing) { speak(state.idx); return; }
      if (state.paused) {
        try { synth.resume(); } catch (e) { /* ignore */ }
        state.paused = false;
        updatePlayBtn();
      } else {
        try { synth.pause(); } catch (e2) { /* ignore */ }
        state.paused = true;
        updatePlayBtn();
      }
    }

    function stopPlayback() {
      state.token++;
      clearTimer();
      cancelSpeech();
      state.playing = false;
      state.paused = false;
      renderUI();
    }

    if (canTTS) {
      playBtn.addEventListener('click', togglePlay);
      prevBtn.addEventListener('click', function () {
        if (state.idx > 0) speak(state.idx - 1);
        else speak(0);
      });
      nextBtn.addEventListener('click', function () {
        if (state.idx < n - 1) speak(state.idx + 1);
        else stopPlayback();
      });
      replayBtn.addEventListener('click', function () { speak(state.idx); });

      rateSel.addEventListener('change', function () {
        var r = parseFloat(rateSel.value);
        state.rate = isFinite(r) && r > 0.3 && r < 2.5 ? r : 1;
        if (state.playing) speak(state.idx);
      });

      voiceSel.addEventListener('change', function () {
        state.voiceURI = voiceSel.value || '';
        var saved = M.store.get(M.K.voice, {}) || {};
        saved[lesson.accent || 'en-US'] = state.voiceURI;
        M.store.set(M.K.voice, saved);
        if (state.playing) speak(state.idx);
        else if (state.voiceURI) M.showToast('已切换声音，点“播放”试听');
      });

      loadVoices();
      var voiceHandler = function () { loadVoices(); };
      try {
        if (synth.addEventListener) synth.addEventListener('voiceschanged', voiceHandler);
        else synth.onvoiceschanged = voiceHandler;
      } catch (e3) { /* ignore */ }
      M.registerCleanup(function () {
        state.token++;
        clearTimer();
        cancelSpeech();
        try {
          if (synth.removeEventListener) synth.removeEventListener('voiceschanged', voiceHandler);
          if (synth.onvoiceschanged === voiceHandler) synth.onvoiceschanged = null;
        } catch (e4) { /* ignore */ }
      });
    } else {
      [playBtn, prevBtn, nextBtn, replayBtn].forEach(function (b) {
        if (b) { b.disabled = true; b.title = '当前浏览器不支持语音朗读'; }
      });
    }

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
        state.loop = true;
        if (loopToggle) loopToggle.checked = true;
        speak(li);
        return;
      }
      var line = t.closest('.tl-line');
      if (line) {
        var i2 = parseInt(line.getAttribute('data-line'), 10);
        if (isFinite(i2)) speak(i2);
      }
    });

    renderUI();
  }

  M.registerView('listening', listeningView);
  M.registerView('lesson', lessonView);
})();
