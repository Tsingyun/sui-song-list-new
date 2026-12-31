/* ═══════════════════════════════════════════════════════════════════════════
   内页骨架 page.js（v5）
   ───────────────────────────────────────────────────────────────────────────
   每张内页都由同一套件拼出来，所以整站的语气是一致的：

     P.head()       舞台黑场页头：档案号 + 巨型描边标题 + 巨型锚点 + 导语 + 动作
     P.kpi()        指标条：一行几个巨型数字，线框分栏
     P.band()       巨型滚动带（纯装饰，aria-hidden）
     P.sec()        章节旗：编号 + 英文 + 中文 + 右侧链接
     P.note()       岁己注脚（小鸟 + 一句话）
     P.songTable()  歌曲数据表（v5 .tbl），配合 P.fillSongs() 就地重排

   为什么歌曲列表改成真 <table>：v4 的 .rowrow 是 div 网格，排序、悬停、
   条形、键盘操作全要各写一遍；表格天然带列语义、表头粘顶、排序指示，
   而且 fx.js 的 FLIP 补间只对「同一批行节点重排」有效 —— 行节点能被复用，
   排序才会滑过去而不是闪一下。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var C = window.SUICore, D = window.SUIDomain, FX = window.SUIFx;
  var esc = C.esc;
  var P = {};
  /* palette.js 在 page.js 之前加载（见 builder.js 的 js_bundle），
     所以这里可以直接拿到想听清单 / 播放队列。 */
  var Me = window.SUIMe, Queue = window.SUIQueue;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  P.pad2 = pad2;

  /* 巨型字号的「自适应」：字数越多字越小，保证一行放得下。
     写成 clamp(下限, min(基准 vw, 100/n vw), 上限) —— 纯 CSS 计算，
     窗口缩放时不需要 JS 再算一遍。 */
  function fitSize(text, baseVw, maxRem, minRem) {
    var n = Math.max(3, Array.from(text).length);
    var per = (100 / n).toFixed(2);
    return 'clamp(' + minRem + ', min(' + baseVw + 'vw, ' + per + 'vw), ' + maxRem + ')';
  }

  function splitLine(text, cls, size) {
    return '<span class="t-line' + (cls ? ' ' + cls : '') + '"' +
      (size ? ' style="font-size:' + size + '"' : '') + '>' +
      Array.prototype.map.call(text, function (ch, i) {
        return '<i style="--n:' + i + '">' + esc(ch) + '</i>';
      }).join('') + '</span>';
  }

  /* ── 页头 ────────────────────────────────────────────────────────────
     o: { no, kicker, cn, en, sub, stats:[{v,k,href|jump}], anchor:{v,unit,sub,count,jump},
          lede(HTML), actions:[{label,href|id,primary}] }
     stats / anchor 可以带 href（跨页）或 jump（同页锚点，见 core.js 的 data-jump）。 */
  P.recordArt = function (portrait) {
    return '<div class="song-art" aria-hidden="true"><div class="chapter-figure" data-scene="' +
      esc(portrait) + '"><img alt="" src="assets/home/chapters.webp" decoding="async"></div></div>';
  };

  P.head = function (o) {
    function cell(cls, node, s) {
      if (s.href) return '<a class="' + cls + '" href="' + esc(s.href) + '">' + node + '</a>';
      if (s.jump) return '<a class="' + cls + ' il" href="#" data-jump="' + esc(s.jump) +
        '" title="跳到' + esc(s.jumpLabel || '对应区块') + '">' + node + '</a>';
      return '<span class="' + cls + '">' + node + '</span>';
    }
    var stats = (o.stats || []).map(function (s) {
      return cell('pgh-stat', '<b>' + esc(s.v) + '</b>' + esc(s.k), s);
    }).join('');

    var actions = (o.actions || []).map(function (a) {
      var cls = 'btn btn-lg ' + (a.primary ? 'btn-primary' : 'btn-plate');
      return a.href
        ? '<a class="' + cls + '" href="' + a.href + '">' + esc(a.label) + '</a>'
        : '<button type="button" class="' + cls + '" id="' + esc(a.id) + '">' + esc(a.label) + '</button>';
    }).join('');

    var cnSize = fitSize(o.cn || '', 6.2, '5.75rem', '2rem');
    var enSize = fitSize(o.en || '', 3, '2.8rem', '1.15rem');

    var anchorHtml = '';
    if (o.anchor) {
      var an = o.anchor;
      var numInner = '<span class="pgh-num"' +
        (an.count != null ? ' data-count="' + an.count + '"' : '') + '>' +
        esc(an.v) + '</span><span class="pgh-unit">' + esc(an.unit || '') +
        (an.sub ? '<i>' + esc(an.sub) + '</i>' : '') + '</span>';
      if (an.href) anchorHtml = '<a class="pgh-anchor" href="' + esc(an.href) + '">' + numInner + '</a>';
      /* 巨型次数本身不能带下划线（几十 px 高的数字被划一道会很怪），
         可点的暗示放在旁边那行「次演唱 / 常唱 · #6」上，见 stage.css。 */
      else if (an.jump) anchorHtml = '<a class="pgh-anchor" href="#" data-jump="' + esc(an.jump) +
        '" title="跳到' + esc(an.jumpLabel || '对应区块') + '">' + numInner + '</a>';
      else anchorHtml = '<div class="pgh-anchor">' + numInner + '</div>';
    }

    /* v6：列表型页头（歌曲 / 常唱 / 语言 / 原唱）比叙事型矮一档。
       它们的第一屏任务是「马上看到列表」，620px 的页头会把表格推到折线以下。
       只减空隙，不减内容（档案号 / 标题 / 锚点 / 导语 / 动作一个不少）。 */
    return '<header class="pg-head' + (o.track ? ' pg-head--track' : '') + (o.recordArt ? ' pg-head--record' : '') + (o.compact ? ' pg-head--compact' : '') + '">' +
      '<div class="pg-head-in' + (o.cover ? ' has-cover' : '') + '">' +
      (o.recordArt ? P.recordArt(o.recordArt) : '') +
      '<div class="pgh-top">' +
      '<span class="pgh-no">' + esc(o.no || '') + '</span>' +
      '<span class="pgh-sep"></span>' +
      '<span class="pgh-kicker">' + esc(o.kicker || '') + '</span>' +
      '<span class="pgh-gap"></span>' + stats +
      '</div>' +
      '<h1 class="pgh-title" aria-label="' + esc((o.cn || '') + ' ' + (o.en || '')) + '">' +
      (o.track ? '<span class="t-line track-title" style="font-size:' + cnSize + '">' +
        esc(o.cn) + '</span>' : splitLine(o.cn || '', '', cnSize)) +
      (o.en ? splitLine(o.en, 't-stroke', enSize) : '') +
      (o.artistLink ? '<a class="t-sub pgh-artist" href="' + esc(o.artistLink) + '">' + esc(o.sub) + ' ↗</a>' : o.sub ? '<span class="t-sub">' + esc(o.sub) + '</span>' : '') +
      (o.portrait ? '<img class="pgh-portrait" alt="" src="assets/home/' + esc(o.portrait) + '.webp">' : '') +
      '</h1>' +
      /* 可选封面（v5.3，歌曲详情用）：挂在 .pgh-title 之后、.pgh-bottom 之前，
         .pg-head-in 同时挂 .has-cover 切成两列网格（见 stage.css）。
         只有传了 cover 的页面才会变成两列，其余页头一个字都不动。 */
      (o.cover || '') +
      '<div class="pgh-bottom">' +
      anchorHtml +
      (o.lede ? '<p class="pgh-lede">' + o.lede + '</p>' : '') +
      (actions ? '<div class="pgh-actions">' + actions + '</div>' : '') +
      '</div></div></header>';
  };

  /* ── 指标条 ──────────────────────────────────────────────────────────
     每格可以带 href（跳到别的页面 / 筛选结果）或 jump（同页锚点）。
     整格是链接而不是只给数字加链接：24px 高的数字旁边还有标签与小注，
     只让数字可点会让一半人去点标签、然后以为「没反应」。 */
  P.kpi = function (items) {
    return '<div class="kpi">' + items.map(function (it) {
      var inner = '<span>' + esc(it.k) + '</span>' +
        '<b' + (it.count != null ? ' data-count="' + it.count + '"' : '') + '>' + esc(it.v) + '</b>' +
        (it.note ? '<i>' + esc(it.note) + '</i>' : '');
      if (it.href) return '<a href="' + esc(it.href) + '" title="' + esc(it.title || it.k) + '">' + inner + '</a>';
      if (it.jump) return '<a href="#" data-jump="' + esc(it.jump) + '" title="跳到' +
        esc(it.title || '对应区块') + '">' + inner + '</a>';
      return '<div>' + inner + '</div>';
    }).join('') + '</div>';
  };

  /* ── 巨型滚动带 ────────────────────────────────────────────────────── */
  P.band = function (items) {
    var row = items.map(function (t) {
      return '<span>' + esc(t) + '</span><i>✦</i>';
    }).join('');
    return '<div class="band" aria-hidden="true"><div class="band-track">' +
      '<div class="band-group">' + row + '</div>' +
      '<div class="band-group">' + row + '</div>' +
      '</div></div>';
  };

  /* ── 章节旗 ────────────────────────────────────────────────────────── */
  P.sec = function (no, en, cn, linkHtml) {
    return '<h2 class="sec-flag"><span class="flag-no">' + esc(no) + '</span>' +
      '<span class="flag-cn">' + esc(cn) + '</span>' +
      '<span class="flag-en">' + esc(en) + '</span>' +
      (linkHtml || '') + '</h2>';
  };

  /* ── 岁己注脚 ──────────────────────────────────────────────────────── */
  P.note = function (html) {
    return '<div class="sui-note"><i class="sui-bird" aria-hidden="true"></i><span>' + html + '</span></div>';
  };

  /* ── 歌曲数据表 ──────────────────────────────────────────────────────
     o: { id, caption, rank(默认 true), lang(默认 true), maxCount, sort }
     sort: 当前排序，落在某个 th 上时给它 aria-sort（表头指示线才是「当前」）。 */
  P.songTable = function (o) {
    o = o || {};
    var showRank = o.rank !== false;
    var showLang = o.lang !== false;
    var s = o.sort || '';

    function th(key, label, type, extra) {
      var cur = s === key + '-asc' ? 'ascending' : (s === key + '-desc' ? 'descending' : '');
      return '<th data-sort="' + key + '" data-type="' + type + '"' +
        (cur ? ' aria-sort="' + cur + '"' : '') +
        (extra || '') + '>' + label + '</th>';
    }

    return '<div class="tbl-wrap"><table class="tbl" id="' + esc(o.id || 'songTable') + '">' +
      (o.caption ? '<caption>' + esc(o.caption) + '</caption>' : '') +
      '<thead><tr>' +
      (showRank ? '<th class="col-idx" aria-label="热度排名">#</th>' : '') +
      th('name', '歌名', 'text', ' class="col-name"') +
      th('artist', '原唱', 'text', ' class="col-artist"') +
      (showLang ? th('lang', '语言', 'text', ' class="col-lang"') : '') +
      th('count', '演唱次数', 'num', ' class="col-count"') +
      th('last', '最近演唱', 'date', ' class="col-date"') +
      '<th class="col-act" aria-label="想听与播放"></th>' +
      '</tr></thead><tbody></tbody></table></div>';
  };

  /* 往表里填歌。**行节点按歌名缓存复用**：同一批歌只是顺序变了（排序 /
     翻页边界）时走 FLIP 补间，行会滑到新位置；搜索词变了就整批重建
     （高亮标记必须重算）。 */
  P.fillSongs = function (table, songs, o) {
    if (!table) return;
    o = o || {};
    var tbody = table.tBodies[0];
    if (!tbody) return;
    var query = o.query || '';
    var max = o.maxCount || (songs.length ? Math.max.apply(null, songs.map(function (s) { return s.count; })) : 1);

    if (tbody.__fxQuery !== query || tbody.__fxYear !== o.year) {
      tbody.__fxYear = o.year;
      tbody.__fxCache = null;
      tbody.__fxQuery = query;
    }

    var ranks = o.rank === false ? null : D.rankMap();

    function build(s) {
      var tr = document.createElement('tr');
      tr.dataset.song = s.name;
      /* 表还没揭示过 → 行先藏住，等整表进入视口再一起亮；
         表已经揭示过（搜索/翻页重画）→ 新行直接可见，不重放动画。 */
      if (!table.classList.contains('fx-in')) tr.classList.add('fx-rv');
      var rank = ranks ? ranks[s.name] : null;
      var bili = D.canPlay(s);
      /* 标签 / 原唱 / 语言都是「能去哪儿」的入口：
         标签 → 该标签的曲目、原唱 → 该原唱的全部歌、语言 → 该语种的曲目。
         以前它们是纯文本，用户只能自己猜。表格里这三种保留徽标形状
         （它们本来就长得像标签），悬停与焦点用与 .il 同一套颜色规则。 */
      var tags = s.tags && s.tags.length
        ? s.tags.map(function (t) {
            return '<a class="tag-tag" href="' + C.buildHash('songs', { tag: t }) +
              '" title="看所有「' + esc(t) + '」标签的歌">' + esc(t) + '</a>';
          }).join('')
        : '';
      var sub = [s.t ? '<span class="tr">' + D.highlight(s.t, query) + '</span>' : '', tags]
        .filter(Boolean).join('');
      if (o.year && bili) sub += '<span class="take-date">录播 ' + esc(D.defaultTake(s).live) + '</span>';
      var w = max > 0 ? (s.count / max).toFixed(3) : 0;

      var html = '';
      if (ranks) html += '<td class="c-idx col-idx">' + (rank <= 10 ? '<b>★</b>' : '') + rank + '</td>';
      html += '<td class="c-name col-name" data-last="' + esc(o.year ? '' : s.last || '—') + '">' +
        '<a href="' + C.buildHash('song', {}, encodeURIComponent(s.name)) + '">' +
        (table.id === 'songTable' && s.art ? '<img class="track-art" loading="lazy" alt="" width="40" height="40" src="' + esc(s.wall || s.art) + '">' : '') +
        '<span class="nm">' + D.highlight(s.name, query) + '</span></a>' +
        (sub ? '<span class="sub">' + sub + '</span>' : '') + '</td>';
      html += '<td class="col-artist">' + (s.artist
        ? '<a class="il" href="' + C.buildHash('songs', { artist: s.artist }) +
          '" title="看 ' + esc(s.artist) + ' 的全部歌曲">' + D.highlight(s.artist, query) + '</a>'
        : '—') + '</td>';
      if (o.lang !== false) html += '<td class="col-lang"><a class="lang-tag" data-lang="' +
        esc(s.lang) + '" href="' + C.buildHash('songs', { lang: s.lang }) +
        '" title="看全部' + esc(s.lang) + '歌曲">' + esc(s.lang) + '</a></td>';
      html += '<td class="c-count col-count" data-v="' + s.count + '">' +
        '<b class="num">' + s.count + '</b>' +
        '<span class="tbar"><i style="--w:' + w + '"></i></span></td>';
      /* 「最近演唱」是通往那一场演出的入口（v5.1）：
         整行点击进「这首歌」，这一格点击进「那场演出」—— 两个不同的目的地，
         所以日期必须是独立链接（单元格里只放 a，不再包整行的点击）。
         鼠标悬停仍由 [data-song-dates] 接管，列出全部演唱记录。 */
      html += '<td class="c-date col-date" data-v="' + esc(s.last || '') + '" data-song-dates="' + esc(s.name) + '">' +
        (s.last
          ? '<a class="il num" href="' + C.buildHash('live', {}, s.last) + '" title="看 ' +
            esc(s.last) + ' 那一场的歌单">' + esc(s.last) + '</a>'
          : '—') + '</td>';
      html += '<td class="c-act col-act">' +
        '<button type="button" class="row-wish' + (Me && Me.has(s.name) ? ' is-on' : '') + '" ' +
        'data-wish="' + esc(s.name) + '" aria-pressed="' + (Me && Me.has(s.name) ? 'true' : 'false') + '" ' +
        'aria-label="' + (Me && Me.has(s.name) ? '从想听清单移除 ' : '加入想听清单 ') + esc(s.name) + '">' +
        (Me && Me.has(s.name) ? '♥' : '♡') + '</button>' +
        '<button type="button" class="row-play' + (bili ? '' : ' is-search') + '" data-play="' + esc(s.name) + '" aria-label="' +
        (bili ? '播放 ' : 'B站搜索 ') + esc(s.name) + '">' + (bili ? '▶' : '↗') + '</button></td>';
      tr.innerHTML = html;
      return tr;
    }

    /* 记住这一批歌：点播放时把整批塞进队列，「下一首」才有东西可播 */
    tbody.__suiSongs = o.year ? songs.map(song => ({
      ...song, reviewYear:o.year, bili:D.clipsInYear(song, o.year)
    })) : songs;
    FX.fill(tbody, tbody.__suiSongs, function (s) { return s.name; }, build);

    /* 错峰序号：按当前页内顺序给，缓存复用的行也要刷新（翻页后位置变了） */
    var rows = tbody.rows;
    for (var i = 0; i < rows.length; i++) {
      rows[i].style.setProperty('--fx-i', Math.min(i, 24));
    }

    /* 事件只绑一次：表体节点会被反复复用，不设防会叠加监听器（点一次播两次） */
    if (!tbody.__suiBound) {
      tbody.__suiBound = true;
      tbody.addEventListener('click', function (e) {
        var play = e.target.closest('[data-play]');
        if (!play) {
          /* 整行可点：点标题、点空白、点原唱/次数格都进详情。
             行内的按钮与链接保持自己的行为（想听按钮由 palette.js 的
             document 级委托接管并已 stopPropagation，这里再兜一层）。 */
          if (e.target.closest('button, a, input, select, [data-wish]')) return;
          /* 正在拖选文字（复制歌名 / 原唱）时不算点击：数据站点里这很常见，
             一拖就跳页会让人没法复制。 */
          var sel = window.getSelection();
          if (sel && String(sel).length > 0) return;
          var tr = e.target.closest('tr[data-song]');
          if (!tr || !tr.dataset.song) return;
          e.preventDefault();
          C.go('song', {}, encodeURIComponent(tr.dataset.song));
          return;
        }
        e.preventDefault();
        var song = D.findSong(play.dataset.play);
        if (!song) return;
        var batch = tbody.__suiSongs || [];
        var at = batch.findIndex(item => item.name === song.name);
        if (at >= 0) song = batch[at];
        if (D.canPlay(song)) {
          if (Queue && batch.length > 1 && at >= 0 && Queue.set(batch, at)) return;
          C.openPlayer(song, song.bili.indexOf(D.defaultTake(song)));
        } else {
          C.openExternal('https://search.bilibili.com/all?keyword=' +
            encodeURIComponent('岁己SUI ' + song.name + ' 歌切'));
        }
      });
      tbody.addEventListener('mouseover', function (e) {
        var el = e.target.closest('[data-song-dates]');
        if (!el) return;
        var dates = D.dates()[el.dataset.songDates] || [];
        if (!dates.length) return;
        C.tip.show('<div class="tip-title">📅 ' + dates.length + ' 次演唱记录</div>' +
          dates.map(function (d, i) {
            var cls = 'tip-date';
            if (i === 0) cls += ' first';
            if (i === dates.length - 1) cls += ' last';
            return '<span class="' + cls + '">' + esc(d) + '</span>';
          }).join(''), e.clientX, e.clientY);
      });
      tbody.addEventListener('mouseout', function (e) {
        if (e.target.closest('[data-song-dates]')) C.tip.hide();
      });
    }
  };

  /* 表头点击 → 排序键。返回 { key, dir } 或 null（该列不参与排序）。 */
  P.sortKeyOf = function (th) {
    var k = th && th.dataset ? th.dataset.sort : '';
    if (!k) return null;
    var cur = th.getAttribute('aria-sort');
    var dir;
    if (cur === 'ascending') dir = 'desc';
    else if (cur === 'descending') dir = 'asc';
    else dir = (th.dataset.type === 'num' || th.dataset.type === 'date') ? 'desc' : 'asc';
    return { key: k, dir: dir, value: k + '-' + dir };
  };

  /* 渲染完页面后的统一收尾：数字滚动 + 表格揭示。
     注意**不**调 FX.tables —— 那是「纯客户端排序」版本（洞察页用）；
     歌曲表的排序必须与 URL / 导出 / 分页同源，由各视图自己接管表头。 */
  P.mount = function (container) {
    FX.countAll(container);
    FX.revealTables(container);
  };

  window.SUIStage = P;
})();
