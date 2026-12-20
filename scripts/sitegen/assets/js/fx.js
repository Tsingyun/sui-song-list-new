/* ═══════════════════════════════════════════════════════════════════════════
   全站动效引擎 fx.js（v5）
   ───────────────────────────────────────────────────────────────────────────
   为什么要一个引擎：v4 之前每个视图各自挂 scroll 监听、各自 new
   IntersectionObserver、各自写 rAF 数字滚动。同屏三四个监听器各跑各的，
   滚动一快就互相错帧；十几个 observer 各自触发回调，同一帧里出现
   「读布局 → 写样式 → 再读布局」的交替，强制同步布局（layout thrash）
   直接把帧时间顶到 30ms 以上 —— 这就是「滚动时一卡一卡」的来源。

   这里把所有滚动驱动的活收进**一个 rAF 循环**，并且严格分两段：
     ① 读阶段：一帧里把所有 getBoundingClientRect / scrollY 一次取完；
     ② 写阶段：只写 style / class，一个布局都不读。
   读写不交错，浏览器在一帧内只需要一次布局 + 一次绘制。

   四个子系统：
     scroll   滚动驱动（--p 进度、章节高亮、滚动发丝线）
     reveal   进入视口揭示（全站共用一个 IntersectionObserver）
     count    数字滚动（共用一个 rAF 补间器）
     table    数据表格（排序 + FLIP 位移补间 + 条形生长）

   三条纪律：
     · 换页即回收：C.onRoute 里清空页面级任务与 observer，不给旧页面留引用；
     · 标签页隐藏即停：document.hidden 时不排帧；
     · 减弱动效时全部退化成「直接显示终值」，不藏内容。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C = window.SUICore;
  var FX = {};

  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  FX.reduced = reduced;

  /* ═══════ 1. 滚动引擎：单一 rAF，先读后写 ═══════════════════════════════ */
  var tasks = [];
  var rafId = 0;
  var bound = false;

  function frame() {
    rafId = 0;
    var n = tasks.length;
    if (!n || document.hidden) return;

    /* ① 读：全部布局读取集中在这里 */
    var snap = new Array(n);
    var live = new Array(n);
    var i, t, alive = 0;
    for (i = 0; i < n; i++) {
      t = tasks[i];
      if (t.el && !t.el.isConnected) { live[i] = false; continue; }
      live[i] = true;
      alive++;
      snap[i] = t.read ? t.read() : null;
    }

    /* ② 写：只写样式，不读任何布局 */
    for (i = 0; i < n; i++) {
      if (!live[i]) continue;
      if (tasks[i].write) tasks[i].write(snap[i]);
    }

    /* 顺手回收已经离开 DOM 的任务 */
    if (alive !== n) {
      tasks = tasks.filter(function (x) { return !x.el || x.el.isConnected; });
    }
  }

  function schedule() {
    if (!rafId && tasks.length) rafId = requestAnimationFrame(frame);
  }
  function onScroll() { schedule(); }
  function onVisibility() { if (!document.hidden) schedule(); }

  function bind() {
    if (bound) return;
    bound = true;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
  }
  function unbind() {
    if (!bound) return;
    bound = false;
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    document.removeEventListener('visibilitychange', onVisibility);
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  FX.scroll = {
    /* t = { el?, read(), write(snapshot), keep? }
       keep:true 的任务跨路由保留（外壳级的滚动发丝线用）。 */
    add: function (t) {
      tasks.push(t);
      bind();
      schedule();
      return t;
    },
    remove: function (t) {
      var i = tasks.indexOf(t);
      if (i >= 0) tasks.splice(i, 1);
      if (!tasks.length) unbind();
    }
  };

  /* 常用：元素穿过视口全程的 0→1 进度，写到 --p。
     写的是自定义属性而不是 transform —— 具体怎么动交给 CSS 决定，
     引擎只负责「每帧最多写一次」。 */
  FX.progress = function (el, opts) {
    if (!el) return null;
    opts = opts || {};
    var vh = window.innerHeight || 800;
    return FX.scroll.add({
      el: el,
      read: function () {
        var r = el.getBoundingClientRect();
        var span = opts.span || (r.height + vh);
        var p = (vh - r.top) / span;
        return p < 0 ? 0 : (p > 1 ? 1 : p);
      },
      write: function (p) {
        el.style.setProperty('--p', p.toFixed(4));
        if (opts.onWrite) opts.onWrite(p);
      }
    });
  };

  /* 常用：钉住式舞台（外层很高、内层 sticky），进度 = 外层滚掉的比例 */
  FX.pinned = function (outer, pin, opts) {
    if (!outer) return null;
    opts = opts || {};
    return FX.scroll.add({
      el: outer,
      read: function () {
        var r = outer.getBoundingClientRect();
        var pinH = pin ? pin.offsetHeight : (window.innerHeight || 800);
        var span = Math.max(1, r.height - pinH);
        var p = -r.top / span;
        return p < 0 ? 0 : (p > 1 ? 1 : p);
      },
      write: function (p) {
        outer.style.setProperty('--p', p.toFixed(4));
        if (opts.onWrite) opts.onWrite(p);
      }
    });
  };

  /* 页面自己 new 出来的 observer 统一登记在这里，换页时一次断开。
     不登记的后果：observer 回调里闭包握着已离开 DOM 的节点引用，
     换十次页就攒十份旧 DOM，GC 收不掉。 */
  var owned = [];
  function own(o) { owned.push(o); return o; }

  /* ═══════ 2. 揭示：全站共用一个 IntersectionObserver ═══════════════════ */
  var io = null;
  function ensureIO() {
    if (io || !window.IntersectionObserver) return io;
    io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var en = entries[i];
        if (!en.isIntersecting) continue;
        en.target.classList.add('fx-in');
        io.unobserve(en.target);          /* 只触发一次：来回滚不重放 */
      }
    }, { threshold: .1, rootMargin: '0px 0px -8% 0px' });
    return io;
  }

  /* 给容器内命中 selector 的元素挂上「滚到眼前才浮现」。
     opts: limit 只取前 N 个 / stagger 错峰步长（ms，默认由 CSS 的 --fx-i 决定）
           delay 整体延迟 / fallback 兜底毫秒（默认 6000） */
  FX.reveal = function (root, selector, opts) {
    if (!root) return;
    opts = opts || {};
    var els = C.$$(selector, root);
    if (opts.limit) els = els.slice(0, opts.limit);
    els = els.filter(function (el) { return !el.classList.contains('fx-rv'); });
    if (!els.length) return;

    if (reduced() || !window.IntersectionObserver) {
      els.forEach(function (el) { el.classList.add('fx-in'); });
      return;
    }
    var cap = opts.cap || 12;
    var o = ensureIO();
    els.forEach(function (el, i) {
      el.classList.add('fx-rv');
      el.style.setProperty('--fx-i', Math.min(i, cap));
      if (opts.delay != null) el.style.setProperty('--fx-d', opts.delay + 'ms');
      o.observe(el);
    });
    /* 兜底：observer 万一没回调（比如被 display:none 的祖先藏过又显示），
       6 秒后一律显示 —— 宁可少一个动画，也不能把内容永久藏住。 */
    setTimeout(function () {
      els.forEach(function (el) { if (!el.classList.contains('fx-in')) el.classList.add('fx-in'); });
    }, opts.fallback || 6000);
  };

  /* 给一组子元素编号（--fx-i），让 CSS 做错峰。
     用于「整块一起进场、内部依次亮起」的场景（表格行、指标条）。 */
  FX.stagger = function (parent, childSel, cap) {
    if (!parent) return;
    var kids = C.$$(childSel, parent);
    var c = cap || 24;
    for (var i = 0; i < kids.length; i++) {
      kids[i].style.setProperty('--fx-i', Math.min(i, c));
    }
  };

  /* ═══════ 3. 数字滚动：共用一个补间器 ═════════════════════════════════ */
  var counters = [];
  var countRaf = 0;

  function tickCounters(now) {
    countRaf = 0;
    for (var i = counters.length - 1; i >= 0; i--) {
      var c = counters[i];
      if (!c.el.isConnected) { counters.splice(i, 1); continue; }
      var k = Math.min(1, (now - c.t0) / c.dur);
      var e = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k);      /* outExpo */
      c.el.textContent = c.fmt(c.to * e);
      if (k >= 1) counters.splice(i, 1);
    }
    if (counters.length) countRaf = requestAnimationFrame(tickCounters);
  }

  FX.count = function (el, to, opts) {
    if (!el) return;
    opts = opts || {};
    var dur = opts.dur || 1200;
    var fmt = opts.fmt || function (v) { return String(Math.round(v)); };
    if (reduced()) { el.textContent = fmt(to); return; }
    counters.push({ el: el, to: to, dur: dur, t0: performance.now(), fmt: fmt });
    if (!countRaf) countRaf = requestAnimationFrame(tickCounters);
  };

  /* 页面里所有 [data-count] 元素：进入视口才滚一次 */
  var countIO = null;
  FX.countAll = function (root, fmt) {
    if (!root) return;
    var els = C.$$('[data-count]', root);
    if (!els.length) return;
    var f = fmt || function (v) { return Math.round(v).toLocaleString('en-US'); };
    var run = function (el) { FX.count(el, parseFloat(el.dataset.count) || 0, { fmt: f, dur: 1100 }); };
    const motion = document.documentElement.dataset.motion;
    if (motion === 'left' || motion === 'right') {
      // The incoming page snapshot should already show the final totals.
      els.forEach(el => { el.textContent = f(parseFloat(el.dataset.count) || 0); });
      return;
    }
    if (reduced() || !window.IntersectionObserver) { els.forEach(run); return; }
    if (!countIO) {
      countIO = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var el = entries[i].target;
          countIO.unobserve(el);
          run(el);
        }
      }, { threshold: .35 });
    }
    els.forEach(function (el) { countIO.observe(el); });
  };

  /* ═══════ 4. 数据表格：排序 + FLIP 位移 + 条形生长 ═════════════════════
     排序不重排 DOM 动画（那要逐行算高度），而是用 FLIP：
       First  记下每行原来的位置
       Last   重排后量新位置
       Invert 用 transform 把行「瞬移」回原位
       Play   下一帧撤掉 transform，让 CSS transition 把它送过去
     只动 transform，合成器线程就能完成，整段排序不掉帧。 */
  function flipRows(tbody, reorder) {
    var rows = Array.prototype.slice.call(tbody.rows);
    if (!rows.length) { reorder(); return; }
    /* 行太多时不做补间：几百次 getBoundingClientRect 反而比重排更贵 */
    if (rows.length > 240 || reduced() || !tbody.animate) { reorder(); return; }

    var before = new Map();
    rows.forEach(function (r) { before.set(r, r.getBoundingClientRect().top); });

    rows.forEach(row => row.__move?.cancel());
    reorder();

    const moves = [];
    for (const row of tbody.rows) {
      const top = before.get(row);
      const rect = row.getBoundingClientRect();
      if (top == null || Math.abs(top - rect.top) < 1) continue;
      if (Math.min(top, rect.top) > innerHeight || Math.max(top, rect.top) < -rect.height) continue;
      moves.push([row, top - rect.top]);
    }
    moves.forEach(([row, dy]) => {
      row.__move = row.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }],
        { duration: 255, easing: 'cubic-bezier(.2,.72,.18,1)' });
    });
  }

  // 结果跨页或筛选时，仅复制视口内的行，实际表格同步更新，输入焦点始终留在原节点。
  function fadeOldRows(tbody) {
    if (reduced() || !tbody.rows.length || !tbody.animate) return;
    const table = tbody.closest('table');
    const box = table.getBoundingClientRect();
    if (box.top > innerHeight || box.bottom < 0) return;
    const visible = Array.from(tbody.rows).filter(row => {
      const r = row.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight;
    });
    if (!visible.length) return;
    table.__ghost?.remove();
    const ghost = table.cloneNode(false);
    ghost.removeAttribute('id');
    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    const first = visible[0].getBoundingClientRect();
    Object.assign(ghost.style, { position: 'fixed', pointerEvents: 'none', zIndex: 2,
      left: box.left + 'px', top: first.top + 'px', width: box.width + 'px', margin: 0 });
    const body = ghost.createTBody();
    for (const row of visible) body.append(row.cloneNode(true));
    ghost.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    Array.from(visible[0].cells).forEach((cell, i) => {
      body.rows[0].cells[i].style.width = cell.getBoundingClientRect().width + 'px';
    });
    table.__ghost = ghost;
    document.body.append(ghost);
    ghost.querySelectorAll('tr').forEach(row => { row.style.animation = 'none'; });
    const out = ghost.animate([{ opacity: .75 }, { opacity: 0, transform: 'translateY(-6px)' }],
      { duration: 125, easing: 'ease-out' });
    out.onfinish = () => {
      ghost.remove();
      if (table.__ghost === ghost) table.__ghost = null;
    };
  }

  /* 按 key 缓存复用行节点地重填表体。
     · 同一批 key、只是顺序变了 → 复用节点 + FLIP，行滑到新位置；
     · key 集合变了（搜索 / 翻页）→ 新节点直接插入，不做补间。
     缓存存在 tbody 上（tbody.__fxCache），调用方负责在「内容语义变了」
     （例如搜索词变了要高亮重算）时把它置空。 */
  FX.fill = function (tbody, items, keyOf, build) {
    if (!tbody) return;
    var cache = tbody.__fxCache;
    if (!cache) cache = tbody.__fxCache = new Map();

    var order = [];
    var seen = new Set();
    var fresh = 0;                      /* 本次新建了多少行 —— >0 说明 key 集合变了 */
    for (var i = 0; i < items.length; i++) {
      var k = keyOf(items[i]);
      var node = cache.get(k);
      if (!node) {
        node = build(items[i]);
        node.__fxKey = k;
        cache.set(k, node);          /* 关键：缓存起来，下次同 key 才可能复用 */
        fresh++;
      }
      seen.add(k);
      order.push(node);
    }
    cache.forEach(function (v, kk) { if (!seen.has(kk)) cache.delete(kk); });

    /* 顺序与现状完全一致就别动 DOM */
    var same = order.length === tbody.rows.length;
    if (same) {
      for (var j = 0; j < order.length; j++) {
        if (tbody.rows[j] !== order[j]) { same = false; break; }
      }
    }
    if (same) return;

    var revealed = !!(tbody.closest && tbody.closest('table') &&
      tbody.closest('table').classList.contains('fx-in'));

    if (fresh === 0 && order.length === tbody.rows.length) {
      /* 同一批行、只是顺序变了 → FLIP，行滑到新位置 */
      flipRows(tbody, function () {
        order.forEach(function (n) { tbody.appendChild(n); });
      });
      return;
    }

    /* 追加一批（懒加载的「继续载入」）：现有行恰好是新顺序的前缀 → 只接上新行。
       不能落到下面的「整批换掉」—— 那条会先 tbody.textContent = '' 再塞回来，
       屏幕上就是实打实的一下空白（行先没了再出现），滚动位置也会被顶偏。 */
    if (tbody.rows.length && fresh === order.length - tbody.rows.length) {
      var prefix = true;
      for (var q = 0; q < tbody.rows.length; q++) {
        if (tbody.rows[q] !== order[q]) { prefix = false; break; }
      }
      if (prefix) {
        var have = tbody.rows.length;
        var add = document.createDocumentFragment();
        for (var m = have; m < order.length; m++) {
          if (revealed) {
            order[m].classList.remove('fx-in');
            order[m].classList.add('fx-row-new');
            order[m].style.setProperty('--fx-i', Math.min(m - have, 12));
          }
          add.appendChild(order[m]);
        }
        tbody.appendChild(add);
        return;
      }
    }

    /* key 集合变了（搜索 / 换页 / 换排序后翻到另一批歌）→ 整批换掉。
       旧行必须清干净：只 append 新行会把上一批留在表里（实测 50 → 97 行）。
       换掉时给新行一个很短的错峰入场，让「结果刷新」看得见但不拖沓。 */
    if (revealed) fadeOldRows(tbody);
    tbody.textContent = '';
    var frag = document.createDocumentFragment();
    order.forEach(function (n, idx) {
      if (revealed) {
        n.classList.remove('fx-in');
        n.classList.add('fx-row-new');
        n.style.setProperty('--fx-i', Math.min(idx, 12));
      }
      frag.appendChild(n);
    });
    tbody.appendChild(frag);
  };

  function cellValue(row, idx) {    var cell = row.cells[idx];
    if (!cell) return '';
    if (cell.dataset.v !== undefined) return cell.dataset.v;
    return (cell.textContent || '').trim();
  }

  function compare(a, b, type) {
    if (type === 'num') {
      var x = parseFloat(a), y = parseFloat(b);
      if (isNaN(x)) x = -Infinity;
      if (isNaN(y)) y = -Infinity;
      return x - y;
    }
    return String(a).localeCompare(String(b), 'zh-Hans-CN');
  }

  /* 接管一张表：<th data-sort data-type="num|text|date"> 可点可键盘操作。
     单元格可用 data-v 给出排序用的真实值（避免从格式化文本里反解）。 */
  FX.table = function (table, opts) {
    if (!table || table.__fxTable) return;
    table.__fxTable = true;
    opts = opts || {};
    var tbody = table.tBodies[0];
    if (!tbody) return;

    /* 记下原始顺序，作为次级排序键 —— 相同值不会随机跳来跳去 */
    Array.prototype.forEach.call(tbody.rows, function (r, i) { r.__fxOrd = i; });

    var heads = C.$$('th[data-sort]', table);
    if (!heads.length) return;

    function sortBy(th) {
      var idx = Array.prototype.indexOf.call(th.parentNode.children, th);
      var cur = th.getAttribute('aria-sort');
      var dir;
      if (cur === 'ascending') dir = 'descending';
      else if (cur === 'descending') dir = 'ascending';
      else dir = (th.dataset.type === 'num' || th.dataset.type === 'date') ? 'descending' : 'ascending';

      heads.forEach(function (h) { if (h !== th) h.removeAttribute('aria-sort'); });
      th.setAttribute('aria-sort', dir);

      var type = th.dataset.type || 'text';
      var sign = dir === 'ascending' ? 1 : -1;
      flipRows(tbody, function () {
        var rows = Array.prototype.slice.call(tbody.rows);
        rows.sort(function (a, b) {
          var c = compare(cellValue(a, idx), cellValue(b, idx), type) * sign;
          return c || (a.__fxOrd - b.__fxOrd);
        });
        rows.forEach(function (r) { tbody.appendChild(r); });
      });
      if (opts.onSort) opts.onSort(th, dir);
    }

    heads.forEach(function (th) {
      th.setAttribute('tabindex', '0');
      th.setAttribute('role', 'columnheader');
      if (!th.querySelector('.tbl-sort-ind')) {
        var ind = document.createElement('span');
        ind.className = 'tbl-sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        th.appendChild(ind);
      }
      th.addEventListener('click', function () { sortBy(th); });
      th.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(th); }
      });
    });
  };

  /* 一页里的所有表：挂排序 + 进入视口时整表揭示（行与条形一起长出来） */
  FX.tables = function (root) {
    if (!root) return;
    C.$$('table.tbl', root).forEach(function (t) {
      FX.table(t);
      FX.stagger(t.tBodies[0] || t, 'tr', 24);
    });
    FX.revealTables(root);
  };

  /* 表格揭示：表进入视口那一刻，表体里还没亮过的行一起亮起、条形一起长出来。
     只触发一次；行节点被 FX.fill 复用时不会重放（class 一直在）。 */
  FX.revealTables = function (root) {
    if (!root) return;
    var tables = C.$$('table.tbl', root);
    if (!tables.length) return;

    var show = function (t) {
      if (t.classList.contains('fx-in')) return;
      t.classList.add('fx-in');
      var rows = t.tBodies[0] ? t.tBodies[0].rows : [];
      for (var i = 0; i < rows.length; i++) {
        if (!rows[i].classList.contains('fx-in')) rows[i].classList.add('fx-in');
      }
    };

    if (reduced() || !window.IntersectionObserver) { tables.forEach(show); return; }

    var o = own(new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        o.unobserve(entries[i].target);
        show(entries[i].target);
      }
    /* ⚠️ threshold 必须是 0（v6 修）：表格是「50 行」的高元素，首屏只露出
       两三行 ≈ 全表面积的 4%，永远达不到 .05 的阈值 —— 于是整张表一直是
       `fx-rv` 而没 `fx-in`，行全是 opacity:0。用户看到的是一个只有表头、
       下面全空的页面，要等 6s 兜底定时器才亮。
       触发语义本来就是「表进入视口那一刻」，任何像素相交都算，threshold 0 才对。 */
    }, { threshold: 0, rootMargin: '0px 0px -6% 0px' }));
    tables.forEach(function (t) { o.observe(t); });
    /* 兜底：observer 没回调也不能把整张表永久藏住 */
    setTimeout(function () { tables.forEach(show); }, 6000);
  };

  /* ═══════ 5. SVG 描线：折线/路径从无到有画出来 ═══════════════════════ */
  FX.draw = function (svg, opts) {
    if (!svg) return;
    opts = opts || {};
    var shapes = C.$$('path, polyline', svg);
    if (!shapes.length) return;
    var restore = [];

    var done = function () {
      shapes.forEach(function (s, i) {
        var len = s.__fxLen;
        if (!len) return;
        s.style.transition = 'stroke-dashoffset ' + (opts.dur || 1300) + 'ms cubic-bezier(.16,1,.3,1) ' +
          (i * (opts.stagger || 0)) + 'ms';
        s.style.strokeDashoffset = '0';
      });
      /* 描完把虚线样式还回去（多留 80ms 余量，别在过渡末尾抢） */
      restore.forEach(function (r) {
        setTimeout(function () {
          if (!r.s.isConnected) return;
          r.s.style.transition = 'none';
          r.s.style.strokeDasharray = r.dash;
          r.s.style.strokeDashoffset = '0';
        }, r.t);
      });
    };

    if (reduced() || !window.IntersectionObserver) return;   /* 减弱动效：保持原样直接可见 */

    /* 记住每条线原本的虚线样式（「新歌数」那条是 4 3 的虚线）。
       描线期间必须把 dasharray 换成整段长度才能「从无到有」，
       画完之后原样还回去 —— 不还的话虚线就永久变成实线了。 */
    shapes.forEach(function (s, i) {
      var len = 0;
      try { len = s.getTotalLength(); } catch (e) { len = 0; }
      if (!len) return;
      s.__fxLen = len;
      var dash = '';
      try { dash = getComputedStyle(s).strokeDasharray || ''; } catch (e) { dash = ''; }
      /* 面积图这类没有描边的形状：computed 值是 "none"，不必还原 */
      if (dash && dash !== 'none') restore.push({ s: s, dash: dash, t: (opts.dur || 1300) + i * (opts.stagger || 0) + 80 });
      s.style.transition = 'none';
      s.style.strokeDasharray = len.toFixed(1);
      s.style.strokeDashoffset = len.toFixed(1);
    });

    var o = own(new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        o.disconnect();
        void svg.getBoundingClientRect();     /* 提交起始态 */
        done();
      }
    }, { threshold: .25 }));
    o.observe(svg);
    svg.__fxDrawIO = o;
  };

  /* ═══════ 6. 巨型标题逐字拆开（--n 错峰）═════════════════════════════ */
  FX.split = function (el) {
    if (!el || el.__fxSplit) return;
    el.__fxSplit = true;
    var text = el.textContent || '';
    if (!text) return;
    el.setAttribute('aria-label', text);
    var frag = document.createDocumentFragment();
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = document.createElement('i');
      s.textContent = ch;
      s.style.setProperty('--n', i);
      frag.appendChild(s);
    });
    el.textContent = '';
    el.appendChild(frag);
  };

  /* ═══════ 7. 章节导航轨（内页通用）═════════════════════════════════════
     chapters: [{ id, no, cn }]。用 button 而不是 <a href="#…">：
     改 hash 会触发路由重渲，等于把页面换掉。 */
  FX.rail = function (container, chapters) {
    if (!container || !chapters || !chapters.length) return;
    var rail = container.querySelector('.ch-rail');
    if (!rail) return;
    var items = Array.prototype.slice.call(rail.querySelectorAll('.rail-item'));
    var head = document.querySelector('.site-head');
    var headH = head ? head.getBoundingClientRect().height : 60;

    items.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var el = document.getElementById(btn.dataset.target);
        if (!el) return;
        var y = el.getBoundingClientRect().top + window.scrollY - headH + 1;
        window.scrollTo({ top: Math.max(0, y), behavior: reduced() ? 'auto' : 'smooth' });
      });
    });

    // A fixed rail can straddle the dark header and the paper below it.
    const plates = Array.from(container.querySelectorAll('.pg-head, .pg-plate, .plate'));
    if (plates.length) {
      FX.scroll.add({
        el: rail,
        read() {
          if (!rail.getClientRects().length) return [];
          const bounds = plates.map(plate => plate.getBoundingClientRect());
          return items.map(item => {
            const rect = item.getBoundingClientRect();
            const x = rect.right - rect.width / 2;
            const y = rect.top + rect.height / 2;
            return bounds.some(box => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);
          });
        },
        write(tones) {
          tones.forEach((dark, index) => items[index].classList.toggle('on-plate', dark));
        }
      });
    }

    if (!window.IntersectionObserver) return;
    /* own()：登记进换页回收表。原来这里直接 new 了一个从不 disconnect 的
       observer，回调闭包握着已离开 DOM 的章节节点，换十次页就攒十份。 */
    var io2 = own(new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        items.forEach(function (b) {
          var on = b.dataset.target === id;
          b.classList.toggle('is-on', on);
          if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 }));
    chapters.forEach(function (c) {
      var el = document.getElementById(c.id);
      if (el) io2.observe(el);
    });
  };

  /* 导航轨的 HTML（内页与首页共用同一套样式） */
  FX.railHtml = function (chapters) {
    return '<nav class="ch-rail" aria-label="章节导航">' + chapters.map(function (c, i) {
      return '<button type="button" class="rail-item' + (i === 0 ? ' is-on' : '') + '"' +
        ' data-target="' + c.id + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' +
        '<i>' + c.no + '</i><b>' + c.cn + '</b><span class="rail-line"></span></button>';
    }).join('') + '</nav>';
  };

  /* ═══════ 8. 外壳：滚动发丝线 ═════════════════════════════════════════
     顶栏下沿一条 2px 绯红发丝，按整页滚动进度 scaleX。
     跨路由常驻（keep），换页不用重建。 */
  FX.chrome = function () {
    if (document.getElementById('fxScrollLine')) return;
    var bar = document.createElement('div');
    bar.id = 'fxScrollLine';
    bar.className = 'fx-scroll-line';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    FX.scroll.add({
      keep: true,
      read: function () {
        var h = document.documentElement;
        var max = h.scrollHeight - h.clientHeight;
        return max > 0 ? (window.scrollY || h.scrollTop || 0) / max : 0;
      },
      write: function (p) {
        bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      }
    });
  };

  /* ═══════ 9. 换页回收 ════════════════════════════════════════════════ */
  FX.reset = function () {
    tasks = tasks.filter(function (t) { return t.keep; });
    counters.length = 0;
    if (io) { io.disconnect(); io = null; }
    if (countIO) { countIO.disconnect(); countIO = null; }
    for (var i = 0; i < owned.length; i++) {
      try { owned[i].disconnect(); } catch (e) { /* 已断开 */ }
    }
    owned.length = 0;
    if (!tasks.length) unbind();
  };
  C.onRoute(FX.reset);

  /* ── 描边宽度对齐整数设备像素 ──────────────────────────────────────
     镂空大字的描边是「一根线」，对亚像素覆盖量极其敏感：
     非整数宽度在 125% 缩放下是 1.875 个物理像素、150% 下是 2.25 个，
     非整数时轮廓沿线的覆盖量在 1/2/3px 之间跳 —— 笔画就会忽粗忽细、
     弧线上出现方格阶梯（实测 150% 下 S 的弧最明显）。
     把宽度取整到**物理像素**（k / dpr）后覆盖量恒定，粗细就均匀了。

     基准值是整数 2px，100% / 200% 屏本身就落在物理像素边界上，
     保持设计值不动；只有非整数 DPR 才换算。
     DPR 变化（跨屏拖窗、浏览器缩放）不一定触发 resize，
     所以每次 resize 都重算，靠 lastDpr 比较避免无谓的写样式。 */
  var STROKES = [['--stroke-lg', 2], ['--stroke-sm', 1], ['--stroke-xs', .8]];
  var lastDpr = 0;
  function alignStrokes() {
    var dpr = window.devicePixelRatio || 1;
    if (dpr === lastDpr) return;
    lastDpr = dpr;
    var integral = Math.abs(dpr - Math.round(dpr)) < 0.05;
    var root = document.documentElement;
    for (var i = 0; i < STROKES.length; i++) {
      var key = STROKES[i][0], base = STROKES[i][1], w = base;
      if (!integral) w = Math.max(1, Math.round(base * dpr)) / dpr;
      root.style.setProperty(key, w.toFixed(3) + 'px');
    }
  }
  alignStrokes();
  window.addEventListener('resize', alignStrokes);

  window.SUIFx = FX;
})();
