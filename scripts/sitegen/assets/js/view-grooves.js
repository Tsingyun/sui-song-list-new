/* A song can be filed in several years. Never infer a performance from upload time. */
(function () {
  'use strict';
  const C = window.SUICore, D = window.SUIDomain, esc = C.esc;
  const cover = (s, big = false) => {
    const src = big ? s.art || s.wall : s.wall || s.art;
    return src ? '<img draggable="false" alt="" src="' + esc(src) + '">' :
      '<span class="groove-blank">' + esc(s.name) + '</span>';
  };
  function shelves() {
    const byYear = new Map();
    for (const song of D.songs()) {
      const entries = new Map();
      for (const date of D.dates()[song.name] || []) {
        const y = date.slice(0,4);
        if (!entries.has(y)) {
          const clips = (song.bili || []).filter(c => c.live?.startsWith(y + '-'))
            .sort((a,b) => b.live.localeCompare(a.live));
          entries.set(y, {song, clips, date, count:0});
          if (!byYear.has(y)) byYear.set(y, []);
          byYear.get(y).push(entries.get(y));
        }
        const row = entries.get(y);
        row.count++;
        if (row.date < date) row.date = date;
      }
    }
    for (const list of byYear.values()) list.sort((a,b) => b.date.localeCompare(a.date));
    return byYear;
  }

  // Prefer a shared show, an original performer and a distinctive common tag.
  function connections({song,date}, catalog) {
    const links = [], used = new Set([song.name]);
    const add = (s, reason, year) => {
      if (!s || used.has(s.name)) return;
      used.add(s.name);
      links.push('<a href="' + C.buildHash('grooves',{year,track:s.name}) + '">' + cover(s) +
        '<span><small>' + esc(reason) + '</small><strong>' + esc(s.name) +
        '</strong><span>' + esc(s.artist || '未知原唱') + '</span></span><b aria-hidden="true">↗</b></a>');
    };
    const same = D.songsOnDay(date).find(n => !used.has(n));
    if (same) add(D.findSong(same), '同场 · ' + date, date.slice(0,4));
    const artists = new Set(song.artists?.length ? song.artists : [song.artist]);
    const artist = catalog.find(s => !used.has(s.name) &&
      (s.artists?.length ? s.artists : [s.artist]).some(n => n && artists.has(n)));
    add(artist, '同一原唱');
    const tags = song.tags || [];
    const matches = catalog.filter(s => !used.has(s.name) && s.lang === song.lang)
      .map(s => ({s, shared:tags.filter(t => s.tags?.includes(t))}))
      .filter(m => m.shared.length).sort((a,b) => b.shared.length - a.shared.length);
    for (const m of matches) {
      if (links.length >= 3) break;
      add(m.s, m.shared.slice(0,2).join(' · '));
    }
    return links.join('');
  }

  let cleanup;
  C.onRoute(() => { cleanup?.(); cleanup = null; });

  function render(params, container) {
    const shelvesByYear = shelves();
    const years = [...shelvesByYear.keys()].sort().reverse();
    if (!years.length) { container.innerHTML = '<p>暂无演唱记录</p>'; return; }
    const latest = years.find(y => shelvesByYear.get(y).some(row => row.song.name === params.track));
    let year = shelvesByYear.has(params.year) ? params.year : latest || years[0];
    let recorded = params.recorded === '1';
    let list, index = 0;
    container.innerHTML = `
      <div class="groove-stage">
        <div class="pg-main">
          <header class="groove-nav">
            <h1>唱片长廊 <small>RECORD GALLERY</small></h1>
            <div role="group" aria-label="演唱年份">${years.map(y =>
              '<button data-era="' + y + '">' + y + '</button>').join('')}</div>
            <a href="#/songs">返回歌曲 ↗</a>
          </header>
          <section class="groove-scene" aria-label="当前唱片">
            <div id="grooveInfo" aria-live="polite" aria-atomic="true"></div>
            <div id="grooveRack" aria-label="翻阅封面"></div>
          </section>
          <div class="groove-console">
            <div class="groove-arrows"><button data-step="-1" aria-label="上一张">←</button>
              <button data-step="1" aria-label="下一张">→</button></div>
            <select id="grooveMonth" aria-label="跳至当年最后演唱月份"></select>
            <output id="groovePos" for="grooveSeek"></output>
            <div class="groove-track"><img src="assets/sui-bird.png" alt="">
              <input id="grooveSeek" type="range" min="1" aria-label="选择唱片"></div>
            <label><input id="grooveRecorded" type="checkbox">仅看当年有录播</label>
            <button id="grooveRandom">随机翻一张 ↗</button>
          </div>
        </div>
      </div>
      <section class="pg-main groove-further">
        <h2>从这首出发 <small>DISCOVER</small></h2>
        <div id="grooveLinks"></div>
      </section>`;
    const $ = selector => container.querySelector(selector);
    const rack = $('#grooveRack'), seek = $('#grooveSeek'), filter = $('#grooveRecorded');
    const catalog = D.songs().filter(s => D.dates()[s.name]?.length).sort((a,b) => b.count - a.count);
    const wrap = n => (n % list.length + list.length) % list.length;
    const month = $('#grooveMonth');
    let frame, pendingSeek;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    function draw(sync = true) {
      clearTimeout(pendingSeek);
      const row = list[index], { song, date, clips } = row;
      const url = C.buildHash('song', {}, encodeURIComponent(song.name));
      if (sync) C.replaceQuiet('grooves', {year, track:song.name, recorded:recorded ? '1' : ''});
      month.value = date.slice(5,7);
      $('#grooveInfo').innerHTML = `
        <div class="groove-date"><b>${year}</b><span title="当年最后演唱日期">${date.slice(5).replace('-', '.')}<small>当年演唱 ${row.count} 次</small></span></div>
        <h2 class="${Array.from(song.name).length > 18 ? 'groove-long' : ''}"><a href="${url}">${esc(song.name)}</a></h2>
        <p>${esc(song.artist || '未知原唱')}</p>
        <div class="groove-actions">
          ${clips.length ? '<button id="groovePlay">▶ 听当年录播</button>' : '<span>当年暂无录播</span>'}
          <a href="${url}">歌曲详情 →</a>
        </div>`;
      if (clips.length) $('#groovePlay').onclick = () => {
        const batch = list.slice(index).concat(list.slice(0,index)).filter(r => r.clips.length).slice(0,12);
        window.SUIQueue.set(batch.map(r => ({...r.song, bili:r.clips})), 0);
      };
      seek.value = index + 1;
      seek.setAttribute('aria-valuetext', (index + 1) + ' · ' + song.name);
      seek.parentNode.style.setProperty('--place', 100 * index / Math.max(1,list.length - 1) + '%');
      $('#groovePos').textContent = (index+1) + ' / ' + list.length;
      const rackFocused = rack.contains(document.activeElement);
      const old = new Map([...rack.children].map(el => [el.dataset.track, el]));
      const reshuffle = rack.children.length > 0 && !old.has(song.name);
      const radius = Math.min(2, Math.floor(list.length / 2));
      for (let k = -radius; k <= radius; k++) {
        if (k < 0 && -2*k === list.length) continue;
        const entry = list[wrap(index+k)].song;
        let node = old.get(entry.name);
        if (!node) {
          node = document.createElement('button');
          node.dataset.track = entry.name;
          node.innerHTML = cover(entry, true);
          rack.append(node);
        }
        old.delete(entry.name);
        node.dataset.offset = k;
        node.setAttribute('aria-label', (k ? '翻到 ' : '打开歌曲详情 ') + entry.name);
        node.tabIndex = k ? -1 : 0;
      }
      old.forEach(el => el.remove());
      const center = rack.querySelector('[data-offset="0"]');
      if (rackFocused) center.focus({ preventScroll:true });
      if (!reduce.matches && reshuffle && center.animate) {
        rack.animate([{ opacity:.6, transform:'translateY(10px)' },{opacity:1, transform:'none'}], {duration:240,easing:'ease-out'});
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!rack.isConnected) return;
        const html = connections(row, catalog);
        $('#grooveLinks').innerHTML = html;
        $('.groove-further').hidden = !html;
      });
    }
    function select(name, sync = true) {
      list = shelvesByYear.get(year);
      filter.disabled = !list.some(row => row.clips.length);
      recorded = recorded && !filter.disabled;
      filter.checked = recorded;
      if (recorded) list = list.filter(row => row.clips.length);
      container.querySelectorAll('[data-era]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.era === year)));
      index = Math.max(0,list.findIndex(r => r.song.name === name));
      const months = [...new Set(list.map(row => row.date.slice(5,7)))];
      month.replaceChildren(...months.map(m => new Option(m + ' 月',m)));
      seek.max = list.length;
      seek.disabled = list.length < 2;
      draw(sync);
    }
    const move = n => { index = wrap(index + n); draw(); };
    container.querySelectorAll('[data-era]').forEach(b => b.onclick = () => {
      if (year === b.dataset.era) return;
      year = b.dataset.era;
      select(list[index].song.name);
    });
    container.querySelectorAll('[data-step]').forEach(b => b.onclick = () => move(Number(b.dataset.step)));
    filter.onchange = () => { recorded = filter.checked; select(list[index].song.name); };
    month.onchange = () => { index = list.findIndex(row => row.date.slice(5,7) === month.value); draw(); };
    seek.oninput = () => {
      clearTimeout(pendingSeek);
      const next = Number(seek.value) - 1;
      const name = list[next].song.name;
      seek.parentNode.style.setProperty('--place', 100 * next / Math.max(1,list.length - 1) + '%');
      seek.setAttribute('aria-valuetext', (next + 1) + ' · ' + name);
      $('#groovePos').textContent = (next + 1) + ' / ' + list.length;
      // A fast drag only moves the needle. Fetch covers after settling.
      pendingSeek = setTimeout(() => { index = next; draw(); }, 110);
    };
    seek.onchange = () => {
      clearTimeout(pendingSeek);
      const next = Number(seek.value) - 1;
      if (index !== next) { index = next; draw(); }
    };
    $('#grooveRandom').onclick = () => move(1 + Math.floor(Math.random() * (list.length - 1)));
    let start, swiped = false;
    rack.onpointerdown = e => {
      swiped = false;
      start = e.clientX;
      e.target.closest('button')?.setPointerCapture(e.pointerId);
    };
    rack.onpointercancel = () => { start = null; };
    rack.onpointerup = e => {
      if (start != null && Math.abs(e.clientX-start) > 45) {
        swiped = true;
        move(e.clientX < start ? 1 : -1);
      }
      start = null;
    };
    rack.onclick = e => {
      if (swiped && e.detail) return;
      const target = e.target.closest('[data-offset]');
      if (!target) return;
      const by = Number(target.dataset.offset);
      if (by) move(by);
      else $('#grooveInfo h2 a').click();
    };
    const onKey = e => {
      if (!rack.isConnected || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
          (e.target !== document.body && !$('.groove-stage').contains(e.target)) ||
          e.target.closest('input,select,[contenteditable]') || document.querySelector('.overlay,#playerPanel.maximized')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -1 : 1);
        if (!e.target.isConnected) $('#grooveInfo h2 a').focus({preventScroll:true});
      }
    };
    document.addEventListener('keydown', onKey);
    cleanup = () => {
      document.removeEventListener('keydown', onKey);
      cancelAnimationFrame(frame);
      clearTimeout(pendingSeek);
    };
    select(params.track, false);
  }
  C.registerView('grooves', {title:'唱片长廊', stage:true, render});
})();
