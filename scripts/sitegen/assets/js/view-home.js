/* ═══════ 视图：首页（v5 · 整屏舞台）═══════
   版面逻辑：首页不再是「一页内容」，而是一场**从门口走到档案库深处**的参观。

     00 舞台 STAGE      整屏三维：环形封面墙 + 立绘。滚动 = 镜头往前走。
     01 最近演唱、02 主题歌单
     03 数字 FIGURES    五张满屏卡片逐张叠起（sticky 堆叠），每张一个巨型数字。
     04 抽歌 BLIND BOX  收尾：抽一首 / 随机一场。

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
  let releaseIntro;
  function bindIntro() {
    const hero = document.getElementById('homeStage');
    const news = document.getElementById('homeNews');
    const pin = hero.querySelector('.stage-pin');
    const head = document.querySelector('.site-head');
    const events = new AbortController();
    const { signal } = events;
    let frame = 0, until = 0, touch, captured = false;
    function cancel() {
      cancelAnimationFrame(frame);
      frame = until = 0;
      touch = null;
      captured = false;
    }
    function blocked(e) {
      return e.defaultPrevented || e.ctrlKey || e.metaKey ||
        document.body.style.overflow === 'hidden' || document.documentElement.classList.contains('is-pal') ||
        e.target.closest?.('.overlay, #playerPanel, .pal, .ch-rail, .site-head, .queue-drawer');
    }
    function advance(e) {
      if (!e.cancelable || blocked(e)) return false;
      const now = performance.now();
      if (frame || now < until) {
        e.preventDefault();
        until = now + 110;
        return true;
      }
      const from = window.scrollY;
      if (from > 4 && from >= hero.offsetHeight - pin.offsetHeight) return false;
      const span = Math.max(1, hero.offsetHeight - pin.offsetHeight);
      const target = news.getBoundingClientRect().top + from - head.offsetHeight -
        Math.min(48, window.innerHeight * .05, news.getBoundingClientRect().top - hero.getBoundingClientRect().bottom);
      if (target <= from) return false;
      e.preventDefault();
      const duration = reduced() ? 0 : 1050;
      function tick(time) {
        const t = duration ? Math.min(1, Math.max(0, (time - now) / duration)) : 1;
        // Finish the pinned artwork before moving the next section into place.
        const x = t < .55 ? t / .55 : (t - .55) / .45;
        const ease = x * x * (3 - 2 * x);
        // Match velocity across the sticky boundary so the transition never pauses.
        const speed = Math.min(span - from, target - span);
        const y = t === 1 ? target : t < .55 ?
          from + (span - from) * ease - .55 * speed * x * x * (1 - x) :
          span + (target - span) * ease + .45 * speed * x * (1 - x) ** 2;
        window.scrollTo({top:y, behavior:'instant'});
        frame = t < 1 ? requestAnimationFrame(tick) : 0;
        if (!frame) until = Math.max(until, now + 110);
      }
      tick(now);
      return true;
    }
    window.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || blocked(e)) return;
      if (e.deltaY < 0) cancel();
      else advance(e);
    }, {passive:false, signal});
    hero.addEventListener('touchstart', e => {
      captured = false;
      touch = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive:true, signal});
    hero.addEventListener('touchmove', e => {
      if (!touch || e.touches.length !== 1) return;
      if (captured) { if (e.cancelable) e.preventDefault(); return; }
      const dy = touch.clientY - e.touches[0].clientY;
      if (dy > 5 && dy > Math.abs(touch.clientX - e.touches[0].clientX)) captured = advance(e);
    }, {passive:false, signal});
    for (const type of ['keydown','pointerdown','resize','click']) {
      window.addEventListener(type, cancel, {signal, capture:true});
    }
    releaseIntro = () => { cancel(); events.abort(); };
  }

  function onScroll() {
    if (rafId) return;
    rafId = requestAnimationFrame(function () {
      rafId = 0;
      var hero = document.getElementById('homeStage');
      if (!hero) return;
      var r = hero.getBoundingClientRect();
      var pin = hero.querySelector('.stage-pin');
      var span = Math.max(1, r.height - (pin ? pin.offsetHeight : window.innerHeight));
      var p = Math.min(1, Math.max(0, (pin.getBoundingClientRect().top - r.top) / span));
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

  let releaseLight;
  function teardown() {
    releaseLight?.(); releaseLight = null;
    releaseRail?.(); releaseRail = null;
    unbindFigures();
    releaseIntro?.(); releaseIntro = null;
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


  /* ── 00 舞台 ──────────────────────────────────────────────────── */
  const skies = {auto:'随时间', day:'晴昼', sunset:'晚霞', night:'星夜'};
  function lightMode() {
    try {
      const mode = localStorage.getItem('sui-stage-light');
      if (Object.hasOwn(skies,mode)) return mode;
    } catch (_) {}
    return 'auto';
  }
  function lightAt(mode) {
    const hour = new Date().getHours();
    return mode !== 'auto' ? mode : hour < 6 || hour >= 21 ? 'night' : hour >= 17 ? 'sunset' : 'day';
  }

  function skyline() {
    const stars = Array.from({length:83}, (_,i) => {
      const x = (i*137)%990, y = (i*i*17+31)%480;
      return i%9 ? `<circle cx="${x}" cy="${y}" r="${.55+i%3*.43}"/>` :
        `<path transform="translate(${x} ${y})" d="M0-9L1-1 7 0 1 1 0 9-1 1-7 0-1-1Z"/>`;
    }).join('');
    return `<svg class="stage-sky" viewBox="0 0 1000 720" preserveAspectRatio="none">
      <g class="sky-stars" fill="#fae9c5">${stars}
        <path d="M62 190l95-72 74 15 48-52 130 19M760 66l60 70 52-19 85 60" fill="none" stroke="currentColor" opacity=".45"/>
      </g>
      <g class="sky-clouds" fill="currentColor">
        <path d="M8 146Q80 142 91 125Q106 113 148 118Q188 79 239 111Q290 112 340 149Z"/>
        <path d="M655 235Q706 216 732 219Q801 156 869 196Q889 185 917 201L1000 219V237Z"/>
        <path d="M721 261L980 246 948 256ZM81 164L370 157 186 169Z"/>
      </g>
      <g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
        <path d="M178 202q14-4 22 7q3-14 25-18M232 178q9 0 14 6q4-10 14-11M138 221q8-3 13 3q2-8 12-11"/>
      </g>
      <g class="sky-hills">
        <path fill="currentColor" opacity=".35" d="M0 480L96 453L138 468L243 418L328 476L465 440L652 491L777 404L829 431L940 374L1000 395V720H0Z"/>
        <path fill="#151824" d="M0 507L73 462L201 514L293 492L455 542L587 523L766 466L835 475L1000 432V720H0Z"/>
        <path fill="currentColor" opacity=".42" d="M0 535H1000V538H0ZM110 545h221v1H110ZM812 552h164v2H812ZM866 560h42v1h-42Z"/>
      </g>
    </svg><span class="sky-orb"></span>`;
  }

  function stageSection(S, span, intro) {
    var art = 'assets/home/vocal.webp';
    const mode = lightMode();
    const light = lightAt(mode);
    return '<section class="stage" data-light="' + light + '" id="homeStage" style="--p:0">' +
      '<div class="stage-pin">' +
      '<canvas class="stage-canvas" aria-hidden="true"></canvas>' +
      '<div class="stage-print" aria-hidden="true">' +
      '<div class="stage-beam"></div>' + skyline() +
      '<svg class="stage-feather" viewBox="0 0 96 48" fill="currentColor"><path d="M3 44Q35 33 42 14Q61 -1 94 3Q85 20 70 26L77 19L64 29Q53 35 36 34L46 28L30 34L4 46Z"/><path d="M9 43Q46 30 81 9" stroke="var(--plate)" fill="none"/></svg>' +
      '<img class="stage-portrait" src="' + esc(art) + '" alt="" fetchpriority="high" decoding="async">' +
      '</div>' +
      '<div class="stage-vignette" aria-hidden="true"></div>' +

      '<div class="stage-hud">' +
      '<div class="hud-row hud-top">' +
      '<span class="hud-code">ARCHIVE 01 <em>/ 08</em></span>' +
      '<span class="hud-sep"></span>' +
      '<a class="room-door" href="room/index.html">岁己的房间 ↗</a>' +
      '<label class="stage-light">舞台<select aria-label="舞台光景">' +
      Object.entries(skies).map(([id,name]) => '<option value="' + id + '"' + (mode === id ? ' selected' : '') + '>' + name + '</option>').join('') +
      '</select></label>' +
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
      '<a class="latest-show" href="' + C.buildHash('live', {}, S.last) + '">最近演唱 <b>' + esc(S.last.replaceAll('-', '.')) + ' →</b></a>' +
      '<div class="stage-actions">' +
      '<a class="btn btn-primary btn-lg" href="' + C.buildHash('songs', { section: 'list' }) + '">浏览曲库</a>' +
      '<button type="button" class="btn btn-plate btn-lg" id="homeRandomLive">随机演出</button>' +
      (intro ? '<button type="button" class="btn btn-plate btn-lg" id="introLink">第一次听</button>' :
        '<button type="button" class="btn btn-plate btn-lg" id="stageBlindbox">盲盒抽歌</button>') +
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
    { id: 'homeNews', no: '01', cn: '演唱' },
    { id: 'homeSets', no: '02', cn: '歌单' },
    { id: 'ch-01', no: '03', cn: '数字' },
    { id: 'ch-02', no: '04', cn: '抽歌' }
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
       · 03 五张数字卡 —— 第 2、4 张是黑场卡（nth-child(even)）
       · 04 收尾（整屏黑场）
     深灰刻度（--ink-3）落在黑底上等于看不见。这里按「此刻压的是什么」切 on-plate
     （黑底上换成 --plate-ink-3 / 选中 --gold）。切换前先比对，避免每帧写 class。 */
  function railTone(id) {
    var rail = document.querySelector('.ch-rail');
    if (!rail) return;
    var onPlate = id === 'homeStage' || id === 'ch-02' ||
                  (id === 'ch-01' && figs.idx >= 0 && figs.idx % 2 === 1);
    if (rail.classList.contains('on-plate') === onPlate) return;
    rail.classList.toggle('on-plate', onPlate);
  }

  let releaseRail;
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

    const sections = CHAPTERS.map(c => container.querySelector('#' + c.id)).filter(Boolean);
    const program = container.querySelector('.daily-program');
    let current, frame;
    function syncRail() {
      frame = 0;
      const middle = window.innerHeight / 2;
      const section = sections.filter(el => el.getBoundingClientRect().top <= middle).pop();
      const id = program && program.getBoundingClientRect().top <= middle &&
        section?.id === 'homeNews' ? 'homeSets' : section?.id || 'homeStage';
      if (id === current) return;
      current = id;
      items.forEach(b => {
        const on = b.dataset.target === id;
        b.classList.toggle('is-on', on);
        if (on) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
      railTone(id);
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(syncRail); }
    window.addEventListener('scroll', schedule, { passive:true });
    window.addEventListener('resize', schedule);
    releaseRail = () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
    schedule();
  }

  /* ── 03 数字：五张满屏卡逐张叠起 ─────────────────────────────── */
  function figuresSection(S) {
    var cards = [
      { n: S.performances, label: '演唱次数', en: 'PERFORMANCES', note: '每一首都算一次', href: null },
      { n: S.days, label: '演出场次', en: 'STAGES', note: '有歌单记录的夜晚', href: C.buildHash('insights') },
      { n: S.frequent, label: '常唱金曲', en: 'HITS · 5+', note: '唱过五次以上', href: C.buildHash('songs', { quick: 'frequent' }) },
      { n: S.occasional, label: '偶尔唱唱', en: 'OCCASIONAL · 2–4', note: '两到四次', href: C.buildHash('songs', { quick: 'occasional' }) },
      { n: S.once, label: '仅唱一次', en: 'ONCE', note: '只出现过一晚', href: C.buildHash('songs', { quick: 'once' }) }
    ];
    return '<section class="sec-figures" id="ch-01" aria-label="收录规模">' +
      '<h2 class="sec-flag"><span class="flag-no">03</span>' +
      '<span class="flag-cn">收录规模</span><span class="flag-en">FIGURES</span></h2>' +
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

  /* ── 03 数字：滚轮分页（一格滚轮 = 整整一页）─────────────────────
     五张卡是 sticky 堆叠，原来是纯原生滚动：一格滚轮滚多少算多少，手指一滑
     就掠过两三张、一张都没读完。现在改成受控翻页：

       · 进了卡片区，滚轮事件一律 preventDefault，去哪一张由这里决定；
       · 每格滚轮只走一张卡，翻页动画期间 + 之后 180ms 缓冲期里再滚也只吞事件；
       · 最后一张停稳后再往下 = 把滚轮交还浏览器（不 preventDefault），
         第一张再往上同理。交还之后只要没退出卡片区，转回来仍先落到最近那张。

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
  var figs = {
    el: null, cards: [], targets: [], idx: -1,
    engaged: false, releaseDown: false, releaseUp: false,
    lockUntil: 0, raf: 0, busy: false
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
    if (e.defaultPrevented) return;
    if (!figs.el) return;
    if (e.ctrlKey || e.metaKey) return;                    /* 捏合缩放交给浏览器 */
    /* 页面被锁滚动 = 有弹层打开，这一格滚轮属于弹层内部，一律不接管。
       ⚠️ **两种锁法都要认**：模态（components.js）设的是内联 `style.overflow`，
       全局检索面板（palette.js）走的是 `html.is-pal { overflow:hidden }` 这条 CSS，
       两种情况都让面板自己处理滚轮。 */
    if (document.body.style.overflow === 'hidden') return;
    if (document.documentElement.classList.contains('is-pal')) return;
    var tg = e.target;
    /* `.pal` = 检索面板根节点：将来就算面板不锁 body，落在它里面的滚轮也不许接管 */
    if (tg && tg.closest && tg.closest('.overlay, #playerPanel, .ch-rail, .pal')) return;

    var d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);       /* 行模式换算成 px */
    if (e.deltaMode === 2) d = e.deltaY * window.innerHeight;   /* 页模式 */
    if (!d) return;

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
    // 补位动画的中间帧仍在数字区外，等落位后再判断滚动边界。
    if (figs.busy || !figs.el || figs.targets.length < 2) return;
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
    if (figs.cards.length) {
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
    figs.targets = figTargets();

    window.addEventListener('wheel', figOnWheel, { passive: false });
    window.addEventListener('scroll', figOnScroll, { passive: true });
    window.addEventListener('resize', figOnResize, { passive: true });
    /* 字体换上来后卡片高度会变，目标位置跟着重算一次 */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(figOnResize);
    window.__homeFigs = {                  /* 调试探针：只读，验收脚本靠它断状态 */
      get: function () {
        return { bound: true, idx: figs.idx, engaged: figs.engaged, busy: figs.busy,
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
    figs.busy = false;
  }

  /* ── 02 收尾 ─────────────────────────────────────────────────── */
  function outroSection(S) {
    return '<section class="sec-outro" id="ch-02" aria-label="抽歌">' +
      '<div class="outro-inner">' +
      '<div class="outro-kicker">04 · BLIND BOX</div>' +
      '<h2 class="outro-title">不知道听哪首？</h2>' +
      '<p class="outro-lede">从 ' + D.fmtInt(S.total) + ' 首收录曲目里随机抽一首，或者直接跳进某一场演出的夜晚。</p>' +
      '<div class="outro-actions">' +
      '<button type="button" class="btn btn-primary btn-lg" id="homeBlindbox">抽一首</button>' +
      '<button type="button" class="btn btn-plate btn-lg" id="homeRandomLive2">↻ 随机一场演出</button>' +
      '<a class="btn btn-plate btn-lg" href="' + C.buildHash('about') + '">关于岁己 →</a>' +
      '</div></div></section>';
  }

  /* ── 渲染 ─────────────────────────────────────────────────────── */
  function listeningSets() {
    const songs = D.songs().filter(s => s.bili?.length);
    function pick(names, eligible) {
      const pool = songs.filter(eligible);
      const picks = names.map(name => pool.find(s => s.name === name)).filter(Boolean);
      return [...new Set([...picks, ...pool])].slice(0, 6);
    }
    const acrossYears = s => new Set(s.bili.filter(c => c.live).map(c => c.live.slice(0, 4))).size > 1;
    return [
      { title: '第一次听岁己', note: '从常唱的中日文歌曲开始，听听她的不同唱法。',
        songs: pick(['流沙', '君の知らない物語', '双人船', 'たばこ', '反方向的钟', 'Pretender'], s => s.count >= 5) },
      { title: '只唱过一次', note: '仅有一次演唱记录，也恰好留下了录播。',
        songs: pick(['神的随波逐流', 'Lydia', 'エウテルペ', 'Creep', 'Ring Ring Ring', 'Someone You Loved'], s => s.count === 1) },
      { title: '同一首歌，不同年份', pairs: true, note: '按「下一首」听另一年的版本。',
        songs: pick(['First Love', '入秋的第一场雨真让人矫情', '変わらないもの', '366日', '倒带', '在树上唱歌'], acrossYears) }
    ];
  }

  function trackUrl(song) {
    return C.buildHash('song', {}, encodeURIComponent(song.name));
  }

  function dailyProgram() {
    const now = new Date();
    const mmdd = String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
    const day = now.getFullYear() + '-' + mmdd;
    const past = D.dayList().filter(d => d < day && d.endsWith(mmdd)).reverse();
    const playable = D.songs().filter(s => s.bili?.length);
    if (!playable.length) return { program:'', archive:'' };
    const pick = playable[Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) / 86400000) % playable.length];
    const years = [...new Set(playable.flatMap(s => s.bili.map(c => c.live?.slice(0,4)).filter(Boolean)))].sort().reverse();
    const cover = pick.art ? '<img width="320" height="320" loading="lazy" alt="" src="' + esc(pick.art) + '">' : '';
    const href = esc(trackUrl(pick));
    const program = '<section class="daily-program"><div class="daily-pick">' +
      '<a class="sleeve" tabindex="-1" aria-hidden="true" href="' + href + '">' + cover + '</a>' +
      '<div class="liner"><h2>今日推荐 <small>DAILY PICK　/　' + mmdd.replace('-', '.') + '</small></h2>' +
      '<a href="' + href + '"><strong>' + esc(pick.name) + '</strong></a>' +
      '<p>' + esc(pick.artist || '') + '　·　' + pick.count + ' 次演唱</p>' +
      '<button type="button" class="btn btn-primary" data-play="' + esc(pick.name) + '">▶ 听录播</button></div></div>' +
      (years.length ? '<div class="time-radio"><h3>时光电台</h3><span class="dial" aria-hidden="true"></span>' +
        '<select class="select" aria-label="演出年份">' + years.map(y => '<option>' + esc(y) + '</option>').join('') +
        '</select><button class="btn btn-ghost" id="yearRadio" type="button">▶ 随机听</button></div>' : '') + '</section>';
    const archive = past.length ? '<section class="on-this-day"><h2>那年今日</h2>' +
      past.map(d => '<a href="' + C.buildHash('live', {}, d) + '"><time>' + d + '</time><span>' +
        D.songsOnDay(d).slice(0,3).map(esc).join('　') + '</span> →</a>').join('') + '</section>' : '';
    return { program, archive };
  }

  function playYear(year) {
    const pool = [];
    for (const song of D.songs()) {
      const clips = song.bili?.filter(c => c.live?.startsWith(year + '-'));
      if (clips?.length) pool.push({ ...song, bili:[clips[Math.floor(Math.random()*clips.length)]] });
    }
    for (let i = pool.length-1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i+1));
      [pool[i],pool[j]] = [pool[j],pool[i]];
    }
    if (pool.length) window.SUIQueue.set(pool.slice(0,12), 0);
  }

  function pairedTakes(song) {
    const dated = song.bili.filter(c => c.live).sort((a,b) => a.live.localeCompare(b.live));
    return [dated[0], dated.at(-1)];
  }

  // Only attach an editorial note to the exact pair the player will use.
  const guides = new Map([
    ['First Love', [
      ['2022-12-27','BV1cA411Q7oT','星間飛行'], ['2026-09-19','BV1zbea6GEPA','香格里拉'],
      '从《星間飛行》到《香格里拉》，两晚的歌单里都有这首《First Love》。']],
    ['入秋的第一场雨真让人矫情', [
      ['2023-07-05','BV1GP411v7Nb',null], ['2026-09-18','BV1SWeQ67EbY','芭蕉夜雨'],
      '歌名写着入秋，早一段却录在七月。再到九月，同日还唱了《芭蕉夜雨》。']],
    ['変わらないもの', [
      ['2023-02-09','BV19G4y1T7ZL','匆匆那年'], ['2026-03-06','BV1J8PxzYEhe',null],
      '早一晚还唱了《匆匆那年》。三年后再听，试着留意第一句的收尾。']]
  ]);
  function guideNote(song) {
    const guide = guides.get(song.name);
    if (!guide) return '';
    const takes = pairedTakes(song);
    if (!takes.every((clip,i) => {
      const [date,bv,peer] = guide[i];
      const day = D.songsOnDay(date);
      return clip?.live === date && clip.bv === bv && clip.check?.state !== 'gone' &&
        day.includes(song.name) && (!peer || day.includes(peer));
    })) return '';
    const days = takes.map(c => '<a class="il" href="' + C.buildHash('live', {}, c.live) +
      '">' + esc(c.live) + '</a>');
    return '<div class="guide-note">' + esc(guide[2]) + '<div>' + days.join(' → ') + '</div></div>';
  }

  function listeningSection(sets, guide) {
    const { program, archive } = dailyProgram();
    const albums = sets.map((set, i) => {
      const tracks = set.songs.map((song, n) =>
        '<li><a href="' + esc(trackUrl(song)) + '">' + esc(song.name) + '</a>' +
        '<button type="button" data-set="' + i + '" data-start="' + n +
        '" aria-label="从' + esc(song.name) + '开始播放">▶</button>' +
        (guide && set.pairs ? guideNote(song) : '') + '</li>').join('');
      const cover = set.songs.find(s => s.art);
      return '<article class="listen-set"><div class="set-head">' +
        (cover ? '<img loading="lazy" alt="" src="' + esc(cover.art) + '">' : '') +
        '<div><h3>' + set.title + '</h3><button type="button" data-set="' + i + '">▶ 播放歌单 · ' +
        set.songs.length + (set.pairs ? ' 首 / ' + (2 * set.songs.length) + ' 段' : ' 首') + '</button></div></div><p>' + set.note +
        (set.pairs && !guide && set.songs.some(guideNote) ? ' <a class="il guide-entry" href="#/?guide=1">读跨年导听 →</a>' : '') +
        '</p><ol>' + tracks + '</ol></article>';
    }).join('');
    return '<div class="listening"><section id="homeNews" class="song-feature"><h2>最近演唱<a href="#/insights">全部场次 →</a></h2>' + window.SUIStages() +
      '</section>' + program + '<section id="homeSets"><h2>主题歌单</h2><div class="set-grid">' + albums +
      '</div></section>' + archive + '</div>';
  }

  function render(params, container) {
    var S = D.stats();
    var span = S.first.slice(0, 7).replace('-', '.') + ' — ' + S.last.slice(0, 7).replace('-', '.');

    document.documentElement.classList.add('is-home');

    const sets = listeningSets();
    container.innerHTML =
      stageSection(S, span, params.intro === '1') +
      listeningSection(sets, params.guide === '1') +
      bandSection(S) +
      figuresSection(S) +
      outroSection(S) +
      railSection();

    if (params.guide === '1') requestAnimationFrame(() => {
      const section = container.querySelector('.guide-note')?.closest('article');
      if (section?.isConnected) section.scrollIntoView({ block:'start', behavior:'instant' });
    });
    container.querySelector('.daily-pick button')?.addEventListener('click', e =>
      window.SUIQueue.set([D.findSong(e.currentTarget.dataset.play)], 0));
    const dial = container.querySelector('.time-radio select');
    if (dial) {
      const tune = () => dial.parentElement.style.setProperty('--tune',
        (95 - 90 * dial.selectedIndex / Math.max(1, dial.length - 1)) + '%');
      dial.addEventListener('change', tune);
      tune();
    }
    container.querySelector('#yearRadio')?.addEventListener('click', () =>
      playYear(container.querySelector('.time-radio select').value));
    container.querySelectorAll('[data-set]').forEach(button => {
      button.addEventListener('click', () => {
        const set = sets[Number(button.dataset.set)];
        const start = Number(button.dataset.start || 0);
        if (!set.pairs) {
          window.SUIQueue.set(set.songs, start);
          return;
        }
        // 每首按演出日配对，独立队列条目避免对原曲的录播列表重新排序。
        const pairs = set.songs.flatMap(song => {
          return pairedTakes(song).map(clip => ({ ...song, bili: [clip] }));
        });
        window.SUIQueue.set(pairs, start * 2);
      });
    });
    const pin = container.querySelector('.stage-pin');
    const picker = pin.querySelector('.stage-light select');
    let timer;
    function syncLight() {
      clearTimeout(timer);
      if (document.hidden) return;
      pin.parentElement.dataset.light = lightAt(picker.value);
      if (picker.value !== 'auto') return;
      const now = new Date();
      const next = new Date(now);
      next.setHours([6,17,21,30].find(h => h > now.getHours()),0,0,0);
      timer = setTimeout(syncLight, next - now + 50);
    }
    syncLight();
    document.addEventListener('visibilitychange', syncLight);
    releaseLight = () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncLight);
    };
    picker.onchange = e => {
      const mode = e.target.value;
      syncLight();
      try { localStorage.setItem('sui-stage-light',mode); }
      catch (_) { C.toast('舞台光景仅本次生效'); }
    };
    const pointer = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
    pin.addEventListener('pointermove', e => {
      if (!pointer.matches) return;
      pin.style.setProperty('--drift-x', ((e.clientX / innerWidth - .5) * 16) + 'px');
      pin.style.setProperty('--drift-y', ((e.clientY / innerHeight - .5) * 10) + 'px');
    });
    pin.addEventListener('pointerleave', () => {
      pin.style.removeProperty('--drift-x');
      pin.style.removeProperty('--drift-y');
    });
    bindScroll();
    bindIntro();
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
    C.reveal(container, '.outro-inner', 8);

    /* 随机一场演出（两处入口） */
    C.$$('#homeRandomLive, #homeRandomLive2', container).forEach(function (b) {
      b.addEventListener('click', function () {
        var day = D.randomDay(null);
        if (day) C.go('live', {}, day);
      });
    });

    container.querySelector('#stageBlindbox')?.addEventListener('click', C.openBlindbox);
    container.querySelector('#introLink')?.addEventListener('click', () => {
      const title = container.querySelector('#homeSets h3');
      title.tabIndex = -1;
      title.focus({ preventScroll:true });
      container.querySelector('.rail-item[data-target="homeSets"]').click();
    });
    var draw = container.querySelector('#homeBlindbox');
    if (draw) draw.addEventListener('click', function () {
      if (C.openBlindbox) C.openBlindbox();
    });

  }

  /* ── 挂载三维舞台（失败就保持 CSS 兜底）───────────────────────── */
  function mountStage(container) {
    var canvas = container.querySelector('.stage-canvas');

    if (!canvas || reduced() || navigator.connection?.saveData) return;
    var covers = D.songs().filter(function (s) { return !!s.art; })
      .map(function (s) { return { name: s.name, art: s.art, wall: s.wall || '' }; });
    if (!covers.length) return;

    import('./assets/home/stage.js').then(function (mod) {
      if (!canvas.isConnected) return;   /* 已经换页了 */
      try {
        stage = mod.createStage({
          canvas: canvas,
          covers: covers,
          heroSrc: null, // 人物由 DOM 统一处理，画布只渲染唱片墙
          mobile: isNarrow(),
          reduced: reduced(),
        });
      } catch (e) {
        stage = null;
      }
      if (stage) {
        container.querySelector('.stage').classList.add('is-3d');
        window.__homeStage = stage;      /* 调试探针：只读 */

        onScroll();
      }
    }).catch(function () { stage = null; });
  }

  C.registerView('home', { render: render, page: 'home', bare: true });
})();
