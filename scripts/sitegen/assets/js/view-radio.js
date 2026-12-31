/* Offline programme selector. Every playable result goes through the existing queue. */
(function () {
  'use strict';
  const C = window.SUICore, D = window.SUIDomain, esc = C.esc;
  const presets = [
    ['夜行','午夜来信','沿着城市的灯，听一段回家的路。'],
    ['夏日','夏日海风','从橙子汽水到海边，留住一个长长的夏天。'],
    ['星月','星月漫游','把歌里的月亮、水星和银河串成一条航线。'],
    ['心动','怦然心动','唱给那个还没说出口的名字。'],
    ['','自由选曲','从曲风、心情或主题开始，选出今天想听的歌。']
  ];
  const pad = n => String(n).padStart(2,'0');
  const url = s => C.buildHash('song', {}, encodeURIComponent(s.name));
  const pageSize = 24;

  // Sleeve numbers follow the station dial. The illustration stays put as filters change.
  const sleeves = [
    ['07','NIGHT MAIL','#243653','#f7d8a2',
      '<circle cx="169" cy="102" r="64" fill="#f7d8a2"/><path fill="#101b30" d="M0 166h32v-29h19v12h18v-24h24v34h16v-45h18v48h49v-30h27v20h14v-47h14v25h9v110H0Z"/>' +
      Array.from({length:6},(_,i)=>`<path d="M38 ${173+i*9}h196" stroke="#ffc880" stroke-width="3" stroke-dasharray="${i+2} 6 3 14 3 7 3 20" stroke-dashoffset="${i*17}"/>`).join('')],
    ['08','SEA BREEZE','#a3d8df','#163d50',
      '<circle cx="154" cy="112" r="78" fill="#ffb765"/><path fill="#247992" d="M0 132H240V240H0Z"/><path stroke="#fffbde" stroke-width="3" fill="none" d="M0 155q27-11 74 0t82 0t90 0M0 191q34-14 93 0t95 0t70 0M51 90q13-3 17 6q3-13 20-12M191 34q10 0 13 7q4-11 18-10"/>'],
    ['06','LUNAR ORBIT','#332959','#efdbbc',
      '<circle cx="165" cy="124" r="64" fill="#7664a8"/><g fill="none" stroke="#ffdfbd" transform="rotate(-28 147 124)"><ellipse cx="147" cy="124" rx="116" ry="32"/><ellipse cx="147" cy="124" rx="128" ry="38"/></g><circle cx="64" cy="148" r="11" fill="#edb0aa"/>'],
    ['14','HEARTBEAT','#efaeac','#661e36',
      '<path fill="#ba3f53" d="M143 213C-26 96 92 2 143 82C203 0 297 104 143 213Z"/><path fill="#fff0ce" d="M55 126c-33-19-10-39 0-22c15-17 33 6 0 22M206 46c-20-12-7-23 0-13c8-9 17 3 0 13"/>'],
    ['21','FREE MIX','#ecdcb6','#272326',
      '<circle cx="154" cy="119" r="89" fill="#b3332d"/><path d="M0 210L240 112V240H0Z" fill="#223344"/><path fill="none" stroke="#ecdbad" stroke-width="2" d="M50 211L240 133M63 215L240 143M78 219L240 153"/>']
  ];
  function sleeve(i) {
    const [hero, label, paper, ink, scene] = sleeves[i];
    return `<div class="air-print" style="--paper-stock:${paper};--print-ink:${ink}">
      <svg viewBox="0 0 240 240" fill="currentColor">${scene}
        <path d="M207 64l2 9 9 2-9 2-2 9-2-9-9-2 9-2ZM89 27l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z"/>
        <path d="M10 12V228" stroke="currentColor" stroke-width="2"/>
      </svg>
      <b>${pad(i+1)}</b><small>SUI　/　${label}</small>
      <img alt="" src="assets/hero/hero-${hero}.webp">
    </div>`;
  }

  function shuffleQueue(songs) {
    const batch = songs.slice();
    for (let i = batch.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [batch[i], batch[j]] = [batch[j], batch[i]];
    }
    // Repeated shuffle clicks should start a different track whenever possible.
    if (batch.length > 1 && batch[0].name === C.currentTake()?.song.name)
      [batch[0],batch[1]] = [batch[1],batch[0]];
    window.SUIQueue.set(batch,0);
  }

  function render(params, container) {
    const options = {
      genre:['曲风与分类',window.SUI.songs.tags.map(g => g.tag)],
      mood:['心情',D.radioGroups.filter(g => g.kind === 'mood').map(g => g.title)],
      theme:['主题',D.radioGroups.filter(g => g.kind === 'theme').map(g => g.title)],
      lang:['语言',[...new Set(D.songs().map(s => s.lang))]]
    };
    const state = {theme:params.theme === undefined ? '夜行' : params.theme, recorded:params.recorded === '1'};
    const selects = Object.entries(options).map(([key,[title,values]]) => {
      if (key !== 'theme') state[key] = params[key];
      if (!values.includes(state[key])) state[key] = '';
      return '<label>' + title + '<select class="select" data-filter="' + key + '"><option value="">全部</option>' +
        values.map(v => '<option' + (state[key] === v ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select></label>';
    }).join('');
    container.innerHTML = `<header class="air-head"><div class="pg-main">
      <div class="air-meta"><a href="#/songs">← 歌曲</a><h1>选曲电台</h1><small>SUI RADIO</small><button id="airShare" title="复制当前选曲条件的链接">复制选曲链接 ↗</button></div>
      <div class="air-banner"><div><h2 id="airName"></h2><p id="airCaption"></p>
      </div><div class="air-actions"><button class="btn" id="airPlay"></button>
      <button id="airShuffle"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 5h3c5 0 6 10 11 10h3m-3-3 3 3-3 3M1 15h3q2 0 4-3m4-4q2-3 4-3h2m-3-3 3 3-3 3"/></svg>随机播放</button></div><div class="air-art" aria-hidden="true"></div></div>
      <div class="air-presets" role="group" aria-label="主题歌单">${presets.map((p,i) =>
        '<button data-station="' + i + '"><small>' + pad(i+1) + '</small>' + p[1] + '</button>').join('')}</div>
      </div></header>
      <div class="pg-main air-main">
        <div class="air-controls">${selects}
          <label class="air-check"><input type="checkbox" id="airRecorded" ${state.recorded ? 'checked' : ''}>只看可播放</label>
          <button id="airReset">清空筛选</button></div>
        <div class="air-notes"><h2 id="airCount" tabindex="-1" aria-live="polite"></h2>
          <span>心情与主题为编辑联想，仅标注部分曲目。</span>
          <button id="airTape" class="btn btn-sm">保存为磁带</button></div>
        <div id="airList"></div><button class="btn" id="airMore">显示更多 ↓</button>
      </div>`;
    const $ = sel => container.querySelector(sel);
    const selectsEl = container.querySelectorAll('[data-filter]');
    let result, visible;
    $('#airShare').onclick = () => {
      const hash = C.buildHash('radio', {...state, theme:state.theme || 'free', recorded:state.recorded ? '1' : ''});
      const link = new URL(hash, location.protocol === 'file:' ? 'https://suijisui.uk/' : location.href);
      link.search = '';
      C.copy(link.href, '已复制链接，打开即可还原筛选条件');
    };
    function wishButton(song) {
      const on = window.SUIMe.has(song.name);
      return `<button data-wish="${esc(song.name)}" aria-pressed="${on}"
        aria-label="${on ? '从想听清单移除' : '加入想听清单'} ${esc(song.name)}">${on ? '♥' : '♡'}</button>`;
    }
    function append() {
      const block = result.slice(visible, visible + pageSize);
      $('#airList').insertAdjacentHTML('beforeend', block.map((s,i) =>
        `<div class="air-row" style="--arrival:${Math.min(5,i)}"><a href="${url(s)}">
          <small>${pad(visible+i+1)}</small>
          ${s.wall || s.art ? '<img class="track-art" loading="lazy" alt="" width="48" height="48" src="' + esc(s.wall || s.art) + '">' : '<i aria-hidden="true">♪</i>'}
          <span><strong>${esc(s.name)}</strong><small>${esc(s.artist || s.lang)}</small></span>
          <span class="air-tags">${esc([...D.radioLabels(s),...(s.tags || [])].slice(0,4).join(' · '))}</span>
          <small class="air-language">${esc(s.lang)}</small></a>
          ${wishButton(s)}
          ${D.canPlay(s) ? '<button data-tune="' + (visible+i) + '" aria-label="播放 ' + esc(s.name) + '">▶</button>' : '<small>' + (s.bili?.length ? '已下架' : '无录播') + '</small>'}</div>`).join(''));
      visible += block.length;
      $('#airMore').hidden = visible >= result.length;
      $('#airMore').textContent = '再显示 ' + Math.min(pageSize, result.length - visible) + ' 首 · 剩余 ' + (result.length - visible) + ' 首 ↓';
    }
    function saveState() {
      C.replaceQuiet('radio', {...state,theme:state.theme || 'free', recorded:state.recorded ? '1' : '',
        page:String(Math.max(1, Math.ceil(visible/pageSize)))});
    }
    function matches(filters) {
      const active = D.radioGroups.filter(g => g.title === filters[g.kind]);
      const source = active.length ? active[0].songs.map(i => D.songs()[i]) : D.songs();
      return source.filter(s => (!filters.recorded || D.canPlay(s)) &&
        (!filters.genre || s.tags?.includes(filters.genre)) && (!filters.lang || s.lang === filters.lang) &&
        active.every(g => g.ids.has(s.i)));
    }
    function alternatives() {
      const choices = Object.keys(state).filter(key => state[key]).map(key => {
        const n = matches({...state, [key]:''}).length;
        const label = key === 'recorded' ? '只看可播放' : state[key];
        return n ? `<button data-relax="${key}">取消「${esc(label)}」 · ${n} 首</button>` : '';
      }).join('');
      return '<div class="air-empty"><strong>没有同时符合这些条件的歌曲</strong>' +
        (choices ? '<p>保留其他条件，试试以下选择</p>' + choices : '<p>请调整两项或更多条件。</p>') +
        '<button data-clear>查看全部歌曲</button></div>';
    }
    function refresh(sync) {
      const preset = presets.find(p => p[0] === state.theme) || presets.at(-1);
      result = matches(state);
      const playable = result.filter(D.canPlay);
      const name = state.theme && !preset[0] ? state.theme : preset[1];
      $('#airTape').hidden = !playable.length;
      $('#airTape').textContent = '＋ 保存为磁带 · ' + playable.length + ' 首';
      $('#airTape').onclick = () => window.SUITapes.fromStation(name, playable);
      $('#airName').textContent = name;
      $('#airCaption').textContent = state.theme && !preset[0] ? '从「' + name + '」联想到的旋律。' : preset[2];
      const station = presets.indexOf(preset);
      const art = $('.air-art');
      if (art.dataset.sleeve !== String(station)) {
        art.dataset.sleeve = String(station);
        art.innerHTML = sleeve(station);
      }
      $('#airShuffle').disabled = playable.length < 2;
      $('#airShuffle').onclick = () => shuffleQueue(playable);
      $('#airPlay').disabled = !playable.length;
      $('#airPlay').textContent = playable.length ? '▶　播放这组 · ' + playable.length + ' 首' : '暂无可播录音';
      $('#airPlay').onclick = () => window.SUIQueue.set(playable,0);
      container.querySelectorAll('[data-station]').forEach((b,i) =>
        b.setAttribute('aria-pressed', String(presets[i] === preset)));
      for (const s of selectsEl) s.value = state[s.dataset.filter];
      $('#airRecorded').checked = state.recorded;
      $('#airCount').textContent = '选曲结果 · ' + result.length + ' 首';
      $('#airList').innerHTML = result.length ? '' : alternatives();
      visible = 0;
      append();
      if (sync) saveState();
      else {
        const pages = Math.min(Number(params.page) || 1, Math.ceil(result.length/pageSize));
        for (let i = 1; i < pages; i++) append();
      }
    }
    function reset() {
      for (const key in options) state[key] = '';
      state.recorded = false;
      refresh(true);
    }
    $('.air-presets').onclick = e => {
      const target = e.target.closest('[data-station]');
      if (!target) return;
      state.theme = presets[Number(target.dataset.station)][0];
      refresh(true);
    };
    $('.air-controls').onchange = e => {
      const field = e.target.dataset.filter;
      if (field) state[field] = e.target.value;
      else state.recorded = e.target.checked;
      refresh(true);
    };
    $('#airReset').onclick = reset;
    $('#airMore').onclick = e => {
      const start = visible;
      append();
      saveState();
      if (!e.detail) $('#airList').children[start]?.querySelector('a').focus();
    };
    $('#airList').onclick = e => {
      const relax = e.target.closest('[data-relax]');
      if (relax || e.target.closest('[data-clear]')) {
        if (relax) {
          state[relax.dataset.relax] = relax.dataset.relax === 'recorded' ? false : '';
          refresh(true);
        } else reset();
        $('#airCount').focus({preventScroll:true});
        return;
      }
      const button = e.target.closest('[data-tune]');
      if (button) window.SUIQueue.set(result, Number(button.dataset.tune));
    };
    refresh(false);
  }
  C.registerView('radio',{title:'选曲电台',stage:true,render});
})();
