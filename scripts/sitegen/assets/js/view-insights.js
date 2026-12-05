/* ═══════ 视图：数据洞察（v5 舞台版面）═══════
   四个页签都是「同一套骨架 + 一种切法」：
     01 演唱日历  热力图（波纹点亮）+ 年度明细表
     02 月度趋势  SVG 描线 + 月度明细表
     03 标签分布  标签排行表
     04 原唱排行  原唱排行表
   三条实现纪律：
     ① 页签切换 / 换年份一律**就地重画** #insightBody，不走路由重渲 ——
        整页重渲要付 170ms 退场 + 页头重新入场，切换页签时那一下闪就是掉帧。
        URL 用 C.replaceQuiet 同步，刷新 / 分享照样落在同一个页签。
     ② 派生数据（日期 → 歌名、每月演唱、每年汇总、标签聚合）模块级缓存，
        只算一次。旧版每次渲染都把 D.dates() 全量遍历一遍（1162 首 × 3457 条）。
     ③ 四张表全部交给 FX.tables()：纯客户端排序 + FLIP 位移补间。
        这类表不分页、同一批行换序，正是 FLIP 该发光的地方。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;
  var MIN = '2022-09';

  var TABS = [
    { id: 'calendar', no: '01', cn: '演唱日历', en: 'CALENDAR' },
    { id: 'trend', no: '02', cn: '月度趋势', en: 'TREND' },
    { id: 'tags', no: '03', cn: '标签分布', en: 'TAGS' },
    { id: 'artists', no: '04', cn: '原唱排行', en: 'ARTISTS' }
  ];
  var ARTIST_TOP = 50;

  /* ═══════ 派生数据（全部惰性 + 缓存）══════════════════════════════════ */

  /* 日期 → 当天歌名。直接用 domain 层的 dayIndex（已缓存），
     不再自己把 D.dates() 反一遍。 */
  var __day = null;
  function dayMap() {
    if (__day) return __day;
    var idx = D.dayIndex(), out = {};
    Object.keys(idx).forEach(function (d) {
      if (d.slice(0, 7) < MIN) return;
      out[d] = idx[d];
    });
    __day = out;
    return out;
  }

  var __years = null;
  function yearList() {
    if (__years) return __years;
    var seen = {};
    Object.keys(dayMap()).forEach(function (d) { seen[d.slice(0, 4)] = 1; });
    __years = Object.keys(seen).sort();
    return __years;
  }

  /* 每年：演出场次 / 演唱次数 / 新歌首唱 / 场均曲目 / 最活跃月份 */
  var __yearly = null;
  function yearly() {
    if (__yearly) return __yearly;
    var day = dayMap(), map = {};
    Object.keys(day).forEach(function (d) {
      var y = d.slice(0, 4);
      var o = map[y] || (map[y] = { year: y, days: 0, perf: 0, newest: 0, byMonth: {} });
      o.days++;
      o.perf += day[d].length;
      var m = d.slice(5, 7);
      o.byMonth[m] = (o.byMonth[m] || 0) + 1;
    });
    D.songs().forEach(function (s) {
      var f = s.first;
      if (!f || f.slice(0, 7) < MIN) return;
      var o = map[f.slice(0, 4)];
      if (o) o.newest++;
    });
    __yearly = yearList().map(function (y) {
      var o = map[y] || { year: y, days: 0, perf: 0, newest: 0, byMonth: {} };
      var best = '', bestN = 0;
      Object.keys(o.byMonth).forEach(function (m) {
        if (o.byMonth[m] > bestN) { bestN = o.byMonth[m]; best = m; }
      });
      o.best = best ? (+best) + ' 月 · ' + bestN + ' 场' : '—';
      o.avg = o.days ? o.perf / o.days : 0;
      return o;
    });
    return __yearly;
  }

  /* 每月：演唱次数 / 新歌数（连续月份，缺月补 0） */
  var __monthly = null;
  function monthly() {
    if (__monthly) return __monthly;
    var day = dayMap(), perf = {}, newest = {};
    Object.keys(day).forEach(function (d) {
      var m = d.slice(0, 7);
      perf[m] = (perf[m] || 0) + day[d].length;
    });
    D.songs().forEach(function (s) {
      var f = s.first;
      if (!f || f.slice(0, 7) < MIN) return;
      newest[f.slice(0, 7)] = (newest[f.slice(0, 7)] || 0) + 1;
    });
    var keys = {};
    Object.keys(perf).forEach(function (k) { keys[k] = 1; });
    Object.keys(newest).forEach(function (k) { keys[k] = 1; });
    var months = Object.keys(keys).sort();
    var out = [];
    if (months.length) {
      var cur = new Date(+months[0].slice(0, 4), +months[0].slice(5, 7) - 1, 1);
      var end = new Date(+months[months.length - 1].slice(0, 4), +months[months.length - 1].slice(5, 7) - 1, 1);
      while (cur <= end) {
        var key = cur.getFullYear() + '-' + P.pad2(cur.getMonth() + 1);
        out.push({ m: key, perf: perf[key] || 0, newest: newest[key] || 0 });
        cur.setMonth(cur.getMonth() + 1);
      }
    }
    __monthly = out;
    return out;
  }

  /* 标签聚合：曲目数 / 演唱次数 / 占比 */
  var __tags = null;
  function tagStats() {
    if (__tags) return __tags;
    var map = {};
    D.songs().forEach(function (s) {
      (s.tags || []).forEach(function (t) {
        var o = map[t] || (map[t] = { tag: t, songs: 0, perf: 0 });
        o.songs++;
        o.perf += s.count || 0;
      });
    });
    var total = D.stats().total || 1;
    __tags = Object.keys(map).map(function (k) {
      var o = map[k];
      o.pct = o.songs / total * 100;
      return o;
    }).sort(function (a, b) {
      return b.songs - a.songs || b.perf - a.perf || a.tag.localeCompare(b.tag, 'zh');
    });
    return __tags;
  }

  /* ═══════ 渲染 ═══════════════════════════════════════════════════════ */

  function render(params, container) {
    var S = window.SUI.songs.stats;
    var tab = params.tab;
    if (!TABS.some(function (t) { return t.id === tab; })) tab = 'calendar';
    var years = yearList();
    var state = {
      tab: tab,
      year: params.year && years.indexOf(params.year) !== -1 ? params.year : years[years.length - 1]
    };

    var monthSpan = monthly();
    var firstM = monthSpan.length ? monthSpan[0].m : '';
    var lastM = monthSpan.length ? monthSpan[monthSpan.length - 1].m : '';

    container.innerHTML =
      P.head({
        no: 'ARCHIVE 06 / 09',
        kicker: 'INSIGHTS · SINCE 2022.09',
        cn: '数据洞察',
        en: 'INSIGHTS',
        sub: '把每一个夜晚摊开来看',
        stats: [
          { v: D.fmtInt(S.performances), k: '次演唱' },
          { v: D.fmtInt(S.total), k: '首收录' }
        ],
        anchor: {
          v: D.fmtInt(S.days), count: S.days, unit: '场演出',
          sub: firstM && lastM ? firstM.replace('-', '.') + ' — ' + lastM.replace('-', '.') : ''
        },
        lede: '图表里的每一格、每一段，都是一次开口。<br>' +
          '点表头可以换一种排法，行会自己滑到新位置。',
        actions: [
          { label: '年度回顾 →', href: C.buildHash('review') },
          { label: '全部歌曲 →', href: C.buildHash('songs') }
        ]
      }) +

      '<div class="pg-main">' +
      P.kpi([
        { k: '演出场次', v: D.fmtInt(S.days), count: S.days, note: '有歌单记录的夜晚' },
        { k: '累计演唱', v: D.fmtInt(S.performances), count: S.performances, note: '每一次开口都算' },
        { k: '收录曲目', v: D.fmtInt(S.total), count: S.total, note: window.SUI.songs.langs.length + ' 种语言' },
        { k: '覆盖月份', v: String(monthSpan.length), count: monthSpan.length, note: '连续 ' + monthSpan.length + ' 个月' }
      ]) +

      '<div class="ins-tabs" role="tablist" aria-label="数据洞察">' +
      TABS.map(function (t) {
        var on = t.id === state.tab;
        return '<button type="button" class="ins-tab" role="tab" id="insTab-' + t.id + '"' +
          ' data-tab="' + t.id + '" aria-controls="insightBody"' +
          ' aria-selected="' + (on ? 'true' : 'false') + '"' +
          ' tabindex="' + (on ? '0' : '-1') + '">' +
          '<i>' + t.no + '</i><b>' + esc(t.cn) + '</b><em>' + esc(t.en) + '</em></button>';
      }).join('') +
      '</div>' +
      '<div id="insightBody" role="tabpanel" tabindex="-1" aria-labelledby="insTab-' + state.tab + '"></div>' +
      P.note('图表里的每一格、每一段，都是一次开口 —— <b class="num">' + D.fmtInt(S.days) +
        '</b> 个演出日、<b class="num">' + D.fmtInt(S.total) + '</b> 首歌。') +
      '</div>';

    var body = container.querySelector('#insightBody');
    var tabBtns = C.$$('.ins-tab', container);

    /* ── 就地重画：换页签 / 换年份都只动 #insightBody ── */
    function draw() {
      FX.reset();                       /* 回收上一页签的 observer 与滚动任务 */
      C.tip.hide(true);                 /* 立刻收，不留尾巴 */
      body.textContent = '';
      body.setAttribute('aria-labelledby', 'insTab-' + state.tab);
      if (state.tab === 'trend') drawTrend(body);
      else if (state.tab === 'tags') drawTags(body);
      else if (state.tab === 'artists') drawArtists(body);
      else { drawCalendar(body, state); bindHeat(body); }
      FX.countAll(body);
      FX.tables(body);
      FX.reveal(body, '.heat-grid, .chart-wrap');
    }

    function syncUrl() {
      C.replaceQuiet('insights', {
        tab: state.tab,
        year: state.tab === 'calendar' ? state.year : ''
      });
    }

    function paintTabs() {
      tabBtns.forEach(function (b) {
        var on = b.dataset.tab === state.tab;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.setAttribute('tabindex', on ? '0' : '-1');
      });
    }

    function setTab(id, focus) {
      if (id === state.tab) return;
      state.tab = id;
      paintTabs();
      if (focus) {
        var target = container.querySelector('#insTab-' + id);
        if (target) target.focus();
      }
      draw();
      syncUrl();
    }

    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () { setTab(btn.dataset.tab, false); });
      /* 方向键在页签间移动（tablist 的标准行为） */
      btn.addEventListener('keydown', function (e) {
        var i = TABS.map(function (t) { return t.id; }).indexOf(btn.dataset.tab);
        var next = null;
        if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
        else if (e.key === 'ArrowLeft') next = TABS[(i - 1 + TABS.length) % TABS.length];
        else if (e.key === 'Home') next = TABS[0];
        else if (e.key === 'End') next = TABS[TABS.length - 1];
        if (!next) return;
        e.preventDefault();
        setTab(next.id, true);
      });
    });

    /* 换年份：页签内就地重画（热力图会重新波纹点亮一次）。
       container 是常驻的 #view 节点，render 会被反复调用 —— 监听器必须挂在
       容器上并**替换**而不是叠加，否则每进一次洞察页就多一层监听。 */
    container.removeEventListener('click', container.__suiYearHandler);
    container.__suiYearHandler = function (e) {
      var yb = e.target.closest('[data-year]');
      if (!yb || !body.contains(yb)) return;
      if (yb.dataset.year === state.year) return;
      state.year = yb.dataset.year;
      draw();
      syncUrl();
    };
    container.addEventListener('click', container.__suiYearHandler);

    draw();
    FX.countAll(container);
  }

  /* ═══════ 01 演唱日历：热力图 + 年度明细表 ═══════════════════════════ */

  /* v4：热力图不吐硬编码 rgba，改成 0–7 的「档位」交给 CSS。
     颜色由 tokens 决定，浅色下档位越高越深、深色下档位越高越亮。 */
  function heatLevel(c) {
    if (!c) return 0;
    if (c <= 1) return 1;
    if (c <= 2) return 2;
    if (c <= 3) return 3;
    if (c <= 4) return 4;
    if (c <= 6) return 5;
    if (c <= 9) return 6;
    return 7;
  }

  function drawCalendar(box, state) {
    var day = dayMap();
    var years = yearList();
    var year = state.year;

    /* 当年日历网格：按「列 = 周、行 = 星期」排，所以 DOM 顺序 = 日期顺序，
       方向键上下 = ±1 天、左右 = ±7 天，和视觉完全一致。 */
    var cells = [];
    var cur = new Date(+year, 0, 1);
    var dec31 = new Date(+year, 11, 31);
    while (cur <= dec31) {
      var ds = cur.getFullYear() + '-' + P.pad2(cur.getMonth() + 1) + '-' + P.pad2(cur.getDate());
      cells.push({ date: ds, count: (day[ds] || []).length, dow: cur.getDay() || 7, month: cur.getMonth() });
      cur.setDate(cur.getDate() + 1);
    }
    var week = 0;
    cells.forEach(function (c, i) {
      if (c.dow === 1 && i !== 0) week++;
      c.col = week; c.row = c.dow - 1;
    });
    var totalWeeks = week + 1;

    /* 月份标尺：只在「1 号所在列」放标签，且不与上一个标签重叠 */
    var monthCols = [];
    var lastCol = -1;
    for (var m = 0; m < 12; m++) {
      var col = -1;
      for (var i = 0; i < cells.length; i++) {
        if (cells[i].month === m && cells[i].date.slice(8) === '01') { col = cells[i].col; break; }
      }
      if (col === -1 || col <= lastCol) continue;
      lastCol = col;
      monthCols.push({ m: m, col: col });
    }

    var yearDays = cells.filter(function (c) { return c.count > 0; }).length;

    box.innerHTML =
      '<div class="heat-controls">' +
      years.map(function (y) {
        return '<button type="button" class="chip' + (y === year ? ' active' : '') +
          '" data-year="' + y + '" aria-pressed="' + (y === year ? 'true' : 'false') + '">' + y + '</button>';
      }).join('') +
      '<span class="tbl-meta">' + yearDays + ' 场 · ' +
      cells.reduce(function (n, c) { return n + c.count; }, 0) + ' 次演唱</span>' +
      '</div>' +

      '<div class="heat-wrap"><div class="heat-inner">' +
      '<div class="heat-grid" role="group" aria-label="' + year + ' 年演唱日历，方向键移动，回车查看当天演出"' +
      ' style="--weeks:' + totalWeeks + '">' +
      cells.map(function (c, idx) {
        /* data-on：这一格有没有演唱记录。不能用 aria-label 里的「演唱」去筛 ——
           「无演唱记录」里也有这两个字，会把空格子一起选中。 */
        return '<div class="heat-cell heat-l' + heatLevel(c.count) + '"' +
          ' role="button" tabindex="-1" data-date="' + c.date + '" data-i="' + idx + '"' +
          (c.count ? ' data-on="1"' : '') +
          ' style="--fx-i:' + Math.min(c.col + c.row, 64) + '"' +
          ' aria-label="' + c.date + (c.count ? '，演唱 ' + c.count + ' 首' : '，无演唱记录') + '"></div>';
      }).join('') +
      '</div>' +
      '<div class="heat-months" aria-hidden="true" style="--weeks:' + totalWeeks + '">' +
      monthCols.map(function (o) {
        return '<span style="grid-column:' + (o.col + 1) + ';">' + (o.m + 1) + '月</span>';
      }).join('') +
      '</div>' +
      '</div></div>' +
      '<div class="heat-scroll-hint">← 横向滚动查看全年 →</div>' +
      '<div class="heat-legend"><span>少</span>' +
      [0, 1, 2, 3, 4, 6, 9, 12].map(function (c) {
        return '<span class="sw heat-l' + heatLevel(c) + '"></span>';
      }).join('') + '<span>多</span>' +
      '<span class="heat-tip">悬停 / 方向键查看当日歌单 · 点击直达当天演出</span></div>' +
      /* 当日歌单面板：固定在图下方，不追指针、不挡路，键盘用户看到同一份内容 */
      '<div class="heat-detail" aria-live="polite"></div>' +

      P.sec('01', 'YEARLY', '年度明细') +
      '<div class="tbl-wrap"><table class="tbl" id="yearTable">' +
      '<caption>YEARLY · 每年场次与演唱量</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th data-sort="year" data-type="num" class="col-name">年份</th>' +
      '<th data-sort="days" data-type="num" class="col-count">演出场次</th>' +
      '<th data-sort="perf" data-type="num" class="col-count">演唱次数</th>' +
      '<th data-sort="newest" data-type="num" class="col-count col-opt">新歌首唱</th>' +
      '<th data-sort="avg" data-type="num" class="col-count col-opt">场均曲目</th>' +
      '<th class="col-date">最活跃月份</th>' +
      '</tr></thead><tbody>' + yearlyRows() + '</tbody></table></div>';
  }

  function yearlyRows() {
    var list = yearly().slice().reverse();          /* 默认最新年份在上 */
    var maxDays = list.reduce(function (m, r) { return Math.max(m, r.days); }, 1);
    var maxPerf = list.reduce(function (m, r) { return Math.max(m, r.perf); }, 1);
    return list.map(function (r, i) {
      return '<tr class="fx-rv" data-year="' + r.year + '">' +
        '<td class="c-idx col-idx">' + P.pad2(i + 1) + '</td>' +
        '<td class="c-name col-name"><button type="button" class="year-btn" data-year="' + r.year + '">' +
        '<span class="nm">' + r.year + '</span></button></td>' +
        '<td class="c-count col-count" data-v="' + r.days + '"><b class="num">' + r.days + '</b>' +
        '<span class="tbar"><i style="--w:' + (r.days / maxDays).toFixed(3) + '"></i></span></td>' +
        '<td class="c-count col-count" data-v="' + r.perf + '"><b class="num">' + D.fmtInt(r.perf) + '</b>' +
        '<span class="tbar"><i style="--w:' + (r.perf / maxPerf).toFixed(3) + '"></i></span></td>' +
        '<td class="c-count col-count col-opt" data-v="' + r.newest + '"><b class="num">' + r.newest + '</b></td>' +
        '<td class="c-count col-count col-opt" data-v="' + r.avg.toFixed(2) + '"><b class="num">' + r.avg.toFixed(1) + '</b></td>' +
        '<td class="c-date col-date">' + esc(r.best) + '</td>' +
        '</tr>';
    }).join('');
  }

  /* 热力图交互：悬停 / 聚焦在图下方的「当日歌单」面板里显示当天唱了什么，
     点击 / 回车进 #/live/<日期>。

     为什么不用悬浮 tooltip：提示框锚在格子下方，指针想移进框里就必然先穿过
     下面一格，mouseover 又把框挪到新格子下方 —— 框永远追着指针跑，人够不到。
     固定面板不追、不挡路，键盘用户看到的也是同一份内容。 */
  function bindHeat(box) {
    var grid = box.querySelector('.heat-grid');
    var panel = box.querySelector('.heat-detail');
    if (!grid || !panel) return;
    var day = dayMap();
    var cells = C.$$('.heat-cell', grid);
    if (!cells.length) return;
    var ranks = D.rankMap();
    var cursor = 0;

    /* roving tabindex：整张图只占一个 Tab 站位，方向键在格子间移动 */
    function focusAt(i) {
      if (i < 0 || i >= cells.length) return;
      cells[cursor].setAttribute('tabindex', '-1');
      cursor = i;
      cells[i].setAttribute('tabindex', '0');
      cells[i].focus();
    }
    for (var k = 0; k < cells.length; k++) {
      if (cells[k].dataset.on) { cursor = k; break; }
    }
    cells[cursor].setAttribute('tabindex', '0');

    function paint(el) {
      var d = el.dataset.date;
      var songs = day[d] || [];
      panel.innerHTML =
        '<div class="hd-head"><b class="num">' + d + '</b>' +
        '<span>' + (songs.length ? '演唱 ' + songs.length + ' 首' : '无演唱记录') + '</span>' +
        (songs.length ? '<a class="hd-go" href="' + C.buildHash('live', {}, d) + '">当天演出档案 →</a>' : '') +
        '</div>' +
        (songs.length
          ? '<div class="hd-songs">' + songs.map(function (n) {
            return '<a class="hd-song" href="' + C.buildHash('song', {}, encodeURIComponent(n)) + '">' +
              esc(n) + '<span class="num">#' + (ranks[n] || '—') + '</span></a>';
          }).join('') + '</div>'
          : '');
      panel.classList.toggle('is-empty', !songs.length);
    }
    paint(cells[cursor]);

    function open(el) {
      var d = el.dataset.date;
      if ((day[d] || []).length) C.go('live', {}, d);
    }

    grid.addEventListener('mouseover', function (e) {
      var cell = e.target.closest('.heat-cell');
      if (cell) paint(cell);
    });
    grid.addEventListener('focusin', function (e) {
      var cell = e.target.closest('.heat-cell');
      if (cell) { cursor = +cell.dataset.i; paint(cell); }
    });

    grid.addEventListener('click', function (e) {
      var cell = e.target.closest('.heat-cell');
      if (cell) open(cell);
    });

    grid.addEventListener('keydown', function (e) {
      var i = +e.target.dataset.i;
      if (isNaN(i)) return;
      var next = null;
      /* DOM 顺序 = 日期顺序：上下 ±1 天，左右 ±7 天 */
      if (e.key === 'ArrowDown') next = i + 1;
      else if (e.key === 'ArrowUp') next = i - 1;
      else if (e.key === 'ArrowRight') next = i + 7;
      else if (e.key === 'ArrowLeft') next = i - 7;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = cells.length - 1;
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e.target); return; }
      else return;
      e.preventDefault();
      focusAt(next);
    });
  }

  /* ═══════ 02 月度趋势：SVG 描线 + 月度明细表 ═════════════════════════ */

  function drawTrend(box) {
    var data = monthly();
    if (!data.length) { box.innerHTML = '<div class="empty">暂无数据</div>'; return; }

    /* padT 留 30 而不是 18：峰值标签要单独占一条带子，
       否则它和最高那条 Y 轴刻度挤在同一行上互相压。 */
    var W = 1000, Hh = 340, padL = 46, padB = 36, padT = 30;
    var maxY = Math.max.apply(null, data.map(function (d) { return Math.max(d.perf, d.newest); })) || 1;
    var step = (W - padL - 12) / data.length;
    function x(i) { return padL + i * step; }
    function y(v) { return padT + (1 - v / maxY) * (Hh - padT - padB); }

    var pts1 = data.map(function (d, i) { return x(i).toFixed(1) + ',' + y(d.perf).toFixed(1); });
    var pts2 = data.map(function (d, i) { return x(i).toFixed(1) + ',' + y(d.newest).toFixed(1); });
    var area = 'M' + x(0).toFixed(1) + ',' + y(0).toFixed(1) +
      ' L' + pts1.join(' L') +
      ' L' + x(data.length - 1).toFixed(1) + ',' + y(0).toFixed(1) + ' Z';

    /* 峰值标注：整条曲线里最高的那一个月，金色（之最） */
    var peak = 0;
    data.forEach(function (d, i) { if (d.perf > data[peak].perf) peak = i; });

    /* 峰值标签的锚点跟着位置走：贴左就往右伸（否则会伸进 Y 轴刻度区压住数字），
       贴右就往左伸，居中才用 middle。 */
    var peakAnchor = x(peak) < padL + 46 ? 'start' : (x(peak) > W - 70 ? 'end' : 'middle');

    var ticks = [];
    var tickStep = Math.max(1, Math.ceil(data.length / 12));
    data.forEach(function (d, i) {
      if (i % tickStep) return;
      ticks.push('<text x="' + x(i).toFixed(1) + '" y="' + (Hh - 12) + '" text-anchor="middle" ' +
        'font-size="10" class="chart-ink">' + d.m.slice(2, 4) + '.' + d.m.slice(5, 7) + '</text>');
    });
    var gridLines = [];
    for (var g = 0; g <= 4; g++) {
      var gy = padT + g * (Hh - padT - padB) / 4;
      gridLines.push(
        '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - 12) + '" y2="' + gy.toFixed(1) +
        '" class="chart-grid" stroke-width="1"/>' +
        '<text x="' + (padL - 8) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="10" class="chart-ink">' +
        Math.round(maxY * (1 - g / 4)) + '</text>');
    }
    var dots1 = data.map(function (d, i) {
      return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d.perf).toFixed(1) + '" r="' +
        (i === peak ? 4.2 : 2.4) + '" class="chart-perf' + (i === peak ? ' is-peak' : '') + '"' +
        ' style="--fx-i:' + Math.min(i, 40) + '"><title>' +
        D.fmtMonth(d.m) + ' 演唱 ' + d.perf + ' 次</title></circle>';
    }).join('');
    var dots2 = data.map(function (d, i) {
      return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d.newest).toFixed(1) + '" r="2" class="chart-new"' +
        ' style="--fx-i:' + Math.min(i, 40) + '"><title>' +
        D.fmtMonth(d.m) + ' 新歌 ' + d.newest + ' 首</title></circle>';
    }).join('');

    var label = '月度趋势：' + D.fmtMonth(data[0].m) + '至' + D.fmtMonth(data[data.length - 1].m) +
      '，共 ' + data.length + ' 个月。演唱次数最高的是 ' + D.fmtMonth(data[peak].m) +
      '，' + data[peak].perf + ' 次。';

    box.innerHTML =
      '<p class="chart-note">每月演唱次数（绯红）与新歌数（冰蓝）· 悬停数据点查看数值</p>' +
      '<div class="chart-wrap"><svg class="trend-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" ' +
      'aria-label="' + esc(label) + '" preserveAspectRatio="xMidYMid meet">' +
      gridLines.join('') +
      '<path d="' + area + '" class="chart-area"/>' +
      '<polyline points="' + pts1.join(' ') + '" fill="none" class="chart-perf" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<polyline points="' + pts2.join(' ') + '" fill="none" class="chart-new" stroke-width="1.5" stroke-dasharray="4 3" stroke-linejoin="round"/>' +
      '<line x1="' + x(peak).toFixed(1) + '" y1="' + padT + '" x2="' + x(peak).toFixed(1) + '" y2="' + (Hh - padB) +
      '" class="chart-peak-line"/>' +
      '<text x="' + (x(peak) + (peakAnchor === 'start' ? 6 : peakAnchor === 'end' ? -6 : 0)).toFixed(1) +
      '" y="' + (padT - 11) + '" text-anchor="' + peakAnchor + '" font-size="11" class="chart-peak">' +
      '峰值 ' + data[peak].perf + '</text>' +
      dots1 + dots2 + ticks.join('') +
      '</svg></div>' +
      '<div class="heat-legend"><span class="sw" style="background:var(--accent)"></span>演唱次数' +
      '<span class="sw" style="background:var(--ice);margin-left:1em;"></span>新歌数</div>' +

      P.sec('01', 'MONTHLY', '月度明细') +
      '<div class="tbl-wrap"><table class="tbl" id="monthTable">' +
      '<caption>MONTHLY · 每月演唱量与新歌</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th data-sort="m" data-type="text" class="col-name">月份</th>' +
      '<th data-sort="perf" data-type="num" class="col-count">演唱次数</th>' +
      '<th data-sort="newest" data-type="num" class="col-count">新歌首唱</th>' +
      '</tr></thead><tbody>' + monthlyRows() + '</tbody></table></div>';

    FX.draw(box.querySelector('.trend-svg'), { dur: 1500, stagger: 180 });
  }

  function monthlyRows() {
    var data = monthly().slice().reverse();
    var maxPerf = data.reduce(function (m, r) { return Math.max(m, r.perf); }, 1);
    var maxNew = data.reduce(function (m, r) { return Math.max(m, r.newest); }, 1);
    return data.map(function (r, i) {
      return '<tr class="fx-rv">' +
        '<td class="c-idx col-idx">' + P.pad2(i + 1) + '</td>' +
        /* 月份是入口（v5.1）：那个月的点歌榜 / 最近点歌都在点歌统计页，参数已经支持 */
        '<td class="c-name col-name"><a class="tag-link" href="' +
        C.buildHash('requests', { kind: 'month', m: r.m }) + '" title="看 ' + r.m +
        ' 的点歌榜与当月点歌">' + r.m.replace('-', '.') + '</a></td>' +
        '<td class="c-count col-count" data-v="' + r.perf + '"><b class="num">' + r.perf + '</b>' +
        '<span class="tbar"><i style="--w:' + (r.perf / maxPerf).toFixed(3) + '"></i></span></td>' +
        '<td class="c-count col-count" data-v="' + r.newest + '"><b class="num">' + r.newest + '</b>' +
        '<span class="tbar"><i style="--w:' + (r.newest / maxNew).toFixed(3) + '"></i></span></td>' +
        '</tr>';
    }).join('');
  }

  /* ═══════ 03 标签分布 ═══════════════════════════════════════════════ */

  function drawTags(box) {
    var list = tagStats();
    var max = list.length ? list[0].songs : 1;
    var maxPerf = list.reduce(function (m, r) { return Math.max(m, r.perf); }, 1);

    box.innerHTML =
      '<p class="chart-note">全部 ' + list.length + ' 个标签 · 条形长度相对最大值 · 点标签看该标签下的歌</p>' +
      '<div class="tbl-wrap"><table class="tbl" id="tagTable">' +
      '<caption>TAGS · 标签分布</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th data-sort="tag" data-type="text" class="col-name">标签</th>' +
      '<th data-sort="songs" data-type="num" class="col-count">曲目数</th>' +
      '<th data-sort="pct" data-type="num" class="col-count col-opt">占全部</th>' +
      '<th data-sort="perf" data-type="num" class="col-count col-opt">演唱次数</th>' +
      '<th class="col-act" aria-label="查看"></th>' +
      '</tr></thead><tbody>' +
      list.map(function (t, i) {
        return '<tr class="fx-rv" data-tag="' + esc(t.tag) + '">' +
          '<td class="c-idx col-idx">' + (i < 10 ? '<b>★</b>' : '') + P.pad2(i + 1) + '</td>' +
          '<td class="c-name col-name"><a class="tag-link" href="' + C.buildHash('songs', { tag: t.tag }) + '">' +
          '<span class="nm">' + esc(t.tag) + '</span></a></td>' +
          '<td class="c-count col-count" data-v="' + t.songs + '"><b class="num">' + t.songs + '</b>' +
          '<span class="tbar"><i style="--w:' + (t.songs / max).toFixed(3) + '"></i></span></td>' +
          '<td class="c-count col-count col-opt" data-v="' + t.pct.toFixed(2) + '"><b class="num">' + t.pct.toFixed(1) + '%</b></td>' +
          '<td class="c-count col-count col-opt" data-v="' + t.perf + '"><b class="num">' + D.fmtInt(t.perf) + '</b>' +
          '<span class="tbar"><i style="--w:' + (t.perf / maxPerf).toFixed(3) + '"></i></span></td>' +
          '<td class="c-act col-act"><span class="row-go" aria-hidden="true">→</span></td>' +
          '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  /* ═══════ 04 原唱排行 ═══════════════════════════════════════════════ */

  function drawArtists(box) {
    var all = window.SUI.songs.artists.filter(function (a) { return a.name !== '未知'; });
    var list = all.slice().sort(function (a, b) {
      return b.perf - a.perf || b.songs - a.songs || a.name.localeCompare(b.name, 'zh');
    }).slice(0, ARTIST_TOP);
    var maxPerf = list.length ? list[0].perf : 1;
    var maxSongs = list.reduce(function (m, r) { return Math.max(m, r.songs); }, 1);

    box.innerHTML =
      '<p class="chart-note">按演唱次数取前 ' + list.length + ' 位 · 点一行看该原唱的歌</p>' +
      '<div class="tbl-wrap"><table class="tbl" id="artistTopTable">' +
      '<caption>ARTISTS · 原唱排行</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th data-sort="name" data-type="text" class="col-name">原唱</th>' +
      '<th data-sort="perf" data-type="num" class="col-count">演唱次数</th>' +
      '<th data-sort="songs" data-type="num" class="col-count">收录歌曲</th>' +
      '<th data-sort="avg" data-type="num" class="col-count col-opt">单曲均唱</th>' +
      '<th class="col-act" aria-label="查看"></th>' +
      '</tr></thead><tbody>' +
      list.map(function (a, i) {
        var avg = a.songs ? a.perf / a.songs : 0;
        return '<tr class="fx-rv" data-artist="' + esc(a.name) + '">' +
          '<td class="c-idx col-idx">' + (i < 10 ? '<b>★</b>' : '') + P.pad2(i + 1) + '</td>' +
          '<td class="c-name col-name"><a class="tag-link" href="' + C.buildHash('songs', { artist: a.name }) + '" title="看 ' + esc(a.name) + ' 的全部歌曲">' +
          '<span class="nm">' + esc(a.name) + '</span></a></td>' +
          '<td class="c-count col-count" data-v="' + a.perf + '"><b class="num">' + D.fmtInt(a.perf) + '</b>' +
          '<span class="tbar"><i style="--w:' + (a.perf / maxPerf).toFixed(3) + '"></i></span></td>' +
          '<td class="c-count col-count" data-v="' + a.songs + '"><b class="num">' + a.songs + '</b>' +
          '<span class="tbar"><i style="--w:' + (a.songs / maxSongs).toFixed(3) + '"></i></span></td>' +
          '<td class="c-count col-count col-opt" data-v="' + avg.toFixed(2) + '"><b class="num">' + avg.toFixed(1) + '</b></td>' +
          '<td class="c-act col-act"><span class="row-go" aria-hidden="true">→</span></td>' +
          '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  C.registerView('insights', {
    title: '数据洞察',
    stage: true,
    render: render
  });
})();
