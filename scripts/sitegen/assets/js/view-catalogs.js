/* ═══════ 视图：常唱金曲 / 语言分类 / 原唱分类（v5 舞台版面）═══════
   三页都是「按某个维度把曲库切开」，所以版面同构：
     黑场页头（一个巨型锚点 = 这一类的数量）
       → 指标条
       → 数据表（可排序 / 条形 / FLIP）
   差别只在切法：常唱按次数、语言按语种、原唱按人。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;

  function drawPager(box, total, totalPages, state, onPage) {
    if (window.SUIPager) window.SUIPager.render(box, total, totalPages, state, onPage);
  }

  /* ─── 常唱金曲 ─── */
  function renderFrequent(params, container) {
    var S = window.SUI.songs.stats;
    var all = D.songs().filter(function (s) { return s.count >= 5; });
    var n10 = all.filter(function (s) { return s.count >= 10; }).length;
    var n20 = all.filter(function (s) { return s.count >= 20; }).length;
    var top = all.slice().sort(function (a, b) { return b.count - a.count; })[0];
    var PAGE = 50;

    var state = {
      q: params.q || '',
      sort: 'count-desc',
      page: Math.max(1, parseInt(params.page, 10) || 1)
    };

    container.innerHTML =
      P.head({
        compact: true,
        no: 'ARCHIVE 03 / 08',
        kicker: 'HITS · 5+',
        cn: '常唱金曲',
        en: 'HITS',
        sub: '唱过五次以上的曲目',
        stats: [
          { v: D.fmtInt(S.performances), k: '次演唱' },
          { v: String(n10), k: '首 10 次以上' }
        ],
        anchor: { v: D.fmtInt(all.length), count: all.length, unit: '首常唱', sub: '占全部曲目 ' + (all.length / S.total * 100).toFixed(1) + '%' },
        lede: '这 ' + D.fmtInt(all.length) + ' 首里，有 <b class="mono">' + n10 + '</b> 首被唱了 10 次以上。' +
          (top ? '<br>最高的是《' + esc(top.name) + '》，<b class="mono">' + top.count + '</b> 次。' : ''),
        actions: [
          { label: '← 歌曲', href: C.buildHash('songs') },
          { label: '完整歌单 →', href: C.buildHash('songs', { section: 'list' }) }
        ]
      }) +

      '<div class="pg-main">' +
      P.sec('01', 'FREQUENCY', '演唱频次') +
      P.kpi([
        { k: '常唱 (5+)', v: D.fmtInt(all.length), count: all.length, note: '占曲目总数 ' + (all.length / S.total * 100).toFixed(1) + '%' },
        { k: '10 次以上', v: String(n10), count: n10, note: '真正的「点到熟」' },
        { k: '20 次以上', v: String(n20), count: n20, note: '常驻曲目' },
        { k: '最高纪录', v: top ? String(top.count) : '—', count: top ? top.count : null, note: top ? esc(top.name) : '' }
      ]) +
      '<div class="tbl-tools">' +
      '<div class="search"><input id="freqSearch" type="search" placeholder="搜索常唱金曲…" value="' + esc(state.q) + '" aria-label="搜索常唱金曲"></div>' +
      '<span class="tbl-meta" id="freqMeta"></span>' +
      '</div>' +
      P.songTable({ id: 'freqTable', sort: state.sort, caption: 'HITS · 演唱 5 次以上' }) +
      '<div class="pager" id="freqPager"></div>' +
      P.note('弹幕点到手熟，小岁也唱到嘴熟。') +
      '</div>';

    var input = container.querySelector('#freqSearch');
    var table = container.querySelector('#freqTable');

    function draw() {
      var kw = state.q.trim().toLowerCase();
      var list = all.slice();
      if (kw) list = list.filter(function (s) {
        return s.name.toLowerCase().indexOf(kw) !== -1 ||
          (s.artist || '').toLowerCase().indexOf(kw) !== -1 ||
          ((s.artists || []).join(' ')).toLowerCase().indexOf(kw) !== -1 ||
          (s.t || '').toLowerCase().indexOf(kw) !== -1 ||
          D.matchEn(s, kw);
      });
      sortList(list, state.sort);
      var totalPages = Math.max(1, Math.ceil(list.length / PAGE));
      if (state.page > totalPages) state.page = totalPages;
      P.fillSongs(table, list.slice((state.page - 1) * PAGE, state.page * PAGE), { query: state.q });
      drawPager(container.querySelector('#freqPager'), list.length, totalPages, state, function () { draw(); });
      container.querySelector('#freqMeta').textContent = '共 ' + list.length + ' 首';
    }

    function setSort(v) {
      state.sort = v; state.page = 1;
      container.querySelectorAll('#freqTable th[data-sort]').forEach(function (th) {
        th.removeAttribute('aria-sort');
      });
      draw();
    }

    bindSort(container, '#freqTable', function (th) {
      var k = P.sortKeyOf(th);
      if (!k) return;
      setSort(k.value);
      /* 排序后的指示线落在被点的那一列上 */
      th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
    });

    draw();
    P.mount(container);

    var commit = C.debounce(function () {
      var v = input.value.trim();
      if (v === state.q) return;
      state.q = v; state.page = 1;
      draw();
      C.replaceQuiet('frequent', { q: state.q, page: state.page });
    }, 220);
    input.addEventListener('input', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      commit();
    });
    input.addEventListener('compositionend', function () { commit(); });
  }

  /* 表格排序键 → 实际比较器（常唱 / 语言两页共用）。键形如 `<列>-asc|desc`。 */
  function sortList(list, key) {
    var m = /^(name|artist|lang|count|last)-(asc|desc)$/.exec(key || '');
    var col = m ? m[1] : 'count';
    var sign = (m && m[2] === 'asc') ? 1 : -1;
    var cmpName = function (a, b) { return a.name.localeCompare(b.name, 'zh'); };
    var get = {
      name: function (s) { return s.name; },
      artist: function (s) { return s.artist || '~'; },
      lang: function (s) { return s.lang || '~'; },
      count: function (s) { return s.count; },
      last: function (s) { return s.last || ''; }
    }[col];
    list.sort(function (a, b) {
      if (col === 'last') {
        /* 没有日期的行永远排最后，不跟着方向翻到最前面去 */
        var ea = !a.last, eb = !b.last;
        if (ea !== eb) return ea ? 1 : -1;
      }
      var x = get(a), y = get(b);
      var c = (typeof x === 'number' && typeof y === 'number')
        ? (x - y)
        : String(x).localeCompare(String(y), 'zh');
      return c * sign || cmpName(a, b);
    });
  }

  function bindSort(container, sel, onSort) {
    container.querySelectorAll(sel + ' th[data-sort]').forEach(function (th) {
      th.setAttribute('tabindex', '0');
      if (!th.querySelector('.tbl-sort-ind')) {
        var ind = document.createElement('span');
        ind.className = 'tbl-sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        th.appendChild(ind);
      }
      th.addEventListener('click', function () { onSort(th); });
      th.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSort(th); }
      });
    });
  }

  /* ─── 语言分类 ─── */
  /* 懒加载节奏：中文 701 / 日语 395 / 英文 68 / 韩语 8，合计 1172 行。
     旧实现是「innerHTML 一次把四张表全部建完」：首开要等主线程插完所有行，
     屏幕外的三张表也照建不误；滚到那里时主线程正忙 —— 于是先看到一片空白。
     现在表壳先出（标题与表头立刻可见），行按「滚到附近」分批长出来：
       · 表头进到视口下方 600px → 第一批 48 行（同步建，十几毫秒，不闪载入态）
       · 之后每批 120 行：脚注里有「继续载入」按钮，滚到脚注也会自动续
       · 到底 → 「已全部载入」；出错 → 脚注给「重试」，已建成的行一条不丢
     ⚠️ 两个方向的判据必须分开（踩过）：
       · 批次只在**脚注还在视口里或下方**时才自动续。脚注已滚到视口上方，说明用户
         正往上走 —— 这时在他背后塞行，只会把页面往下抽一大截（实测抽了 9360px）。
       · 表整个在视口上方时不要 arm，等用户再滚下来；同一件事的重演。
     追加一律走 FX.fill 的「前缀追加」分支，不清表体 —— 这是「不闪一下」的关键。 */
  var LAZY_FIRST = 48;        /* 第一批：铺满一屏多就够，别抢首屏主线程 */
  /* 之后每批 60 行：120 行要在主线程上花 67ms（4 倍降速下 520ms，滚动时会顿一下），
     60 行约 33ms —— 一批正好铺满五屏，再往下滚一次就能续上。 */
  var LAZY_STEP = 60;
  var lazyTables = [];        /* 本页的表，换页时统一拆掉 */
  var jumpLock = null;        /* 跳转到某个语种期间，别的表不许自动长高（会把落点顶偏） */
  /* 每个滚动手势只允许自动续一批。没有这道闸，浏览器的滚动锚定补偿会把脚注
     「钉」在屏幕里，续完一批它还在原地 → 下一帧又续 → 一口气把整张表塞满。 */
  var scrollTick = 0;

  C.onRoute(function () {
    for (var i = 0; i < lazyTables.length; i++) {
      try { lazyTables[i].destroy(); } catch (e) { /* 已经拆过 */ }
    }
    lazyTables = [];
    jumpLock = null;
  });

  /* 一个被动滚动监听管所有表：rAF 节流，只读 rect，不写样式 */
  var lazyScrollBound = false;
  function bindLazyScroll() {
    if (lazyScrollBound) return;
    lazyScrollBound = true;
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        scrollTick++;
        for (var i = 0; i < lazyTables.length; i++) {
          try { lazyTables[i].check(); } catch (e) { /* 单张表出错不该拖住别的表 */ }
        }
      });
    }, { passive: true });
  }

  /* 一张语言表的懒加载器。所有状态只写在脚注里，表体只负责长行。
     返回 { arm, reset, sortTo, check, destroy }。 */
  function mountLazyLangTable(table, foot, all) {
    var tbody = table.tBodies[0];
    var total = all.length;
    var maxCount = 1;
    for (var i = 0; i < total; i++) if (all[i].count > maxCount) maxCount = all[i].count;

    var state = { sort: 'count-desc', limit: 0, armed: false, busy: false, error: false, seq: 0, seenTick: 0 };
    var cacheKey = '', cacheList = null;
    var self = {};

    /* 排序结果按 key 缓存：翻批时不重排全库 */
    function sorted() {
      if (cacheList && cacheKey === state.sort) return cacheList;
      cacheList = all.slice();
      sortList(cacheList, state.sort);
      cacheKey = state.sort;
      return cacheList;
    }

    function drawFoot() {
      var n = Math.min(state.limit, total);
      if (!total) {
        foot.dataset.state = 'empty';
        foot.innerHTML = '<p class="tb-note empty">这一类还没有收录曲目</p>';
        return;
      }
      if (state.error) {
        foot.dataset.state = 'error';
        foot.innerHTML = '<p class="tb-note">这一段没载完 —— 已显示 <b class="num">' + n +
          '</b> / ' + total + ' 首</p>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-tb="retry">重试</button>';
        return;
      }
      if (state.busy) {
        foot.dataset.state = 'loading';
        foot.innerHTML = '<p class="tb-note is-loading">正在载入' + (n ? '更多' : '') + '曲目…</p>';
        return;
      }
      if (n >= total) {
        foot.dataset.state = 'end';
        foot.innerHTML = '<p class="tb-note">已全部载入 · <b class="num">' + total + '</b> 首</p>';
        return;
      }
      if (!state.armed) {
        foot.dataset.state = 'idle';
        foot.innerHTML = '<p class="tb-note">共 <b class="num">' + total + '</b> 首 · 滚到这里自动载入</p>';
        return;
      }
      foot.dataset.state = 'more';
      foot.innerHTML = '<p class="tb-note">已显示 <b class="num">' + n + '</b> / ' + total + ' 首</p>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-tb="more">继续载入 ' +
        Math.min(LAZY_STEP, total - n) + ' 首 ↓</button>';
    }

    /* 钉住视口：追加行会让浏览器做「滚动锚定」补偿，把视口自己往下滑一截
       （实测 120 行长在折线附近，scrollY 被拽了 10238px）。既然新行是长在
       用户已经看到的最后一行**下面**，视口就不该动 —— 记下位置，画完补回去。 */
    function paintPinned(upto) {
      var y = window.scrollY;
      paint(upto);
      if (Math.abs(window.scrollY - y) < 2) return;
      var de = document.documentElement, prev = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto';
      window.scrollTo(0, y);
      de.style.scrollBehavior = prev;
    }

    /* 画前 upto 行。行节点由 FX.fill 的缓存复用，追加时只接新行（不清表体）。 */
    function paint(upto) {
      var list = sorted();
      upto = Math.min(upto, total);
      /* maxCount 传全量最大值：分批载入不能让条形宽度一批一批地重新标定 */
      P.fillSongs(table, list.slice(0, upto), { lang: false, maxCount: maxCount });
      /* 播放队列给全量 —— 只塞已显示的那批，点了第 49 首「下一首」就没了 */
      tbody.__suiSongs = list;
      state.limit = upto;
    }

    function loadNext() {
      if (state.busy || state.error || !total || state.limit >= total) return;
      var seq = state.seq;
      var want = Math.min(total, state.limit + (state.limit ? LAZY_STEP : LAZY_FIRST));
      state.busy = true;
      drawFoot();                                   /* 先把「载入中」落上屏，再去做重活 */
      requestAnimationFrame(function () {
        /* seq 变了 = 期间换过排序 / 换过分类 → 这一批作废，绝不错接进新表 */
        if (seq !== state.seq || !document.documentElement.contains(table)) return;
        try {
          paintPinned(want);
          state.error = false;
        } catch (err) {
          state.error = true;                       /* 半路失败：已建成的行留着，脚注给重试 */
        }
        state.busy = false;
        drawFoot();
      });
    }

    /* 第一批不等：滚到附近就同步建好，用户不会看到「先转圈再出行」。
       ⚠️ 必须幂等 —— 跳转时会再调一次，若每次都从 0 画起，表会从 528 行缩回 48 行。 */
    function arm() {
      if (state.armed || state.busy) { drawFoot(); return; }
      state.armed = true;
      if (!total || state.limit >= total) { drawFoot(); return; }
      state.busy = true;
      try {
        paintPinned(Math.min(total, state.limit + LAZY_FIRST));
        state.error = false;
      } catch (err) {
        state.error = true;
      }
      state.busy = false;
      drawFoot();
    }

    /* 重置状态机（不拆内容）：作废在路上的批次、清掉错误标记。
       换语种 / 换排序都走这里 —— 迟到的 rAF 靠 seq 自己退出，不会错接进新表。 */
    function reset() {
      state.seq++;
      state.busy = false;
      state.error = false;
      drawFoot();
    }

    function sortTo(value) {
      if (!value || value === state.sort) return;
      reset();
      state.sort = value;
      cacheList = null;
      /* 已经看了多少行就还给多少行：排序是重排，不是把表收回去重来 */
      if (state.limit) {
        try { paint(state.limit); } catch (err) { state.error = true; }
      }
      drawFoot();
    }

    /* 滚动时的唯一判据。三件事都踩过，别简化：
       ① 只在「脚注到了视口下沿」时续 —— 新行插在折线附近，用户已经看到的行不动，
          也就不会触发浏览器的滚动锚定补偿（那东西会把视口自己往下拽一大截）；
       ② 脚注已经滚到视口上方 = 用户正往上走，这时塞行是在他背后动页面，不续；
       ③ 一个滚动手势只续一批（seenTick）：浏览器把脚注补偿性钉在屏幕里时，
          条件②③都成立，没有③就会一口气把整张表载完。 */
    function check() {
      if (jumpLock && jumpLock !== self) return;
      if (!state.armed) {
        var tr = table.getBoundingClientRect();
        /* 表头进到视口下方 600px 就立起来；整张表已经在视口上方就不必动 */
        if (tr.bottom > 0 && tr.top < window.innerHeight + 600) arm();
        return;
      }
      if (state.busy || state.error || !total || state.limit >= total) return;
      if (state.seenTick === scrollTick) return;
      var vh = window.innerHeight;
      var top = foot.getBoundingClientRect().top;
      /* 视口下沿 -400 ~ +120 这一段：到了就续，太早/太晚都不动 */
      if (top < vh - 400 || top > vh + 120) return;
      state.seenTick = scrollTick;
      loadNext();
    }

    foot.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tb]');
      if (!b) return;
      if (b.dataset.tb === 'retry') state.error = false;
      loadNext();                                   /* 重试与继续载入同一条路：limit 没动，不会重复 */
    });

    self.check = check;
    self.arm = arm;
    self.reset = reset;
    self.sortTo = sortTo;
    self.destroy = function () { state.seq++; };

    drawFoot();
    return self;
  }

  function renderLanguages(params, container) {
    var langs = window.SUI.songs.langs;
    var S = window.SUI.songs.stats;
    var top = langs[0] || { lang: '—', count: 0 };
    var topN = top.count || 1;

    container.innerHTML =
      P.head({
        compact: true,
        no: 'ARCHIVE 04 / 08',
        kicker: 'BY LANGUAGE',
        cn: '语言分类',
        en: 'LANGUAGES',
        sub: '一只小鸟学会了几种语言',
        stats: [{ v: D.fmtInt(S.total), k: '首收录' }],
        anchor: { v: String(langs.length), count: langs.length, unit: '种语言', sub: '最多的是 ' + top.lang },
        /* 比例直接从 langs 现算（不写死数字），曲库一变文案跟着变 */
        lede: (langs.length
          ? langs.slice(0, 2).map(function (l) {
            return esc(l.lang) + ' <b>' + Math.round(l.count / (S.total || 1) * 100) + '%</b>';
          }).join('、') + (langs.length > 2
            ? '，其余是' + langs.slice(2).map(function (l) { return esc(l.lang); }).join('、') + '。'
            : '。')
          : '') +
          '<br>语种按<b>原唱艺术家的国籍</b>归档，与歌名写着哪种文字无关：翻唱、音综、改名都不影响归属。',
        actions: [
          { label: '← 歌曲', href: C.buildHash('songs') },
          { label: '完整歌单 →', href: C.buildHash('songs', { section: 'list' }) }
        ]
      }) +

      '<div class="pg-main">' +
      P.sec('01', 'DISTRIBUTION', '语种分布') +
      (langs.length
        ? '<div class="mbar-list">' + langs.map(function (l, i) {
          var w = (l.count / topN).toFixed(3);
          return '<a class="mbar" href="#lang-' + esc(l.lang) + '" data-lang-jump="' + esc(l.lang) + '">' +
            '<span class="mbar-idx">' + P.pad2(i + 1) + '</span>' +
            '<span class="mbar-name">' + esc(l.lang) +
            '<i>' + (l.count / (S.total || 1) * 100).toFixed(1) + '% 的曲目</i></span>' +
            '<span class="tbar"><i style="--w:' + w + '"></i></span>' +
            '<span class="mbar-val"><b>' + l.count + '</b>首</span>' +
            '</a>';
        }).join('') + '</div>' +
        P.note('一只小鸟学会了 <b class="num">' + langs.length + '</b> 种语言的歌；其中 <b>' + esc(top.lang) +
          '</b> 最多，共 <b class="num">' + top.count + '</b> 首。')
        : '') +

      (langs.length
        ? langs.map(function (l, i) {
          return P.sec(P.pad2(i + 2), 'SET · ' + l.count, l.lang) +
            '<div class="tbl-wrap"><table class="tbl" id="langTable-' + i + '" data-lang="' + esc(l.lang) + '">' +
            '<caption>' + esc(l.lang) + ' · ' + l.count + ' 首</caption>' +
            '<thead><tr><th class="col-idx" aria-label="序号">#</th>' +
            '<th data-sort="name" data-type="text" class="col-name">歌名</th>' +
            '<th data-sort="artist" data-type="text" class="col-artist">原唱</th>' +
            '<th data-sort="count" data-type="num" class="col-count">演唱次数</th>' +
            '<th data-sort="last" data-type="date" class="col-date">最近演唱</th>' +
            '<th class="col-act" aria-label="播放"></th></tr></thead>' +
            '<tbody></tbody></table></div>' +
            '<div class="tb-foot" id="langFoot-' + i + '" data-state="idle"></div>';
        }).join('')
        : '<div class="empty"><p>还没有语言分类的数据 —— 等曲库标上语种，这一页就会自己长出来。</p></div>') +
      '</div>';

    /* 每张表一个懒加载器。数据这里只 filter 一次（1172 行，可忽略），
       真正贵的是建 DOM 行 —— 那部分交给控制器按需做。 */
    var loaders = langs.map(function (l, i) {
      var table = container.querySelector('#langTable-' + i);
      var foot = container.querySelector('#langFoot-' + i);
      if (!table || !foot) return null;
      var list = D.songs().filter(function (s) { return s.lang === l.lang; });
      var ld = mountLazyLangTable(table, foot, list);
      lazyTables.push(ld);
      bindSort(container, '#langTable-' + i, function (th) {
        var k = P.sortKeyOf(th);
        if (!k) return;
        table.querySelectorAll('th[data-sort]').forEach(function (h) { h.removeAttribute('aria-sort'); });
        th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
        ld.sortTo(k.value);
      });
      return ld;
    });

    /* 跳到某张表：先把到它为止的表立起第一批（高度还是 0 的话落点会偏），
       再上锁 —— 途中别的表若自动长高，落点会被顶出去（实测偏过一万多像素）。 */
    function jumpTo(idx) {
      var t = container.querySelector('#langTable-' + idx);
      if (!t) return;
      for (var j = 0; j <= idx; j++) {
        var ld = loaders[j];
        if (!ld) continue;
        if (j === idx) ld.reset();                  /* 换了个分类看，脚注从头数 */
        ld.arm();
      }
      jumpLock = loaders[idx] || null;
      var head = document.querySelector('.site-head');
      var y = Math.max(0, t.getBoundingClientRect().top + window.scrollY -
        (head ? head.offsetHeight : 60) - 20);

      /* 不用 CSS 的 scroll-behavior:smooth —— 那条异步滚动期间别的表若长高，
         落点会被顶出去（实测偏 1691px），而且没法知道「什么时候滚完」。
         自己走 raf 缓动，直到落地才解锁。 */
      var de = document.documentElement;
      var prev = de.style.scrollBehavior;
      de.style.scrollBehavior = 'auto';
      var from = window.scrollY, dist = y - from;
      if (FX.reduced() || Math.abs(dist) < 4) {
        window.scrollTo(0, y);
        de.style.scrollBehavior = prev;
        jumpLock = null;
        return;
      }
      var dur = Math.min(820, Math.max(280, Math.abs(dist) * 0.3));
      var t0 = 0;
      requestAnimationFrame(function step(now) {
        if (!t0) t0 = now;
        var k = Math.min(1, (now - t0) / dur);
        window.scrollTo(0, from + dist * (1 - Math.cos(Math.PI * k)) / 2);
        if (k < 1) { requestAnimationFrame(step); return; }
        de.style.scrollBehavior = prev;
        jumpLock = null;
      });
    }

    /* 语种分布条：点一下滚到对应的表 */
    container.querySelectorAll('[data-lang-jump]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        jumpTo(langs.map(function (l) { return l.lang; }).indexOf(a.dataset.langJump));
      });
    });

    /* 旧站锚点兼容：#/languages?_anchor=日语 */
    if (params._anchor) {
      var idx2 = langs.map(function (l) { return l.lang; }).indexOf(params._anchor);
      if (idx2 >= 0) setTimeout(function () { jumpTo(idx2); }, 60);
    }

    P.mount(container);
    FX.reveal(container, '.mbar', { cap: 10 });
    FX.stagger(container.querySelector('.mbar-list'), '.mbar', 10);
    bindLazyScroll();
    /* 首帧之后再判一次：谁离视口近就把第一批立起来（通常只有中文那张） */
    requestAnimationFrame(function () {
      for (var k = 0; k < loaders.length; k++) if (loaders[k]) loaders[k].check();
    });
  }

  /* ─── 原唱分类 ─── */
  function renderArtists(params, container) {
    var all = window.SUI.songs.artists;
    var known = all.filter(function (a) { return a.name !== '未知'; });
    var totalPerf = all.reduce(function (n, a) { return n + a.perf; }, 0);
    var top = known.slice().sort(function (a, b) { return b.songs - a.songs; })[0];

    var state = {
      q: params.q || '',
      sort: 'songs-desc',
      page: Math.max(1, parseInt(params.page, 10) || 1)
    };
    var PAGE = 60;

    container.innerHTML =
      P.head({
        compact: true,
        no: 'ARCHIVE 05 / 08',
        kicker: 'BY ORIGINAL ARTIST',
        cn: '原唱分类',
        en: 'ARTISTS',
        sub: '按原唱查找曲目',
        stats: [
          { v: D.fmtInt(totalPerf), k: '次演唱' }
        ],
        anchor: { v: D.fmtInt(all.length), count: all.length, unit: '位原唱', sub: top ? '最多的是 ' + top.name : '' },
        lede: '输入原唱姓名，或点击一行查看代表曲。<br>翻唱和音综版本统一归入原唱名下。',
        actions: [
          { label: '← 歌曲', href: C.buildHash('songs') },
          { label: '完整歌单 →', href: C.buildHash('songs', { section: 'list' }) }
        ]
      }) +

      '<div class="pg-main">' +
      P.sec('01', 'ARTIST INDEX', '原唱索引') +
      '<div class="tbl-tools">' +
      '<div class="search"><input id="artistSearch" type="search" placeholder="搜索原唱…" value="' + esc(state.q) + '" aria-label="搜索原唱"></div>' +
      '<span class="tbl-meta" id="artistMeta"></span>' +
      '</div>' +
      '<div class="tbl-wrap"><table class="tbl" id="artistTable">' +
      '<caption>ARTISTS · 点击一行看该原唱的代表曲</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th data-sort="name" data-type="text" class="col-name">原唱</th>' +
      '<th data-sort="songs" data-type="num" class="col-count" aria-sort="descending">收录歌曲</th>' +
      '<th data-sort="perf" data-type="num" class="col-count col-opt">演唱次数</th>' +
      '<th data-sort="last" data-type="date" class="col-date">最近演唱</th>' +
      '<th class="col-act" aria-label="详情"></th>' +
      '</tr></thead><tbody></tbody></table></div>' +
      '<div class="pager" id="artistPager"></div>' +
      P.note('共 <b class="num">' + D.fmtInt(all.length) + '</b> 位原唱、<b class="num">' + D.fmtInt(totalPerf) +
        '</b> 次演唱 —— 从虚拟歌手到华语日系流行，小岁都认真唱过。') +
      '</div>';

    var input = container.querySelector('#artistSearch');
    var table = container.querySelector('#artistTable');
    var tbody = table.tBodies[0];

    /* 每位原唱的派生指标一次算好（避免每次搜索都重扫全库） */
    var rows = known.map(function (a) {
      var songs = D.songs().filter(function (s) {
      return (s.artist || '未知') === a.name ||
        (s.artists && s.artists.indexOf(a.name) !== -1);
    });
      var last = '';
      songs.forEach(function (s) { if (s.last && s.last > last) last = s.last; });
      return { name: a.name, songs: a.songs, perf: a.perf, last: last };
    });

    function draw() {
      var kw = state.q.trim().toLowerCase();
      var list = rows.filter(function (r) { return !kw || r.name.toLowerCase().indexOf(kw) !== -1; });
      switch (state.sort) {
        case 'name-asc': list.sort(function (a, b) { return a.name.localeCompare(b.name, 'zh'); }); break;
        case 'name-desc': list.sort(function (a, b) { return b.name.localeCompare(a.name, 'zh'); }); break;
        case 'songs-asc': list.sort(function (a, b) { return a.songs - b.songs || a.name.localeCompare(b.name, 'zh'); }); break;
        case 'perf-desc': list.sort(function (a, b) { return b.perf - a.perf || a.name.localeCompare(b.name, 'zh'); }); break;
        case 'perf-asc': list.sort(function (a, b) { return a.perf - b.perf || a.name.localeCompare(b.name, 'zh'); }); break;
        case 'last-desc': list.sort(function (a, b) {
          if (!a.last !== !b.last) return a.last ? -1 : 1;   /* 无日期永远排最后 */
          return (b.last || '').localeCompare(a.last || '');
        }); break;
        case 'last-asc': list.sort(function (a, b) {
          if (!a.last !== !b.last) return a.last ? -1 : 1;
          return (a.last || '').localeCompare(b.last || '');
        }); break;
        default: list.sort(function (a, b) { return b.songs - a.songs || a.name.localeCompare(b.name, 'zh'); });
      }
      var totalPages = Math.max(1, Math.ceil(list.length / PAGE));
      if (state.page > totalPages) state.page = totalPages;
      var page = list.slice((state.page - 1) * PAGE, state.page * PAGE);
      var maxSongs = rows.reduce(function (m, r) { return Math.max(m, r.songs); }, 1);
      var maxPerf = rows.reduce(function (m, r) { return Math.max(m, r.perf); }, 1);

      FX.fill(tbody, page, function (r) { return r.name; }, function (r) {
        var tr = document.createElement('tr');
        tr.dataset.artist = r.name;
        if (!table.classList.contains('fx-in')) tr.classList.add('fx-rv');
        tr.innerHTML =
          '<td class="c-idx col-idx"></td>' +
          '<td class="c-name col-name"><span class="nm">' + esc(r.name) + '</span></td>' +
          '<td class="c-count col-count" data-v="' + r.songs + '"><b class="num">' + r.songs + '</b>' +
          '<span class="tbar"><i style="--w:' + (r.songs / maxSongs).toFixed(3) + '"></i></span></td>' +
          '<td class="c-count col-count col-opt" data-v="' + r.perf + '"><b class="num">' + r.perf + '</b>' +
          '<span class="tbar"><i style="--w:' + (r.perf / maxPerf).toFixed(3) + '"></i></span></td>' +
          '<td class="c-date col-date" data-v="' + esc(r.last) + '">' + esc(r.last || '—') + '</td>' +
          '<td class="c-act col-act"><span class="row-go" aria-hidden="true">→</span></td>';
        return tr;
      });
      /* 序号跟着当前页走（缓存复用时也要刷新） */
      Array.prototype.forEach.call(tbody.rows, function (tr, i) {
        var c = tr.cells[0];
        if (c) c.textContent = (state.page - 1) * PAGE + i + 1;
        tr.style.setProperty('--fx-i', Math.min(i, 24));
      });

      drawPager(container.querySelector('#artistPager'), list.length, totalPages, state, function () { draw(); });
      container.querySelector('#artistMeta').textContent = '共 ' + list.length + ' 位';
    }

    bindSort(container, '#artistTable', function (th) {
      var k = P.sortKeyOf(th);
      if (!k) return;
      state.sort = k.key + '-' + k.dir;
      state.page = 1;
      table.querySelectorAll('th[data-sort]').forEach(function (h) { h.removeAttribute('aria-sort'); });
      th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
      draw();
    });

    draw();
    P.mount(container);

    tbody.addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-artist]');
      if (tr) openArtistCard(tr.dataset.artist);
    });

    var commit = C.debounce(function () {
      var v = input.value.trim();
      if (v === state.q) return;
      state.q = v; state.page = 1;
      draw();
      C.replaceQuiet('artists', { q: state.q, page: state.page });
    }, 220);
    input.addEventListener('input', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      commit();
    });
    input.addEventListener('compositionend', function () { commit(); });
  }

  /* ─── 原唱详情卡片（v3.7.11）：统计 + 代表曲列表 + 查看全部 ─── */
  function openArtistCard(name) {
    var a = window.SUI.songs.artists.filter(function (x) { return x.name === name; })[0];
    if (!a) return;
    var songs = D.songs().filter(function (s) {
      return (s.artist || '未知') === name ||
        (s.artists && s.artists.indexOf(name) !== -1);
    })
      .sort(function (x, y) { return y.count - x.count; });
    var first = null, last = null;
    songs.forEach(function (s) {
      if (s.first && (!first || s.first < first)) first = s.first;
      if (s.last && (!last || s.last > last)) last = s.last;
    });
    var list = songs.slice(0, 8).map(function (s, i) {
      return '<a class="ac-song" href="' + C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
        '<span class="ac-rk num">' + (i + 1) + '</span>' +
        '<span class="ac-nm">' + esc(s.name) + '</span>' +
        '<span class="ac-ct"><b class="num">' + s.count + '</b> 次</span></a>';
    }).join('');
    var more = songs.length > 8
      ? '<p class="ac-more">…还有 ' + (songs.length - 8) + ' 首，点下方按钮查看全部</p>' : '';
    var body =
      '<div class="artist-card">' +
      '<div class="ac-band" aria-hidden="true"></div>' +
      '<div class="ac-stats">' +
      '<div class="ac-stat"><b class="num">' + a.songs + '</b><span>收录歌曲</span></div>' +
      '<div class="ac-stat"><b class="num">' + a.perf + '</b><span>演唱次数</span></div>' +
      '<div class="ac-stat"><b class="num">' + (first ? first.slice(0, 4) : '—') + '</b><span>首次年份</span></div>' +
      '</div>' +
      (first && last ? '<p class="ac-span mono">' + esc(first) + ' ～ ' + esc(last) + '</p>' : '') +
      '<div class="ac-list">' + list + '</div>' + more +
      '<button type="button" class="btn btn-primary ac-all">查看全部 ' + a.songs + ' 首 →</button>' +
      '</div>';
    var api = C.openModal({ kicker: 'ARTIST · 原唱', title: name, body: body });
    api.body.querySelector('.ac-all').addEventListener('click', function () {
      api.close();
      /* 精确按原唱筛，不再用 q —— 模糊搜索会把「歌名里带这几个字」的别的歌也算进来 */
      C.go('songs', { artist: name });
    });
    /* 点具体歌：先关卡片再进详情，避免返回时卡片还在 */
    api.body.querySelectorAll('.ac-song').forEach(function (el) {
      el.addEventListener('click', function () { api.close(); });
    });
  }

  C.registerView('frequent', { title: '常唱金曲', stage: true, render: renderFrequent });
  C.registerView('languages', { title: '语言分类', stage: true, render: renderLanguages });
  C.registerView('artists', { title: '原唱分类', stage: true, render: renderArtists });
})();
