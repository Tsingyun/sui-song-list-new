/* ═══════ 视图：歌曲详情（v5 舞台版面）═══════
   歌曲是本站核心实体。详情页给每首歌一个可分享的 URL：
   #/song/<encodeURIComponent(歌名)>

   v5：整页换成「黑场页头（歌名做成巨型描边标题 + 巨型次数锚点）」
   + 纸面档案（原曲封套 / 指标字段 / 时间轴 / 逐日记录 / 录播 / 同原唱）。
   封面按唱片封套的本来形状摆（正方形 300），旁边是展签，不再是页头下的一条横带。
   功能一个不少：返回、播放、复制、标签、外链、按热度相邻导航。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;

  function songUrl(s) { return C.buildHash('song', {}, encodeURIComponent(s.name)); }

  function render(params, container, parsed) {
    var name = decodeURIComponent(parsed.parts[1] || '');
    var song = D.findSong(name);
    if (!song) {
      container.innerHTML = '<div class="empty"><p>没有找到《' + esc(name) + '》</p>' +
        '<p class="mono"><a href="' + C.buildHash('songs', { section: 'list' }) + '">← 返回全部歌曲</a></p></div>';
      return;
    }

    var dates = D.dates()[song.name] || [];
    const versions = song.bili || [];
    const versionsByDate = new Map();
    versions.forEach((clip, index) => {
      if (clip.live && !versionsByDate.has(clip.live)) versionsByDate.set(clip.live, index);
    });
    var ranks = D.rankMap();
    var rank = ranks[song.name];
    var tier = D.tierOf(song.count);

    /* 年度时间轴：月份 -> 演唱次数 */
    var byMonth = {};
    dates.forEach(function (d) {
      var y = d.slice(0, 4), m = parseInt(d.slice(5, 7), 10) - 1;
      (byMonth[y] = byMonth[y] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])[m]++;
    });
    var maxMonth = 1;
    Object.keys(byMonth).forEach(function (y) {
      byMonth[y].forEach(function (c) { if (c > maxMonth) maxMonth = c; });
    });
    var years = Object.keys(byMonth).sort();
    var timeline = years.map(function (y) {
      var months = byMonth[y].map(function (c, m) {
        var h = c === 0 ? 3 : Math.max(6, Math.round(c / maxMonth * 40));
        return '<div class="month" title="' + y + '-' + String(m + 1).padStart(2, '0') + (c ? ' · ' + c + ' 次' : '') + '">' +
          '<div class="dot' + (c ? '' : ' zero') + '" style="height:' + h + 'px;"></div>' +
          '<div class="m-label">' + (m + 1) + '</div></div>';
      }).join('');
      var total = byMonth[y].reduce(function (a, b) { return a + b; }, 0);
      return '<div class="timeline-year"><span class="yr">' + y +
        '<span style="display:block;font-size:.65rem;color:var(--ink-3);font-weight:400;">' + total + '次</span></span>' +
        '<div class="timeline-strip">' + months + '</div></div>';
    }).join('');

    /* 历史演出：**按年分组，年内从新到旧**。
       旧版是两栏平铺「YYYY-MM-DD」：年份每行重复一遍、两栏又把顺序横向切断，
       一屏看下去只觉日期在乱跳。现在年份只出现一次作为组头（带该年场次），
       组内只写 MM-DD —— 年份是层级，不是每一行的前缀。 */
    var dateList = '';
    if (dates.length) {
      var byYear = {};
      dates.forEach(function (d) {
        var y = d.slice(0, 4);
        (byYear[y] = byYear[y] || []).push(d);
      });
      var firstEver = dates[0];
      var lastEver = dates[dates.length - 1];
      dateList = '<div class="date-list">' +
        Object.keys(byYear).sort().reverse().map(function (y) {
          var days = byYear[y].slice().reverse();
          return '<section class="dy">' +
            '<div class="dy-head">' +
            '<span class="dy-year">' + y + '</span>' +
            '<span class="dy-count">' + days.length + ' 场</span>' +
            '<i class="dy-rule" aria-hidden="true"></i>' +
            '</div><div class="dy-days">' +
            days.map(function (d) {
              var cls = 'dy-day num';
              if (dates.length === 1) cls += ' is-single';
              else if (d === lastEver) cls += ' is-last';
              else if (d === firstEver) cls += ' is-first';
              return '<span class="performance-date"><a class="' + cls + '" href="' + C.buildHash('live', {}, d) +
                '" title="' + esc(d) + '" aria-label="' + esc(d) + '">' +
                d.slice(5) + '</a>' + (versionsByDate.has(d) ? '<button type="button" class="day-listen" data-clip="' + versionsByDate.get(d) + '" aria-label="播放 ' + d + ' 演出">▶</button>' : '') + '</span>';
            }).join('') +
            '</div></section>';
        }).join('') + '</div>';
    } else {
      dateList = '<p style="font-size:var(--fs-md);color:var(--ink-3);">' +
        '暂无逐日演唱记录（仅有次数统计）</p>';
    }

    const clips = versions.map((clip, i) => {
      const date = clip.live || clip.dt;
      const when = clip.live
        ? '<a href="' + C.buildHash('live', {}, date) + '">' + esc(date) + ' 场次 ↗</a>'
        : '<span>' + esc(date || '日期未知') + (date ? ' 录播' : '') + '</span>';
      const label = versions.length === 1 ? '录播' : i === 0 ? '最新录播' :
        i === versions.length - 1 ? '最早录播' : '录播 ' + (i + 1);
      return '<div class="version-row">' + when +
        '<button class="clip-item" type="button" data-clip="' + i + '" title="' + esc(clip.t) + '">' +
        '<b>' + label + '</b><span class="version-title">' + esc(clip.t) + '</span>' +
        '<span class="dur">' + (clip.d ? D.fmtDur(clip.d) : '') + '</span>' +
        '<span class="go">▶ 播放</span></button></div>';
    });
    const versionPanel = clips.length ? '<section class="versions" data-anchor="versions">' +
      '<h2>选择录播版本 <small>' + clips.length + ' 段</small></h2>' + clips.slice(0, 3).join('') +
      (clips.length > 3 ? '<details><summary>其余 ' + (clips.length - 3) + ' 段录播</summary>' +
        clips.slice(3).join('') + '</details>' : '') + '</section>' : '';

    var related = D.songs().filter(function (s) {
      if (s.name === song.name) return false;
      var mine = song.artists || (song.artist ? [song.artist] : []);
      var theirs = s.artists || (s.artist ? [s.artist] : []);
      return mine.some(function (a) { return theirs.indexOf(a) !== -1; });
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 8);

    /* 关联歌曲（v5.7）：两条互不相干的路径 ——
       专辑读构建期从 confirmed 封面带出的 song.album；
       系列读 song_series.json 显式登记的 song.series。
       两组都在渲染时排除当前歌，绝不「推荐自己」；同组内按歌名去重。 */
    var byCount = function (a, b) {
      return (b.count || 0) - (a.count || 0) || a.name.localeCompare(b.name, 'zh');
    };
    var links = [];
    if (song.album) {
      var seenAlbum = {};
      var albumMates = D.songs().filter(function (s) {
        if (s.name === song.name || s.album !== song.album || seenAlbum[s.name]) return false;
        seenAlbum[s.name] = 1;
        return true;
      }).sort(byCount);
      if (albumMates.length) links.push({
        kind: 'album', label: '同专辑', name: song.album,
        note: '《' + song.album + '》', songs: albumMates
      });
    }
    (song.series || []).forEach(function (g) {
      var seenSeries = {}, mates = [];
      (g.songs || []).forEach(function (n) {
        var t = D.findSong(n);
        if (t && t.name !== song.name && !seenSeries[t.name]) {
          seenSeries[t.name] = 1;
          mates.push(t);
        }
      });
      if (mates.length) links.push({
        kind: 'series', label: '同系列 / 同出处', name: g.name,
        note: g.note || g.name, songs: mates.sort(byCount)
      });
    });

    /* 点歌人（v5.1）：这首歌被谁点过、各点了几次、最后一次是哪天。
       数据来自 requests.raw —— 与演出日页同一份、同一口径（按标准歌名精确对）。
       不在构建期新增字段：一次全表扫描，页面只算一次。
       raw 里是观众提交时的写法，和标准名对不上的一律不算 —— 宁缺毋滥，
       宁可少列一个人，也不把「另一首歌的点歌」算到这首头上。 */
    var reqAuds = {}, reqTotal = 0;
    ((D.requests() && D.requests().raw) || []).forEach(function (r) {
      if (r.s !== song.name) return;
      reqTotal++;
      var a = reqAuds[r.a] || (reqAuds[r.a] = { n: r.a, c: 0, last: '' });
      a.c++;
      if (r.d > a.last) a.last = r.d;
    });
    var reqList = Object.keys(reqAuds).map(function (k) { return reqAuds[k]; })
      .sort(function (a, b) { return b.c - a.c || (a.n < b.n ? -1 : 1); });

    /* 首末场与跨度（dates 升序，缺逐日记录时退回统计值） */
    var firstDate = dates[0] || song.first || '';
    var lastDate = dates[dates.length - 1] || song.last || '';
    var spanDays = (firstDate && lastDate && firstDate !== lastDate)
      ? Math.round((new Date(lastDate) - new Date(firstDate)) / 86400000) : 0;

    /* 按热度相邻导航 */
    var byRank = D.songs().slice().sort(function (a, b) {
      return (ranks[a.name] || 9999) - (ranks[b.name] || 9999);
    });
    var myIdx = -1;
    byRank.forEach(function (s, i) { if (s.name === song.name && myIdx === -1) myIdx = i; });
    var prev = myIdx > 0 ? byRank[myIdx - 1] : null;
    var next = myIdx > -1 && myIdx < byRank.length - 1 ? byRank[myIdx + 1] : null;

    /* 页头这三行字里藏着三个能去的地方（v5.1）：
       原唱 → 该原唱的全部歌曲；语言 → 该语种的筛选结果；常唱/偶尔/稀有 → 对应次数档。
       以前它们是纯文本，用户读完只知道「是什么」，不知道「还能往里走」。 */
    var quickKey = song.count >= 5 ? 'frequent' : (song.count >= 2 ? 'occasional' : 'once');
    var lede = (song.artist
      ? '<a class="il pgh-artist" href="' + C.buildHash('songs', { artist: song.artist }) +
        '" title="看 ' + esc(song.artist) + ' 的全部歌曲">' + esc(song.artist) + '</a>'
      : '<span class="pgh-artist">未知原唱</span>') +
      (song.t ? ' <span class="pgh-tr">' + esc(song.t) + '</span>' : '') +
      '<br><span class="pgh-tags">' +
      '<a class="il" href="' + C.buildHash('songs', { lang: song.lang }) + '" title="看全部' +
      esc(song.lang) + '歌曲">' + esc(song.lang) + '</a> · ' +
      '<a class="il" href="' + C.buildHash('songs', { quick: quickKey }) + '" title="看同一档次的歌">' +
      D.tierName(song.count) + '</a> · 热度 #' + (rank || '—') + '</span>';

    /* 原曲专辑封面 —— 纸面开篇的「实物」。
       以前是页头下面一条 22vh 横带：640 的方图被 width:100% 拉到 1440 宽，
       再 object-fit:cover 只露中间 199px 一条，封面上的标题被横向拉变形、
       整张图认不出是哪张专辑。现在恢复封套的本来形状（正方形）并按展签摆：
         [封套 300] [ALBUM COVER 小标 / 专辑名 / 原唱 / 来源说明] [四项字段竖排]
       右边那列是把原来的 kpi 指标条收进来 —— 页头已经有过一次巨型次数，
       再横着铺一条四格既重复、又把封面挤成孤零零的左边一块。竖排成字段表
       刚好把这一行填满，重心也回到封面。尺寸上限 300px 是算过的：源图 640，
       2x 屏正好 1:1；灯箱也封顶 640，任何状态下都不拿小图放大充数。 */
    var album = (song.album || '').trim();
    /* 来源名映射：档案站标藏品出处，也让「这张图哪来的」可查 */
    var ART_SRC = { coverartarchive: 'Cover Art Archive', itunes: 'Apple Music' };
    var artSrc = ART_SRC[song.artSrc] || '';
    /* 四项都不是终点了（v5.1）：
       演唱次数 → 下方的演出时间轴（用户最先想看的「都什么时候唱的」）；
       有记录场次 → 历史演出（逐日清单）；跨越年数 → 时间轴；
       热度排名 → 全部歌曲里按次数排序的第 N 名那一页（跨页，所以用 href）。
       同页三个用 data-jump（不重渲页面，见 core.js 的捕获阶段委托）。 */
    var rankPage = rank ? Math.max(1, Math.ceil(rank / 50)) : 1;
    var kpis = [
      { k: '演唱次数', v: String(song.count), count: song.count, note: D.tierName(song.count),
        jump: 'timeline', title: '跳到下方的演出时间轴' },
      { k: '有记录场次', v: String(dates.length || song.count), count: dates.length || song.count,
        note: dates.length ? '逐日可查' : '仅次数', jump: 'history', title: '跳到历史演出的逐日清单' },
      { k: '跨越年数', v: String(years.length), count: years.length,
        note: years.length ? years[0] + '—' + years[years.length - 1] : '',
        jump: 'timeline', title: '跳到演出时间轴' },
      { k: '热度排名', v: '#' + (rank || '—'), note: '按演唱次数',
        href: rank ? C.buildHash('songs', { section: 'list', page: rankPage }) : '',
        title: rank ? '看全部歌曲第 ' + rankPage + ' 页（这首排第 ' + rank + '）' : '' }
    ];
    /* 原曲专辑封面 —— 页头右上角的封套（v5.3）。
       这块搬过三次家，别再搬回去：
         v4   页头下一条 22vh 通栏横带：640 的方图被拉到 1440 宽、object-fit:cover
              只露中间 199px，专辑名横向拉变形，认不出是哪张唱片；
         v5.0 纸面开篇三栏（封套 | 展签 | 字段表）；
         v5.2 整块搬进右栏当「唱片展台」；
         v5.3 **封面回到页头右侧**（用户指定）：右栏整列让回给演唱信息。
       页头是黑场 —— 封套在黑底上像立在架上的一张唱片，比纸面上更像展品，
       而且和巨型歌名同一视线高度，一眼就能把「这首歌 / 这张专辑」对上。
       尺寸 clamp(150px, 19vw, 270px)：1440 下 270，源图 640 → 2x 屏仍有余量；
       灯箱照旧按 640 源尺寸封顶（见 .alb-zoom）。 */
    var coverHtml = '';
    if (song.art) {
      var artAlt = (album && album !== song.name)
        ? '原曲专辑《' + album + '》封面'
        : '《' + song.name + '》原曲封面';
      /* 图注只写「这是哪张专辑」：原唱已经在页头导语里，再写一遍是重复。
         有 7% 的封面没有专辑名（多为单曲），退回「原曲封面」，不留空标题。 */
      coverHtml =
        '<figure class="pgh-cover">' +
        '<button type="button" class="alb-hit" id="albZoom" aria-label="放大查看封面：' + esc(album || song.name) + '">' +
        '<img class="alb-img" src="' + esc(song.art) + '" alt="' + esc(artAlt) + '"' +
        ' width="640" height="640" decoding="async">' +
        '<span class="alb-tip" aria-hidden="true">放大</span>' +
        '</button>' +
        '<figcaption class="pgh-cover-cap">' +
        '<i>ALBUM COVER</i>' +
        '<b>' + esc(album && album !== song.name ? album : '原曲封面') + '</b>' +
        (artSrc ? '<span>' + esc(artSrc) + '</span>' : '') +
        '</figcaption>' +
        '</figure>';
    }

    /* 右栏第一块（v5.3）：封面搬走之后，这一列从「唱片展台」变回「演唱信息」。
       四项字段本来就属于这首歌的档案，不是封面的附庸 —— 它们留在右栏首行，
       封面上去页头，两边各归其位。没有封面时这块照样存在，不会留空壳。 */
    var statsBlock =
      '<section class="side-record" data-anchor="record">' +
      '<h3 class="side-h">演唱信息</h3>' +
      '<div class="alb-stats">' + kpis.map(function (it) {
        var inner = '<span>' + esc(it.k) + '</span>' +
          '<b' + (it.count != null ? ' data-count="' + it.count + '"' : '') + '>' + esc(it.v) + '</b>' +
          (it.note ? '<i>' + esc(it.note) + '</i>' : '');
        if (it.href) return '<a href="' + esc(it.href) + '" title="' + esc(it.title || it.k) + '">' + inner + '</a>';
        if (it.jump) return '<a href="#" data-jump="' + esc(it.jump) + '" title="' +
          esc(it.title || '跳到对应区块') + '">' + inner + '</a>';
        return '<div>' + inner + '</div>';
      }).join('') + '</div>' +
      '</section>';

    container.innerHTML =
      P.head({
        no: 'TRACK RECORD',
        kicker: 'ARCHIVE · #' + (rank || '—'),
        cn: song.name,
        en: 'TRACK RECORD',
        sub: song.artist || '未知原唱',
        stats: [
          { v: String(dates.length || song.count), k: '场有记录', jump: 'history', jumpLabel: '历史演出' },
          { v: String(years.length), k: '个年份', jump: 'timeline', jumpLabel: '演出时间轴' }
        ],
        anchor: { v: String(song.count), count: song.count, unit: '次演唱',
          sub: lastDate ? '最近演唱 ' + lastDate : D.tierName(song.count),
          jump: 'timeline', jumpLabel: '演出时间轴' },
        lede: lede,
        cover: coverHtml,
        actions: [
          clips.length
            ? { label: '▶ 播放最新录播', id: 'heroPlay', primary: true }
            : { label: '↗ 在B站搜索歌切', id: 'heroSearch', primary: true },
          { label: '复制歌曲信息', id: 'heroCopy' },
          { label: '生成卡片', id: 'heroCard' },
          { label: '← 返回', id: 'songBack' }
        ]
      }) +
      '<div class="pg-main">' +
      '<div class="crumbs">' +
      '<a href="' + C.buildHash('songs', { section: 'list' }) + '">SONGS</a> / #' + (rank || '—') + '</div>' +

      /* 封面已经在页头（v5.3），页面上不再重复第二张；
         四项字段始终在右栏第一块 —— 有封面没有封面都同一个位置，
         不再分「有封面的布局 / 没封面的 kpi 横条」两套。 */

      versionPanel +
      '<div class="song-detail-grid">' +
      /* 演唱信息（右栏首块）：DOM 上排在网格第一位，桌面靠 grid 定位落在第 2 列第 1 行，
         手机单列时它自然成为正文的第一块 —— 不用复制一份给移动端。
         位置规则见 views.css 的 .song-detail-grid。 */
      statsBlock +
      /* 左列拆成三个可锚定的区块（v5.1）：
         上面的「演唱次数 / 有记录场次」要能精确落到其中一块并高亮，
         所以每块有自己的 data-anchor；它们原本是同一个 <section>，
         整体锚定会把「时间轴」和「历史演出」滚成一件事。 */
      '<div class="sd-col">' +

      '<section class="sd-sec" data-anchor="timeline">' +
      P.sec('01', 'TIMELINE', '演出时间轴',
        '<span class="flag-link">' + years.length + ' 个年份 · ' + (dates.length || song.count) + ' 次</span>') +
      '<div class="timeline">' + (timeline || '<p style="color:var(--ink-3);font-size:var(--fs-md);">暂无数据</p>') + '</div>' +
      /* 岁己注脚：把时间轴读成「一个跨度」，而不是一堆日期。
         两个日期本身就是入口 —— 点进去看那一场还唱了什么。 */
      P.note(dates.length
        ? '最早唱于 <a class="il num" href="' + C.buildHash('live', {}, firstDate) + '" title="看 ' +
          esc(firstDate) + ' 那一场的歌单">' + esc(firstDate) + '</a>，最近一次 ' +
          '<a class="il num" href="' + C.buildHash('live', {}, lastDate) + '" title="看 ' +
          esc(lastDate) + ' 那一场的歌单">' + esc(lastDate) + '</a>' +
          (spanDays > 0 ? ' —— 前后隔了 <b class="num">' + spanDays + '</b> 天。' : '。')
        : '这首还没有逐日演唱记录，只有次数统计。') +
      '</section>' +

      '<section class="sd-sec" data-anchor="history">' +
      P.sec('02', 'HISTORY', '历史演出', '<span class="flag-link">' + dates.length + ' 场</span>') +
      dateList +
      '</section>' +

      (related.length
        ? '<section class="sd-sec" data-anchor="related">' +
          P.sec('03', 'RELATED', '同原唱歌曲') +
          P.songTable({ id: 'relTable', rank: true, lang: false, sort: 'count-desc',
            caption: 'SAME ORIGINAL ARTIST' }) +
          '</section>'
        : '') +

      (links.length
        ? '<section class="sd-sec" data-anchor="links">' +
          P.sec('04', 'LINKS', '关联歌曲',
            '<span class="flag-link">' + links.length + ' 组</span>') +
          links.map(function (g) {
            return '<div class="sd-link-group" data-kind="' + esc(g.kind) + '">' +
              '<div class="sd-link-head">' +
              '<span class="sd-link-kind">' + esc(g.label) + '</span>' +
              '<b class="sd-link-name">' + esc(g.name) + '</b>' +
              '<span class="sd-link-note">' + esc(g.note) + '</span>' +
              '</div><div class="sd-link-list">' +
              g.songs.map(function (t) {
                return '<a class="sd-link-row" href="' + songUrl(t) +
                  '" title="打开《' + esc(t.name) + '》的歌曲档案">' +
                  '<span class="sd-link-song">' + esc(t.name) + '</span>' +
                  '<span class="sd-link-artist">' + esc(t.artist || '未知原唱') + '</span>' +
                  '<span class="sd-link-count num">' + (t.count || 0) + ' 次</span>' +
                  '<span class="sd-link-go" aria-hidden="true">↗</span>' +
                  '</a>';
              }).join('') + '</div></div>';
          }).join('') +
          '</section>'
        : '') +
      '</div>' +

      '<aside class="detail-side">' +
      (song.tags && song.tags.length
        ? '<div><h3 class="side-h">分类标签</h3><div class="tags-wrap">' +
          song.tags.map(function (t) {
            return '<a class="tag-tag" href="' + C.buildHash('songs', { tag: t }) +
              '" title="看所有「' + esc(t) + '」标签的歌">' + esc(t) + '</a>';
          }).join('') + '</div></div>' : '') +

      /* 点歌人（v5.1）：点名字 → 点歌统计页并直接打开这位观众的档案。
         以前这里什么都没有：歌曲页只记录「被唱了几次」，
         但每次演唱背后都有一个人点了它，那层关系在站内是断的。 */
      (reqList.length
        ? '<div data-anchor="reqs"><h3 class="side-h">点歌人 <span class="mono">' + reqList.length + '</span></h3>' +
          '<p class="side-note">累计被点 <b class="num">' + reqTotal + '</b> 次；点名字看 TA 的全部点歌。</p>' +
          '<div class="aud-list">' + reqList.slice(0, 12).map(function (a) {
            return '<a class="aud-row" href="' + C.buildHash('requests', { aud: a.n }) +
              '" title="打开 ' + esc(a.n) + ' 的点歌档案">' +
              '<span class="nm">' + esc(a.n) + '</span>' +
              '<span class="ct num">' + a.c + '</span>' +
              '<span class="dt mono">' + esc(a.last) + '</span></a>';
          }).join('') + '</div>' +
          (reqList.length > 12
            ? '<p class="side-note">…另有 ' + (reqList.length - 12) + ' 位点过这首歌</p>' : '') +
          '</div>'
        : '') +

      '<div><h3 class="side-h">外部链接</h3><div class="link-list">' +
      '<a target="_blank" rel="noopener" href="https://music.163.com/#/search/m/?s=' + encodeURIComponent(song.name + ' ' + (song.artist || '')) + '">♪ 网易云搜索<span class="mono">NETEASE</span></a>' +
      '<a target="_blank" rel="noopener" href="https://search.bilibili.com/all?keyword=' + encodeURIComponent('岁己SUI ' + song.name + ' 歌切') + '">▶ B站搜索歌切<span class="mono">BILIBILI</span></a>' +
      '</div></div>' +

      '<div class="live-nav">' +
      (prev ? '<a class="btn btn-ghost btn-sm" href="' + songUrl(prev) + '">← ' + esc(prev.name) + '</a>' : '') +
      (next ? '<a class="btn btn-ghost btn-sm" href="' + songUrl(next) + '">' + esc(next.name) + ' →</a>' : '') +
      '</div>' +
      '</aside></div></div>';

    /* 同原唱表：走与歌曲列表同一套填充（可排序 + FLIP） */
    var relTable = container.querySelector('#relTable');
    if (relTable) {
      var relState = { sort: 'count-desc' };
      var relDraw = function () {
        var list = related.slice();
        var m = /^(count|last|artist|name)-(asc|desc)$/.exec(relState.sort);
        var col = m ? m[1] : 'count';
        var sign = (m && m[2] === 'asc') ? 1 : -1;
        list.sort(function (a, b) {
          if (col === 'last') {
            if (!a.last !== !b.last) return a.last ? -1 : 1;
          }
          var x = a[col], y = b[col];
          var c = (typeof x === 'number' && typeof y === 'number') ? (x - y)
            : String(x || '').localeCompare(String(y || ''), 'zh');
          return c * sign || a.name.localeCompare(b.name, 'zh');
        });
        P.fillSongs(relTable, list, { lang: false });
        Array.prototype.forEach.call(relTable.tBodies[0].rows, function (tr, i) {
          tr.style.setProperty('--fx-i', Math.min(i, 24));
        });
      };
      relDraw();
      relTable.querySelectorAll('th[data-sort]').forEach(function (th) {
        th.setAttribute('tabindex', '0');
        var ind = document.createElement('span');
        ind.className = 'tbl-sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        th.appendChild(ind);
        var go = function () {
          var k = P.sortKeyOf(th);
          if (!k) return;
          relState.sort = k.value;
          relTable.querySelectorAll('th[data-sort]').forEach(function (h) { h.removeAttribute('aria-sort'); });
          th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
          relDraw();
        };
        th.addEventListener('click', go);
        th.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
        });
      });
    }

    /* 封套点开看大图：灯箱宽度跟着源走了 —— 图按 640 原尺寸封顶，
       所以「放大」放的是真像素，不是把小图拉大。
       原唱写进 kicker、专辑名写进标题，弹层里只留一张图：
       900 高视口下 640 的图 + 标题栏刚好不触发滚动。 */
    var albZoom = container.querySelector('#albZoom');
    if (albZoom && song.art) {
      albZoom.addEventListener('click', function () {
        C.openModal({
          kicker: 'ALBUM COVER · ' + (song.artist || '未知原唱'),
          title: album || song.name,
          cls: 'alb-modal',
          body: '<figure class="alb-zoom">' +
            '<img src="' + esc(song.art) + '" alt="' + esc(artAlt) + '" width="640" height="640" decoding="async">' +
            '</figure>'
        });
      });
    }

    /* 页头的动作按钮 */
    var heroPlay = container.querySelector('#heroPlay');
    if (heroPlay) heroPlay.addEventListener('click', function () { C.openPlayer(song, 0); });
    var heroSearch = container.querySelector('#heroSearch');
    if (heroSearch) heroSearch.addEventListener('click', function () {
      C.openExternal('https://search.bilibili.com/all?keyword=' +
        encodeURIComponent('岁己SUI ' + song.name + ' 歌切'));
    });
    container.querySelector('#heroCopy').addEventListener('click', function () {
      C.copy(C.songCopyText(song), '已复制歌曲信息');
    });
    var heroCard = container.querySelector('#heroCard');
    if (heroCard) {
      heroCard.addEventListener('click', function () {
        if (window.SUICard) window.SUICard.song(song);
      });
    }
    /* v3.7.11：返回上一页 —— 优先回到进入详情前的浏览页（保留其参数），
       直链打开时退回歌曲列表 */
    function goBack() {
      var pv = C.lastBrowseRoute;
      if (pv && pv.name && pv.name !== 'song') C.go(pv.name, pv.params, pv.sub);
      else C.go('songs');
    }
    container.querySelector('#songBack').addEventListener('click', goBack);

    container.querySelectorAll('[data-clip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        C.openPlayer(song, parseInt(btn.dataset.clip, 10));
      });
    });

    /* 时间轴：滚动进视口时柱子一根根长出来 */
    FX.reveal(container, '.timeline-year', { cap: 8 });
    FX.reveal(container, '.date-list .dy-day', { cap: 12 });
    /* 统一收尾：数字滚动 + 表格揭示。同原唱表靠这里挂上 fx-in ——
       漏掉的后果是行一直停在 fx-rv / opacity:0：DOM 里有 8 行，
       可见的却是一片空白（2026-12-07 实测）。别的视图都在末尾调过，
       唯独详情页以前没有表格，v5.1 加了同原唱后忘了补这一步。 */
    P.mount(container);
  }

  C.registerView('song', {
    stage: true,
    render: render,
    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || ''); },
    /* 分享描述用真实数据拼，不写套话：歌名 / 原唱 / 唱过几次 / 首唱与最近。 */
    desc: function (p, parsed) {
      var nm = decodeURIComponent(parsed.parts[1] || '');
      var s = D.findSong(nm);
      if (!s) return '岁己SUI 演唱过的歌曲档案。';
      var parts = [];
      if (s.artist) parts.push('原唱 ' + s.artist);
      parts.push('岁己SUI 演唱 ' + (s.count || 0) + ' 次');
      if (s.first) parts.push('首唱 ' + s.first.replace(/-/g, '.'));
      if (s.last) parts.push('最近 ' + s.last.replace(/-/g, '.'));
      return '《' + s.name + '》· ' + parts.join(' · ') + '。';
    },
  });
})();
