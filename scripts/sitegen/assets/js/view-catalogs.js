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
        no: 'ARCHIVE 03 / 09',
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
        actions: [{ label: '全部歌曲 →', href: C.buildHash('songs') }]
      }) +

      '<div class="pg-main">' +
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
          (s.t || '').toLowerCase().indexOf(kw) !== -1;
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
  function renderLanguages(params, container) {
    var langs = window.SUI.songs.langs;
    var S = window.SUI.songs.stats;
    var top = langs[0] || { lang: '—', count: 0 };

    container.innerHTML =
      P.head({
        no: 'ARCHIVE 04 / 09',
        kicker: 'BY LANGUAGE',
        cn: '语言分类',
        en: 'LANGUAGES',
        sub: '一只小鸟学会了几种语言',
        stats: [{ v: D.fmtInt(S.total), k: '首收录' }],
        anchor: { v: String(langs.length), count: langs.length, unit: '种语言', sub: '最多的是 ' + top.lang },
        lede: '语言按**原唱艺术家的国籍**判定，不凭歌名里的字符。<br>' +
          '所以《君の名は。》在这里是日语，不是中文。',
        actions: [{ label: '全部歌曲 →', href: C.buildHash('songs') }]
      }) +

      '<div class="pg-main">' +
      P.sec('01', 'DISTRIBUTION', '语种分布') +
      '<div class="mbar-list">' + langs.map(function (l, i) {
        var w = (l.count / top.count).toFixed(3);
        return '<a class="mbar" href="#lang-' + esc(l.lang) + '" data-lang-jump="' + esc(l.lang) + '">' +
          '<span class="mbar-idx">' + P.pad2(i + 1) + '</span>' +
          '<span class="mbar-name">' + esc(l.lang) +
          '<i>' + (l.count / S.total * 100).toFixed(1) + '% 的曲目</i></span>' +
          '<span class="tbar"><i style="--w:' + w + '"></i></span>' +
          '<span class="mbar-val"><b>' + l.count + '</b>首</span>' +
          '</a>';
      }).join('') + '</div>' +
      P.note('一只小鸟学会了 <b class="num">' + langs.length + '</b> 种语言的歌；其中 <b>' + esc(top.lang) +
        '</b> 最多，共 <b class="num">' + top.count + '</b> 首。') +

      langs.map(function (l, i) {
        return P.sec(P.pad2(i + 2), 'SET · ' + l.count, l.lang) +
          '<div class="tbl-wrap"><table class="tbl" id="langTable-' + i + '">' +
          '<caption>' + esc(l.lang) + ' · ' + l.count + ' 首</caption>' +
          '<thead><tr><th class="col-idx" aria-label="序号">#</th>' +
          '<th data-sort="name" data-type="text" class="col-name">歌名</th>' +
          '<th data-sort="artist" data-type="text" class="col-artist">原唱</th>' +
          '<th data-sort="count" data-type="num" class="col-count">演唱次数</th>' +
          '<th data-sort="last" data-type="date" class="col-date">最近演唱</th>' +
          '<th class="col-act" aria-label="播放"></th></tr></thead>' +
          '<tbody></tbody></table></div>';
      }).join('') +
      '</div>';

    /* 每种语言一张表：数据一次算好，表体交给 P.fillSongs（可排序 + FLIP） */
    langs.forEach(function (l, i) {
      var table = container.querySelector('#langTable-' + i);
      var list = D.songs().filter(function (s) { return s.lang === l.lang; });
      var state = { sort: 'count-desc' };
      var draw = function () {
        var sorted = list.slice();
        sortList(sorted, state.sort);
        /* 这张表手写了表头（不显示语言列），所以关掉 lang 列、保留热度排名列 */
        P.fillSongs(table, sorted, { lang: false });
      };
      draw();
      bindSort(container, '#langTable-' + i, function (th) {
        var k = P.sortKeyOf(th);
        if (!k) return;
        state.sort = k.value;
        table.querySelectorAll('th[data-sort]').forEach(function (h) { h.removeAttribute('aria-sort'); });
        th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
        draw();
      });
    });

    /* 语种分布条：点一下滚到对应的表 */
    container.querySelectorAll('[data-lang-jump]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var idx = langs.map(function (l) { return l.lang; }).indexOf(a.dataset.langJump);
        var t = container.querySelector('#langTable-' + idx);
        if (!t) return;
        var head = document.querySelector('.site-head');
        var y = t.getBoundingClientRect().top + window.scrollY - (head ? head.offsetHeight : 60) - 20;
        window.scrollTo({ top: Math.max(0, y), behavior: FX.reduced() ? 'auto' : 'smooth' });
      });
    });

    /* 旧站锚点兼容：#/languages?_anchor=日语 */
    if (params._anchor) {
      var idx2 = langs.map(function (l) { return l.lang; }).indexOf(params._anchor);
      var tt = container.querySelector('#langTable-' + idx2);
      if (tt) setTimeout(function () { tt.scrollIntoView({ block: 'start' }); }, 60);
    }

    P.mount(container);
    FX.reveal(container, '.mbar', { cap: 10 });
    FX.stagger(container.querySelector('.mbar-list'), '.mbar', 10);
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
        no: 'ARCHIVE 05 / 09',
        kicker: 'BY ORIGINAL ARTIST',
        cn: '原唱分类',
        en: 'ARTISTS',
        sub: '按原唱归类 · 不按翻唱者',
        stats: [
          { v: D.fmtInt(totalPerf), k: '次演唱' }
        ],
        anchor: { v: D.fmtInt(all.length), count: all.length, unit: '位原唱', sub: top ? '最多的是 ' + top.name : '' },
        lede: '歌单里的「原唱」字段标的是**原唱**，不是翻唱者 ——<br>' +
          '哪怕主播唱的是音综版或翻唱版，归档也按原曲归属。',
        actions: [{ label: '全部歌曲 →', href: C.buildHash('songs') }]
      }) +

      '<div class="pg-main">' +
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
      var songs = D.songs().filter(function (s) { return (s.artist || '未知') === a.name; });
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
    var songs = D.songs().filter(function (s) { return (s.artist || '未知') === name; })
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
