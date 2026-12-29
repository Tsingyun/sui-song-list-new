/* Read the origin before a synchronous state change. Motion never owns that state. */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const enabled = () => !reduce.matches && !!Element.prototype.animate;
  const current = new WeakMap();
  const ease = 'cubic-bezier(.2,.72,.18,1)';
  function move(el, frames, duration) {
    current.get(el)?.cancel();
    if (!enabled()) return;
    current.set(el, el.animate(frames, {duration, easing:ease}));
  }

  // Stable queue references survive paintQueue(), except for the playing item.
  function queue(drawer, items) {
    if (!enabled()) return () => {};
    const list = drawer.querySelector('#deckQueue');
    const top = list.getBoundingClientRect().top;
    function visible(songs) {
      const positions = new Map();
      const first = Math.max(0, Math.floor(list.scrollTop / (list.children[1]?.offsetHeight || 42)) - 2);
      const end = Math.min(list.children.length - 1, first + Math.ceil(list.clientHeight / 32) + 6);
      for (let i = first; i < end; i++) {
        const row = list.children[i + 1];
        positions.set(songs[i], {row, y:row.getBoundingClientRect().top - top});
      }
      return positions;
    }
    const before = visible(items);
    return songs => {
      for (const [song, {row,y}] of visible(songs)) {
        const dy = before.get(song)?.y - y;
        if (dy && Math.abs(dy) < list.clientHeight) {
          move(row, [{transform:'translateY(' + dy + 'px)'}, {transform:'none'}], 245);
        }
      }
    };
  }

  // Resize the live player in place. Never move or clone the embedded video.
  function resize(panel, change) {
    if (!enabled() || !panel.classList.contains('open')) return change();
    current.get(document.getElementById('playerVideo'))?.cancel();
    const from = panel.getBoundingClientRect();
    current.get(panel)?.cancel();
    const transition = panel.style.transition;
    panel.style.transition = 'none';
    change();
    const to = panel.getBoundingClientRect();
    panel.style.transition = transition;
    if (!to.width || !to.height) return;
    const scale = Math.max(.3, Math.min(2.4, from.width / to.width, from.height / to.height));
    const x = from.left + (from.width - to.width * scale) / 2 - to.left;
    const y = from.top + (from.height - to.height * scale) / 2 - to.top;
    move(panel, [
      {transformOrigin:'0 0', transform:'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')'},
      {transformOrigin:'0 0', transform:'none'}
    ], 320);
  }

  function fold(video, change) {
    if (!enabled()) return change();
    const height = video.offsetHeight;
    current.get(video)?.cancel();
    change();
    move(video, [{height:height + 'px'}, {height:video.offsetHeight + 'px'}], 235);
  }

  function underline(from, target) {
    if (!enabled() || !from?.width || !target?.isConnected) return;
    const to = target.getBoundingClientRect();
    if (!to.width || Math.abs(from.top - to.top) > 8 || from.left === to.left) return;
    target.style.setProperty('--ink-x', (from.left - to.left) + 'px');
    target.style.setProperty('--ink-scale', from.width / to.width);
    target.classList.add('ink-arrival');
    clearTimeout(target.inkTimer);
    target.inkTimer = setTimeout(() => target.classList.remove('ink-arrival'), 300);
  }
  document.addEventListener('click', e => {
    if (!enabled()) return;
    const tab = e.target.closest('.clip-years button, .air-presets button, [data-pal-scope], [data-era], .catalog-layout button');
    if (!tab) return;
    const old = tab.parentElement.querySelector('button[aria-pressed=true]:not([data-recorded]), button.active');
    if (!old || old === tab) return;
    const from = old.getBoundingClientRect();
    requestAnimationFrame(() => {
      if (tab.matches('[aria-pressed=true], .active')) underline(from, tab);
    });
  }, true);

  window.SUICore.gestures = {
    queue, resize, fold, underline,
    appended() {
      const counter = document.getElementById('playerQueuePos');
      move(counter, [{translate:'0 5px',opacity:.5},{translate:'0 0',opacity:1}],210);
    },
    wish(button, saved) {
      if (button.isConnected) move(button, saved ?
        [{scale:'1'}, {scale:'.88', offset:.24}, {scale:'1.12', offset:.6}, {scale:'1'}] :
        [{scale:'.92',opacity:.55}, {scale:'1',opacity:1}], saved ? 260 : 160);
    }
  };
})();
