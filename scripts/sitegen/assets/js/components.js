/* ═══════ 组件：播放器 / 弹层框架 / 盲盒 / 我要补充 / 导出 / 页脚 ═══════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  /* ═══════ 弹层框架 ═══════ */
  var modalStack = [];
  C.openModal = function (opts) {
    // opts: {kicker, title, body (Node|string), wide, cls, onClose}
    //   cls 是附加在 .modal 上的修饰类（宽度/内部排版），wide 只是它的兼容旧写法
    var root = document.getElementById('modalRoot');
    var overlay = C.h(
      '<div class="overlay" role="dialog" aria-modal="true">' +
      '<div class="modal' + (opts.wide ? ' wide' : '') +
      (opts.cls ? ' ' + esc(opts.cls) : '') + '">' +
      '<div class="modal-head">' +
      (opts.kicker ? '<span class="modal-kicker">' + esc(opts.kicker) + '</span>' : '') +
      '<h3>' + esc(opts.title || '') + '</h3>' +
      '<button type="button" class="modal-x" aria-label="关闭">✕</button>' +
      '</div>' +
      '<div class="modal-body"></div>' +
      '</div></div>'
    );
    overlay.setAttribute('aria-label', opts.title || opts.kicker || '对话框');
    var body = overlay.querySelector('.modal-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);
    /* v3.7.13：弹层里的输入框（我要补充等）同样做反自动填充加固，
       且必须在下面 focus() 之前完成 —— Edge 是在聚焦那一刻弹历史下拉的 */
    if (C.hardenAutofill) C.hardenAutofill(body);

    /* v3.8.0：关闭不再是瞬间 remove。
       ① 先从 stack 摘掉，避免 closeAllModals 再点一次；
       ② .closing 播放 180ms 逆行（遮罩淡出 + 卡片下沉缩小）；
       ③ cleanup 才移除节点、解锁 body、还原焦点、执行 onClose。
       路由切换调 closeAllModals(true) 时必须跳过动画 —— 否则旧遮罩会拖住
       body 滚动锁 180ms，用户看到的是「点了导航没反应」。 */
    var closing = false, done = false;
    var lastFocus = document.activeElement && document.activeElement !== document.body
      ? document.activeElement : null;

    function cleanup(restoreFocus) {
      if (done) return;
      done = true;
      overlay.remove();
      document.body.style.overflow = modalStack.length ? 'hidden' : '';
      if (restoreFocus && lastFocus && lastFocus.isConnected && (!modalStack.length || modalStack.at(-1).overlay.contains(lastFocus))) {
        try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* 元素已不可聚焦 */ }
      }
      if (opts.onClose) opts.onClose();
    }

    function close(instant) {
      if (done) return;
      if (closing) { if (instant) cleanup(false); return; }
      closing = true;
      modalStack = modalStack.filter(function (m) { return m !== api; });
      overlay.classList.add('closing');
      /* 遮罩与卡片各自退场：桌面 modalOut（下沉缩小）、移动端 modalDown（回落）。
         只给 overlay 加类的话，卡片会原地停 180ms 再被 remove，看起来像卡住。 */
      var card = overlay.querySelector('.modal');
      if (card) card.classList.add('closing');
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (instant || reduce) { cleanup(!instant); return; }
      setTimeout(function () { cleanup(true); }, 180);
    }
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    /* 不能直接传 close：click 的 Event 会被当成 instant 参数，退出动画就没了 */
    overlay.querySelector('.modal-x').addEventListener('click', function () { close(); });
    var api = { close: close, overlay: overlay, body: body };
    modalStack.push(api);
    root.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    function stops(scope) {
      return Array.from(scope.querySelectorAll('a[href],input,select,textarea,button,summary,[tabindex]'))
        .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
          el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    }
    overlay.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || e.defaultPrevented || modalStack.at(-1) !== api) return;
      const items = stops(overlay);
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0]).focus();
      }
    });
    ((!opts.initialClose && stops(body)[0]) || overlay.querySelector('.modal-x')).focus({ preventScroll: true });
    /* 长详情的修复关键：聚焦可能把弹窗内容滚到底部（v3.7.9 前用户打开详情
       直接看到结尾、要往上滚才能找到开头），聚焦后一律回到内容顶部 */
    body.scrollTop = 0;
    return api;
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalStack.length && !e.isComposing && !e.defaultPrevented) {
      e.preventDefault();
      modalStack.at(-1).close();
    }
  });
  C.closeAllModals = function (instant) {
    while (modalStack.length) modalStack[modalStack.length - 1].close(instant);
  };

  /* ═══════ 浮动播放器 ═══════ */
  var player = {
    song: null, clipIdx: 0, maximized: false, savedPos: null
  };
  var els = {};

  C.currentTake = () => player.song && { song:player.song, clip:player.song.bili[player.clipIdx] };

  function playerUrl(bv) {
    return 'https://player.bilibili.com/player.html?bvid=' + bv + '&autoplay=1&high_quality=1&danmaku=0';
  }

  C.unavailable = (song,clip) => {
    if (clip?.check?.state !== 'gone') return false;
    const panel = C.openModal({title:'这段录播已下架',body:
      '<p>' + esc(clip.t || song.name) + '</p><p>核查日期 ' + esc(clip.check.date) +
      ' · <a class="il" target="_blank" rel="noopener" href="https://www.bilibili.com/video/' +
      esc(clip.bv) + '">原始链接 ↗</a></p><p>演唱记录已保留。可前往歌曲档案另选版本。</p>' +
      '<a class="btn" href="' + C.buildHash('song',{at:'versions'},encodeURIComponent(song.name)) +
      '">查看录播版本</a>'});
    panel.body.querySelector('.btn').onclick=()=>panel.close();
    return true;
  };
  C.openPlayer = function (song, clipIdx) {
    if (C.unavailable(song,song?.bili?.[clipIdx || 0])) return;
    if (!song || !song.bili || !song.bili.length) return;
    if (window.SUIQueue) {
      const queued = SUIQueue.items();
      if (queued.length && queued[SUIQueue.index()] !== song) {
        // Opening the same BV from the song archive must restore all versions.
        const index = queued.findIndex(s => s.name === song.name && s.reviewYear === song.reviewYear &&
          (D.defaultTake(s) || s.bili[0]).bv === song.bili[clipIdx || 0]?.bv);
        if (index >= 0) return SUIQueue.play(index);
        SUIQueue.clear();
      }
    }
    player.song = song;
    player.clipIdx = clipIdx || 0;
    els.panel = els.panel || document.getElementById('playerPanel');
    showClip();
    var wasOpen = els.panel.classList.contains('open');
    els.panel.hidden = false;
    if (!wasOpen) {
      /* 先清 .open 再强制 reflow：如果上一次关闭动画还没走完就重新打开，
         这一步能让 transition 从「缩回」状态重新起跑，而不是直接跳到终点。 */
      els.panel.classList.remove('open');
      void els.panel.offsetWidth;
      els.panel.classList.add('open');
    }
    document.getElementById('backTop').classList.remove('visible');
  };

  // Keep the embedded player mounted when only the surrounding layout changes.
  function setFrame(wide) {
    els.panel.classList.toggle('room-wide', wide);
    document.getElementById('deckStandard').setAttribute('aria-pressed', String(!wide));
    document.getElementById('deckWide').setAttribute('aria-pressed', String(wide));
  }

  function roomNotes(song, clip) {
    const list = document.getElementById('takeList');
    const label = document.getElementById('takeLabel');
    const versions = song.bili.length > 1;
    const rows = versions ? song.bili : (clip.live ? D.songsOnDay(clip.live) : [song.name]);
    label.textContent = versions ? '录播版本 · ' + rows.length : (clip.live ? '同场曲目 · ' + rows.length : '歌曲档案');
    list.replaceChildren(...rows.map((row, i) => {
      const item = document.createElement(versions ? 'button' : 'a');
      const current = versions ? i === player.clipIdx : row === song.name;
      const no = document.createElement('span');
      no.textContent = String(i + 1).padStart(2, '0');
      const main = document.createElement('span');
      main.textContent = versions ? row.live || row.dt || '录播 ' + (i + 1) : row;
      const end = document.createElement('span');
      end.textContent = versions ? (row.d ? D.fmtDur(row.d) : '') : '↗';
      item.append(no, main, end);
      if (current) item.setAttribute('aria-current','true');
      if (versions) {
        item.type = 'button';
        item.addEventListener('click', () => {
          if (current || C.unavailable(song,row)) return;
          player.clipIdx = i;
          showClip();
          list.children[i].focus({preventScroll:true});
        });
      } else item.href = C.buildHash('song', {}, encodeURIComponent(row));
      return item;
    }));
    revealTake();
  }

  function revealTake() {
    const list = document.getElementById('takeList');
    const active = list.querySelector('[aria-current]');
    list.scrollTop = active ? active.offsetTop - active.offsetHeight : 0;
  }

  function showClip() {
    var song = player.song;
    var clip = song.bili[player.clipIdx];
    els.panel = els.panel || document.getElementById('playerPanel');
    window.SUIMe.listen(song, clip);
    const art = document.getElementById('deckArt');
    art.hidden = !song.art;
    if (song.art) art.src = song.art;
    else art.removeAttribute('src');
    if (els.panel.classList.contains('open') && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      els.panel.querySelector('.player-titles').animate(
        [{ opacity:.4, transform:'translateY(5px)' },{ opacity:1, transform:'none' }],
        { duration:200, easing:'ease-out' });
    }
    document.getElementById('playerSongName').href = C.buildHash('song', {sid:song.sid}, encodeURIComponent(song.name));
    document.getElementById('playerSongName').textContent = song.name;
    const date = document.createElement('span');
    date.style.whiteSpace = 'nowrap';
    date.textContent = (clip.live || (clip.dt ? '投稿 '+clip.dt : '日期待核')) + (clip.check ? ' · '+D.clipStatus(clip) : '') + (clip.d ? ' · ' + D.fmtDur(clip.d) : '');
    document.getElementById('playerSongMeta').replaceChildren((song.artist || '—') + ' ', date);
    const live = document.getElementById('deckLive');
    live.hidden = !clip.live;
    if (clip.live) {
      live.href = C.buildHash('live', {}, clip.live);
      live.textContent = '查看本场歌单 →';
    }
    var link = document.getElementById('playerBiliLink');
    link.href = 'https://www.bilibili.com/video/' + clip.bv;
    document.getElementById('deckSource').href = link.href;
    const wish = document.getElementById('deckWish');
    const saved = window.SUIMe.has(song.name);
    wish.dataset.wish = song.name;
    wish.setAttribute('aria-pressed', String(saved));
    wish.setAttribute('aria-label', (saved ? '从想听清单移除 ' : '加入想听清单 ') + song.name);
    wish.textContent = saved ? '♥' : '♡';
    roomNotes(song, clip);
    var sel = document.getElementById('playerClipSelect');
    if (song.bili.length > 1) {
      sel.style.display = '';
      sel.innerHTML = song.bili.map(function (c, i) {
        return '<option value="' + i + '"' + (i === player.clipIdx ? ' selected' : '') + '>' +
            esc((c.live || (c.dt ? '投稿 ' + c.dt : '日期待核')) + (c.d ? ' ' + D.fmtDur(c.d) : '') +
              (c.check ? ' · ' + D.clipStatus(c) : '')) + '</option>';
      }).join('');
    } else {
      sel.style.display = 'none';
    }
    document.getElementById('playerIframe').src = playerUrl(clip.bv);
  }

  function closePlayer() {
    const toggle = document.getElementById('queueToggle');
    if (toggle.getAttribute('aria-expanded') === 'true') toggle.click();
    els.panel = els.panel || document.getElementById('playerPanel');
    els.panel.classList.remove('open');
    var iframe = document.getElementById('playerIframe');
    /* 220ms 等缩回动画结束再 display:none；期间若用户重新打开，
       .open 会被加回来，这里的守卫就不会把新开的播放器藏掉。 */
    setTimeout(function () {
      if (!els.panel.classList.contains('open')) els.panel.hidden = true;
    }, 220);
    setTimeout(function () { if (els.panel.hidden) iframe.src = ''; }, 300);
    player.song = null;
    setFolded(false);
    document.dispatchEvent(new Event('sui:deck-close'));
    setMaximized(false);
  }

  function setFolded(folded) {
    const button = document.getElementById('foldVideo');
    els.panel.classList.toggle('video-folded', folded);
    button.textContent = folded ? '看画面' : '收画面';
    button.setAttribute('aria-expanded', String(!folded));
    document.getElementById('playerVideo').inert = folded;
  }

  function setMaximized(on) {
    if (on) setFolded(false);
    player.maximized = on;
    els.panel = els.panel || document.getElementById('playerPanel');
    els.panel.classList.toggle('maximized', on);
    if (on) revealTake();
    else setFrame(false);
    if (!on) {
      els.panel.style.left = ''; els.panel.style.top = '';
      els.panel.style.right = ''; els.panel.style.bottom = '';
    }
    var mb = document.getElementById('playerMaximize');
    const mobile = matchMedia('(max-width: 640px)').matches;
    mb.textContent = on ? (matchMedia('(min-width:901px)').matches ? '回到小窗' : '收起') : (mobile ? '展开' : '听歌室');
    mb.title = on ? '收起' : '展开沉浸';
    mb.setAttribute('aria-label', on ? '收起播放器' : '展开听歌室');
    mb.setAttribute('aria-expanded', String(on));
    els.panel.scrollTop = 0;
    mb.setAttribute('aria-label', mb.title + '播放器');
  }

  function bindPlayer() {
    els.panel = document.getElementById('playerPanel');
    setMaximized(false);
    matchMedia('(min-width:901px)').addEventListener('change', () => setMaximized(player.maximized));
    matchMedia('(max-width: 640px)').addEventListener('change', () => setMaximized(false));
    C.onRoute(() => { if (player.maximized) setMaximized(false); });
    document.addEventListener('keydown', e => {
      if (player.maximized && e.key === 'Escape' && !e.defaultPrevented &&
          !document.querySelector('.overlay, #palResults:not([hidden])')) C.gestures.resize(els.panel, () => setMaximized(false));
    });
    document.getElementById('deckCopy').onclick = () =>
      C.copy(document.getElementById('deckSource').href, '已复制当前录播的 B 站链接');
    document.getElementById('foldVideo').onclick = () =>
      C.gestures.fold(document.getElementById('playerVideo'), () =>
        setFolded(!els.panel.classList.contains('video-folded')));
    document.getElementById('deckStandard').onclick = () => setFrame(false);
    document.getElementById('deckWide').onclick = () => setFrame(true);
    document.getElementById('playerClose').addEventListener('click', closePlayer);
    document.getElementById('playerClipSelect').addEventListener('change', function () {
      if (C.unavailable(player.song,player.song.bili[Number(this.value)])) {
        this.value = String(player.clipIdx);
        return;
      }
      player.clipIdx = parseInt(this.value, 10);
      showClip();
    });
    document.getElementById('playerMaximize').addEventListener('click', function () {
      C.gestures.resize(els.panel, () => setMaximized(!player.maximized));
    });

    /* 拖拽（桌面 + 触屏） */
    var bar = document.getElementById('playerDrag');
    // Keep a dragged deck inside the viewport when its queue or video expands.
    function fitDeck() {
      const panel = els.panel;
      if (player.maximized || !panel.style.top || panel.hidden) return;
      const maxY = innerHeight - panel.offsetHeight - 8;
      panel.style.top = Math.max(headHeight()+8, Math.min(parseFloat(panel.style.top), maxY)) + 'px';
      panel.style.left = Math.max(8, Math.min(parseFloat(panel.style.left), innerWidth-panel.offsetWidth-8)) + 'px';
    }
    if (window.ResizeObserver) new ResizeObserver(fitDeck).observe(els.panel);
    window.addEventListener('resize', fitDeck);
    var dragging = false, dx = 0, dy = 0;
    function start(e) {
      if (player.maximized || matchMedia('(max-width: 640px)').matches) return;
      if (e.target.closest('.player-btn, .player-select, .player-link, a, button')) return;
      dragging = true;
      var rect = els.panel.getBoundingClientRect();
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      dx = cx - rect.left; dy = cy - rect.top;
      els.panel.style.right = 'auto';
      els.panel.style.bottom = 'auto';
      els.panel.style.left = rect.left + 'px';
      els.panel.style.top = rect.top + 'px';
      e.preventDefault();
    }
    function move(e) {
      if (!dragging) return;
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      var vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
      var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      var nx = Math.max(8, Math.min(cx - dx, vw - els.panel.offsetWidth - 8));
      /* 下界不能是 8：顶栏永远可点（z=910），播放器若能被拖到顶栏带上就会盖住
         导航 —— 又是「点标签没反应」。这里按当前顶栏高度把上界让出来。 */
      var ny = Math.max(headHeight() + 8, Math.min(cy - dy, vh - els.panel.offsetHeight - 8));
      els.panel.style.left = nx + 'px';
      els.panel.style.top = ny + 'px';
      e.preventDefault();
    }
    function end() { dragging = false; }
    bar.addEventListener('mousedown', start);
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', end);
    bar.addEventListener('touchstart', start, { passive: false });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end);
  }

  /* ═══════ 盲盒 ═══════ */
  function openBlindbox() {
    var songs = D.songs();
    var api = C.openModal({
      kicker: 'BLIND BOX',
      title: '随机一首',
      body: '<div class="rnd-slot mono" style="height:3.2rem;overflow:hidden;border:1px solid var(--line);border-radius:5px;position:relative;background:var(--paper);">' +
        '<div class="rnd-reel"></div>' +
        '<div class="rnd-hint" style="position:absolute;inset:0;display:grid;place-items:center;background:var(--paper);font-size:var(--fs-sm);color:var(--ink-3);letter-spacing:.08em;transition:opacity .25s ease;">' +
        '? ? ? &nbsp;·&nbsp; 共 ' + D.fmtInt(songs.length) + ' 首 · 点击「抽一首」开始</div>' +
        '</div>' +
        '<div class="rnd-result" aria-live="polite" style="display:none;margin-top:1.2rem;text-align:center;">' +
        '<img class="rnd-jacket" alt="" hidden>' +
        '<a class="rnd-name" style="font-family:var(--serif);font-size:1.7rem;font-weight:900;"></a>' +
        '<div class="rnd-meta mono" style="font-size:var(--fs-sm);color:var(--ink-3);margin-top:.3rem;"></div>' +
        '<div class="rnd-actions" style="display:flex;gap:.5rem;justify-content:center;margin-top:1rem;"></div>' +
        '</div>' +
        '<div style="text-align:center;margin-top:1.2rem;"><button type="button" class="btn btn-primary" id="rndDraw">抽一首</button></div>'
    });
    var reel = api.body.querySelector('.rnd-reel');
    var hint = api.body.querySelector('.rnd-hint');
    var btn = api.body.querySelector('#rndDraw');
    var result = api.body.querySelector('.rnd-result');
    var rolling = false;

    /* 滚动单元：只放无信息量的音符符号，
       抽取前与滚动过程中都不出现任何真实歌名，结果只在动画结束后揭晓 */
    var GLYPHS = ['♪', '♫', '♩', '♬'];
    function fillMask(n) {
      var html = '';
      for (var i = 0; i < n; i++) {
        html += '<div style="height:3.2rem;display:grid;place-items:center;font-size:1.35rem;color:var(--line-strong);">' +
          GLYPHS[i % GLYPHS.length] + '</div>';
      }
      reel.innerHTML = html;
    }

    function pick() {
      return songs[Math.floor(Math.random() * songs.length)];
    }

    function roll(steps, done) {
      if (matchMedia('(prefers-reduced-motion:reduce)').matches) { done(); return; }
      fillMask(steps + 1);
      reel.style.transition = 'none';
      reel.style.transform = 'translateY(0)';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          reel.style.transition = 'transform .74s cubic-bezier(.15,.8,.25,1)';
          reel.style.transform = 'translateY(-' + steps * 3.2 + 'rem)';
        });
      });
      setTimeout(() => { if (reel.isConnected) done(); }, 800);
    }

    function showResult(picked) {
      result.style.display = '';
      const cover = result.querySelector('.rnd-jacket');
      cover.hidden = !picked.art;
      if (picked.art) cover.src = picked.wall || picked.art;
      reel.parentElement.hidden = true;
      /* 结果区整体缩放淡入，歌名/元信息/按钮再错峰 60ms 出现。
         先移除再强制 reflow 再添加，保证「再抽一次」也会重放。 */
      result.classList.remove('is-revealing');
      void result.offsetWidth;
      result.classList.add('is-revealing');
      result.querySelector('.rnd-name').href = C.buildHash('song', {}, encodeURIComponent(picked.name));
      result.querySelector('.rnd-name').textContent = picked.name;
      result.querySelector('.rnd-meta').textContent =
        (picked.artist || '—') + ' · ' + picked.lang + ' · ' + D.tierName(picked.count) +
        ' · 演唱 ' + picked.count + ' 次';
      var actions = result.querySelector('.rnd-actions');
      actions.innerHTML = '';
      /* 抽到之后必须能「往深里走」（v5.1）：只看一个歌名 + 播放，
         用户没有下一步。加一个到歌曲档案的入口，闭环才算完整。 */
      var more = C.h('<button type="button" class="btn">看歌曲档案 →</button>');
      more.addEventListener('click', function () {
        api.close();
        C.go('song', {}, encodeURIComponent(picked.name));
      });
      if (D.canPlay(picked)) {
        var play = C.h('<button type="button" class="btn btn-primary">▶ 播放这首歌</button>');
        play.addEventListener('click', function () { api.close(); C.openPlayer(picked, picked.bili.indexOf(D.defaultTake(picked))); });
        actions.appendChild(play);
        actions.appendChild(more);
      } else {
        var search = C.h('<button type="button" class="btn">↗ 在B站搜索</button>');
        search.addEventListener('click', function () {
          openExternal('https://search.bilibili.com/all?keyword=' +
            encodeURIComponent('岁己SUI ' + picked.name + ' 歌切'));
        });
        actions.appendChild(search);
        actions.appendChild(more);
      }
    }

    btn.addEventListener('click', function () {
      if (rolling) return;
      rolling = true;
      C.setBusy(btn, true, '抽取中…');
      result.style.display = 'none';
      hint.style.opacity = '0';
      reel.parentElement.hidden = false;
      var picked = pick();
      roll(10, function () {
        showResult(picked);
        C.setBusy(btn, false);
        btn.textContent = '再抽一次';
        rolling = false;
      });
    });
  }

  /* 外链打开（弹窗拦截兜底：动态 <a> 点击） */
  function openExternal(url) {
    var a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  C.openExternal = openExternal;

  /* ═══════ 我要补充 ═══════ */
  function detectLang(text) {
    if (/[\u3040-\u309f\u30a0-\u30ff]/.test(text)) return '日语';
    if (/[\uac00-\ud7af]/.test(text)) return '韩语';
    if (/^[a-zA-Z0-9\s.,'!?&\-()]+$/.test(text.trim())) return '英文';
    if (/[\u4e00-\u9fff]/.test(text)) return '中文';
    return '其他';
  }

  async function lookupArtist(name) {
    try {
      var r = await fetch('https://musicbrainz.org/ws/2/recording/?query=' +
        encodeURIComponent(name) + '&limit=5&fmt=json', { headers: { Accept: 'application/json' } });
      if (r.ok) {
        var d = await r.json();
        if (d.recordings && d.recordings.length && d.recordings[0]['artist-credit']) {
          var n = d.recordings[0]['artist-credit'].map(function (a) { return a.name || (a.artist && a.artist.name) || ''; }).join('');
          if (n) return { artist: n, source: 'MusicBrainz' };
        }
      }
    } catch (e) { /* ignore */ }
    try {
      var r2 = await fetch('https://music.163.com/api/search/get/web?s=' +
        encodeURIComponent(name) + '&type=1&limit=3&offset=0', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Referer: 'https://music.163.com' }
      });
      if (r2.ok) {
        var d2 = await r2.json();
        if (d2.result && d2.result.songs && d2.result.songs.length) {
          var artists = (d2.result.songs[0].artists || []).map(function (a) { return a.name; }).join('/');
          if (artists) return { artist: artists, source: 'Netease Music' };
        }
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function openContribute() {
    var body = C.h(
      '<div>' +
      '<label style="display:block;font-size:var(--fs-sm);color:var(--ink-2);margin-bottom:.3rem;">歌曲名 *</label>' +
      '<div style="display:flex;gap:.5rem;"><input id="cbSong" type="text" placeholder="歌名" style="flex:1;padding:.5rem .8rem;border:1px solid var(--line-strong);border-radius:4px;background:var(--surface);font-size:16px;">' +
      '<button type="button" class="btn btn-sm" id="cbLookup">联网匹配</button></div>' +
      '<div id="cbExisting" style="display:none;margin-top:.5rem;font-size:var(--fs-sm);color:var(--green);background:rgba(var(--green-rgb),.07);border:1px solid rgba(var(--green-rgb),.3);border-radius:4px;padding:.4rem .7rem;"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.8rem;margin-top:1rem;">' +
      '<div><label style="display:block;font-size:var(--fs-sm);color:var(--ink-2);margin-bottom:.3rem;">演唱日期 *</label>' +
      '<input id="cbDate" type="date" style="width:100%;padding:.45rem .6rem;border:1px solid var(--line-strong);border-radius:4px;background:var(--surface);font-size:16px;"></div>' +
      '<div><label style="display:block;font-size:var(--fs-sm);color:var(--ink-2);margin-bottom:.3rem;">语言</label>' +
      '<select id="cbLang" style="width:100%;padding:.45rem .6rem;border:1px solid var(--line-strong);border-radius:4px;background:var(--surface);">' +
      '<option>中文</option><option>日语</option><option>英文</option><option>韩语</option><option>其他</option></select></div></div>' +
      '<div style="margin-top:1rem;"><label style="display:block;font-size:var(--fs-sm);color:var(--ink-2);margin-bottom:.3rem;">原唱 * <span class="mono" id="cbSource" style="color:var(--ink-3);font-size:var(--fs-xs);"></span></label>' +
      '<input id="cbArtist" type="text" placeholder="原唱歌手" style="width:100%;padding:.5rem .8rem;border:1px solid var(--line-strong);border-radius:4px;background:var(--surface);font-size:16px;"></div>' +
      '<div id="cbStatus" style="display:none;margin-top:.8rem;font-size:var(--fs-sm);"></div>' +
      '<button type="button" class="btn btn-primary" id="cbSubmit" style="display:none;margin-top:1rem;width:100%;">生成 GitHub Issue</button>' +
      '<p style="font-size:var(--fs-xs);color:var(--ink-3);margin-top:.8rem;">提交后会打开 GitHub Issue 预填页面，确认后即可共创补充。维护者合并后网站自动重建。</p>' +
      '</div>'
    );
    var api = C.openModal({ kicker: 'CONTRIBUTE', title: '我要补充', body: body });
    var songInput = body.querySelector('#cbSong');
    var dateInput = body.querySelector('#cbDate');
    var artistInput = body.querySelector('#cbArtist');
    var langSel = body.querySelector('#cbLang');
    var existing = body.querySelector('#cbExisting');
    var status = body.querySelector('#cbStatus');
    var submit = body.querySelector('#cbSubmit');
    var source = body.querySelector('#cbSource');
    var now = new Date();
    dateInput.value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

    body.querySelector('#cbLookup').addEventListener('click', async function () {
      var name = songInput.value.trim();
      if (!name) { songInput.focus(); return; }
      var hit = D.findSong(name);
      if (hit) {
        existing.style.display = '';
        existing.textContent = '《' + hit.name + '》已收录 · 原唱 ' + (hit.artist || '未知') +
          ' · 演唱 ' + hit.count + ' 次 · 最近 ' + (hit.last || '?');
      } else existing.style.display = 'none';

      var btn = this;
      C.setBusy(btn, true, '匹配中…');
      var result = await lookupArtist(name);
      C.setBusy(btn, false);
      if (result) {
        artistInput.value = result.artist;
        source.textContent = '· 来源 ' + result.source;
        langSel.value = detectLang(result.artist);
        submit.style.display = '';
      } else {
        source.textContent = '· 未找到，请手动填写';
        submit.style.display = '';
      }
    });
    songInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); body.querySelector('#cbLookup').click(); }
    });
    submit.addEventListener('click', function () {
      var name = songInput.value.trim();
      var date = dateInput.value;
      var artist = artistInput.value.trim();
      if (!name || !date) { show('请填写歌曲名和日期', true); return; }
      if (!artist) { show('请填写原唱歌手', true); return; }
      var bodyText = '## 歌曲信息\n\n' +
        '- **歌曲名**: ' + name + '\n' +
        '- **原唱**: ' + artist + '\n' +
        '- **演唱日期**: ' + date + '\n' +
        '- **语言**: ' + langSel.value + '\n' +
        (source.textContent && source.textContent.indexOf('来源') === 0 ?
          '- **匹配来源**: ' + source.textContent.replace('· 来源 ', '') + '\n' : '') +
        '\n---\n_由网站「我要补充」功能提交_';
      var url = 'https://github.com/Tsingyun/sui-song-list-new/issues/new?' +
        'title=' + encodeURIComponent('[补充歌曲] ' + name) +
        '&body=' + encodeURIComponent(bodyText) +
        '&labels=contribution,song-data';
      openExternal(url);
      show('已在新窗口打开 GitHub，请确认并提交 Issue');
    });
    function show(text, isErr) {
      status.style.display = '';
      status.textContent = text;
      status.style.color = isErr ? 'var(--accent-deep)' : 'var(--green)';
    }
  }

  /* ═══════ 导出（当前筛选结果） ═══════ */
  C.bindExport = function (wrap, getFiltered) {
    var btn = wrap.querySelector('.export-btn');
    var pop = C.h(
      '<div class="export-pop" hidden>' +
      '<button type="button" data-fmt="csv">CSV<span class="mono">.csv</span></button>' +
      '<button type="button" data-fmt="json">JSON<span class="mono">.json</span></button>' +
      '<button type="button" data-fmt="xlsx">Excel<span class="mono">.xlsx</span></button>' +
      '</div>'
    );
    wrap.appendChild(pop);
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    var popTimer = null;
    function openPop() {
      if (popTimer) { clearTimeout(popTimer); popTimer = null; }
      pop.hidden = false;
      void pop.offsetWidth;          /* 先让 hidden 生效，再展开，transition 才有起点 */
      pop.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
    function closePop(immediate) {
      pop.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      if (popTimer) { clearTimeout(popTimer); popTimer = null; }
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (immediate || reduce) { pop.hidden = true; return; }
      /* 等 120ms 收拢动画走完再 display:none，避免菜单在半途被抽走 */
      popTimer = setTimeout(function () {
        popTimer = null;
        if (!pop.classList.contains('open')) pop.hidden = true;
      }, 140);
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (pop.hidden || !pop.classList.contains('open')) openPop();
      else closePop();
    });
    document.addEventListener('click', function (e) {
      if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) closePop();
    });

    function exportRows() {
      return getFiltered().map(function (s, i) {
        return [i + 1, s.name, s.t || '', s.artist || '', s.lang || '', s.count,
          (s.tags || []).join('/'), s.first || '', s.last || ''];
      });
    }
    var header = ['序号', '歌曲名', '译名', '原唱', '语言', '演唱次数', '标签', '首次', '最近'];

    pop.addEventListener('click', function (e) {
      var fmt = e.target.closest('button') && e.target.closest('button').dataset.fmt;
      if (!fmt) return;
      closePop();
      var songs = getFiltered();
      if (!songs.length) { C.toast('当前筛选结果为空'); return; }

      if (fmt === 'csv') {
        var csv = '\uFEFF' + header.join(',') + '\n' + exportRows().map(function (r) {
          return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
        }).join('\n');
        download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'sui_song_list.csv');
      } else if (fmt === 'json') {
        var json = JSON.stringify({
          total: songs.length,
          exported: new Date().toISOString(),
          songs: songs.map(function (s) {
            return { name: s.name, translated: s.t || '', artist: s.artist || '', lang: s.lang || '',
              count: s.count, tags: s.tags || [], first: s.first || '', last: s.last || '' };
          })
        }, null, 2);
        download(new Blob([json], { type: 'application/json;charset=utf-8' }), 'sui_song_list.json');
      } else if (fmt === 'xlsx') {
        /* Excel 组件是 CDN 按需加载：等待期给导出按钮转圈，成功/失败都收掉。
           已在内存里时 loadSheetJS 是同步回调，setBusy 不会真的闪一下。 */
        if (typeof XLSX === 'undefined') C.setBusy(btn, true, '加载组件…');
        loadSheetJS(function () {
          var rows = exportRows().map(function (r) {
            var o = {};
            header.forEach(function (h, i) { o[h] = r[i]; });
            return o;
          });
          var ws = XLSX.utils.json_to_sheet(rows);
          ws['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 20 }, { wch: 20 }, { wch: 8 }, { wch: 10 }, { wch: 20 }, { wch: 12 }, { wch: 12 }];
          var wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, '歌单');
          XLSX.writeFile(wb, 'sui_song_list.xlsx');
          C.setBusy(btn, false);
        }, function () { C.setBusy(btn, false); });
      }
      C.toast('已导出 ' + songs.length + ' 首');
    });
  };

  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  var sheetjsLoading = false;
  function loadSheetJS(cb, fail) {
    if (typeof XLSX !== 'undefined') { cb(); return; }
    if (sheetjsLoading) { setTimeout(function () { loadSheetJS(cb, fail); }, 300); return; }
    sheetjsLoading = true;
    C.toast('正在加载 Excel 组件…');
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = function () { sheetjsLoading = false; cb(); };
    s.onerror = function () {
      sheetjsLoading = false;
      C.toast('Excel 组件加载失败，请检查网络');
      if (fail) fail();
    };
    document.head.appendChild(s);
  }

  /* ═══════ 页脚 ═══════ */
  function renderFooter() {
    var S = D.stats();
    var R = D.requests().meta;
    var foot = document.getElementById('siteFoot');
    foot.innerHTML =
      '<div class="site-foot-inner">' +
      '<div class="foot-col"><h4>SUI SONG ARCHIVE</h4>' +
      '<p class="foot-span">' + esc(S.first.slice(0, 7).replace('-', '.')) + ' — ' + esc(S.last.slice(0, 7).replace('-', '.')) + '</p>' +
      '<p>收录歌曲 ' + D.fmtInt(S.total) + ' 首 · 演唱 ' + D.fmtInt(S.performances) + ' 次 · 点歌 ' + D.fmtInt(R.total) + ' 次</p>' +
      '<span class="foot-ver">界面版本 __SITE_VERSION__</span></div>' +
      '<div class="foot-col"><h4>数据来源</h4><ul>' +
      '<li><a href="https://www.suijisui.space" target="_blank" rel="noopener">suijisui.space</a>（PQL87/sui-song-list）</li>' +
      '<li><a href="#/requests">点歌统计（已并入本站）</a> · 源自直播间点歌记录</li>' +
      '<li>岁己SUI 的 B站 投稿合集</li></ul></div>' +
      '<div class="foot-col"><h4>友情链接</h4><ul>' +
      '<li><a href="https://www.suiji.site" target="_blank" rel="noopener">岁己SUI应援站</a><span class="foot-note">suiji.site</span></li>' +
      '<li><a href="https://button.suiji.site/" target="_blank" rel="noopener">岁己按钮</a><span class="foot-note">button.suiji.site</span></li>' +
      '</ul></div>' +
      '<div class="foot-col"><h4>参与</h4><ul>' +
      '<li><a href="#/about">更新日志与说明</a></li>' +
      '<li><a href="https://github.com/Tsingyun/sui-song-list-new" target="_blank" rel="noopener">项目源码 GitHub</a></li>' +
      '<li><a href="#" id="footContribute">我要补充歌曲</a></li></ul></div>' +
      '</div>' +
      /* 角色署名条：全站每页在页脚都遇到「岁己本人」。
         与首页铭牌分工 —— 首页回答"她是谁"（种族/出道/生日），
         这里回答"我们是谁"（粉丝名/口味/应援口号），文案均取自官方资料 */
      '<div class="foot-sign"><div class="foot-sign-inner">' +
      '<span class="sui-facts">' +
      '<span><i class="sui-cookie" aria-hidden="true"></i>粉丝名 饼干岁</span>' +
      '<span><i class="sui-chili" aria-hidden="true"></i>三餐无辣不欢</span>' +
      '<span>银喉长尾山雀 · 出道 2022.09.04</span>' +
      '</span>' +
      '<span class="foot-sign-quote">「可以邀请你跟我一起飞行吗？」</span>' +
      '</div></div>' +
      '<div class="foot-base"><div class="foot-base-inner">' +
      '<span><img class="foot-bird" src="assets/sui-bird.png" alt="" aria-hidden="true" ' +
        'width="372" height="265" loading="lazy" decoding="async">suijisui.uk</span>' +
      '<span><span class="foot-sakura" aria-hidden="true"></span>为虚拟主播 岁己SUI 而建 · 小岁小岁我们喜欢你</span>' +
      '</div></div>';
    foot.querySelector('#footContribute').addEventListener('click', function (e) {
      e.preventDefault();
      openContribute();
    });
  }

  /* ═══════ 顶栏高度同步 ═══════
     顶栏高度不是常数（Google Fonts 异步替换会改行高、窄屏导航可能换行），
     而它下面挂着两个消费者：语言页锚点条的 sticky top（views.css 的 --head-h）
     与弹层的 max-height。这里实测写回 CSS 变量，别处一律引用变量。 */
  function headHeight() {
    var head = document.querySelector('.site-head');
    return head ? head.offsetHeight : 58;
  }
  function syncHeadHeight() {
    document.documentElement.style.setProperty('--head-h', headHeight() + 'px');
  }

  /* ═══════ 主题切换（浅色 / 深色）═══════
     初始 data-theme 由 skeleton.html 的 head 内联脚本写好（防闪烁），
     这里只负责按钮交互与记忆。存储键 sui-theme：'light' | 'dark'。
     用户主动切换过就永久记住；没切换过则首开固定浅色（v3.7.8 起不跟随系统，引导脚本已处理）。 */
  function initTheme() {
    var btn = document.getElementById('themeToggle');
    if (!btn) return;
    function isDark() {
      return document.documentElement.getAttribute('data-theme') === 'dark';
    }
    function syncBtn() {
      var dark = isDark();
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    }
    syncBtn();
    var shiftTimer = null;
    btn.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      /* 过渡类要在改 data-theme 之前加上，否则浏览器会把「新颜色」当成
         初始值，第一帧就直接跳过去了。连续快速切换时重新计时。 */
      var root = document.documentElement;
      root.classList.add('theme-shifting');
      if (shiftTimer) clearTimeout(shiftTimer);
      if (next === 'dark') root.setAttribute('data-theme', 'dark');
      else root.removeAttribute('data-theme');
      try { localStorage.setItem('sui-theme', next); } catch (e) {}
      syncBtn();
      shiftTimer = setTimeout(function () {
        root.classList.remove('theme-shifting');
        shiftTimer = null;
      }, 420);
    });
  }

  /* ═══════ 全局绑定 ═══════ */
  function bindGlobal() {
    bindPlayer();
    renderFooter();
    syncHeadHeight();
    initTheme();
    window.addEventListener('resize', C.debounce(syncHeadHeight, 150));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncHeadHeight);
    document.getElementById('globalRandom').addEventListener('click', openBlindbox);
    document.getElementById('globalContribute').addEventListener('click', openContribute);
    C.openBlindbox = openBlindbox;
    C.openContribute = openContribute;

    var backTop = document.getElementById('backTop');
    window.addEventListener('scroll', function () {
      backTop.classList.toggle('visible', window.scrollY > 400);
    }, { passive: true });
    backTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
    });
  }

  window.SUIComponents = { bindGlobal: bindGlobal };
})();
