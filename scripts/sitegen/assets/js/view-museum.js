/* ═══════════════════════════════════════════════════════════════════════════
   岁己SUI · 3D 音乐档案馆 —— 页面外壳
   ───────────────────────────────────────────────────────────────────────────
   分工：
     · 这里只管 DOM（工具栏 / 分类 / 搜索 / 详情面板 / 降级网格）与路由生命周期；
     · 三维场景在 assets/museum/museum.js，**进入本页才 import**（首屏零成本）；
     · 数据全部来自现有 window.SUI.songs，不新建任何需要人工维护的歌曲数据；
     · 歌曲封面优先用 data/song_artwork.json 里确认过的原曲封面，
       没有就由 covers.js 现场生成统一排印封面 —— 不会出现空白/破图。

   离开本页必须销毁 WebGL（C.onRoute 钩子 + pagehide），否则来回切几趟就是
   好几个上下文，显存直接爆。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  var C = window.SUICore;
  var D = window.SUIDomain;

  var active = null;          // 当前挂载实例 { destroy() }
  var keyCleanup = null;      // 当前页绑定的 document 键盘监听
  var coversModule = null;    // 动态 import 的 covers.js（默认封面）

  var CATS = [
    { id: 'all', name: '全部', test: function () { return true; } },
    { id: 'zh', name: '中文', test: function (s) { return s.lang === '中文'; } },
    { id: 'ja', name: '日语', test: function (s) { return s.lang === '日语'; } },
    { id: 'en', name: '英文', test: function (s) { return s.lang === '英文'; } },
    { id: 'ko', name: '韩语', test: function (s) { return s.lang === '韩语'; } },
    { id: 'hot', name: '热门', test: function (s) { return (s.count || 0) >= 5; }, sort: byCount },
    { id: 'recent', name: '最近', test: function () { return true; }, sort: byRecent },
  ];

  function byCount(a, b) {
    return (b.count || 0) - (a.count || 0) || b.i - a.i;
  }
  function byRecent(a, b) {
    var la = a.last || '', lb = b.last || '';
    if (la !== lb) return lb < la ? -1 : 1;
    return (b.count || 0) - (a.count || 0);
  }
  function byName(a, b) {
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  }

  function fmtDate(d) {
    if (!d) return '—';
    return String(d).replace(/-/g, '.');
  }
  function pad4(n) { return ('0000' + n).slice(-4); }
  function pad2(n) { return ('00' + n).slice(-2); }

  function loadCovers() {
    if (!coversModule) coversModule = import('./assets/museum/covers.js');
    return coversModule;
  }

  /* ── 数据：分类 + 搜索 → 当前列表 ── */
  function buildList(catId, query) {
    var cat = CATS.filter(function (c) { return c.id === catId; })[0] || CATS[0];
    var all = D.songs();
    var q = (query || '').trim().toLowerCase();
    var list = all.filter(function (s) {
      if (!cat.test(s)) return false;
      if (!q) return true;
      var hay = [s.name, s.t, s.artist, s.alt, (s.tags || []).join(' ')]
        .filter(Boolean).join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    list = list.slice().sort(cat.sort || byCount);
    return list;
  }

  function hasWebGL2() {
    try {
      if (!window.WebGL2RenderingContext) return false;
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }

  /* ── 演唱记录：逐日日期 + 歌切，按下标对应 ── */
  function recordsOf(song) {
    var allDates = (D.dates() || {})[song.name] || [];
    var clips = song.bili || [];
    var clipByDate = {};
    clips.forEach(function (c, i) {
      var d = (c.dt || '').slice(0, 10);
      if (d && clipByDate[d] === undefined) clipByDate[d] = i;
    });
    var dates = allDates.slice();
    // 歌切里有、逐日表没覆盖到的，也补上
    clips.forEach(function (c) {
      var d = (c.dt || '').slice(0, 10);
      if (d && dates.indexOf(d) === -1) dates.push(d);
    });
    dates.sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });
    return dates.map(function (d) {
      return { date: d, clip: clipByDate[d] === undefined ? -1 : clipByDate[d] };
    });
  }

  /* ── 详情面板 ── */
  function fillDetail(panel, song, index) {
    var img = panel.querySelector('.mu-cover img');

    panel.querySelector('.mu-serial').textContent = 'SUI · ARCHIVE ' + pad4(song.i + 1);
    panel.querySelector('.mu-title').textContent = song.name;
    panel.querySelector('.mu-trans').textContent = song.t || '';
    panel.querySelector('.mu-trans').hidden = !song.t;
    panel.querySelector('.mu-artist').innerHTML =
      '<span>原唱</span>' + C.esc(song.artist || '未知');
    panel.querySelector('.mu-lang').textContent = song.lang || '—';
    panel.querySelector('.mu-count').textContent = (song.count || 0) + ' 次';
    panel.querySelector('.mu-first').textContent = fmtDate(song.first);
    panel.querySelector('.mu-last').textContent = fmtDate(song.last);

    var tags = panel.querySelector('.mu-tags');
    tags.innerHTML = (song.tags || []).map(function (t) {
      return '<span class="mu-tag">' + C.esc(t) + '</span>';
    }).join('');
    tags.hidden = !(song.tags && song.tags.length);

    // 封面：真实封面优先，没有就用同一套程序化封面（带编号，和架子上一致）
    if (song.art) {
      img.src = song.art;
      img.alt = song.name + ' 原曲封面';
    } else if (coversModule) {
      coversModule.then(function (m) {
        img.src = m.coverDataURL(song, 320, song.i + 1);
        img.alt = song.name + ' 默认封面';
      });
    } else {
      img.removeAttribute('src');
    }

    var list = panel.querySelector('.mu-records ol');
    var recs = recordsOf(song);
    if (!recs.length) {
      list.innerHTML = '<li class="mu-rec-empty">暂无逐日演唱记录</li>';
    } else {
      list.innerHTML = recs.map(function (r, i) {
        var playable = r.clip >= 0;
        return '<li>' +
          '<button type="button" class="mu-rec' + (playable ? ' is-playable' : '') + '"' +
          ' data-clip="' + r.clip + '"' + (playable ? '' : ' disabled') + '>' +
          '<span class="mu-rec-date">' + fmtDate(r.date) + '</span>' +
          '<span class="mu-rec-act">' + (playable ? '▶ 录播' : '无歌切') + '</span>' +
          '</button></li>';
      }).join('');
    }
    panel.querySelector('.mu-rec-count').textContent = recs.length ? recs.length + ' 场' : '';

    var link = panel.querySelector('.mu-open-song');
    link.href = C.buildHash('song', {}, encodeURIComponent(song.name));

    panel.setAttribute('aria-label', song.name + ' 详情');
    panel.dataset.index = String(index);
  }

  /* ── 降级网格（WebGL 不可用 / 模块加载失败） ── */
  function renderFallback(host, list, onPick) {
    host.innerHTML = '';
    var PAGE = 48;
    var shown = 0;
    var grid = C.h('<div class="mu-fb-grid"></div>');
    var more = C.h('<button type="button" class="btn btn-ghost btn-sm mu-fb-more">加载更多</button>');
    host.appendChild(grid);
    host.appendChild(more);

    function paint() {
      var end = Math.min(list.length, shown + PAGE);
      var batch = [];
      for (var i = shown; i < end; i++) batch.push({ song: list[i], idx: i });
      shown = end;

      /* 注意用 forEach 而不是 for + var：回调是异步的，var 声明会被整段循环共用，
         48 张封面会全部闭包到最后一个 btn/song 上 —— 表现为「网格里只有最后一张有图，
         其余全黑」，而且不报错，很难发现。 */
      batch.forEach(function (item) {
        var song = item.song;
        var btn = C.h('<button type="button" class="mu-fb-card">' +
          '<span class="mu-fb-art"></span>' +
          '<span class="mu-fb-name">' + C.esc(song.name) + '</span>' +
          '<span class="mu-fb-meta">' + C.esc(song.artist || '') + '</span></button>');
        btn.addEventListener('click', function () { onPick(song, item.idx); });
        grid.appendChild(btn);
        loadCovers().then(function (m) {
          var slot = btn.querySelector('.mu-fb-art');
          if (!slot) return;
          var img = new Image();
          img.src = m.coverDataURL(song, 224, song.i + 1);
          img.alt = '';
          img.loading = 'lazy';
          slot.appendChild(img);
        });
      });
      more.hidden = shown >= list.length;
    }
    more.addEventListener('click', paint);
    paint();
  }

  /* ── 主体 ── */
  function render(params, container) {
    teardown();
    document.documentElement.classList.add('is-museum');

    var catId = params.cat || 'all';
    var query = params.q || '';

    var shell = C.h(
      '<section class="museum" aria-label="岁己SUI 3D 音乐档案馆">' +
        '<div class="museum-stage" id="muStage"></div>' +
        '<div class="museum-vignette" aria-hidden="true"></div>' +

        '<header class="museum-bar">' +
          '<div class="museum-id">' +
            '<p class="museum-kicker"><b>ARCHIVE 08 / 09</b><i aria-hidden="true"></i>' +
              '3D · MUSIC ARCHIVE' +
              '<span class="mu-demo" title="该页面仍在开发与实验阶段">DEMO</span></p>' +
            '<h1 class="museum-title"><span class="t-line">岁己SUI</span>' +
              '<span class="t-stroke">音乐档案馆</span></h1>' +
          '</div>' +
          '<div class="museum-tools">' +
            '<label class="museum-search">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/>' +
              '<path d="M16 16l4.4 4.4"/></svg>' +
              '<input type="search" id="muSearch" placeholder="搜索歌名 / 原唱" autocomplete="off" ' +
              'autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="搜索歌曲">' +
            '</label>' +
            '<a class="museum-back" href="#/">' +
              '<span aria-hidden="true">←</span> 返回歌单档案</a>' +
          '</div>' +
        '</header>' +

        '<div class="museum-cats" role="tablist" aria-label="收藏分类"></div>' +

        '<div class="museum-status">' +
          '<span class="museum-live">' +
            '<span class="museum-count" aria-live="polite"></span>' +
            '<span class="museum-hint">滚轮或拖动浏览 · 单击选中 · 再点一次打开 · Esc 返回</span>' +
          '</span>' +
          /* 版本号跟界面版本走（构建期替换），不要写死 —— 写死之后每升一版
             这里的标签就开始说假话，用户看到的「v5.0」其实是 v5.3.0 的站。 */
          '<span class="museum-ver">__SITE_VERSION__</span>' +
        '</div>' +

        '<div class="museum-loading" id="muLoading">' +
          '<span class="museum-spinner" aria-hidden="true"></span>' +
          '<p>正在布置唱片…</p>' +
        '</div>' +

        '<div class="museum-empty" id="muEmpty" hidden>' +
          '<p>这个分类里没有匹配的歌曲</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="muReset">清除搜索</button>' +
        '</div>' +

        '<aside class="mu-detail" id="muDetail" hidden aria-modal="false" role="dialog" tabindex="-1">' +
          '<button type="button" class="mu-detail-x" id="muClose" aria-label="关闭详情">×</button>' +
          '<div class="mu-detail-scroll">' +
            '<div class="mu-head">' +
              '<div class="mu-cover"><img alt="" width="140" height="140"></div>' +
              '<div class="mu-headtext">' +
                '<p class="mu-serial"></p>' +
                '<h2 class="mu-title"></h2>' +
                '<p class="mu-trans"></p>' +
              '</div>' +
            '</div>' +
            '<p class="mu-byline"><span class="mu-artist"></span>' +
              '<span class="mu-dot">·</span><span class="mu-lang"></span></p>' +
            '<div class="mu-tags"></div>' +
            '<dl class="mu-stats">' +
              '<div><dt>演唱</dt><dd class="mu-count"></dd></div>' +
              '<div><dt>首次</dt><dd class="mu-first"></dd></div>' +
              '<div><dt>最近</dt><dd class="mu-last"></dd></div>' +
            '</dl>' +
            '<section class="mu-records">' +
              '<header><h3>演唱记录</h3><span class="mu-rec-count"></span></header>' +
              '<ol></ol>' +
            '</section>' +
            '<div class="mu-actions">' +
              '<a class="btn btn-ghost btn-sm mu-open-song" href="#/">在歌单档案中查看</a>' +
            '</div>' +
          '</div>' +
        '</aside>' +

        '<div class="museum-fallback" id="muFallback" hidden></div>' +
      '</section>');

    container.appendChild(shell);

    var stage = shell.querySelector('#muStage');
    var catsBox = shell.querySelector('.museum-cats');
    var countEl = shell.querySelector('.museum-count');
    var searchEl = shell.querySelector('#muSearch');
    var loadingEl = shell.querySelector('#muLoading');
    var emptyEl = shell.querySelector('#muEmpty');
    var detailEl = shell.querySelector('#muDetail');
    var fallbackEl = shell.querySelector('#muFallback');

    var list = buildList(catId, query);
    var mode = 'pending';

    /* 分类按钮 */
    var total = D.songs().length;
    CATS.forEach(function (cat, ci) {
      var n = cat.id === 'all' ? total : D.songs().filter(cat.test).length;
      var btn = C.h('<button type="button" class="mu-cat" role="tab" data-cat="' + cat.id + '">' +
        '<i aria-hidden="true">' + pad2(ci + 1) + '</i>' +
        C.esc(cat.name) + '<em>' + n + '</em></button>');
      if (cat.id === catId) { btn.classList.add('active'); btn.setAttribute('aria-selected', 'true'); }
      btn.addEventListener('click', function () {
        if (cat.id === catId) return;
        catId = cat.id;
        Array.prototype.forEach.call(catsBox.children, function (b) {
          var on = b.dataset.cat === catId;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        refresh(true);
        C.replaceQuiet('museum', { cat: catId, q: query });
      });
      catsBox.appendChild(btn);
    });

    function updateCount() {
      countEl.textContent = list.length + ' 首 · ' + (catId === 'all' ? '全部收藏' : '当前分类');
      emptyEl.hidden = list.length > 0;
      detailEl.hidden = true;
    }

    function refresh(animate) {
      list = buildList(catId, query);
      updateCount();
      if (mode === 'fallback') {
        renderFallback(fallbackEl, list, openDetail);
        return;
      }
      if (active) active.setList(list, { instant: !animate });
    }

    /* 搜索 */
    var debounce = 0;
    searchEl.value = query;
    searchEl.addEventListener('input', function () {
      query = searchEl.value;
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        refresh(false);
        C.replaceQuiet('museum', { cat: catId, q: query });
      }, 150);
    });
    searchEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.stopPropagation(); searchEl.value = ''; query = ''; refresh(false); }
    });
    shell.querySelector('#muReset').addEventListener('click', function () {
      searchEl.value = ''; query = ''; refresh(false); searchEl.focus();
    });

    /* 详情 */
    var detailIndex = -1;
    var currentSong = null;
    function openDetail(song, index) {
      detailIndex = index;
      currentSong = song;
      fillDetail(detailEl, song, index);
      detailEl.hidden = false;
      // 面板出现之前先让三维那边把唱片推出来并让开镜头
      if (active && active.setDetailOpen) active.setDetailOpen(true);
      shell.classList.add('is-detail');
      requestAnimationFrame(function () {
        detailEl.classList.add('open');
        try { detailEl.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
      });
      detailEl.querySelector('.mu-detail-scroll').scrollTop = 0;
    }
    function closeDetail() {
      if (detailEl.hidden) return;
      detailEl.classList.remove('open');
      shell.classList.remove('is-detail');
      if (active && active.setDetailOpen) active.setDetailOpen(false);
      setTimeout(function () { if (!detailEl.classList.contains('open')) detailEl.hidden = true; }, 240);
      var cv = shell.querySelector('.museum-canvas');
      if (cv && cv.focus) { try { cv.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
      detailIndex = -1;
    }

    /* 播放器是跨域 iframe：它加载完成后可能把焦点抢走，之后 Esc 就留在它内部，
       本页收不到。这里在开播后的头一秒补几次焦点（只在焦点已经落到 iframe/BODY
       时才抢回来，用户主动点面板里的控件不会被干扰），Esc 才能稳定关掉详情。 */
    function keepFocusOnPanel() {
      var delays = [0, 260, 700, 1200];
      delays.forEach(function (ms) {
        setTimeout(function () {
          if (detailEl.hidden) return;
          var el = document.activeElement;
          var tag = el && el.tagName;
          if (tag && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')) return;
          try { detailEl.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
        }, ms);
      });
    }

    detailEl.querySelector('#muClose').addEventListener('click', closeDetail);
    detailEl.addEventListener('click', function (ev) {
      var rec = ev.target.closest && ev.target.closest('.mu-rec');
      if (rec && !rec.disabled) {
        var idx = parseInt(rec.dataset.clip, 10);
        if (currentSong && idx >= 0) {
          C.openPlayer(currentSong, idx);
          keepFocusOnPanel();
        }
      }
    });
    shell.querySelector('.mu-open-song').addEventListener('click', function (ev) {
      ev.preventDefault();
      if (currentSong) C.go('song', {}, encodeURIComponent(currentSong.name));
    });

    function onKey(ev) {
      if (ev.key === 'Escape') {
        if (!detailEl.hidden) { ev.preventDefault(); closeDetail(); return; }
      }
      if (ev.key === '/' && document.activeElement !== searchEl) {
        ev.preventDefault(); searchEl.focus(); searchEl.select();
      }
    }
    document.addEventListener('keydown', onKey);
    keyCleanup = function () { document.removeEventListener('keydown', onKey); };

    /* 挂载三维 / 降级 */
    function fail(reason) {
      mode = 'fallback';
      loadingEl.hidden = true;
      stage.hidden = true;
      shell.classList.add('is-fallback');
      fallbackEl.hidden = false;
      renderFallback(fallbackEl, list, openDetail);
      if (window.console) console.info('[museum] 3D 不可用，已降级为封面网格：', reason);
    }

    updateCount();

    if (!hasWebGL2() || /[?&]fallback=1/.test(location.search)) {
      fail('no-webgl2');
    } else {
      Promise.all([import('./assets/museum/museum.js'), loadCovers()])
        .then(function (mods) {
          if (!document.body.contains(shell)) return;   // 加载途中已经离开
          var mountMuseum = mods[0].mountMuseum;
          active = mountMuseum(stage, {
            songs: D.songs(),
            dates: D.dates(),
            onSelect: function (song, index) {
              if (detailEl.hidden) {
                // 未打开详情时，选中只做轻提示（不抢注意力）
                countEl.textContent = song.name + ' · ' + (song.artist || '');
              }
            },
            onHover: function (song) {
              if (!detailEl.hidden) return;
              countEl.textContent = song
                ? song.name + ' · ' + (song.artist || '')
                : list.length + ' 首 · ' + (catId === 'all' ? '全部收藏' : '当前分类');
            },
            onOpen: function (song, index) {
              openDetail(song, index);
              countEl.textContent = list.length + ' 首';
            },
            /* 点在空处（没点中任何唱片）时，详情开着就关掉 */
            onDismiss: function () { closeDetail(); },
          });
          active.setList(list, { instant: true });
          /* 调试探针：只读，验收脚本靠它量相机 / 拾取 / 渲染帧数。
             留着不删 —— 五个 verify_museum_*.py 都直接读它。 */
          window.__museum = active;
          mode = '3d';
          loadingEl.classList.add('done');
          setTimeout(function () { loadingEl.hidden = true; }, 420);
          shell.classList.add('is-ready');
        })
        .catch(function (err) {
          if (window.console) console.warn('[museum] 三维模块加载失败', err);
          fail('module-error');
        });
    }

    return {
      onExit: function () {
        document.removeEventListener('keydown', onKey);
        document.documentElement.classList.remove('is-museum');
      },
    };
  }

  function teardown() {
    if (keyCleanup) { keyCleanup(); keyCleanup = null; }
    if (active && active.destroy) active.destroy();
    active = null;
    document.documentElement.classList.remove('is-museum');
  }

  /* 路由离开：销毁 WebGL（否则来回切会累积上下文） */
  C.onRoute(function () {
    if (!/^#\/museum/.test(location.hash)) teardown();
  });
  window.addEventListener('pagehide', teardown);

  C.registerView('museum', {
    title: '3D 音乐档案馆',
    page: 'museum',
    render: render,
  });
})();
