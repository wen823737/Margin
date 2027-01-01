/* 页边 · Margin — 写作批改界面：面板、报告渲染与交互 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;
  var C = M.coach;
  var esc = M.esc;

  function clip(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function panelHtml(item) {
    var c = item.coach || {};
    var targets = c.targets || [];
    var minW = c.minWords || 90, maxW = c.maxWords || 150;
    return '' +
      '<aside class="coach-col" id="coachPanel" aria-label="仿写与批改">' +
        '<div class="coach-head">' +
          '<div>' +
            '<div class="coach-kicker">' + esc(c.kicker || '仿写练习') + '</div>' +
            '<h2 class="coach-title">读完，写几句自己的</h2>' +
          '</div>' +
          '<button type="button" class="coach-close" data-coach-close aria-label="关闭写作面板">×</button>' +
        '</div>' +
        '<div class="coach-mode" role="group" aria-label="写作模式">' +
          '<button type="button" class="coach-mode-btn is-active" data-coach-mode="prompt" aria-pressed="true">按题目仿写</button>' +
          '<button type="button" class="coach-mode-btn" data-coach-mode="free" aria-pressed="false">自由写作</button>' +
        '</div>' +
        '<div class="coach-free-note" id="coachFreeNote" hidden>' +
          '<strong>自由写作</strong><span>不必按题目写，也不检查目标表达；写你想写的英文，只批改语法、搭配和表达。</span>' +
        '</div>' +
        '<div class="coach-task">' +
          '<div class="task-label">你的任务</div>' +
          '<p class="task-en">' + esc(c.promptEn || '') + '</p>' +
          (c.promptZh ? '<p class="task-zh">' + esc(c.promptZh) + '</p>' : '') +
        '</div>' +
        '<div class="coach-targets">' +
          '<div class="task-label">建议用上的表达</div>' +
          '<div class="target-chips">' +
            targets.map(function (t) {
              return '<span class="target-chip" data-target-key="' + esc(t.key) + '" title="' + esc((t.zh || '') + (t.example ? ' · 例：' + t.example : '')) + '">' +
                '<span class="tc-label">' + esc(t.label) + '</span><span class="tc-count"></span></span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="photo-box" id="coachPhotoBox">' +
          '<div class="photo-bar">' +
            '<button type="button" class="btn btn-ghost btn-sm" id="coachPhotoBtn">' +
              '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' +
              '上传手写照片</button>' +
            '<span class="photo-tip">纸上写的？拍照或选图，自动识别成英文后可直接修改再批改；照片只在本机处理。</span>' +
            '<input type="file" id="coachPhotoInput" class="sr-only" accept="image/*" tabindex="-1">' +
          '</div>' +
          '<div class="photo-panel" id="coachPhotoPanel" hidden>' +
            '<div class="photo-thumb-wrap"><img id="coachPhotoImg" class="photo-thumb" alt="手写照片预览"></div>' +
            '<div class="photo-info">' +
              '<div class="photo-status" id="coachPhotoStatus"></div>' +
              '<div class="photo-progress" id="coachPhotoProgress" hidden><i id="coachPhotoBar"></i></div>' +
              '<div class="photo-btns">' +
                '<button type="button" class="btn btn-text btn-xs" id="coachPhotoRotate">旋转 90°</button>' +
                '<button type="button" class="btn btn-text btn-xs" id="coachPhotoRetry">重新识别</button>' +
                '<button type="button" class="btn btn-text btn-xs" id="coachPhotoRemove">移除照片</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="draft-wrap">' +
          '<label class="sr-only" for="coachText">仿写草稿</label>' +
          '<textarea id="coachText" class="coach-textarea" rows="9" spellcheck="true" placeholder="用英文写下你的段落…"></textarea>' +
          '<div class="draft-meta"><span id="coachCount">0 词 · 建议 ' + minW + '–' + maxW + ' 词</span><span id="coachSave" class="save-state">自动保存到本机</span></div>' +
        '</div>' +
        '<div class="coach-actions">' +
          '<button type="button" class="btn btn-primary" id="coachSubmit">提交批改</button>' +
          '<button type="button" class="btn btn-ghost" id="coachModelBtn" aria-expanded="false" aria-controls="coachModel">看参考范文</button>' +
          '<button type="button" class="btn btn-text" id="coachClear">清空草稿</button>' +
        '</div>' +
        '<div class="stale-note" id="coachStale" hidden>草稿已修改，重新提交后更新批改。</div>' +
        '<div id="coachModel" class="model-box" hidden>' +
          '<div class="model-head"><span class="task-label">参考范文</span><span class="model-words">' + M.wordCount(c.model || '') + ' 词</span></div>' +
          '<p class="model-en">' + esc(c.model || '') + '</p>' +
          (c.modelZh ? '<p class="model-zh">' + esc(c.modelZh) + '</p>' : '') +
        '</div>' +
        '<div id="coachReport" class="report" aria-live="polite"></div>' +
      '</aside>';
  }

  function issueCard(it, text, ignored) {
    var meta = C.TYPE_META[it.type] || { label: '建议', cls: 'clarity' };
    var original = text.slice(it.start, it.end);
    var sugg = (it.suggestions || []).map(function (s, i) {
      var label = s === '' ? '删去' : clip(s, 52);
      return '<button type="button" class="sugg-btn" data-apply="' + esc(it.id) + '" data-sugg="' + i + '" title="点击用这条建议替换高亮处"' + (ignored ? ' disabled' : '') + '>' + esc(label) + '</button>';
    }).join('');
    return '' +
      '<div class="issue-card t-' + esc(meta.cls) + (ignored ? ' is-ignored' : '') + '" data-issue="' + esc(it.id) + '">' +
        '<div class="issue-head">' +
          '<span class="issue-badge">' + esc(meta.label) + '</span>' +
          '<span class="issue-title">' + esc(it.title) + '</span>' +
          '<span class="issue-src">' + (it.source === 'lt' ? '在线复核' : '本地规则') + '</span>' +
        '</div>' +
        '<div class="issue-quote"><span>原文</span><code>' + esc(clip(original, 90)) + '</code></div>' +
        '<p class="issue-msg">' + esc(it.msg) + '</p>' +
        (sugg ? '<div class="issue-sugg"><span class="sugg-label">建议</span>' + sugg + '</div>' : '') +
        '<div class="issue-actions">' +
          (ignored
            ? '<button type="button" class="btn btn-text btn-xs" data-unignore="' + esc(it.id) + '">恢复这一条</button>'
            : '<button type="button" class="btn btn-text btn-xs" data-ignore="' + esc(it.id) + '">忽略</button>') +
        '</div>' +
      '</div>';
  }

  function reportHtml(session, item) {
    var free = session.mode === 'free';
    var issues = session.issues || [];
    var ignored = session.ignored || {};
    var active = issues.filter(function (it) { return !ignored[it.id]; });
    var muted = issues.filter(function (it) { return ignored[it.id]; });
    var scores = C.computeScores(session.text, item, issues, session.targetStats, ignored, { free: free });
    var lt = session.lt || { status: 'skipped' };
    var c = item.coach || {};

    var engine;
    if (lt.status === 'pending') engine = '<span class="engine-badge is-pending">本地规则已出 · LanguageTool 在线复核中…</span>';
    else if (lt.status === 'ok') engine = '<span class="engine-badge is-ok" title="LanguageTool 开源语法检查接口">本地规则 + LanguageTool 复核</span>';
    else if (lt.status === 'failed') engine = '<span class="engine-badge is-warn" title="' + esc(lt.message || '') + '">本地规则 · 在线复核未连上（' + esc(lt.message || '网络不可用') + '）</span>';
    else if (lt.status === 'applied') engine = '<span class="engine-badge">本地规则 · 已采纳建议并重新检查</span>';
    else engine = '<span class="engine-badge">本地规则</span>';

    var usedT = session.targetStats.filter(function (t) { return t.count > 0; }).length;
    var totalT = session.targetStats.length;
    var headline = active.length
      ? '找到 ' + active.length + ' 处可以再打磨的地方'
      : '没有发现明显问题';
    if (free) headline += '；自由写作只批改语言本身。';
    else if (totalT) headline += '；目标表达用上 ' + usedT + ' / ' + totalT + ' 个。';

    var dial = '<div class="score-dial" style="--pct:' + scores.overall + '"><div class="score-num">' + scores.overall + '<span>分</span></div></div>';
    var meters = scores.dims.map(function (d) {
      return '<div class="meter m-' + d.key + '">' +
        '<div class="meter-head"><span>' + esc(d.label) + '</span><b>' + d.value + '</b></div>' +
        '<div class="meter-bar"><i style="width:' + d.value + '%"></i></div>' +
        '<div class="meter-hint">' + esc(d.hint) + '</div>' +
      '</div>';
    }).join('');

    var targetBlock = '';
    if (totalT && !free) {
      targetBlock = '<div class="report-block">' +
        '<div class="rb-title">目标表达对照</div>' +
        '<ul class="target-status">' +
        session.targetStats.map(function (ts) {
          var t = ts.target;
          if (ts.used) {
            return '<li class="used"><span class="ts-mark">✓</span><span class="ts-label">' + esc(t.label) + '</span><span class="ts-count">×' + ts.count + '</span><span class="ts-zh">' + esc(t.zh || '') + '</span></li>';
          }
          return '<li class="unused"><span class="ts-mark">＋</span><span class="ts-label">' + esc(t.label) + '</span><span class="ts-zh">' + esc(t.zh || '') + (t.example ? '<em> · 例：' + esc(t.example) + '</em>' : '') + '</span></li>';
        }).join('') +
        '</ul></div>';
    }

    var keywords = c.keywords || [];
    var hits = session.keywordHits || [];
    var keywordText;
    if (hits.length) {
      keywordText = '用到了：' + hits.map(function (k) { return '<span class="kw-hit">' + esc(k) + '</span>'; }).join('');
    } else if (keywords.length) {
      keywordText = '可融入：<span class="kw-suggest">' + esc(keywords.slice(0, 5).join('、')) + '</span>';
    } else {
      keywordText = '';
    }
    var keywordBlock = (keywordText && !free) ? '<div class="report-block"><div class="rb-title">原文核心词</div><p class="keyword-line">' + keywordText + '</p></div>' : '';

    var hl = session.text ? C.buildHighlight(session.text, active) : '';
    var highlightBlock = '<div class="report-block">' +
      '<div class="rb-title">批改对照</div>' +
      '<div class="hl-box' + (active.length ? '' : ' is-clean') + '">' + hl + '</div>' +
      '</div>';

    var activeCards = active.map(function (it) { return issueCard(it, session.text, false); }).join('');
    var mutedBlock = muted.length
      ? '<details class="ignored-wrap"><summary>已忽略的 ' + muted.length + ' 条</summary><div class="issue-list">' +
        muted.map(function (it) { return issueCard(it, session.text, true); }).join('') + '</div></details>'
      : '';
    var issuesBlock = '<div class="report-block">' +
      '<div class="rb-title">修改建议 <span class="rb-count">' + active.length + ' 条待处理</span></div>' +
      (active.length ? '<div class="issue-list">' + activeCards + '</div>'
        : '<div class="clean-box"><strong>没有需要修改的地方了。</strong></div>') +
      mutedBlock +
      '</div>';

    var note = '<p class="report-note">批改仅供练习参考。</p>';

    return '' +
      '<div class="report-head">' + engine + '</div>' +
      '<div class="score-row">' +
        dial +
        '<div class="score-side">' +
          '<div class="score-level">' + esc(scores.level) + ' · 参考分</div>' +
          '<p class="score-headline">' + esc(headline) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="meters">' + meters + '</div>' +
      targetBlock +
      keywordBlock +
      highlightBlock +
      issuesBlock +
      note;
  }

  function mount(root, item) {
    var panel = root.querySelector('#coachPanel');
    if (!panel) return;

    var ta = panel.querySelector('#coachText');
    var countEl = panel.querySelector('#coachCount');
    var saveEl = panel.querySelector('#coachSave');
    var submitBtn = panel.querySelector('#coachSubmit');
    var modelBtn = panel.querySelector('#coachModelBtn');
    var modelBox = panel.querySelector('#coachModel');
    var clearBtn = panel.querySelector('#coachClear');
    var reportEl = panel.querySelector('#coachReport');
    var staleEl = panel.querySelector('#coachStale');
    var taskEl = panel.querySelector('.coach-task');
    var targetsEl = panel.querySelector('.coach-targets');
    var freeNote = panel.querySelector('#coachFreeNote');
    var modeBtns = panel.querySelectorAll('[data-coach-mode]');
    var photoBtn = panel.querySelector('#coachPhotoBtn');
    var photoInput = panel.querySelector('#coachPhotoInput');
    var photoPanel = panel.querySelector('#coachPhotoPanel');
    var photoImg = panel.querySelector('#coachPhotoImg');
    var photoStatus = panel.querySelector('#coachPhotoStatus');
    var photoProgress = panel.querySelector('#coachPhotoProgress');
    var photoBar = panel.querySelector('#coachPhotoBar');
    var photoRotate = panel.querySelector('#coachPhotoRotate');
    var photoRetry = panel.querySelector('#coachPhotoRetry');
    var photoRemove = panel.querySelector('#coachPhotoRemove');
    var c = item.coach || {};
    var minW = c.minWords || 90, maxW = c.maxWords || 150;

    var state = {
      text: '',
      issues: [],
      ignored: {},
      lt: { status: 'skipped' },
      targetStats: [],
      keywordHits: [],
      token: 0,
      reviewing: false,
      mode: 'prompt'
    };
    var photo = {
      url: '',
      img: null,
      rotation: 0,
      name: '',
      token: 0,
      busy: false,
      lastOcr: ''
    };
    var saveTimer = null;

    function hhmm() {
      var d = new Date();
      return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }

    function setSaveState(msg) { if (saveEl) saveEl.textContent = msg; }

    function saveNow() {
      var text = ta.value;
      if (!text.trim()) {
        M.deleteDraft(item.id);
        setSaveState('自动保存到本机');
        return;
      }
      M.saveDraft(item.id, text);
      setSaveState('已自动保存 ' + hhmm());
    }

    function refreshStale() {
      var stale = !!state.text && ta.value !== state.text;
      if (staleEl) staleEl.hidden = !stale;
      reportEl.classList.toggle('is-stale', stale);
    }

    function countLabel() {
      var wc = M.wordCount(ta.value);
      if (state.mode === 'free') return wc + ' 词 · 自由写作';
      return wc + ' 词 · 建议 ' + minW + '–' + maxW + ' 词';
    }

    function applyMode(mode, silent) {
      mode = mode === 'free' ? 'free' : 'prompt';
      var changed = state.mode !== mode;
      state.mode = mode;
      var free = mode === 'free';
      panel.classList.toggle('mode-free', free);
      if (taskEl) taskEl.hidden = free;
      if (targetsEl) targetsEl.hidden = free;
      if (freeNote) freeNote.hidden = !free;
      if (modelBtn) modelBtn.hidden = free;
      if (modelBox && free) {
        modelBox.hidden = true;
        if (modelBtn) {
          modelBtn.setAttribute('aria-expanded', 'false');
          modelBtn.textContent = '看参考范文';
        }
      }
      for (var i = 0; i < modeBtns.length; i++) {
        var on = modeBtns[i].getAttribute('data-coach-mode') === mode;
        modeBtns[i].classList.toggle('is-active', on);
        modeBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      ta.placeholder = free
        ? '自由写作：写下你想写的任何英文段落…也可以上传纸上手写的照片，识别后直接修改再批改。'
        : '用英文写下你的段落…';
      if (countEl) countEl.textContent = countLabel();
      if (changed && state.text) renderReport();
      else if (changed) refreshStale();
      if (changed && !silent) M.showToast(free ? '已切换到自由写作：不要求按题目写' : '已切换到按题目仿写');
    }

    function updateLive() {
      var text = ta.value;
      if (countEl) countEl.textContent = countLabel();
      var ts = C.targetStats(text, c);
      var chips = panel.querySelectorAll('.target-chip');
      for (var i = 0; i < chips.length; i++) {
        var key = chips[i].getAttribute('data-target-key');
        var hit = null;
        for (var j = 0; j < ts.length; j++) if (ts[j].key === key) { hit = ts[j]; break; }
        var on = !!(hit && hit.count > 0);
        chips[i].classList.toggle('used', on);
        var cnt = chips[i].querySelector('.tc-count');
        if (cnt) cnt.textContent = on ? ' ×' + hit.count : '';
      }
    }

    function setPhotoStatus(text, cls) {
      if (!photoStatus) return;
      photoStatus.textContent = text || '';
      photoStatus.className = 'photo-status' + (cls ? ' is-' + cls : '');
    }

    function setPhotoProgress(pct, visible) {
      if (!photoProgress) return;
      photoProgress.hidden = !visible;
      if (photoBar) photoBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    }

    function clearPhoto() {
      if (photo.url) {
        try { URL.revokeObjectURL(photo.url); } catch (e) { /* ignore */ }
      }
      photo.url = '';
      photo.img = null;
      photo.rotation = 0;
      photo.name = '';
      photo.lastOcr = '';
      photo.busy = false;
      if (photoImg) photoImg.removeAttribute('src');
      if (photoPanel) photoPanel.hidden = true;
      setPhotoProgress(0, false);
      setPhotoStatus('');
      if (photoInput) photoInput.value = '';
    }

    function buildPhotoCanvas(maxDim, enhance) {
      var img = photo.img;
      if (!img) return null;
      var rot = ((photo.rotation % 360) + 360) % 360;
      var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw || !ih) return null;
      var swap = rot % 180 !== 0;
      var ow = swap ? ih : iw, oh = swap ? iw : ih;
      var scale = Math.min(1, maxDim / Math.max(ow, oh));
      var cw = Math.max(1, Math.round(ow * scale)), ch = Math.max(1, Math.round(oh * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(rot * Math.PI / 180);
      ctx.drawImage(img, -iw * scale / 2, -ih * scale / 2, iw * scale, ih * scale);
      if (enhance && M.ocr && M.ocr.enhanceCanvas) M.ocr.enhanceCanvas(canvas);
      return canvas;
    }

    function refreshPhotoPreview() {
      var canvas = buildPhotoCanvas(1000, false);
      if (!canvas || !photoImg) return;
      try { photoImg.src = canvas.toDataURL('image/jpeg', 0.86); } catch (e) { /* ignore */ }
    }

    function ocrStage(m) {
      var st = m.status || '';
      var p = Math.max(0, Math.min(1, Number(m.progress) || 0));
      if (st === 'loading tesseract core') return ['准备本地识别引擎…', 3 + p * 12];
      if (st === 'initializing tesseract' || st === 'initialized tesseract') return ['初始化识别引擎…', 16 + p * 4];
      if (st === 'loading language traineddata') return ['加载英文识别模型…', 20 + p * 25];
      if (st === 'recognizing text') return ['正在识别文字 ' + Math.round(p * 100) + '%', 45 + p * 55];
      return ['正在处理照片…', 5];
    }

    function insertOcrText(clean) {
      var cur = ta.value;
      var last = photo.lastOcr || '';
      var next;
      if (!cur.trim()) {
        next = clean;
      } else {
        var idx = last ? cur.lastIndexOf(last) : -1;
        if (idx >= 0) {
          next = cur.slice(0, idx) + clean + cur.slice(idx + last.length);
        } else if (window.confirm('输入框里已有文字。用识别结果替换现有内容吗？\n点“取消”会把识别结果追加到末尾。')) {
          next = clean;
        } else {
          next = cur.replace(/\s+$/, '') + '\n\n' + clean;
        }
      }
      if (next === cur) return;
      ta.value = next;
      photo.lastOcr = clean;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      saveNow();
      updateLive();
      refreshStale();
    }

    function runOcr() {
      if (!photo.img || !M.ocr) {
        setPhotoStatus('当前环境不支持本地识别，可以直接在输入框里手动输入。', 'warn');
        return;
      }
      if (photo.busy && M.ocr.cancel) M.ocr.cancel();
      var token = ++photo.token;
      photo.busy = true;
      applyMode('free', true);
      var ocrCanvas = buildPhotoCanvas(1800, true);
      if (!ocrCanvas) {
        photo.busy = false;
        setPhotoStatus('照片无法读取，请换一张 JPG / PNG 格式的照片。', 'warn');
        return;
      }
      setPhotoStatus('正在准备识别照片里的英文…', 'busy');
      setPhotoProgress(3, true);
      M.ocr.recognize(ocrCanvas, function (m) {
        if (token !== photo.token) return;
        var info = ocrStage(m);
        setPhotoStatus(info[0], 'busy');
        setPhotoProgress(info[1], true);
      }).then(function (res) {
        if (token !== photo.token) return;
        photo.busy = false;
        setPhotoProgress(100, false);
        var text = (res && res.text) || '';
        if (!text.trim()) {
          setPhotoStatus('没有识别出英文。请换一张更清晰、光线均匀、正对纸面的照片，或直接手动输入。', 'warn');
          M.showToast('没识别出文字，可以换张照片或直接输入', 'warn');
          return;
        }
        insertOcrText(text);
        setPhotoStatus('已识别 ' + M.wordCount(text) + ' 词。请对照照片核对、修改下面的文字，再点“提交批改”。', 'ok');
        M.showToast('已识别成英文，并切换到自由写作');
      }).catch(function (err) {
        if (token !== photo.token) return;
        photo.busy = false;
        setPhotoProgress(0, false);
        var msg = String((err && err.message) || '');
        if (/取消/.test(msg)) return;
        setPhotoStatus('识别失败：' + (msg || '识别服务不可用') + '。可点“重新识别”，或直接手动输入。', 'warn');
        M.showToast('照片识别失败，可直接手动输入', 'warn');
      });
    }

    function handlePhotoFile(file) {
      if (!file) return;
      if (!/^image\//.test(file.type || '')) {
        M.showToast('请选择一张图片文件', 'warn');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        M.showToast('照片太大了，请选择 15MB 以内的图片', 'warn');
        return;
      }
      if (photo.busy && M.ocr && M.ocr.cancel) M.ocr.cancel();
      photo.token++;
      clearPhoto();
      var url = URL.createObjectURL(file);
      photo.url = url;
      photo.name = file.name || 'photo';
      var img = new Image();
      img.onload = function () {
        if (photo.url !== url) return;
        photo.img = img;
        photo.rotation = 0;
        if (photoPanel) photoPanel.hidden = false;
        refreshPhotoPreview();
        runOcr();
      };
      img.onerror = function () {
        if (photo.url !== url) return;
        clearPhoto();
        M.showToast('图片无法读取，请换一张 JPG / PNG 格式的照片', 'warn');
      };
      img.src = url;
    }

    function setBusy(busy) {
      state.reviewing = busy;
      submitBtn.disabled = busy;
      submitBtn.textContent = busy ? '批改中…' : (state.text ? '重新批改' : '提交批改');
      panel.classList.toggle('is-reviewing', busy);
    }

    function renderReport() {
      if (!state.text) {
        reportEl.innerHTML = '';
        submitBtn.textContent = '提交批改';
        refreshStale();
        return;
      }
      reportEl.innerHTML = reportHtml(state, item);
      submitBtn.textContent = state.reviewing ? '批改中…' : '重新批改';
      refreshStale();
    }

    function finishReview(token) {
      if (token !== state.token) return;
      setBusy(false);
      renderReport();
      try { reportEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* ignore */ }
    }

    function ltErrText(err) {
      var m = String((err && err.message) || err || '');
      if (/abort|timeout|超时/i.test(m)) return '请求超时';
      if (/429/.test(m)) return '接口限流 429';
      if (/HTTP\s*\d+/.test(m)) return '接口暂时不可用';
      if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return '当前网络无法访问在线接口';
      return '网络不可用';
    }

    function submit() {
      var text = ta.value;
      if (!text.trim()) {
        M.showToast('先写几句再提交吧', 'warn');
        ta.focus();
        return;
      }
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      saveNow();
      var token = ++state.token;
      state.text = text;
      state.ignored = {};
      state.targetStats = C.targetStats(text, c);
      state.keywordHits = C.keywordHits(text, c.keywords || []);
      var localIssues = C.analyzeLocal(text, item);
      state.issues = C.assignIds(localIssues);
      state.lt = { status: 'pending' };
      setBusy(true);
      renderReport();

      C.ltCheck(text).then(function (matches) {
        if (token !== state.token) return;
        var ltIssues = C.mapLT(matches, text);
        state.issues = C.combineIssues(localIssues, ltIssues);
        state.lt = { status: 'ok', count: ltIssues.length };
        finishReview(token);
      }).catch(function (err) {
        if (token !== state.token) return;
        state.lt = { status: 'failed', message: ltErrText(err) };
        finishReview(token);
      });
    }

    function applySuggestion(issueId, suggIdx) {
      if (state.reviewing) return;
      if (ta.value !== state.text) {
        M.showToast('草稿已修改，请先重新提交批改再采纳建议', 'warn');
        return;
      }
      var issue = null;
      for (var i = 0; i < state.issues.length; i++) if (state.issues[i].id === issueId) { issue = state.issues[i]; break; }
      if (!issue) return;
      var suggestion = (issue.suggestions || [])[suggIdx];
      if (suggestion == null) return;
      var old = ta.value;
      var next = old.slice(0, issue.start) + suggestion + old.slice(issue.end);
      if (suggestion === '') {
        next = next.replace(/[ \t]{2,}/g, ' ');
        next = next.replace(/ +([,.!?;:])/g, '$1');
      }
      if (next === old) return;
      ta.value = next;
      state.token++;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      saveNow();
      state.text = next;
      state.ignored = {};
      state.targetStats = C.targetStats(next, c);
      state.keywordHits = C.keywordHits(next, c.keywords || []);
      state.issues = C.assignIds(C.analyzeLocal(next, item));
      state.lt = { status: 'applied' };
      setBusy(false);
      renderReport();
      updateLive();
      M.showToast('已采纳建议');
    }

    function toggleIgnore(issueId, ignore) {
      if (state.reviewing) return;
      state.ignored[issueId] = !!ignore;
      renderReport();
    }

    ta.addEventListener('input', function () {
      updateLive();
      refreshStale();
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { saveTimer = null; saveNow(); }, 450);
    });

    for (var mi = 0; mi < modeBtns.length; mi++) {
      modeBtns[mi].addEventListener('click', function () {
        var mode = this.getAttribute('data-coach-mode');
        if (state.mode === mode) return;
        applyMode(mode);
      });
    }

    if (photoBtn && photoInput) {
      photoBtn.addEventListener('click', function () { photoInput.click(); });
      photoInput.addEventListener('change', function () {
        var f = photoInput.files && photoInput.files[0];
        if (f) handlePhotoFile(f);
        photoInput.value = '';
      });
    }
    if (photoRotate) photoRotate.addEventListener('click', function () {
      if (!photo.img) return;
      photo.rotation = (photo.rotation + 90) % 360;
      refreshPhotoPreview();
      runOcr();
    });
    if (photoRetry) photoRetry.addEventListener('click', function () { runOcr(); });
    if (photoRemove) photoRemove.addEventListener('click', function () {
      if (!photo.img && !photo.url) return;
      if (M.ocr && M.ocr.cancel) M.ocr.cancel();
      photo.token++;
      clearPhoto();
      M.showToast('已移除照片，输入框里的文字已保留');
    });

    submitBtn.addEventListener('click', submit);

    modelBtn.addEventListener('click', function () {
      var show = modelBox.hidden;
      modelBox.hidden = !show;
      modelBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
      modelBtn.textContent = show ? '收起参考范文' : '看参考范文';
    });

    clearBtn.addEventListener('click', function () {
      if (!ta.value) { M.showToast('草稿本来就是空的'); return; }
      if (!window.confirm('确定清空这篇仿写草稿吗？此操作无法撤销。')) return;
      state.token++;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      ta.value = '';
      state.text = '';
      state.issues = [];
      state.ignored = {};
      state.lt = { status: 'skipped' };
      state.targetStats = [];
      state.keywordHits = [];
      photo.lastOcr = '';
      M.deleteDraft(item.id);
      setSaveState('自动保存到本机');
      setBusy(false);
      updateLive();
      renderReport();
      refreshStale();
      ta.focus();
      M.showToast('草稿已清空');
    });

    reportEl.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var apply = t.closest('[data-apply]');
      if (apply) {
        applySuggestion(apply.getAttribute('data-apply'), parseInt(apply.getAttribute('data-sugg'), 10));
        return;
      }
      var ig = t.closest('[data-ignore]');
      if (ig) { toggleIgnore(ig.getAttribute('data-ignore'), true); return; }
      var un = t.closest('[data-unignore]');
      if (un) { toggleIgnore(un.getAttribute('data-unignore'), false); return; }
      var mark = t.closest('.issue-mark');
      if (mark) {
        var card = reportEl.querySelector('.issue-card[data-issue="' + mark.getAttribute('data-issue-id') + '"]');
        if (card) {
          try { card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e2) { /* ignore */ }
          card.classList.add('flash');
          setTimeout(function () { card.classList.remove('flash'); }, 1400);
        }
      }
    });

    /* 移动端抽屉 */
    function openDrawer() {
      document.body.classList.add('drawer-open');
      setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); } }, 220);
    }
    function closeDrawer() { document.body.classList.remove('drawer-open'); }
    var openBtns = root.querySelectorAll('[data-coach-open]');
    for (var oi = 0; oi < openBtns.length; oi++) openBtns[oi].addEventListener('click', openDrawer);
    var closeBtns = root.querySelectorAll('[data-coach-close]');
    for (var ci = 0; ci < closeBtns.length; ci++) closeBtns[ci].addEventListener('click', closeDrawer);
    var escHandler = function () { closeDrawer(); };
    M.onEscape = escHandler;

    M.registerCleanup(function () {
      state.token++;
      photo.token++;
      if (M.ocr && M.ocr.cancel) M.ocr.cancel();
      if (photo.url) {
        try { URL.revokeObjectURL(photo.url); } catch (e) { /* ignore */ }
        photo.url = '';
      }
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; saveNow(); }
      document.body.classList.remove('drawer-open');
      if (M.onEscape === escHandler) M.onEscape = null;
    });

    /* 恢复草稿 */
    var drafts = M.getDrafts();
    if (drafts[item.id] && drafts[item.id].text) {
      ta.value = drafts[item.id].text;
      var stamp = drafts[item.id].updatedAt ? new Date(drafts[item.id].updatedAt) : null;
      var label = '已恢复草稿';
      if (stamp && !isNaN(stamp.getTime())) label += ' ' + ('0' + stamp.getHours()).slice(-2) + ':' + ('0' + stamp.getMinutes()).slice(-2);
      setSaveState(label);
    }
    applyMode('prompt', true);
    updateLive();
    refreshStale();
  }

  C.html = panelHtml;
  C.mount = mount;
  C.reportHtml = reportHtml;
})();
