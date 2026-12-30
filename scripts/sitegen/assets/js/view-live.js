/* ═══════ 视图：演出日详情（v5 舞台版面）═══════
   补齐「场次」这个维度：以前只能从歌看日期，现在能从日期看歌。
   URL：#/live/<YYYY-MM-DD>，可直接分享 / 刷新。

   数据全部由前端从既有 payload 派生，不新增任何构建期字段：
     · 当天歌单   ← D.songsOnDay()（dates_map 反过来）
     · 当天点歌   ← D.requestsOnDay()（requests.raw）
     · 当天录播   ← 每首歌的 song.bili 里 dt 等于该日期的片段
   口径与热力图一致：日期表只来自 complete 文件。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;

  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function weekday(dateStr) {
    var d = new Date(dateStr + 'T00:00:00');
    return isNaN(d.getTime()) ? '' : WEEK[d.getDay()];
  }

  /* 该日期是这一年的第几天 —— 档案编号感，纯装饰但真实可算 */
  function dayOfYear(dateStr) {
    var d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    var start = new Date(d.getFullYear() + '-01-01T00:00:00');
    return String(Math.floor((d - start) / 86400000) + 1).padStart(3, '0');
  }

  /* 演出日 → 本场舞台形象。
     确定性取模（date 的字符码累加），不用 Math.random / sessionStorage：
     同一场刷新、分享、前进后退都必须还是同一个人，否则「本场」就成了随机贴图。
     清单由 builder.py 的 LIVE_ART 注入（window.SUI.liveArt），前端不写死文件名。 */
  function pickLiveArt(date) {
    var list = (window.SUI && window.SUI.liveArt) || [];
    if (!list.length || !date) return null;
    var h = 0;
    for (var i = 0; i < date.length; i++) h = (h * 31 + date.charCodeAt(i)) >>> 0;
    var src = list[h % list.length];
    var no = (/(\d+)/.exec(src.split('/').pop()) || [])[1];
    return { src: src, no: no ? 'ART.' + no : 'STAGE' };
  }

  function trackAnchor(name) {
    return 'track-' + Array.from(name, ch => ch.codePointAt(0).toString(36)).join('-');
  }

  function sessionList(date) {
    const sessions = window.SUI.sessions?.[date];
    if (!sessions?.length) return '';
    return '<section class="day-sessions" aria-label="直播场次"><div><strong>直播场次</strong>' +
      '<a class="il" target="_blank" rel="noopener" href="https://www.suiji.site/?tab=records">应援站直播回顾 ↗</a></div>' +
      sessions.map(s => '<div><b class="num">' + esc(s.start) + '–' + esc(s.end) +
        (s.end < s.start ? ' 次日' : '') + '</b><div>' +
        (s.tracks.length ? s.tracks.map(t => {
          const anchor = trackAnchor(t.name);
          return '<a href="' + C.buildHash('live', {at:anchor}, date) + '" data-jump="' + anchor +
            '"><span>' + esc(t.name) + '</span><small class="num">' +
            t.segments.map(pair => pair.map(esc).join('–')).join(' / ') + '</small></a>';
        }).join('') : '回顾未列出曲目') + '</div></div>').join('') +
      '<p>时间点从开播算起。下方歌单按天去重。</p></section>';
  }

  function render(params, container, parsed) {
    var date = decodeURIComponent(parsed.parts[1] || '');
    var names = D.songsOnDay(date);
    var nav = D.neighborDays(date);

    if (!date || !names.length) {
      container.innerHTML = '<div class="empty"><p>没有找到 ' + esc(date || '这一场') + ' 的演出记录</p>' +
        '<p class="mono"><a href="' + C.buildHash('home') + '">← 返回首页</a></p></div>';
      return;
    }

    var songs = names.map(function (n) { return D.findSong(n); }).filter(Boolean);
    var liveArt = pickLiveArt(date);

    /* 当天点歌记录：audience → 歌名。raw 里的歌名是用户提交时的写法，
       与曲库标准名可能有出入，所以这里按「原始写法」展示并标注能否对上曲库。 */
    var reqs = D.requestsOnDay(date);
    const covered = D.requests().liveDates.includes(date);
    var reqBySong = {};
    reqs.forEach(function (r) {
      (reqBySong[r.s] = reqBySong[r.s] || []).push(r.a);
    });

    /* 当天录播：把每首歌的 clips 里日期落在演出日 ±1 天内的挑出来。
       为什么不要求「片段日期 === 演出日期」：实测 906 个演出日里只有 45.1% 能精确对上，
       而「片段比演出晚 1 天」有 1037 条 —— 直播常在深夜，歌切次日投稿。
       精确匹配会把这部分全漏掉，页面只剩一句「没有录播」。
       所以放宽到 ±1 天，并按 |差值| 升序排（精确的排最前），
       非精确的必须**在界面上标出实际日期**，不能让人误以为是当天。 */
    var clips = [];
    songs.forEach(function (s) {
      (s.bili || []).forEach(function (c, i) {
        if (!c.dt && !c.live) return;
        var diff = Math.round((new Date(date + 'T00:00:00') - new Date((c.live || c.dt) + 'T00:00:00')) / 86400000);
        if (c.live ? c.live === date : Math.abs(diff) <= 1) clips.push({ song: s, clip: c, idx: i, diff: diff });
      });
    });
    clips.sort(function (a, b) {
      return Math.abs(a.diff) - Math.abs(b.diff) || (a.clip.dt < b.clip.dt ? 1 : -1);
    });
    var exactCount = clips.filter(c => c.clip.live === date).length;

    const takes = new Map();
    clips.forEach(c => { if (c.clip.live === date && !takes.has(c.song)) takes.set(c.song, c); });
    const set = songs.filter(s => takes.has(s)).map(s => ({ ...s, bili: [takes.get(s).clip] }));
    function share(at) {
      C.copy(location.origin + location.pathname + C.buildHash('live', at ? { at } : {}, date),
        at ? '已复制这首歌在演出单中的位置' : '已复制演出单链接');
    }
    function clipLabel(c) {
      if (c.clip.live === date) return '当日';
      if (c.diff === 0) return '同日投稿';
      if (Math.abs(c.diff) > 1) return '投稿日';
      return c.diff > 0 ? '前一日投稿' : '次日投稿';
    }

    var totalCount = songs.reduce(function (a, s) { return a + (s.count || 0); }, 0);
    var newSongs = songs.filter(function (s) { return (s.first || '') === date; });

    var parts = date.split('-');

    container.innerHTML =
      P.head({
        no: 'STAGE LOG',
        kicker: '第 ' + (nav.index + 1) + ' 个演出日 / 共 ' + nav.total + ' 天',
        cn: parts[1] + '.' + parts[2],
        en: 'STAGE ' + parts[0],
        sub: esc(weekday(date)) + ' · DAY ' + dayOfYear(date),
        stats: [
          { v: String(songs.length), k: '首歌' },
          { v: String(reqs.length), k: '次点歌' }
        ],
        anchor: { v: String(songs.length), count: songs.length, unit: '首登台', sub: newSongs.length ? '首唱 ' + newSongs.length + ' 首' : '累计演唱 ' + totalCount + ' 次' },
        lede: '当天收录 <b class="mono">' + songs.length + '</b> 首，累计演唱 <b class="mono">' + totalCount + '</b> 次。' +
          (newSongs.length ? '<br>其中 <b class="mono">' + newSongs.length + '</b> 首是这一天首次登台。' : ''),
        actions: [
          { label: '↻ 换一天', id: 'liveRandom', primary: true },
          { label: '分享演出单', id: 'liveShare' },
          { label: '纪念票根', id: 'liveTicket' },
          set.length ? { label: '▶ 播放当天录播', id: 'livePlayAll' } : null,
          { label: '← 返回', id: 'liveBack' }
        ].filter(Boolean)
      }) +

      '<div class="pg-main">' +
      '<div class="crumbs"><button type="button" class="back-btn" id="liveBack2" aria-label="返回上一页">← 返回</button>' +
      '<a href="' + C.buildHash('home') + '">COVER</a> / 第 ' + (nav.index + 1) + ' 个演出日 / 共 ' + nav.total + ' 天</div>' +

      /* 指标格的落点（v5.1）：歌单 → 下面的歌单表；点歌记录 → 侧栏的点歌清单。
         「累计演唱」「首唱」在当前页没有对应区块，保持不可点 ——
         给一个假入口比不给更糟（点了没反应会让人以为页面坏了）。 */
      P.kpi([
        { k: '当天歌单', v: String(songs.length), count: songs.length, note: 'TRACKS',
          jump: 'setlist', title: '跳到当天歌单' },
        { k: '累计演唱', v: String(totalCount), count: totalCount, note: '这些歌的总次数' },
        { k: '点歌记录', v: String(reqs.length), count: reqs.length,
          note: reqs.length ? '来自观众' : (covered ? '当天没有点歌记录' : '点歌资料未覆盖'),
          jump: reqs.length ? 'reqs' : '', title: '跳到点歌记录' },
        { k: '首唱', v: String(newSongs.length), count: newSongs.length, note: newSongs.length ? '这一天首次登台' : '无' }
      ]) +

      '<div class="live-grid">' +
      '<section id="liveSetlist" data-anchor="setlist">' +
      P.sec('01', 'SETLIST', '当天歌单', '<span class="flag-link">' + songs.length + ' TRACKS</span>') +
      sessionList(date) +
      '<div class="tbl-wrap"><table class="tbl" id="liveTable">' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="序号">#</th>' +
      '<th class="col-name">歌名</th>' +
      '<th class="col-artist">原唱</th>' +
      '<th class="col-count" aria-label="累计演唱次数">累计</th>' +
      '<th class="col-tag">点歌</th>' +
      '</tr></thead><tbody></tbody></table></div>' +
      P.note('当天收录 <b class="num">' + songs.length + '</b> 首，累计演唱 <b class="num">' + totalCount + '</b> 次。' +
        (newSongs.length ? '其中 <b class="num">' + newSongs.length + '</b> 首是这一天首次登台。' : '')) +
      '</section>' +

      '<aside class="detail-side">' +
      (clips.length
        ? '<div data-anchor="clips"><h3 class="side-h">录播片段 <span class="mono">' + clips.length + '</span></h3>' +
          (exactCount < clips.length
            ? '<p class="side-note">其中 ' + (clips.length - exactCount) + ' 段仅按投稿日期匹配，未确认场次。</p>'
            : '') +
          '<div class="clip-list">' + clips.map(function (c, i) {
            var tag = clipLabel(c);
            return '<div class="clip-item">' +
              '<a class="num il" href="' + C.buildHash('song', {}, encodeURIComponent(c.song.name)) + '">' + esc(c.song.name) + '</a>' +
              '<span class="clip-when">' + esc(c.clip.live || c.clip.dt) + (tag ? ' · ' + tag : '') + '</span>' +
              '<span class="dur">' + (c.clip.d ? D.fmtDur(c.clip.d) : '') + '</span>' +
              '<button type="button" data-live-clip="' + i + '" class="go">▶ 播放</button></div>';
          }).join('') + '</div></div>'
        : '<div><h3 class="side-h">当天录播</h3>' +
          '<p class="side-empty">当天附近（±1 天）没有对上的歌切片段。' +
          '可以从歌名进详情页看该曲的全部录播。</p></div>') +

      (reqs.length
        ? '<div data-anchor="reqs"><h3 class="side-h">点歌记录 <span class="mono">' + reqs.length + '</span></h3>' +
          '<div class="live-reqs">' + reqs.map(function (r) {
            var hit = D.findSong(r.s);
            return '<div class="live-req">' +
              /* 点歌人也是入口（v5.1）：一路点下去是「这场 → 谁点的 → TA 还点过什么」 */
              '<a class="who il" href="' + C.buildHash('requests', { aud: r.a }) +
              '" title="打开 ' + esc(r.a) + ' 的点歌档案">' + esc(r.a) + '</a>' +
              (hit
                ? '<a class="what" href="' + C.buildHash('song', {}, encodeURIComponent(hit.name)) + '">' + esc(r.s) + '</a>'
                : '<span class="what is-raw" title="曲库中没有同名条目，按提交时的写法原样保留">' + esc(r.s) + '</span>') +
              '</div>';
          }).join('') + '</div></div>'
        : '') +

      '<div class="live-nav">' +
      (nav.prev ? '<a class="btn btn-ghost btn-sm" href="' + C.buildHash('live', {}, nav.prev) + '">← ' + esc(nav.prev) + '</a>' : '') +
      (nav.next ? '<a class="btn btn-ghost btn-sm" href="' + C.buildHash('live', {}, nav.next) + '">' + esc(nav.next) + ' →</a>' : '') +
      '</div>' +
      /* 同一天分享与刷新时复用同一张全身图。 */
      (liveArt ? '<figure class="lv-art">' +
        '<img src="' + esc(liveArt.src) + '" alt="" aria-hidden="true" loading="lazy" decoding="async">' +
        '<figcaption><span>当日 · 舞台形象</span><i class="mono">' + esc(liveArt.no) + '</i></figcaption>' +
        '</figure>' : '') +
      '</aside></div></div>';

    /* 当天歌单表：行节点缓存，播放按钮与点歌人都在行里 */
    var table = container.querySelector('#liveTable');
    var tbody = table.tBodies[0];
    FX.fill(tbody, songs, function (s) { return s.name; }, function (s) {
      var tr = document.createElement('tr');
      tr.dataset.song = s.name;
      if (!table.classList.contains('fx-in')) tr.classList.add('fx-rv');
      var who = reqBySong[s.name] || [];
      tr.dataset.anchor = trackAnchor(s.name);
      if (params.at === tr.dataset.anchor) tr.classList.add('selected-take');
      const issue = 'https://github.com/Tsingyun/sui-song-list-new/issues/new?title=' +
        encodeURIComponent('补充录播 · ' + date + ' · ' + s.name) + '&body=' +
        encodeURIComponent('演出日期：' + date + '\n歌曲：' + s.name + '\n录播链接及时间点：');
      tr.innerHTML =
        '<td class="c-idx col-idx"></td>' +
        '<td class="c-name col-name"><a href="' + C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
        '<span class="nm">' + esc(s.name) + '</span></a>' +
        (s.t ? '<span class="sub"><span class="tr">' + esc(s.t) + '</span></span>' : '') +
        '<div class="take-tools">' +
        (takes.has(s) ? '<button type="button" data-take>▶ 试听</button>' :
          '<a target="_blank" rel="noopener" href="' + issue + '">补充录播 ↗</a>') +
        '<button type="button" data-track-share aria-label="分享这首歌在演出单中的位置">分享</button></div></td>' +
        '<td class="col-artist">' + (s.artist
          ? '<a class="il" href="' + C.buildHash('songs', { artist: s.artist }) +
            '" title="看 ' + esc(s.artist) + ' 的全部歌曲">' + esc(s.artist) + '</a>'
          : '—') + '</td>' +
        '<td class="c-count col-count" data-v="' + s.count + '"><b class="num">' + s.count + '</b></td>' +
        '<td class="col-tag">' + (who.length
          ? '<span class="live-who" title="点歌：' + esc(who.join('、')) + '">' +
            who.map(function (w) {
              return '<a class="il" href="' + C.buildHash('requests', { aud: w }) + '">' + esc(w) + '</a>';
            }).join('、') + '</span>'
          : '<span class="live-who is-self">' + (covered ? '自选' : '未记录') + '</span>') + '</td>';
      return tr;
    });
    Array.prototype.forEach.call(tbody.rows, function (tr, i) {
      if (tr.cells[0]) tr.cells[0].textContent = P.pad2(i + 1);
      tr.style.setProperty('--fx-i', Math.min(i, 24));
    });
    tbody.addEventListener('click', function (e) {
      const tr = e.target.closest('tr[data-song]');
      if (!tr) return;
      if (e.target.closest('[data-track-share]')) share(tr.dataset.anchor);
      if (e.target.closest('[data-take]')) {
        const take = takes.get(D.findSong(tr.dataset.song));
        if (take) C.openPlayer(take.song, take.idx);
      }
    });
    container.querySelectorAll('.day-sessions [data-jump]').forEach(link => {
      link.addEventListener('click', () => {
        const row = Array.from(tbody.rows).find(tr => tr.dataset.anchor === link.dataset.jump);
        if (!row) return;
        for (const tr of tbody.rows) tr.classList.toggle('selected-take', tr === row);
        row.querySelector('.c-name a')?.focus({preventScroll:true});
      });
    });
    container.querySelector('#liveShare').onclick = () => share();

    function goBack() {
      /* 优先回「刚才那一条路由」（可能是从某首歌点进来的），
         其次才是最近一次浏览页；直链打开时退回首页。 */
      var pv = C.prevRoute;
      if (pv && pv.name && pv.name !== 'live') { C.go(pv.name, pv.params, pv.sub); return; }
      var lb = C.lastBrowseRoute;
      if (lb && lb.name && lb.name !== 'live') { C.go(lb.name, lb.params, lb.sub); return; }
      C.go('home');
    }
    container.querySelector('#liveBack').addEventListener('click', goBack);
    var back2 = container.querySelector('#liveBack2');
    if (back2) back2.addEventListener('click', goBack);

    container.querySelector('#liveTicket').addEventListener('click', () => window.SUICard.ticket(date, names, nav.index + 1));
    container.querySelector('#liveRandom').addEventListener('click', function () {
      C.go('live', {}, D.randomDay(date));
    });

    var playAll = container.querySelector('#livePlayAll');
    if (playAll) playAll.addEventListener('click', function () {
      window.SUIQueue.set(set, 0);
    });

    container.querySelectorAll('[data-live-clip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var c = clips[parseInt(btn.dataset.liveClip, 10)];
        if (c) C.openPlayer(c.song, c.idx);
      });
    });

    P.mount(container);
  }

  C.registerView('live', {
    stage: true,
    render: render,
    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || '') + ' 演出'; },
    desc: function (p, parsed) {
      var d = decodeURIComponent(parsed.parts[1] || '');
      var n = (D.songsOnDay(d) || []).length;
      return d.replace(/-/g, '.') + ' 直播演唱档案' + (n ? '，当天收录 ' + n + ' 首歌' : '') +
        '。查看当天歌单、录播线索与点歌记录。';
    },
  });
})();
