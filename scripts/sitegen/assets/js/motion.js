/* 同文档转场。只记录可序列化的位置，跨路由不保留旧视图节点。 */
(function () {
  'use strict';
  const C = window.SUICore;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const view = document.getElementById('view');
  const nav = Array.from(document.querySelectorAll('[data-nav]'), a => a.dataset.nav);
  let active, clicked;
  const fallback = new Set();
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
    const matches = Array.from(view.querySelectorAll(sourceSelector))
      .filter(el => matchesSong(el, origin.sub));
    return matches[origin.index] || matches[0];
  }

  function parts(el) {
    const box = el.closest('tr[data-song],.reunion-best,.listen-set li,.news-line') || el;
    const text = box.querySelector('.nm,.hr-name b,.rr-name b,.rb-name,.pal-item strong,strong,li > a');
    return [box, text && text !== box ? text : null, box.querySelector('.track-art,.pal-cover')];
  }

  function detail() {
    return ['.pg-head', '.pgh-title .t-line', '.alb-img'].map(sel => view.querySelector(sel));
  }

  function restingTop(el) {
    const dy = getComputedStyle(el).translate.split(' ')[1];
    return el.getBoundingClientRect().top - (parseFloat(dy) || 0);
  }

  function saveOrigin(el, route, sub) {
    const matches = Array.from(view.querySelectorAll(sourceSelector)).filter(x => matchesSong(x, sub));
    return {
      key: routeKey(route), sub, index: matches.indexOf(el), y: window.scrollY,
      top: el && view.contains(el) ? restingTop(parts(el)[0]) : null,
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
    // 返回首帧必须可见，避免观察器随后把原行从透明态重新播一次。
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
  }

  function mark(nodes) {
    nodes.forEach((el, i) => {
      if (el && el.offsetWidth) el.dataset.share = ['record', 'track', 'sleeve'][i];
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
    let kind = nav.indexOf(name) < nav.indexOf(from.name) ? 'left' : 'right';
    if (from.name === 'home' && name === 'songs') kind = 'enter';
    if (name === 'home') kind = 'leave';
    if (name === 'song') {
      const saved = history.state?.songOrigin;
      if (clicked?.isConnected && matchesSong(clicked, target.sub)) source = clicked;
      else if (saved && saved.key === routeKey(from)) source = findOrigin(saved);
      journey.origin = saved || (from.name === 'song' ? origin : saveOrigin(source, from, target.sub));
      if (journey.origin) history.replaceState({ ...history.state, songOrigin: journey.origin }, '');
      if (source && !parsed.params.at) kind = 'expand';
    } else if (from.name === 'song' && origin?.key === routeKey(target)) {
      journey.restore = origin;
      if (origin.top != null && origin.sub === from.sub) kind = 'contract';
    }
    clicked = null;
    if (reduced.matches || document.hidden) { mount(journey); return; }
    const shared = kind === 'expand' || kind === 'contract';
    if (!document.startViewTransition) {
      const nodes = kind === 'expand' ? parts(source) : kind === 'contract' ? detail() : [];
      const before = nodes.map(el => el?.getBoundingClientRect());
      mount(journey);
      if (!view.animate) return;
      const destination = journey.restore && findOrigin(journey.restore);
      const targets = kind === 'expand' ? detail() : destination ? parts(destination) : [];
      if (!shared || !targets.length) {
        const x = kind === 'left' ? -22 : 22;
        play(view, [{ transform: 'translateX(' + x + 'px)', opacity: .65 }, { transform: 'none', opacity: 1 }], 260);
        return;
      }
      // 旧浏览器使用布局前后的矩形做 FLIP。卡面只移动，文字与封面等比缩放。
      targets.forEach((el, i) => {
        if (!el || !before[i] || !el.offsetWidth) return;
        const end = el.getBoundingClientRect();
        const start = before[i];
        const x = start.left - end.left;
        const y = start.top - end.top;
        const scale = Math.min(start.width / end.width, start.height / end.height);
        const transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
        play(el, [
          { transform: i ? transform : 'translateY(' + y * .14 + 'px)', transformOrigin: '0 0', opacity: i ? 1 : .55 },
          { transform: 'none', opacity: 1, transformOrigin: '0 0' }
        ], 355);
      });
      return;
    }
    root.dataset.motion = kind;
    if (kind === 'expand') mark(parts(source));
    if (kind === 'contract') mark(detail());
    const transition = document.startViewTransition(() => {
      if (active !== transition) return;
      mount(journey);
      if (kind === 'expand') mark(detail());
      if (kind === 'contract') {
        const destination = findOrigin(origin);
        if (destination) mark(parts(destination));
      }
      const image = view.querySelector('img[data-share="sleeve"]');
      if (image && !image.complete) {
        image.loading = 'eager';
        return Promise.race([image.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 70))]);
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
