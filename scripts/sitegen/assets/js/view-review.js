/* ═══════════════════════════════════════════════════════════════════════════
   年度回顾（#/review?y=<年份>）
   ───────────────────────────────────────────────────────────────────────────
   全部数据从现有 payload 现算（逐日演唱记录 dates + 曲库 songs + 点歌 raw），
   不新增任何需要人工维护的数据文件。

   页面结构（v5 双版面）：
     黑场页头（巨型年份）→ 01 年度数字 → 02 年度之最 → 03 月度节奏
     → 04 年度歌单 → 05 年度首唱 → 06 年度点歌

   性能：一年数据要扫一遍 1172 首歌的日期数组（约 3500 条），单次几毫秒。
   按年份缓存（yearData 的 __yd），前后翻年不重算。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;
  let chartObserver;
  C.onRoute(() => { chartObserver?.disconnect(); chartObserver = null; });

  var MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

  function years() {
    var set = {};
    D.dayList().forEach(function (d) { set[d.slice(0, 4)] = 1; });
    return Object.keys(set).sort();
  }

  var __yd = {};
  function yearData(year) {
    /* 强制转字符串：下面的 `d.slice(0, 4) !== year` 是严格比较，
       传数字进来的话每一个日期都会被判成「不是这一年」，整年数据全变 0。 */
    year = String(year);
    if (__yd[year]) return __yd[year];
    var dates = D.dates();
    var byName = {};
    D.songs().forEach(function (s) { byName[s.name] = s; });

    var perf = 0;
    var days = {};            // 日期 → 当天演唱数
    var songCount = {};       // 歌名 → 该年演唱数
    var months = {};          // 1..12 → 演唱数
    var debuts = [];          // 该年首唱的歌

    Object.keys(dates).forEach(function (name) {
      var list = dates[name] || [];
      for (var i = 0; i < list.length; i++) {
        var d = list[i];
        if (!d || d.slice(0, 4) !== year) continue;
        perf++;
        days[d] = (days[d] || 0) + 1;
        songCount[name] = (songCount[name] || 0) + 1;
        var m = parseInt(d.slice(5, 7), 10);
        if (m) months[m] = (months[m] || 0) + 1;
      }
      /* 年度首唱 = 这首歌历史上第一次演唱落在这一年 */
      if (list.length) {
        var first = list.slice().sort()[0];
        if (first && first.slice(0, 4) === year && byName[name]) debuts.push(byName[name]);
      }
    });

    var dayKeys = Object.keys(days).sort();
    var topDay = null;
    dayKeys.forEach(function (d) { if (!topDay || days[d] > days[topDay]) topDay = d; });

    /* 最长连唱：连续自然日都有演唱 */
    var streak = 0, best = 0, bestEnd = '';
    for (var k = 0; k < dayKeys.length; k++) {
      if (k === 0) { streak = 1; }
      else {
        var prev = new Date(dayKeys[k - 1] + 'T00:00:00');
        var cur = new Date(dayKeys[k] + 'T00:00:00');
        streak = ((cur - prev) / 86400000 === 1) ? streak + 1 : 1;
      }
      if (streak > best) { best = streak; bestEnd = dayKeys[k]; }
    }

    var topSongs = Object.keys(songCount)
      .map(function (n) { return { s: byName[n], n: songCount[n] }; })
      .filter(function (x) { return !!x.s; })
      .sort(function (a, b) { return (b.n - a.n) || a.s.name.localeCompare(b.s.name, 'zh-Hans-CN'); });

    var artists = {};
    topSongs.forEach(function (x) {
      var names = (x.s.artists && x.s.artists.length) ? x.s.artists : (x.s.artist ? [x.s.artist] : []);
      names.forEach(function (a) { if (a) artists[a] = (artists[a] || 0) + 1; });
    });

    var maxMonth = 0;
    for (var mm = 1; mm <= 12; mm++) maxMonth = Math.max(maxMonth, months[mm] || 0);

    /* 年度点歌 */
    var raw = (D.requests() && D.requests().raw) || [];
    var reqTotal = 0, aud = {};
    raw.forEach(function (r) {
      if (!r.d || r.d.slice(0, 4) !== year) return;
      reqTotal++;
      if (r.a) aud[r.a] = (aud[r.a] || 0) + 1;
    });
    var topAud = Object.keys(aud).sort(function (a, b) { return aud[b] - aud[a]; }).slice(0, 8)
      .map(function (a) { return { name: a, n: aud[a] }; });

    return (__yd[year] = {
      year: year,
      perf: perf,
      dayCount: dayKeys.length,
      first: dayKeys[0] || '',
      last: dayKeys[dayKeys.length - 1] || '',
      days: days,
      topDay: topDay,
      topDayN: topDay ? days[topDay] : 0,
      streak: best,
      streakEnd: bestEnd,
      months: months,
      maxMonth: maxMonth,
      topSongs: topSongs,
      debuts: debuts,
      artistCount: Object.keys(artists).length,
      reqTotal: reqTotal,
      topAud: topAud,
      reqAudCount: Object.keys(aud).length
    });
  }

  /* ── 渲染 ─────────────────────────────────────────────────────────────── */
  function kpiHtml(yd) {
    var items = [
      { k: 'PERFORMANCES', v: D.fmtInt(yd.perf), count: yd.perf, note: '次演唱' },
      { k: 'LIVE DAYS', v: D.fmtInt(yd.dayCount), count: yd.dayCount, note: '场演出' },
      { k: 'DEBUTS', v: D.fmtInt(yd.debuts.length), count: yd.debuts.length, note: '首新歌首唱' },
      { k: 'ARTISTS', v: D.fmtInt(yd.artistCount), count: yd.artistCount, note: '位原唱' }
    ];
    return P.kpi(items);
  }

  function highlightsHtml(yd) {
    var cards = [];
    if (yd.topSongs.length) {
      var t = yd.topSongs[0];
      cards.push({ no: '01', k: 'MOST SUNG', cn: '唱得最多',
        v: t.s.name, sub: t.s.artist || '—', num: t.n + ' 次' });
    }
    if (yd.topDay) {
      cards.push({ no: '02', k: 'BUSIEST DAY', cn: '最忙的一天',
        v: yd.topDay.replace(/-/g, '.'), sub: '单日演唱', num: yd.topDayN + ' 首' });
    }
    if (yd.streak > 1) {
      cards.push({ no: '03', k: 'LONGEST STREAK', cn: '最长连唱',
        v: yd.streak + ' 天', sub: '截至 ' + yd.streakEnd.replace(/-/g, '.'), num: '连续登台' });
    }
    cards.push({ no: '0' + (cards.length + 1), k: 'NEW SONGS', cn: '年度首唱',
      v: yd.debuts.length + ' 首', sub: '第一次在直播间唱', num: '新歌' });

    return '<div class="rv-hl">' + cards.map(function (c) {
      return '<article class="rv-card">' +
        '<header><span class="rv-no">' + c.no + '</span>' +
        '<span class="rv-k">' + esc(c.k) + '</span>' +
        '<span class="rv-cn">' + esc(c.cn) + '</span></header>' +
        '<b class="rv-v">' + esc(c.v) + '</b>' +
        '<footer><span>' + esc(c.sub) + '</span><em>' + esc(c.num) + '</em></footer>' +
        '</article>';
    }).join('') + '</div>';
  }

  function rhythmHtml(yd) {
    var cells = [];
    for (var m = 1; m <= 12; m++) {
      var n = yd.months[m] || 0;
      var w = yd.maxMonth ? (n / yd.maxMonth).toFixed(3) : 0;
      cells.push('<div class="rv-m' + (n ? '' : ' is-zero') + '" style="--w:' + w + ';--i:' + (m - 1) + '">' +
        '<b>' + n + '</b><i><u></u></i><span>' + MONTHS[m - 1] + '</span></div>');
    }
    return '<div class="rv-months" role="img" aria-label="' + yd.year + ' 年各月演唱次数">' +
      cells.join('') + '</div>';
  }

  function topTableHtml(year, count, playable) {
    return '<div class="tbl-wrap"><table class="tbl" id="rvTable">' +
      '<caption><b>' + year + ' 年</b> · 按演唱次数排名<span>' +
      playable + ' / ' + count + ' 首有当年录播</span></caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="名次">#</th>' +
      '<th class="col-name">歌名</th>' +
      '<th class="col-artist">原唱</th>' +
      '<th class="col-lang">语言</th>' +
      '<th class="col-count">该年</th>' +
      '<th class="col-date">累计</th>' +
      '<th class="col-act">演唱录播</th>' +
      '</tr></thead><tbody></tbody></table></div>';
  }

  function recordingAction(song, clip, year) {
    const name = esc(song.name);
    if (clip) {
      return '<button type="button" class="rv-play" data-play="' + name +
        '" aria-label="播放 ' + name + ' · ' + clip.live + ' 演唱，从这里开始听年度歌单">' +
        '<span aria-hidden="true">▶</span>' + clip.live.slice(5).replace('-', '.') + '</button>';
    }
    if (!song.bili?.length) {
      return '<a class="rv-other" target="_blank" rel="noopener" aria-label="' + name +
        ' 暂无录播，去 B 站搜索" href="https://search.bilibili.com/all?keyword=' +
        encodeURIComponent('岁己SUI ' + song.name + ' 歌切') + '">站外找 ↗</a>';
    }
    const label = song.bili.some(c => c.live) ? '其他年份' : '日期待核';
    return '<button type="button" class="rv-other" data-other-year="' + name +
      '" aria-haspopup="dialog" aria-label="' + name + ' 暂无 ' + year +
      ' 年演唱录播，查看' + label + '">' + label + '</button>';
  }

  function chooseRecording(song, year) {
    const dated = song.bili.filter(c => c.live).sort((a,b) => b.live.localeCompare(a.live));
    const intro = dated.length
      ? '暂未关联 ' + year + ' 年的录播。' + (window.SUIQueue.size() > 1
        ? '选择下方录播将替换当前队列，单独播放。'
        : '选择其他年份的演唱，单独播放。')
      : '现有录播的演唱日期尚未确认，无法判断是否属于 ' + year + ' 年。';
    const panel = C.openModal({
      title:song.name, cls:'rv-choices',
      body:'<p>' + intro + '</p>' + dated.map(c =>
        '<button type="button" data-version="' + esc(c.bv) + '">' +
        '<span aria-hidden="true">▶</span><time>' + esc(c.live) + '</time>' +
        '<small>' + (c.d ? D.fmtDur(c.d) : '') + '</small></button>'
      ).join('') + '<a class="il" href="' + C.buildHash('song', {}, encodeURIComponent(song.name)) +
        '">查看全部录播 · ' + song.bili.length + ' 段 ↗</a>'
    });
    panel.overlay.setAttribute('aria-label', song.name + ' · 选择录播');
    const close = panel.overlay.querySelector('.modal-x');
    const details = panel.body.querySelector('a');
    if (!dated.length) details.focus({preventScroll:true});
    panel.overlay.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      if (e.shiftKey ? e.target === close : e.target === details) {
        e.preventDefault();
        (e.shiftKey ? details : close).focus();
      }
    });
    panel.body.addEventListener('click', e => {
      const btn = e.target.closest('[data-version]');
      if (!btn) return;
      const clip = dated.find(c => c.bv === btn.dataset.version);
      if (!clip) return;
      panel.close();
      window.SUIQueue.set([{...song, bili:[clip]}], 0);
    });
  }

  function fillTop(rows, year) {
    var table = document.getElementById('rvTable');
    if (!table) return;
    var tbody = table.tBodies[0];
    var max = rows.length ? rows[0].n : 1;
    var Me = window.SUIMe;

    FX.fill(tbody, rows, function (r) { return r.s.name; }, function (r) {
      var s = r.s;
      var tr = document.createElement('tr');
      tr.dataset.song = s.name;
      if (!table.classList.contains('fx-in')) tr.classList.add('fx-rv');
      var on = Me && Me.has(s.name);
      var w = max > 0 ? (r.n / max).toFixed(3) : 0;
      tr.innerHTML =
        /* 名次格先留空：FX.fill 的 build 回调只给数据、不给位置（行节点会被缓存
           复用，回调参数里的下标不可信），填完再按当前顺序统一写。 */
        '<td class="c-idx col-idx"></td>' +
        '<td class="c-name col-name"><a href="' + C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
        '<span class="nm">' + esc(s.name) + '</span></a>' +
        (s.t ? '<span class="sub"><span class="tr">' + esc(s.t) + '</span></span>' : '') + '</td>' +
        '<td class="col-artist">' + esc(s.artist || '—') + '</td>' +
        '<td class="col-lang"><span class="lang-tag" data-lang="' + esc(s.lang) + '">' + esc(s.lang) + '</span></td>' +
        '<td class="c-count col-count" data-v="' + r.n + '"><b class="num">' + r.n + '</b>' +
        '<span class="tbar"><i style="--w:' + w + '"></i></span></td>' +
        '<td class="c-date col-date" data-v="' + (s.count || 0) + '">' + (s.count || 0) + '</td>' +
        '<td class="c-act col-act">' +
        '<button type="button" class="row-wish' + (on ? ' is-on' : '') + '" data-wish="' + esc(s.name) + '" ' +
        'aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' +
        (on ? '从想听清单移除 ' : '加入想听清单 ') + esc(s.name) + '">' + (on ? '♥' : '♡') + '</button>' +
        recordingAction(s, r.clips[0], year) + '</td>';
      return tr;
    });

    for (var i = 0; i < tbody.rows.length; i++) {
      var row = tbody.rows[i];
      if (row.firstChild) row.firstChild.textContent = String(i + 1);
      if (i < 24) row.style.setProperty('--fx-i', i);
    }
  }

  function debutsHtml(yd) {
    if (!yd.debuts.length) {
      return '<p class="rv-none">这一年没有新歌首唱记录。</p>';
    }
    return '<div class="rv-debuts">' + yd.debuts.slice(0, 60).map(function (s, i) {
      return '<a class="rv-debut" style="--i:' + Math.min(i, 30) + '" href="' +
        C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
        '<b>' + esc(s.name) + '</b>' +
        '<span>' + esc(s.artist || '—') + '</span>' +
        '<em>' + esc((s.first || '').replace(/-/g, '.')) + '</em></a>';
    }).join('') + '</div>';
  }

  function requestsHtml(yd) {
    if (!yd.reqTotal) {
      return '<p class="rv-none">这一年没有点歌记录。</p>';
    }
    return '<div class="rv-req">' +
      '<div class="rv-req-top">' +
      '<span class="rv-no">KING</span>' +
      '<b>' + esc(yd.topAud[0] ? yd.topAud[0].name : '—') + '</b>' +
      '<em>' + (yd.topAud[0] ? yd.topAud[0].n : 0) + ' 次</em>' +
      '</div>' +
      '<ol class="rv-req-list">' + yd.topAud.map(function (a, i) {
        return '<li><span>' + (i + 1) + '</span><b>' + esc(a.name) + '</b><em>' + a.n + ' 次</em></li>';
      }).join('') + '</ol>' +
      '<p class="rv-req-note">' + D.fmtInt(yd.reqTotal) + ' 次点歌 · ' +
      D.fmtInt(yd.reqAudCount) + ' 位观众</p>' +
      '</div>';
  }

  function render(params, container) {
    var all = years();
    if (!all.length) {
      container.innerHTML = '<div class="pg-main"><div class="me-empty"><p>还没有演出记录</p></div></div>';
      return;
    }
    var year = all.indexOf(params.y) >= 0 ? params.y : all[all.length - 1];
    var yd = yearData(year);
    const rows = yd.topSongs.slice(0, 30).map(r => ({...r, clips:D.clipsInYear(r.s, year)}));
    const batch = rows.filter(r => r.clips.length)
      .map(r => ({...r.s, bili:r.clips, reviewYear:year}));
    var i = all.indexOf(year);
    var prev = i > 0 ? all[i - 1] : '';
    var next = i < all.length - 1 ? all[i + 1] : '';

    container.innerHTML =
      P.head({
        portrait: 'letter',
        no: 'YEAR IN REVIEW',
        kicker: year + ' · ANNUAL',
        cn: year + ' 年度回顾',
        en: 'YEAR IN REVIEW',
        sub: '这一年，小岁唱了什么',
        stats: [
          { v: D.fmtInt(yd.dayCount), k: '场演出' },
          { v: D.fmtInt(yd.debuts.length), k: '首新歌' }
        ],
        anchor: {
          v: D.fmtInt(yd.perf), count: yd.perf, unit: '次演唱',
          sub: (yd.first ? yd.first.replace(/-/g, '.') : '') + ' — ' + (yd.last ? yd.last.replace(/-/g, '.') : '')
        },
        lede: '把 ' + year + ' 年唱过的每一首都重新点一遍名。<br>' +
          '数字全部从逐日演唱记录现算，不引用任何手工统计表。',
        actions: [
          { label: '生成年度卡片', id: 'rvCard', primary: true },
          prev ? { label: '← ' + prev, href: C.buildHash('review', { y: prev }) } : null,
          next ? { label: next + ' →', href: C.buildHash('review', { y: next }) } : null
        ].filter(Boolean)
      }) +
      '<div class="pg-main">' +
      '<section class="pg-sec" id="rv-num">' + P.sec('01', 'NUMBERS', '年度数字') + kpiHtml(yd) + '</section>' +
      '<section class="pg-sec" id="rv-hl">' + P.sec('02', 'HIGHLIGHTS', '年度之最') + highlightsHtml(yd) + '</section>' +
      '<section class="pg-sec" id="rv-rhythm">' + P.sec('03', 'RHYTHM', '月度节奏') + rhythmHtml(yd) + '</section>' +
      '<section class="pg-sec" id="rv-top" data-anchor="top">' + P.sec('04', 'TOP SONGS', '年度歌单') +
      topTableHtml(year, rows.length, batch.length) + '</section>' +
      '<section class="pg-sec" id="rv-debut">' + P.sec('05', 'DEBUTS', '年度首唱') + debutsHtml(yd) + '</section>' +
      '<section class="pg-sec" id="rv-req">' + P.sec('06', 'REQUESTS', '年度点歌') + requestsHtml(yd) + '</section>' +
      '</div>';

    fillTop(rows, year);

    // Keep the floating back-to-top control off the recording buttons.
    const chart = container.querySelector('#rvTable');
    if (chart && 'IntersectionObserver' in window) {
      chartObserver = new IntersectionObserver(([entry]) => {
        chart.classList.toggle('in-view', entry.isIntersecting);
      });
      chartObserver.observe(chart);
    }

    /* Resolve the position in the filtered queue, not the unfiltered chart. */
    var tbody = document.getElementById('rvTable').tBodies[0];
    tbody.addEventListener('click', function (e) {
      const other = e.target.closest('[data-other-year]');
      if (other) {
        chooseRecording(D.findSong(other.dataset.otherYear), year);
        return;
      }
      const play = e.target.closest('[data-play]');
      if (!play) return;
      const at = batch.findIndex(s => s.name === play.dataset.play);
      if (at >= 0) window.SUIQueue.set(batch, at);
    });

    var card = container.querySelector('#rvCard');
    if (card) {
      card.addEventListener('click', function () {
        if (window.SUICard) window.SUICard.year(yd);
      });
    }

    FX.countAll(container);
    FX.revealTables(container);
    FX.reveal(container, '.rv-months');
    FX.reveal(container, '.rv-card, .rv-debut, .rv-req-top');
  }

  C.registerView('review', {
    title: function (params) { return (params.y || '') + ' 年度回顾'; },
    page: 'review',
    stage: true,
    render: render
  });

  window.SUIYear = { years: years, data: yearData };
})();
