/* ═══════════════════════════════════════════════════════════════════════════
   我的档案（#/me）—— 想听清单
   ───────────────────────────────────────────────────────────────────────────
   清单本身存在 localStorage（palette.js 的 window.SUIMe），这一页只负责把它
   摊开成一张 v5 表格：可排序、可连续播放、可逐首移除。

   三条实现纪律：
     · **只重画表体**。想听变更（sui:wishlist）时整页重渲会把滚动位置和
       页头数字一起打掉，所以页头数字单独改文本，表体交给 P.fillSongs
       （它按歌名缓存行节点，移除时剩下的行用 FLIP 滑上来）。
     · 排序写进 URL（C.replaceQuiet），刷新 / 分享后还是同一个排法。
     · 「清空」是破坏性操作，做成两段式按钮（再点一次才生效），不用
       confirm() —— 那会阻塞主线程、样式也跟全站不是一套。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;
  var Me = window.SUIMe, Queue = window.SUIQueue;

  function zh(a, b) { return a.localeCompare(b, 'zh-Hans-CN'); }

  var SORTS = {
    'name-asc': function (a, b) { return zh(a.name, b.name); },
    'name-desc': function (a, b) { return zh(b.name, a.name); },
    'artist-asc': function (a, b) { return zh(a.artist || '￿', b.artist || '￿') || zh(a.name, b.name); },
    'artist-desc': function (a, b) { return zh(b.artist || '￿', a.artist || '￿') || zh(a.name, b.name); },
    'lang-asc': function (a, b) { return zh(a.lang || '￿', b.lang || '￿') || zh(a.name, b.name); },
    'lang-desc': function (a, b) { return zh(b.lang || '￿', a.lang || '￿') || zh(a.name, b.name); },
    'count-desc': function (a, b) { return (b.count || 0) - (a.count || 0) || zh(a.name, b.name); },
    'count-asc': function (a, b) { return (a.count || 0) - (b.count || 0) || zh(a.name, b.name); },
    'last-desc': function (a, b) { return (a.last || '') < (b.last || '') ? 1 : -1; },
    'last-asc': function (a, b) { return (a.last || '') < (b.last || '') ? -1 : 1; }
  };

  /* render() 的返回值 core.js 并不消费，所以监听器的卸载不能靠 onExit，
     走 C.onRoute —— 它在每次渲染**之前**跑，正好在换页时把上一页的摘掉。 */
  var offWish = null;
  C.onRoute(function () {
    if (offWish) { offWish(); offWish = null; }
  });

  function sortList(list, key) {
    var f = SORTS[key] || SORTS['last-desc'];
    return list.slice().sort(f);
  }

  function render(params, container) {
    var state = { sort: SORTS[params.sort] ? params.sort : 'last-desc' };

    function stats(list) {
      var playable = 0, sings = 0, artists = {};
      list.forEach(function (s) {
        if (D.canPlay(s)) playable++;
        sings += (s.count || 0);
        var names = (s.artists && s.artists.length) ? s.artists : (s.artist ? [s.artist] : []);
        names.forEach(function (a) { if (a) artists[a] = 1; });
      });
      return { playable: playable, sings: sings, artists: Object.keys(artists).length };
    }

    function headHtml(list) {
      var st = stats(list);
      return P.head({
        recordArt: 'collection',
        no: 'PERSONAL · FILE',
        kicker: 'MY ARCHIVE',
        cn: '我的档案',
        en: 'MY ARCHIVE',
        sub: '私人磁带 · 最近听过 · 想听清单',
        stats: [
          { v: D.fmtInt(st.playable), k: '首可播放' },
          { v: D.fmtInt(st.artists), k: '位原唱' },
          { v: D.fmtInt(st.sings), k: '次累计演唱' }
        ],
        anchor: { v: D.fmtInt(list.length), count: list.length, unit: '首想听', sub: '存在这台设备的浏览器里' },
        lede: '点歌曲表或歌曲详情里的 <b>♡</b>，歌就收进这里。<br>' +
          '档案保存在当前浏览器，换设备前记得导出备份。',
        actions: list.length
          ? [{ label: '播放清单', id: 'mePlayAll', primary: true }, { label: '清空清单', id: 'meClear' }]
          : [{ label: '去逛歌曲', href: '#/songs', primary: true }]
      });
    }

    function annualLog(box, years) {
      const keys = Object.keys(years).sort().reverse();
      if (!keys.length) return;
      box.insertAdjacentHTML('afterbegin', '<section class="annual-log"><h3>年度听歌档案</h3>' +
        '<select class="select" aria-label="听歌年份">' + keys.map(y => '<option>' + y + '</option>').join('') +
        '</select><div aria-live="polite"></div></section>');
      const picker = box.querySelector('.annual-log select');
      function showYear() {
        const songs = Object.entries(years[picker.value]).sort((a,b) => b[1]-a[1]);
        const total = songs.reduce((n,t) => n+t[1],0);
        picker.nextElementSibling.innerHTML = '<p>打开录播 <b>' + total + '</b> 次，听过 <b>' + songs.length +
          '</b> 首歌。<small>从启用年度记录起统计，仅保存在本机。</small></p>' +
          songs.slice(0,5).map(([name,n],i) => '<a href="' + C.buildHash('song', {}, encodeURIComponent(name)) +
            '"><b>0' + (i+1) + '</b> ' + C.esc(name) + '<small>' + n + ' 次</small></a>').join('');
      }
      picker.onchange = showYear;
      showYear();
    }

    function paintLog() {
      const box = container.querySelector('#meListening');
      if (!box) return;
      const { history, tracks, index } = Me.log();
      const current = tracks[index];
      box.innerHTML = (current ? '<div class="resume-line"><div><small>继续上次的清单 · ' +
        (index + 1) + ' / ' + tracks.length + '</small><a href="' + C.buildHash('song', {}, encodeURIComponent(current.name)) +
        '">' + C.esc(current.name) + '</a></div><button class="btn btn-primary" id="resumeQueue">▶ 继续听</button></div>' : '') +
        (history.length ? '<div class="heard-list">' + history.map((t, i) => {
          const song = D.findSong(t.name);
          const clip = song.bili.find(c => c.bv === t.bv);
          return '<div><a href="' + C.buildHash('song', {}, encodeURIComponent(t.name)) + '">' +
            (song.art ? '<img class="track-art" loading="lazy" src="' + C.esc(song.art) + '" width="46" height="46" alt="">' : '') +
            '<span><strong>' + C.esc(t.name) + '</strong><small>' +
            C.esc([song.artist, clip.live || clip.dt].filter(Boolean).join(' · ')) +
            '</small></span></a><button type="button" data-heard="' + i + '" aria-label="重听 ' +
            C.esc(t.name) + '">▶</button></div>';
        }).join('') + '</div>' : '<p class="sec-note">打开录播后，这里会保留最近 30 个版本。</p>');
      annualLog(box, Me.log().years);
      if (history.length || current || Object.keys(Me.log().years).length) {
        box.insertAdjacentHTML('beforeend', '<button class="btn btn-sm" id="clearListening">清除听歌记录</button>');
      }
      box.onclick = e => {
        if (e.target.closest('#clearListening')) {
          const panel = C.openModal({
            title: '清除听歌记录？', initialClose: true,
            body: '<p>将移除年度听歌统计、最近听过的版本与续听位置，保留私人磁带和想听清单。</p>' +
              '<button class="btn btn-primary" id="confirmClearListening">确认清除</button>'
          });
          panel.body.querySelector('#confirmClearListening').onclick = () => {
            Me.clearListening();
            panel.close();
          };
          return;
        }
        if (e.target.closest('#resumeQueue')) return Me.resume();
        const t = history[e.target.closest('[data-heard]')?.dataset.heard];
        if (!t) return;
        const song = D.findSong(t.name);
        C.openPlayer(song, song.bili.findIndex(c => c.bv === t.bv));
      };
    }

    function pendingList(items) {
      if (!items?.length) return '';
      return '<details class="archive-pending"><summary>待核对 · ' + items.length + ' 条</summary><ul>' +
        items.map(r=>'<li><strong>' + C.esc(r.name) + '</strong>　' + C.esc(r.reason) +
          '<small>' + C.esc([r.source,r.tape,r.year,r.position ? '第 ' + r.position + ' 项' : '',r.bv]
            .filter(Boolean).join(' · ')) + '</small></li>').join('') +
        '</ul><p>导出备份会保留这些原始引用。</p></details>';
    }

    function bindBackup() {
      container.querySelector('#meExport').onclick = () => {
        let backup;
        try { backup = Me.backup(); }
        catch (_) { C.toast('无法读取本机档案，请检查浏览器存储'); return; }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
        link.download = 'sui-archive-' + new Date().toISOString().slice(0, 10) + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 3000);
      };
      const file = container.querySelector('#meFile');
      container.querySelector('#meImport').onclick = () => file.click();
      file.onchange = async () => {
        const source = file.files[0];
        file.value = '';
        if (!source) return;
        if (source.size > 2000000) return C.toast('备份文件过大');
        try {
          const raw = JSON.parse(await source.text());
          if (!container.contains(file)) return;
          const preview = Me.preview(raw);
          const {matched,pending,incoming,previous,replaces} = preview;
          const reasons = new Map();
          for (const r of pending) reasons.set(r.reason,(reasons.get(r.reason)||0)+1);
          const dialog = C.openModal({title:'导入前核对',cls:'restore-dialog',body:
            '<p class="archive-file">' + C.esc(source.name) + '</p>' +
            '<p>匹配 ' + matched + ' 条引用，待核对 ' + pending.length + ' 条。</p>' +
            (pending.length ? '<p>' + [...reasons].map(([r,n])=>C.esc(r)+' '+n).join(' · ') + '</p>' : '') +
            '<p>想听 ' + preview.names.length + ' 首 · 磁带 ' + incoming.tapes.length +
            ' 卷 · 最近听过 ' + incoming.history.length + ' 段</p>' +
            '<p>' + (replaces ? (previous ? '替换当前队列的 ' + previous + ' 段。' : '') + '恢复备份队列中的 ' +
              incoming.tracks.length + ' 段。' : '保留本机的继续听队列。') +
            '同年同曲次数取较大值，最近听过保留 30 段。</p>' +
            pendingList(pending) +
            '<p role="alert"></p><div class="restore-actions"><button class="btn" id="restoreCancel">取消</button>' +
            '<button class="btn btn-primary" id="restoreApply">确认导入</button></div>'});
          dialog.body.querySelector('#restoreCancel').onclick = ()=>dialog.close();
          dialog.body.querySelector('#restoreApply').onclick = e=>{
            try {
              Me.restore(raw,preview.stamp);
              e.currentTarget.disabled = true;
              dialog.close();
              C.toast('已合并 · 匹配 ' + matched + ' 条，待核对 ' + pending.length + ' 条');
              const box = container.querySelector('#archivePending');
              if (box) box.innerHTML = pendingList(Me.log().pending);
            } catch (err) {
              dialog.body.querySelector('[role=alert]').textContent =
                err.name === 'Error' ? err.message : '写入失败，请检查浏览器存储空间。';
            }
          };
        } catch (e) { C.toast(e.name === 'Error' ? e.message : '导入失败，请检查文件和浏览器存储空间'); }
      };
    }

    function bodyHtml(list) {
      return '<div class="pg-main">' +
        '<div class="archive-tools"><span>导入前可核对歌曲、录播和队列变化。</span>' +
        '<button class="btn btn-sm" id="meExport">导出备份</button><button class="btn btn-sm" id="meImport">导入档案</button>' +
        '<input id="meFile" type="file" hidden accept=".json,application/json"></div>' +
        '<div id="archivePending">' + pendingList(Me.log().pending) + '</div>' +
        '<section class="pg-sec tape-section">' + P.sec('01', 'MIXTAPES', '私人磁带') + '<div id="tapeShelf"></div></section>' +
        '<section class="pg-sec">' + P.sec('02', 'HISTORY', '最近听过') + '<div id="meListening"></div></section>' +
        '<section class="pg-sec" id="me-list">' +
        P.sec('03', 'WISHLIST', '想听清单') +
        (list.length
          ? P.songTable({ id: 'meTable', rank: false, caption: 'WISHLIST · 点击表头排序' })
          : '<div class="me-empty"><p>清单还是空的</p>' +
            '<span>在歌曲表或歌曲详情里点一下 ♡，歌就会收进这里。</span>' +
            '<a class="btn btn-lg btn-primary" href="' + C.buildHash('songs') + '">去逛歌曲</a></div>') +
        '</section></div>';
    }

    function paintHead(list) {
      var st = stats(list);
      const play = container.querySelector('#mePlayAll');
      if (play) {
        play.disabled = !st.playable;
        play.textContent = st.playable ? '播放清单 · ' + st.playable + ' 首' : '暂无可播放录播';
      }
      var nums = container.querySelectorAll('.pgh-stat b');
      var vals = [D.fmtInt(st.playable), D.fmtInt(st.artists), D.fmtInt(st.sings)];
      for (var i = 0; i < nums.length && i < vals.length; i++) nums[i].textContent = vals[i];
      var num = container.querySelector('.pgh-num');
      if (num) {
        num.textContent = D.fmtInt(list.length);
        num.setAttribute('data-count', String(list.length));
      }
    }

    function paintBody(list) {
      var table = container.querySelector('#meTable');
      if (!table) return;
      var sorted = sortList(list, state.sort);
      P.fillSongs(table, sorted, { rank: false, query: '' });
    }

    /* 完整重画：只有清单从空 ↔ 非空切换时才走（表格结构会变） */
    function repaintAll() {
      var list = Me.list();
      container.innerHTML = headHtml(list) + bodyHtml(list);
      var table = container.querySelector('#meTable');
      if (table) paintBody(list);
      bindBackup();
      window.SUITapes.paint();
      paintLog();
      paintHead(list);
      bindHead();
      bindTable();
      FX.countAll(container);
      FX.revealTables(container);
    }

    function bindHead() {
      var playAll = container.querySelector('#mePlayAll');
      if (playAll) {
        playAll.addEventListener('click', function () {
          var list = sortList(Me.list(), state.sort);
          if (Queue.set(list.filter(D.canPlay), 0) && Queue.size() > 1)
            C.toast('清单已载入，按播放器的「下一首」切歌');
        });
      }

      var clr = container.querySelector('#meClear');
      if (clr) {
        var armed = false, timer = 0;
        var label = clr.textContent;
        clr.addEventListener('click', function () {
          if (!armed) {
            armed = true;
            clr.textContent = '再点一次确认清空';
            clr.classList.add('btn-primary');
            timer = setTimeout(function () {
              armed = false;
              clr.textContent = label;
              clr.classList.remove('btn-primary');
            }, 3200);
            return;
          }
          clearTimeout(timer);
          armed = false;
          clr.classList.remove('btn-primary');
          clr.textContent = label;
          Me.clear();
        });
      }
    }

    function bindTable() {
      var table = container.querySelector('#meTable');
      if (!table) return;
      var thead = table.tHead;
      if (!thead) return;

      thead.addEventListener('click', function (e) {
        var th = e.target.closest && e.target.closest('th[data-sort]');
        if (!th) return;
        var k = P.sortKeyOf(th);
        if (!k || !SORTS[k.value]) return;
        state.sort = k.value;
        /* aria-sort 只改被点的那个表头，别整块重渲（会把滚动位置打掉） */
        var ths = thead.querySelectorAll('th[data-sort]');
        for (var i = 0; i < ths.length; i++) ths[i].removeAttribute('aria-sort');
        th.setAttribute('aria-sort', k.dir === 'asc' ? 'ascending' : 'descending');
        paintBody(Me.list());
        C.replaceQuiet('me', { sort: state.sort });
      });
    }

    repaintAll();

    /* 想听变更：只在还停在这一页时重画表体；空 ↔ 非空才整页重画。
       守卫不能写 `document.body.contains(container)` —— #view 是常驻节点，
       换页后它仍在文档里，这个条件永远为真，监听器就会改到别的页面上。 */
    function onWish() {
      if (!C.currentRoute || C.currentRoute().name !== 'me') return;
      var list = Me.list();
      var hasTable = !!container.querySelector('#meTable');
      if (!list.length || !hasTable) { repaintAll(); return; }
      paintHead(list);
      paintBody(list);
    }
    document.addEventListener('sui:wishlist', onWish);
    document.addEventListener('sui:listening', paintLog);
    document.addEventListener('sui:tapes', window.SUITapes.paint);
    offWish = function () { document.removeEventListener('sui:tapes', window.SUITapes.paint); document.removeEventListener('sui:listening', paintLog); document.removeEventListener('sui:wishlist', onWish); };
  }

  C.registerView('me', { title: '我的档案', page: 'me', stage: true, render: render });
})();
