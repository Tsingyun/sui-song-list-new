/* ═══════ 视图：首页（v5 · 整屏舞台）═══════
   版面逻辑：首页不再是「一页内容」，而是一场**从门口走到档案库深处**的参观。

     00 舞台 STAGE      整屏三维：环形封面墙 + 立绘。滚动 = 镜头往前走。
     01 数字 FIGURES    五张满屏卡片逐张叠起（sticky 堆叠），每张一个巨型数字。
     02 场次 STAGES     最近演出的日期做成巨型排版行。
     03 重逢 REUNION    断档时间轴。
     04 金曲 HITS       Top 10，悬停亮出封面。
     05 抽歌 BLIND BOX  收尾：抽一首 / 随机一场。

   为什么这样切：老首页是「黑卡片 + 数字条 + 两栏列表」，信息都在，但没有一个
   瞬间能让人记住。v5 的原则是**一屏只讲一件事**，并且让滚动本身成为叙事。

   三维部分在 assets/home/stage.js，进入首页才 import（首屏零成本）；
   WebGL 不可用时整屏退化成 CSS 立绘 + 文字，导航与全部链接照常可用。 */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  var stage = null;          /* 三维舞台实例 */
  var rafId = 0;
  var scrollBound = false;

  function reduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function isNarrow() { return window.innerWidth <= 720; }

  /* ── 滚动驱动：只写一个自定义属性 + 喂一次进度 ───────────────────
     每帧最多一次样式写入；滚出首页后立即解绑，不给别的页面留负担。 */
  function onScroll() {
    if (rafId) return;
    rafId = requestAnimationFrame(function () {
      rafId = 0;
      var hero = document.getElementById('homeStage');
      if (!hero) return;
      var r = hero.getBoundingClientRect();
      var pin = hero.querySelector('.stage-pin');
      var span = Math.max(1, r.height - (pin ? pin.offsetHeight : window.innerHeight));
      var p = Math.min(1, Math.max(0, -r.top / span));
      hero.style.setProperty('--p', p.toFixed(4));
      if (stage) stage.setProgress(p);
    });
  }
  function bindScroll() {
    if (scrollBound) return;
    scrollBound = true;
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll();
  }
  function unbindScroll() {
    if (!scrollBound) return;
    scrollBound = false;
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function teardown() {
    stopHeroRotate();
    unbindScroll();
    if (stage) { try { stage.destroy(); } catch (e) { /* 忽略 */ } stage = null; }
    window.__homeStage = null;          /* 调试探针不留悬空引用 */
    document.documentElement.classList.remove('is-home');
  }
  C.onRoute(teardown);
  window.addEventListener('pagehide', teardown);

  /* ── 数字滚动 ───────────────────────────────────────────────────
     只在进入视口时跑一次；减弱动效时直接显示终值。 */
  function countUp(el, to, dur) {
    if (reduced()) { el.textContent = D.fmtInt(to); return; }
    var t0 = performance.now();
    (function tick(now) {
      var k = Math.min(1, ((now || performance.now()) - t0) / dur);
      var e = 1 - Math.pow(1 - k, 4);            /* outQuart */
      el.textContent = D.fmtInt(Math.round(to * e));
      if (k < 1) requestAnimationFrame(tick);
    })();
  }

  function songHref(name) { return C.buildHash('song', {}, encodeURIComponent(name)); }

  /* ── 00 舞台 ──────────────────────────────────────────────────── */
  function stageSection(S, span) {
    var art = (window.SUI.heroArt || [])[0] || 'assets/sui-fullbody.webp';
    return '<section class="stage" id="homeStage" style="--p:0">' +
      '<div class="stage-pin">' +
      '<canvas class="stage-canvas" aria-hidden="true"></canvas>' +
      '<div class="stage-fallback" aria-hidden="true">' +
      '<img class="stage-fallback-art" src="' + esc(art) + '" alt="">' +
      '</div>' +
      '<div class="stage-vignette" aria-hidden="true"></div>' +

      '<div class="stage-hud">' +
      '<div class="hud-row hud-top">' +
      '<span class="hud-code">ARCHIVE 01 <em>/ 09</em></span>' +
      '<span class="hud-sep"></span>' +
      '<span class="hud-en">COVER</span>' +
      '<span class="hud-gap"></span>' +
      '<span class="hud-stat"><b>' + D.fmtInt(S.total) + '</b> 首收录</span>' +
      '<span class="hud-stat"><b>' + D.fmtInt(S.performances) + '</b> 次演唱</span>' +
      '</div>' +

      '<h1 class="stage-title" aria-label="岁己SUI 歌单档案">' +
      '<span class="t-line t-a"><i>岁</i><i>己</i></span>' +
      '<span class="t-line t-b"><i>S</i><i>U</i><i>I</i></span>' +
      '<span class="t-sub">歌单档案</span>' +
      '</h1>' +

      '<div class="hud-row hud-bottom">' +
      '<div class="stage-anchor">' +
      '<span class="anchor-num" id="homeAnchor">' + D.fmtInt(S.days) + '</span>' +
      '<span class="anchor-label">场演出<i class="mono">' + esc(span) + '</i></span>' +
      '</div>' +
      '<p class="stage-lede">完整收录每一次演唱、每一首歌。<br>' +
      '从 2022 年 9 月的第一场，到昨天。</p>' +
      '<div class="stage-actions">' +
      '<button type="button" class="btn btn-primary btn-lg" id="homeRandomLive">↻ 随机一场演出</button>' +
      '<a class="btn btn-plate btn-lg" href="' + C.buildHash('songs') + '">浏览全部歌曲 →</a>' +
      '</div>' +
      '</div>' +
      '</div>' +

      '<div class="stage-cue" aria-hidden="true"><span class="cue-bar"><i></i></span>向下滚动 · 走进档案库</div>' +
      '</div></section>';
  }

  /* ── 巨型滚动带（纯装饰，aria-hidden）──────────────────────────
     夹在舞台与数字之间：一行描边大字横着走，把「这站有多少东西」再喊一遍。 */
  function bandSection(S) {
    var items = [
      'SUI SONG ARCHIVE',
      D.fmtInt(S.total) + ' SONGS',
      D.fmtInt(S.performances) + ' PERFORMANCES',
      D.fmtInt(S.days) + ' STAGES',
      'SINCE 2022.09'
    ];
    var row = items.map(function (t) {
      return '<span>' + esc(t) + '</span><i>✦</i>';
    }).join('');
    return '<div class="band" aria-hidden="true"><div class="band-track">' +
      '<div class="band-group">' + row + '</div>' +
      '<div class="band-group">' + row + '</div>' +
      '</div></div>';
  }

  /* ── 章节导航轨（固定在右侧）──────────────────────────────────
     用 button 而不是 <a href="#…">：改 hash 会触发路由重渲，等于把页面换掉。 */
  var CHAPTERS = [
    { id: 'homeStage', no: '00', cn: '舞台' },
    { id: 'ch-01', no: '01', cn: '数字' },
    { id: 'ch-02', no: '02', cn: '场次' },
    { id: 'ch-03', no: '03', cn: '重逢' },
    { id: 'ch-04', no: '04', cn: '金曲' },
    { id: 'ch-05', no: '05', cn: '抽歌' }
  ];

  function railSection() {
    return '<nav class="ch-rail" aria-label="章节导航">' + CHAPTERS.map(function (c, i) {
      return '<button type="button" class="rail-item' + (i === 0 ? ' is-on' : '') + '"' +
        ' data-target="' + c.id + '"' + (i === 0 ? ' aria-current="true"' : '') + '>' +
        '<i>' + c.no + '</i><b>' + c.cn + '</b><span class="rail-line"></span></button>';
    }).join('') + '</nav>';
  }

  function bindRail(container) {
    var rail = container.querySelector('.ch-rail');
    if (!rail) return;
    var items = Array.prototype.slice.call(rail.querySelectorAll('.rail-item'));
    var head = document.querySelector('.site-head');
    var headH = head ? head.getBoundingClientRect().height : 60;

    items.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var el = document.getElementById(btn.dataset.target);
        if (!el) return;
        var y = el.id === 'homeStage' ? 0
          : el.getBoundingClientRect().top + window.scrollY - headH + 1;
        window.scrollTo({ top: y, behavior: reduced() ? 'auto' : 'smooth' });
      });
    });

    if (!window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = en.target.id;
        items.forEach(function (b) {
          var on = b.dataset.target === id;
          b.classList.toggle('is-on', on);
          if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
        });
        /* 舞台是黑场：轨在黑场上换成亮色字 */
        rail.classList.toggle('on-plate', id === 'homeStage');
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    CHAPTERS.forEach(function (c) {
      var el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    rail.classList.add('on-plate');
  }

  /* ── 01 数字：五张满屏卡逐张叠起 ─────────────────────────────── */
  function figuresSection(S) {
    var cards = [
      { n: S.performances, label: '演唱次数', en: 'PERFORMANCES', note: '每一首都算一次', href: null },
      { n: S.days, label: '演出场次', en: 'STAGES', note: '有歌单记录的夜晚', href: C.buildHash('insights') },
      { n: S.frequent, label: '常唱金曲', en: 'HITS · 5+', note: '唱过五次以上', href: C.buildHash('songs', { quick: 'frequent' }) },
      { n: S.occasional, label: '偶尔唱唱', en: 'OCCASIONAL · 2–4', note: '两到四次', href: C.buildHash('songs', { quick: 'occasional' }) },
      { n: S.once, label: '仅唱一次', en: 'ONCE', note: '只出现过一晚', href: C.buildHash('songs', { quick: 'once' }) }
    ];
    return '<section class="sec-figures" id="ch-01" aria-label="收录规模">' +
      '<div class="sec-flag"><span class="flag-no">01</span><span class="flag-en">FIGURES</span>' +
      '<span class="flag-cn">收录规模</span></div>' +
      '<div class="stack">' + cards.map(function (c, i) {
        var inner = '<span class="stack-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="stack-num" data-count="' + c.n + '">' + D.fmtInt(c.n) + '</span>' +
          '<span class="stack-foot">' +
          '<span class="stack-meta"><b class="stack-label">' + c.label + '</b>' +
          '<i class="stack-en">' + c.en + '</i>' +
          '<span class="stack-note">' + c.note + '</span></span>' +
          (c.href ? '<span class="stack-go" aria-hidden="true">查看 →</span>' : '') +
          '</span>';
        return c.href
          ? '<a class="stack-card" href="' + c.href + '" style="--i:' + i + '">' + inner + '</a>'
          : '<div class="stack-card" style="--i:' + i + '">' + inner + '</div>';
      }).join('') + '</div></section>';
  }

  /* ── 02 最近演出 ─────────────────────────────────────────────── */
  function stagesSection() {
    var recent = window.SUI.songs.recent || [];
    if (!recent.length) return '';
    return '<section class="sec-stages" id="ch-02" aria-label="最近演出">' +
      '<div class="sec-flag"><span class="flag-no">02</span><span class="flag-en">STAGES</span>' +
      '<span class="flag-cn">最近演出</span>' +
      '<a class="flag-link" href="' + C.buildHash('insights') + '">全部场次 →</a></div>' +
      '<div class="stage-list">' + recent.map(function (day, i) {
        var parts = day.date.split('-');
        return '<a class="stage-row" href="' + C.buildHash('live', {}, day.date) + '">' +
          '<span class="sr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="sr-date"><b>' + esc(parts[0]) + '</b>' +
          '<i>' + esc(parts[1]) + '.' + esc(parts[2]) + '</i></span>' +
          '<span class="sr-songs">' + day.songs.map(function (n) {
            return '<span class="sr-song">' + esc(n) + '</span>';
          }).join('') + '</span>' +
          '<span class="sr-count"><b>' + day.songs.length + '</b> 首</span>' +
          '<span class="sr-go" aria-hidden="true">→</span>' +
          '</a>';
      }).join('') + '</div></section>';
  }

  /* ── 03 久别重逢 ─────────────────────────────────────────────── */
  function retDate(d) { return esc(String(d || '').replace(/-/g, '.')); }
  function gapText(r) { return r.years + ' 年' + (r.months ? ' ' + r.months + ' 个月' : ''); }

  function reunionSection() {
    var R = (window.SUI.songs && window.SUI.songs.returns) || {};
    var list = R.list || [];
    if (!list.length) return '';
    var best = R.best;

    var bestHtml = '';
    if (best) {
      bestHtml = '<div class="reunion-best">' +
        '<div class="rb-kicker">断档之最 <span>THE LONGEST RETURN</span></div>' +
        '<a class="rb-name" href="' + songHref(best.name) + '">' + esc(best.name) + '</a>' +
        (best.artist ? '<span class="rb-artist">' + esc(best.artist) + '</span>' : '') +
        '<div class="rb-track">' +
        '<span class="rb-date">' + retDate(best.prev) + '</span>' +
        '<span class="rb-bar"><i class="rb-gap">' + esc(gapText(best)) + '</i></span>' +
        '<span class="rb-date rb-back">' + retDate(best.back) + '</span>' +
        '</div>' +
        (best.gapDays ? '<div class="rb-days"><b>' + D.fmtInt(best.gapDays) + '</b> 天没有唱过</div>' : '') +
        '</div>';
    }

    return '<section class="sec-reunion" id="ch-03" aria-label="久别重逢">' +
      '<div class="sec-flag"><span class="flag-no">03</span><span class="flag-en">REUNION</span>' +
      '<span class="flag-cn">久别重逢</span></div>' +
      bestHtml +
      '<div class="reunion-list">' + list.map(function (r, i) {
        return '<a class="reunion-row" href="' + songHref(r.name) + '">' +
          '<span class="rr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="rr-name"><b>' + esc(r.name) + '</b>' +
          (r.artist ? '<i>' + esc(r.artist) + '</i>' : '') + '</span>' +
          '<span class="rr-track">' +
          '<span class="rr-date">' + retDate(r.prev) + '</span>' +
          '<span class="rr-bar"><i class="rr-gap">' + esc(gapText(r)) + '</i></span>' +
          '<span class="rr-date rr-back">' + retDate(r.back) + '</span>' +
          '</span>' +
          '<span class="rr-count">' + r.count + ' 次</span>' +
          '</a>';
      }).join('') + '</div>' +
      '<p class="sec-note">距上次演唱 ' + (R.gapYears || 2) + ' 年以上、最近又重新登台的曲目 · 按复唱日期取最近 ' +
      list.length + ' 首</p>' +
      '</section>';
  }

  /* ── 04 常唱金曲 ─────────────────────────────────────────────── */
  function hitsSection() {
    var top = D.songs().slice().sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name, 'zh');
    }).slice(0, 10);
    return '<section class="sec-hits" id="ch-04" aria-label="常唱金曲">' +
      '<div class="sec-flag"><span class="flag-no">04</span><span class="flag-en">HITS</span>' +
      '<span class="flag-cn">常唱金曲</span>' +
      '<a class="flag-link" href="' + C.buildHash('frequent') + '">全部 →</a></div>' +
      '<div class="hit-list">' + top.map(function (s, i) {
        return '<a class="hit-row" href="' + songHref(s.name) + '"' +
          (s.art ? ' data-art="' + esc(s.art) + '"' : '') + '>' +
          '<span class="hr-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span>' +
          '<span class="hr-name"><b>' + esc(s.name) + '</b>' +
          (s.artist ? '<i>' + esc(s.artist) + '</i>' : '') + '</span>' +
          '<span class="hr-bar"><i style="--w:' + Math.round(s.count / top[0].count * 100) + '%"></i></span>' +
          '<span class="hr-count"><b>' + s.count + '</b> 次</span>' +
          '<span class="hr-last mono">' + esc(s.last || '—') + '</span>' +
          '<span class="hr-art" aria-hidden="true"></span>' +
          '</a>';
      }).join('') + '</div></section>';
  }

  /* ── 05 收尾 ─────────────────────────────────────────────────── */
  function outroSection(S) {
    return '<section class="sec-outro" id="ch-05" aria-label="抽歌">' +
      '<div class="outro-inner">' +
      '<div class="outro-kicker">05 · BLIND BOX</div>' +
      '<h2 class="outro-title">不知道听哪首？</h2>' +
      '<p class="outro-lede">从 ' + D.fmtInt(S.total) + ' 首收录曲目里随机抽一首，或者直接跳进某一场演出的夜晚。</p>' +
      '<div class="outro-actions">' +
      '<button type="button" class="btn btn-primary btn-lg" id="homeBlindbox">抽一首</button>' +
      '<button type="button" class="btn btn-plate btn-lg" id="homeRandomLive2">↻ 随机一场演出</button>' +
      '<a class="btn btn-plate btn-lg" href="' + C.buildHash('about') + '">关于岁己 →</a>' +
      '</div></div></section>';
  }

  /* ── 渲染 ─────────────────────────────────────────────────────── */
  function render(params, container) {
    var S = D.stats();
    var span = S.first.slice(0, 7).replace('-', '.') + ' — ' + S.last.slice(0, 7).replace('-', '.');

    document.documentElement.classList.add('is-home');

    container.innerHTML =
      stageSection(S, span) +
      bandSection(S) +
      figuresSection(S) +
      stagesSection() +
      reunionSection() +
      hitsSection() +
      outroSection(S) +
      railSection();

    bindScroll();
    bindRail(container);
    mountStage(container);

    /* 数字卡：进入视口才滚数字 */
    var nums = C.$$('[data-count]', container);
    if (window.IntersectionObserver && !reduced()) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          countUp(en.target, parseInt(en.target.dataset.count, 10) || 0, 1100);
          io.unobserve(en.target);
        });
      }, { threshold: 0.4 });
      nums.forEach(function (n) { io.observe(n); });
    }

    /* 堆叠卡不进揭示队列：五张卡叠在一起，淡入期间下层的数字会透上来
       （CSS 侧也做了兜底，这里直接不挂 observer，省掉五个监听）。 */
    C.reveal(container, '.stage-row, .reunion-row, .hit-row, .outro-inner', 8);

    /* 随机一场演出（两处入口） */
    C.$$('#homeRandomLive, #homeRandomLive2', container).forEach(function (b) {
      b.addEventListener('click', function () {
        var day = D.randomDay(null);
        if (day) C.go('live', {}, day);
      });
    });

    var draw = container.querySelector('#homeBlindbox');
    if (draw) draw.addEventListener('click', function () {
      if (C.openBlindbox) C.openBlindbox();
    });

    /* 金曲行：悬停亮出封面（真实封面，没有就不亮） */
    C.$$('.hit-row[data-art]', container).forEach(function (row) {
      var holder = row.querySelector('.hr-art');
      var img = null;
      row.addEventListener('pointerenter', function () {
        if (!img) {
          img = new Image();
          img.alt = '';
          img.decoding = 'async';
          img.src = row.dataset.art;
          holder.appendChild(img);
        }
        row.classList.add('is-art');
      });
      row.addEventListener('pointerleave', function () { row.classList.remove('is-art'); });
    });
  }

  /* ── 挂载三维舞台（失败就保持 CSS 兜底）───────────────────────── */
  function mountStage(container) {
    var canvas = container.querySelector('.stage-canvas');
    var hero = container.querySelector('.stage-fallback-art');
    if (!canvas) return;
    var covers = D.songs().filter(function (s) { return !!s.art; })
      .map(function (s) { return { name: s.name, art: s.art }; });
    if (!covers.length) return;

    import('./assets/home/stage.js').then(function (mod) {
      if (!document.getElementById('homeStage')) return;   /* 已经换页了 */
      try {
        stage = mod.createStage({
          canvas: canvas,
          covers: covers,
          heroSrc: hero ? hero.getAttribute('src') : 'assets/sui-fullbody.webp',
          mobile: isNarrow(),
          reduced: reduced(),
        });
      } catch (e) {
        stage = null;
      }
      if (stage) {
        container.querySelector('.stage').classList.add('is-3d');
        window.__homeStage = stage;      /* 调试探针：只读 */
        startHeroRotate();
        onScroll();
      }
    }).catch(function () { stage = null; });
  }

  /* ── 立绘轮换 ────────────────────────────────────────────────────
     首页主视觉只在 heroArt 的前两张之间轮（2026-12-05 起就是
     「完整立绘 ⇄ 上半身特写」）。节奏沿用 v3 的 5.6s：
     够看清一张，又不至于让人以为页面卡住了。
     减弱动效时**不轮换**：那类用户明确要求少动，而且 swap 淡入淡出
     在 reduced 下是直接跳变，切过去只会更刺眼。 */
  var HERO_EVERY = 5600;
  var heroTimer = 0;
  var heroIdx = 0;

  function startHeroRotate() {
    stopHeroRotate();
    var list = (window.SUI.heroArt || []).slice(0, 2);   /* 只轮前两张 */
    if (reduced() || list.length < 2) return;
    heroIdx = 0;
    heroTimer = window.setInterval(function () {
      if (!stage || document.hidden) return;
      heroIdx = (heroIdx + 1) % list.length;
      stage.setHero(list[heroIdx]);
    }, HERO_EVERY);
  }

  function stopHeroRotate() {
    if (heroTimer) { window.clearInterval(heroTimer); heroTimer = 0; }
  }

  C.registerView('home', { render: render, page: 'home', bare: true });
})();
