/* ═══════ 域层：对 SUI 数据的纯函数（无 DOM 依赖） ═══════
   筛选 / 排序 / 搜索 / 日期工具。业务口径与构建期（Python）一致。 */
(function () {
  'use strict';

  var D = {};

  D.today = new Date();

  const radio = window.SUI.radio;
  const groups = radio.groups.map(g => ({...g, ids:new Set(g.songs)}));
  D.radioGroups = groups;
  D.radioLabels = s => groups.filter(g => g.ids.has(s.i)).map(g => g.title);
  D.radioPicks = s => (radio.neighbors[s.i] || []).map(i => D.songs()[i]).filter(Boolean);
  D.songs = function () { return window.SUI.songs.songs; };
  D.dates = function () { return window.SUI.songs.dates; };
  D.stats = function () { return window.SUI.songs.stats; };
  D.requests = function () { return window.SUI.requests; };

  // Only a matched performance date can place a recording in a year.
  // Sort a copy: the full archive still uses its original recording order.
  // Preserve the archive order and explicit version choices.
  D.defaultTake = song => song?.selectedTake || song?.bili?.find(c => c.check?.state !== 'gone');
  D.canPlay = song => {
    const clip = D.defaultTake(song);
    return !!clip && clip.check?.state !== 'gone';
  };
  D.clipsInYear = (song, year) => (song.bili || [])
    .filter(c => c.live?.startsWith(year + '-') && c.check?.state !== 'gone')
    .sort((a, b) => b.live.localeCompare(a.live));

  /* ---------- 查找 ---------- */
  const exact = new Map(), folded = new Map(), identities = new Map();
  const foldName = n => n.toLowerCase().replace(/\u301c|\uff5e/g, '~');
  function register(map, key, song) {
    map.set(key, map.has(key) && map.get(key) !== song ? null : song);
  }
  for (const song of D.songs()) {
    identities.set(song.sid, song);
    for (const n of [song.name, ...(song.oldNames || [])]) {
      register(exact,n,song);
      register(folded,foldName(n),song);
    }
  }
  D.reference = (name, sid) => {
    const n = String(name);
    const hit = sid ? identities.get(sid) : exact.has(n) ? exact.get(n) : folded.get(foldName(n));
    return {song:hit || null, reason:hit === null ? '名称有歧义' : '未找到歌曲'};
  };
  D.findSong = n => D.reference(n).song;
  D.clipStatus = c => ({gone:'已下架',timeout:'核查超时',restored:'已恢复',ok:'可访问'})[c.check?.state] || '未核验';

  /* 演唱次数全局排名（次数 desc，歌名 asc —— 与旧系统一致） */
  var __rankMap = null;
  D.rankMap = function () {
    if (__rankMap) return __rankMap;
    var sorted = D.songs().slice().sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    });
    __rankMap = {};
    sorted.forEach(function (s, i) { __rankMap[s.name] = i + 1; });
    return __rankMap;
  };
  D.resetRank = function () { __rankMap = null; };

  /* ---------- 演出日索引（v4 新增）----------
     D.dates() 是「歌名 → 日期数组」，这里把它反成「日期 → 歌名数组」，
     供首页「随机一场演出」与 #/live/<日期> 使用。
     · 口径与构建期 datalayer.py 的 by_day 完全一致（同一个 dates_map 反过来），
       前端不引入任何新判定；
     · 惰性构建 + 缓存：1172 首歌、约 3000 条日期，反一次不到 1ms，
       但每次都反会白烧 CPU，所以只算一次。 */
  var __dayIndex = null;
  D.dayIndex = function () {
    if (__dayIndex) return __dayIndex;
    var map = {}, dates = D.dates();
    Object.keys(dates).forEach(function (name) {
      (dates[name] || []).forEach(function (d) {
        if (!d) return;
        (map[d] = map[d] || []).push(name);
      });
    });
    __dayIndex = map;
    return __dayIndex;
  };
  D.resetDayIndex = function () { __dayIndex = null; };

  /* 全部演出日（升序）。只有「有演唱记录」的日期才在里面。 */
  D.dayList = function () { return Object.keys(D.dayIndex()).sort(); };

  /* 保持曲库记录顺序，与最近演唱一致。 */
  D.songsOnDay = date => Array.from(new Set(D.dayIndex()[date] || []));

  /* 某天的点歌记录（audience / song），来自 requests.raw。
     raw 里的歌名可能与曲库标准名有出入（用户提交时的写法），
     所以这里只原样返回，由调用方决定怎么展示。 */
  D.requestsOnDay = function (date) {
    var raw = (D.requests() && D.requests().raw) || [];
    return raw.filter(function (r) { return r.d === date; });
  };

  /* 某天前后相邻的演出日（用于 live 页的「上一场 / 下一场」） */
  D.neighborDays = function (date) {
    var list = D.dayList(), i = list.indexOf(date);
    if (i === -1) return { prev: null, next: null, index: -1, total: list.length };
    return {
      prev: i > 0 ? list[i - 1] : null,
      next: i < list.length - 1 ? list[i + 1] : null,
      index: i,
      total: list.length
    };
  };

  /* 随机一场演出日（避开当前日期，连点「换一场」不会原地打转） */
  D.randomDay = function (notDate) {
    var list = D.dayList();
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    var pick = list[Math.floor(Math.random() * list.length)];
    var guard = 0;
    while (pick === notDate && guard++ < 8) {
      pick = list[Math.floor(Math.random() * list.length)];
    }
    return pick;
  };

  /* ---------- 筛选 / 排序 ---------- */
  D.daysSince = function (dateStr) {
    if (!dateStr) return NaN;
    var d = new Date(dateStr + 'T00:00:00');
    return Math.floor((D.today - d) / 86400000);
  };

  D.tierOf = function (count) { return count >= 5 ? 'frequent' : (count >= 2 ? 'occasional' : 'rare'); };
  D.tierName = function (count) { return count >= 5 ? '常唱' : (count >= 2 ? '偶尔' : '稀有'); };

  /* ---------- 片假名歌名的英文 / 罗马字检索（v5.6） ----------
     别名由构建期从歌名派生（song.en）；这里只做归一化与宽松匹配。
     日文原名仍走原来的 indexOf，不受这层影响。 */
  D.enNorm = function (s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  };

  /* 编辑距离 <= limit（含相邻字母颠倒）；字符串很短，直接 DP。 */
  function _editWithin(a, b, limit) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > limit) return false;
    var la = a.length, lb = b.length, prev = [], cur = [], i, j;
    // 相邻颠倒先判定，否则普通编辑距离会在第二处差异提前退出。
    if (la === lb && limit >= 1) {              /* sugra -> sugar */
      for (i = 0; i < la - 1 && a.charAt(i) === b.charAt(i); i++) { /* 找首个差异 */ }
      if (i < la - 1 && a.charAt(i) === b.charAt(i + 1) &&
          a.charAt(i + 1) === b.charAt(i) && a.slice(i + 2) === b.slice(i + 2)) return true;
    }
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur[0] = i;
      var best = cur[0];
      for (j = 1; j <= lb; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > limit) return false;
      var t = prev; prev = cur; cur = t;
    }
    if (prev[lb] <= limit) return true;
    return false;
  }

  /* 只查英文别名：大小写 / 空格 / 连字符不敏感，容忍常见拼写偏差。 */
  D.matchEn = function (s, q) {
    var nq = D.enNorm(q);
    if (!nq || nq.replace(/ /g, '').length < 3) return false;
    var raw = s && s.en;
    var list = !raw ? [] : (Array.isArray(raw) ? raw : [raw]);
    if (!list.length) return false;
    var qt = nq.split(' ').filter(function (t) { return t.length >= 3; });
    if (!qt.length) return false;
    var qCompact = nq.replace(/ /g, '');   /* 短词（to / &）也要留在紧凑串里 */
    for (var i = 0; i < list.length; i++) {
      var na = D.enNorm(list[i]);
      if (!na) continue;
      if (na === nq || (nq.length >= 4 && na.indexOf(nq) !== -1)) return true;
      var naCompact = na.replace(/ /g, '');
      if (qCompact.length >= 4 && naCompact.indexOf(qCompact) !== -1) return true;
      if (qCompact.length >= 8 && _editWithin(qCompact, naCompact, 2)) return true;
      var at = na.split(' '), all = true;
      for (var k = 0; k < qt.length; k++) {
        var tok = qt[k], lim = tok.length >= 8 ? 2 : 1, hit = false;
        for (var j = 0; j < at.length; j++) {
          if (Math.abs(at[j].length - tok.length) <= lim &&
              _editWithin(at[j], tok, lim)) { hit = true; break; }
        }
        if (!hit) { all = false; break; }
      }
      if (all) return true;
    }
    return false;
  };

  // 搜索键只用于匹配，不参与歌曲身份、路由和原唱筛选。
  const searchIndex = new WeakMap();
  function fold(value) {
    return String(value || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
      .replace(/[\s\p{P}\p{S}]+/gu, '');
  }
  function fields(s) {
    if (!searchIndex.has(s)) {
      const titles = [s.name, s.t, ...(s.aliases || []), ...(s.en || []), ...(s.works || []), ...(s.series || []).map(g => g.name)].map(fold).filter(Boolean);
      const artists = [s.artist, ...(s.artists || []), ...(s.artistKeys || []),
        ...(s.alt || '').split('/')].map(fold).filter(Boolean);
      searchIndex.set(s, { titles, artists, raw: s.name.normalize('NFKC').toLowerCase() });
    }
    return searchIndex.get(s);
  }

  function oneDayInYear(song, year) {
    const dates = D.dates()[song.name] || [];
    return new Set(dates.filter(d => d.startsWith(year + '-'))).size === 1;
  }

  // Only consume phrases with a recognizable constraint. Plain titles stay literal.
  D.songIntent = function (text, scope = {}) {
    let rest = text.normalize('NFKC').trim().toLowerCase();
    if (!rest || rest.length > 120 || /^\d{4}年\d/.test(rest)) return null;
    const like = rest.match(/^(?:想听|我想听)?(?:类似|像|和)\s*《?(.+?)》?\s*(?:这样|相似|类似)?(?:的歌曲?|的音乐)?$/);
    if (like && !D.findSong(rest)) {
      const title = fold(like[1]);
      const seed = title && (D.findSong(like[1].trim()) ||
        D.songs().find(s => fields(s).titles[0] === title) ||
        D.songs().find(s => fields(s).titles.includes(title)));
      if (seed) {
        const ranked = D.radioPicks(seed);
        return {labels:['类似 ' + seed.name], matches:s => ranked.includes(s),
          score:s => ranked.includes(s) ? 85 - ranked.indexOf(s) : 0};
      }
    }
    const tests = [], labels = [], terms = [];
    function take(pattern, label, test) {
      const token = rest.match(pattern)?.[0];
      if (!token) return;
      terms.push(token);
      rest = rest.replace(pattern, ' ');
      labels.push(label);
      tests.push(test);
    }
    const year = rest.match(/(20\d\d)年/);
    const y = year?.[1];
    const once = /只唱过?(?:一|1)次|仅唱过?一次/.test(rest);
    const recorded = /有录播|有歌切/.test(rest) && !/(?:没有|无)录播/.test(rest);
    const dayOnly = y && scope.dayYear;
    const clipOnly = y && scope.clipYear;
    if (year) take(/20\d\d年/, year[0], s => D.dates()[s.name]?.some(d => d.startsWith(year[1] + '-')));
    take(/只唱过?(?:一|1)次|仅唱过?一次/, dayOnly ? '年内仅一个演唱日' : '全期只唱过一次',
      s => dayOnly ? oneDayInYear(s, y) : s.count === 1);
    take(/(?:很久|好久|半年)没(?:有)?唱过?/, '至少半年未唱', s => s.last && D.daysSince(s.last) >= 180);
    take(/(?:常唱|经常唱)的?/, '演唱至少 5 次', s => s.count >= 5);
    take(/(?:没有|无)录播/, '无录播', s => !s.bili?.length);
    take(/有录播|有歌切/, clipOnly ? '当年有录播' : '任意年份有录播',
      s => clipOnly ? D.clipsInYear(s, y).length : s.bili?.length);
    take(/适合(?:在)?(?:晚上|夜晚|深夜|睡前)听/, '夜听 · 抒情 / 民谣 / 爵士',
      s => s.tags?.some(tag => ['抒情','民谣','爵士'].includes(tag)));
    const lang = rest.match(/中文|国语|日语|日文|英语|英文|韩语|韩文/);
    if (lang) {
      const value = ({国语:'中文',日文:'日语',英语:'英文',韩文:'韩语'})[lang[0]] || lang[0];
      take(new RegExp(lang[0]), value, s => s.lang === value);
    }
    // Match whole catalog concepts only. Keep title and artist queries literal.
    const phrase = rest.trim().replace(/^(?:帮我找|我想听|想听|找一?些|适合)+/,'')
      .replace(/(?:的时候听|听的歌|的?歌曲?|的音乐|听)$/,'')
      .replace(/的/g,' ').trim();
    const concepts = phrase.split(/[ 、，,]+/).filter(Boolean).map(token => {
      const group = groups.find(g => [g.title,...g.aliases].includes(token));
      if (group) return {label:group.title, test:s => group.ids.has(s.i)};
      const genre = window.SUI.songs.tags.find(t => t.tag.toLowerCase() === token)?.tag;
      if (genre) return {label:genre,test:s => s.tags?.includes(genre)};
    });
    if (concepts.length && concepts.every(Boolean) && !D.findSong(text.trim())) {
      concepts.forEach(c => { labels.push(c.label); tests.push(c.test); });
      rest = '';
    }
    const framed = /唱过|的歌(?:曲)?$/.test(rest);
    if (!labels.length && !framed) return null;
    rest = rest.replace(/^(?:帮我找|我想听|想听|找一?些|岁己|小岁|sui)\s*/g, '')
      .replace(/(?:唱过|演唱过|而且|并且|同时|以及|还有|演唱的)/g, ' ')
      .trim().replace(/^的/, '').replace(/(?:的歌曲?|的)$/, '').trim();
    if (/^歌曲?$/.test(rest)) rest = '';
    if (!labels.length && !rest) return null;
    const key = fold(rest);
    const credited = s => [s.artist, ...(s.artists || [])].some(a => fold(a) === key);
    const exact = key && D.songs().some(credited);
    const artist = exact || (key && D.songs().some(s => fields(s).artists.includes(key)));
    if (!labels.length && !artist) return null;
    if (rest) labels.push(rest);
    return { labels, terms, year:y, once, recorded, matches(s) {
      if (!tests.every(test => test(s))) return false;
      if (!key) return true;
      const f = fields(s);
      if (exact) return credited(s);
      return artist ? f.artists.includes(key) :
        [...f.titles, ...f.artists, ...(s.tags || []).map(fold)].some(v => v.includes(key));
    }};
  };

  D.songMatcher = function (text, includeTags, intent = D.songIntent(text)) {
    const raw = text.normalize('NFKC').trim().toLowerCase();
    const key = fold(raw);
    const words = raw.split(/\s+/).map(fold).filter(Boolean);
    const fuzzy = /^[a-z]{6,}$/.test(key);
    return function (s) {
      const { titles, artists, raw: name } = fields(s);
      if (name === raw) return 120;
      if (!key) return name.includes(raw) ? 78 : 0;
      if (titles[0] === key) return 119;
      if (titles.includes(key)) return 110;
      if (intent?.score) return intent.score(s);
      if (intent) return intent.matches(s) ? 85 : 0;
      if (titles[0]?.startsWith(key)) return 95;
      if (titles.some(t => t.includes(key))) return 78;
      const matches = w => artists.some(a => a.includes(w)) ||
        (includeTags && s.tags?.some(tag => fold(tag).includes(w)));
      if (matches(key)) return 62;
      if (words.length > 1 && words.every(w => matches(w) || titles.some(t => t.includes(w)))) return 55;
      // 连写的“歌手+歌名”或“歌名+歌手”，只允许完整字段拼接。
      if (artists.some(a => (key.startsWith(a) && titles.includes(key.slice(a.length))) ||
                            (key.endsWith(a) && titles.includes(key.slice(0, -a.length))))) return 54;
      if (fuzzy && titles.some(t => /^[a-z]+$/.test(t) && _editWithin(key, t, 1))) return 42;
      return /^[\x20-\x7e]+$/.test(raw) && D.matchEn(s, raw) ? 39 : 0;
    };
  };

  /* songs 视图状态 -> 过滤排序结果。state: {q,lang,tag,quick,sort} */
  D.nearTitles = function (text, recorded) {
    const key = fold(text);
    if (key.length < 2 || key.length > 60) return [];
    const candidates = [];
    for (const song of D.songs()) {
      if (recorded && !song.bili?.length) continue;
      const { titles, artists } = fields(song);
      for (const candidate of titles.concat(artists)) {
        if (candidate === key || Math.abs(candidate.length - key.length) > 2) continue;
        const distance = _editWithin(key, candidate, 1) ? 1 :
          key.length >= 5 && _editWithin(key, candidate, 2) ? 2 : 0;
        if (distance) { candidates.push({ song, distance }); break; }
      }
    }
    return candidates.sort((a, b) => a.distance - b.distance || b.song.count - a.song.count)
      .slice(0, 4).map(x => x.song.name);
  };

  D.querySongs = function (state) {
    var list = D.songs().slice();
    var q = (state.q || '').trim().toLowerCase();
    const intent = q && D.songIntent(q, state);
    const year = intent?.year;
    const match = q && D.songMatcher(q, false, intent);
    if (year && state.clipYear && !intent.recorded && state.recorded)
      list = list.filter(s => D.clipsInYear(s, year).length);
    if (state.recorded) list = list.filter(s => s.bili?.length);
    if (state.quick === 'frequent') list = list.filter(function (s) { return s.count >= 5; });
    else if (state.quick === 'occasional') list = list.filter(function (s) { return s.count >= 2 && s.count <= 4; });
    else if (state.quick === 'once') list = list.filter(s => year && state.dayYear
      ? oneDayInYear(s, year) : s.count === 1);
    else if (state.quick === 'dormant') {
      list = list
        .filter(function (s) { return s.last && D.daysSince(s.last) >= 180; })
        .sort(function (a, b) { return D.daysSince(b.last) - D.daysSince(a.last); });
    }
    if (state.lang && state.lang !== 'all') list = list.filter(function (s) { return s.lang === state.lang; });
    /* 精确按原唱筛（v5.1）：URL 参数 artist。
       为什么不复用 q：q 是全文模糊匹配（歌名 / 译名 / 原唱 / 别名都命中），
       点「ヨルシカ」会连带搜出歌名里带这三个字的别的歌 ——
       「看这位原唱的全部歌曲」必须精确等于，不能是「顺便搜到」。 */
    if (state.artist && state.artist !== 'all') {
      /* 多歌手（v5.5）：artists 是构建期拆好的独立歌手数组。
         整串写法仍兼容：表格/详情页的旧链接 ?artist=周杰伦 & 张惠妹 照常命中。 */
      list = list.filter(function (s) {
        return (s.artist || '') === state.artist ||
          (s.artists && s.artists.indexOf(state.artist) !== -1);
      });
    }
    if (state.tag && state.tag !== 'all') {
      list = list.filter(function (s) { return s.tags && s.tags.indexOf(state.tag) !== -1; });
    }
    if (q) {
      list = list.filter(match);
      if (!state.sort && intent?.score) return list.sort((a,b) => match(b) - match(a) || b.count - a.count);
    }
    if (state.quick !== 'dormant') {
      var cmpName = function (a, b) { return a.name.localeCompare(b.name, 'zh'); };
      switch (state.sort) {
        case 'count-asc': list.sort(function (a, b) { return a.count - b.count || cmpName(a, b); }); break;
        case 'name-asc': case 'name-desc':
        case 'artist-asc': case 'artist-desc':
        case 'lang-asc': case 'lang-desc':
          var key = state.sort.split('-')[0];
          var dir = state.sort.endsWith('-desc') ? -1 : 1;
          list.sort(function (a, b) {
            return dir * (a[key] || '~').localeCompare(b[key] || '~', 'zh') || cmpName(a, b);
          });
          break;
        case 'first-asc': list.sort(function (a, b) { return (a.first || 'z').localeCompare(b.first || 'z'); }); break;
        case 'last-desc': list.sort(function (a, b) { return (b.last || '').localeCompare(a.last || ''); }); break;
        case 'last-asc': list.sort(function (a, b) { return (a.last || 'z').localeCompare(b.last || 'z'); }); break;
        default: list.sort(function (a, b) { return b.count - a.count || cmpName(a, b); });
      }
    }
    return list;
  };

  /* 搜索命中高亮（纯文本 -> HTML） */
  D.highlight = function (text, query) {
    text = String(text == null ? '' : text);
    if (!query) return D.esc(text);
    var idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return D.esc(text);
    return D.esc(text.slice(0, idx)) + '<mark>' + D.esc(text.slice(idx, idx + query.length)) + '</mark>' + D.esc(text.slice(idx + query.length));
  };

  /* ---------- 格式 ---------- */
  D.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  };

  D.fmtInt = function (n) { return (n || 0).toLocaleString('en-US'); };

  D.fmtPct = function (p) {
    if (p == null) return '';
    return (Number.isInteger(p) ? String(p) : p.toFixed(1)) + '%';
  };

  D.fmtDur = function (sec) {
    if (!sec) return '';
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  };

  D.fmtMonth = function (ym) { return ym ? ym.replace('-', '年') + '月' : ''; };

  D.clipDate = function (clip) { return clip.dt || '?'; };

  /* ---------- 点歌域 ---------- */
  D.levelOf = function (c) { return c >= 100 ? 5 : c >= 61 ? 4 : c >= 31 ? 3 : c >= 11 ? 2 : 1; };

  D.monthKey = function (d) {
    var t = d || D.today;
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
  };

  /* 当前月份字符串（本地时区） */
  D.thisMonth = function () { return D.monthKey(D.today); };

  window.SUIDomain = D;
})();
