/* ═══════════════════════════════════════════════════════════════════════════
   全局基础设施：⌘K 检索面板 / 想听清单 / 播放队列
   ───────────────────────────────────────────────────────────────────────────
   三件事共用一份「派生索引」，全部惰性构建 + 模块级缓存：

     · 1172 首歌、662 位原唱、92 位观众、904 个演出日 —— 建一次几毫秒，
       但每次按键都重建就会白烧 CPU，所以只建一次；
     · 检索**只重画结果区**，输入框节点永远不重建 —— 重建会打断 IME、
       把光标弹到末尾（v3.7.20 踩过这个坑）；
     · 想听清单存 localStorage，变更时派发 `sui:wishlist` 事件并就地刷新
       全站 `[data-wish]` 按钮的 aria-pressed，不需要谁去轮询；
     · document 级监听一律只绑一次，事件里现找节点（无状态、零泄漏）。

   想听按钮全站通用：任何地方只要渲染
   `<button data-wish="歌名" aria-pressed="false">♡</button>`，
   文档级的委托就会接管它 —— 不用每个视图各写一套绑定。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  /* ═══════ 想听清单 ═══════ */
  var WISH_KEY = 'sui-wishlist';
  var wishSet = null;

  function wish() {
    if (wishSet) return wishSet;
    wishSet = {};
    try {
      var raw = localStorage.getItem(WISH_KEY);
      var arr = raw ? JSON.parse(raw) : null;
      if (Object.prototype.toString.call(arr) === '[object Array]') {
        arr.forEach(function (n) { if (typeof n === 'string' && n) wishSet[n] = 1; });
      }
    } catch (e) { /* 隐私模式 / JSON 损坏 → 退回空清单，绝不能因此白屏 */ }
    return wishSet;
  }

  function syncWishUi() {
    var set = wish();
    var all = document.querySelectorAll('[data-wish]');
    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      var name = b.getAttribute('data-wish');
      var on = !!set[name];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', (on ? '从想听清单移除 ' : '加入想听清单 ') + name);
      b.textContent = on ? '♥' : '♡';
    }
    var n = Object.keys(set).length;
    var badge = document.getElementById('meBadge');
    if (badge) { badge.textContent = n ? String(n) : ''; badge.hidden = !n; }
    document.dispatchEvent(new CustomEvent('sui:wishlist', { detail: { count: n } }));
  }

  var Me = {
    has: function (n) { return !!wish()[n]; },
    count: function () { return Object.keys(wish()).length; },
    /* 只返回还在曲库里的歌（数据更新后被删掉的条目自动消失，不会留死链） */
    list: function () {
      return Object.keys(wish()).map(function (n) { return D.findSong(n); }).filter(Boolean);
    },
    toggle: function (n) {
      if (!n) return false;
      var set = wish();
      var on;
      if (set[n]) { delete set[n]; on = false; } else { set[n] = 1; on = true; }
      try { localStorage.setItem(WISH_KEY, JSON.stringify(Object.keys(set))); }
      catch (e) { /* 存不进去就只在本次会话有效，不报错打断用户 */ }
      syncWishUi();
      C.toast(on ? '已加入想听清单 ♥' : '已从想听清单移除');
      return on;
    },
    clear: function () {
      var set = wish();
      Object.keys(set).forEach(function (k) { delete set[k]; });
      try { localStorage.removeItem(WISH_KEY); } catch (e) { /* 同上 */ }
      syncWishUi();
    }
  };
  window.SUIMe = Me;

  /* 文档级一次委托：全站 [data-wish] 按钮共用，不在每个视图里重复绑定 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-wish]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    Me.toggle(b.getAttribute('data-wish'));
  });

  /* ═══════ 播放队列 ═══════
     B站播放器是跨域 iframe，本站听不到「播完了」，所以队列是**手动**的：
     上一首 / 下一首由用户点，不假装能自动连播。 */
  var queue = { items: [], idx: -1 };

  function syncQueueUi() {
    var n = queue.items.length;
    var pos = document.getElementById('playerQueuePos');
    if (pos) pos.textContent = n ? (queue.idx + 1) + ' / ' + n : '';
    var prev = document.getElementById('playerPrev');
    var next = document.getElementById('playerNext');
    if (prev) prev.disabled = queue.idx <= 0;
    if (next) next.disabled = queue.idx >= n - 1;
  }

  function playAt(i) {
    var s = queue.items[i];
    if (!s) return false;
    queue.idx = i;
    C.openPlayer(s, 0);
    syncQueueUi();
    return true;
  }

  window.SUIQueue = {
    /* songs 里可能有没歌切的歌 —— 队列只收能播的，原下标要重新对齐 */
    set: function (songs, idx) {
      var want = (songs || [])[idx || 0];
      queue.items = (songs || []).filter(function (s) { return s && s.bili && s.bili.length; });
      queue.idx = -1;
      if (!queue.items.length) { syncQueueUi(); return false; }
      var at = queue.items.indexOf(want);
      return playAt(at < 0 ? 0 : at);
    },
    next: function () { return playAt(queue.idx + 1); },
    prev: function () { return playAt(queue.idx - 1); },
    clear: function () { queue.items = []; queue.idx = -1; syncQueueUi(); },
    size: function () { return queue.items.length; },
    index: function () { return queue.idx; },
    items: function () { return queue.items.slice(); }
  };

  /* ═══════ 派生索引（惰性 + 模块级缓存）═══════ */
  var __idx = null;
  function index() {
    if (__idx) return __idx;
    var songs = D.songs();

    var songRows = songs.map(function (s) {
      return {
        s: s,
        lc: s.name.toLowerCase(),
        hay: [s.name, s.t, s.artist, (s.artists || []).join(' '), s.alt, (s.tags || []).join(' '),
              (s.en || []).join(' ')]
          .filter(Boolean).join(' ').toLowerCase()
      };
    });

    var am = {};
    songs.forEach(function (s) {
      var names = (s.artists && s.artists.length) ? s.artists : (s.artist ? [s.artist] : []);
      names.forEach(function (a) {
        if (!a) return;
        var o = am[a] || (am[a] = { name: a, lc: a.toLowerCase(), n: 0, c: 0 });
        o.n++;
        o.c += (s.count || 0);
      });
    });

    var raw = (D.requests() && D.requests().raw) || [];
    var um = {};
    raw.forEach(function (r) { if (r.a) um[r.a] = (um[r.a] || 0) + 1; });

    var dayIdx = D.dayIndex();
    var days = D.dayList().map(function (d) {
      return { date: d, lc: d, n: (dayIdx[d] || []).length };
    });

    __idx = {
      songs: songRows,
      artists: Object.keys(am).map(function (k) { return am[k]; }),
      audiences: Object.keys(um).map(function (k) { return { name: k, lc: k.toLowerCase(), n: um[k] }; }),
      days: days
    };
    return __idx;
  }

  /* 命中打分：0 = 不中；3 = 前缀；2 = 词首；1 = 包含 */
  function score(lc, q) {
    var i = lc.indexOf(q);
    if (i < 0) return 0;
    if (i === 0) return 3;
    var p = lc.charAt(i - 1);
    return (p === ' ' || p === '·' || p === '-' || p === '(' || p === '、' || p === '，') ? 2 : 1;
  }

  function top(list, q, limit) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var sc = score(it.lc, q);
      if (it.hay && sc < 3) sc = Math.max(sc, score(it.hay, q) - 0.5);
      /* 英文别名/拼写偏差：只给低分，日文原名命中仍排在前面。 */
      if (sc <= 0 && it.s && D.matchEn(it.s, q)) sc = 0.8;
      if (sc > 0) out.push({ it: it, sc: sc });
    }
    out.sort(function (a, b) {
      return (b.sc - a.sc) ||
        ((b.it.c || b.it.n || 0) - (a.it.c || a.it.n || 0));
    });
    return out.slice(0, limit).map(function (x) { return x.it; });
  }

  function search(q) {
    q = (q || '').trim().toLowerCase();
    var ix = index();
    if (!q) {
      /* 空查询不留白板：给最近唱过的、唱得最多的、点得最多的、最近的场次 */
      return {
        songs: ix.songs.slice().sort(function (a, b) {
          return (a.s.last || '') < (b.s.last || '') ? 1 : -1;
        }).slice(0, 8),
        artists: ix.artists.slice().sort(function (a, b) { return b.c - a.c; }).slice(0, 5),
        audiences: ix.audiences.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 5),
        days: ix.days.slice(-5).reverse()
      };
    }
    return {
      songs: top(ix.songs, q, 10),
      artists: top(ix.artists, q, 5),
      audiences: top(ix.audiences, q, 5),
      days: top(ix.days, q, 5)
    };
  }

  /* ═══════ 检索面板 ═══════ */
  var GROUPS = [
    { key: 'songs', no: '01', en: 'SONGS', cn: '歌曲' },
    { key: 'artists', no: '02', en: 'ARTISTS', cn: '原唱' },
    { key: 'audiences', no: '03', en: 'AUDIENCES', cn: '观众' },
    { key: 'days', no: '04', en: 'LIVE DAYS', cn: '演出日' }
  ];

  var pal = null;
  var activeIdx = -1;
  var lastFocus = null;

  function rowHtml(kind, it) {
    if (kind === 'songs') {
      var s = it.s;
      return '<button type="button" class="pal-item" role="option" data-kind="song" ' +
        'data-go="' + esc(C.buildHash('song', {}, encodeURIComponent(s.name))) + '">' +
        '<span class="pal-item-main">' + esc(s.name) + '</span>' +
        '<span class="pal-item-sub">' + esc(s.artist || '—') + (s.lang ? ' · ' + esc(s.lang) : '') + '</span>' +
        '<span class="pal-item-num">' + (s.count || 0) + ' 次</span>' +
        '</button>';
    }
    if (kind === 'artists') {
      return '<button type="button" class="pal-item" role="option" data-kind="artist" ' +
        'data-go="' + esc(C.buildHash('artists', { q: it.name })) + '">' +
        '<span class="pal-item-main">' + esc(it.name) + '</span>' +
        '<span class="pal-item-sub">' + it.n + ' 首</span>' +
        '<span class="pal-item-num">' + it.c + ' 次</span>' +
        '</button>';
    }
    if (kind === 'audiences') {
      return '<button type="button" class="pal-item" role="option" data-kind="audience" ' +
        'data-go="' + esc(C.buildHash('requests', { q: it.name, kind: 'total' })) + '">' +
        '<span class="pal-item-main">' + esc(it.name) + '</span>' +
        '<span class="pal-item-sub">观众</span>' +
        '<span class="pal-item-num">' + it.n + ' 次点歌</span>' +
        '</button>';
    }
    return '<button type="button" class="pal-item" role="option" data-kind="day" ' +
      'data-go="' + esc(C.buildHash('live', {}, it.date)) + '">' +
      '<span class="pal-item-main">' + esc(it.date) + '</span>' +
      '<span class="pal-item-sub">演出日</span>' +
      '<span class="pal-item-num">' + it.n + ' 首</span>' +
      '</button>';
  }

  function items() { return pal ? pal.querySelectorAll('.pal-item') : []; }

  function setActive(i) {
    var list = items();
    if (!list.length) { activeIdx = -1; return; }
    if (i < 0) i = list.length - 1;
    if (i >= list.length) i = 0;
    for (var k = 0; k < list.length; k++) {
      var on = k === i;
      list[k].classList.toggle('is-active', on);
      list[k].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    activeIdx = i;
    /* block:'nearest' 只在真的出界时才滚，面板自己不会跟着跳 */
    if (list[i].scrollIntoView) list[i].scrollIntoView({ block: 'nearest' });
  }

  function paint(q) {
    var res = search(q);
    var html = '';
    var n = 0;
    GROUPS.forEach(function (g) {
      var list = res[g.key] || [];
      if (!list.length) return;
      n += list.length;
      html += '<section class="pal-group" data-g="' + g.key + '">' +
        '<header><span class="pal-gno">' + g.no + '</span>' +
        '<span class="pal-gen">' + g.en + '</span>' +
        '<span class="pal-gcn">' + g.cn + '</span>' +
        '<i class="pal-gline"></i><em>' + list.length + '</em></header>' +
        '<div class="pal-list">' +
        list.map(function (it) { return rowHtml(g.key, it); }).join('') +
        '</div></section>';
    });
    if (!n) {
      html = '<div class="pal-none"><p>没有匹配的条目</p>' +
        '<span>换个歌名、原唱、观众或演出日试试</span></div>';
    }
    var box = pal.querySelector('#palResults');
    box.innerHTML = html;
    /* 错峰只给前 24 条 —— 再多也不铺，铺了反而显得乱 */
    var rows = box.querySelectorAll('.pal-item');
    for (var i = 0; i < rows.length && i < 24; i++) rows[i].style.setProperty('--i', i);
    var cnt = pal.querySelector('.pal-n');
    if (cnt) cnt.textContent = String(n);
    setActive(n ? 0 : -1);
  }

  function buildPanel() {
    var ix = index();
    var total = D.fmtInt(ix.songs.length) + ' 首 · ' + D.fmtInt(ix.artists.length) + ' 位原唱 · ' +
      D.fmtInt(ix.days.length) + ' 场演出';
    return C.h(
      '<div class="pal" id="palRoot" hidden>' +
        '<div class="pal-veil" data-pal-close></div>' +
        '<div class="pal-panel" role="dialog" aria-modal="true" aria-label="全局检索">' +
          '<div class="pal-top">' +
            '<span class="pal-no">ARCHIVE · INDEX</span>' +
            '<i class="pal-sep" aria-hidden="true"></i>' +
            '<span class="pal-total">' + esc(total) + '</span>' +
            '<span class="pal-gap"></span>' +
            '<button type="button" class="pal-esc" data-pal-close aria-label="关闭检索">ESC</button>' +
          '</div>' +
          '<label class="pal-input">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/>' +
            '<path d="M16 16l4.4 4.4"/></svg>' +
            '<input type="search" id="palInput" placeholder="歌名 / 译名 / 原唱 / 标签 / 观众 / 演出日" ' +
              'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" ' +
              'aria-label="检索歌名、原唱、观众或演出日">' +
            '<span class="pal-n" aria-hidden="true">0</span>' +
          '</label>' +
          '<div class="pal-results" id="palResults" role="listbox" aria-label="检索结果"></div>' +
          '<div class="pal-foot">' +
            '<span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>' +
            '<span><kbd>↵</kbd> 打开</span>' +
            '<span><kbd>ESC</kbd> 关闭</span>' +
          '</div>' +
        '</div>' +
      '</div>');
  }

  var timer = 0;
  function bindPanel() {
    var input = pal.querySelector('#palInput');
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var v = input.value;
      timer = setTimeout(function () { paint(v); }, 110);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIdx + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(activeIdx - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        var list = items();
        if (activeIdx >= 0 && list[activeIdx]) list[activeIdx].click();
      }
    });
    pal.querySelector('#palResults').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.pal-item');
      if (!b) return;
      var go = b.getAttribute('data-go');
      close();
      if (go) location.hash = go;
    });
    pal.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-pal-close]')) close();
    });
  }

  function open() {
    if (!pal) { pal = buildPanel(); document.body.appendChild(pal); bindPanel(); }
    if (!pal.hidden) return;
    lastFocus = document.activeElement && document.activeElement !== document.body
      ? document.activeElement : null;
    pal.hidden = false;
    document.documentElement.classList.add('is-pal');
    var input = pal.querySelector('#palInput');
    input.value = '';
    paint('');
    requestAnimationFrame(function () {
      pal.classList.add('open');
      try { input.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    });
  }

  function close() {
    if (!pal || pal.hidden) return;
    pal.classList.remove('open');
    document.documentElement.classList.remove('is-pal');
    setTimeout(function () {
      if (!pal.classList.contains('open')) pal.hidden = true;
    }, 200);
    if (lastFocus && lastFocus.isConnected) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* 元素已不可聚焦 */ }
    }
    lastFocus = null;
  }

  window.SUIPalette = { open: open, close: close, search: search, index: index };

  /* 全局快捷键：⌘K / Ctrl+K 开关；Esc 关闭（弹层开着时让给弹层） */
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (pal && !pal.hidden) close(); else open();
      return;
    }
    if (e.key === 'Escape' && pal && !pal.hidden) {
      if (document.querySelector('.overlay:not(.closing)')) return;
      e.preventDefault();
      close();
    }
  });

  /* ═══════ 入口绑定（骨架里的按钮 / 播放器上的队列按钮）═══════ */
  var gs = document.getElementById('globalSearch');
  if (gs) gs.addEventListener('click', open);

  var pPrev = document.getElementById('playerPrev');
  var pNext = document.getElementById('playerNext');
  if (pPrev) pPrev.addEventListener('click', function () { window.SUIQueue.prev(); });
  if (pNext) pNext.addEventListener('click', function () { window.SUIQueue.next(); });

  /* 页面里已经渲染好的想听按钮 / 队列计数，在脚本加载完这一刻对齐一次 */
  syncWishUi();
  syncQueueUi();
})();
