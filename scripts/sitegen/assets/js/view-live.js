/* ═══════ 视图：演出日详情（v4 新增）═══════
   补齐「场次」这个维度：以前只能从歌看日期，现在能从日期看歌。
   URL：#/live/<YYYY-MM-DD>，可直接分享 / 刷新。

   数据全部由前端从既有 payload 派生，不新增任何构建期字段：
     · 当天歌单   ← D.songsOnDay()（dates_map 反过来）
     · 当天点歌   ← D.requestsOnDay()（requests.raw）
     · 当天录播   ← 每首歌的 song.bili 里 dt 等于该日期的片段
   口径与热力图一致：日期表只来自 complete 文件。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function weekday(dateStr) {
    var d = new Date(dateStr + 'T00:00:00');
    return isNaN(d.getTime()) ? '' : WEEK[d.getDay()];
  }

  /* 该日期是这一年的第几天 / 第几周 —— 档案编号感，純装饰但真实可算 */
  function dayOfYear(dateStr) {
    var d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    var start = new Date(d.getFullYear() + '-01-01T00:00:00');
    return String(Math.floor((d - start) / 86400000) + 1).padStart(3, '0');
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

    /* 当天点歌记录：audience → 歌名。raw 里的歌名是用户提交时的写法，
       与曲库标准名可能有出入，所以这里按「原始写法」展示并标注能否对上曲库。 */
    var reqs = D.requestsOnDay(date);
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
        if (!c.dt) return;
        var diff = Math.round((new Date(date + 'T00:00:00') - new Date(c.dt + 'T00:00:00')) / 86400000);
        if (Math.abs(diff) <= 1) clips.push({ song: s, clip: c, idx: i, diff: diff });
      });
    });
    clips.sort(function (a, b) {
      return Math.abs(a.diff) - Math.abs(b.diff) || (a.clip.dt < b.clip.dt ? 1 : -1);
    });
    var exactCount = clips.filter(function (c) { return c.diff === 0; }).length;

    function clipLabel(c) {
      if (c.diff === 0) return '';
      return c.diff > 0 ? '前一日投稿' : '次日投稿';
    }

    var totalCount = songs.reduce(function (a, s) { return a + (s.count || 0); }, 0);
    var newSongs = songs.filter(function (s) { return (s.first || '') === date; });

    container.innerHTML =
      '<div class="live-hero">' +
      '<div class="crumbs">' +
      '<button type="button" class="back-btn" id="liveBack" aria-label="返回上一页">← 返回</button>' +
      '<a href="' + C.buildHash('home') + '">COVER</a> / 第 ' + (nav.index + 1) + ' 场 / 共 ' + nav.total + ' 场</div>' +
      '<div class="live-date">' + esc(date) + '</div>' +
      '<div class="live-meta">' +
      '<span class="mono">' + weekday(date) + '</span>' +
      '<span class="mono">DAY ' + dayOfYear(date) + '</span>' +
      '<span class="mono">' + songs.length + ' 首</span>' +
      (reqs.length ? '<span class="mono">' + reqs.length + ' 次点歌</span>' : '') +
      (newSongs.length ? '<span class="mono is-new">首唱 ' + newSongs.length + ' 首</span>' : '') +
      '</div>' +
      '<div class="actions">' +
      '<button type="button" class="btn btn-primary" id="liveRandom">↻ 换一场</button>' +
      (clips.length ? '<button type="button" class="btn" id="livePlayAll">▶ 播放当天第一段录播</button>' : '') +
      '</div></div>' +

      '<div class="live-grid">' +
      '<section>' +
      '<div class="sec-head"><div class="sec-kicker">SETLIST</div>' +
      '<h2 class="sec-title">当天歌单 <span class="sec-sub">' + songs.length + ' TRACKS</span></h2></div>' +
      '<div class="rowlist">' + songs.map(function (s, i) {
        var who = reqBySong[s.name] || [];
        return '<div class="rowrow live-row">' +
          '<span class="row-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<a class="row-name" href="' + C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
          '<span class="nm">' + esc(s.name) + '</span>' +
          (s.artist ? '<span class="tr">' + esc(s.artist) + '</span>' : '') +
          '</a>' +
          '<span class="row-count" data-tier="' + D.tierOf(s.count) + '">' + s.count + '</span>' +
          '<span class="row-last num">' + esc(s.last || '—') + '</span>' +
          (who.length
            ? '<span class="live-who" title="点歌：' + esc(who.join('、')) + '">' +
              esc(who.join('、')) + '</span>'
            : '<span class="live-who is-self">自选</span>') +
          '</div>';
      }).join('') + '</div>' +
      '<div class="sui-note"><i class="sui-bird" aria-hidden="true"></i><span>' +
      '这一场共 <b class="num">' + songs.length + '</b> 首，累计演唱 <b class="num">' + totalCount + '</b> 次。' +
      (newSongs.length ? '其中 <b class="num">' + newSongs.length + '</b> 首是这一天首次登台。' : '') +
      '</span></div>' +
      '</section>' +

      '<aside class="detail-side">' +
      (clips.length
        ? '<div><h3 class="side-h">当天录播 <span class="mono">' + clips.length + '</span></h3>' +
          (exactCount < clips.length
            ? '<p class="side-note">其中 ' + (clips.length - exactCount) + ' 段是演出日次日/前一日投稿的，' +
              '已标出实际日期。</p>'
            : '') +
          '<div class="clip-list">' + clips.map(function (c, i) {
            var tag = clipLabel(c);
            return '<button type="button" class="clip-item" data-live-clip="' + i + '">' +
              '<span class="num">' + esc(c.song.name) + '</span>' +
              '<span class="clip-when">' + esc(c.clip.dt) + (tag ? ' · ' + tag : '') + '</span>' +
              '<span class="dur">' + (c.clip.d ? D.fmtDur(c.clip.d) : '') + '</span>' +
              '<span class="go">▶ 播放</span></button>';
          }).join('') + '</div></div>'
        : '<div><h3 class="side-h">当天录播</h3>' +
          '<p class="side-empty">这一场附近（±1 天）没有对上的歌切片段。' +
          '可以从歌名进详情页看该曲的全部录播。</p></div>') +

      (reqs.length
        ? '<div><h3 class="side-h">点歌记录 <span class="mono">' + reqs.length + '</span></h3>' +
          '<div class="live-reqs">' + reqs.map(function (r) {
            var hit = D.findSong(r.s);
            return '<div class="live-req">' +
              '<span class="who">' + esc(r.a) + '</span>' +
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
      '</aside></div>';

    container.querySelector('#liveBack').addEventListener('click', function () {
      var prev = C.lastBrowseRoute;
      if (prev && prev.name && prev.name !== 'live') C.go(prev.name, prev.params, prev.sub);
      else C.go('home');
    });

    container.querySelector('#liveRandom').addEventListener('click', function () {
      C.go('live', {}, D.randomDay(date));
    });

    var playAll = container.querySelector('#livePlayAll');
    if (playAll) playAll.addEventListener('click', function () {
      if (clips[0]) C.openPlayer(clips[0].song, clips[0].idx);
    });

    container.querySelectorAll('[data-live-clip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var c = clips[parseInt(btn.dataset.liveClip, 10)];
        if (c) C.openPlayer(c.song, c.idx);
      });
    });
  }

  C.registerView('live', {
    render: render,
    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || '') + ' 演出'; }
  });
})();
