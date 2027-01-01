/* 页边 · Margin — 写作批改核心：本地规则 + LanguageTool + 评分 */
(function () {
  'use strict';

  var M = window.MarginApp;
  if (!M) return;

  var TYPE_META = {
    grammar: { label: '语法', cls: 'grammar' },
    spelling: { label: '拼写', cls: 'spelling' },
    idiom: { label: '地道表达', cls: 'idiom' },
    punctuation: { label: '标点格式', cls: 'punctuation' },
    style: { label: '表达升级', cls: 'style' },
    clarity: { label: '清晰度', cls: 'clarity' }
  };

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function makeIssue(start, end, type, title, msg, suggestions, severity, source) {
    return {
      start: start, end: end, type: type, title: title, msg: msg,
      suggestions: (suggestions || []).slice(0, 4), severity: severity || 2, source: source || 'local'
    };
  }

  function addRegex(list, text, re, opts) {
    if (!re.global) re = new RegExp(re.source, re.flags + 'g');
    re.lastIndex = 0;
    var m, guard = 0;
    while ((m = re.exec(text)) !== null && guard++ < 4000) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      var g = opts.group || 0;
      var val = m[g] != null ? m[g] : m[0];
      if (!val) continue;
      var idx = g === 0 ? 0 : m[0].indexOf(val);
      if (idx < 0) idx = 0;
      var start = m.index + idx, end = start + val.length;
      var before = text.slice(Math.max(0, start - 40), start);
      var after = text.slice(end, end + 20);
      if (opts.when && !opts.when(m, before, after)) continue;
      var sugg = typeof opts.suggest === 'function' ? opts.suggest(m, val) : (opts.suggest || []);
      sugg = (sugg || []).filter(function (s) { return s != null && s !== val; });
      var msg = typeof opts.msg === 'function' ? opts.msg(m, val) : opts.msg;
      list.push(makeIssue(start, end, opts.type, opts.title, msg, sugg, opts.severity || 2, 'local'));
    }
  }

  function dedupeIssues(list) {
    var sorted = list.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      var la = a.end - a.start, lb = b.end - b.start;
      if (la !== lb) return lb - la;
      return (b.severity || 2) - (a.severity || 2);
    });
    var kept = [], lastEnd = -1;
    sorted.forEach(function (it) {
      if (it.start < lastEnd) return;
      kept.push(it);
      lastEnd = Math.max(lastEnd, it.end);
    });
    kept.sort(function (a, b) { return a.start - b.start; });
    return kept;
  }

  /* ---------- a / an ---------- */
  var AN_EXCEPTIONS = /^(unit|units|unite|united|unity|unique|uniform|union|universe|universal|university|unilateral|use|used|useful|useless|user|users|usual|usually|utility|europe|european|euro|one|once|ubiquitous|ukulele|u-turn)/;
  var AN_SILENT_H = /^(hour|hours|honest|honor|honour|heir|herb)/;

  function needsAn(word) {
    var w = String(word || '').toLowerCase();
    if (AN_SILENT_H.test(w)) return true;
    if (AN_EXCEPTIONS.test(w)) return false;
    return /^[aeiou]/.test(w);
  }

  /* ---------- 主谓一致 ---------- */
  function addS(v) {
    var l = v.toLowerCase();
    if (l === 'have') return 'has';
    if (l === 'be') return 'is';
    if (l === 'do') return 'does';
    if (l === 'go') return 'goes';
    if (/(s|x|z|ch|sh|o)$/.test(l)) return v + 'es';
    if (/[^aeiou]y$/.test(l)) return v.slice(0, -1) + 'ies';
    return v + 's';
  }

  function pluralFixVerb(subj, verb) {
    var s = String(subj || '').toLowerCase(), v = String(verb || '').toLowerCase();
    if (v === 'is') return s === 'i' ? 'am' : 'are';
    if (v === 'was') return s === 'i' ? 'was' : 'were';
    if (v === 'has') return 'have';
    if (v === 'does') return 'do';
    if (/ies$/.test(v)) return v.slice(0, -3) + 'y';
    if (/(ses|xes|zes|ches|shes|oes)$/.test(v)) return v.slice(0, -2);
    if (/s$/.test(v) && !/ss$/.test(v)) return v.slice(0, -1);
    return v;
  }

  var AUX_BEFORE = /(?:\b(?:did|does|do|will|would|can|could|may|might|shall|should|must|let|lets|make|makes|made|help|helps|helped|see|saw|seen|hear|heard|watch|watched|had|have|has|to)\s+)$/i;

  var BASE_VERBS = 'go|come|have|do|make|take|like|want|need|say|know|think|play|work|live|look|get|give|watch|study|teach|walk|eat|write|read|speak|begin|bring|buy|catch|choose|drive|feel|find|forget|keep|leave|lose|meet|run|see|send|sit|sleep|spend|stand|swim|tell|wake|wear|win|enjoy|try|help|call|use|love|hope|seem|become|grow|show|mean|move|turn|start|stop|open|close|listen|wait|ask|answer|believe|remember|understand|prefer|decide|finish|practice|practise|improve|change|create|share|join|visit|travel|arrive|return|happen|appear|sound|cost|pay|put|cut|hit|hold|build|draw|drink|fall|fly|sing|ride|climb|jump|smile|cry|agree|disagree';

  var THIRD_FORMS = 'is|was|has|does|goes|likes|wants|needs|knows|thinks|makes|takes|comes|plays|works|lives|looks|gets|gives|watches|studies|teaches|walks|eats|writes|reads|speaks|enjoys|tries|helps|calls|uses|loves|hopes|seems|becomes|grows|shows|means|moves|turns|starts|stops|opens|closes|listens|waits|asks|answers|believes|remembers|understands|prefers|decides|finishes|improves|changes|creates|shares|joins|visits|travels|arrives|returns|happens|appears|sounds|costs|pays|puts|holds|builds|draws|drinks|falls|flies|sings|rides|climbs|jumps|smiles|cries|agrees|disagrees';

  var ED_EXCEPTIONS = /^(need|feed|seed|breed|speed|proceed|succeed|indeed|red|bed|shed|wed|embed|hundred|sacred|wicked|naked|kindred|tired|interested|excited|surprised|bored|worried|married|scared|amazed|confused|frightened|pleased|satisfied|ashamed|determined|experienced|talented|detailed|limited|unexpected|exhausted)/i;

  function baseFromEd(w) {
    var l = w.toLowerCase();
    if (/ied$/.test(l) && l.length > 4) return w.slice(0, -3) + 'y';
    if (/(pped|tted|nned|gged|mmed|rred|lled|dded|bbed|kked)$/.test(l)) return w.slice(0, -3);
    if (/ed$/.test(l)) return w.slice(0, -2);
    return w;
  }

  var TYPO = {
    teh: 'the', adn: 'and', becuase: 'because', beacuse: 'because', becasue: 'because',
    recieve: 'receive', recieved: 'received', seperate: 'separate', definately: 'definitely',
    enviroment: 'environment', goverment: 'government', tommorow: 'tomorrow', untill: 'until',
    wich: 'which', freind: 'friend', succesful: 'successful', sucessful: 'successful',
    thier: 'their', alot: 'a lot', neccessary: 'necessary', accomodate: 'accommodate',
    occured: 'occurred', begining: 'beginning', writting: 'writing', grammer: 'grammar',
    studing: 'studying', intresting: 'interesting', wierd: 'weird', truely: 'truly',
    arguement: 'argument', independant: 'independent'
  };

  var UNCOUNT_MAP = {
    informations: 'information', advices: 'advice', knowledges: 'knowledge',
    equipments: 'equipment', furnitures: 'furniture', homeworks: 'homework',
    softwares: 'software', luggages: 'luggage', sceneries: 'scenery',
    moneys: 'money', breads: 'bread'
  };

  var ZH_PUNCT_MAP = { '，': ',', '。': '.', '；': ';', '：': ':', '！': '!', '？': '?', '（': '(', '）': ')', '、': ', ' };

  var IDIOM_RULES = [
    {
      re: /\blearn(?:s|ed|ing)?\s+(?:a\s+lot\s+of\s+|much\s+|some\s+|more\s+)?knowledge\b/gi,
      title: '搭配', severity: 3,
      msg: '“学习知识”不能说 learn knowledge；地道说法是 acquire / gain knowledge，或直接用 learn a lot。',
      suggest: function () { return ['acquire knowledge', 'gain knowledge', 'learn a lot']; }
    },
    {
      re: /\b(open|close)\s+(the\s+)?(light|lights|tv|television|computer|air conditioner|air-conditioner|ac|tap|water)\b/gi,
      title: '搭配', severity: 3,
      msg: function (m) { return '开/关灯、电视、水龙头等用 turn on/off 或 switch on/off，不用 open/close。'; },
      suggest: function (m) {
        var onoff = /^open/i.test(m[1]) ? 'on' : 'off';
        var rest = (m[2] || '') + m[3];
        var cap = /^O/.test(m[1]);
        return [(cap ? 'Turn' : 'turn') + ' ' + onoff + ' ' + rest, (cap ? 'Switch' : 'switch') + ' ' + onoff + ' ' + rest];
      }
    },
    { re: /\b(discuss|discusses|discussed|discussing)\s+about\b/gi, title: '搭配', severity: 3, msg: 'discuss 是及物动词，后面直接接宾语，不加 about。', suggest: function (m) { return [m[1]]; } },
    { re: /\b(emphasi[sz]e[sd]?|emphasi[sz]ing)\s+on\b/gi, title: '搭配', severity: 3, msg: 'emphasize 是及物动词，后面直接接宾语，不加 on。', suggest: function (m) { return [m[1]]; } },
    { re: /\baccording\s+to\s+my\s+(?:opinion|view)\b/gi, title: '搭配', severity: 2, msg: 'according to 用于引用他人或资料；表达“我认为”用 in my opinion 或 from my point of view。', suggest: function () { return ['in my opinion', 'from my point of view']; } },
    { re: /\bin\s+nowadays\b/gi, title: '搭配', severity: 2, msg: 'nowadays 本身是副词，前面不加 in。', suggest: function () { return ['nowadays']; } },
    { re: /\bpay\s+attention\s+on\b/gi, title: '搭配', severity: 3, msg: '固定搭配是 pay attention to sth，不是 on。', suggest: function () { return ['pay attention to']; } },
    { re: /\bmake\s+a\s+progress\b/gi, title: '不可数名词', severity: 3, msg: 'progress 不可数，不说 a progress；应为 make progress。', suggest: function () { return ['make progress']; } },
    {
      re: /\b(informations|advices|knowledges|equipments|furnitures|homeworks|softwares|luggages|sceneries|moneys|breads)\b/gi,
      title: '不可数名词', severity: 2,
      msg: function (m) { return '“' + m[1] + '” 通常不可数，没有复数形式。要计数可用 a piece of …，或改用可数近义词。'; },
      suggest: function (m) { return [UNCOUNT_MAP[m[1].toLowerCase()] || m[1]]; }
    },
    { re: /\b(researches)\b/gi, title: '不可数名词', severity: 2, msg: '表示“研究”时 research 通常不可数：do research / a piece of research。', suggest: function () { return ['research']; } },
    { re: /\b(return|returns|returned|returning)\s+back\b/gi, title: '语义重复', severity: 2, msg: 'return 本身就有“回来 / 归还”的意思，通常不再加 back。', suggest: function (m) { return [m[1]]; } },
    { re: /\b(repeat|repeats|repeated|repeating)\s+(it\s+)?again\b/gi, title: '语义重复', severity: 2, msg: 'repeat 已含“再一次”，通常不再加 again。', suggest: function (m) { return [m[1] + (m[2] ? ' it' : '')]; } },
    { re: /\bmarry\s+with\b/gi, title: '搭配', severity: 3, msg: '“和某人结婚”用 marry sb 或 get married to sb，不用 marry with。', suggest: function () { return ['marry', 'get married to']; } },
    { re: /\b(reach|reaches|reached|reaching)\s+to\b/gi, title: '搭配', severity: 2, msg: 'reach 表示“到达”时是及物动词，后面直接接地点，不加 to。', suggest: function (m) { return [m[1]]; } },
    { re: /\bmore\s+(better|easier|faster|cheaper|bigger|smaller|happier|taller|worse|higher|lower|greater|older|younger|stronger)\b/gi, title: '双重比较级', severity: 3, msg: '比较级前不能再加 more；better / easier 等本身已是比较级。', suggest: function (m) { return [m[1]]; } },
    { re: /\b([Tt]he\s+reason\s+(?:is|was))\s+because\b/g, title: '句式', severity: 2, msg: 'reason is because 语义重复；规范写法是 The reason is that …。', suggest: function (m) { return [m[1] + ' that']; } },
    { re: /\bdespite\s+of\b/gi, title: '搭配', severity: 3, msg: 'despite 后直接接名词，不加 of；或者改用 in spite of。', suggest: function () { return ['despite', 'in spite of']; } },
    { re: /\bin\s+the\s+other\s+hand\b/gi, title: '搭配', severity: 2, msg: '固定搭配是 on the other hand（另一方面）。', suggest: function () { return ['on the other hand']; } },
    { re: /\b(have|has|had)\s+ability\s+to\b/gi, title: '搭配', severity: 2, msg: 'ability 前需要冠词：have the ability to do sth；更简洁的是 be able to do sth。', suggest: function (m) { return [m[1] + ' the ability to']; } },
    { re: /\b(suggest|suggests|suggested)\s+(me|him|her|us|them|you)\s+to\s+([a-z]+)\b/gi, title: '句式', severity: 3, msg: 'suggest 不接“宾语 + to do”；用 suggest that sb (should) do sth 或 suggest doing sth。', suggest: function (m) { var subj = { me: 'I', him: 'he', her: 'she', us: 'we', them: 'they', you: 'you' }[m[2].toLowerCase()] || m[2]; return [m[1] + ' that ' + subj + ' ' + m[3]]; } },
    { re: /\b(am|is|are|was|were)\s+(agree|disagree)\b/gi, title: '动词误用', severity: 3, msg: 'agree 是动词，前面不能加 be 动词：I agree / I don’t agree。', suggest: function (m) { return [m[2]]; } },
    { re: /\bI\s+am\s+not\s+agree\b/g, title: '动词误用', severity: 3, msg: 'agree 是动词，否定要用 do not：I do not agree。', suggest: function () { return ['I do not agree']; } },
    {
      re: /\b(price|prices)\s+(is|was|are|were)\s+(very\s+|quite\s+|too\s+|so\s+)?(expensive|cheap)\b/gi,
      title: '搭配', severity: 2,
      msg: '价格用 high / low 修饰；expensive / cheap 修饰商品本身（The phone is expensive）。',
      suggest: function (m) { return [m[1] + ' ' + m[2] + ' ' + (m[3] || '') + (m[4].toLowerCase() === 'expensive' ? 'high' : 'low')]; }
    },
    {
      re: /\b(amount)\s+of\s+(people|students|persons|users|readers|books|apples|friends|cars|cities|countries|things|items|ways|words|songs|films|movies|teachers|children|workers)\b/gi,
      title: '可数 / 不可数', severity: 2,
      msg: 'amount of 修饰不可数名词；可数名词复数前用 number of。',
      suggest: function (m) { return ['number of ' + m[2]]; }
    },
    {
      re: /\b(number)\s+of\s+(money|water|information|time|homework|traffic|food|equipment|furniture|advice|knowledge|progress)\b/gi,
      title: '可数 / 不可数', severity: 2,
      msg: 'number of 修饰可数名词；不可数名词前用 amount of。',
      suggest: function (m) { return ['amount of ' + m[2]]; }
    },
    {
      re: /\bthere\s+(?:are|is)\s+(many\s+people|some\s+people|a\s+lot\s+of\s+people|many\s+students|some\s+students|many\s+young\s+people)\s+(think|believe|say|agree|feel|want|like)\b/gi,
      title: '句式', severity: 3,
      msg: 'there be 句型中不能直接再跟动词构成主谓：去掉 there are/is，直接说 Many people think …。',
      suggest: function (m) { return [m[1] + ' ' + m[2]]; }
    },
    {
      re: /\b(look(?:ing)?\s+forward\s+to)\s+(hear|see|meet|receive|visit|go|work|get|travel|try)\b/gi,
      title: '搭配', severity: 2,
      msg: 'look forward to 中的 to 是介词，后面接名词或动名词（-ing）。',
      suggest: function (m) {
        var g = { hear: 'hearing', see: 'seeing', meet: 'meeting', receive: 'receiving', visit: 'visiting', go: 'going', work: 'working', get: 'getting', travel: 'travelling', try: 'trying' };
        return [m[1] + ' ' + (g[m[2].toLowerCase()] || (m[2] + 'ing'))];
      }
    }
  ];

  var STYLE_RULES = [
    { re: /\bvery\s+important\b/gi, msg: 'very important 比较平淡，可换成更精准的词。', suggest: ['crucial', 'vital', 'essential'] },
    { re: /\bvery\s+(big|large)\b/gi, msg: 'very big / large 可以用更具体的形容词。', suggest: ['enormous', 'vast', 'substantial'] },
    { re: /\bvery\s+(good|nice)\b/gi, msg: 'very good / nice 可以用更有层次的词。', suggest: ['excellent', 'remarkable', 'outstanding'] },
    { re: /\bvery\s+bad\b/gi, msg: 'very bad 可用更地道的形容词。', suggest: ['awful', 'dreadful', 'terrible'] },
    { re: /\bmore\s+and\s+more\b/gi, msg: 'more and more 可用 increasingly（接形容词）或 a growing number of（接可数名词复数）替换。', suggest: ['increasingly', 'a growing number of'] },
    { re: /\ba\s+lot\s+of\b/gi, msg: 'a lot of 偏口语，议论文中可换成更书面的表达。', suggest: ['plenty of', 'numerous', 'a wealth of'] },
    { re: /\bin\s+my\s+opinion\s*,?\s*I\s+(?:think|believe)\b/gi, msg: 'In my opinion 与 I think 表意重复，保留其一即可。', suggest: ['In my opinion,'] },
    { re: /\bwith\s+the\s+development\s+of\s+(?:modern\s+society|society)\b/gi, msg: '万能开头句已显陈旧，试试直接切入具体现象：As society changes, …', suggest: ['As society changes,'] },
    { re: /\bwith\s+the\s+development\s+of\s+(?:science\s+and\s+technology|technology)\b/gi, msg: '万能开头句已显陈旧，试试更具体的切入：As technology advances, …', suggest: ['As technology advances,'] }
  ];

  function analyzeLocal(text, item) {
    var issues = [];
    if (!text || !text.trim()) return issues;

    /* 拼写 */
    addRegex(issues, text, new RegExp('\\b(' + Object.keys(TYPO).join('|') + ')\\b', 'gi'), {
      type: 'spelling', title: '拼写错误', severity: 2,
      msg: function (m) { return '“' + m[1] + '” 拼写有误，正确拼写是 “' + TYPO[m[1].toLowerCase()] + '”。'; },
      suggest: function (m) { return [TYPO[m[1].toLowerCase()]]; }
    });

    /* 小写 i */
    addRegex(issues, text, /\bi\b(?!\.[a-z]\.)/g, {
      type: 'grammar', title: '大小写', severity: 2,
      msg: '英语中第一人称单数 I 无论放在哪里都要大写。', suggest: ['I']
    });

    /* 重复词 */
    addRegex(issues, text, /\b([A-Za-z]+)\s+\1\b/gi, {
      type: 'style', title: '重复用词', severity: 2,
      when: function (m) { return !/^(had|that)$/i.test(m[1]); },
      msg: function (m) { return '“' + m[1] + '” 连续出现了两次，可能多写了一次。'; },
      suggest: function (m) { return [m[1]]; }
    });

    /* 标点空格 */
    addRegex(issues, text, /[ \t]+([,.!?;:])/g, {
      type: 'punctuation', title: '标点前空格', severity: 1,
      msg: '英文标点应紧跟在单词后面，前面不留空格。', suggest: function (m) { return [m[1]]; }
    });
    addRegex(issues, text, /([,;!?])([A-Za-z])/g, {
      type: 'punctuation', title: '标点后缺空格', severity: 1,
      msg: '标点后应空一格再写下一个词。', suggest: function (m) { return [m[1] + ' ' + m[2]]; }
    });
    addRegex(issues, text, /[，。；：！？（） 、]/g, {
      type: 'punctuation', title: '中文标点', severity: 2,
      msg: '正文是英文，请改用英文半角标点（, . ; : ! ? ( )）。',
      when: function (m) { return ZH_PUNCT_MAP[m[0]] != null; },
      suggest: function (m) { return [ZH_PUNCT_MAP[m[0]]]; }
    });

    /* 句末标点 */
    var trimmedEnd = text.replace(/\s+$/, '');
    if (trimmedEnd && !/[.!?…"”'’)\]。！？]$/.test(trimmedEnd)) {
      var endM = trimmedEnd.match(/([A-Za-z0-9][A-Za-z0-9’'-]*)$/);
      if (endM) {
        var endStart = trimmedEnd.length - endM[1].length;
        issues.push(makeIssue(endStart, trimmedEnd.length, 'punctuation', '句末标点', '这段文字末尾缺少结束标点。陈述句请加句号，疑问句请加问号。', [endM[1] + '.'], 1, 'local'));
      }
    }

    /* a / an */
    addRegex(issues, text, /\b(a|an|A|An)\s+([A-Za-z][A-Za-z'-]*)/g, {
      type: 'grammar', title: '冠词 a / an', severity: 2,
      when: function (m) { if (/^[A-Z]{2,}$/.test(m[2])) return false; var need = needsAn(m[2]) ? 'an' : 'a'; return need !== m[1].toLowerCase(); },
      suggest: function (m) {
        var need = needsAn(m[2]) ? 'an' : 'a';
        if (m[1][0] === 'A') need = need.charAt(0).toUpperCase() + need.slice(1);
        return [need + ' ' + m[2]];
      },
      msg: function (m) {
        var need = needsAn(m[2]) ? 'an' : 'a';
        return '“' + m[1] + ' ' + m[2] + '” 的冠词用错了：后面的词以' + (need === 'an' ? '元音音素' : '辅音音素') + '开头，应用 “' + need + '”。';
      }
    });

    /* 第三人称单数 + 动词原形 */
    addRegex(issues, text, new RegExp('\\b(he|she|it)\\s+(' + BASE_VERBS + ')\\b', 'gi'), {
      type: 'grammar', title: '主谓一致', severity: 3,
      when: function (m, before) { return !AUX_BEFORE.test(before); },
      msg: function (m) { return '主语 ' + m[1] + ' 是第三人称单数，一般现在时动词要用 “' + addS(m[2]) + '”（或用 has / does / goes 等）。'; },
      suggest: function (m) {
        var fixed = addS(m[2]);
        if (/^[A-Z]/.test(m[2])) fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
        return [m[1] + ' ' + fixed];
      }
    });

    /* I / we / you / they + 第三人称或 be 动词错配 */
    addRegex(issues, text, new RegExp('\\b(I|we|you|they)\\s+(' + THIRD_FORMS + ')\\b', 'gi'), {
      type: 'grammar', title: '主谓一致', severity: 3,
      when: function (m) {
        var fixed = pluralFixVerb(m[1], m[2]);
        return fixed.toLowerCase() !== m[2].toLowerCase();
      },
      msg: function (m) {
        var fixed = pluralFixVerb(m[1], m[2]);
        return '主语 ' + m[1] + ' 与 “' + m[2] + '” 不匹配，应改为 “' + fixed + '”。';
      },
      suggest: function (m) {
        var fixed = pluralFixVerb(m[1], m[2]);
        if (/^[A-Z]/.test(m[2])) fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
        return [m[1] + ' ' + fixed];
      }
    });

    /* don't / doesn't */
    addRegex(issues, text, /\b(he|she|it)\s+(don['’]t)\b/gi, {
      type: 'grammar', title: '主谓一致', severity: 3,
      msg: 'he / she / it 后面用 doesn’t，不用 don’t。', suggest: function (m) { return [m[1] + ' doesn’t']; }
    });
    addRegex(issues, text, /\b(I|we|you|they)\s+(doesn['’]t)\b/gi, {
      type: 'grammar', title: '主谓一致', severity: 3,
      msg: 'I / we / you / they 后面用 don’t，不用 doesn’t。', suggest: function (m) { return [m[1] + ' don’t']; }
    });

    /* there be */
    addRegex(issues, text, /\bthere\s+(is|was)\s+(many|several|two|three|four|five|six|seven|eight|nine|ten|lots\s+of|a\s+lot\s+of|some\s+of\s+the)\b/gi, {
      type: 'grammar', title: '主谓一致', severity: 3,
      msg: 'there be 句型中，后面的主语是复数时，be 动词用 are / were。',
      suggest: function (m) { return [(m[1].toLowerCase() === 'is' ? 'are' : 'were') + ' ' + m[3]]; }
    });

    /* 情态动词 */
    addRegex(issues, text, /\b(can|could|may|might|must|should|would|will)\s+(to)\s+([a-z]+)\b/gi, {
      type: 'grammar', title: '情态动词', severity: 3,
      msg: '情态动词后直接接动词原形，不能加 to。',
      suggest: function (m) { return [m[1] + ' ' + m[3]]; }
    });
    addRegex(issues, text, /\b(can|could|will|would|should|may|might|must)\s+able\s+to\b/gi, {
      type: 'grammar', title: '情态动词', severity: 3,
      msg: 'can 与 be able to 不能叠用：要么用 can + 动词原形，要么用 be able to + 动词原形。',
      suggest: function (m) { return [m[1]]; }
    });
    addRegex(issues, text, /\b(can|could|may|might|must|should|would|will)\s+([a-z]{3,}ed)\b/gi, {
      type: 'grammar', title: '情态动词 + 过去式', severity: 2,
      when: function (m) {
        var l = m[2].toLowerCase();
        if (ED_EXCEPTIONS.test(l)) return false;
        if (TYPO[l]) return false;
        var base = baseFromEd(m[2]);
        return base.toLowerCase() !== l && base.length >= 2;
      },
      msg: function (m) { return '情态动词 ' + m[1] + ' 后面应接动词原形 “' + baseFromEd(m[2]) + '”，不用过去式。'; },
      suggest: function (m) { return [m[1] + ' ' + baseFromEd(m[2])]; }
    });

    /* very + 动词 */
    addRegex(issues, text, /\b(very)\s+(like|love|enjoy|want|hope|agree|appreciate|hate|miss|need|wish|prefer|thank)\b/gi, {
      type: 'idiom', title: '搭配', severity: 3,
      msg: 'very 不能直接修饰动词。可以改用 really / truly，或用 like … very much。',
      suggest: function (m) { return ['really ' + m[2], 'truly ' + m[2]]; }
    });

    /* although ... but & because ... so */
    addRegex(issues, text, /\b(?:Although|although|Though|though)\b[^.!?]*?\b(but)\b/g, {
      type: 'grammar', title: '连词重复', severity: 2, group: 1,
      msg: 'although / though 已经表示让步，主句不再用 but（可与 yet 连用）。', suggest: function () { return ['']; }
    });
    addRegex(issues, text, /\b(?:Because|because)\b[^.!?]*?,\s*(so)\b/g, {
      type: 'grammar', title: '连词重复', severity: 2, group: 1,
      msg: 'because 引导原因从句后，主句不再用 so；去掉 so 或改用 As a result。', suggest: function () { return ['']; }
    });

    /* 中式搭配 / 用法 */
    IDIOM_RULES.forEach(function (r) {
      addRegex(issues, text, r.re, { type: 'idiom', title: r.title, severity: r.severity || 2, msg: r.msg, suggest: r.suggest });
    });

    /* 表达升级 */
    STYLE_RULES.forEach(function (r) {
      addRegex(issues, text, r.re, { type: 'style', title: '升级表达', severity: 1, msg: r.msg, suggest: r.suggest });
    });

    issues = dedupeIssues(issues);

    /* 长句（后加，不参与重叠去重） */
    var reS = /[^.!?]+[.!?]*/g, sm;
    while ((sm = reS.exec(text)) !== null) {
      var seg = sm[0];
      var body = seg.trim();
      if (!body) continue;
      var wc = M.wordCount(body);
      if (wc > 36) {
        var idx = seg.indexOf(body);
        var sStart = sm.index + (idx >= 0 ? idx : 0);
        issues.push(makeIssue(sStart, sStart + body.length, 'clarity', '长句', '这句话有 ' + wc + ' 个词，读起来容易喘不过气。可以在转折处拆成两句，或用分号、冒号组织层次。', [], wc > 48 ? 2 : 1, 'local'));
      }
    }
    return issues;
  }

  /* ---------- LanguageTool ---------- */
  function ltCheck(text) {
    var body = 'text=' + encodeURIComponent(text) + '&language=en-US';
    return M.fetchWithTimeout('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Accept': 'application/json' },
      body: body
    }, 9000).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (data) {
      return Array.isArray(data.matches) ? data.matches : [];
    });
  }

  function mapLT(matches, text) {
    var issues = [];
    (matches || []).forEach(function (m) {
      var start = Number(m.offset), len = Number(m.length);
      if (!isFinite(start) || !isFinite(len) || len <= 0) return;
      if (start < 0 || start + len > text.length) return;
      var msg = m.message || '';
      if (/is (British|American) English/i.test(msg) || /Oxford spelling/i.test(msg)) return;
      var rule = m.rule || {};
      var it = rule.issueType || '';
      var type = 'clarity';
      if (it === 'misspelling') type = 'spelling';
      else if (it === 'typographical' || it === 'whitespace') type = 'punctuation';
      else if (it === 'grammar') type = 'grammar';
      else if (it === 'style' || it === 'duplication' || it === 'redundancy') type = 'style';
      var title = rule.description || (rule.category && rule.category.name) || '检查建议';
      if (m.shortMessage && m.shortMessage !== m.message) msg += '（' + m.shortMessage + '）';
      var sugg = (m.replacements || []).slice(0, 4).map(function (r) { return r.value; });
      var sev = (type === 'grammar' || type === 'spelling') ? 2 : 1;
      issues.push(makeIssue(start, start + len, type, 'LanguageTool · ' + title, msg, sugg, sev, 'lt'));
    });
    return dedupeIssues(issues);
  }

  function overlaps(a, b) { return a.start < b.end && a.end > b.start; }

  function assignIds(list) {
    var sorted = list.slice().sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    return sorted.map(function (it, i) {
      var c = {};
      for (var k in it) if (Object.prototype.hasOwnProperty.call(it, k)) c[k] = it[k];
      c.id = 'i-' + i;
      return c;
    });
  }

  function combineIssues(local, ltIssues) {
    var core = local.filter(function (it) { return it.title !== '长句'; });
    var extra = (ltIssues || []).filter(function (lt) {
      for (var i = 0; i < core.length; i++) if (overlaps(lt, core[i])) return false;
      return true;
    });
    return assignIds(local.concat(extra));
  }

  /* ---------- 目标表达 / 关键词 ---------- */
  function targetOccurrences(text, target) {
    var variants = (target.variants && target.variants.length) ? target.variants : [target.key || target.label];
    var count = 0, first = -1;
    variants.forEach(function (v) {
      var parts = String(v).trim().split(/\s+/).map(M.escapeRe);
      if (!parts.length) return;
      var re = new RegExp('\\b' + parts.join('\\s+') + '\\b', 'gi');
      var m, guard = 0;
      while ((m = re.exec(text)) !== null && guard++ < 500) {
        count++;
        if (first < 0 || m.index < first) first = m.index;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    });
    return { count: count, first: first };
  }

  function targetStats(text, coach) {
    var targets = (coach && coach.targets) || [];
    return targets.map(function (t) {
      var r = targetOccurrences(text, t);
      return { key: t.key, target: t, count: r.count, used: r.count > 0, first: r.first };
    });
  }

  function keywordHits(text, keywords) {
    var found = [], seen = {};
    (keywords || []).forEach(function (k) {
      var kk = String(k || '').trim();
      if (!kk) return;
      var parts = kk.split(/\s+/).map(M.escapeRe);
      var re = new RegExp('\\b' + parts.join('\\s+') + 's?\\b', 'i');
      if (re.test(text) && !seen[kk.toLowerCase()]) {
        seen[kk.toLowerCase()] = true;
        found.push(kk);
      }
    });
    return found;
  }

  /* ---------- 评分 ---------- */
  function sentenceLens(text) {
    var lens = [], re = /[^.!?]+[.!?]*/g, m;
    while ((m = re.exec(text)) !== null) {
      var b = m[0].trim();
      if (!b) continue;
      var w = M.wordCount(b);
      if (w > 0) lens.push(w);
    }
    return lens;
  }

  function computeScores(text, item, issues, tStats, ignored, opts) {
    var free = !!(opts && opts.free);
    var active = (issues || []).filter(function (it) { return !(ignored && ignored[it.id]); });
    var words = M.wordCount(text);
    var coach = (item && item.coach) || {};
    tStats = tStats || [];
    var totalT = tStats.length;
    var usedT = tStats.filter(function (t) { return t.count > 0; }).length;
    var totalOcc = tStats.reduce(function (s, t) { return s + t.count; }, 0);

    var expr = 30;
    if (totalT > 0) {
      expr = (usedT / totalT) * 75 + Math.min(15, totalOcc * 3) + (usedT === totalT ? 10 : 0);
    } else {
      expr = 70;
    }
    expr = clamp(Math.round(expr), 0, 100);

    var gramPenalty = 0, idiomPenalty = 0, stylePenalty = 0, grammarN = 0;
    active.forEach(function (it) {
      var sev = it.severity || 2;
      if (it.type === 'grammar') { gramPenalty += sev * 4.5; grammarN++; }
      else if (it.type === 'spelling') { gramPenalty += sev * 4; grammarN++; }
      else if (it.type === 'punctuation') { gramPenalty += sev * 2.5; grammarN++; }
      else if (it.type === 'idiom') { idiomPenalty += sev * 5; }
      else if (it.type === 'style') { stylePenalty += sev * 3; }
      else if (it.type === 'clarity') { stylePenalty += 3; }
    });
    var grammar = clamp(Math.round(100 - gramPenalty), 15, 100);
    var idiom = clamp(Math.round(100 - idiomPenalty - stylePenalty), 20, 100);

    var minW = coach.minWords || 90, maxW = coach.maxWords || 150;
    var lenScore;
    if (free) {
      if (words >= 25) lenScore = 92;
      else if (words >= 12) lenScore = 76;
      else if (words >= 5) lenScore = 58;
      else lenScore = 40;
    } else if (words >= minW && words <= maxW) lenScore = 95;
    else if (words >= minW * 0.75 && words <= maxW * 1.2) lenScore = 75;
    else if (words < minW * 0.5) lenScore = 40;
    else lenScore = 60;
    var lens = sentenceLens(text);
    var bonus = 0;
    if (lens.length >= 3) {
      var avg = words / lens.length;
      var variance = lens.reduce(function (s, n) { return s + Math.pow(n - avg, 2); }, 0) / lens.length;
      var sd = Math.sqrt(variance);
      if (avg >= 8 && avg <= 24) bonus += 5;
      if (sd >= 3.5) bonus += 5;
    }
    var structure = clamp(Math.round(lenScore + bonus), 20, 100);
    if (words < 12) structure = Math.min(structure, 35);

    var dims;
    var overall;
    if (free) {
      overall = Math.round(grammar * 0.45 + idiom * 0.30 + structure * 0.25);
      dims = [
        { key: 'grammar', label: '语法准确', value: grammar, hint: grammarN ? '发现 ' + grammarN + ' 处语法 / 拼写 / 标点问题' : '没有发现明显语法硬伤' },
        { key: 'idiom', label: '搭配与表达', value: idiom, hint: '看中式搭配、表达升级与句子清晰度' },
        { key: 'structure', label: '句子组织', value: structure, hint: words + ' 词 · 自由写作不限篇幅' }
      ];
    } else {
      overall = Math.round(expr * 0.25 + grammar * 0.35 + idiom * 0.20 + structure * 0.20);
      dims = [
        { key: 'expr', label: '表达运用', value: expr, hint: '目标表达用了 ' + usedT + ' / ' + totalT + ' 个' },
        { key: 'grammar', label: '语法准确', value: grammar, hint: grammarN ? '发现 ' + grammarN + ' 处语法 / 拼写 / 标点问题' : '没有发现明显语法硬伤' },
        { key: 'idiom', label: '地道搭配', value: idiom, hint: '看中式搭配与表达升级' },
        { key: 'structure', label: '句法与篇幅', value: structure, hint: words + ' 词 · 建议 ' + minW + '–' + maxW + ' 词' }
      ];
    }
    var level = '继续打磨';
    if (overall >= 85) level = '出色';
    else if (overall >= 72) level = '稳健';
    else if (overall >= 58) level = '有潜力';

    return {
      overall: overall,
      level: level,
      words: words,
      dims: dims
    };
  }

  /* ---------- 高亮拼接 ---------- */
  function buildHighlight(text, issues) {
    var valid = (issues || []).filter(function (it) {
      return it.end > it.start && it.start >= 0 && it.end <= text.length;
    });
    var primary = dedupeIssues(valid.filter(function (it) { return it.type !== 'clarity'; }));
    var clarity = valid.filter(function (it) { return it.type === 'clarity'; }).filter(function (c) {
      for (var i = 0; i < primary.length; i++) if (overlaps(c, primary[i])) return false;
      return true;
    });
    var marks = primary.concat(clarity).sort(function (a, b) { return a.start - b.start || (b.end - b.start) - (a.end - a.start); });
    var out = '', cursor = 0, lastEnd = 0;
    marks.forEach(function (it) {
      if (it.start < lastEnd) return;
      out += M.esc(text.slice(cursor, it.start));
      out += '<mark class="issue-mark t-' + M.esc(it.type) + (it.source === 'lt' ? ' lt' : '') + '" data-issue-id="' + M.esc(it.id) + '" title="' + M.esc(it.title) + '">' + M.esc(text.slice(it.start, it.end)) + '</mark>';
      cursor = it.end;
      lastEnd = it.end;
    });
    out += M.esc(text.slice(cursor));
    return out;
  }

  M.coach = {
    TYPE_META: TYPE_META,
    needsAn: needsAn,
    addS: addS,
    analyzeLocal: analyzeLocal,
    ltCheck: ltCheck,
    mapLT: mapLT,
    combineIssues: combineIssues,
    assignIds: assignIds,
    targetOccurrences: targetOccurrences,
    targetStats: targetStats,
    keywordHits: keywordHits,
    computeScores: computeScores,
    buildHighlight: buildHighlight,
    dedupeIssues: dedupeIssues,
    overlaps: overlaps
  };
})();
