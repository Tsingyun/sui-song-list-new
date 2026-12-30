/* ═══════ 视图：数据洞察（v5.4 单页叙事）═══════
   旧版是四个页签（演唱日历 / 月度趋势 / 标签分布 / 原唱排行），
   每次只看一块，其余三块被收在标签后面 —— 想比较「这一年唱得多、
   那个月标签变了」得来回点，而且四张明细表加起来近两百行数字。

   v5.4 改成**一页读到底**：
     ① 开场一句总述 + 三个「之最」（最亮的一年 / 最热闹的月 / 最长的停歇）
     ② 演唱日历：所有年份自上而下排开，一年一块，每月一个小日历
     ③ 月度趋势：一条面积线 + 三个关键节点，不再有月度明细表
     ④ 标签分布：前 10 名条形，长尾用一行收口
     ⑤ 原唱排行：前 12 名条形
   从上往下滚，不用点任何东西就能把全部数据看完。

   四条实现纪律：
   ① 派生数据（日期 → 歌名、每月演唱、每年汇总、标签聚合、断档）模块级缓存，
      全页只算一次 —— 1162 首 × 3457 条，重复算会明显卡。
   ② 页面不再有「就地重画」：没有页签就没有切页签的重渲，
      DOM 只建一次，动画全部交给 FX（reveal / draw / countAll）。
   ③ 旧链接 ?tab=calendar 之类仍然能用：映射到对应区块并滚过去。
   ④ 热力格子按「年」分组做 roving tabindex：一年一个 Tab 站位，
      方向键 ±1 天 / ±7 天，和视觉上的「上下 = 天、左右 = 周」一致。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;
  var MIN = '2022-09';

  var SECTIONS = [
    { id: 'calendar', no: '01', cn: '演唱日历', en: 'CALENDAR' },
    { id: 'trend', no: '02', cn: '月度趋势', en: 'TREND' },
    { id: 'tags', no: '03', cn: '标签分布', en: 'TAGS' },
    { id: 'artists', no: '04', cn: '原唱排行', en: 'ARTISTS' }
  ];
  var ANCHOR = { calendar: 'ins-calendar', trend: 'ins-trend', tags: 'ins-tags', artists: 'ins-artists' };
  var ARTIST_TOP = 12;
  var TAG_TOP = 10;

  /* ═══════ 派生数据（全部惰性 + 缓存）══════════════════════════════════ */

  /* 日期 → 当天歌名。直接复用 domain 层的 dayIndex（已缓存），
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

  /* 每年：演出场次 / 演唱次数 / 最活跃月份 */
  var __yearly = null;
  function yearly() {
    if (__yearly) return __yearly;
    var day = dayMap(), map = {};
    Object.keys(day).forEach(function (d) {
      var y = d.slice(0, 4);
      var o = map[y] || (map[y] = { year: y, days: 0, perf: 0, byMonth: {} });
      o.days++;
      o.perf += day[d].length;
      var m = d.slice(5, 7);
      o.byMonth[m] = (o.byMonth[m] || 0) + 1;
    });
    __yearly = yearList().map(function (y) {
      var o = map[y] || { year: y, days: 0, perf: 0, byMonth: {} };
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

  /* 时间轴上的「之最」：最亮的一年 / 最热闹的一个月 / 最长的一次停歇。
     停歇天数按「有歌单的日子」算 —— 它衡量的是「多久没开播唱歌」，
     不是「多久没唱某首歌」。 */
  var __facts = null;
  function facts() {
    if (__facts) return __facts;
    var ys = yearly(), ms = monthly();
    var peakY = ys[0] || { year: '—', perf: 0, days: 0, avg: 0 };
    var peakM = ms[0] || { m: '—', perf: 0, newest: 0 };
    ys.forEach(function (y) { if (y.perf > peakY.perf) peakY = y; });
    ms.forEach(function (m) { if (m.perf > peakM.perf) peakM = m; });

    var ds = Object.keys(dayMap()).sort();
    var gap = { days: 0, from: '', to: '' };
    var run = 0, runBest = { n: 0, end: '' };
    for (var i = 1; i < ds.length; i++) {
      var g = Math.round((new Date(ds[i]) - new Date(ds[i - 1])) / 86400000);
      if (g > gap.days) gap = { days: g, from: ds[i - 1], to: ds[i] };
    }
    ms.forEach(function (m) {
      if (m.perf > 0) { run++; if (run > runBest.n) runBest = { n: run, end: m.m }; }
      else run = 0;
    });

    __facts = {
      peakYear: peakY, peakMonth: peakM, gap: gap,
      streak: runBest, first: ds[0] || '', last: ds[ds.length - 1] || '',
      showDays: ds.length
    };
    return __facts;
  }

  /* ═══════ 小工具 ═══════════════════════════════════════════════════════ */

  function ym(d) { return d ? d.slice(0, 4) + '.' + d.slice(5, 7) : ''; }
  function ymd(d) { return d ? d.replace(/-/g, '.') : ''; }

  /* 热力档位：0–7 交给 CSS 决定颜色（浅色越高越深、深色越高越亮） */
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

  /* ═══════ ① 开场：一句总述 + 三个之最 ═════════════════════════════════ */

  function briefHtml() {
    var S = D.stats(), F = facts();
    var months = monthly().length;
    var y = F.peakYear, m = F.peakMonth;

    return '<div class="ins-lead">' +
      '<p>把 <b class="num">' + months + '</b> 个月摊平，节奏就看得见了 —— ' +
      '<b class="num">' + D.fmtInt(S.performances) + '</b> 次开口、' +
      '<b class="num">' + D.fmtInt(S.total) + '</b> 首歌。' +
      '下面按「一年 → 一个月 → 一天」的顺序铺开，往下滚就行。</p>' +
      '</div>' +

      '<div class="ins-facts">' +
      '<article class="ins-fact">' +
      '<p class="if-k">最亮的一年 <i>PEAK YEAR</i></p>' +
      '<p class="if-v"><b data-count="' + y.perf + '">' + D.fmtInt(y.perf) + '</b><i>次 · ' + esc(y.year) + '</i></p>' +
      '<p class="if-d">' + y.days + ' 个夜晚，平均一场 ' + y.avg.toFixed(1) + ' 首</p>' +
      '</article>' +
      '<article class="ins-fact">' +
      '<p class="if-k">最热闹的一个月 <i>PEAK MONTH</i></p>' +
      '<p class="if-v"><b data-count="' + m.perf + '">' + D.fmtInt(m.perf) + '</b><i>次 · ' + esc(ym(m.m)) + '</i></p>' +
      '<p class="if-d">' + m.newest + ' 首新歌在那个月第一次被唱</p>' +
      '</article>' +
      (F.gap.days
        ? '<article class="ins-fact">' +
          '<p class="if-k">最长的一次停歇 <i>THE LONGEST GAP</i></p>' +
          '<p class="if-v"><b data-count="' + F.gap.days + '">' + D.fmtInt(F.gap.days) + '</b><i>天</i></p>' +
          '<p class="if-d">' + ymd(F.gap.from) + ' → ' + ymd(F.gap.to) + '</p>' +
          '</article>'
        : '') +
      '</div>';
  }

  /* ═══════ ② 演唱日历：所有年份自上而下，一年一块、一月一格 ═══════════
     旧版的困惑集中在三处：
       · 一年一屏，换年份要点 chip，跨年比较得来回切；
       · 月份标尺是独立 div，靠 grid-column 对齐到周列，53 列一旦四舍五入，
         标签就飘到隔壁月份头上；
       · 窄屏要横向滚动，滚到右边已经不知道自己在看几月。
     现在：每月一个**独立的 7 行小日历**，月份标签就在自己那一块头顶上，
     不存在跨列对齐；一年只占一条，五年一次看到底；
     放不下就整月换行，永不横向滚动。 */

  function monthBlock(y, m, day, yStart) {
    var last = new Date(y, m + 1, 0).getDate();
    var lead = (new Date(y, m, 1).getDay() + 6) % 7;   /* 周一 = 0 */
    var cells = '';
    for (var b = 0; b < lead; b++) cells += '<span class="im-blank" aria-hidden="true"></span>';
    for (var d = 1; d <= last; d++) {
      var ds = y + '-' + P.pad2(m + 1) + '-' + P.pad2(d);
      var n = (day[ds] || []).length;
      var idx = Math.round((new Date(y, m, d) - yStart) / 86400000);
      cells += '<div class="heat-cell heat-l' + heatLevel(n) + '"' +
        (n ? ' data-on="1"' : '') +
        ' data-date="' + ds + '" data-i="' + idx + '"' +
        ' role="button" tabindex="-1"' +
        ' aria-label="' + ds + (n ? '，演唱 ' + n + ' 首' : '，暂无演唱记录') + '"></div>';
    }
    return '<div class="im">' +
      '<span class="im-label">' + (m + 1) + '月</span>' +
      '<div class="im-grid">' + cells + '</div>' +
      '</div>';
  }

  /* 星期轴：7 行里只标 一 / 三 / 五 / 日。
     每个月的网格都是固定 7 行，所以一条轴就能管住同一年里所有月份 ——
     没有这条轴，用户只看到「一堆方块」，分不清哪一行是周末。 */
  function wdAxis() {
    var lab = ['一', '', '三', '', '五', '', '日'];
    return '<div class="im iy-wd" aria-hidden="true">' +
      '<span class="im-label">周</span>' +
      '<div class="wd-grid">' + lab.map(function (t) {
        return '<i>' + t + '</i>';
      }).join('') + '</div>' +
      '</div>';
  }

  function calendarHtml() {
    var day = dayMap();
    var ys = yearly().slice().reverse();          /* 最新年份在上，与站内其它列表一致 */
    var keys = Object.keys(day).sort();
    var lo = keys[0] || '', hi = keys[keys.length - 1] || '';

    var body = ys.map(function (o) {
      var y = +o.year;
      var yStart = new Date(y, 0, 1);
      var from = 0, to = 11;
      if (lo.slice(0, 4) === o.year) from = +lo.slice(5, 7) - 1;
      if (hi.slice(0, 4) === o.year) to = +hi.slice(5, 7) - 1;
      var months = '';
      for (var m = from; m <= to; m++) months += monthBlock(y, m, day, yStart);
      return '<div class="iy" data-year="' + o.year + '">' +
        '<div class="iy-head">' +
        '<b class="iy-year">' + o.year + '</b>' +
        '<span class="iy-meta"><b class="num">' + o.days + '</b> 场 · ' +
        '<b class="num">' + D.fmtInt(o.perf) + '</b> 次</span>' +
        '</div>' +
        '<div class="iy-months">' + wdAxis() + months + '</div>' +
        '</div>';
    }).join('');

    return '<section class="ins-sec" id="ins-calendar">' +
      P.sec('01', 'CALENDAR', '演唱日历',
        '<span class="flag-link">' + ys.length + ' 年 · ' + keys.length + ' 场</span>') +
      '<p class="ins-sub">颜色越深，当天收录的歌越多。点有颜色的方格查看歌单，或按月查找演出日。</p>' +
      '<div class="day-finder"><select id="showMonth" class="select" aria-label="演出月份"></select>' +
      '<button class="btn btn-ghost" type="button" id="findDay" aria-controls="palResults">查找演出日</button></div>' +
      '<div class="ins-cal">' + body + '</div>' +
      '<div class="heat-legend"><span>少</span>' +
      [0, 1, 2, 3, 4, 6, 9, 12].map(function (c) {
        return '<span class="sw heat-l' + heatLevel(c) + '"></span>';
      }).join('') + '<span>多</span>' +
      '<span class="heat-tip">方向键也能在格子里走</span></div>' +
      '<div class="cal-tooltip" id="cal-tooltip" role="tooltip" hidden></div>' +
      '</section>';
  }

  /* ═══════ ③ 月度趋势 ═══════════════════════════════════════════════════ */

  function trendHtml() {
    var data = monthly();
    if (!data.length) return '<section class="ins-sec" id="ins-trend"><div class="empty">暂无数据</div></section>';

    var W = 1000, Hh = 300, padL = 34, padB = 34, padT = 44;
    var maxY = Math.max.apply(null, data.map(function (d) { return d.perf; })) || 1;
    var step = (W - padL - 10) / Math.max(1, data.length - 1);
    function x(i) { return padL + i * step; }
    function y(v) { return padT + (1 - v / maxY) * (Hh - padT - padB); }

    // Monotone cubic interpolation keeps peaks and troughs at their recorded values.
    const heights = data.map(d => y(d.perf));
    const slopes = heights.slice(1).map((height, i) => height - heights[i]);
    const tangent = heights.map((_, i) => {
      const before = slopes[i - 1], after = slopes[i];
      if (before == null || after == null) return before ?? after ?? 0;
      return before * after > 0 ? 2 * before * after / (before + after) : 0;
    });
    const point = (a, b) => a.toFixed(1) + ',' + b.toFixed(1);
    const line = 'M' + point(x(0), heights[0]) + slopes.map((_, i) =>
      ' C' + point(x(i) + step / 3, heights[i] + tangent[i] / 3) +
      ' ' + point(x(i + 1) - step / 3, heights[i + 1] - tangent[i + 1] / 3) +
      ' ' + point(x(i + 1), heights[i + 1])
    ).join('');
    const area = line + ' L' + point(x(data.length - 1), y(0)) + ' L' + point(x(0), y(0)) + ' Z';

    var peak = 0;
    data.forEach(function (d, i) { if (d.perf > data[peak].perf) peak = i; });
    var peakAnchor = x(peak) < padL + 60 ? 'start' : (x(peak) > W - 80 ? 'end' : 'middle');

    /* 三条横线就够（0 / 一半 / 最高）：五条以上会盖住面积图本身的起伏 */
    var grid = [0, .5, 1].map(function (f) {
      var gy = padT + (1 - f) * (Hh - padT - padB);
      return '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - 10) + '" y2="' + gy.toFixed(1) +
        '" class="chart-grid" stroke-width="1"/>' +
        '<text x="' + (padL - 8) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" font-size="10" ' +
        'class="chart-ink">' + Math.round(maxY * f) + '</text>';
    }).join('');

    /* 横轴只在「每年 1 月」和第一个月上写字：40 个月全标会糊成一条灰边 */
    var ticks = data.map(function (d, i) {
      var jan = d.m.slice(5, 7) === '01';
      if (!jan && i !== 0) return '';
      return '<line x1="' + x(i).toFixed(1) + '" y1="' + padT + '" x2="' + x(i).toFixed(1) + '" y2="' + (Hh - padB) +
        '" class="chart-grid" stroke-width="1" stroke-dasharray="2 6"/>' +
        '<text x="' + x(i).toFixed(1) + '" y="' + (Hh - 12) + '" text-anchor="' + (i === 0 ? 'start' : 'middle') +
        '" font-size="10" class="chart-ink">' +
        (jan ? d.m.slice(0, 4) : d.m.slice(2, 4) + '.' + d.m.slice(5, 7)) + '</text>';
    }).join('');

    var dots = data.map(function (d, i) {
      return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d.perf).toFixed(1) + '" r="' +
        (i === peak ? 4.4 : 2.2) + '" class="chart-perf' + (i === peak ? ' is-peak' : '') + '">' +
        '<title>' + D.fmtMonth(d.m) + ' 演唱 ' + d.perf + ' 次</title></circle>';
    }).join('');

    var label = '月度趋势：' + D.fmtMonth(data[0].m) + '至' + D.fmtMonth(data[data.length - 1].m) +
      '，共 ' + data.length + ' 个月。最高是 ' + D.fmtMonth(data[peak].m) + '，' + data[peak].perf + ' 次。';
    var F = facts();
    var lastM = data[data.length - 1];

    return '<section class="ins-sec" id="ins-trend">' +
      P.sec('02', 'TREND', '月度趋势',
        '<span class="flag-link">' + data.length + ' 个月</span>') +
      '<p class="ins-sub">曲线是每个月唱了多少次。抬起来的那几段，就是场次变密、' +
      '或者一批新歌进来的月份。</p>' +
      '<div class="chart-wrap"><svg class="trend-svg" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" ' +
      'aria-label="' + esc(label) + '">' +
      grid + ticks +
      '<path d="' + area + '" class="chart-area"/>' +
      '<path d="' + line + '" fill="none" class="chart-perf" stroke-width="1.8" stroke-linecap="round"/>' +
      '<line x1="' + x(peak).toFixed(1) + '" y1="' + padT + '" x2="' + x(peak).toFixed(1) + '" y2="' + (Hh - padB) +
      '" class="chart-peak-line"/>' +
      '<text x="' + (x(peak) + (peakAnchor === 'start' ? 6 : peakAnchor === 'end' ? -6 : 0)).toFixed(1) +
      '" y="' + (padT - 12) + '" text-anchor="' + peakAnchor + '" font-size="11" class="chart-peak">' +
      '峰值 ' + data[peak].perf + ' 次 · ' + ym(data[peak].m) + '</text>' +
      dots +
      '</svg></div>' +
      /* 手机上 41 个月放不进一屏，图表允许横向滚动 —— 但必须明说，
         否则用户只看到「曲线在 2024 断掉了」。 */
      '<p class="ins-scroll-hint">← 左右滑动看完整曲线 →</p>' +
      '<div class="ins-nodes">' +
      '<div class="in-item"><span class="in-k">最高峰</span>' +
      '<b class="in-v">' + esc(ym(F.peakMonth.m)) + '</b>' +
      '<i class="in-d">' + D.fmtInt(F.peakMonth.perf) + ' 次演唱</i></div>' +
      '<div class="in-item"><span class="in-k">最长的连续</span>' +
      '<b class="in-v">' + F.streak.n + ' 个月</b>' +
      '<i class="in-d">' + (F.streak.n >= data.length
        ? '从 ' + esc(ym(data[0].m)) + ' 起，一个月都没空过'
        : '一直到 ' + esc(ym(F.streak.end)) + '，每个月都有开播') + '</i></div>' +
      '<div class="in-item"><span class="in-k">最近一个月</span>' +
      '<b class="in-v">' + esc(ym(lastM.m)) + '</b>' +
      '<i class="in-d">' + lastM.perf + ' 次 · ' + lastM.newest + ' 首新歌</i></div>' +
      '</div>' +
      '</section>';
  }

  /* ═══════ ④⑤ 条形排行（标签 / 原唱共用一套） ═════════════════════════ */

  function barList(list, opts) {
    return '<div class="ins-bars">' + list.map(function (it, i) {
      var href = opts.href(it, i);
      var open = href
        ? '<a class="ins-bar" href="' + esc(href) + '" title="' + esc(opts.title(it)) + '">'
        : '<div class="ins-bar">';
      return open +
        '<span class="ib-label">' + esc(it.label) + '</span>' +
        '<span class="ib-track"><i class="ib-fill' + (i === 0 ? ' is-top' : '') +
        '" style="--w:' + (it.n / opts.max).toFixed(3) + ';--i:' + Math.min(i, 14) + '"></i></span>' +
        '<span class="ib-num">' + esc(it.num) + (it.sub ? '<em>' + esc(it.sub) + '</em>' : '') + '</span>' +
        (href ? '</a>' : '</div>');
    }).join('') + '</div>';
  }

  function tagsHtml() {
    var list = tagStats();
    var top = list.slice(0, TAG_TOP);
    var rest = list.slice(TAG_TOP);
    var restSongs = rest.reduce(function (n, r) { return n + r.songs; }, 0);
    var max = top.length ? top[0].songs : 1;

    return '<section class="ins-sec" id="ins-tags">' +
      P.sec('03', 'TAGS', '标签分布',
        '<span class="flag-link">' + list.length + ' 个标签</span>') +
      '<p class="ins-sub">一首歌可以贴好几个标签，所以「曲目数」加起来会超过收录总数' +
      '（' + D.fmtInt(D.stats().total) + ' 首）。下面是出现最多的 ' + top.length + ' 个；' +
      '点一行去看那个标签下的全部歌曲。</p>' +
      barList(top.map(function (t) {
        return { label: t.tag, n: t.songs, num: t.songs + ' 首', sub: t.pct.toFixed(1) + '%', tag: t.tag };
      }), {
        max: max,
        href: function (it) { return C.buildHash('songs', { tag: it.tag }); },
        title: function (it) { return '看「' + it.tag + '」标签下的全部歌曲'; }
      }) +
      (rest.length
        ? '<p class="ins-tail">另外 ' + rest.length + ' 个标签是长尾：合起来一共 ' +
          D.fmtInt(restSongs) + ' 次贴标，平均每个只落在一两首歌上。</p>'
        : '') +
      '</section>';
  }

  function artistsHtml() {
    var all = window.SUI.songs.artists.filter(function (a) { return a.name !== '未知'; });
    var list = all.slice().sort(function (a, b) {
      return b.perf - a.perf || b.songs - a.songs || a.name.localeCompare(b.name, 'zh');
    }).slice(0, ARTIST_TOP);
    var max = list.length ? list[0].perf : 1;
    if (!list.length) return '';

    return '<section class="ins-sec" id="ins-artists">' +
      P.sec('04', 'ARTISTS', '原唱排行',
        '<span class="flag-link">前 ' + list.length + ' 位</span>') +
      '<p class="ins-sub">按被唱的次数排。一位原唱被反复唱，说明那一批歌真的留下来了。</p>' +
      barList(list.map(function (a) {
        return { label: a.name, n: a.perf, num: D.fmtInt(a.perf) + ' 次', sub: a.songs + ' 首', artist: a.name };
      }), {
        max: max,
        href: function (it) { return C.buildHash('songs', { artist: it.artist }); },
        title: function (it) { return '看 ' + it.artist + ' 的全部歌曲'; }
      }) +
      '</section>';
  }

  /* ═══════ 绑交互 ═══════════════════════════════════════════════════════ */

  /* 当日歌单面板：固定在图下方，不追指针、不挡路。
     为什么不用悬浮 tooltip：提示框锚在格子下方，指针想移进框里必然先穿过
     下面一格，mouseover 又把框挪到新格子下方 —— 框永远追着指针跑，人够不到。 */
  function bindCalendar(box) {
    if (!box) return;
    const tooltip = box.querySelector('.cal-tooltip');
    const calendar = box.querySelector('.ins-cal');
    const month = box.querySelector('#showMonth');
    const months = new Set(D.dayList().map(d => d.slice(0,7)).reverse());
    for (const key of months) month.add(new Option(key.replace('-', ' 年 ') + ' 月', key));
    box.querySelector('#findDay').addEventListener('click', event => {
      window.SUIPalette.openDays(month.value, event.currentTarget);
    });
    const day = dayMap();
    let activeCell;

    function hide() {
      activeCell?.removeAttribute('aria-describedby');
      activeCell = null;
      tooltip.hidden = true;
    }

    function show(cell, pointer) {
      if (cell !== activeCell) {
        hide();
        activeCell = cell;
        const date = cell.dataset.date;
        const songs = day[date] || [];
        const spacious = songs.length > 12 && innerWidth >= 760 && innerHeight >= 650;
        tooltip.classList.toggle('cal-tooltip-wide', spacious);
        const limit = spacious ? 24 : innerHeight < 550 ? 6 : 12;
        tooltip.innerHTML = '<div class="cal-tooltip-head"><b>' + date + '</b><span>' +
          (songs.length ? songs.length + ' 首' : '这天暂无演唱记录') + '</span></div>' +
          (songs.length ? '<ul>' + songs.slice(0, limit).map(name => '<li>' + esc(name) + '</li>').join('') + '</ul>' : '') +
          (songs.length > limit ? '<small>另有 ' + (songs.length - limit) + ' 首，点击日期查看完整歌单</small>' : '');
        cell.setAttribute('aria-describedby', tooltip.id);
        tooltip.hidden = false;
      }

      const rect = cell.getBoundingClientRect();
      const px = pointer?.clientX ?? rect.right;
      const py = pointer?.clientY ?? rect.top;
      const gap = 14, margin = 8;
      const left = px + gap + tooltip.offsetWidth <= innerWidth - margin
        ? px + gap : px - gap - tooltip.offsetWidth;
      tooltip.style.left = Math.max(margin, left) + 'px';
      tooltip.style.top = Math.max(margin, Math.min(py + gap, innerHeight - tooltip.offsetHeight - margin)) + 'px';
    }

    calendar.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const cell = event.target.closest('.heat-cell');
      if (cell) show(cell, event);
      else hide();
    });
    calendar.addEventListener('pointerleave', hide);
    calendar.addEventListener('wheel', hide, { passive: true });

    function open(el) {
      hide();
      var d = el.dataset.date;
      const tracks = D.songsOnDay(d);
      if (!tracks.length) return;
      C.openModal({
        kicker: 'SETLIST · ' + tracks.length + ' 首',
        title: d.replace(/-/g, '.'),
        body: '<div class="day-preview">' + tracks.map((n, i) =>
          '<a href="' + C.buildHash('song', {}, encodeURIComponent(n)) +
          '"><small>' + P.pad2(i + 1) + '</small><strong>' + esc(n) + '</strong>↗</a>'
        ).join('') + '</div><a class="btn btn-primary" href="' +
          C.buildHash('live', {}, d) + '">查看完整场次 →</a>'
      });
    }

    C.$$('.iy', box).forEach(function (block) {
      var cells = C.$$('.heat-cell[data-i]', block);
      if (!cells.length) return;
      var cursor = 0;
      /* 每年只占一个 Tab 站位：第一个有演出的日子接手，方向键在里面走 */
      for (var k = 0; k < cells.length; k++) {
        if (cells[k].dataset.on) { cursor = k; break; }
      }
      cells[cursor].setAttribute('tabindex', '0');

      function focusAt(i) {
        if (i < 0 || i >= cells.length) return;
        cells[cursor].setAttribute('tabindex', '-1');
        cursor = i;
        cells[i].setAttribute('tabindex', '0');
        cells[i].focus();
      }

      block.addEventListener('focusin', function (e) {
        var cell = e.target.closest('.heat-cell');
        if (cell?.matches(':focus-visible')) show(cell);
      });
      block.addEventListener('focusout', hide);
      block.addEventListener('click', function (e) {
        var cell = e.target.closest('.heat-cell');
        if (cell && cell.dataset.date) open(cell);
      });
      block.addEventListener('keydown', function (e) {
        var cell = e.target.closest('.heat-cell');
        if (!cell || cell.dataset.i == null) return;
        if (e.key === 'Escape') { hide(); return; }
        var i = +cell.dataset.i, want = null;
        if (e.key === 'ArrowDown') want = i + 1;
        else if (e.key === 'ArrowUp') want = i - 1;
        else if (e.key === 'ArrowRight') want = i + 7;
        else if (e.key === 'ArrowLeft') want = i - 7;
        else if (e.key === 'Home') want = 0;
        else if (e.key === 'End') want = cells[cells.length - 1].dataset.i;
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(cell); return; }
        else return;
        e.preventDefault();
        /* data-i 是「距 1 月 1 日的天数」，与 DOM 顺序一致，但月首有留白，
           所以按值找下标，不能直接拿 want 当数组下标 */
        for (var j = 0; j < cells.length; j++) {
          if (+cells[j].dataset.i === +want) { focusAt(j); return; }
        }
      });
    });
  }

  /* ═══════ 渲染 ═══════════════════════════════════════════════════════════ */

  function render(params, container) {
    var S = window.SUI.songs.stats;
    var ms = monthly();
    var firstM = ms.length ? ms[0].m : '';
    var lastM = ms.length ? ms[ms.length - 1].m : '';
    var F = facts();

    container.innerHTML =
      P.head({
        recordArt: 'record',
        no: 'ARCHIVE 06 / 08',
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
          sub: firstM && lastM ? ym(firstM) + ' — ' + ym(lastM) : ''
        },
        lede: '从日历选一天，看看那晚唱了什么。<br>继续往下，回顾每个月的演唱趋势。',
        actions: [
          { label: '年度回顾 →', href: C.buildHash('review') },
          { label: '全部歌曲 →', href: C.buildHash('songs', { section: 'list' }) }
        ]
      }) +
      '<div class="pg-main">' +
      calendarHtml() +
      briefHtml() +
      trendHtml() +
      tagsHtml() +
      artistsHtml() +
      P.note('格子、柱、线说的是同一件事 —— <b class="num">' + D.fmtInt(S.days) +
        '</b> 个演出日、<b class="num">' + D.fmtInt(S.total) + '</b> 首歌。' +
        '第一次开口在 <b>' + ymd(F.first) + '</b>，最近一次在 <b>' + ymd(F.last) + '</b>。') +
      '</div>';

    bindCalendar(container.querySelector('#ins-calendar'));
    FX.countAll(container);
    FX.reveal(container, '.ins-lead, .ins-fact, .ins-sub, .ins-nodes');
    FX.reveal(container, '.im', { cap: 8 });
    FX.reveal(container, '.ins-bar', { cap: 14 });
    FX.draw(container.querySelector('.trend-svg'), { dur: 1400, stagger: 160 });

    /* 旧链接 ?tab=xxx 仍然可用：滚到对应区块，而不是失效成「第一屏」 */
    var want = params && params.tab && ANCHOR[params.tab];
    if (want) {
      setTimeout(function () {
        var el = container.querySelector('#' + want);
        if (el) el.scrollIntoView({ block: 'start' });
      }, 90);
    }
  }

  C.registerView('insights', {
    title: '数据洞察',
    stage: true,
    render: render
  });
})();
