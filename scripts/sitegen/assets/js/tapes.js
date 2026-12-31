/* A tape is an ordered collection of recording references, independent of history. */
(function () {
  'use strict';
  const C = window.SUICore, D = window.SUIDomain, Me = window.SUIMe;
  const esc = C.esc;
  const tapes = () => Me.log().tapes;
  const number = i => String(i).padStart(2, '0');

  // Ordered recording IDs are stable across renames and backup restores.
  const inks = [
    ['#ac3337','#f2bd82'], ['#244c60','#9ecfc7'], ['#5b4371','#edb7ae'],
    ['#30564e','#e8cd8f'], ['#a1492a','#f7ce8b'], ['#324377','#efab83']
  ];
  function printTape(tracks) {
    let code = 17;
    const covers = new Set();
    for (const t of tracks) {
      for (const c of t.bv) code = (Math.imul(code,31) + c.charCodeAt(0)) >>> 0;
      if (covers.size < 3) {
        const song = D.findSong(t.name);
        if (song?.wall || song?.art) covers.add(song.wall || song.art);
      }
    }
    const [ink,paper] = inks[code % inks.length];
    const waves = Array.from({length:9},(_,i) => {
      const h = (code >>> (i*3)) % 32;
      return `<path d="M0 ${i*4+10} Q55 ${h-16} 110 ${i*5+8} T260 ${i*4+8}"/>`;
    }).join('');
    const scene = `<svg class="tape-print" viewBox="0 0 260 55" preserveAspectRatio="none">
      <circle cx="${60+code%140}" cy="17" r="14" fill="var(--tint)"/>
      <g stroke="var(--tint)" fill="none" opacity=".7">${waves}</g></svg>`;
    const strip = Array.from(covers,src => `<img alt="" loading="lazy" src="${esc(src)}">`).join('');
    return {scene,strip,ink,paper};
  }

  function cassette(tape) {
    const print = printTape(tape.tracks);
    const years = tape.tracks.map(t => {
      const clip = D.findSong(t.name).bili.find(c => c.bv === t.bv);
      return (clip.live || clip.dt || '').slice(0,4);
    }).filter(Boolean).sort();
    const year = years[0] === years.at(-1) ? years[0] : years[0] + '–' + years.at(-1);
    return `<div class="cassette" style="--tape-ink:${print.ink};--tint:${print.paper}" aria-hidden="true">
      <div class="tape-label"><span>SUI</span><b>${esc(tape.name)}</b><div class="tape-strip">${print.strip}</div></div>
      <div class="tape-heads">${print.scene}<i></i><span></span><i></i></div>
      <div class="tape-bottom">${esc(year || 'SUI')}　/　${number(tape.tracks.length)} ${tape.tracks.length === 1 ? 'TRACK' : 'TRACKS'}</div>
    </div>`;
  }

  function commit(next, panel, message) {
    try { Me.saveTapes(next); }
    catch (e) {
      panel.body.querySelector('[role=alert]').textContent =
        e.name === 'Error' ? e.message : '无法写入浏览器，请检查存储空间';
      return;
    }
    panel.close();
    C.toast(message);
  }

  function editor(tape, original) {
    const panel = C.openModal({
      title:original ? '重命名磁带' : '保存为磁带', kicker:'MIXTAPE',
      body:`<form class="tape-editor">${cassette(tape)}
        <label>磁带名称<input class="input" required maxlength="60" value="${esc(tape.name)}"></label>
        <p>保留这 ${tape.tracks.length} 段录播的版本和顺序，保存在本机「我的档案」。</p>
        <p role="alert"></p><button type="submit" class="btn btn-primary">保存</button></form>`
    });
    const form = panel.body.querySelector('form');
    const input = form.querySelector('input');
    input.select();
    input.oninput = () => {
      form.querySelector('.tape-label b').textContent = input.value;
      input.setCustomValidity('');
    };
    form.onsubmit = e => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name || tapes().some(t => t !== original && t.name === name)) {
        input.setCustomValidity(name ? '已有同名磁带，请换个名字' : '请填写磁带名称');
        input.reportValidity();
        return;
      }
      if (original && !tapes().includes(original)) {
        form.querySelector('[role=alert]').textContent = '磁带已在其他标签页更改，请重新打开';
        return;
      }
      const saved = {name, tracks:tape.tracks};
      commit(original ? tapes().map(t => t === original ? saved : t) : [saved, ...tapes()],
        panel, original ? '磁带已改名' : '磁带已保存到我的档案');
    };
  }

  function capture() {
    const active = C.currentTake();
    const queue = window.SUIQueue.items();
    const tracks = active ? (queue.length ? queue.map(s => ({
      name:s.name, sid:s.sid, bv:D.defaultTake(s).bv, fixed:true
    })) : [{name:active.song.name, sid:active.song.sid, bv:active.clip.bv, fixed:true}]) :
      Me.log().tracks.map(t => ({...t, fixed:true}));
    if (!tracks.length) return C.toast('先打开一段录播或一份歌单');
    editor({ name:tracks[0].name.slice(0,48) + ' · ' + number(tapes().length + 1), tracks });
  }

  function play(tape, index) {
    const songs = tape.tracks.map(t => {
      const song = D.findSong(t.name);
      return {...song, bili:song.bili.filter(c => c.bv === t.bv)};
    });
    window.SUIQueue.set(songs,index);
  }

  function updateCapture() {
    const button = document.querySelector('#tapeShelf [data-capture]');
    if (!button) return;
    const active = C.currentTake();
    button.hidden = !active && !Me.log().tracks.length;
    button.textContent = !active ? '＋ 保存上次队列' :
      window.SUIQueue.size() > 1 ? '＋ 保存当前队列' : '＋ 保存这段录播';
  }
  document.addEventListener('sui:deck-close',updateCapture);
  document.addEventListener('sui:listening',updateCapture);

  function paint() {
    const box = document.getElementById('tapeShelf');
    if (!box) return;
    box.innerHTML = '<div class="tape-intro"><span>把不同场次、不同版本排成一卷，下次按原先的顺序听。</span>' +
      '<button type="button" class="btn btn-sm" data-capture>＋ 保存当前队列</button></div>' +
      (tapes().length ? '<div class="tape-grid">' + tapes().map((t,i) =>
        `<article data-tape="${i}"><button class="tape-play" aria-label="播放 ${esc(t.name)}" data-action="play">
        ${cassette(t)}<strong>▶　${esc(t.name)}</strong></button>
        <div class="tape-tools"><button data-action="show" aria-expanded="false">${t.tracks.length} 段录播 ↓</button>
        <button data-action="rename">改名</button><button data-action="delete">删除</button></div>
        <div class="tape-tracks" hidden></div></article>`).join('') + '</div>' :
        '<p class="sec-note">从<a href="#/radio">选曲电台</a>直接保存一组歌，或在播放器的「队列」里保存自己的顺序。<a href="#/grooves?recorded=1">去唱片长廊选歌 ↗</a></p>');
    updateCapture();
    function showTracks(article, tape, open) {
      const tracks = article.querySelector('.tape-tracks');
      const button = article.querySelector('[data-action=show]');
      tracks.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? '收起 ↑' : tape.tracks.length + ' 段录播 ↓';
      if (open && !tracks.childElementCount) tracks.innerHTML = tape.tracks.map((t,i) => {
        const clip = D.findSong(t.name).bili.find(c => c.bv === t.bv);
        return `<button data-action="play" data-at="${i}"><small>${number(i+1)}</small><span>${esc(t.name)}</span>
          <time>${esc(clip.live || clip.dt || '')}</time><small>${clip.d ? D.fmtDur(clip.d) : ''}</small></button>`;
      }).join('');
    }
    if (tapes().length === 1 && matchMedia('(min-width:900px)').matches) {
      showTracks(box.querySelector('article'), tapes()[0], true);
    }
    box.onclick = e => {
      if (e.target.closest('[data-capture]')) return capture();
      const article = e.target.closest('[data-tape]');
      const button = e.target.closest('button');
      if (!article || !button) return;
      const tape = tapes()[Number(article.dataset.tape)];
      switch (button.dataset.action) {
        case 'play': return play(tape, Number(button.dataset.at || 0));
        case 'rename': return editor(tape, tape);
        case 'delete': {
          const panel = C.openModal({title:'删除这卷磁带？',
            body:'<p>' + esc(tape.name) + ' · ' + tape.tracks.length + ' 段录播</p>' +
              '<p role="alert"></p><button class="btn" data-cancel>取消</button> <button class="btn btn-primary" data-remove>确认删除</button>'});
          panel.body.querySelector('[data-cancel]').onclick = () => panel.close();
          panel.body.querySelector('[data-remove]').onclick = () => commit(tapes().filter(t => t !== tape),panel,'磁带已删除');
          return;
        }
        case 'show': return showTracks(article, tape, button.getAttribute('aria-expanded') !== 'true');
      }
    };
  }

  function fromStation(name, songs) {
    const tracks = songs.filter(D.canPlay).map(s => ({
      name:s.name, sid:s.sid, bv:D.defaultTake(s).bv, fixed:true
    }));
    if (tracks.length) editor({name, tracks});
  }
  window.SUITapes = {capture,paint,fromStation};
})();
