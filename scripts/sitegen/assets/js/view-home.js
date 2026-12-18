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
  var railChapter = null;    /* 轨当前所在章节，留给滚动中的几何判色用 */

  /* 同一次浏览保持印章不变，同标签页刷新避开上一枚。 */
  var stamp;
  function stageStamp() {
    if (stamp) return stamp;
    var choices = ['halo', 'wing', 'cookie'];
    try {
      var last = sessionStorage.getItem('sui-stage-stamp');
      choices = choices.filter(function (name) { return name !== last; });
    } catch (e) { /* 禁用存储时仍可随机 */ }
    stamp = choices[Math.floor(Math.random() * choices.length)];
    try { sessionStorage.setItem('sui-stage-stamp', stamp); } catch (e) {}
    return stamp;
  }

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
      /* 03 黑底铺到视口右缘后，轨压在黑块上的那一段要跟着反色；
         黑块只有一截高，滚动中每帧按矩形判一次（只写变化）。 */
      if (railChapter) railTone(railChapter);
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
    unbindFigures();
    unbindScroll();
    if (stage) { try { stage.destroy(); } catch (e) { /* 忽略 */ } stage = null; }
    window.__homeStage = null;          /* 调试探针不留悬空引用 */
    document.documentElement.classList.remove('is-home');
    railChapter = null;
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
      '<img class="stage-fallback-art" src="' + esc(art) + '" alt="" decoding="async">' +
      '</div>' +
      '<div class="stage-vignette" aria-hidden="true"></div>' +

      '<div class="stage-hud">' +
      '<div class="hud-row hud-top">' +
      '<span class="hud-code">ARCHIVE 01 <em>/ 08</em></span>' +
      '<span class="hud-sep"></span>' +
      '<span class="hud-en">COVER</span>' +
      '<span class="hud-gap"></span>' +
      /* v6：数字与标签拆成两层（<b> 数值 / <i> 标签），才能让数字真正可读 ——
         原来 12px 一行「1,175 首收录」，在 1440 屏上要凑近才看得清，
         而它恰恰是首屏最重要的两个事实。 */
      '<span class="hud-stat"><b>' + D.fmtInt(S.total) + '</b><i>首收录</i></span>' +
      '<span class="hud-stat"><b>' + D.fmtInt(S.performances) + '</b><i>次演唱</i></span>' +
      '</div>' +

      '<h1 class="stage-title" aria-label="岁己SUI 歌单档案">' +
      '<span class="t-line t-a"><i>岁</i><i>己</i></span>' +
      '<span class="t-line t-b"><i>S</i><i>U</i><i>I</i></span>' +
      '<span class="t-sub">歌单档案<span class="sui-imprint" aria-hidden="true">' +
      '<span class="sui-imprint-art" data-sui-print="' + stageStamp() + '"></span></span></span>' +
      '</h1>' +

      '<div class="hud-row hud-bottom">' +
      '<div class="stage-anchor">' +
      '<span class="anchor-num" id="homeAnchor">' + D.fmtInt(S.days) + '</span>' +
      '<span class="anchor-label">场演出<i class="mono">' + esc(span) + '</i></span>' +
      '</div>' +
      '<p class="stage-lede">完整收录每一次演唱、每一首歌。<br>' +
      '从 2022 年 9 月的第一场，到昨天。</p>' +
      '<div class="stage-actions">' +
      '<button type="button" class="btn btn-primary btn-lg" id="homeRandomLive">随机演出</button>' +
      '<a class="btn btn-plate btn-lg" href="' + C.buildHash('songs') + '">浏览曲库</a>' +
      '<button type="button" class="btn btn-plate btn-lg" id="stageBlindbox">盲盒抽歌</button>' +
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

  /* ── 轨的配色要跟着背景走 ────────────────────────────────────────
     轨是 position:fixed，压在页面最右侧的一条背景上，而首页右侧会依次出现：
       · 00 舞台（整屏黑场）
       · 01 五张数字卡 —— 第 2、4 张是黑场卡（nth-child(even)）
       · 05 收尾（整屏黑场）
     深灰刻度（--ink-3）落在黑底上等于看不见。这里按「此刻压的是什么」切 on-plate
     （黑底上换成 --plate-ink-3 / 选中 --gold）。切换前先比对，避免每帧写 class。 */
  function railTone(id) {
    if (id) railChapter = id;
    var rail = document.querySelector('.ch-rail');
    if (!rail) return;
    var onPlate = railChapter === 'homeStage' || railChapter === 'ch-05' ||
                  (railChapter === 'ch-01' && figs.idx >= 0 && figs.idx % 2 === 1);
    /* 03 的黑底满幅出血到视口右缘，轨那一段就压在黑块上。
       黑块只占章节上半截，不能按章节一刀切反色（滚到下面的浅色列表
       会变成浅底上的浅字）——按轨中心是否落在黑块矩形里判。 */
    if (!onPlate && railChapter === 'ch-03') {
      var best = document.querySelector('.reunion-best');
      if (best) {
        var bb = best.getBoundingClientRect();
        var rb = rail.getBoundingClientRect();
        var cy = (rb.top + rb.bottom) / 2;
        onPlate = cy >= bb.top && cy <= bb.bottom;
      }
    }
    if (rail.classList.contains('on-plate') === onPlate) return;
    rail.classList.toggle('on-plate', onPlate);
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
        /* 轨的颜色要跟「它此刻压在什么上」一致（黑场段 / 黑场卡都要反色） */
        railTone(id);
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

  /* ── 01 数字：滚轮分页（一格滚轮 = 整整一页）─────────────────────
     五张卡是 sticky 堆叠，原来是纯原生滚动：一格滚轮滚多少算多少，手指一滑
     就掠过两三张、一张都没读完。现在改成受控翻页：

       · 进了卡片区，滚轮事件一律 preventDefault，去哪一张由这里决定；
       · 每格滚轮只走一张卡，翻页动画期间 + 之后 180ms 缓冲期里再滚也只吞事件；
       · 最后一张停稳后再往下 = 把滚轮交还浏览器（不 preventDefault），
         第一张再往上同理。交还之后只要没退出卡片区，转回来仍先落到最近那张。

     **从首页起始屏到第一张卡的那一下是整段过场**（见下面 figIntro）：舞台段
     自带 1502px 推进跨度，一格一格滚要 26 格才进得来，中途停下什么都读不到。
     所以「进入 01」被收成「一格滚轮 → 播完整段 → 直接落到第一张卡」，
     期间滚轮全部吞掉。

     ⚠️ 交还必须是一个**方向状态**（releaseDown / releaseUp），不是一次性动作：
       放行之后紧接着的那一格如果又进接管分支，就会把页面拽回原来那张 —— 表现成
       「往下走一路顺畅，想往上一格都退不回去」。两个标记各管一个方向，
       并且**只在「方向反过来」时清**（往下滚过最后一张的放行只挡往下，不挡往上）。

     位置一律现算、不存状态。`.stack` 不是 sticky（只有卡片是），它的文档位置
     任何时候都准；卡片高度与 margin 也不受 sticky 影响。所以
       目标位置_i = stackTop + Σ(前面各卡高度 + 下边距) − 这张卡的 sticky top
     在任何滚动位置、任何窗口尺寸下都成立（sticky top 由 computed style 直接给 px）。
     ⚠️ 步长天然不等（每张卡高 = 100vh − 顶栏 − i×1.6rem），必须逐张算，
     不能「索引 × 一个常数」—— 1440×900 实测是 844 / 818 / 793 / 767。 */
  var FIG_TWEEN = 620;                 /* 单次翻页时长（ms） */
  var FIG_LOCK = FIG_TWEEN + 180;      /* 缓冲期：这段时间内再滚也不换卡 */
  var FIG_INTRO_MIN = 620;             /* 起始屏过场：最短（已经贴着第一张卡时） */
  var FIG_INTRO_MAX = 1500;            /* 起始屏过场：最长（从首页顶端出发） */

  var figs = {
    el: null, cards: [], targets: [], idx: -1,
    engaged: false, releaseDown: false, releaseUp: false,
    lockUntil: 0, raf: 0, busy: false, intro: false
  };

  function figTargets() {
    var stack = figs.el && figs.el.querySelector('.stack');
    if (!stack) return [];
    var run = stack.getBoundingClientRect().top + window.scrollY;
    var out = [];
    for (var i = 0; i < figs.cards.length; i++) {
      var c = figs.cards[i];
      var cs = window.getComputedStyle(c);
      out.push(Math.round(run - (parseFloat(cs.top) || 0)));
      run += c.getBoundingClientRect().height + (parseFloat(cs.marginBottom) || 0);
    }
    return out;
  }

  /* 关掉 CSS 的 scroll-behavior:smooth 再滚 —— 否则每一帧 scrollTo 都会自己
     起一段平滑动画，和这里的缓动叠加成「抖着走」。
     ⚠️ 只在**一段动画的首尾各改一次**，不要每帧都改：每帧改一次等于每秒 60 次
     内联样式失效 + 重算，实测就是滚轮时偶发的那一下「抽动」。改完一定要还回去，
     否则站内别的跳转会失去平滑滚动（`C.scrollY` 也依赖这个属性）。 */
  var smoothOff = false;
  function figSmooth(on) {
    var de = document.documentElement;
    if (on) {
      if (smoothOff) return;
      de.style.scrollBehavior = 'auto';
      smoothOff = true;
    } else if (smoothOff) {
      /* 还原成「空」= 回到 CSS 里的 scroll-behavior:smooth。
         不存原值：万一这段动画撞上 C.scrollY 的临时 auto，存下来的会是 auto，
         还回去就把全站的平滑滚动永久关掉了。 */
      de.style.scrollBehavior = '';
      smoothOff = false;
    }
  }
  /* 一次性滚到位（补位 / 尺寸变化后校准用）：开 auto → 滚 → 立刻还原 */
  function figScroll(top) {
    figSmooth(true);
    window.scrollTo(0, top);
    figSmooth(false);
  }

  function figSeek(to, dur, done) {
    if (figs.raf) { cancelAnimationFrame(figs.raf); figs.raf = 0; }
    var from = window.scrollY;
    var dist = to - from;
    if (!dur || Math.abs(dist) < 1) {
      figScroll(to);
      figs.busy = false;
      if (done) done();
      return;
    }
    var start = 0;
    figs.busy = true;
    figSmooth(true);                       /* 整段动画只在开头关一次平滑滚动 */
    figs.raf = requestAnimationFrame(function step(now) {
      if (!start) start = now;
      var k = Math.min(1, (now - start) / dur);
      var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;   /* easeInOutCubic */
      window.scrollTo(0, from + dist * e);
      if (k < 1) { figs.raf = requestAnimationFrame(step); return; }
      figs.raf = 0;
      window.scrollTo(0, to);               /* 收尾对齐，不留半像素 */
      figSmooth(false);                     /* 收尾这一次还回去 */
      figs.busy = false;
      if (done) done();
    });
  }

  /* ── 起始屏 → 第一张卡：一格滚轮播完整段过场 ────────────────────────
     舞台段自带 1502px 的推进跨度（`--p` 0→1），加上舞台滑出到第一张卡还有
     1063px，原生滚要滚 26 格才进得去。中途停下既看不完镜头推进，也读不到
     任何数据 —— 所以把「进入 01 数字」这一下收成一整段过场：

       · 一次滚轮触发，滚轮事件在整段期间一律 preventDefault 吞掉；
       · 用 rAF 直接推 scrollTo，`--p` 与 WebGL 推进跟着滚动同步走，不是另起一套；
       · 落点 = 第一张卡的 sticky 位（当场现算），到位才算 `engaged`；
       · 触控板一次滑动会连发十几个 wheel，靠 `figs.intro` 挡住，绝不会多翻一张。

     ⚠️ **只接管向下**。向上退出仍走原生逐格（第一张再往上 = releaseUp 放行）。
       改成「一格倒放回首页顶端」会撞到「连续四格逐格退出去」那条手感与断言。 */
  function figIntro(to, done) {
    var from = window.scrollY;
    var dist = to - from;
    if (dist <= 1) {
      if (done) done();
      return;
    }
    /* 时长按距离给：顶端出发 ≈1500ms，贴着卡出发 ≈620ms。
       再长读作「等它」，再短读作「瞬移」——1500ms 里前 58% 是镜头穿过封面墙，
       后 42% 是舞台向上滑出、01 从下方顶上来。 */
    var dur = Math.round(Math.min(FIG_INTRO_MAX,
                                  Math.max(FIG_INTRO_MIN, 500 + dist * 0.38)));
    if (figs.raf) { cancelAnimationFrame(figs.raf); figs.raf = 0; }
    var start = 0;
    figs.intro = true;
    figs.busy = true;
    figs.lockUntil = performance.now() + dur + FIG_LOCK;
    figSmooth(true);
    /* 缓动用对称 sine，不用 easeInOutCubic：cubic 的导数从 0 起，起步头 5% 的时间
       只走 0.6% 的距离（1500ms 里前 80ms 几乎不动），读作「滚了没反应」。
       sine 的起步速度是平均值的 1.57 倍，两端又都不生硬 —— 镜头推进正合适。 */
    figs.raf = requestAnimationFrame(function step(now) {
      if (!start) start = now;
      var k = Math.min(1, (now - start) / dur);
      var e = (1 - Math.cos(Math.PI * k)) / 2;
      window.scrollTo(0, from + dist * e);
      if (k < 1) { figs.raf = requestAnimationFrame(step); return; }
      figs.raf = 0;
      window.scrollTo(0, to);              /* 收尾对齐，不留半像素 */
      figSmooth(false);
      figs.intro = false;
      figs.busy = false;
      if (done) done();
    });
  }

  /* 最近的卡按**距离**取，不按「已经过了哪张」：从下方接近时用户可能正好停在
     两张之间（第 4 张已压上来 80px），按「过了哪张」会算成第 3 张，一眼看错。 */
  function figNearest(y) {
    var t = figs.targets, best = 0, bd = Infinity;
    for (var i = 0; i < t.length; i++) {
      var d = Math.abs(t[i] - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* 数字逐张滚：分页时不挂 IntersectionObserver —— 五张卡叠在同一处，
     IO 会在进入时把五个数字一起放完，翻到第五张时已经没有数字可滚了。 */
  function figCount(i) {
    var c = figs.cards[i];
    if (!c) return;
    var n = c.querySelector('[data-count]');
    if (!n || n.dataset.counted) return;
    n.dataset.counted = '1';
    countUp(n, parseInt(n.dataset.count, 10) || 0, 900);
  }

  function figStep(i) {
    var last = figs.cards.length - 1;
    i = Math.max(0, Math.min(last, i));
    figs.targets = figTargets();         /* 翻之前校一次，防止期间尺寸变过 */
    figs.idx = i;
    railTone('ch-01');                   /* 是黑场卡就切亮色刻度 */
    figs.lockUntil = performance.now() + FIG_LOCK;
    figSeek(figs.targets[i], FIG_TWEEN, function () { figCount(i); });
  }

  function figEngage(y) {
    figs.targets = figTargets();
    var i = figNearest(y);
    figs.engaged = true;
    figs.idx = i;
    railTone('ch-01');
    var off = y - figs.targets[i];
    if (Math.abs(off) > 1) {
      /* 补位**一律走动画，不许瞬移**：以前 |off| ≤ 240 直接 scrollTo，
         进卡片区那一下就是硬跳 100~240px，滚轮上读作「抽了一下」。
         时长按距离给，最远也就 420ms（比一次翻页略短，读作「吸过来」）。 */
      figSeek(figs.targets[i], Math.min(420, 140 + Math.abs(off) * 0.55),
              function () { figCount(i); });
    } else {
      figCount(i);
    }
    return off;              /* 要补的位移量：只有真补了，这一格滚轮才算「用掉」 */
  }

  function figOnWheel(e) {
    if (!figs.el) return;
    if (e.ctrlKey || e.metaKey) return;                    /* 捏合缩放交给浏览器 */
    /* 页面被锁滚动 = 有弹层打开，这一格滚轮属于弹层内部，一律不接管。
       ⚠️ **两种锁法都要认**：模态（components.js）设的是内联 `style.overflow`，
       全局检索面板（palette.js）走的是 `html.is-pal body { overflow:hidden }` 这条 CSS，
       内联是空的。以前只判内联，于是面板里往下翻搜索结果会落进下面的分支，
       在起始屏就播「起始屏 → 01」那一整段 1500ms 过场（页面在面板背后偷偷跳走），
       进了卡片区则变成换卡 —— 表现就是「搜索框里滚一下，首页自己翻页了」。 */
    if (document.body.style.overflow === 'hidden') return;
    if (document.documentElement.classList.contains('is-pal')) return;
    var tg = e.target;
    /* `.pal` = 检索面板根节点：将来就算面板不锁 body，落在它里面的滚轮也不许接管 */
    if (tg && tg.closest && tg.closest('.overlay, #playerPanel, .ch-rail, .pal')) return;

    var d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);       /* 行模式换算成 px */
    if (e.deltaMode === 2) d = e.deltaY * window.innerHeight;   /* 页模式 */
    if (!d) return;

    /* 过场进行中：一格都不许穿透。这一道必须在分支之前 —— 过场期间
       `figs.engaged` 还是 false，下一格会又落进「进入 01」那条，把动画从
       半路重启（距离变短、时长变短 → 读作「卡一下又加速」）。 */
    if (figs.intro) { e.preventDefault(); return; }

    var dir = d > 0 ? 1 : -1;
    var ad = Math.abs(d);
    var y = window.scrollY;
    var t = figs.targets;
    if (t.length < 2) return;
    var t0 = t[0], tEnd = t[t.length - 1], last = t.length - 1;

    /* 方向一反过来，就把上一次的放行取消掉：往下滚过最后一张后的放行只挡往下，
       往上滚过第一张后的放行只挡往上。 */
    if (dir < 0) { figs.releaseDown = false; } else { figs.releaseUp = false; }

    /* ① 还没接管：判断这一格会不会把我们带进卡片区 */
    if (!figs.engaged) {
      if (figs.releaseDown && dir > 0) return;             /* 刚放开往下，别再抢回来 */
      if (figs.releaseUp && dir < 0) return;               /* 刚放开往上，别再抢回来 */

      /* ⓪ 起始屏（还在舞台段里）往下滚一格 = 播完整段过场，直接落到第一张卡。
         它必须排在下面「这一格够不够到 t0」那条判据之前：那条要一格一格凑，
         从顶端出发要 26 格；这里一格就够。 */
      if (dir > 0 && y < t0 - 8) {
        e.preventDefault();
        figs.idx = 0;
        figIntro(t0, function () {
          /* 过场期间字体/视口可能变过，落点以**新**目标为准 */
          figs.targets = figTargets();
          figs.engaged = true;
          figs.idx = 0;
          railTone('ch-01');
          figs.releaseDown = false;
          figs.lockUntil = performance.now() + FIG_LOCK;
          var off = window.scrollY - figs.targets[0];
          if (Math.abs(off) > 1) {
            /* 目标挪了：再走一小段补齐（不瞬移） */
            figSeek(figs.targets[0], 220, function () { figCount(0); });
          } else {
            figCount(0);
          }
        });
        return;
      }
      /* 只有**这一格能把我们带进卡片区**才接管，方向与所在侧必须一致：
         ⚠️ 向上那一路不能写成 `y - ad - 8 <= tEnd` 就完事 —— 卡片区**上方**
         同样满足这个式子，结果在首页顶部往上一滚就被拽进第一张卡，怎么滚都
         上不去（实测 y 0 → 2562）。向下那一路同理，落到卡片区下方时不能往回吸。 */
      var entering = false;
      if (y >= t0 - 8 && y <= tEnd + 8) {
        entering = true;                                   /* 已在区间内（滚动条 / 键盘挪来的） */
      } else if (dir > 0 && y < t0) {
        entering = y + ad + 8 >= t0;                       /* 在区上方：这一格够不够到第一张 */
      } else if (dir < 0 && y > tEnd) {
        entering = y - ad - 8 <= tEnd;                     /* 在区下方：这一格够不够到最后一张 */
      }
      if (!entering) return;
      var off = figEngage(y);
      /* 这一格得先补位移（还没停到卡上）就吃掉它；已经正好停在某张卡上，
         就当作普通翻页继续往下走 —— 否则「点章节导航过来再滚一下」会白滚一格。 */
      if (Math.abs(off) > 1) {
        figs.lockUntil = performance.now() + FIG_LOCK;
        e.preventDefault();
        return;
      }
    }

    /* ② 已接管：缓冲期内只吞事件，不换卡 */
    var now = performance.now();
    if (figs.busy || now < figs.lockUntil) { e.preventDefault(); return; }

    if (dir > 0) {
      if (figs.idx >= last) {                              /* 最后一张看完 → 交还原生滚动 */
        figs.engaged = false;
        figs.releaseDown = true;
        return;                                            /* 不 preventDefault */
      }
      e.preventDefault();
      figStep(figs.idx + 1);
    } else {
      if (figs.idx <= 0) {                                 /* 第一张再往上 → 交还原生滚动 */
        figs.engaged = false;
        figs.idx = -1;
        figs.releaseUp = true;                             /* 往后向上那几格别再抢回来 */
        return;
      }
      e.preventDefault();
      figStep(figs.idx - 1);
    }
  }

  function figOnScroll() {
    if (!figs.el || figs.targets.length < 2) return;
    var y = window.scrollY;
    var t0 = figs.targets[0];
    var tEnd = figs.targets[figs.targets.length - 1];
    /* 放行标记（releaseDown）只在「回到卡片区上方」时清掉。
       ⚠️ 千万别在「滚过最后一张」时清：那正是刚放开的瞬间，一清就会被下一格
       滚轮重新接管、把页面拽回第五张 —— 表现为「怎么滚都滚不出去」。 */
    if (y <= t0 - 8) {
      figs.engaged = false;
      figs.releaseDown = false;
    } else if (y > tEnd + 40) {
      figs.engaged = false;                 /* 已经滚到下一章：只清接管状态 */
      figs.releaseUp = false;               /* 已经落到卡片区下方，向上放行也用不上了 */
    }
    /* 用户用滚动条 / 键盘把位置挪了（不是我们翻的）：把序号跟着校准，
       否则下一格滚轮会从旧序号开始算，跳一张。翻页动画进行中不算。 */
    /* 用户用滚动条 / 键盘把位置挪了（不是我们翻的）：把序号跟着校准，
       否则下一格滚轮会从旧序号开始算，跳一张。翻页动画进行中不算。
       ⚠️ 停顿在卡片区里也要刷一次轨的配色 —— 拖滚动条进来时 engaged 一直是 false，
       只在 engaged 分支里刷会让黑场卡上的刻度留在深灰（压黑底看不见）。 */
    if (!figs.busy && figs.cards.length) {
      var inZone = y >= t0 - 8 && y <= tEnd + 8;
      if (figs.engaged || inZone) figs.idx = figNearest(y);
      if (inZone) railTone('ch-01');
    }
  }

  function figOnResize() {
    if (!figs.el) return;
    figs.targets = figTargets();
    if (figs.engaged && figs.idx >= 0) figScroll(figs.targets[figs.idx]);
  }

  function bindFigures(container) {
    var sec = container.querySelector('.sec-figures');
    if (!sec) return false;
    /* 只在「精确指针 + 够宽 + 没开减弱动效」时接管滚轮：
       触屏不拦 —— swipe 本来就是一张一屏，硬接管要跟惯性滚动打架；
       减弱动效那批用户明确不想被页面带着走，保持原生滚动。 */
    if (reduced() || isNarrow()) return false;
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
    var cards = C.$$('.stack-card', sec);
    if (cards.length < 2) return false;

    figs.el = sec;
    figs.cards = cards;
    figs.idx = -1;
    figs.engaged = false;
    figs.releaseDown = false;
    figs.releaseUp = false;
    figs.busy = false;
    figs.intro = false;
    figs.targets = figTargets();

    window.addEventListener('wheel', figOnWheel, { passive: false });
    window.addEventListener('scroll', figOnScroll, { passive: true });
    window.addEventListener('resize', figOnResize, { passive: true });
    /* 字体换上来后卡片高度会变，目标位置跟着重算一次 */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(figOnResize);
    window.__homeFigs = {                  /* 调试探针：只读，验收脚本靠它断状态 */
      get: function () {
        return { bound: true, idx: figs.idx, engaged: figs.engaged, busy: figs.busy,
                 intro: figs.intro,
                 releaseDown: figs.releaseDown, releaseUp: figs.releaseUp,
                 targets: figs.targets.slice() };
      }
    };
    return true;
  }

  function unbindFigures() {
    if (!figs.el) return;
    window.removeEventListener('wheel', figOnWheel);
    window.removeEventListener('scroll', figOnScroll);
    window.removeEventListener('resize', figOnResize);
    if (figs.raf) { cancelAnimationFrame(figs.raf); figs.raf = 0; }
    figSmooth(false);                       /* 动画中途离场也要把平滑滚动还回去 */
    window.__homeFigs = null;               /* 探针不留悬空引用 */
    figs.el = null; figs.cards = []; figs.targets = []; figs.idx = -1;
    figs.engaged = false; figs.releaseDown = false; figs.releaseUp = false;
    figs.busy = false; figs.intro = false;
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
    var paged = bindFigures(container);     /* 滚轮分页接管（触屏/减弱动效返回 false） */
    mountStage(container);

    /* 数字卡：进入视口才滚数字。
       分页接管时**只给第一张挂 IO** —— 第一张在滚轮真正接管之前就先进入视口了，
       这时就该开始滚数；若也交给 pager，会在第一格滚轮时把已经显示终值的数字
       清零重滚一遍（实测肉眼可见）。其余四张由 figCount 翻到时才滚。
       触屏/减弱动效没有 pager，仍按原来的视口判据全挂。 */
    var nums = C.$$('[data-count]', container);
    if (window.IntersectionObserver && !reduced()) {
      var watch = paged ? C.$$('.stack-card:first-child [data-count]', container) : nums;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          countUp(en.target, parseInt(en.target.dataset.count, 10) || 0, 1100);
          en.target.dataset.counted = '1';      /* 与 figCount 共用去重标记 */
          io.unobserve(en.target);
        });
      }, { threshold: 0.4 });
      watch.forEach(function (n) { io.observe(n); });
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

    container.querySelector('#stageBlindbox').addEventListener('click', C.openBlindbox);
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
      .map(function (s) { return { name: s.name, art: s.art, wall: s.wall || '' }; });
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
