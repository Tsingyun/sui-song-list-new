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
  /* 下拉框与可排序表头共用排序键。 */
  var EXTRA_SORTS = [
    ['count-desc', '演唱次数 ↓'], ['count-asc', '演唱次数 ↑'],
    ['first-asc', '最早演唱 ↑'], ['last-desc', '最近演唱 ↓'],
    ['last-asc', '最久没唱 ↑'],
    ['name-asc', '歌名 ↑'], ['name-desc', '歌名 ↓'],
    ['artist-asc', '原唱 ↑'], ['artist-desc', '原唱 ↓'],
    ['lang-asc', '语言 ↑'], ['lang-desc', '语言 ↓']
  ];

  function songHref(name) { return C.buildHash('song', {}, encodeURIComponent(name)); }

  /* ── 01 最近演出 ─────────────────────────────────────────────── */
  function stagesSection() {
    var recent = window.SUI.songs.recent || [];
    if (!recent.length) return '';
    return '<section class="sec-stages" aria-label="最近演出">' +
      '<div class="stage-list">' + recent.map(function (day, i) {
        var parts = day.date.split('-');
        return '<div class="stage-row">' +
          '<span class="sr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<a class="sr-date" href="' + C.buildHash('live', {}, day.date) + '" title="查看当天演出"><b>' + esc(parts[0]) + '</b>' +
          '<i>' + esc(parts[1]) + '.' + esc(parts[2]) + '</i></a>' +
          '<span class="sr-songs">' + day.songs.map(function (n) {
            return '<a class="sr-song" href="' + songHref(n) + '"><span class="nm">' + esc(n) + '</span></a>';
          }).join('') + '</span>' +
          '<span class="sr-count"><b>' + day.songs.length + '</b> 首</span>' +
          '<span class="sr-go" aria-hidden="true">→</span>' +
          '</div>';
      }).join('') + '</div></section>';
  }

  /* ── 02 久别重逢 ─────────────────────────────────────────────── */
  window.SUIStages = stagesSection;

  function retDate(d) { return esc(String(d || '').replace(/-/g, '.')); }
  function gapText(r) { return r.years + ' 年' + (r.months ? ' ' + r.months + ' 个月' : ''); }

  function reunionSection() {
    var R = (window.SUI.songs && window.SUI.songs.returns) || {};
    var list = R.list || [];
    if (!list.length) return '';
    var best = R.best;

    var bestHtml = '';
    if (best) {
      bestHtml = '<div class="reunion-best">' +
        '<img class="return-art" alt="" loading="lazy" src="assets/home/sui-return.svg">' +
        '<div class="rb-kicker">断档之最 <span>THE LONGEST RETURN</span></div>' +
        '<a class="rb-name" href="' + songHref(best.name) + '">' + esc(best.name) + '</a>' +
        (best.artist ? '<span class="rb-artist">' + esc(best.artist) + '</span>' : '') +
        '<div class="rb-track">' +
        '<span class="rb-date">' + retDate(best.prev) + '</span>' +
        '<span class="rb-bar"><i class="rb-gap">' + esc(gapText(best)) + '</i></span>' +
        '<span class="rb-date rb-back">' + retDate(best.back) + '</span>' +
        '</div>' +
        (best.gapDays ? '<div class="rb-days"><b>' + D.fmtInt(best.gapDays) + '</b> 天没有唱过</div>' : '') +
        '</div>';
    }

    return '<section class="sec-reunion" aria-label="久别重逢">' +
      bestHtml +
      '<div class="reunion-list">' + list.map(function (r, i) {
        return '<a class="reunion-row" href="' + songHref(r.name) + '">' +
          '<span class="rr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="rr-name"><b>' + esc(r.name) + '</b>' +
          (r.artist ? '<i>' + esc(r.artist) + '</i>' : '') + '</span>' +
          '<span class="rr-track">' +
          '<span class="rr-date">' + retDate(r.prev) + '</span>' +
          '<span class="rr-bar"><i class="rr-gap">' + esc(gapText(r)) + '</i></span>' +
          '<span class="rr-date rr-back">' + retDate(r.back) + '</span>' +
          '</span>' +
          '<span class="rr-count">' + r.count + ' 次</span>' +
          '</a>';
      }).join('') + '</div>' +
      '<p class="sec-note">距上次演唱 ' + (R.gapYears || 2) + ' 年以上、最近又重新登台的曲目 · 按复唱日期取最近 ' +
      list.length + ' 首</p>' +
      '</section>';
  }

  /* ── 03 常唱金曲 ─────────────────────────────────────────────── */
  function hitsSection() {
    var top = D.songs().slice().sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    }).slice(0, 10);
    return '<section class="sec-hits" aria-label="常唱金曲">' +
      '<div class="hit-list">' + top.map(function (s, i) {
        return '<a class="hit-row" href="' + songHref(s.name) + '">' +
          '<span class="hr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="hr-name">' +
          (s.art ? '<img class="track-art" alt="" loading="lazy" width="44" height="44" src="' + esc(s.wall || s.art) + '">' : '') + '<b>' + esc(s.name) + '</b>' +
          (s.artist ? '<i>' + esc(s.artist) + '</i>' : '') + '</span>' +
          '<span class="hr-bar"><i style="--w:' + Math.round(s.count / top[0].count * 100) + '%"></i></span>' +
          '<span class="hr-count"><b>' + s.count + '</b> 次</span>' +
          '<span class="hr-last mono">' + esc(s.last || '—') + '</span>' +
          '</a>';
      }).join('') + '</div></section>';
  }

  function chapter(key, no, title, en, href, label) {
    return '<h2 class="song-chapter" data-anchor="' + key + '">' +
      '<span class="flag-no">' + no + '</span>' + title +
      '<span class="flag-en">' + en + '</span>' +
      (href ? '<a class="flag-link" href="' + href + '">' + label + ' →</a>' : '') +
      '</h2>';
  }

  function render(params, container) {
    // 兼容旧栏目地址和搜索、排名、分类直达链接，位置由路由在字体就绪后计算。
    if (!params.at) {
      if (['recorded', 'q', 'artist', 'lang', 'tag', 'quick', 'sort', 'page', 'focus'].some(function (k) {
        return !!params[k];
      })) params.at = 'list';
      else if (['reunion', 'hits', 'list'].indexOf(params.section) >= 0) params.at = params.section;
    }
    var S = D.stats();
    var header = '<header class="pg-head pg-head--record song-cover"><div class="pg-head-in">' +
      P.recordArt('songbook') +
      '<div class="pgh-top"><span class="pgh-no">ARCHIVE 02 / 08</span><span class="pgh-sep"></span>岁己 SUI</div>' +
      '<h1 class="pgh-title">歌曲<span class="t-stroke">SONGBOOK</span></h1>' +
      '<div class="pgh-bottom book-footer"><div class="book-stats">' + D.fmtInt(S.total) + ' 首收录　/　' + D.fmtInt(S.performances) + ' 次演唱</div>' +
      '<nav class="book-links" aria-label="歌曲索引">' +
      '<a class="groove-link" href="#/grooves">唱片长廊 ↗</a><a class="radio-link" href="#/radio">选曲电台 ↗</a><a href="#/languages">语言分类 ↗</a><a href="#/artists">原唱索引 ↗</a>' +
      '<a href="#/songs?section=list" data-jump="list">完整歌单 ↓</a></nav></div>' +
      '</div></header>' +
      '<div class="pg-main song-feature">' +
      chapter('recent', '01', '最近演出', 'ON STAGE', C.buildHash('insights'), '全部场次') +
      stagesSection() +
      chapter('reunion', '02', '久别重逢', 'REUNION') + reunionSection() +
      chapter('hits', '03', '常唱金曲', 'TOP 10', C.buildHash('frequent'), '全部金曲') +
      hitsSection() + '</div>';

    renderList(params, container, header);
    C.reveal(container, '.stage-row, .reunion-row, .hit-row', 8);
  }

  function randomSong(list) {
    if (list.length) C.go('song', {}, encodeURIComponent(list[Math.floor(Math.random() * list.length)].name));
  }

  function renderList(params, container, header) {
    var state = {
      q: params.q || '', recorded: params.recorded === '1',
      lang: params.lang || 'all',
      tag: params.tag || 'all',
      artist: params.artist || '',        /* 精确按原唱筛（v5.1）：从表格 / 详情页点原唱进来 */
      quick: params.quick || 'all',
      sort: params.sort || '',
      clipYear: params.clipYear === '1',
      dayYear: params.dayYear === '1',
      page: Math.max(1, parseInt(params.page, 10) || 1)
    };

    var langs = window.SUI.songs.langs;
    container.innerHTML = header +
      '<div class="pg-main song-index">' +
      chapter('list', '04', '完整歌单', 'SONG INDEX') +
      '<div class="catalog-links"><a href="#/languages">按语言浏览 ↗</a>' +
      '<a href="#/artists">按原唱浏览 ↗</a><button type="button" id="songRandom">↻ 随机一首</button></div>' +
      '<div class="tbl-tools">' +
      '<div class="search"><input id="songSearch" type="search" placeholder="搜索歌名、作品、译名、原唱…" value="' + esc(state.q) + '" aria-label="搜索歌曲"></div>' +
      '<select class="select" id="songSort" aria-label="排序">' +
      '<option value="" hidden>相似度 ↓</option>' +
      EXTRA_SORTS.map(function (s) {
        return '<option value="' + s[0] + '"' + (s[0] === state.sort ? ' selected' : '') + '>' + s[1] + '</option>';
      }).join('') +
      '</select>' +
      '<div class="export-wrap"><button type="button" class="btn btn-ghost export-btn">导出 ▾</button></div>' +
      '<span class="tbl-meta" id="songMeta" aria-live="polite"></span>' +
      '</div>' +
      /* 「你现在只看谁」：从原唱 / 表格里跳进来时，列表变短了必须说清原因。
         没有这行的话，用户会以为「曲库只有这几首」或者「筛选坏了」。 */
      '<div class="query-note" hidden><span id="intentText"></span>' +
      '<label hidden><input type="checkbox" id="clipYear"> 只看当年录播</label>' +
      '<label hidden><input type="checkbox" id="dayYear"> 按年内仅一日筛选</label></div>' +
      '<div class="query-note" id="relaxFilters" hidden></div>' +
      '<div class="scope-bar" id="songScope" hidden>' +
      '<span>只看原唱 <b class="nm" id="songScopeName"></b> 的歌</span>' +
      '<button type="button" class="scope-x" id="songScopeClear">✕ 清除原唱筛选</button>' +
      '</div>' +
      /* 带筛选的直达链接自动展开，方便查看和调整条件。 */
      '<div class="catalog-options"><details class="song-filters"' + (state.lang !== 'all' || state.tag !== 'all' || state.recorded || state.quick !== 'all' ? ' open' : '') + '>' +
      '<summary>筛选<span id="filterSummary"></span></summary>' +
      '<div class="filter-row">' +
      '<label class="record-filter"><input type="checkbox" id="recordFilter"' + (state.recorded ? ' checked' : '') + '> 有录播</label>' +
      '<div class="toolbar"><div class="chipbar" id="quickChips">' + QUICKS.map(function (q) {
        return '<button type="button" class="chip' + (state.quick === q[0] ? ' active' : '') + '" data-quick="' + q[0] + '">' + q[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="toolbar"><div class="chipbar" id="langChips">' +
      '<button type="button" class="chip' + (state.lang === 'all' ? ' active' : '') + '" data-lang="all">全部语言</button>' +
      langs.map(function (l) {
        return '<button type="button" class="chip' + (state.lang === l.lang ? ' active' : '') + '" data-lang="' + esc(l.lang) + '">' + esc(l.lang) + ' <span class="num">' + l.count + '</span></button>';
      }).join('') +
      '</div></div>' +
      '<select class="select" id="artistFilter" aria-label="筛选原唱"><option value="">全部原唱</option></select>' +
      '<div class="toolbar toolbar-tags"><div class="chipbar" id="tagChips"></div></div>' +
      '</div>' +

      '</details>' +
      '<div class="catalog-layout" role="group" aria-label="歌单布局">' +
      '<button type="button" data-layout="list" aria-pressed="true"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 3h14M1 8h14M1 13h14"/></svg>列表</button>' +
      '<button type="button" data-layout="records" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h4v4H2zM10 2h4v4h-4zM2 10h4v4H2zM10 10h4v4h-4z"/></svg>唱片</button></div></div>' +
      '<div id="nearTitles" hidden></div>' +
      '<div id="songTableBox">' + P.songTable({ id: 'songTable', sort: state.sort }) + '</div>' +
      '<div class="pager" id="songPager"></div>' +
      '<button type="button" class="index-top btn btn-ghost">返回顶部 ↑</button>' +
      '</div>';

    renderTagChips(container, state, function () { drawList(); syncUrl(); });
    C.bindExport(container.querySelector('.export-wrap'), function () {
      return D.querySongs(state);
    });

    var table = container.querySelector('#songTable');
    container.querySelector('.index-top').onclick = () => document.getElementById('backTop').click();
    const layouts = container.querySelectorAll('[data-layout]');
    function switchLayout(mode, animate) {
      const records = mode === 'records';
      if (records === table.classList.contains('records')) return;
      const move = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const covers = move ? [...table.querySelectorAll('.track-art')] : [];
      const before = covers.map(img => {
        img.getAnimations().forEach(anim => anim.cancel());
        return img.getBoundingClientRect();
      });
      table.classList.toggle('records', records);
      layouts.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.layout === mode)));
      const after = covers.map(img => img.getBoundingClientRect());
      after.forEach((r, i) => {
        if (!r.width || r.top > innerHeight || r.bottom < 0) return;
        const prev = before[i];
        const start = prev.top < innerHeight && prev.bottom > 0 && prev.width
          ? { transformOrigin: 'top left', transform: 'translate(' + (prev.x-r.x) + 'px,' + (prev.y-r.y) + 'px) scale(' + prev.width/r.width + ')' }
          : { opacity: 0, transform: 'translateY(8px)' };
        covers[i].animate([start, { transformOrigin: 'top left', transform: 'none', opacity: 1 }],
          { duration: 280, easing: 'cubic-bezier(.22,.68,.24,1)' });
      });
    }
    try { switchLayout(sessionStorage.getItem('sui.layout'), false); } catch {}
    layouts.forEach(btn => btn.addEventListener('click', () => {
      switchLayout(btn.dataset.layout, true);
      try { sessionStorage.setItem('sui.layout', btn.dataset.layout); } catch {}
    }));

    const clipYear = container.querySelector('#clipYear');
    const dayYear = container.querySelector('#dayYear');
    const sortBox = container.querySelector('#songSort');
    const note = container.querySelector('#intentText');
    const relax = container.querySelector('#relaxFilters');
    for (const input of [clipYear, dayYear]) {
      input.onchange = () => {
        state[input.id] = input.checked;
        state.page = 1;
        drawList();
        syncUrl();
      };
    }
    function showIntent() {
      const intent = D.songIntent(state.q, state);
      const year = intent?.year;
      clipYear.parentElement.hidden = !(year && (intent.recorded || state.recorded));
      dayYear.parentElement.hidden = !(year && (intent.once || state.quick === 'once'));
      for (const input of [clipYear, dayYear]) {
        if (input.parentElement.hidden) state[input.id] = false;
        input.checked = state[input.id];
      }
      const once = container.querySelector('[data-quick="once"]');
      once.textContent = state.dayYear && state.quick === 'once' ? '年内仅一日' : '仅唱一次';
      const labels = intent?.labels.slice() || [];
      if (year && state.recorded && !intent.recorded)
        labels.push(state.clipYear ? '当年有录播' : '任意年份有录播');
      if (year && state.quick === 'once' && !intent.once)
        labels.push(state.dayYear ? '年内仅一个演唱日' : '全期仅一次');
      note.textContent = labels.join(' · ') + (year ? '（次数为全期合计）' : '');
      note.parentElement.hidden = !labels.length;
      sortBox.options[0].hidden = !intent?.score;
      sortBox.value = state.sort || (intent?.score ? '' : 'count-desc');
      paintSort();
      return state.clipYear ? year : '';
    }
    function showRelaxations() {
      const options = [
        ['clipYear','录播不限年份'], ['dayYear','恢复全期一次'],
        ['lang','不限语言'], ['tag','不限标签'], ['artist','不限原唱'],
        ['quick','不限频率'], ['recorded','取消有录播'], ['q','清除搜索词']
      ];
      relax.textContent = '没有匹配的歌曲，试试';
      function offer(label, overrides) {
        const link = document.createElement('a');
        link.href = C.buildHash('songs', { ...urlParams(), ...overrides, page:1 });
        link.className = 'il';
        link.textContent = label;
        relax.append(link);
      }
      const terms = D.songIntent(state.q)?.terms || [];
      for (const term of terms) {
        const q = state.q.normalize('NFKC').replace(term, '').trim();
        if (q && D.songIntent(q)) offer('去掉“' + term + '”', {q});
      }
      for (const [key,label] of options) {
        if (state[key] && state[key] !== 'all') offer(label, { [key]:'' });
      }
    }

    /* 结果区绘制：只重画表体 / 分页 / 统计。输入框节点保持不动。 */
    function drawList() {
      const year = showIntent();
      var list = D.querySongs(state);
      relax.hidden = !!list.length;
      if (!list.length) showRelaxations();
      var quick = QUICKS.find(function (q) { return q[0] === state.quick; });
      var filters = [state.recorded && '有录播', quick && state.quick !== 'all' && (state.quick === 'once' && state.dayYear ? '年内仅一日' : quick[1]),
        state.lang !== 'all' && state.lang, state.tag !== 'all' && state.tag];
      container.querySelector('#filterSummary').textContent = filters.filter(Boolean).join(' · ') || '演唱频率 / 语言 / 原唱 / 标签';
      var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;
      var pageSongs = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
      P.fillSongs(table, pageSongs, { query: state.q, year });
      const near = container.querySelector('#nearTitles');
      const names = !list.length && state.q ? D.nearTitles(state.q, state.recorded) : [];
      near.hidden = !names.length;
      near.innerHTML = names.length ? '你可能想找' + names.map(n =>
        '<a class="il" href="' + songHref(n) + '">' + esc(n) + ' ↗</a>').join('') : '';
      renderPager(container.querySelector('#songPager'), list.length, totalPages, state, function () {
        drawList();
        syncUrl();
      });
      container.querySelector('#songMeta').textContent =
        '共 ' + list.length + ' 首 · 第 ' + state.page + ' / ' + totalPages + ' 页';
    }

    function urlParams() {
      return {
        clipYear: state.clipYear ? '1' : '', dayYear: state.dayYear ? '1' : '',
        q: state.q, recorded: state.recorded ? '1' : '', lang: state.lang, tag: state.tag, artist: state.artist,
        quick: state.quick, sort: state.sort,
        page: state.page, at: 'list'
      };
    }
    function syncUrl() {
      C.replaceQuiet('songs', urlParams());
    }

    /* 范围条：只反映 state.artist，不参与搜索/排序的重画（那些只动表体） */
    var scopeBox = container.querySelector('#songScope');
    var scopeName = container.querySelector('#songScopeName');
    var artistFilter = container.querySelector('#artistFilter');
    // 用户展开筛选时才建立原唱选项，首屏不创建数百个隐藏节点。
    var filtersPanel = container.querySelector('.song-filters');
    function loadArtists() {
      if (!filtersPanel.open || artistFilter.options.length > 1) return;
      var names = window.SUI.songs.artists.map(function (artist) { return artist.name; });
      if (state.artist && names.indexOf(state.artist) < 0) names.push(state.artist);
      names.sort(function (a, b) { return a.localeCompare(b, 'zh'); });
      var options = document.createDocumentFragment();
      names.forEach(function (name) { options.appendChild(new Option(name, name)); });
      artistFilter.appendChild(options);
      artistFilter.value = state.artist;
    }
    filtersPanel.addEventListener('toggle', loadArtists);
    loadArtists();
    function paintScope() {
      if (!scopeBox) return;
      scopeBox.hidden = !state.artist;
      if (scopeName) scopeName.textContent = state.artist || '';
    }
    paintScope();
    var scopeClear = container.querySelector('#songScopeClear');
    function setArtist(name) {
      state.artist = name;
      artistFilter.value = name;
      state.page = 1;
      paintScope();
      drawList();
      syncUrl();
    }
    scopeClear.addEventListener('click', function () { setArtist(''); });
    artistFilter.addEventListener('change', function () { setArtist(artistFilter.value); });

    drawList();
    P.mount(container);

    /* 搜索：IME 组合期间不提交，选字上屏后再提交 */
    container.querySelector('#recordFilter').onchange = function () {
      state.recorded = this.checked;
      state.page = 1;
      drawList();
      syncUrl();
    };
    var searchInput = container.querySelector('#songSearch');
    var commitSearch = C.debounce(function () {
      if (!searchInput.isConnected) return;
      var v = searchInput.value.trim();
      if (v === state.q) return;
      if (D.songIntent(v)?.year !== D.songIntent(state.q)?.year)
        state.clipYear = state.dayYear = false;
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
      container.querySelector('#songSort').value = v;
      paintSort();
      drawList();
      syncUrl();
    }

    /* 排序指示必须跟着 state 走：P.sortKeyOf() 靠 aria-sort 判断下一次的方向，
       不刷新的话第二次点同一列永远还是同一个方向。 */
    function paintSort() {
      container.querySelectorAll('#songTable th[data-sort]').forEach(function (th) {
        var base = th.dataset.sort + '-';
        if (sortBox.value === base + 'asc') th.setAttribute('aria-sort', 'ascending');
        else if (sortBox.value === base + 'desc') th.setAttribute('aria-sort', 'descending');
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
      randomSong(D.querySongs(state));
    });

    /* 仅保留外部带 ?focus=1 进入本页时的一次自动聚焦 */
    if (params.focus === '1') {
      searchInput.focus({ preventScroll: true });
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
        var target = box.id === 'songPager' ? document.getElementById('songTableBox') : box;
        var y = target.getBoundingClientRect().top + window.scrollY - (head ? head.offsetHeight : 60) - 40;
        window.scrollTo({ top: Math.max(0, y), behavior: FX.reduced() ? 'auto' : 'smooth' });
      });
    }
  }

  C.registerView('songs', {
    title: '歌曲',
    stage: true,
    render: render
  });

  /* 供其它视图复用的分页条 */
  window.SUIPager = { render: renderPager };
})();
