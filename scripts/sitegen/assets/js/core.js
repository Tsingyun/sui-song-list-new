/* ═══════ 核心：hash 路由 + 视图注册 + DOM 工具 ═══════ */
(function () {
  'use strict';

  var C = {};
  var views = {};         // name -> {render(params, container)}
  var currentRoute = null;

  /* ── 分享元信息 ──
     单页应用换页时 title 会变，但 <meta name="description"> 与 og:* 不会自己变，
     分享出去永远是一句通用文案。这里按路由把它们一起改掉。
     canonical 故意**不动**：hash 片段不是独立文档，canonical 必须恒为站根。 */
  var SITE_URL = 'https://suijisui.uk/';
  var DESC_HOME = '虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。';

  function setMeta(attr, key, val) {
    if (!val) return;
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', val);
  }

  function syncMeta(title, desc) {
    var text = desc || DESC_HOME;
    var url = SITE_URL + (location.hash || '');
    setMeta('name', 'description', text);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', text);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', text);
  }

  /* ---------- DOM 助手 ---------- */
  C.esc = function (s) { return window.SUIDomain.esc(s); };

  C.h = function (html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  };

  C.$ = function (sel, root) { return (root || document).querySelector(sel); };
  C.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- 滚动进入揭示（v3.8.0） ----------
     给首屏以下的区块/卡片一个「滚到眼前才浮现」的层次。三条硬约束：
       ① 只触发一次：进入视口即 unobserve，来回滚动不会反复闪；
       ② 搜索/翻页重绘的新节点不主动加 .reveal（各视图只在首次渲染时调用一次），
          所以输入关键词不会每敲一个字就重放动画；
       ③ 减弱动效时不加 .reveal，内容直接可见；另留 6s 兜底，
          即使 IntersectionObserver 没回调，也不会把内容永久藏住。 */
  C.reveal = function (root, selector, limit) {
    if (!root || prefersReduced()) return;
    var els = C.$$(selector, root);
    if (limit) els = els.slice(0, limit);
    els = els.filter(function (el) { return !el.classList.contains('reveal'); });
    if (!els.length) return;
    if (!window.IntersectionObserver) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el, i) {
      el.classList.add('reveal');
      el.style.setProperty('--reveal-i', i % 6);   /* 每批最多 6 个错峰 */
      io.observe(el);
    });
    setTimeout(function () {
      els.forEach(function (el) {
        if (!el.classList.contains('is-in')) el.classList.add('is-in');
      });
      io.disconnect();
    }, 6000);
  };

  C.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  };

  /* ---------- 路由 ---------- */
  function parseHash() {
    var hash = location.hash || '#/';
    if (hash.charAt(0) === '#') hash = hash.slice(1);
    if (hash.charAt(0) !== '/') hash = '/' + hash;
    var qIdx = hash.indexOf('?');
    var path = qIdx === -1 ? hash : hash.slice(0, qIdx);
    var query = qIdx === -1 ? '' : hash.slice(qIdx + 1);
    var parts = path.split('/').filter(Boolean);   // ['songs'] or ['song', '名']
    var params = {};
    query.split('&').forEach(function (kv) {
      if (!kv) return;
      var eq = kv.indexOf('=');
      var k = eq === -1 ? kv : kv.slice(0, eq);
      var v = eq === -1 ? '' : kv.slice(eq + 1);
      try { params[decodeURIComponent(k)] = decodeURIComponent(v); } catch (e) { params[k] = v; }
    });
    return { parts: parts, params: params };
  }

  function routeName(parsed) {
    var p = parsed.parts;
    if (!p.length) return 'home';
    if (p[0] === 'song') return 'song';
    if (views[p[0]]) return p[0];
    return 'home';
  }

  /* 旧站锚点兼容：#lang-日语 -> #/languages?_anchor=日语 */
  function compatHash(hash) {
    /* v5.4.0：3D 音乐档案馆下线。老书签与分享出去的 #/museum 直接换成首页 ——
       视图层本来就会把未知路由兜到首页（routeName），这里只是把地址栏也收干净，
       避免用户对着一个已经不存在的地址反复刷新。location.replace 不进历史，
       所以「后退」不会在两个死地址之间来回跳。 */
    if (/^#\/museum(\?|$)/.test(hash)) return '#/';
    var m = hash.match(/^#lang-(.+)$/);
    if (m) {
      var lang;
      try { lang = decodeURIComponent(m[1]); } catch (e) { lang = m[1]; }
      return '#/languages?_anchor=' + encodeURIComponent(lang);
    }
    return null;
  }

  C.buildHash = function (name, params, sub) {
    var path = name === 'home' ? '/' : '/' + name + (sub ? '/' + sub : '');
    var qs = [];
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v === undefined || v === null || v === '' || v === 'all') return;
      if (k === 'page' && String(v) === '1') return;
      qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    });
    return '#' + path + (qs.length ? '?' + qs.join('&') : '');
  };

  /* 导航：push（默认，写入历史） */
  C.go = function (name, params, sub) {
    location.hash = C.buildHash(name, params, sub);
  };

  /* 导航：replace（不写历史，用于搜索输入等高频状态；保持滚动位置）
     v3.8.0：筛选/排序属于「同一页面的视图内刷新」，走 instant 通道 ——
     不播退场、不做入场，否则每点一个 chip 都整页闪一下。 */
  var _skipScroll = false;
  C.replace = function (name, params, sub) {
    var url = C.buildHash(name, params, sub);
    history.replaceState(null, '', url);
    _skipScroll = true;
    renderCurrent(true);
  };

  /* 导航：静默 replace —— 只改地址栏与路由状态，不触发重渲（v3.7.20）
     搜索输入一旦走 renderCurrent 就会整页重建：输入框节点被销毁，
     光标/选区随之丢失（中间退格会被弹到末尾），IME 组合也会被打断。
     输入类交互只需刷新结果区，用这个保持 URL 可分享/可刷新即可。 */
  C.replaceQuiet = function (name, params, sub) {
    history.replaceState(history.state, '', C.buildHash(name, params, sub));
    if (currentRoute && currentRoute.name === name) currentRoute.params = params || {};
  };

  /* ─────────── 光标 / 选区保全（v3.7.20） ───────────
     有些视图刷新结果只能整块重渲（例如原唱分类、点歌榜），输入框会随之重建；
     新节点默认把光标放到末尾 —— 用户在中间按退格，删一个字就被弹到字符串末尾，
     后续删除变成从尾部向前删；选中一段再删同理，选区直接消失。
     这类就地重渲用 C.withFocusPreserved(fn) 包一层：
     重渲前记住聚焦输入框的 id / 选区方向 / 横向滚动，重渲后原位还原。 */
  function captureCaret() {
    var el = document.activeElement;
    if (!el || !el.id) return null;
    if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return null;
    var snap = { id: el.id, len: (el.value || '').length, start: null, end: null, dir: null, scrollLeft: 0 };
    try {
      snap.start = el.selectionStart;
      snap.end = el.selectionEnd;
      snap.dir = el.selectionDirection || 'none';
      snap.scrollLeft = el.scrollLeft;
    } catch (e) { /* number / date 等类型不支持选区 */ }
    return snap;
  }

  function restoreCaret(snap) {
    if (!snap || !snap.id) return;
    var el = document.getElementById(snap.id);
    if (!el) return;
    if (document.activeElement !== el) {
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }
    var len = (el.value || '').length;
    if (snap.start === null || typeof el.setSelectionRange !== 'function') return;
    var s = snap.start, e = snap.end === null ? snap.start : snap.end;
    /* 提交时会 trim 首尾空白，重渲后值可能变短：原来贴着末尾的光标跟到新末尾 */
    if (s === snap.len) s = len;
    if (e === snap.len) e = len;
    s = Math.max(0, Math.min(s, len));
    e = Math.max(0, Math.min(e, len));
    try { el.setSelectionRange(s, e, snap.dir || 'none'); } catch (err) { /* 忽略 */ }
    el.scrollLeft = snap.scrollLeft || 0;
  }

  C.withFocusPreserved = function (fn) {
    var snap = captureCaret();
    try { fn(); } finally { restoreCaret(snap); }
  };

  /* ─────────── 页面级装饰 ───────────
     统一在路由层挂载，视图自己不用管：
       ① 标题区的大光环水印（data-page 决定每页的位置/朝向变体，符号定义在 css/sui.css）
       ② v4 的「版口」：档案号 + 页面中英名。档案感来自真实的编号体系，不是伪造机密。
       整屏版面（首页）两样都不要。 */
  var PAGE_META = {
    home:      { no: '01', en: 'COVER',        cn: '封面' },
    songs:     { no: '02', en: 'SONG INDEX',   cn: '歌曲' },
    frequent:  { no: '03', en: 'HITS',         cn: '常唱金曲' },
    languages: { no: '04', en: 'LANGUAGES',    cn: '语言分类' },
    artists:   { no: '05', en: 'ARTISTS',      cn: '原唱分类' },
    insights:  { no: '06', en: 'INSIGHTS',     cn: '数据洞察' },
    requests:  { no: '07', en: 'REQUESTS',     cn: '点歌统计' },
    about:     { no: '08', en: 'ABOUT',        cn: '关于' },
    song:      { no: '',   en: 'TRACK RECORD', cn: '歌曲档案' },
    live:      { no: '',   en: 'STAGE LOG',    cn: '演出日档案' }
  };
  function decoratePage(container, page, view) {
    /* 整屏版面（v5 首页）自己就是版面，不要版口行和水印。
       v5 内页（view.stage）同理：页头自带档案号与巨型标题，再插一行版口
       只会变成重复的编号。 */
    if (view && (view.bare || view.stage)) return;
    container.insertAdjacentHTML('afterbegin',
      '<span class="sui-watermark" data-page="' + C.esc(page) + '" aria-hidden="true"></span>');
    var m = PAGE_META[page];
    if (!m) return;
    container.insertAdjacentHTML('afterbegin',
      '<div class="page-code" aria-hidden="true">' +
      '<span class="pc-no">' + (m.no ? 'ARCHIVE ' + m.no + ' <em>/ 08</em>' : m.en) + '</span>' +
      (m.no ? '<span class="pc-en">' + m.en + '</span>' : '') +
      '<span class="pc-sep"></span>' +
      '<span class="pc-cn">' + m.cn + '</span>' +
      '</div>');
  }

  /* ─────────── 输入框「反自动填充」加固（v3.7.13） ───────────
     背景：Edge / Chrome 会按 id·name·placeholder 猜字段语义，在搜索框聚焦时弹出
     「之前输入过什么」——用户的搜索历史就这样摊在屏幕上，观感很差，且浏览器
     故意不提供真正意义的关闭开关。所以只能叠几层弱手段（见 AGENTS.md §21）：
       ① autocomplete="off"    —— Chromium 对「表单历史」类字段会遵守它
       ② 随机 name              —— 历史按 name 归档；本站输入框原本没有 name、也没有
                                  <form>，全部靠 id 取值，改名零副作用
       ③ autocorrect/autocapitalize/spellcheck 关掉 —— 顺带免掉拼写红波浪与首字母大写
       ④ data-lpignore / data-1p-ignore / data-bwignore / data-form-type=other
                               —— 让 LastPass / 1Password / Bitwarden / Dashlane 跳过
     同 id 在本次会话内保持同一个随机 name（避免每次重渲都换 key 让插件反复识别）。
     这里只加属性、不动输入逻辑：readonly 门控那类强手段会干扰移动端键盘与光标，
     本站在移动端体验优先，故不采用。 */
  var _nafNames = {};
  function _nafName(key) {
    if (!_nafNames[key]) {
      _nafNames[key] = 'naf-' + Math.random().toString(36).slice(2, 10);
    }
    return _nafNames[key];
  }
  C.hardenAutofill = function (root) {
    var scope = root || document;
    var sel = 'input[type="search"], input[type="text"], input[type="date"]';
    Array.prototype.forEach.call(scope.querySelectorAll(sel), function (el) {
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('autocorrect', 'off');
      el.setAttribute('autocapitalize', 'off');
      el.setAttribute('spellcheck', 'false');
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-1p-ignore', 'true');
      el.setAttribute('data-bwignore', 'true');
      el.setAttribute('data-form-type', 'other');
      el.setAttribute('name', _nafName(el.id || el.type));
    });
  };

  /* 路由切换钩子：给视图一个「清理自己挂在 body 上的临时浮层」的机会。
     弹层类（#modalRoot 里的）由 closeAllModals 统一收；但视图自己的浮层
     （如点歌页的彩蛋遮罩）不属于弹层体系，不清理就会盖在新页面上 ——
     它只能靠点击自身关闭，于是「换页后点标签」看起来就像没反应。 */
  var routeHooks = [];
  C.onRoute = function (fn) { routeHooks.push(fn); };

  // Keep the floating shortcut clear of full-width controls on narrow screens.
  const backTopAreas = typeof IntersectionObserver === 'undefined' ? null :
    new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
    });
  C.onRoute(() => backTopAreas?.disconnect());

  var renderGen = 0;
  var firstRender = true;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function prefersReduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function scrollTopInstant() {
    window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }

  function finishRender(gen, parsed, name, view, journey) {
    if (gen !== renderGen) return;
    var container = document.getElementById('view');
    var fn = view.render;

    var navOrigin = document.querySelector('#siteNav a.active')?.getBoundingClientRect();
    var navNow = null;
    document.querySelectorAll('#siteNav a').forEach(function (a) {
      var on = a.dataset.nav === name || (a.dataset.nav === 'songs' &&
        ['song', 'frequent', 'languages', 'artists', 'grooves', 'radio'].indexOf(name) >= 0);
      a.classList.toggle('active', on);
      if (on) navNow = a;
    });
    window.SUICore.gestures.underline(navOrigin, navNow);
    /* 窄屏导航是横向滚动的（九个标签放不下），不把当前项滚进视野的话，
       手机上根本看不到自己停在哪一页。
       不用 scrollIntoView：它只滚到「刚好露出」就停，右侧会被裁掉几个像素，
       而且在部分浏览器上会连带页面纵向滚动。这里直接算 scrollLeft 并留边距。 */
    try {
      var navEl = document.getElementById('siteNav');
      if (navNow && navEl && navEl.scrollWidth > navEl.clientWidth + 2) {
        var nRect = navEl.getBoundingClientRect();
        var lRect = navNow.getBoundingClientRect();
        var pad = 14;
        if (lRect.left < nRect.left + pad) {
          navEl.scrollLeft -= (nRect.left + pad - lRect.left);
        } else if (lRect.right > nRect.right - pad) {
          navEl.scrollLeft += (lRect.right - (nRect.right - pad));
        }
      }
    } catch (e) { /* 忽略：导航滚动只是锦上添花 */ }

    container.classList.toggle('motion-mounted', !!journey);
    container.innerHTML = '';
    C.tip.hide(true);        /* 换页立刻收，不留 140ms 尾巴（否则会挂在新页面上） */
    /* 版面类交给路由层统一开关（v5）：首页与内页都是满幅出血版面，
       .view 的页宽/内边距要取消。放在渲染前切，页面第一帧就是对的版式，
       不会出现「先窄后宽」的跳变。 */
    var rootEl = document.documentElement;
    rootEl.classList.toggle('is-home', name === 'home');
    rootEl.classList.toggle('is-stage', name !== 'home' && !!view.stage);
    /* 路由切换必须瞬时收掉弹层：正在退场的弹层会拖住 body 滚动锁，
       也会让旧页面的遮罩多留 200ms，看起来像「点了导航没反应」。 */
    if (C.closeAllModals) C.closeAllModals(true);
    for (var h = 0; h < routeHooks.length; h++) {
      try { routeHooks[h](); } catch (e) { /* 钩子失败不该拦住换页 */ }
    }
    if (currentRoute && currentRoute.name !== 'song') {
      /* v3.7.11：记住最近一次非详情路由，歌曲详情「返回」按钮用它回上级。
         v4：必须连 sub 一起记 —— #/live/<日期> 的日期在子路径里，
         只存 name/params 的话「返回」会退回一个没有日期的空 live 页。
         歌曲详情**故意不更新**它：按热度「上一首 / 下一首」在详情之间跳，
         「返回」不该退回另一首歌，而该回到浏览页。 */
      C.lastBrowseRoute = currentRoute;
    }
    /* 「上一条路由」不做任何过滤：演出日页的「返回」要能回到你刚才看的那首歌。
       lastBrowseRoute 会被 song → live 这类跳转跳过（song 不更新它），
       所以 live 的返回必须另有一份。 */
    C.prevRoute = currentRoute;
    fn(parsed.params, container, parsed);
    decoratePage(container, view.page || name, view);
    container.querySelectorAll('#rvTable, #homeSets, #songTable, #ab-colophon, .sd-link-group, .detail-side')
      .forEach(el => backTopAreas?.observe(el));
    C.hardenAutofill(container);   /* v3.7.13：浏览器自动填充/输入历史治理 */
    currentRoute = { name: name, params: parsed.params, sub: parsed.parts[1] || '' };
    firstRender = false;

    // 页面标题 + 分享元信息
    var t = '岁己SUI · 歌单档案';
    if (view.title) {
      var vt = typeof view.title === 'function' ? view.title(parsed.params, parsed) : view.title;
      if (vt) t = vt + ' · 岁己SUI 歌单档案';
    }
    document.title = t;
    /* 描述跟着换页走：视图可以提供 view.desc（字符串或函数）。
       拿不到就退回站级描述 —— 宁可通用，也不要留上一篇的文案。 */
    var vd = '';
    try {
      vd = view.desc ? (typeof view.desc === 'function' ? view.desc(parsed.params, parsed) : view.desc) : '';
    } catch (e) { vd = ''; }
    syncMeta(t, vd);

    var skip = _skipScroll;
    _skipScroll = false;
    if (journey && journey.origin) currentRoute.origin = journey.origin;
    if (journey && journey.restore) {
      C.motion.restore(container, journey.restore);
      return;
    }
    if (!skip) scrollTopInstant();

    // 语言视图锚点（#/languages?_anchor=日语）
    if (parsed.params._anchor) {
      var anchor = document.getElementById('lang-' + parsed.params._anchor) ||
        document.getElementById(parsed.params._anchor);
      if (anchor) anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
    }

    /* 可分享的区块锚点：#/song/xxx?at=timeline。
       首次进入与「从别的页带着 at 进来」都走这里：瞬时落位 + 高亮一次。
       为什么要等字体：Web 字体换上来后页头会变高，早量一次会偏几十像素；
       fonts.ready 与 300ms 兜底互相竞赛，用 once 保证只定位一次。 */
    if (parsed.params.at) {
      (function () {
        var el = container.querySelector('[data-anchor="' + parsed.params.at + '"]');
        if (!el) return;
        var done = false;
        var run = function () {
          if (done || !el.isConnected || gen !== renderGen) return;
          done = true;
          C.jumpTo(el, { instant: true, flash: name !== 'songs' });
        };
        if (journey) run();
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(function () { setTimeout(run, 0); });
        }
        setTimeout(run, 300);
      })();
    }
  }

  function renderCurrent(instant) {
    var gen = ++renderGen;
    var parsed = parseHash();
    var name = routeName(parsed);
    var view = views[name];
    if (!view) return;
    const mount = journey => finishRender(gen, parsed, name, view, journey);
    C.motion.stop();
    if (instant || firstRender || !currentRoute) {
      mount(null);
      return;
    }
    C.motion.navigate(currentRoute, name, parsed, mount);
  }

  window.addEventListener('hashchange', function (event) {
    if (event.newURL && event.newURL !== location.href) return;
    var compat = compatHash(location.hash);
    if (compat) { location.replace(compat); return; }
    renderCurrent(false);
  });

  C.registerView = function (name, view) { views[name] = view; };

  /* 语言视图锚点滚动（#/languages#lang-日语） */
  C.scrollToAnchor = function (id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ─────────── 站内跳转：滚到区块 + 短暂高亮（v5.1） ───────────
     全站「数字 / 人名 / 标签」都做成可点，落点分两类：
       ① 同一个页面里的某一块（演唱次数 → 下方时间轴）→ C.jumpTo()
       ② 另一个页面 / 筛选结果（原唱 → 该原唱的全部歌）→ 普通 href
     第 ① 类不能走 hash 路由：改 hash 会把整页重渲一遍，
     用户看到的是一次闪烁 + 回到顶部，完全违背「定位到那块内容」的本意。
     所以同一页内的跳转一律 preventDefault + 就地滚动。

     `?at=<anchor>` 是可分享的锚点（复制地址给别人，打开就停在那块并高亮）。
     区块只需写 data-anchor="xxx"，路由层在两个渲染路径（首次进入 / 切页）统一处理。 */

  /* 顶栏高度现读：CSS 变量在窄屏会变，写死会算错落点 */
  function headHeight() {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--head-h'));
    return isFinite(v) && v > 0 ? v : 60;
  }

  /* 瞬时 vs 平滑滚动。
     ⚠️ html 上有 scroll-behavior:smooth，behavior:'auto' 仍会按 CSS 平滑，
     要「立刻到位」必须临时把 CSS 值也设成 auto（与 scrollTopInstant 同一手法）。 */
  function scrollY(top, smooth) {
    top = Math.max(0, Math.round(top));
    if (smooth) { window.scrollTo({ top: top, behavior: 'smooth' }); return; }
    window.scrollTo({ top: top, behavior: 'instant' });
  }

  /* 短暂高亮：加一次 .is-flash，动画自己跑完。
     重复点同一个入口时必须能重新触发 —— 先摘类、强制 reflow、再挂上。 */
  C.flash = function (el, ms) {
    if (!el) return;
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    clearTimeout(el.__flashTimer);
    el.__flashTimer = setTimeout(function () {
      el.classList.remove('is-flash');
    }, ms || 1800);
  };

  /* 滚到元素（或 [data-anchor] 选择器）并高亮。
     opts: { instant, flash:false, gap } —— gap 是落点再往上的额外空隙 */
  C.jumpTo = function (target, opts) {
    opts = opts || {};
    var el = typeof target === 'string'
      ? (target.charAt(0) === '[' || target.charAt(0) === '#' || target.charAt(0) === '.'
        ? document.querySelector(target) : document.querySelector('[data-anchor="' + target + '"]'))
      : target;
    if (!el) return false;
    var gap = opts.gap == null ? 16 : opts.gap;
    var top = el.getBoundingClientRect().top + window.scrollY - headHeight() - gap;
    const smooth = !opts.instant && !prefersReduced();
    scrollY(top, smooth);
    // Late font/layout changes can move a section under the header during smooth scrolling.
    // Never fight an interrupted scroll or a route change.
    if (smooth) {
      const adjust = () => {
        if (!el.isConnected || Math.abs(window.scrollY - top) > 2) return;
        const drift = el.getBoundingClientRect().top - headHeight() - gap;
        if (Math.abs(drift) > 2 && Math.abs(drift) < 80) scrollY(window.scrollY + drift, false);
      };
      if ('onscrollend' in document) {
        document.addEventListener('scrollend', adjust, {once:true});
        setTimeout(() => document.removeEventListener('scrollend', adjust), 1500);
      } else setTimeout(adjust, 750);
    }
    if (opts.flash !== false) C.flash(el);
    return true;
  };

  /* 同一页内的锚点跳转（不重渲页面，只改地址栏）。
     调用方传路由名与当前 params，把 at 一起 replaceQuiet 进去。 */
  C.jumpWithin = function (routeName, params, sub, anchor, opts) {
    if (!C.jumpTo(anchor, opts)) return false;
    var next = {}, has = false;
    Object.keys(params || {}).forEach(function (k) { next[k] = params[k]; });
    if (next.at !== anchor) { next.at = anchor; has = true; }
    if (has) C.replaceQuiet(routeName, next, sub);
    return true;
  };

  C.currentRoute = function () { return currentRoute; };

  /* ─────────── 全站 [data-jump]：同页锚点跳转（v5.1） ───────────
     任何元素写 data-jump="timeline" 就能跳到同页 [data-anchor="timeline"]。
     为什么不用普通 href：
       · 走 hash 路由会把整页重渲一遍（闪一下 + 回顶部），
         「点演唱次数看下面的时间轴」就变成了「点一下页面重新加载」；
       · 写死 href="?at=…" 又会触发真正的页面导航（本站是 hash 路由）。
     所以统一在捕获阶段接管 + preventDefault，顺便把 ?at= 写回地址栏，
     复制出去的地址就能直接定位到那一块。
     捕获阶段是必须的：冒泡阶段拦不住已经排队的默认跳转。 */
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-jump]') : null;
    if (!el) return;
    var anchor = el.getAttribute('data-jump');
    if (!anchor) return;
    e.preventDefault();
    var r = currentRoute || { name: 'home', params: {}, sub: '' };
    C.jumpWithin(r.name, r.params, r.sub, anchor);
  }, true);

  /* ---------- 异步按钮加载态（v3.8.0） ----------
     统一「禁用 + spinner + aria-busy + 文案」四件事。纯文字按钮用它最省事；
     带 SVG 的图标按钮（桌宠开关）不能用它改 textContent，单独加 .is-loading。
     busy 期间按钮 disabled，天然挡住重复提交；结束必须成对调用，否则会一直转。 */
  C.setBusy = function (btn, on, busyText) {
    if (!btn) return;
    if (on) {
      if (btn.dataset.busy === '1') return;
      btn.dataset.busy = '1';
      btn.dataset.idleText = btn.textContent;
      btn.classList.add('is-loading');
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      if (busyText) btn.textContent = busyText;
    } else {
      if (btn.dataset.busy !== '1') return;
      btn.dataset.busy = '';
      btn.classList.remove('is-loading');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (btn.dataset.idleText != null) btn.textContent = btn.dataset.idleText;
      delete btn.dataset.idleText;
    }
  };

  /* ---------- Toast / Tooltip ---------- */
  C.toast = function (text, copied) {
    var root = document.getElementById('toastRoot');
    var el = C.h('<div class="toast">' + C.esc(text) + '</div>');
    if (copied) el.classList.add('copy-confirm');
    root.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 1600);
    setTimeout(function () { el.remove(); }, 1800);
  };

  /* ─────────── 全局悬浮提示 ───────────
     提示框里可能有可点的东西（热力图当天的歌单、逐日演唱记录），
     所以「指针移进提示框」必须能取消收起 —— 否则从触发元素往框里移的那一下
     mouseout 就把它收掉了，框里的链接永远点不到。
     实现：mouseenter 置位 tipHover 并取消待执行的收起；hide() 延后 140ms 再真正收，
     给指针留出跨过缝隙的时间；tipHover 为真时一律不收。 */
  var tipEl = null, tipHide = null, tipHover = false;
  C.tip = {
    show: function (html, x, y) {
      tipEl = tipEl || document.getElementById('globalTip');
      if (!tipEl.__suiBound) {
        tipEl.__suiBound = true;
        tipEl.addEventListener('mouseenter', function () {
          tipHover = true;
          if (tipHide) { clearTimeout(tipHide); tipHide = null; }
          tipEl.classList.add('show');
        });
        tipEl.addEventListener('mouseleave', function () { tipHover = false; C.tip.hide(); });
      }
      if (tipHide) { clearTimeout(tipHide); tipHide = null; }
      tipEl.innerHTML = html;
      tipEl.hidden = false;
      tipEl.classList.remove('show');
      tipEl.style.left = '0px'; tipEl.style.top = '0px';
      var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      var left = Math.min(Math.max(8, x), window.innerWidth - w - 8);
      var top = y + 12;
      if (top + h > window.innerHeight - 8) top = y - h - 10;
      tipEl.style.left = left + 'px';
      tipEl.style.top = top + 'px';
      /* 定位完成后再放 .show：避免提示先从左上角淡入再跳到目标位置 */
      void tipEl.offsetWidth;
      tipEl.classList.add('show');
    },
    /* now=true：立刻收（换页 / 换页签重画时用，不留尾巴） */
    hide: function (now) {
      if (!tipEl || tipHover) return;
      if (tipHide) { clearTimeout(tipHide); tipHide = null; }
      var drop = function () {
        if (tipHover) return;          /* 这 140ms 里指针进来了：作废这次收起 */
        tipEl.classList.remove('show');
        tipHide = setTimeout(function () { if (tipEl) tipEl.hidden = true; }, 120);
      };
      if (now) drop(); else tipHide = setTimeout(drop, 140);
    },
    keep: function () { if (tipHide) { clearTimeout(tipHide); tipHide = null; } }
  };

  /* 复制 */
  C.copy = function (text, okMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        C.toast(ok ? (okMsg || '已复制') : '复制失败，请手动选择', ok);
      } catch (err) { C.toast('复制失败'); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { C.toast(okMsg || '已复制', true); }, fallback);
      } else fallback();
    } catch (err) { fallback(); }
  };

  /* 分享链接保留稳定编号，次数与日期分开统计。 */
  C.songCopyText = function (song) {
    var ds = window.SUIDomain.dates()[song.name] || [];
    var last = ds.length ? ds[ds.length - 1] : (song.last || '—');
    const path = window.SUI.shareIds.includes(song.sid) ? '/share/' + song.sid + '/' :
      '/' + C.buildHash('song', {sid:song.sid}, encodeURIComponent(song.name));
    return '🎵 ' + song.name + '｜最近演唱：' + last + '｜共演唱' + song.count + '次\n' +
      window.SUI.site + path;
  };

  window.SUICore = C;
})();
