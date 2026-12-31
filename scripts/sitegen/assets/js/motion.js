/* 同文档转场。只记录可序列化的位置，跨路由不保留旧视图节点。 */
(function () {
  'use strict';
  const C = window.SUICore;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const view = document.getElementById('view');
  const nav = Array.from(document.querySelectorAll('[data-nav]'), a => a.dataset.nav);
  let active, clicked;
  let lastNavigation = -Infinity;
  const fallback = new Set();
  const relatedPage = {
    radio: 'songs', grooves: 'songs', song: 'songs', languages: 'songs', artists: 'songs', frequent: 'songs',
    live: 'insights', review: 'insights'
  };

  function pageOrder(name) {
    const section = relatedPage[name];
    return section ? nav.indexOf(section) + .5 : nav.indexOf(name);
  }

  const sourceSelector = 'a[href^="#/song/"], tr[data-song]';
  const routeKey = route => C.buildHash(route.name, { ...route.params, at: '' }, route.sub);

  document.addEventListener('click', event => {
    clicked = null;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(sourceSelector);
    if (!link || event.target.closest('button,select,input')) return;
    clicked = link.closest('tr[data-song]') || link;
  }, true);

  function matchesSong(el, sub) {
    return el.dataset.song ? encodeURIComponent(el.dataset.song) === sub :
      el.hash.split('?')[0] === '#/song/' + sub;
  }

  function findOrigin(origin) {
    const region = origin.search ? document.getElementById('globalSearch') : view;
    const matches = Array.from(region.querySelectorAll(sourceSelector))
      .filter(el => matchesSong(el, origin.sub));
    return matches[origin.index] || matches[0];
  }

  function parts(el) {
    if (el.closest('#grooveInfo')) {
      return [view.querySelector('#grooveRack [data-offset="0"]'), view.querySelector('#grooveInfo h2')];
    }
    const box = el.closest('tr[data-song],.reunion-best,.listen-set li') || el;
    const text = box.querySelector('.nm,.hr-name b,.rr-name b,.rb-name,.pal-item strong,strong,li > a');
    return [box, text && text !== box ? text : null];
  }

  function detail() {
    return ['.pg-head', '.pgh-title .t-line'].map(sel => view.querySelector(sel));
  }

  function restingTop(el) {
    const dy = getComputedStyle(el).translate.split(' ')[1];
    return el.getBoundingClientRect().top - (parseFloat(dy) || 0);
  }

  function saveOrigin(el, route, sub) {
    const search = el?.closest('#globalSearch') ? window.SUIPalette.snapshot() : null;
    const region = search ? document.getElementById('globalSearch') : view;
    const matches = Array.from(region.querySelectorAll(sourceSelector)).filter(x => matchesSong(x, sub));
    return {
      key: routeKey(route), sub, index: matches.indexOf(el), y: window.scrollY,
      ...(search && { search, route: { name: route.name, params: route.params, sub: route.sub } }),
      top: el && view.contains(el) ? restingTop(parts(el)[0]) : null,
      keyboard: el?.contains(document.activeElement) && document.activeElement.matches(':focus-visible'),
      filters: view.querySelector('.song-filters')?.open
    };
  }

  function restore(container, origin) {
    const filters = container.querySelector('.song-filters');
    if (filters && origin.filters != null) filters.open = origin.filters;
    const el = origin.top != null && findOrigin(origin);
    let y = origin.y;
    if (el) {
      const box = parts(el)[0];
      const table = el.closest('table');
      if (table) {
        table.classList.add('fx-in', 'motion-landed');
        table.querySelectorAll('tr.fx-rv').forEach(row => row.classList.add('fx-in','motion-landed'));
      }
      box.classList.add('motion-landed');
      const rect = box.getBoundingClientRect();
      const top = Math.min(origin.top, innerHeight - rect.height - 8);
      y = window.scrollY + restingTop(box) - top;

    }
    window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
    landVisible(container);
    if (origin.search) {
      window.SUIPalette.restore(origin.search);
      findOrigin(origin)?.focus({ preventScroll: true });
    } else if (el && origin.keyboard) {
      const link = el.matches('a') ? el : el.querySelector('a[href^="#/song/"]');
      link?.focus({ preventScroll: true });
    }
  }

  function landVisible(container) {
    container.querySelectorAll('.fx-rv,.reveal').forEach(node => {
      const r = node.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) {
        node.classList.add('motion-landed', node.classList.contains('fx-rv') ? 'fx-in' : 'is-in');
      }
    });
  }

  function stop() {
    if (active) {
      active.skipTransition();
      active = null;
    }
    fallback.forEach(animation => animation.cancel());
    fallback.clear();
    view.querySelectorAll('[data-share]').forEach(el => el.removeAttribute('data-share'));
    document.querySelectorAll('#globalSearch [data-share]').forEach(el => el.removeAttribute('data-share'));
    delete root.dataset.motion;
    delete root.dataset.chapter;
    root.removeAttribute('data-search-motion');
  }

  function mark(nodes) {
    nodes.forEach((el, i) => {
      if (el && el.offsetWidth) el.dataset.share = ['record', 'track'][i];
    });
  }

  function play(el, frames, duration) {
    const animation = el.animate(frames, { duration, easing: 'cubic-bezier(.2,.75,.2,1)' });
    fallback.add(animation);
    animation.onfinish = () => fallback.delete(animation);
  }

  function navigate(from, name, parsed, mount) {
    const target = { name, params: parsed.params, sub: parsed.parts[1] || '' };
    const journey = {};
    const origin = from.origin;
    let source;
    let kind = pageOrder(name) < pageOrder(from.name) ? 'left' : 'right';
    const clickedSong = name === 'song' && clicked?.isConnected && matchesSong(clicked, target.sub);
    if (origin?.key === routeKey(target) && from.name === 'song' && !clickedSong) {
      journey.restore = origin;
      if (name === 'song' && history.state?.songOrigin?.sub === target.sub) {
        journey.origin = history.state.songOrigin;
      }
      if ((origin.top != null || origin.search) && origin.sub === from.sub) kind = 'contract';
    } else if (name === 'song') {
      const saved = history.state?.songOrigin;
      if (clickedSong) source = clicked;
      else if (saved && saved.key === routeKey(from)) source = findOrigin(saved);
      const fromSearch = source?.closest('#globalSearch');
      journey.origin = clickedSong && (fromSearch || from.name !== 'song')
        ? saveOrigin(source, from, target.sub)
        : saved || (from.name === 'song' ? origin : saveOrigin(source, from, target.sub));
      if (journey.origin) {
        // 搜索链接创建了新的历史条目。直接返回可保留浏览器前进记录。
        const searchEntry = Boolean(fromSearch || (!clickedSong && history.state?.searchEntry));
        const browseEntry = clickedSong ? from.name !== 'song' : history.state?.browseEntry;
        history.replaceState({ ...history.state, songOrigin: journey.origin, searchEntry, browseEntry }, '');
      }
      if ((source || saved?.search) && !parsed.params.at) kind = 'expand';
    }
    clicked = null;
    // 浏览器前进时重建上次的结果，供展开动画取样。
    if (kind === 'expand' && !source && journey.origin?.search && journey.origin.key === routeKey(from)) {
      window.SUIPalette.restore(journey.origin.search);
      source = findOrigin(journey.origin);
    }
    if (!source && kind === 'expand') kind = 'right';
    const shared = kind === 'expand' || kind === 'contract';
    const samePage = from.name === name && from.sub === target.sub;
    // A burst of hash changes can otherwise queue several native snapshots
    // before the browser finishes cancelling the preceding one.
    const now = performance.now();
    const rapid = now - lastNavigation < 120;
    lastNavigation = now;
    if (rapid || reduced.matches || document.hidden || (samePage && !shared)) { mount(journey); return; }
    if (!document.startViewTransition) {
      const nodes = kind === 'expand' ? parts(source) : kind === 'contract' ? detail() : [];
      const before = nodes.map(el => el?.getBoundingClientRect());
      mount(journey);
      if (!view.animate) return;
      const destination = journey.restore && findOrigin(journey.restore);
      const targets = kind === 'expand' ? detail() : destination ? parts(destination) : [];
      if (!shared || !targets.length) {
        landVisible(view);
        const x = kind === 'left' ? '-12%' : '12%';
        play(view, [{ transform: 'translateX(' + x + ')' }, { transform: 'none' }], 300);
        return;
      }
      // 旧浏览器让页头和正文一起移动，标题补间保留原位置。
      play(view, [{ transform: 'translateY(8px)', opacity: .75 }, { transform: 'none', opacity: 1 }], 355);
      const title = targets[1];
      if (title && before[1] && title.offsetWidth) {
        const end = title.getBoundingClientRect();
        const start = before[1];
        const scale = Math.min(start.width / end.width, start.height / end.height);
        const parentShift = view.contains(title) ? 8 : 0;
        play(title, [
          { transform: 'translate(' + (start.left - end.left) + 'px,' +
              (start.top - end.top - parentShift) + 'px) scale(' + scale + ')', transformOrigin: '0 0' },
          { transform: 'none', transformOrigin: '0 0' }
        ], 355);
      }
      return;
    }
    root.dataset.motion = kind;
    // Only pin matching chapter covers when both routes start at their heading.
    const chapters = ['songs','requests','insights','me'];
    if (chapters.includes(from.name) && chapters.includes(name) && from.name !== name &&
        scrollY < 2 && !Object.keys(parsed.params).length && view.querySelector('.chapter-figure')) {
      root.dataset.chapter = kind;
    }
    if (source?.closest('#globalSearch') || journey.restore?.search) root.setAttribute('data-search-motion', '');
    if (kind === 'expand') mark(parts(source));
    if (kind === 'contract') mark(detail());
    const transition = document.startViewTransition(() => {
      if (active !== transition) return;
      mount(journey);
      if (!shared) landVisible(view);
      if (kind === 'expand') mark(detail());
      if (kind === 'contract') {
        const destination = findOrigin(origin);
        if (destination) mark(parts(destination));
      }
      // 整个页头只捕获一次，保留封面、遮罩和图注的合成关系。
      // 给首次加载的封面一点解码时间，避免转场结束后才补进图片。
      const image = view.querySelector(kind === 'expand' ? '.alb-img' : '.chapter-figure img');
      if (image && !image.complete) {
        return Promise.race([image.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 90))]);
      }
    });
    active = transition;
    // 快速连续导航时 skipTransition 会拒绝 ready，更新回调仍有可能被调度。
    transition.ready.catch(() => {});
    const finish = () => {
      if (active === transition) { active = null; stop(); }
    };
    transition.finished.then(finish, finish);
  }
  reduced.addEventListener('change', () => { if (reduced.matches) active?.skipTransition(); });
  C.motion = { navigate, restore, stop };
})();
