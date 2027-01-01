(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const state = document.documentElement.dataset;
  const presets = Array.from(document.querySelectorAll('[data-view]'));
  const toggles = ['sound','night','lamp','rain'];
  const links = {journal:['me','我的档案 ↗'],deck:['radio','去选曲电台 ↗'],books:['grooves','去唱片长廊 ↗']};
  const pressed = (key, value) => el(key).setAttribute('aria-pressed', String(value));
  const notice = message => { el('notice').textContent = message; };
  function update(data) {
    if (data.ready) {
      state.state = 'ready';
      notice('');
    }
    if (data.error) {
      state.state = 'error';
      notice('当前显示静态场景，仍可进入电台与唱片长廊。');
    }
    if (data.view) {
      presets.forEach(button => {
        if (button.dataset.view === data.view) button.setAttribute('aria-current','true');
        else button.removeAttribute('aria-current');
      });
      const link = links[data.view];
      el('open').hidden = !link;
      if (link) {
        el('open').href = '../#/' + link[0];
        el('open').textContent = link[1];
      }
    }
    for (const id of toggles) if (typeof data[id] === 'boolean') pressed(id, data[id]);
  }
  document.addEventListener('roomstate', e => update(e.detail));
  document.removeEventListener('roomstate', window.bufferRoom);
  window.roomEvents.forEach(update);
  delete window.bufferRoom;
  delete window.roomEvents;
  if (matchMedia('(pointer:coarse)').matches) el('hint').textContent = '拖动环顾　·　双指缩放　·　轻触物件';
  for (const button of presets) {
    button.onclick = () => {
      const view = button.dataset.view;
      window.room.go(view);
      update({view});
    };
    button.onkeydown = e => {
      if (!['ArrowRight','ArrowLeft'].includes(e.key)) return;
      const i = (presets.indexOf(button) + (e.key === 'ArrowRight' ? 1 : -1) + presets.length) % presets.length;
      presets[i].focus();
      presets[i].click();
      e.preventDefault();
    };
  }
  for (const id of toggles) {
    el(id).onclick = async () => {
      const on = el(id).getAttribute('aria-pressed') !== 'true';
      pressed(id, on);
      try { await window.room[id](on); }
      catch { pressed(id, !on); notice('此项操作暂不可用'); }
    };
  }
  el('quality').onchange = e => window.room.quality(e.target.value);
  if (!document.fullscreenEnabled) el('full').hidden = true;
  else {
    document.addEventListener('fullscreenchange', () => pressed('full', !!document.fullscreenElement));
    el('full').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { notice('浏览器未允许全屏显示'); }
    };
  }
  if (!window.room && state.state === 'loading') {
    setTimeout(() => { if (!window.room && state.state === 'loading') update({error:true}); }, 10000);
  }
})();
