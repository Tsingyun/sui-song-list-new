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
      <div class="air-meta"><a href="#/songs">← 歌曲</a><h1>选曲电台</h1><small>SUI RADIO</small></div>
      <div class="air-banner"><div><h2 id="airName"></h2><p id="airCaption"></p>
      <button class="btn" id="airPlay"></button></div><div class="air-art" aria-hidden="true"></div></div>
      <div class="air-presets" role="group" aria-label="主题歌单">${presets.map((p,i) =>
        '<button data-station="' + i + '"><small>' + pad(i+1) + '</small>' + p[1] + '</button>').join('')}</div>
      </div></header>
      <div class="pg-main air-main">
        <div class="air-controls">${selects}
          <label class="air-check"><input type="checkbox" id="airRecorded" ${state.recorded ? 'checked' : ''}>只看可播放</label>
          <button id="airReset">清空筛选</button></div>
        <div class="air-notes"><h2 id="airCount" tabindex="-1" aria-live="polite"></h2>
          <span>心情与主题为编辑联想，仅标注部分曲目。</span></div>
        <div id="airList"></div><button class="btn" id="airMore">显示更多 ↓</button>
      </div>`;
    const $ = sel => container.querySelector(sel);
    const selectsEl = container.querySelectorAll('[data-filter]');
    let result, visible;
    function append() {
      const block = result.slice(visible, visible + pageSize);
      $('#airList').insertAdjacentHTML('beforeend', block.map((s,i) =>
        `<div class="air-row" style="--arrival:${Math.min(5,i)}"><a href="${url(s)}">
          <small>${pad(visible+i+1)}</small>
          ${s.wall || s.art ? '<img class="track-art" loading="lazy" alt="" width="48" height="48" src="' + esc(s.wall || s.art) + '">' : '<i aria-hidden="true">♪</i>'}
          <span><strong>${esc(s.name)}</strong><small>${esc(s.artist || s.lang)}</small></span>
          <span class="air-tags">${esc([...D.radioLabels(s),...(s.tags || [])].slice(0,4).join(' · '))}</span>
          <small class="air-language">${esc(s.lang)}</small></a>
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
      $('#airName').textContent = name;
      $('#airCaption').textContent = state.theme && !preset[0] ? '从「' + name + '」联想到的旋律。' : preset[2];
      const cover = result.find(s => s.art);
      const art = $('.air-art');
      art.innerHTML = cover ? '<img alt="" src="' + esc(cover.art) + '">' : '<i>SUI</i>';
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
