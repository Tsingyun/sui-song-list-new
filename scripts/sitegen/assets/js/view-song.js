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

  // Sample a thumbnail once per loaded cover. Chroma weighting ignores white borders.
  function tintStage(img) {
    if (!img) return;
    function apply() {
      if (!img.isConnected || !img.naturalWidth) return;
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 16, 16);
      let pixels;
      try { pixels = ctx.getImageData(0, 0, 16, 16).data; } catch { return; }
      const sum = [0,0,0];
      let total = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const [r,g,b,a] = pixels.subarray(i, i+4);
        const weight = a * (Math.max(r,g,b) - Math.min(r,g,b)) ** 2;
        sum[0] += r * weight; sum[1] += g * weight; sum[2] += b * weight;
        total += weight;
      }
      if (!total) return;
      const range = Math.max(...sum) - Math.min(...sum);
      if (range / total < 12) return;
      const rgb = sum.map(v => Math.round(18 + 46 * (v - Math.min(...sum)) / range));
      img.closest('.pg-head').style.setProperty('--sleeve', 'rgb(' + rgb.join(',') + ')');
    }
    if (img.complete) apply();
    else img.addEventListener('load', apply, { once:true });
  }

  function discoveries(song, dates, related) {
    const used = new Set([song.name, ...related.map(s => s.name)]);
    const day = dates.slice().reverse().find(d => D.songsOnDay(d).length > 1);
    const peers = day ? D.songsOnDay(day).filter(n => n !== song.name).map(n => D.findSong(n)).filter(Boolean).slice(0,4) : [];
    peers.forEach(s => used.add(s.name));
    const labels = D.radioLabels(song);
    const matches = D.radioPicks(song).filter(s => !used.has(s.name)).slice(0,4).map(s => {
      const shared = D.radioLabels(s).filter(t => labels.includes(t));
      const tags = (s.tags || []).filter(t => song.tags?.includes(t));
      if (song.albumKey && song.albumKey === s.albumKey) shared.unshift('同专辑');
      if (s.works?.some(w => song.works?.includes(w))) shared.unshift('同作品');
      return {song:s, shared:[...shared,...tags]};
    });
    function track(s, note) {
      return '<a data-discover="' + esc(s.name) + '" href="' + songUrl(s) + '">' +
        (s.art ? '<img class="track-art" width="52" height="52" loading="lazy" alt="" src="' + esc(s.wall || s.art) + '">' : '') +
        '<span><strong>' + esc(s.name) + '</strong><small>' + esc(note || s.artist || '') + '</small></span></a>';
    }
    if (!peers.length && !matches.length) return '';
    function listen(tracks, date) {
      const playable = tracks.filter(s => s.bili?.some(c => !date || c.live === date));
      return playable.length ? '<button class="listen-group" data-group-day="' + (date || '') + '">▶ 听这组 · ' + playable.length + '</button>' : '';
    }
    return '<div class="discover-tracks">' +
      (peers.length ? '<section><h2>同日演唱 <a href="' + C.buildHash('live', {}, day) + '">' + esc(day) + ' ↗</a></h2>' +
        peers.map(s => track(s)).join('') + listen(peers,day) + '</section>' : '') +
      (matches.length ? '<section><h2>相似歌曲 <a href="#/radio">选曲电台 ↗</a></h2>' +
        matches.map(m => track(m.song, [m.song.artist, ...m.shared.slice(0,2)].filter(Boolean).join(' · '))).join('') + listen(matches.map(m => m.song)) + '</section>' : '') +
      '</div>';
  }

  let clearSelection;
  C.onRoute(() => { clearSelection?.(); clearSelection = null; });

  function render(params, container, parsed) {
    var name = decodeURIComponent(parsed.parts[1] || '');
    const ref = D.reference(name, params.sid);
    var song = ref.song;
    if (!song) {
      container.innerHTML = '<div class="empty"><p>《' + esc(name) + '》' + ref.reason + '</p>' +
        '<p class="mono"><a href="' + C.buildHash('songs', { section: 'list' }) + '">← 返回全部歌曲</a></p></div>';
      return;
    }

    var dates = [...new Set(D.dates()[song.name] || [])].sort();
    name = song.name;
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
        return '<div class="month" title="' + y + '-' + String(m + 1).padStart(2, '0') + (c ? ' · ' + c + ' 天' : '') + '">' +
          '<div class="dot' + (c ? '' : ' zero') + '" style="height:' + h + 'px;"></div>' +
          '<div class="m-label">' + (m + 1) + '</div></div>';
      }).join('');
      var total = byMonth[y].reduce(function (a, b) { return a + b; }, 0);
      return '<div class="timeline-year"><span class="yr">' + y +
        '<span style="display:block;font-size:.65rem;color:var(--ink-3);font-weight:400;">' + total + '天</span></span>' +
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
            '<span class="dy-count">' + days.length + ' 天</span>' +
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

    const maxDuration = Math.max(0, ...versions.map(c => Number(c.d) || 0));
    const clips = versions.map((clip, i) => {
      const date = clip.live || clip.dt;
      const when = clip.live
        ? '<a href="' + C.buildHash('live', {}, date) + '">' + esc(date) + ' 演出日 ↗</a>'
        : '<span>' + esc(date || '日期未知') + (date ? ' 投稿' : '') + '</span>';
      const label = clip.check ? D.clipStatus(clip) : versions.length === 1 ? '录播' : i === 0 ? '最新录播' :
        i === versions.length - 1 ? '最早录播' : '录播 ' + (i + 1);
      return '<div class="version-row">' + when +
        '<button class="clip-item" type="button" data-clip="' + i + '" title="' + esc(clip.t) + '">' +
        '<b>' + label + '</b><span class="version-title">' + esc(clip.t) + '</span>' +
        '<span class="duration-mark" aria-hidden="true" style="--length:' + (clip.d && maxDuration ? 100 * clip.d / maxDuration : 0) + '%"></span>' +
        '<span class="dur">' + (clip.d ? D.fmtDur(clip.d) : '—') + '</span>' +
        '<span class="go">' + (clip.check?.state==='gone' ? '查看原因' : '▶ 播放') + '</span></button>' +
        '<button class="enqueue" data-add-clip="' + i + '" aria-label="加入播放队列 ' + esc(date || label) + '" title="加入播放队列">＋</button></div>';
    });
    const clipYears = versions.map(c => (c.live || c.dt || '').slice(0,4) || '未知');
    const available = [...new Set(clipYears)].sort();
    const yearBar = available.length < 2 ? '' : '<div class="clip-years" role="group" aria-label="按演出年份筛选，缺少演出日期时采用录播年份">' +
      ['全部', ...available].map(y => '<button type="button" data-year="' + esc(y) + '" aria-pressed="' + (y === '全部') + '">' +
        esc(y) + '<small>' + (y === '全部' ? clips.length : clipYears.filter(v => v === y).length) + '</small></button>').join('') + '</div>';
    const versionPanel = clips.length ? '<section class="versions" data-anchor="versions">' +
      '<h2>选择录播版本 <small>' + clips.length + ' 段</small></h2>' +
      '<div class="take-layout">' + (versions.length > 1 ? '<aside class="take-picks" aria-label="快速试听"></aside>' : '') +
      '<div class="take-index">' + yearBar + clips.slice(0, 3).join('') +
      (clips.length > 3 ? '<details><summary>其余 ' + (clips.length - 3) + ' 段录播</summary>' +
        clips.slice(3).join('') + '</details>' : '') + '</div></div></section>' : '';

    var related = D.songs().filter(function (s) {
      if (s.name === song.name) return false;
      var mine = song.artists || (song.artist ? [song.artist] : []);
      var theirs = s.artists || (s.artist ? [s.artist] : []);
      return mine.some(function (a) { return theirs.indexOf(a) !== -1; });
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 8);

    /* 关联歌曲（v5.7）：两条互不相干的路径 ——
       专辑只按已确认的来源与发行编号匹配，名称仅供展示；
       系列读 song_series.json 显式登记的 song.series。
       两组都在渲染时排除当前歌，绝不「推荐自己」；同组内按歌名去重。 */
    var byCount = function (a, b) {
      return (b.count || 0) - (a.count || 0) || a.name.localeCompare(b.name, 'zh');
    };
    var links = [];
    if (song.albumKey) {
      var seenAlbum = {};
      var albumMates = D.songs().filter(function (s) {
        if (s.name === song.name || s.albumKey !== song.albumKey || seenAlbum[s.name]) return false;
        seenAlbum[s.name] = 1;
        return true;
      }).sort(byCount);
      if (albumMates.length) links.push({
        kind: 'album', label: '同专辑', name: song.album,
        note: ({itunes:'iTunes', qq:'QQ 音乐', coverartarchive:'MusicBrainz'})[song.artSrc] || '',
        songs: albumMates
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
    var lede = (song.t ? '<span class="pgh-tr">' + esc(song.t) + '</span><br>' : '') +
      '<span class="pgh-tags">' +
      '<a class="il" href="' + C.buildHash('songs', { lang: song.lang }) + '" title="看全部' +
      esc(song.lang) + '歌曲">' + esc(song.lang) + '</a> · ' +
      '<a class="il" href="' + C.buildHash('songs', { quick: quickKey }) + '" title="看同一档次的歌">' +
      D.tierName(song.count) + '</a> · 热度 #' + (rank || '—') + '</span>';

    var album = (song.album || '').trim();
    /* 四项都不是终点了（v5.1）：
       演唱次数 → 下方的演出时间轴（用户最先想看的「都什么时候唱的」）；
       演唱日数 → 历史演出（逐日清单）；跨越年数 → 时间轴；
       热度排名 → 全部歌曲里按次数排序的第 N 名那一页（跨页，所以用 href）。
       同页三个用 data-jump（不重渲页面，见 core.js 的捕获阶段委托）。 */
    var rankPage = rank ? Math.max(1, Math.ceil(rank / 50)) : 1;
    var kpis = [
      { k: '演唱次数', v: String(song.count), count: song.count, note: D.tierName(song.count),
        jump: 'timeline', title: '跳到下方的演出时间轴' },
      { k: '演唱日数', v: String(dates.length), count: dates.length,
        note: dates.length ? '逐日可查' : '仅次数', jump: 'history', title: '跳到历史演出的逐日清单' },
      { k: '跨越年数', v: String(years.length), count: years.length,
        note: years.length ? years[0] + '—' + years[years.length - 1] : '',
        jump: 'timeline', title: '跳到演出时间轴' },
      { k: '热度排名', v: '#' + (rank || '—'), note: '按演唱次数',
        href: rank ? C.buildHash('songs', { section: 'list', page: rankPage }) : '',
        title: rank ? '看全部歌曲第 ' + rankPage + ' 页（这首排第 ' + rank + '）' : '' }
    ];
    var coverHtml = '';
    if (song.art) {
      var artAlt = (album && album !== song.name)
        ? '原曲专辑《' + album + '》封面'
        : '《' + song.name + '》原曲封面';
      coverHtml =
        '<figure class="pgh-cover">' +
        '<button type="button" class="alb-hit" id="albZoom" aria-label="放大查看封面：' + esc(album || song.name) + '">' +
        '<img class="alb-img" src="' + esc(song.art) + '" alt="' + esc(artAlt) + '"' +
        ' width="640" height="640" decoding="async">' +
        '</button>' +
        '<figcaption class="pgh-cover-cap">' +
        (album ? '<b>' + esc(album) + '</b>' : '') +
        (song.released ? '<time>' + esc(song.released.replace(/-/g, '.')) + '</time>' : '') +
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
        track: true, no: 'TRACK RECORD',
        kicker: 'ARCHIVE · #' + (rank || '—'),
        cn: song.name,
        en: '',
        sub: song.artist || '未知原唱',
        artistLink: song.artist ? C.buildHash('songs', { artist:song.artist }) : '',
        stats: [
          ...(dates.length === song.count ? [] : [{ v: String(dates.length), k: '个演唱日', jump: 'history', jumpLabel: '历史演出' }]),
          { v: String(years.length), k: '个年份', jump: 'timeline', jumpLabel: '演出时间轴' }
        ],
        anchor: { v: String(song.count), count: song.count, unit: '次演唱',
          sub: lastDate ? '最近演唱 ' + lastDate : D.tierName(song.count),
          jump: 'timeline', jumpLabel: '演出时间轴' },
        lede: lede,
        cover: coverHtml,
        actions: [
          D.canPlay(song)
            ? { label: '▶ 播放最新录播', id: 'heroPlay', primary: true }
            : { label: '↗ 在B站搜索歌切', id: 'heroSearch', primary: true },
          { label: '♡', id: 'heroWish' },
          { label: '复制歌曲信息', id: 'heroCopy' },
          { label: '生成卡片', id: 'heroCard' },
          { label: '← 返回', id: 'songBack' }
        ]
      }) +
      '<div class="pg-main">' +
      '<div class="crumbs">' +
      '<a href="' + C.buildHash('songs', { section: 'list' }) + '">SONGS</a> / #' + (rank || '—') +
      (dates.length ? '　/　<a class="groove-entry" href="' + C.buildHash('grooves', { track:song.name }) + '">在唱片长廊探索 ↗</a>' : '') + '</div>' +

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
         上面的「演唱次数 / 演唱日数」要能精确落到其中一块并高亮，
         所以每块有自己的 data-anchor；它们原本是同一个 <section>，
         整体锚定会把「时间轴」和「历史演出」滚成一件事。 */
      '<div class="sd-col">' +

      '<section class="sd-sec" data-anchor="timeline">' +
      P.sec('01', 'TIMELINE', '演出时间轴',
        '<span class="flag-link">' + years.length + ' 个年份 · ' + dates.length + ' 个演唱日</span>') +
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
      P.sec('02', 'HISTORY', '历史演出', '<span class="flag-link">' + dates.length + ' 天</span>') +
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
      '</aside></div>' + discoveries(song, dates, related) + '</div>';

    const head = container.querySelector('.pg-head--track');
    if (song.sleeve) head.style.setProperty('--sleeve', '#' + song.sleeve);
    else tintStage(head.querySelector('#albZoom img'));
    const wish = head.querySelector('#heroWish');
    const saved = window.SUIMe.has(song.name);
    wish.dataset.wish = song.name;
    wish.textContent = saved ? '♥' : '♡';
    wish.setAttribute('aria-pressed', String(saved));
    wish.setAttribute('aria-label', (saved ? '从想听清单移除 ' : '加入想听清单 ') + song.name);
    wish.title = '想听清单';
    container.querySelectorAll('[data-group-day]').forEach(btn => {
      btn.onclick = () => {
        const day = btn.dataset.groupDay;
        const items = Array.from(btn.parentNode.querySelectorAll('[data-discover]'), link => {
          const s = D.findSong(link.dataset.discover);
          return day ? { ...s, bili:(s.bili || []).filter(c => c.live === day) } : s;
        });
        window.SUIQueue.set(items, 0);
      };
    });
    const yearButtons = container.querySelectorAll('.clip-years button');
    const more = container.querySelector('.versions details');
    function markSelection() {
      const active = C.currentTake();
      const queued = window.SUIQueue.items().filter(s => s.name === song.name);
      const ids = new Set(queued.map(s => (D.defaultTake(s) || s.bili[0]).bv));
      container.querySelectorAll('[data-add-clip]').forEach(btn => {
        const clip = versions[Number(btn.dataset.addClip)];
        const current = active?.song.name === song.name && clip.bv === active.clip.bv;
        const present = current || ids.has(clip.bv);
        btn.disabled = present;
        btn.textContent = present ? '✓' : '＋';
        btn.title = current ? '当前录播' : present ? '已在队列' : '加入播放队列';
        btn.setAttribute('aria-label', btn.title + ' ' + (clip.live || clip.dt || ''));
        btn.closest('.version-row').classList.toggle('current-take',current);
      });
    }
    markSelection();
    document.addEventListener('sui:listening',markSelection);
    document.addEventListener('sui:deck-close',markSelection);
    clearSelection = () => {
      document.removeEventListener('sui:listening',markSelection);
      document.removeEventListener('sui:deck-close',markSelection);
    };
    const picks = container.querySelector('.take-picks');
    function drawPicks(year) {
      if (!picks) return;
      const indices = versions.map((_, i) => i).filter(i =>
        versions[i].check?.state !== 'gone' && (year === '全部' || clipYears[i] === year));
      if (!indices.length) {
        picks.textContent = '当前范围内的录播均已下架';
        return;
      }
      const date = i => versions[i].live || versions[i].dt || '';
      const dated = indices.filter(date).sort((a,b) => date(a).localeCompare(date(b)));
      const longest = indices.filter(i => versions[i].d > 0).sort((a,b) => versions[b].d - versions[a].d)[0];
      const chosen = new Map();
      function add(i, label) {
        if (i == null) return;
        chosen.set(i, chosen.has(i) ? chosen.get(i) + ' · ' + label : label);
      }
      if (dated.length > 1 && date(dated[0]) !== date(dated.at(-1))) {
        add(dated.at(-1), '最新');
        add(dated[0], '最早');
      }
      if (indices.length > 1) add(longest, '最长');
      if (!chosen.size) add(indices[0], '试听');
      picks.innerHTML = '<h3>快速试听 <small>' + (year === '全部' ? 'ON RECORD' : esc(year)) + '</small></h3>' +
        [...chosen].map(([i,label]) => '<button type="button" data-pick="' + i + '"><span aria-hidden="true">▶</span><strong>' +
          label + '</strong><time>' + esc(date(i) || '日期未知') + '</time><small>' +
          (versions[i].d ? D.fmtDur(versions[i].d) : '') + '</small></button>').join('');
    }
    drawPicks('全部');
    picks?.addEventListener('click', e => {
      const btn = e.target.closest('[data-pick]');
      if (btn) C.openPlayer(song, Number(btn.dataset.pick));
    });
    container.querySelectorAll('[data-add-clip]').forEach(btn => {
      btn.onclick = () => window.SUIQueue.append(song, Number(btn.dataset.addClip));
    });
    let expanded = false;
    yearButtons.forEach(btn => btn.addEventListener('click', () => {
      const year = btn.dataset.year;
      const all = year === '全部';
      if (btn.getAttribute('aria-pressed') === 'true') return;
      drawPicks(year);
      yearButtons.forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
      if (more) {
        if (!more.classList.contains('filtered')) expanded = more.open;
        more.classList.toggle('filtered', !all);
        more.open = !all || expanded;
        more.querySelector('summary').hidden = !all;
      }
      container.querySelectorAll('.version-row').forEach((row,i) => {
        row.hidden = !all && clipYears[i] !== year;
      });
    }));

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
          kicker: song.released || '',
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
    if (heroPlay) heroPlay.addEventListener('click', function () { C.openPlayer(song, song.bili.indexOf(D.defaultTake(song))); });
    var heroSearch = container.querySelector('#heroSearch');
    if (heroSearch) heroSearch.addEventListener('click', function () {
      C.openExternal('https://search.bilibili.com/all?keyword=' +
        encodeURIComponent('岁己SUI ' + song.name + ' 歌切'));
    });
    container.querySelector('#heroCopy').addEventListener('click', function () {
      C.copy(C.songCopyText(song), '已复制歌曲信息和链接');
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
      var origin = C.currentRoute()?.origin;
      if (origin && (history.state?.browseEntry || (origin.search && history.state?.searchEntry))) {
        history.back();
        return;
      }
      var pv = origin?.route || C.lastBrowseRoute;
      if (pv && pv.name) C.go(pv.name, pv.params, pv.sub);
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
    title: function (p, parsed) { const n=decodeURIComponent(parsed.parts[1] || ''); return D.reference(n,p.sid).song?.name || n; },
    /* 分享描述用真实数据拼，不写套话：歌名 / 原唱 / 唱过几次 / 首唱与最近。 */
    desc: function (p, parsed) {
      var nm = decodeURIComponent(parsed.parts[1] || '');
      var s = D.reference(nm,p.sid).song;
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
