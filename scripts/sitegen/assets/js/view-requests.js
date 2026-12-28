/* ═══════ 视图：点歌统计（v5 舞台版面）═══════
   2026-09 整合：原独立站点「点歌统计」(sui-song-stats) 的全部内容已并入本页，
   包括 月·季·年·总榜 / 最近 15 天 / 热门歌曲 / 观众喜好 / 跨月冠军 / 成就殿堂 /
   时间区间筛选 / 观众详情 / 歌曲详情 / 导出（CSV·JSON·XLSX·PNG）/ 搜索与彩蛋。

   v5 的改动：
     ① 整页换成「黑场页头 + 纸面档案表」，与首页 / 歌曲 / 洞察同一种语气；
     ② 四个榜单改成真 <table class="tbl">：表头粘顶、可点可键盘排序、
        次数列带内联条形、排序时行节点复用 + FLIP（行是**滑**到新位置的）；
     ③ 搜索 / 换周期 / 展开全部一律只重画表体（drawBoards），不整页重渲 ——
        输入框节点常驻，光标与 IME 都不会被打断；
     ④ 可点的东西全部换成真 <button>：观众名 / 歌名 / 🔥 / 成就卡，
        以前是 div + click，键盘用户根本够不到；
     ⑤ document 级监听改成模块级只绑一次（原来每次重渲都再绑一个且从不卸载）。

   业务规则（构建期已定，勿改）：
   - 占比：分母 = 完整榜单总点歌数，0.1% 粒度向下取整 + 最大余数法分配，总和严格 100%（截断视图不重新归一化）。
   - 🔥 = 连续点球场次 - 1（纯主播日透明，不跨月）。
   - 等级 Lv.1-5：1-10 / 11-30 / 31-60 / 61-100 / 100+。
   - 月度冠军 👑：只有「显著领先」才产生冠军，否则该月一个皇冠都不显示。
     三条须同时成立——① 唯一第一（并列则无人戴冠）；② 榜首 ≥ 2 次；
     ③ 显著领先：榜首 ≥ 2×次高，或领先次高 ≥ 2 次。
     故「2 次 vs 其余各 1 次」是冠军，「全员 1 次」「5 vs 4」「11 vs 11」都不是。
     判定统一在后端 month_champions()，前端（含最近 15 天）只读 R.champs，不再自行重算。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;

  /* 导出用的两个库与原子站一致：只在用户真正点击导出时才请求 CDN，
     避免为了一个多数访问用不到的功能拖慢首屏。 */
  var LIB_H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  var LIB_XLSX = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  var _libPromises = {};
  function loadLib(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (_libPromises[src]) return _libPromises[src];
    _libPromises[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () {
        window[globalName] ? resolve(window[globalName]) : reject(new Error(globalName + ' 加载异常'));
      };
      s.onerror = function () { delete _libPromises[src]; reject(new Error(globalName + ' 加载失败，请检查网络后重试')); };
      document.head.appendChild(s);
    });
    return _libPromises[src];
  }

  var _celebrated = false;      // 成就彩蛋每会话只放一次

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ─────────────── 派生数据：模块级惰性缓存 ───────────────
     这一页每次交互（搜索 / 换周期 / 展开）都要重画表体，
     派生量若跟着重算，913 条 raw 每敲一个字就全量扫一遍。
     数据是构建期定死的，缓存一次即可。 */
  var __c = {};
  function cached(key, fn) {
    if (!__c[key]) __c[key] = fn();
    return __c[key];
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function ymd(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function agoLabel(d) {
    var days = Math.floor((D.today - new Date(d + 'T00:00:00')) / 86400000);
    return days <= 0 ? '今天' : days === 1 ? '昨天' : days + ' 天前';
  }

  /* 章节导航轨：与首页 / 内页同一套件 */
  var CHAPTERS = [
    { id: 'req-board', no: '01', cn: '本期榜单' },
    { id: 'req-songs', no: '02', cn: '热门歌曲' },
    { id: 'req-recent', no: '03', cn: '最近 15 天' },
    { id: 'req-streaks', no: '04', cn: '连续点歌' },
    { id: 'req-prefs', no: '05', cn: '观众喜好' },
    { id: 'req-move', no: '06', cn: '观众动态' },
    { id: 'req-champs', no: '07', cn: '跨月冠军' },
    { id: 'req-trend', no: '08', cn: '点歌趋势' },
    { id: 'req-ach', no: '09', cn: '成就殿堂' }
  ];

  var KINDS = [['month', '月榜'], ['quarter', '季榜'], ['year', '年榜'], ['total', '总榜']];
  var LIMIT = 20;

  /* ═════════════════════════ 主渲染 ═════════════════════════ */
  function render(params, container) {
    var R = D.requests();
    var boardMap = { month: R.boards.monthly, quarter: R.boards.quarterly, year: R.boards.yearly };

    var state = {
      kind: params.kind || 'month',            // month | quarter | year | total
      period: params.m || '',                  // 2025-03 / 2025-Q1 / 2025
      q: (params.q || '').trim(),
      boardLimit: LIMIT,
      songLimit: LIMIT
    };
    var periods = state.kind === 'total' ? null : Object.keys(boardMap[state.kind]).sort();
    var defaultPeriod = periods ? periods[periods.length - 1] : '';
    state.period = state.period && periods && periods.indexOf(state.period) !== -1
      ? state.period : defaultPeriod;

    /* ctx 与 state 是同一个对象：弹层 / 导出在事件里现读，
       就地重画（换周期）后读到的才是新值。 */
    var ctx = state;

    function boardAll() {
      return state.kind === 'total' ? R.boards.total : (boardMap[state.kind][state.period] || []);
    }
    function title() {
      return state.kind === 'total' ? '总点歌榜' :
        state.kind === 'month' ? '月度点歌榜 · ' + D.fmtMonth(state.period) :
        state.kind === 'quarter' ? '季度点歌榜 · ' + state.period :
        state.kind === 'year' ? '年度点歌榜 · ' + state.period : '';
    }

    container.innerHTML =
      P.head({
        recordArt: 'letter',
        no: 'ARCHIVE 07 / 08',
        kicker: 'REQUESTS',
        cn: '点歌统计',
        en: 'REQUESTS',
        sub: '每一次被点到，小岁都记着',
        stats: [
          { v: D.fmtInt(R.meta.audiences), k: '位观众' },
          { v: D.fmtInt(R.meta.songs), k: '首被点' },
          { v: D.fmtInt(R.meta.liveDays), k: '天直播' }
        ],
        anchor: {
          v: D.fmtInt(R.meta.total), count: R.meta.total, unit: '次点歌',
          sub: R.meta.start.slice(0, 7).replace('-', '.') + ' — ' + R.meta.end.slice(0, 7).replace('-', '.')
        },
        lede: '选择榜期，查看观众点歌次数。<br>点击昵称，查看这位观众点过的歌。',
        actions: [{ label: '自选日期统计', id: 'reqRange' }]
      }) +

      FX.railHtml(CHAPTERS) +

      '<div class="pg-main">' +
      '<nav class="req-shortcuts" aria-label="点歌栏目">' +
      '<a data-jump="board" href="#/requests?at=board">本期榜单 ↓</a>' +
      '<a data-jump="popular" href="#/requests?at=popular">热门歌曲 ↓</a>' +
      '<a data-jump="recent" href="#/requests?at=recent">最近点歌 ↓</a></nav>' +
      '<section class="pg-sec" id="req-board" data-anchor="board">' +
      P.sec('01', 'BOARD', '本期榜单') +
      /* 工具行常驻：搜索 / 榜单切换 / 周期 / 导出。搜索只重画表体，不动这一行。 */
      '<div class="tbl-tools req-tools">' +
      '<div class="search req-search-wrap">' +
      '<input id="reqSearch" type="search" placeholder="搜索观众 / 歌曲 / 日期…" value="' + esc(state.q) +
      '" aria-label="搜索观众、歌曲或日期">' +
      '<div class="req-search-pop" id="reqSearchPop" hidden></div>' +
      '</div>' +
      '<div class="seg" id="reqSeg" role="group" aria-label="榜单类型">' +
      KINDS.map(function (s) {
        return '<button type="button" data-kind="' + s[0] + '"' +
          (state.kind === s[0] ? ' class="active" aria-pressed="true"' : ' aria-pressed="false"') + '>' + s[1] + '</button>';
      }).join('') + '</div>' +
      (periods ? '<select class="select" id="reqPeriod" aria-label="周期">' +
        periods.slice().reverse().map(function (p) {
          var label = state.kind === 'month' ? D.fmtMonth(p) : p;
          return '<option value="' + p + '"' + (p === state.period ? ' selected' : '') + '>' + label + '</option>';
        }).join('') + '</select>' : '') +
      '<span class="tbl-meta" id="reqMeta"></span>' +
      '<div class="req-export-wrap"><button type="button" class="btn btn-ghost btn-sm" id="reqExport" aria-haspopup="true">导出 ▾</button>' +
      '<div class="req-menu" id="reqExportMenu" hidden></div></div>' +
      '</div>' +

      '<div class="req-board-head"><h3>' + esc(title()) + '</h3>' +
      '<span class="req-board-champs" id="boardChamps"></span></div>' +
      boardTableHtml() +
      '</section>' +

      /* ② 热门歌曲 + 共现 */
      '<section class="pg-sec" id="req-songs" data-anchor="popular">' +
      P.sec('02', 'TOP SONGS', '热门歌曲榜') +
      songTableHtml() +
      '</section>' +

      /* ③ 最近 15 天 */
      '<section class="pg-sec" id="req-recent" data-anchor="recent">' +
      P.sec('03', 'RECENT', '最近 15 天点歌') +
      '<p class="sec-note" id="recentNote"></p>' +
      recentTableHtml() +
      '</section>' +

      requestDigest(R) +
      coocBlock(R) +
      /* ④ 连续点歌 + 点歌之王 */
      '<section class="pg-sec" id="req-streaks">' +
      P.sec('04', 'STREAKS', '本月连续点歌') +
      '<div class="req-cols">' +
      '<div>' + streakBlockHtml(R, state) + '</div>' +
      '<div>' + kingCardHtml(R) + '</div>' +
      '</div>' +
      '</section>' +

      /* ⑤ 观众喜好 */
      '<section class="pg-sec" id="req-prefs">' +
      P.sec('05', 'PREFERENCES', '观众喜好') +
      '<p class="sec-note">TOP 12 观众常点的歌</p>' +
      prefBlock(R) +
      '</section>' +

      /* ⑥ 观众动态 */
      '<section class="pg-sec" id="req-move">' +
      P.sec('06', 'MOVEMENT', '观众动态') +
      movementBlock(R) +
      '</section>' +

      /* ⑦ 跨月冠军 */
      '<section class="pg-sec" id="req-champs">' +
      P.sec('07', 'CHAMPIONS', '跨月冠军') +
      '<p class="sec-note">连续数月蝉联月度榜首</p>' +
      champTableHtml(R) +
      '</section>' +

      /* ⑧ 趋势 */
      '<section class="pg-sec" id="req-trend">' +
      P.sec('08', 'TREND', '点歌趋势') +
      '<p class="sec-note">每月点歌次数</p>' +
      trendBlock(R) +
      '</section>' +

      /* ⑨ 成就殿堂 */
      '<section class="pg-sec" id="req-ach">' +
      P.sec('09', 'ACHIEVEMENTS', '成就殿堂') +
      achBlock(R) +
      '</section>' +
      '</div>';

    FX.rail(container, CHAPTERS);
    bind(container, state, R, ctx, boardAll, title);
    drawBoards(container, state, R, boardAll, title);
    paintChamps(container, state, R);

    FX.countAll(container);
    FX.revealTables(container);
    FX.reveal(container, '.req-pref-card, .req-ach, .req-king, .req-cooc-item, .hbar');
    celebrateOnView(container);

    /* 深链（v5.1）：?aud=<观众> / ?song=<歌名>
       从歌曲详情的「点歌人」、演出日档案等地方跳进来，落地就应该直接打开
       那位观众 / 那首歌的档案，而不是把人扔在九章节长页面的顶部、让 TA 自己找。
       打开后把参数从地址栏清掉：不清的话，关掉弹层刷新一次又会弹回来，
       用户会以为这个弹层关不掉；而分享出去的原始链接仍然带着参数，照样能直达。 */
    var deep = params.aud || params.song;
    if (deep) {
      window.setTimeout(function () {
        if (params.aud) openAudience(params.aud, ctx);
        else openSong(params.song);
        /* 只摘掉 aud / song，其余参数（榜单类型、周期、搜索词）原样保留 ——
           用户从别的页带过来的 kind=year 不该被这次清理顺手改掉。
           replaceQuiet 只改地址栏与路由状态，不重画页面 —— 弹层里点「相近观众」
           再打开下一个，不会被这次清理打断。 */
        var keep = {};
        Object.keys(params).forEach(function (k) {
          if (k !== 'aud' && k !== 'song') keep[k] = params[k];
        });
        C.replaceQuiet('requests', keep);
      }, 280);
    }
  }

  /* ═════════════════════════ 表格骨架 ═════════════════════════ */
  function th(key, label, type, cls) {
    return '<th' + (key ? ' data-sort="' + key + '" data-type="' + type + '"' : '') +
      (cls ? ' class="' + cls + '"' : '') + '>' + label + '</th>';
  }

  function boardTableHtml() {
    return '<div class="tbl-wrap"><table class="tbl" id="boardTable">' +
      '<caption class="sr-only">观众点歌排行</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="名次">#</th>' +
      th('name', '观众', 'text', 'col-name') +
      th('count', '点歌次数', 'num', 'col-count') +
      th('pct', '占比', 'num', 'col-opt') +
      th('last', '最近点歌', 'date', 'col-date') +
      '</tr></thead><tbody id="boardBody"></tbody></table></div>' +
      '<button type="button" class="req-expand" id="boardExpand"></button>';
  }

  function songTableHtml() {
    return '<div class="tbl-wrap"><table class="tbl" id="songTable">' +
      '<caption>TOP SONGS · 被点次数排行</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="名次">#</th>' +
      th('name', '歌曲', 'text', 'col-name') +
      th('count', '被点次数', 'num', 'col-count') +
      th('pct', '占比', 'num', 'col-opt') +
      '</tr></thead><tbody id="songBody"></tbody></table></div>' +
      '<button type="button" class="req-expand" id="songExpand"></button>';
  }

  function recentTableHtml() {
    return '<div class="tbl-wrap"><table class="tbl" id="recentTable" aria-label="近期点歌观众">' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="名次">#</th>' +
      th('name', '观众', 'text', 'col-name') +
      th('count', '点歌次数', 'num', 'col-count') +
      th('last', '最后点歌', 'date', 'col-date') +
      '</tr></thead><tbody id="recentBody"></tbody></table></div>';
  }

  function champTableHtml(R) {
    var rows = R.champStreaks || [];
    if (!rows.length) return '<div class="empty"><p class="mono">暂无连续夺冠记录</p></div>';
    return '<div class="tbl-wrap"><table class="tbl" id="champTable">' +
      '<caption>CHAMPIONS · 连续数月登顶</caption>' +
      '<thead><tr>' +
      '<th class="col-idx" aria-label="名次">#</th>' +
      th('name', '观众', 'text', 'col-name') +
      th('len', '连续月数', 'num', 'col-count') +
      '<th class="col-date">起止</th>' +
      '</tr></thead><tbody>' +
      rows.map(function (s) {
        return '<tr class="fx-rv" data-aud="' + esc(s.n) + '">' +
          '<td class="c-idx col-idx"></td>' +
          '<td class="c-name col-name"><button type="button" class="nm-btn" data-aud="' + esc(s.n) + '">' +
          esc(s.n) + '</button></td>' +
          '<td class="c-count col-count" data-v="' + s.len + '"><b class="num">' + s.len + '</b>' +
          '<span class="tbar"><i style="--w:' + (s.len / rows[0].len).toFixed(3) + '"></i></span></td>' +
          '<td class="c-date col-date">' + cdateHtml(s.months[0]) + ' — ' + cdateHtml(s.months[s.months.length - 1]) + '</td>' +
          '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  /* ═════════════════════════ 表格填充（只重画表体） ═════════════════════════ */
  function sortBy(list, key, dir, lastDates) {
    var m = /^(name|count|pct|last|len)-(asc|desc)$/.exec(key || '');
    var col = m ? m[1] : 'count';
    var sign = (m && m[2] === 'asc') ? 1 : -1;
    var get = {
      name: function (r) { return r.n; },
      count: function (r) { return r.c; },
      pct: function (r) { return r.pct; },
      /* 榜单行来自 reqstats._board()，只有 {n,c,pct,level}；
         最近点歌日另存在 R.lastDates[n]（渲染该列时也是读它）。
         少了这一层回退，点「最近点歌」表头会得到全空串 → 退化为按名字排序。 */
      last: function (r) { return r.d || r.last || (lastDates && lastDates[r.n]) || ''; },
      len: function (r) { return r.len; }
    }[col];
    list.sort(function (a, b) {
      var x = get(a), y = get(b);
      var c = (typeof x === 'number' && typeof y === 'number')
        ? (x - y)
        : String(x).localeCompare(String(y), 'zh-Hans-CN');
      /* 次级键永远是名字，保证同值不随机跳 */
      return c * sign || String(a.n).localeCompare(String(b.n), 'zh-Hans-CN');
    });
    return list;
  }

  /* 名次列跟着当前顺序走：行节点被复用时序号不能停在旧位置 */
  function renumber(tbody) {
    var rows = tbody.rows;
    for (var i = 0; i < rows.length; i++) {
      var cell = rows[i].cells[0];
      if (cell) cell.innerHTML = (i < 10 ? '<b>★</b>' : '') + pad2(i + 1);
      rows[i].style.setProperty('--fx-i', Math.min(i, 24));
    }
  }

  /* 日期单元格：窄屏放不下 10 位的 YYYY-MM-DD（390px 下超出容器 15px，被裁成
     「2026-11」），所以拆成两份 —— 宽屏显示完整日期，窄屏只显示 MM.DD，
     与页头 / 洞察页的日期写法一致。排序读的是 data-v，不受影响。 */
  function cdateHtml(v) {
    if (!v) return '—';
    var short = v.length === 10 ? v.slice(5).replace('-', '.') : v;
    return '<span class="d-full">' + esc(v) + '</span><span class="d-short">' + esc(short) + '</span>';
  }

  function lvlHtml(R, name) {
    var n = (R.levels && R.levels[name]) || 0;
    return n ? '<span class="lvl" data-l="' + n + '">Lv.' + n + '</span>' : '';
  }

  function fireHtml(s) {
    if (!s) return '';
    return '<button type="button" class="fire-btn" data-streak="' + esc(JSON.stringify(s)) +
      '" aria-label="连续 ' + s.len + ' 场点歌，点击查看链条">' + '🔥'.repeat(s.fires) + '</button>';
  }

  function songLink(name) {
    return D.findSong(name) ? '<a class="il nm" href="' + C.buildHash('song', {}, encodeURIComponent(name)) +
      '">' + esc(name) + '</a>' : esc(name);
  }

  function drawBoards(container, state, R, boardAll, title) {
    var stat = { board: 0, boardAll: 0, song: 0, songAll: 0 };

    /* —— 本期榜单 —— */
    var boardTbody = container.querySelector('#boardBody');
    var boardTable = container.querySelector('#boardTable');
    if (boardTbody) {
      var champs = state.kind === 'month' ? (R.champs[state.period] || []) : [];
      var streaks = state.kind === 'month' ? (R.streaks[state.period] || []) : [];
      var streakByAud = {};
      streaks.forEach(function (s) { streakByAud[s.n] = s; });
      var all = boardAll();
      var maxC = all.reduce(function (m, r) { return Math.max(m, r.c); }, 1);
      var kw = state.q.toLowerCase();
      var list = kw ? all.filter(function (r) { return r.n.toLowerCase().indexOf(kw) !== -1; }) : all.slice();
      sortBy(list, boardTable.__suiSort || 'count-desc', '', R.lastDates);
      var shown = list.slice(0, state.boardLimit);

      FX.fill(boardTbody, shown, function (r) { return r.n; }, function (r) {
        var tr = document.createElement('tr');
        tr.dataset.aud = r.n;
        if (!boardTable.classList.contains('fx-in')) tr.classList.add('fx-rv');
        var isChamp = champs.indexOf(r.n) !== -1;
        tr.innerHTML =
          '<td class="c-idx col-idx"></td>' +
          '<td class="c-name col-name">' +
          '<button type="button" class="nm-btn" data-aud="' + esc(r.n) + '">' + esc(r.n) + '</button>' +
          /* 徽章跟名字同一行。原来放在 .sub 里（display:block），Lv 徽章会被挤到
             第二行，一行字撑成两行高，整张表跟着松垮。 */
          '<span class="nm-meta">' + lvlHtml(R, r.n) +
          (isChamp ? '<span class="crown" title="本期点歌冠军">👑</span>' : '') +
          fireHtml(streakByAud[r.n]) + '</span></td>' +
          '<td class="c-count col-count" data-v="' + r.c + '"><b class="num">' + r.c + '</b>' +
          '<span class="tbar"><i style="--w:' + (r.c / maxC).toFixed(3) + '"></i></span></td>' +
          '<td class="col-opt" data-v="' + r.pct + '">' + D.fmtPct(r.pct) + '</td>' +
          '<td class="c-date col-date" data-v="' + esc(R.lastDates[r.n] || '') + '">' +
          cdateHtml(R.lastDates[r.n]) + '</td>';
        return tr;
      });
      renumber(boardTbody);

      var exp = container.querySelector('#boardExpand');
      if (exp) {
        if (list.length <= LIMIT) { exp.hidden = true; }
        else {
          exp.hidden = false;
          exp.textContent = state.boardLimit >= list.length
            ? '收起 ▲' : '展开全部（共 ' + list.length + ' 位）▼';
        }
      }
      stat.board = shown.length;
      stat.boardAll = list.length;
    }

    /* —— 热门歌曲 —— */
    var songTbody = container.querySelector('#songBody');
    var songTable = container.querySelector('#songTable');
    if (songTbody) {
      var songAll = R.boards.song;
      var maxS = songAll.reduce(function (m, r) { return Math.max(m, r.c); }, 1);
      var kw2 = state.q.toLowerCase();
      var slist = kw2 ? songAll.filter(function (r) { return r.n.toLowerCase().indexOf(kw2) !== -1; }) : songAll.slice();
      sortBy(slist, songTable.__suiSort || 'count-desc', '');
      var sshown = slist.slice(0, state.songLimit);

      FX.fill(songTbody, sshown, function (r) { return r.n; }, function (r) {
        var tr = document.createElement('tr');
        tr.dataset.song = r.n;
        if (!songTable.classList.contains('fx-in')) tr.classList.add('fx-rv');
        tr.innerHTML =
          '<td class="c-idx col-idx"></td>' +
          '<td class="c-name col-name">' + songLink(r.n) +
          '<button type="button" class="req-record nm-btn" data-song="' + esc(r.n) + '">点歌记录</button></td>' +
          '<td class="c-count col-count" data-v="' + r.c + '"><b class="num">' + r.c + '</b>' +
          '<span class="tbar"><i style="--w:' + (r.c / maxS).toFixed(3) + '"></i></span></td>' +
          '<td class="col-opt" data-v="' + r.pct + '">' + D.fmtPct(r.pct) + '</td>';
        return tr;
      });
      renumber(songTbody);

      var sexp = container.querySelector('#songExpand');
      if (sexp) {
        if (slist.length <= LIMIT) { sexp.hidden = true; }
        else {
          sexp.hidden = false;
          sexp.textContent = state.songLimit >= slist.length
            ? '收起 ▲' : '展开全部（共 ' + slist.length + ' 首）▼';
        }
      }
      stat.song = sshown.length;
      stat.songAll = slist.length;
    }

    /* 统计行必须等两张表都填完再算 —— 原来写在榜单分支里，读到的歌曲榜永远是 0 首 */
    var meta = container.querySelector('#reqMeta');
    if (meta) {
      meta.textContent = '榜单 ' + stat.board + ' / ' + stat.boardAll + ' 位 · 歌曲榜 ' +
        stat.song + ' / ' + stat.songAll + ' 首';
    }

    /* —— 最近 15 天（静态数据，只在首次渲染填一次） —— */
    var recentTbody = container.querySelector('#recentBody');
    if (recentTbody && !recentTbody.__suiFilled) {
      recentTbody.__suiFilled = true;
      var recent = recentList(R);
      var maxR = recent.reduce(function (m, r) { return Math.max(m, r.count); }, 1);
      var thisMonth = D.thisMonth();
      var champSet = {};
      (R.champs[thisMonth] || []).forEach(function (n) { champSet[n] = true; });
      var streakByAud2 = {};
      (R.streaks[thisMonth] || []).forEach(function (s) { streakByAud2[s.n] = s; });

      FX.fill(recentTbody, recent, function (r) { return r.n; }, function (r) {
        var tr = document.createElement('tr');
        tr.dataset.aud = r.n;
        tr.classList.add('fx-rv');
        tr.innerHTML =
          '<td class="c-idx col-idx"></td>' +
          '<td class="c-name col-name">' +
          '<button type="button" class="nm-btn" data-aud="' + esc(r.n) + '">' + esc(r.n) + '</button>' +
          '<span class="nm-meta">' + lvlHtml(R, r.n) +
          (champSet[r.n] ? '<span class="crown" title="' + thisMonth + ' 当月点歌冠军">👑</span>' : '') +
          fireHtml(streakByAud2[r.n]) + '</span></td>' +
          '<td class="c-count col-count" data-v="' + r.count + '"><b class="num">' + r.count + '</b>' +
          '<span class="tbar"><i style="--w:' + (r.count / maxR).toFixed(3) + '"></i></span></td>' +
          '<td class="c-date col-date" data-v="' + esc(r.last) + '">' + cdateHtml(r.last) + '</td>';
        return tr;
      });
      renumber(recentTbody);
      var note = container.querySelector('#recentNote');
      if (note) note.textContent = '共 ' + recent.length + ' 位观众';
    }
  }

  function paintChamps(container, state, R) {
    var box = container.querySelector('#boardChamps');
    if (!box) return;
    var champs = state.kind === 'month' ? (R.champs[state.period] || []) : [];
    box.innerHTML = champs.length
      ? '<span class="crown">👑</span> ' + champs.map(function (n) {
        return '<button type="button" class="nm-btn" data-aud="' + esc(n) + '">' + esc(n) + '</button>';
      }).join('、')
      : '';
  }

  /* ③ 最近 15 天（窗口终点 = 今天，与「X 天前」同一基准）。结果缓存。 */
  function recentList(R) {
    return cached('recent15', function () {
      var raw = R.raw || [];
      if (!raw.length) return [];
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      var start = new Date(today.getTime());
      start.setDate(start.getDate() - 14);            // 含今天共 15 天
      var startStr = ymd(start), endStr = ymd(today);
      var win = {};
      raw.forEach(function (r) {
        if (r.d >= startStr && r.d <= endStr) {
          if (!win[r.a]) win[r.a] = { count: 0, last: r.d };
          win[r.a].count++;
          if (r.d > win[r.a].last) win[r.a].last = r.d;
        }
      });
      return Object.keys(win).map(function (n) {
        return { n: n, count: win[n].count, last: win[n].last };
      }).sort(function (a, b) {
        if (a.last !== b.last) return a.last < b.last ? 1 : -1;
        return b.count - a.count || String(a.n).localeCompare(String(b.n), 'zh-Hans-CN');
      });
    });
  }

  /* ═════════════════════════ 各静态区块 ═════════════════════════ */

  /* 点歌速览独立于本期榜单，使用全站累计数据。 */
  function briefCards(R) {
    var cards = [];
    /* 点歌之王 = 总榜前三。直接取「总榜」（boards.total）的头部，与页内「总榜」
       切换用的是同一份数据、同一套排序（次数降序 → 昵称），所以不存在两套口径。 */
    var top3 = (R.boards.total || []).slice(0, 3);
    if (!top3.length && R.king && R.king.n) top3 = [{ n: R.king.n, c: R.king.c }];
    if (top3.length) {
      cards.push({
        label: '总榜前三',
        body: top3.map(function (r, i) {
          /* 名次写法与榜单一致（mono 两位补零）。皇冠挂行尾：只有冠军行有皇冠、
             其余行零占位，三行左边缘天然对齐。 */
          return '<span class="rb-item' + (i === 0 ? ' is-1' : '') + '">' +
            '<span class="rb-rk" title="累计点歌第 ' + (i + 1) + ' 名">' + pad2(i + 1) + '</span>' +
            '<b><a class="il" href="' + C.buildHash('requests', { aud: r.n }) + '">' + esc(r.n) + '</a></b>' +
            '<span class="rb-num">' + r.c + '</span>' +
            '<span class="rb-sub">次</span>' +
            (i === 0 ? '<span class="rb-crown rb-crown-end" aria-hidden="true" title="点歌之王">👑</span>' : '') +
            '</span>';
        }).join('')
      });
    }

    var countByAud = {};
    (R.boards.total || []).forEach(function (r) { countByAud[r.n] = r.c; });
    var recent = Object.keys(R.lastDates || {})
      .map(function (n) { return { n: n, d: R.lastDates[n], c: countByAud[n] || 0 }; })
      .sort(function (a, b) {
        if (a.d !== b.d) return a.d < b.d ? 1 : -1;
        return b.c - a.c || String(a.n).localeCompare(String(b.n), 'zh-Hans-CN');
      })
      .slice(0, 3);
    if (recent.length) {
      cards.push({
        label: '最近点歌',
        body: recent.map(function (r) {
          return '<span class="rb-item"><b><a class="il" href="' +
            C.buildHash('requests', { aud: r.n }) + '">' + esc(r.n) + '</a></b>' +
            '<span class="rb-sub">' + esc(agoLabel(r.d)) + '</span></span>';
        }).join('')
      });
    }

    cards.push({
      label: '常点歌曲',
      body: R.boards.song.slice(0, 3).map(function (s) {
        return '<span class="rb-item"><b><a class="il" href="' +
          C.buildHash('song', {}, encodeURIComponent(s.n)) + '">' + esc(s.n) + '</a></b>' +
          '<span class="rb-num">' + s.c + '</span><span class="rb-sub">次</span></span>';
      }).join('')
    });

    var streaks = (R.streaks && R.streaks[D.thisMonth()]) || [];
    if (streaks.length) {
      cards.push({
        label: '本月连续',
        body: streaks.slice(0, 3).map(function (s) {
          return '<span class="rb-item"><b>' + esc(s.n) + '</b>' +
            '<span class="rb-fire" title="连续 ' + s.len + ' 场点歌">' + '🔥'.repeat(s.fires) + '</span></span>';
        }).join('')
      });
    }
    return cards;
  }

  function requestDigest(R) {
    var cards = briefCards(R);
    if (!cards.length) return '';
    return '<aside class="req-digest"><h3>点歌速览</h3><div class="req-brief">' +
      cards.map(function (c) {
        return '<div class="req-brief-card"><h4 class="req-brief-head">' + c.label + '</h4>' +
          '<div class="req-brief-body">' + c.body + '</div></div>';
      }).join('') + '</div></aside>';
  }

  function coocBlock(R) {
    var edges = (R.network && R.network.edges || []).slice(0, 8);
    if (!edges.length) return '';
    return '<div class="req-sub"><h3 class="req-sub-kicker">常被一起点</h3>' +
      '<div class="req-cooc">' + edges.map(function (e) {
        return '<span class="req-cooc-item">' +
          '<b><a class="il" href="' + C.buildHash('song', {}, encodeURIComponent(e.a)) + '">' + esc(e.a) + '</a></b>' +
          '<i>×</i>' +
          '<b><a class="il" href="' + C.buildHash('song', {}, encodeURIComponent(e.b)) + '">' + esc(e.b) + '</a></b>' +
          '<em>' + e.w + '</em></span>';
      }).join('') + '</div>' +
      '<p class="sec-note">同一批观众共同点过的歌曲组合（数字 = 共同点过这两首歌的观众数）</p></div>';
  }

  /* ④ 本月连续点歌 */
  function streakBlockHtml(R, state) {
    var streaks = state.kind === 'month' ? (R.streaks[state.period] || []) : (R.streaks[D.thisMonth()] || []);
    if (!streaks.length) return '<div class="empty"><p class="mono">本月暂无连续点歌记录</p></div>';
    return '<div class="fire-list">' + streaks.map(function (s) {
      return '<div class="fire-item">' + fireHtml(s) +
        '<button type="button" class="nm-btn" data-aud="' + esc(s.n) + '">' + esc(s.n) + '</button>' +
        '<span class="chain-dates">' + s.chain.join(' → ') + '</span></div>';
    }).join('') + '</div>';
  }

  function kingCardHtml(R) {
    var k = R.king || { n: '', c: 0 };
    return '<div class="req-king">' +
      '<div class="req-king-kicker"><span class="crown">👑</span> 点歌之王</div>' +
      '<div class="req-king-name">' + esc(k.n) + '</div>' +
      '<div class="req-king-num"><b class="num">' + k.c + '</b><span>次点歌</span></div>' +
      '<img class="req-king-chibi" src="assets/sui-chibi.webp" alt="" loading="lazy">' +
      '</div>';
  }

  /* ⑤ 观众喜好：Top12 观众 × 常点歌曲 */
  function prefBlock(R) {
    var tops = R.boards.total.slice(0, 12);
    var prefs = R.prefs || {};
    var html = tops.map(function (a) {
      var songs = prefs[a.n] || [];
      if (!songs.length) return '';
      return '<div class="req-pref-card">' +
        '<div class="req-pref-name"><button type="button" class="nm-btn" data-aud="' + esc(a.n) + '">' +
        esc(a.n) + '</button><span class="req-pref-count mono">' + a.c + ' 次</span></div>' +
        '<div class="req-pref-songs">' + songs.slice(0, 5).map(function (s) {
          return '<span class="req-pref-song">' + songLink(s.n) + '<em>' + s.c + '</em></span>';
        }).join('') + '</div></div>';
    }).filter(Boolean).join('');
    return '<div class="req-pref-grid">' + html + '</div>';
  }

  /* ⑥ 观众动态：新朋友 / 老朋友回归 */
  function movementBlock(R) {
    var news = R.newcomers || [], backs = R.returners || [];
    if (!news.length && !backs.length) return '<div class="empty"><p class="mono">暂无动态</p></div>';
    var row = function (n, meta) {
      var name = n.n || n.aud;
      return '<div class="req-move-row">' +
        '<button type="button" class="nm-btn" data-aud="' + esc(name) + '">' + esc(name) + '</button>' +
        '<span class="req-move-meta mono">' + meta + '</span></div>';
    };
    return '<div class="req-cols">' +
      '<div><h3 class="req-sub-kicker">新朋友<small>近 90 天首次点歌</small></h3>' +
      (news.length ? news.slice(0, 6).map(function (n) {
        return row(n, esc(n.first) + ' · ' + n.count + ' 次');
      }).join('') : '<p class="sec-note">暂无</p>') + '</div>' +
      '<div><h3 class="req-sub-kicker">老朋友回归<small>间隔 180 天以上</small></h3>' +
      (backs.length ? backs.slice(0, 6).map(function (n) {
        return row(n, esc(n.from) + ' → ' + esc(n.to) + ' · ' + n.gap + ' 天');
      }).join('') : '<p class="sec-note">暂无</p>') + '</div>' +
      '</div>';
  }

  /* ⑧ 趋势 */
  function trendBlock(R) {
    var months = Object.keys(R.trends).sort();
    var max = Math.max.apply(null, months.map(function (m) { return R.trends[m]; })) || 1;
    return '<div class="hbar-list">' + months.map(function (m, i) {
      return '<div class="hbar" style="--fx-i:' + Math.min(i, 30) + '">' +
        '<span class="hlabel mono">' + m + '</span>' +
        '<div class="htrack"><div class="hfill" style="--w:' + (R.trends[m] / max).toFixed(4) + '"></div></div>' +
        '<span class="hnum">' + R.trends[m] + '</span></div>';
    }).join('') + '</div>';
  }

  /* ⑨ 成就殿堂 */
  function achBlock(R) {
    var ach = R.achievements || [];
    if (!ach.length) return '<div class="empty"><p class="mono">暂无成就</p></div>';
    return '<div class="req-ach-grid">' + ach.map(function (a) {
      return '<div class="req-ach"' + (a.audience
        ? ' data-aud="' + esc(a.audience) + '" role="button" tabindex="0"' : '') + '>' +
        '<div class="req-ach-emoji">' + a.emoji + '</div>' +
        '<div class="req-ach-name">' + esc(a.name) + '</div>' +
        '<div class="req-ach-desc">' + esc(a.desc) + '</div></div>';
    }).join('') + '</div>';
  }

  /* ═════════════════════════ 事件 ═════════════════════════ */
  function bind(container, state, R, ctx, boardAll, title) {
    var input = container.querySelector('#reqSearch');
    var pop = container.querySelector('#reqSearchPop');
    var expBtn = container.querySelector('#reqExport');
    var expMenu = container.querySelector('#reqExportMenu');

    /* 榜单类型：走路由（有转场 + 历史记录，URL 语义变化大） */
    container.querySelectorAll('#reqSeg button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        C.go('requests', { kind: btn.dataset.kind, q: state.q, at: 'board' });
      });
    });

    /* 周期：就地重画，不走路由 —— 换月份是最高频操作，不该付 170ms 退场 */
    var periodSel = container.querySelector('#reqPeriod');
    if (periodSel) {
      periodSel.addEventListener('change', function () {
        state.period = periodSel.value;
        C.replaceQuiet('requests', { kind: state.kind, m: state.period, q: state.q });
        container.querySelector('.req-board-head h3').textContent = title();
        drawBoards(container, state, R, boardAll, title);
        paintChamps(container, state, R);
        FX.revealTables(container);
      });
    }

    /* 搜索：只重画表体，输入框节点不动（光标 / IME 都不会被打断） */
    var commitSearch = C.debounce(function () {
      if (!input.isConnected) return;
      var v = input.value.trim();
      if (v === state.q) return;
      state.q = v;
      C.replaceQuiet('requests', { kind: state.kind, m: state.period, q: v });
      drawBoards(container, state, R, boardAll, title);
      runSearch(R, v, pop, input);
    }, 220);
    input.addEventListener('input', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      commitSearch();
    });
    input.addEventListener('compositionend', function () { commitSearch(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { pop.hidden = true; input.blur(); }
    });

    /* 表头排序：自己接管（排序必须作用在完整数据上，不是当前显示的 20 行） */
    bindSort(container, '#boardTable', function (th, key) {
      container.querySelector('#boardTable').__suiSort = key;
      drawBoards(container, state, R, boardAll, title);
    });
    bindSort(container, '#songTable', function (th, key) {
      container.querySelector('#songTable').__suiSort = key;
      drawBoards(container, state, R, boardAll, title);
    });

    /* 展开 / 收起 */
    var bExp = container.querySelector('#boardExpand');
    if (bExp) bExp.addEventListener('click', function () {
      state.boardLimit = state.boardLimit >= boardAll().length ? LIMIT : Infinity;
      drawBoards(container, state, R, boardAll, title);
    });
    var sExp = container.querySelector('#songExpand');
    if (sExp) sExp.addEventListener('click', function () {
      state.songLimit = state.songLimit >= R.boards.song.length ? LIMIT : Infinity;
      drawBoards(container, state, R, boardAll, title);
    });

    /* 全页统一委托：观众 / 歌曲 / 🔥 / 成就卡。
       挂在 container 上并用 __suiReqClick 记住 —— #view 是常驻节点，
       换页重渲后必须先摘掉旧的再绑新的，否则监听器会叠加（点一次开两次）。 */
    container.removeEventListener('click', container.__suiReqClick);
    container.__suiReqClick = function (e) {
      var t = e.target;
      if (t.closest('a[href]')) return;

      /* 导出菜单 */
      if (t.closest('#reqExport')) {
        e.stopPropagation();
        expMenu.hidden = !expMenu.hidden;
        if (!expMenu.hidden) {
          buildExportMenu(R, {
            kind: state.kind, period: state.period, q: state.q,
            title: title(), board: boardAll(), song: R.boards.song
          }, expMenu);
        }
        return;
      }

      var fire = t.closest('[data-streak]');
      if (fire) { e.stopPropagation(); showStreakTip(fire); return; }

      var aud = t.closest('[data-aud]');
      if (aud) { e.stopPropagation(); openAudience(aud.dataset.aud, ctx); return; }

      var song = t.closest('[data-song]');
      if (song) { e.stopPropagation(); openSong(song.dataset.song); return; }

      if (t.closest('#reqRange')) { openRange(R); }
    };
    container.addEventListener('click', container.__suiReqClick);

    /* 键盘：成就卡是 role=button 的 div，要自己处理 Enter / 空格 */
    container.removeEventListener('keydown', container.__suiReqKey);
    container.__suiReqKey = function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var ach = e.target.closest('.req-ach[data-aud]');
      if (!ach) return;
      e.preventDefault();
      openAudience(ach.dataset.aud, ctx);
    };
    container.addEventListener('keydown', container.__suiReqKey);
  }

  function bindSort(container, sel, onSort) {
    container.querySelectorAll(sel + ' th[data-sort]').forEach(function (th) {
      th.setAttribute('tabindex', '0');
      th.setAttribute('role', 'columnheader');
      if (!th.querySelector('.tbl-sort-ind')) {
        var ind = document.createElement('span');
        ind.className = 'tbl-sort-ind';
        ind.setAttribute('aria-hidden', 'true');
        th.appendChild(ind);
      }
      function go() {
        var k = P.sortKeyOf(th);
        if (!k) return;
        container.querySelectorAll(sel + ' th[data-sort]').forEach(function (h) {
          if (h !== th) h.removeAttribute('aria-sort');
        });
        th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
        onSort(th, k.value);
      }
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
    });
  }

  /* 点页面别处收起搜索下拉 / 导出菜单。
     这是 document 级监听 —— 写在 render 里每次重渲都会再绑一个且从不卸载，
     换十次页就攒十个闭包。模块级只绑一次，事件里现找当前页面的节点（无状态、零泄漏）。 */
  document.addEventListener('click', function (e) {
    var view = document.getElementById('view');
    if (!view) return;
    if (e.target && e.target.closest && e.target.closest('#reqSearchPop, #reqExportMenu, #reqExport, #reqSearch')) return;
    view.querySelectorAll('#reqSearchPop, #reqExportMenu').forEach(function (el) { el.hidden = true; });
  });

  /* 🔥 徽章链提示 */
  function showStreakTip(el) {
    var s;
    try { s = JSON.parse(el.dataset.streak); } catch (err) { return; }
    var html = '<div class="tip-title">🔥 连续 ' + s.len + ' 场点歌</div>' +
      s.chain.map(function (d, i) {
        return '<div style="margin:.1rem 0;"><span class="mono">' + esc(d) + '</span>' +
          ' <span style="color:var(--accent-deep);">' + esc((s.songs[i] || []).join('、')) + '</span></div>';
      }).join('');
    var rect = el.getBoundingClientRect();
    C.tip.show(html, rect.left, rect.bottom + 4);
  }

  /* 搜索下拉：歌曲 / 观众 / 日期（含彩蛋）。索引缓存。 */
  function searchIndex(R) {
    return cached('searchIdx', function () {
      var songs = {}, auds = {}, dates = {};
      (R.raw || []).forEach(function (r) { songs[r.s] = 1; auds[r.a] = 1; dates[r.d] = 1; });
      return {
        songs: Object.keys(songs).sort(),
        songRows: Object.keys(songs).sort()
          .map(function (n) { return D.findSong(n); }).filter(Boolean),
        audiences: Object.keys(auds).sort(),
        dates: Object.keys(dates).sort()
      };
    });
  }

  function runSearch(R, raw, pop, input) {
    if (!pop) return;
    var v = (raw || '').trim();
    if (/^谁是点歌大王[？?]?$/.test(v)) {
      pop.hidden = true;
      input.value = '';
      celebrate(R);
      return;
    }
    if (!v) { pop.hidden = true; pop.innerHTML = ''; return; }
    var lv = v.toLowerCase();
    var idx = searchIndex(R);
    var hits = [];
    var songHits = {};
    (idx.songs || []).forEach(function (s) {
      if (hits.length < 20 && s.toLowerCase().indexOf(lv) >= 0) {
        hits.push({ t: '歌曲', n: s }); songHits[s] = 1;
      }
    });
    /* 英文别名候选：同一首歌不重复上榜。 */
    (idx.songRows || []).forEach(function (s) {
      if (hits.length < 20 && !songHits[s.name] && D.matchEn(s, lv)) {
        hits.push({ t: '歌曲', n: s.name }); songHits[s.name] = 1;
      }
    });
    (idx.audiences || []).forEach(function (a) {
      if (hits.length < 20 && a.toLowerCase().indexOf(lv) >= 0) {
        var meta = [];
        if (R.levels[a]) meta.push('Lv.' + R.levels[a]);
        if (R.lastDates[a]) meta.push(R.lastDates[a] + ' 最后一次');
        hits.push({ t: '观众', n: a, meta: meta.join(' · ') });
      }
    });
    (idx.dates || []).forEach(function (d) {
      if (hits.length < 20 && d.indexOf(v) >= 0) hits.push({ t: '日期', n: d });
    });
    if (!hits.length) {
      pop.innerHTML = '<div class="req-search-empty mono">没有找到匹配的结果</div>';
      pop.hidden = false;
      return;
    }
    pop.innerHTML = hits.map(function (r) {
      return '<button type="button" class="req-search-item" data-type="' + r.t + '" data-name="' + esc(r.n) + '">' +
        '<span class="req-search-type mono">' + r.t + '</span>' +
        '<span class="req-search-name">' + esc(r.n) + '</span>' +
        (r.meta ? '<span class="req-search-meta mono">' + esc(r.meta) + '</span>' : '') + '</button>';
    }).join('');
    pop.hidden = false;
    pop.onclick = function (e) {
      var item = e.target.closest('.req-search-item');
      if (!item) return;
      pop.hidden = true;
      if (item.dataset.type === '观众') openAudience(item.dataset.name, null);
      else if (item.dataset.type === '歌曲') {
        const song = D.findSong(item.dataset.name);
        if (song) C.go('song', {}, encodeURIComponent(song.name));
        else openSong(item.dataset.name);
      }
      else openDate(R, item.dataset.name);
    };
  }

  /* ────────────────────────── 详情弹层 ────────────────────────── */

  /* 观众详情：本期歌曲 / 过往歌曲 / 上次点歌 / 品味相近 / 本月连续 / B站 / 复制 */
  function openAudience(name, ctx) {
    var R = D.requests();
    var records = (R.raw || []).filter(function (r) { return r.a === name; });
    if (!records.length) { C.toast('没有找到该观众的点歌记录'); return; }

    var songs = {}, songLast = {};
    records.forEach(function (r) {
      songs[r.s] = (songs[r.s] || 0) + 1;
      if (!songLast[r.s] || r.d > songLast[r.s]) songLast[r.s] = r.d;
    });
    var songList = Object.keys(songs).map(function (s) { return { n: s, c: songs[s], d: songLast[s] }; });
    /* 默认按「这首歌最近一次被点」的时间倒序 —— 最近点的那首排最前。
       日期是 YYYY-MM-DD，字典序即时间序，直接比字符串即可；
       同一天点多首时按次数多的在前，仍并列则按歌名，保证顺序稳定可复现。
       空日期（理论上不会出现）排最后。 */
    var byRecent = function (a, b) {
      var ad = a.d || '', bd = b.d || '';
      if (ad !== bd) return ad < bd ? 1 : -1;
      return b.c - a.c || (a.n < b.n ? -1 : 1);
    };
    songList.sort(byRecent);

    /* 本期歌曲：当前榜单周期（月/季/年）内点过的歌 */
    var periodSongs = [], otherSongs = songList, periodLabel = '';
    if (ctx && ctx.kind && ctx.kind !== 'total' && ctx.period) {
      var inPeriod = function (d) {
        if (ctx.kind === 'month') return d.indexOf(ctx.period) === 0;
        if (ctx.kind === 'year') return d.indexOf(ctx.period) === 0;
        if (ctx.kind === 'quarter') {
          var p = ctx.period.split('-Q');
          var qn = parseInt(p[1], 10);
          var mm = parseInt(d.substring(5, 7), 10);
          return d.indexOf(p[0]) === 0 && mm >= (qn - 1) * 3 + 1 && mm <= qn * 3;
        }
        return false;
      };
      periodLabel = ctx.kind === 'month' ? D.fmtMonth(ctx.period) : ctx.period;
      periodSongs = songList.filter(function (s) {
        return records.some(function (r) { return r.s === s.n && inPeriod(r.d); });
      });
      /* 与下方主列表同一口径：按行内显示的「最近点歌日」倒序（原先这里是升序，与主列表不一致） */
      periodSongs.sort(byRecent);
      otherSongs = songList.filter(function (s) { return periodSongs.indexOf(s) === -1; });
    }

    var count = records.length;
    var level = R.levels[name] || D.levelOf(count);
    var last = R.lastDates[name];
    var lastHtml = '';
    if (last) {
      var days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(last + 'T00:00:00')) / 86400000);
      var ago = days <= 0 ? '今天' : days === 1 ? '昨天' : days + ' 天前';
      lastHtml = '<p class="req-detail-last">上一次点到歌：<span class="mono">' + esc(last) + '</span>（' + ago + '）</p>';
    }
    var similar = (R.similar || []).filter(function (p) { return p.a1 === name || p.a2 === name; }).slice(0, 3);
    var uid = R.uids[name];
    var biliHref = uid ? 'https://space.bilibili.com/' + uid
      : 'https://search.bilibili.com/upuser?keyword=' + encodeURIComponent(name);

    /* 观众档案里的歌名是入口（v5.1）：看完「TA 点过这些歌」，
       下一步自然是「这首歌本身唱过几次」。对不上曲库的写法保持纯文本。 */
    var songRowHtml = function (s, withCount) {
      var hit = D.findSong(s.n);
      var inner = '<span class="nm">' + esc(s.n) + '</span>' +
        '<span class="mono">' + esc(s.d) + '</span>' +
        (withCount ? '<span class="cnt mono">' + s.c + ' 次</span>' : '');
      return hit
        ? '<a class="req-song-row is-link" href="' + C.buildHash('song', {}, encodeURIComponent(hit.name)) +
          '" title="看《' + esc(hit.name) + '》的歌曲档案">' + inner + '</a>'
        : '<div class="req-song-row" title="曲库里没有同名条目">' + inner + '</div>';
    };
    var bodyHtml = '<div>' +
      '<p class="req-detail-count">共点歌 <b class="mono">' + count + '</b> 次 · Lv.' + level + '</p>' +
      lastHtml +
      '<section class="fan-report"><header><strong>点歌回顾</strong><select id="fanPeriod" aria-label="回顾年份">' +
      '<option value="">全部年份</option>' +
      [...new Set(records.map(r => r.d.slice(0, 4)))].sort().reverse()
        .map(y => '<option>' + esc(y) + '</option>').join('') +
      '</select></header><div id="fanStats"></div><button class="btn btn-sm" id="fanTicket">生成纪念票</button></section>' +
      audTrendHtml(records) +
      (periodSongs.length ? '<h4 class="req-detail-h4">' + esc(periodLabel) + ' 点过的歌</h4>' +
        periodSongs.map(function (s) { return songRowHtml(s, false); }).join('') +
        (otherSongs.length ? '<h4 class="req-detail-h4">过往歌曲</h4>' +
          otherSongs.map(function (s) { return songRowHtml(s, true); }).join('') : '')
        : '<h4 class="req-detail-h4">点过的歌</h4>' +
          otherSongs.map(function (s) { return songRowHtml(s, true); }).join('')) +
      (similar.length ? '<h4 class="req-detail-h4">品味相近</h4><p class="req-detail-sim">' +
        similar.map(function (p) {
          var other = p.a1 === name ? p.a2 : p.a1;
          return '<a href="#" data-aud="' + esc(other) + '">' + esc(other) + '</a>（' + p.overlap + ' 首）';
        }).join(' · ') + '</p>' : '') +
      streakHtml(R, name) +
      '<div class="req-detail-actions">' +
      '<a class="btn btn-sm" target="_blank" rel="noopener" href="' + biliHref + '">' +
      (uid ? 'B站主页' : 'B站搜索') + ' ↗</a>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="audCopy">复制用户信息</button>' +
      '</div></div>';

    var panel = C.openModal({ kicker: 'AUDIENCE', title: name, body: C.h(bodyHtml) });
    const period = panel.body.querySelector('#fanPeriod');
    const stats = panel.body.querySelector('#fanStats');
    let report;
    function recap() {
      const rows = records.filter(r => r.d.startsWith(period.value)).sort((a,b) => a.d.localeCompare(b.d));
      const counts = new Map(), langs = new Map();
      for (const r of rows) {
        counts.set(r.s, (counts.get(r.s) || 0) + 1);
        const lang = D.findSong(r.s)?.lang;
        if (lang) langs.set(lang, (langs.get(lang) || 0) + 1);
      }
      const ranked = m => [...m.entries()].sort((a,b) => b[1] - a[1]);
      const languages = ranked(langs);
      const fav = languages.filter(l => l[1] === languages[0][1]).map(l => l[0]).join(' / ');
      report = { year: period.value, first: rows[0].d, last: rows[rows.length - 1].d,
        count: rows.length, size: counts.size, top: ranked(counts).slice(0, 3), fav };
      stats.innerHTML = '<p>' + esc(report.first) + ' 至 ' + esc(report.last) + '</p>' +
        '<strong>' + report.count + ' 次点歌 · ' + report.size + ' 首不同歌曲</strong>' +
        (fav ? '<p>最常点的语种 · ' + esc(fav) + '（按已匹配曲目）</p>' : '') +
        report.top.map(([n,c]) => songRowHtml({n,c,d:''}, true)).join('');
    }
    period.addEventListener('change', recap);
    recap();
    panel.body.querySelector('#fanTicket').onclick = () => window.SUICard.fan(name, report);
    panel.body.querySelector('#audCopy').addEventListener('click', function () {
      var thisMonth = D.thisMonth();
      var monthCount = records.filter(function (r) { return r.d.indexOf(thisMonth) === 0; }).length;
      var text = '用户名：' + name + ' 上一次点歌：' + (last || '—') + ' 本月共点歌：' + monthCount + '次';
      C.copy(text, '已复制用户信息');
    });
    panel.body.querySelectorAll('[data-aud]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        panel.close();
        openAudience(a.dataset.aud, ctx);
      });
    });
    /* 「本月连续点歌」的展开链。原来这段绑定写在 bindStreakTips(container) 里，
       但那只在 render 时对页面容器跑一次，而弹层是之后才开的 ——
       结果这个「点击展开」从来没生效过。弹层自己的内容自己绑。 */
    panel.body.querySelectorAll('.req-streak-sum').forEach(function (el) {
      var toggle = function () {
        var d = el.nextElementSibling;
        if (!d) return;
        d.hidden = !d.hidden;
        var hint = el.querySelector('.mono');
        if (hint) hint.textContent = d.hidden ? '（点击展开）' : '（点击收起）';
      };
      el.addEventListener('click', toggle);
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });
  }

  /* ───────────── 观众点歌趋势（详情弹层内） ─────────────
     把该观众的点歌记录聚合到一条连续时间轴上画柱状图。粒度自适应：跨度 ≤14 个月
     按「月」，更长按「季」——28 个月的月度柱在 320px 宽的弹层里每根不足 10px，
     标签必然重叠；按季最多 12 根，柱宽与标签都还站得住。
     零值时段补齐成空柱：补出来的是「这条时间轴上的沉寂」，不是「无数据」，
     两者在图上必须能分辨（空柱留 2px 浅色痕，横轴保持连续）。 */
  var TREND_MONTH_MAX = 14;

  /* 首月 → 末月的完整月份序列（含两端），保证时间轴无断点 */
  function monthSeq(first, last) {
    var y = +first.slice(0, 4), m = +first.slice(5, 7);
    var ey = +last.slice(0, 4), em = +last.slice(5, 7);
    var out = [];
    while ((y < ey || (y === ey && m <= em)) && out.length < 600) {
      out.push(y + '-' + pad2(m));
      m++;
      if (m > 12) { m = 1; y++; }
    }
    return out;
  }

  function audTrendHtml(records) {
    var byMonth = {};
    records.forEach(function (r) { byMonth[r.d.slice(0, 7)] = (byMonth[r.d.slice(0, 7)] || 0) + 1; });
    var activeMonths = Object.keys(byMonth).sort();
    var span = monthSeq(activeMonths[0], activeMonths[activeMonths.length - 1]);
    if (!span.length) span = activeMonths.slice();
    var byQuarter = span.length > TREND_MONTH_MAX;

    var buckets = [];
    if (byQuarter) {
      var qmap = {};
      span.forEach(function (mk) {
        var y = mk.slice(0, 4);
        var q = Math.floor((+mk.slice(5, 7) - 1) / 3) + 1;
        var qk = y + '-Q' + q;
        if (!qmap[qk]) qmap[qk] = { label: y.slice(2) + 'Q' + q, full: y + ' 年第 ' + q + ' 季度', v: 0 };
        qmap[qk].v += byMonth[mk] || 0;
      });
      Object.keys(qmap).sort().forEach(function (k) { buckets.push(qmap[k]); });
    } else {
      span.forEach(function (mk) { buckets.push({ label: mk.slice(2), full: mk, v: byMonth[mk] || 0 }); });
    }

    var n = buckets.length, max = 0, peak = 0;
    buckets.forEach(function (b, i) {
      if (b.v > max) max = b.v;
      if (b.v > buckets[peak].v) peak = i;
    });

    /* 轴标签抽稀：首、末、峰值是读数依据，先占位；再按最小索引间距补均匀参照点。
       间距不足时挤掉参照点而不是让两个标签叠在一起（390px 弹层里 14 根柱实测过
       旧的「均匀 + 强制补峰值」会把峰值标签贴到邻居身上）。 */
    var minGap = Math.max(1, Math.ceil(n / 5));
    var chosen = [];
    var addPoint = function (i, force) {
      if (i < 0 || i >= n) return;
      for (var k = 0; k < chosen.length; k++) {
        if (Math.abs(chosen[k] - i) < minGap) {
          if (force) chosen[k] = i;
          return;
        }
      }
      chosen.push(i);
    };
    if (max > 0) addPoint(peak, true);
    addPoint(0, true);
    addPoint(n - 1, true);
    var want = Math.min(5, n);
    for (var q2 = 0; q2 < want; q2++) {
      addPoint(want === 1 ? 0 : Math.round(q2 * (n - 1) / (want - 1)), false);
    }
    chosen.sort(function (x, y) { return x - y; });

    var cols = buckets.map(function (b, i) {
      var h = max ? (b.v / max * 100) : 0;
      var isPeak = i === peak && max > 0;
      var cls = 'at-col' + (b.v ? '' : ' is-zero') + (isPeak ? ' is-peak' : '');
      var val = (isPeak || (b.v && n <= 10))
        ? '<b class="at-val" style="bottom:calc(' + h.toFixed(2) + '% + 3px)">' + b.v + '</b>' : '';
      return '<div class="' + cls + '" style="--i:' + i + '" title="' + esc(b.full) + ' · ' + b.v + ' 次">' +
        '<i class="at-bar" style="height:' + h.toFixed(2) + '%"></i>' + val + '</div>';
    }).join('');

    var ticks = chosen.map(function (i) {
      var edge = i === 0 ? ' at-first' : (i === n - 1 ? ' at-last' : '');
      return '<span class="at-tick' + edge + '" style="left:' + ((i + 0.5) * 100 / n).toFixed(2) + '%">' +
        esc(buckets[i].label) + '</span>';
    }).join('');

    var unitLabel = byQuarter ? (n + ' 个季度 / ' + span.length + ' 个月') : (n + ' 个月');
    var note = '活跃 ' + activeMonths.length + ' 个月 · 跨度 ' + unitLabel +
      ' · 累计 ' + records.length + ' 次 · 峰值 ' +
      (max ? buckets[peak].full + '（' + max + ' 次）' : '—');

    return '<h4 class="req-detail-h4">点歌趋势</h4><div class="aud-trend">' +
      '<div class="at-plot" role="img" aria-label="点歌趋势：' + esc(note) + '">' +
      '<div class="at-cols">' + cols + '</div>' +
      '<div class="at-axis">' + ticks + '</div></div>' +
      '<p class="aud-trend-note">' + esc(note) + '</p></div>';
  }

  /* 观众详情里的「本月连续点歌」可展开链 */
  function streakHtml(R, name) {
    var thisMonth = D.thisMonth();
    var list = R.streaks[thisMonth] || [];
    var hit = null;
    for (var i = 0; i < list.length; i++) { if (list[i].n === name) { hit = list[i]; break; } }
    if (!hit) return '';
    var chain = hit.chain.map(function (d, i) {
      return '<div class="req-streak-line"><span class="mono">' + esc(d) + '</span> ' +
        '<span style="color:var(--accent-deep);">' + esc((hit.songs[i] || []).join('、')) + '</span></div>';
    }).join('');
    return '<h4 class="req-detail-h4">本月连续点歌</h4>' +
      '<div class="req-streak">' +
      '<div class="req-streak-sum" role="button" tabindex="0">' +
      '🔥'.repeat(hit.fires) + ' 连续 ' + hit.len + ' 场点歌 ' +
      '<span class="mono" style="color:var(--ink-3);font-size:var(--fs-xs);">（点击展开）</span></div>' +
      '<div class="req-streak-detail" hidden>' + chain + '</div></div>';
  }

  /* 歌曲详情：谁点过这首歌 */
  function openSong(name) {
    var R = D.requests();
    var records = (R.raw || []).filter(function (r) { return r.s === name; });
    if (!records.length) { C.toast('没有找到这首歌的点歌记录'); return; }
    var info = {};
    records.forEach(function (r) {
      if (!info[r.a]) info[r.a] = { c: 0, last: '' };
      info[r.a].c++;
      if (r.d > info[r.a].last) info[r.a].last = r.d;
    });
    var list = Object.keys(info).map(function (a) { return { n: a, c: info[a].c, last: info[a].last }; });
    list.sort(function (a, b) { return b.c - a.c || (a.n < b.n ? -1 : 1); });

    var bodyHtml = '<div>' +
      '<p class="req-detail-count">共被点 <b class="mono">' + records.length + '</b> 次 · ' +
      list.length + ' 位观众点过</p>' +
      '<h4 class="req-detail-h4">点过这首歌的观众</h4>' +
      list.slice(0, 20).map(function (a, i) {
        return '<div class="req-song-row" data-aud="' + esc(a.n) + '">' +
          '<span class="nm">' + (i + 1) + '. ' + esc(a.n) + '</span>' +
          '<span class="mono">' + esc(a.last) + '</span>' +
          '<span class="cnt mono">' + a.c + ' 次</span></div>';
      }).join('') +
      '<div class="req-detail-actions">' +
      /* 闭环（v5.1）：点歌页里看到一首歌，下一步必然是「这首歌的档案」。
         以前只有 B站搜索 —— 站内明明有更完整的详情页却不给入口。 */
      '<a class="btn btn-sm btn-primary" href="' + C.buildHash('song', {}, encodeURIComponent(name)) +
      '">看歌曲档案 →</a>' +
      '<a class="btn btn-sm" target="_blank" rel="noopener" href="https://search.bilibili.com/all?keyword=' +
      encodeURIComponent('岁己SUI ' + name + ' 歌切') + '">在B站搜歌切 ↗</a>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="songCopy">复制歌名</button>' +
      '</div></div>';
    var panel = C.openModal({ kicker: 'SONG', title: name, body: C.h(bodyHtml) });
    panel.body.querySelector('#songCopy').addEventListener('click', function () {
      C.copy(name, '已复制歌名');
    });
    panel.body.querySelectorAll('[data-aud]').forEach(function (a) {
      a.addEventListener('click', function () {
        panel.close();
        openAudience(a.dataset.aud, null);
      });
    });
  }

  /* 某一天的点歌记录 */
  function openDate(R, dateStr) {
    var records = (R.raw || []).filter(function (r) { return r.d === dateStr; });
    var html = '<div><p class="req-detail-count"><span class="mono">' + esc(dateStr) + '</span> · 共 ' +
      records.length + ' 次点歌</p><h4 class="req-detail-h4">当天的点歌</h4>' +
      (records.length ? records.map(function (r) {
        return '<div class="req-song-row" data-song="' + esc(r.s) + '"><span class="nm">' + songLink(r.s) +
          '</span><span class="mono" data-aud="' + esc(r.a) + '">' + esc(r.a) + '</span></div>';
      }).join('') : '<p style="color:var(--ink-3);font-size:var(--fs-md);">当天没有点歌记录</p>') + '</div>';
    var panel = C.openModal({ kicker: 'DATE', title: dateStr, body: C.h(html) });
    panel.body.querySelectorAll('[data-song]').forEach(function (el) {
      el.addEventListener('click', function (e) { if (!e.target.closest('a')) { panel.close(); openSong(el.dataset.song); } });
    });
    panel.body.querySelectorAll('[data-aud]').forEach(function (el) {
      el.addEventListener('click', function () { panel.close(); openAudience(el.dataset.aud, null); });
    });
  }

  /* ────────────────────────── 时间区间筛选 ────────────────────────── */
  function openRange(R) {
    var html = '<div>' +
      '<div class="req-range-row">' +
      '<label>起始<input type="date" id="rgStart"></label>' +
      '<label>结束<input type="date" id="rgEnd"></label>' +
      '<button type="button" class="btn btn-sm btn-primary" id="rgApply">应用</button>' +
      '<button type="button" class="btn btn-sm btn-ghost" id="rgReset">重置</button>' +
      '</div><div id="rgResult" class="req-range-result"></div></div>';
    var panel = C.openModal({ kicker: 'TIME RANGE', title: '按时间区间统计', body: C.h(html) });
    var start = panel.body.querySelector('#rgStart');
    var end = panel.body.querySelector('#rgEnd');
    var out = panel.body.querySelector('#rgResult');
    start.value = R.meta.start;
    end.value = R.meta.end;

    function apply() {
      var ds = start.value, de = end.value;
      if (!ds || !de) { out.innerHTML = '<p class="mono">请选择起始和结束日期</p>'; return; }
      if (ds > de) { out.innerHTML = '<p class="mono">起始日期不能晚于结束日期</p>'; return; }
      var filtered = (R.raw || []).filter(function (r) { return r.d >= ds && r.d <= de; });
      if (!filtered.length) { out.innerHTML = '<p class="mono">该时间段内没有点歌记录</p>'; return; }
      var ac = {}, sc = {};
      filtered.forEach(function (r) { ac[r.a] = (ac[r.a] || 0) + 1; sc[r.s] = (sc[r.s] || 0) + 1; });
      var al = Object.keys(ac).map(function (n) { return { n: n, c: ac[n] }; })
        .sort(function (a, b) { return b.c - a.c; }).slice(0, 15);
      var sl = Object.keys(sc).map(function (n) { return { n: n, c: sc[n] }; })
        .sort(function (a, b) { return b.c - a.c; }).slice(0, 10);
      out.innerHTML =
        '<p class="mono" style="color:var(--ink-3);font-size:var(--fs-sm);">共 ' + filtered.length +
        ' 次点歌 · ' + Object.keys(ac).length + ' 位观众 · ' + Object.keys(sc).length + ' 首歌曲</p>' +
        '<h4 class="req-detail-h4">观众排行</h4>' +
        al.map(function (a, i) {
          return '<div class="req-song-row" data-aud="' + esc(a.n) + '"><span class="nm">' +
            (i + 1) + '. ' + esc(a.n) + '</span><span class="cnt mono">' + a.c + ' 次</span></div>';
        }).join('') +
        '<h4 class="req-detail-h4">热门歌曲</h4>' +
        sl.map(function (s, i) {
          return '<div class="req-song-row" data-song="' + esc(s.n) + '"><span class="nm">' +
            (i + 1) + '. ' + songLink(s.n) + '</span><span class="cnt mono">' + s.c + ' 次</span></div>';
        }).join('');
      out.querySelectorAll('[data-aud]').forEach(function (el) {
        el.addEventListener('click', function () { panel.close(); openAudience(el.dataset.aud, null); });
      });
      out.querySelectorAll('[data-song]').forEach(function (el) {
        el.addEventListener('click', function (e) { if (!e.target.closest('a')) { panel.close(); openSong(el.dataset.song); } });
      });
    }
    panel.body.querySelector('#rgApply').addEventListener('click', apply);
    panel.body.querySelector('#rgReset').addEventListener('click', function () {
      start.value = R.meta.start; end.value = R.meta.end; out.innerHTML = '';
    });
    apply();
  }

  /* ────────────────────────── 导出 ────────────────────────── */
  function buildExportMenu(R, ctx, menu) {
    var isSong = false;
    var data = ctx.board, title = ctx.title, field = '观众';
    menu.innerHTML =
      '<div class="req-menu-div">截图导出</div>' +
      '<button type="button" class="req-menu-item" data-act="ss10">PNG 截图 · 前 10 名</button>' +
      '<button type="button" class="req-menu-item" data-act="ss0">PNG 截图 · 完整榜单</button>' +
      '<div class="req-menu-div">数据导出</div>' +
      '<button type="button" class="req-menu-item" data-act="xlsx">Excel 表格 (.xlsx)</button>' +
      '<button type="button" class="req-menu-item" data-act="csv">CSV 文件 (.csv)</button>' +
      '<button type="button" class="req-menu-item" data-act="json">JSON 数据 (.json)</button>' +
      '<button type="button" class="req-menu-item" data-act="songcsv">热门歌曲榜 (.csv)</button>';
    menu.onclick = function (e) {
      var b = e.target.closest('.req-menu-item');
      if (!b) return;
      menu.hidden = true;
      var act = b.dataset.act;
      if (act === 'ss10' || act === 'ss0') exportPng(data, title, field, act === 'ss10' ? 10 : 0);
      else if (act === 'xlsx') exportXlsx(data, title, field);
      else if (act === 'csv') exportCsv(data, title, field);
      else if (act === 'json') exportJson(data, title);
      else if (act === 'songcsv') {
        var R2 = D.requests();
        exportCsv(R2.boards.song, '热门歌曲榜', '歌曲');
      }
    };
  }

  function rowsOf(data, field) {
    return data.map(function (r) { return [r.n, r.c]; });
  }

  function downloadBlob(blob, filename) {
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  }

  function exportCsv(data, title, field) {
    var csv = '\uFEFF' + field + ',次数\n' + rowsOf(data).map(function (r) {
      return '"' + r[0] + '",' + r[1];
    }).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      title.replace(/\s/g, '_') + '.csv');
    C.toast('已导出 CSV');
  }
  function exportJson(data, title) {
    var json = JSON.stringify(data.map(function (r) {
      return { name: r.n, count: r.c, pct: r.pct, level: r.level };
    }), null, 2);
    downloadBlob(new Blob([json], { type: 'application/json' }),
      title.replace(/\s/g, '_') + '.json');
    C.toast('已导出 JSON');
  }
  function exportXlsx(data, title, field) {
    loadLib(LIB_XLSX, 'XLSX').then(function (XLSX) {
      var wsData = [[field, '次数']].concat(rowsOf(data));
      var ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [{ wch: 24 }, { wch: 8 }];
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      XLSX.writeFile(wb, title.replace(/\s/g, '_') + '.xlsx');
      C.toast('已导出 Excel');
    }).catch(function (err) { C.toast(err.message); });
  }
  function exportPng(data, title, field, limit) {
    var rows = limit > 0 ? data.slice(0, limit) : data;
    /* 离屏排版：纸底 + 衬线标题 + 等宽数据，与主站视觉一致 */
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:-9999px;top:0;width:820px;padding:3rem 3.5rem;' +
      'background:#f6f2ea;z-index:99999;';
    box.innerHTML =
      '<div style="font-family:IBM Plex Mono,monospace;font-size:11px;letter-spacing:.2em;' +
      'text-transform:uppercase;color:#8f8571;margin-bottom:.5rem;">岁己 SUI · 点歌统计</div>' +
      '<h2 style="font-family:\'Noto Serif SC\',serif;font-size:32px;font-weight:700;color:#211c15;' +
      'margin:0 0 .6rem;">' + esc(title) + '</h2>' +
      '<div style="width:4rem;height:2px;background:#ae3132;margin-bottom:1.6rem;"></div>' +
      '<table style="width:100%;border-collapse:collapse;">' +
      '<thead><tr style="border-bottom:2px solid #211c15;">' +
      '<th style="padding:.5rem;text-align:left;font-family:IBM Plex Mono,monospace;font-size:11px;' +
      'letter-spacing:.15em;color:#8f8571;font-weight:500;">#</th>' +
      '<th style="padding:.5rem;text-align:left;font-family:IBM Plex Mono,monospace;font-size:11px;' +
      'letter-spacing:.15em;color:#8f8571;font-weight:500;">' + field + '</th>' +
      '<th style="padding:.5rem;text-align:right;font-family:IBM Plex Mono,monospace;font-size:11px;' +
      'letter-spacing:.15em;color:#8f8571;font-weight:500;">次数</th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        var gold = i === 0;
        return '<tr style="border-bottom:1px solid rgba(33,28,21,.1);' +
          (gold ? 'background:rgba(174,49,50,.06);' : '') + '">' +
          '<td style="padding:.45rem .5rem;font-family:IBM Plex Mono,monospace;font-size:13px;' +
          'color:#8f8571;">' + (i + 1) + '</td>' +
          '<td style="padding:.45rem .5rem;font-family:\'Noto Sans SC\',sans-serif;font-size:15px;' +
          'color:#211c15;' + (gold ? 'font-weight:600;' : '') + '">' + esc(r.n) +
          (gold && field === '观众' ? ' 👑' : '') + '</td>' +
          '<td style="padding:.45rem .5rem;text-align:right;font-family:IBM Plex Mono,monospace;' +
          'font-size:14px;color:#211c15;">' + r.c + ' 次</td></tr>';
      }).join('') + '</tbody></table>' +
      '<div style="margin-top:2rem;text-align:right;font-family:IBM Plex Mono,monospace;' +
      'font-size:10px;letter-spacing:.2em;color:#8f8571;">岁己 SUI · 点歌统计 · ' +
      new Date().toISOString().slice(0, 10) + '</div>';
    document.body.appendChild(box);
    loadLib(LIB_H2C, 'html2canvas').then(function (h2c) {
      return h2c(box, { scale: 2, backgroundColor: '#f6f2ea', useCORS: true, logging: false });
    }).then(function (canvas) {
      box.remove();
      var link = document.createElement('a');
      link.download = (title + (limit > 0 ? '_Top' + limit : '_Full') + '.png').replace(/\s/g, '_');
      link.href = canvas.toDataURL('image/png');
      link.click();
      C.toast('已导出 PNG');
    }).catch(function (err) {
      box.remove();
      C.toast('截图导出失败：' + err.message);
    });
  }

  /* ────────────────────────── 彩蛋与彩纸 ────────────────────────── */
  function celebrateOnView(container) {
    var section = container.querySelector('#achSection');
    if (!section || _celebrated) return;
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && en.intersectionRatio >= 0.6 && !_celebrated) {
          _celebrated = true;
          var card = section.querySelector('.req-ach');
          if (card) confetti(card, 26);
          io.disconnect();
        }
      });
    }, { threshold: 0.6 });
    io.observe(section);
  }

  function celebrate(R) {
    if (document.querySelector('.req-celebrate-overlay')) return;   // 防重入
    var king = R.king;
    var html = '<div class="req-celebrate">' +
      '<div class="req-celebrate-kicker mono">点歌大王</div>' +
      '<div class="req-celebrate-name">' + esc(king.n) + '</div>' +
      '<div class="req-celebrate-sub mono">共计 ' + king.c + ' 次点歌 · 荣登榜首</div>' +
      '<div class="req-celebrate-hint mono">点击任意处关闭</div></div>';
    var overlay = C.h('<div class="req-celebrate-overlay">' + html + '</div>');
    document.body.appendChild(overlay);
    confetti(overlay, 60);
    overlay.addEventListener('click', function () { overlay.remove(); });
  }

  function confetti(anchorEl, count) {
    if (reducedMotion()) return;
    /* 颜色从 token 读，不再硬编码：换主题 / 换强调色时彩纸跟着变 */
    var cs = getComputedStyle(document.documentElement);
    var colors = ['--accent', '--gold', '--navy', '--pink', '--ice'].map(function (v) {
      return cs.getPropertyValue(v).trim() || '#ae3132';
    });
    var rect = anchorEl.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    for (var i = 0; i < count; i++) {
      (function (i) {
        setTimeout(function () {
          var p = document.createElement('i');
          p.className = 'req-confetti';
          var size = 5 + Math.random() * 7;
          p.style.cssText = 'left:' + (cx + (Math.random() - .5) * 220) + 'px;top:' +
            (cy + (Math.random() - .5) * 90) + 'px;width:' + size + 'px;height:' + (size * .6) +
            'px;background:' + colors[i % colors.length] + ';--dx:' + ((Math.random() - .5) * 320) +
            'px;--dy:' + (90 + Math.random() * 260) + 'px;--rr:' + (Math.random() * 720 - 360) + 'deg;';
          document.body.appendChild(p);
          setTimeout(function () { p.remove(); }, 2200);
        }, i * 22);
      })(i);
    }
  }

  /* 彩蛋遮罩是直接挂在 body 上的（不属于弹层体系，closeAllModals 收不到它），
     只能靠点击自身关闭 —— 换页时若不清掉，它就盖在新页面上，
     此时点顶栏标签只会"关掉彩蛋"，看起来就是点了没反应。 */
  C.onRoute(function () {
    document.querySelectorAll('.req-celebrate-overlay').forEach(function (el) { el.remove(); });
  });

  C.registerView('requests', { title: '点歌统计', stage: true, render: render });
})();
