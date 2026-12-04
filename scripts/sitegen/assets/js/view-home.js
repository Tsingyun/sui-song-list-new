/* ═══════ 视图：首页（v4 重做）═══════
   版面逻辑：「封面」—— 一页只许一个巨型锚点（演出场次），立绘站在舞台黑场上。
   纸面负责数据（数字图块 / 歌单 / 时间轴），黑场负责「她」。

   v4 相对 v3 的改动：
     · 主视觉从纸面搬进舞台黑场（.plate），立绘在黑底上才立得住；
     · 巨型锚点 = 演出场次（stats.days），用 --display 字族，一页只许一个；
     · 最近演出的日期可点 → #/live/<日期>（v4 新增的场次维度）；
     · 新增「随机一场演出」入口；
     · 数字图块加「演出场次」并把可点的三项做成真链接（原来是 div + click，
       键盘不可达、右键不能新标签页打开）。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  /* ── 首屏立绘轮换（沿用 v3.7.21 的实现）──────────────────────────
     候选清单由构建器注入（window.SUI.heroArt，见 builder.py 的 HERO_ART），
     清单顺序即切换顺序。
       · 打开页面从「上次看过的那张的下一张」开始（首次访问随机），
         之后按 5.6s 自动往后切一张，一轮走完自动回环；
       · 悬停 / 聚焦控件时暂停，手动「上一张 / 下一张」后重新计时；
       · 尊重 prefers-reduced-motion：不自动轮换（手动仍可用）；
       · 坏图跳过并记入 broken，全部失败时显示占位图。 */
  var HERO_ART_FALLBACK = 'assets/sui-fullbody.webp';
  var HERO_ART_KEY = 'suiHeroArtIdx';
  var HERO_INTERVAL = 5600;

  var heroTimer = null;
  var heroIO = null;
  function stopHeroTimer() {
    if (heroTimer) { clearInterval(heroTimer); heroTimer = null; }
  }
  /* 换页即停表并解绑观察器：视图重渲后由新的一次 render 重新起表 */
  function teardownHero() {
    stopHeroTimer();
    if (heroIO) { heroIO.disconnect(); heroIO = null; }
  }
  C.onRoute(teardownHero);

  function heroArtList() {
    var list = (window.SUI && window.SUI.heroArt) || [];
    return list.length ? list : [HERO_ART_FALLBACK];
  }

  function rememberHeroIndex(i) {
    try { sessionStorage.setItem(HERO_ART_KEY, String(i)); } catch (e) { /* 隐私模式忽略 */ }
  }

  function pickHeroArt() {
    var list = heroArtList();
    var last = -1;
    try { last = parseInt(sessionStorage.getItem(HERO_ART_KEY), 10); } catch (e) { last = -1; }
    if (isNaN(last) || last < 0 || last >= list.length) {
      last = Math.floor(Math.random() * list.length);
    }
    var idx = list.length === 1 ? 0 : (last + 1) % list.length;
    return { list: list, idx: idx, src: list[idx] };
  }

  function bindHeroCarousel(container, art) {
    var fig = container.querySelector('.hero-figure');
    if (!fig) return;
    /* 控件挂在 figure 外面（.hero-stack 里）—— 舞台线要贴着人物脚下 */
    var host = fig.closest('.hero-stack') || fig;
    var img = fig.querySelector('img');
    var ph = fig.querySelector('.hero-art-ph');
    var prevBtn = host.querySelector('[data-hero-prev]');
    var nextBtn = host.querySelector('[data-hero-next]');
    var idxEl = host.querySelector('.hero-ctl-idx');
    var list = art.list;
    var i = art.idx;
    var broken = {};
    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    img.classList.add('hero-art');

    function showPlaceholder(on) {
      if (ph) ph.hidden = !on;
      img.style.visibility = on ? 'hidden' : '';
    }
    function label() {
      if (idxEl) idxEl.textContent = (i + 1) + ' / ' + list.length;
    }
    function markReady() { img.classList.add('is-ready'); }

    /* 换一张：预加载成功再换上并淡入；坏图跳过；游标受理即更新 + gen 代次守卫 */
    var gen = 0;
    function goTo(target, animate) {
      var my = ++gen;
      var tries = 0;
      var total = list.length;

      function attempt() {
        if (tries > total) { showPlaceholder(true); return; }
        target = ((target % total) + total) % total;
        if (broken[target]) { target += 1; tries += 1; return attempt(); }

        i = target;
        label();
        rememberHeroIndex(i);

        var src = list[target];
        var pre = new Image();
        pre.onload = function () {
          if (my !== gen) return;
          var apply = function () {
            if (my !== gen) return;
            img.src = src;
            showPlaceholder(false);
            markReady();
            try { new Image().src = list[(target + 1) % total]; } catch (e) { /* 忽略 */ }
          };
          if (animate) setTimeout(apply, 180); else apply();
        };
        pre.onerror = function () {
          broken[target] = true;
          target += 1;
          tries += 1;
          attempt();
        };
        if (animate) img.classList.remove('is-ready');
        pre.src = src;
      }
      attempt();
    }

    function startTimer() {
      stopHeroTimer();
      if (reduce || list.length < 2) return;
      if (host.matches && host.matches(':hover')) return;
      heroTimer = setInterval(function () {
        if (document.hidden) return;
        goTo(i + 1, true);
      }, HERO_INTERVAL);
    }

    function manual(delta) {
      goTo(i + delta, true);
      startTimer();
    }

    if (prevBtn) prevBtn.addEventListener('click', function () { manual(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { manual(1); });
    if (list.length < 2) {
      if (prevBtn) prevBtn.hidden = true;
      if (nextBtn) nextBtn.hidden = true;
      if (idxEl) idxEl.hidden = true;
    }

    host.addEventListener('mouseenter', stopHeroTimer);
    host.addEventListener('mouseleave', startTimer);
    host.addEventListener('focusin', stopHeroTimer);
    host.addEventListener('focusout', function (e) {
      if (!host.contains(e.relatedTarget)) startTimer();
    });

    var fallback = list[0] || HERO_ART_FALLBACK;
    var fellBack = false;
    img.addEventListener('load', markReady);
    img.addEventListener('error', function () {
      if (!fellBack && img.getAttribute('src') !== fallback) {
        fellBack = true;
        img.setAttribute('src', fallback);
        return;
      }
      showPlaceholder(true);
    });
    if (img.complete && img.naturalWidth) markReady();

    label();
    rememberHeroIndex(i);
    startTimer();

    if (window.IntersectionObserver) {
      if (heroIO) heroIO.disconnect();
      heroIO = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) startTimer();
        else stopHeroTimer();
      }, { threshold: 0 });
      heroIO.observe(host);
    }
  }

  /* ── 盲盒歌曲池 ──────────────────────────────────────────────────
     滚动带里循环经过的「池子」：从全部歌曲里随机抽一批。
     滚动是纯 CSS 的（components.css 的 marquee），这里只给内容，不持有定时器。 */
  var POOL_SIZE = 24;

  function pickPool() {
    var all = D.songs();
    if (all.length <= POOL_SIZE) return all.slice();
    var pool = [], seen = {}, i;
    while (pool.length < POOL_SIZE) {
      i = Math.floor(Math.random() * all.length);
      if (!seen[i]) { seen[i] = 1; pool.push(all[i]); }
    }
    return pool;
  }

  /* 池子行：整块是装饰性滚动内容（外层 aria-hidden），不放链接 */
  function poolRows(list) {
    return list.map(function (s) {
      return '<span class="marquee-row">' +
        '<span class="mq-name">' + esc(s.name) + '</span>' +
        '<span class="mq-meta">' + s.count + ' 次</span></span>';
    }).join('');
  }

  /* ── 久别重逢 ────────────────────────────────────────────────────
     隔了 2 年以上没唱、最近又重新登台的曲目。判定全在构建期
     （datalayer.py 的 return_list），前端只渲染 —— 口径不要在这里重算。 */
  function retDate(d) { return esc(String(d || '').replace(/-/g, '.')); }

  function gapText(r) {
    return r.years + ' 年' + (r.months ? ' ' + r.months + ' 个月' : '');
  }

  function returnsBlock() {
    var R = (window.SUI.songs && window.SUI.songs.returns) || {};
    var list = R.list || [];
    if (!list.length) return '';

    var best = R.best;
    var bestHtml = '';
    if (best) {
      bestHtml = '<div class="ret-best">' +
        '<div class="ret-best-kicker">断档之最 <span>THE LONGEST RETURN</span></div>' +
        '<a class="ret-best-name" href="' + songHref(best.name) + '">' + esc(best.name) + '</a>' +
        (best.artist ? '<span class="ret-best-artist">' + esc(best.artist) + '</span>' : '') +
        '<span class="ret-best-gap">' + (best.gapDays ? best.gapDays + ' 天' : esc(gapText(best))) + '</span>' +
        '<div class="ret-best-track">' +
        '<span class="ret-date">' + retDate(best.prev) + '</span>' +
        '<span class="ret-bar"><i class="ret-gap">' + esc(gapText(best)) + '</i></span>' +
        '<span class="ret-arrow" aria-hidden="true">▸</span>' +
        '<span class="ret-date ret-back">' + retDate(best.back) + '</span>' +
        '</div></div>';
    }

    return '<section class="sec-returns">' +
      '<div class="sec-head"><div class="sec-kicker">REUNION</div>' +
      '<h2 class="sec-title">久别重逢 <span class="sec-sub">LONG-LOST RETURNS</span></h2></div>' +
      bestHtml +
      '<div class="ret-list">' + list.map(function (r, i) {
        return '<article class="ret-row">' +
          '<span class="ret-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<a class="ret-name" href="' + songHref(r.name) + '">' +
          '<span class="nm">' + esc(r.name) + '</span>' +
          (r.artist ? '<span class="tr">' + esc(r.artist) + '</span>' : '') +
          '</a>' +
          '<span class="ret-count">' + r.count + ' 次</span>' +
          '<div class="ret-track">' +
          '<span class="ret-date">' + retDate(r.prev) + '</span>' +
          '<span class="ret-bar"><i class="ret-gap">' + esc(gapText(r)) + '</i></span>' +
          '<span class="ret-arrow" aria-hidden="true">▸</span>' +
          '<span class="ret-date ret-back">' + retDate(r.back) + '</span>' +
          '</div></article>';
      }).join('') + '</div>' +
      '<p class="ret-note">距上次演唱 ' + (R.gapYears || 2) + ' 年以上，最近又重新登台 · 按复唱日期取最近 ' +
      list.length + ' 首</p>' +
      '</section>';
  }

  function render(params, container) {
    var S = D.stats();
    var span = S.first.slice(0, 7).replace('-', '.') + ' — ' + S.last.slice(0, 7).replace('-', '.');

    /* 数字图块：可点的三项用真链接（quick 筛选），键盘可达、可新标签页打开 */
    var figures = [
      { n: S.performances, label: '演唱次数', href: null },
      { n: S.days, label: '演出场次', href: C.buildHash('insights') },
      { n: S.frequent, label: '常唱 (5+)', href: C.buildHash('songs', { quick: 'frequent' }) },
      { n: S.occasional, label: '偶尔 (2-4)', href: C.buildHash('songs', { quick: 'occasional' }) },
      { n: S.once, label: '仅唱一次', href: C.buildHash('songs', { quick: 'once' }) }
    ];

    /* 最近演出：日期可点进 #/live/<日期>，补齐「场次」维度 */
    var recent = (window.SUI.songs.recent || []).map(function (day) {
      return '<div class="recent-day">' +
        '<a class="recent-date" href="' + C.buildHash('live', {}, day.date) + '">' +
        '<span class="num">' + esc(day.date) + '</span>' +
        '<span class="recent-go" aria-hidden="true">›</span></a>' +
        '<div class="recent-songs">' + day.songs.map(function (n) {
          return '<a href="' + C.buildHash('song', {}, encodeURIComponent(n)) + '">' + esc(n) + '</a>';
        }).join('') + '</div></div>';
    }).join('');

    var top10 = D.songs().slice().sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    }).slice(0, 10);

    var pool = pickPool();
    var heroArt = pickHeroArt();

    container.innerHTML =
      /* ── 主视觉：舞台黑场 ── */
      '<section class="masthead plate">' +
      '<div class="masthead-inner">' +
      '<div class="masthead-main">' +
      '<div class="masthead-kicker">SUI SONG ARCHIVE · 岁己演唱档案</div>' +
      '<h1>岁己SUI <span class="thin">歌单档案</span></h1>' +
      /* 巨型锚点：一页只许一个 —— 演出场次。数字用 --display（Oswald） */
      '<div class="anchor">' +
      '<span class="anchor-num">' + D.fmtInt(S.days) + '</span>' +
      '<span class="anchor-label">场演出<br><i class="mono">' + esc(span) + '</i></span>' +
      '</div>' +
      '<div class="masthead-sub"><span>完整收录每一次演唱、每一首歌。</span></div>' +
      '<div class="masthead-facts">' +
      '<span><i class="sui-bird" aria-hidden="true"></i>银喉长尾山雀</span>' +
      '<span>出道 2022.09.04</span>' +
      '<span>生日 2.05</span>' +
      '<a class="masthead-facts-link" href="' + C.buildHash('about') + '">角色档案 →</a>' +
      socialLinks() +
      '</div>' +
      '<div class="masthead-actions">' +
      '<button type="button" class="btn btn-primary" id="homeRandomLive">↻ 随机一场演出</button>' +
      '<a class="btn btn-plate" href="' + C.buildHash('songs') + '">浏览全部歌曲 →</a>' +
      '</div>' +
      '</div>' +
      '<div class="hero-stack">' +
      '<figure class="hero-figure">' +
      '<span class="hero-halo" aria-hidden="true"></span>' +
      '<img src="' + esc(heroArt.src) + '" alt="岁己SUI" loading="eager" decoding="async">' +
      '<div class="hero-art-ph" hidden><i class="sui-bird" aria-hidden="true"></i>' +
      '<span>立绘加载失败</span></div>' +
      '<figcaption><b>SUI</b><span>SINCE 2022.09</span></figcaption>' +
      '</figure>' +
      '<div class="hero-ctl">' +
      '<button type="button" class="hero-ctl-btn" data-hero-prev aria-label="上一张立绘">‹</button>' +
      '<span class="hero-ctl-idx mono" aria-live="polite">' + (heroArt.idx + 1) + ' / ' + heroArt.list.length + '</span>' +
      '<button type="button" class="hero-ctl-btn" data-hero-next aria-label="下一张立绘">›</button>' +
      '</div>' +
      '</div>' +
      '</div></section>' +

      /* ── 数字图块 ── */
      '<div class="figures">' + figures.map(function (f) {
        var inner = '<div class="fig-num">' + D.fmtInt(f.n) + '</div>' +
          '<div class="fig-label">' + f.label + '</div>';
        return f.href
          ? '<a class="fig clickable" href="' + f.href + '">' + inner + '</a>'
          : '<div class="fig">' + inner + '</div>';
      }).join('') + '</div>' +

      '<div class="home-grid">' +
      '<div class="home-col">' +
      '<section><div class="sec-head"><div class="sec-kicker">LATEST</div>' +
      '<h2 class="sec-title">最近演出 <span class="sec-sub">RECENT STAGES</span>' +
      '<a class="sec-link" href="' + C.buildHash('insights') + '">全部场次 →</a></h2></div>' +
      recent +
      '</section>' +
      returnsBlock() +
      '</div>' +

      '<section class="home-side"><div class="sec-head"><div class="sec-kicker">MOST SUNG</div>' +
      '<h2 class="sec-title">常唱金曲 <a class="sec-link" href="' + C.buildHash('frequent') + '">全部 →</a></h2></div>' +
      '<div class="rowlist">' + top10.map(function (s, i) {
        return '<div class="rowrow compact is-top10"><span class="row-idx">' + (i + 1) + '</span>' +
          '<a class="row-name" href="' + songHref(s) + '"><span class="nm">' + esc(s.name) + '</span></a>' +
          '<span class="row-count" data-tier="frequent">' + s.count + '</span>' +
          '<span class="row-last num">' + esc(s.last || '—') + '</span></div>';
      }).join('') + '</div>' +

      '<div class="blindbox">' +
      '<div class="sec-head" style="margin-bottom:.8rem;"><div class="sec-kicker">BLIND BOX</div>' +
      '<h2 class="sec-title" style="font-size:1.2rem;">盲盒抽歌 <a class="sec-link" href="' + C.buildHash('songs') + '">全部歌曲 →</a></h2></div>' +
      '<div class="marquee marquee--y blindbox-pool" aria-hidden="true">' +
      '<div class="marquee-track">' +
      '<div class="marquee-group">' + poolRows(pool) + '</div>' +
      '<div class="marquee-group">' + poolRows(pool) + '</div>' +
      '</div></div>' +
      '<div class="blindbox-foot">' +
      '<button type="button" class="btn btn-primary btn-sm" id="homeBlindbox">抽一首</button>' +
      '<span class="blindbox-hint">共 ' + D.fmtInt(S.total) + ' 首收录曲目 · 随机抽一首</span>' +
      '</div></div>' +
      '</section>' +
      '</div>';

    bindHeroCarousel(container, heroArt);
    /* 首屏以下的内容滚到眼前再浮现；首屏 masthead 不参与，避免打开就闪 */
    C.reveal(container, '.figures, .home-col > section, .home-side', 6);

    /* 随机一场演出：跳到一个随机日期的 #/live（避开当前日期） */
    var rl = container.querySelector('#homeRandomLive');
    if (rl) rl.addEventListener('click', function () {
      var day = D.randomDay(null);
      if (day) C.go('live', {}, day);
    });

    /* 抽歌：复用顶栏那个盲盒，首页只提供入口 */
    var draw = container.querySelector('#homeBlindbox');
    if (draw) draw.addEventListener('click', function () {
      if (C.openBlindbox) C.openBlindbox();
    });
  }

  /* ── 首屏社交入口 ───────────────────────────────────────────────
     接在角色铭牌那一行末尾，像名片上「去哪找她」的联系方式。
     图标全部内联、currentColor 线性描边，外链统一新标签页打开。 */
  function socialLinks() {
    var items = [
      { href: 'https://live.bilibili.com/blanc/25788785', label: 'B站直播间', text: '直播',
        icon: '<rect x="3" y="5" width="18" height="14" rx="2.4"/>' +
              '<path d="M10.3 9.2l4.4 2.8-4.4 2.8z"/>' },
      { href: 'https://space.bilibili.com/1954091502', label: 'B站主页', text: 'B站',
        icon: '<rect x="3.2" y="7" width="17.6" height="12.5" rx="3"/>' +
              '<path d="M7.5 3.6L10 7M16.5 3.6L14 7"/>' +
              '<path d="M8.6 12.2v1.8M15.4 12.2v1.8"/>' },
      { href: 'https://weibo.com/u/7785772638', label: '微博', text: '微博',
        icon: '<path d="M2.6 12S6 6.8 12 6.8 21.4 12 21.4 12 18 17.2 12 17.2 2.6 12 2.6 12z"/>' +
              '<circle cx="12" cy="12" r="2.6"/>' }
    ];
    return '<span class="masthead-social" aria-label="岁己SUI 的社交账号">' +
      items.map(function (it) {
        return '<a href="' + it.href + '" target="_blank" rel="noopener noreferrer"' +
          ' title="' + esc(it.label) + '（新标签页打开）"' +
          ' aria-label="' + esc(it.label) + '（新标签页打开）">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"' +
          ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + it.icon + '</svg>' +
          '<span>' + esc(it.text) + '</span></a>';
      }).join('') + '</span>';
  }

  function songHref(name) { return C.buildHash('song', {}, encodeURIComponent(name)); }

  C.registerView('home', { render: render });
})();
