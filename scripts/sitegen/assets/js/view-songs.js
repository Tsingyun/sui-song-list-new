/* ═══════ 视图：歌曲浏览（全部歌曲 · v5 舞台版面）═══════
   状态全部编码进 URL（#/songs?q=&lang=&tag=&quick=&sort=&page=）。

   v5 的三处改动：
     ① 整页换成「黑场页头 + 纸面档案表」，与首页同一种语气；
     ② 列表改成真 <table>：表头粘顶、可点可键盘排序、悬停长出绯红竖线、
        次数列带内联条形。排序时行节点复用 + FLIP，行是**滑**到新位置的；
     ③ 搜索/筛选/排序/翻页一律只重画表体（drawList），不整页重渲 ——
        输入框节点常驻，光标与 IME 都不会被打断。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;
  var PAGE_SIZE = 50;

  var QUICKS = [
    ['all', '全部'], ['frequent', '常唱 (5+)'], ['occasional', '偶尔 (2-4)'],
    ['once', '仅唱一次'], ['dormant', '很久没唱']
  ];
  /* 表头可排序列 → 排序键。select 只留表头覆盖不到的两个（首唱 / 久未唱）。 */
  var EXTRA_SORTS = [
    ['count-desc', '演唱次数 ↓'], ['count-asc', '演唱次数 ↑'],
    ['first-asc', '最早演唱 ↑'], ['last-desc', '最近演唱 ↓'],
    ['last-asc', '最久没唱 ↑']
  ];

  function render(params, container) {
    var S = window.SUI.songs.stats;
    var state = {
      q: params.q || '',
      lang: params.lang || 'all',
      tag: params.tag || 'all',
      artist: params.artist || '',        /* 精确按原唱筛（v5.1）：从表格 / 详情页点原唱进来 */
      quick: params.quick || 'all',
      sort: params.sort || 'count-desc',
      page: Math.max(1, parseInt(params.page, 10) || 1)
    };

    var langs = window.SUI.songs.langs;
    var tags = window.SUI.songs.tags;

    container.innerHTML =
      P.head({
        compact: true,
        no: 'ARCHIVE 02 / 08',
        kicker: 'COMPLETE INDEX',
        cn: '全部歌曲',
        en: 'SONG INDEX',
        sub: '每一首都有档案号 · 可搜歌名 / 译名 / 原唱',
        stats: [
          { v: D.fmtInt(S.total), k: '首收录' },
          { v: D.fmtInt(S.performances), k: '次演唱' },
          { v: String(langs.length), k: '种语言' }
        ],
        anchor: { v: D.fmtInt(S.total), count: S.total, unit: '首曲目', sub: S.first.slice(0, 7).replace('-', '.') + ' — ' + S.last.slice(0, 7).replace('-', '.') },
        lede: '按演唱次数排好序的一张总表。<br>点表头可以换一种排法，行会自己滑到新位置。',
        actions: [
          { label: '↻ 随机一首', id: 'songRandom' },
          { label: '数据洞察 →', href: C.buildHash('insights') }
        ]
      }) +

      '<div class="pg-main">' +
      '<div class="tbl-tools">' +
      '<div class="search"><input id="songSearch" type="search" placeholder="搜索歌名、译名、原唱…" value="' + esc(state.q) + '" aria-label="搜索歌曲"></div>' +
      '<select class="select" id="songSort" aria-label="排序">' +
      EXTRA_SORTS.map(function (s) {
        return '<option value="' + s[0] + '"' + (s[0] === state.sort ? ' selected' : '') + '>' + s[1] + '</option>';
      }).join('') +
      '</select>' +
      '<div class="export-wrap"><button type="button" class="btn btn-ghost export-btn">导出 ▾</button></div>' +
      '<span class="tbl-meta" id="songMeta"></span>' +
      '</div>' +
      /* 「你现在只看谁」：从原唱 / 表格里跳进来时，列表变短了必须说清原因。
         没有这行的话，用户会以为「曲库只有这几首」或者「筛选坏了」。 */
      '<div class="scope-bar" id="songScope" hidden>' +
      '<span>只看原唱 <b class="nm" id="songScopeName"></b> 的歌</span>' +
      '<button type="button" class="scope-x" id="songScopeClear">✕ 清除原唱筛选</button>' +
      '</div>' +
      /* v6：quick / 语言 / 标签三行并成「一行主筛选 + 一行标签」。
         原来三行各占 44px，加上工具行，表格被推到 700px 以下 ——
         进页面先看到的是四排筛选器，而不是歌。 */
      '<div class="filter-row">' +
      '<div class="toolbar"><div class="chipbar" id="quickChips">' + QUICKS.map(function (q) {
        return '<button type="button" class="chip' + (state.quick === q[0] ? ' active' : '') + '" data-quick="' + q[0] + '">' + q[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="toolbar"><div class="chipbar" id="langChips">' +
      '<button type="button" class="chip' + (state.lang === 'all' ? ' active' : '') + '" data-lang="all">全部语言</button>' +
      langs.map(function (l) {
        return '<button type="button" class="chip' + (state.lang === l.lang ? ' active' : '') + '" data-lang="' + esc(l.lang) + '">' + esc(l.lang) + ' <span class="num">' + l.count + '</span></button>';
      }).join('') +
      '</div></div>' +
      '<div class="toolbar toolbar-tags"><div class="chipbar" id="tagChips"></div></div>' +
      '</div>' +

      '<div id="songTableBox">' + P.songTable({ id: 'songTable', sort: state.sort }) + '</div>' +
      '<div class="pager" id="songPager"></div>' +
      '</div>';

    renderTagChips(container, state, function () { drawList(); syncUrl(); });
    C.bindExport(container.querySelector('.export-wrap'), function () {
      return D.querySongs(state);
    });

    var table = container.querySelector('#songTable');

    /* 结果区绘制：只重画表体 / 分页 / 统计。输入框节点保持不动。 */
    function drawList() {
      var list = D.querySongs(state);
      var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;
      var pageSongs = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
      P.fillSongs(table, pageSongs, { query: state.q });
      renderPager(container.querySelector('#songPager'), list.length, totalPages, state, function () {
        drawList();
        syncUrl();
      });
      container.querySelector('#songMeta').textContent =
        '共 ' + list.length + ' 首 · 第 ' + state.page + ' / ' + totalPages + ' 页';
    }

    function syncUrl() {
      C.replaceQuiet('songs', {
        q: state.q, lang: state.lang, tag: state.tag, artist: state.artist,
        quick: state.quick, sort: state.sort === 'count-desc' ? '' : state.sort,
        page: state.page
      });
    }

    /* 范围条：只反映 state.artist，不参与搜索/排序的重画（那些只动表体） */
    var scopeBox = container.querySelector('#songScope');
    var scopeName = container.querySelector('#songScopeName');
    function paintScope() {
      if (!scopeBox) return;
      scopeBox.hidden = !state.artist;
      if (scopeName) scopeName.textContent = state.artist || '';
    }
    paintScope();
    var scopeClear = container.querySelector('#songScopeClear');
    if (scopeClear) scopeClear.addEventListener('click', function () {
      state.artist = '';
      state.page = 1;
      paintScope();
      drawList();
      syncUrl();
    });

    drawList();
    P.mount(container);

    /* 搜索：IME 组合期间不提交，选字上屏后再提交 */
    var searchInput = container.querySelector('#songSearch');
    var commitSearch = C.debounce(function () {
      var v = searchInput.value.trim();
      if (v === state.q) return;
      state.q = v;
      state.page = 1;
      drawList();
      syncUrl();
    }, 220);
    searchInput.addEventListener('input', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      commitSearch();
    });
    searchInput.addEventListener('compositionend', function () { commitSearch(); });

    function setSort(v) {
      state.sort = v;
      state.page = 1;
      var sel = container.querySelector('#songSort');
      if (sel && sel.value !== v) {
        /* 表头触发的排序键（歌名 / 原唱 / 语言）不在 select 里，
           选中最接近的一项，select 只是「当前排序」的可读指示 */
        var has = EXTRA_SORTS.some(function (s) { return s[0] === v; });
        if (!has) sel.selectedIndex = -1;
      }
      paintSort();
      drawList();
      syncUrl();
    }

    /* 排序指示必须跟着 state 走：P.sortKeyOf() 靠 aria-sort 判断下一次的方向，
       不刷新的话第二次点同一列永远还是同一个方向。 */
    function paintSort() {
      container.querySelectorAll('#songTable th[data-sort]').forEach(function (th) {
        var base = th.dataset.sort + '-';
        if (state.sort === base + 'asc') th.setAttribute('aria-sort', 'ascending');
        else if (state.sort === base + 'desc') th.setAttribute('aria-sort', 'descending');
        else th.removeAttribute('aria-sort');
      });
    }

    container.querySelector('#songSort').addEventListener('change', function () {
      setSort(this.value);
    });

    /* 表头排序：自己接管，不用 FX.table 的纯客户端排序 ——
       排序必须与 URL / 导出 / 分页保持同一个数据源（D.querySongs）。 */
    container.querySelectorAll('#songTable th[data-sort]').forEach(function (th) {
      function go() {
        var k = P.sortKeyOf(th);
        if (k) setSort(k.value);
      }
      th.setAttribute('tabindex', '0');
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
      if (!th.querySelector('.tbl-sort-ind')) {
        var ind = document.createElement('span');
        ind.className = 'tbl-sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        th.appendChild(ind);
      }
    });

    container.querySelectorAll('#quickChips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.quick = chip.dataset.quick; state.page = 1;
        chip.parentNode.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('active', c === chip); });
        drawList(); syncUrl();
      });
    });
    container.querySelectorAll('#langChips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.lang = chip.dataset.lang; state.page = 1;
        chip.parentNode.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('active', c === chip); });
        drawList(); syncUrl();
      });
    });

    container.querySelector('#songRandom').addEventListener('click', function () {
      var list = D.querySongs(state);
      if (!list.length) return;
      var s = list[Math.floor(Math.random() * list.length)];
      C.go('song', {}, encodeURIComponent(s.name));
    });

    /* 仅保留外部带 ?focus=1 进入本页时的一次自动聚焦 */
    if (params.focus === '1') {
      searchInput.focus();
      var cur = searchInput.value;
      searchInput.setSelectionRange(cur.length, cur.length);
    }
  }

  function renderTagChips(container, state, onChange) {
    var box = container.querySelector('#tagChips');
    box.classList.add('tagbar');
    /* 默认收起：只展示前 VISIBLE 个高频标签，其余进「更多标签」开关。
       v6 起所有宽度都收起（原来只在窄屏），窄屏再少两个 —— 390px 上
       8 个标签 + 开关会铺成三排，5 个正好两排。 */
    /* 390px 上连 5 个标签都要铺两排，干脆收成「全部标签 + 更多标签 · N」
       一行抽屉：要看标签就点开，不看时只占 44px。 */
    var VISIBLE = (window.matchMedia && window.matchMedia('(max-width: 640px)').matches) ? 0 : 8;
    var tags = window.SUI.songs.tags;
    var open = _tagsOpen || state.tag !== 'all';
    box.innerHTML =
      '<button type="button" class="chip' + (state.tag === 'all' ? ' active' : '') + '" data-tag="all">全部标签</button>' +
      tags.map(function (t, i) {
        return '<button type="button" class="chip' + (i >= VISIBLE ? ' chip-extra' : '') +
          (state.tag === t.tag ? ' active' : '') + '" data-tag="' + esc(t.tag) + '">' +
          esc(t.tag) + ' <span class="num">' + t.count + '</span></button>';
      }).join('') +
      '<button type="button" class="chip tagbar-toggle" aria-expanded="' + open + '">' +
      '<span class="lbl-more">更多标签 · ' + (tags.length - VISIBLE) + ' ▾</span>' +
      '<span class="lbl-less">收起标签 ▴</span></button>';
    if (open) box.classList.add('tagbar--open');

    function paint() {
      box.querySelectorAll('.chip[data-tag]').forEach(function (c) {
        c.classList.toggle('active', c.dataset.tag === state.tag);
      });
    }

    box.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      if (!chip.dataset.tag) {                       /* 「更多标签」开关不是筛选项 */
        _tagsOpen = !box.classList.contains('tagbar--open');
        box.classList.toggle('tagbar--open', _tagsOpen);
        var tg = box.querySelector('.tagbar-toggle');
        if (tg) tg.setAttribute('aria-expanded', String(_tagsOpen));
        return;
      }
      state.tag = chip.dataset.tag; state.page = 1;
      paint();
      onChange();          /* 与搜索同一条「只重画结果区」的通道 */
    });
  }

  var _tagsOpen = false;

  /* 分页条（就地重画，不改 URL 历史）。
     监听器只绑一次，所以 totalPages / state / onPage 不能靠闭包捕获 ——
     那样绑上去的是**第一次**渲染的值，翻页后页数变了就再也翻不动。
     统一挂在 box.__suiPager 上，事件里现读。 */
  function renderPager(box, total, totalPages, state, onPage) {
    if (!box) return;
    box.__suiPager = { totalPages: totalPages, state: state, onPage: onPage };
    if (totalPages <= 1) { box.innerHTML = ''; return; }
    var pages = [];
    if (totalPages <= 7) {
      for (var i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (state.page > 3) pages.push('…');
      for (i = Math.max(2, state.page - 1); i <= Math.min(totalPages - 1, state.page + 1); i++) pages.push(i);
      if (state.page < totalPages - 2) pages.push('…');
      pages.push(totalPages);
    }
    box.innerHTML =
      '<button type="button" data-p="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>‹ 上一页</button>' +
      pages.map(function (p) {
        if (p === '…') return '<span class="dots">…</span>';
        return '<button type="button" data-p="' + p + '"' + (p === state.page ? ' class="active"' : '') + '>' + p + '</button>';
      }).join('') +
      '<button type="button" data-p="' + (state.page + 1) + '"' + (state.page === totalPages ? ' disabled' : '') + '>下一页 ›</button>';

    if (!box.__suiPagerBound) {
      box.__suiPagerBound = true;
      box.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-p]');
        if (!btn || btn.disabled) return;
        var cur = box.__suiPager;
        if (!cur) return;
        var p = parseInt(btn.dataset.p, 10);
        if (p < 1 || p > cur.totalPages || p === cur.state.page) return;
        cur.state.page = p;
        cur.onPage();
        var head = document.querySelector('.site-head');
        var y = box.getBoundingClientRect().top + window.scrollY - (head ? head.offsetHeight : 60) - 40;
        window.scrollTo({ top: Math.max(0, y), behavior: FX.reduced() ? 'auto' : 'smooth' });
      });
    }
  }

  C.registerView('songs', {
    title: '全部歌曲',
    stage: true,
    render: render
  });

  /* 供其它视图复用的分页条 */
  window.SUIPager = { render: renderPager };
})();
