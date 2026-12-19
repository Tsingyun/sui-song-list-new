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
        if (s.bili && s.bili.length) playable++;
        sings += (s.count || 0);
        var names = (s.artists && s.artists.length) ? s.artists : (s.artist ? [s.artist] : []);
        names.forEach(function (a) { if (a) artists[a] = 1; });
      });
      return { playable: playable, sings: sings, artists: Object.keys(artists).length };
    }

    function headHtml(list) {
      var st = stats(list);
      return P.head({
        portrait: 'record',
        no: 'PERSONAL · FILE',
        kicker: 'MY ARCHIVE',
        cn: '我的档案',
        en: 'MY ARCHIVE',
        sub: '想听清单',
        stats: [
          { v: D.fmtInt(st.playable), k: '首有录播' },
          { v: D.fmtInt(st.artists), k: '位原唱' },
          { v: D.fmtInt(st.sings), k: '次累计演唱' }
        ],
        anchor: { v: D.fmtInt(list.length), count: list.length, unit: '首想听', sub: '存在这台设备的浏览器里' },
        lede: '点歌曲表或歌曲详情里的 <b>♡</b>，歌就收进这里。<br>' +
          '清单只存在你自己的浏览器里，不上传、不需要登录；换设备或清数据会丢。',
        actions: list.length
          ? [{ label: '连续播放', id: 'mePlayAll', primary: true }, { label: '清空清单', id: 'meClear' }]
          : [{ label: '去逛歌曲', href: '#/songs', primary: true }]
      });
    }

    function bodyHtml(list) {
      return '<div class="pg-main">' +
        '<section class="pg-sec" id="me-list">' +
        P.sec('01', 'WISHLIST', '想听清单') +
        (list.length
          ? P.songTable({ id: 'meTable', rank: false, caption: 'WISHLIST · 点击表头排序' })
          : '<div class="me-empty"><p>清单还是空的</p>' +
            '<span>在歌曲表或歌曲详情里点一下 ♡，歌就会收进这里。</span>' +
            '<a class="btn btn-lg btn-primary" href="' + C.buildHash('songs') + '">去逛歌曲</a></div>') +
        '</section></div>';
    }

    function paintHead(list) {
      var st = stats(list);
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
          if (!list.length) return;
          if (!Queue.set(list, 0)) C.toast('清单里的歌都没有录播片段');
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
          Me.clear();
          C.toast('想听清单已清空');
          repaintAll();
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
    offWish = function () { document.removeEventListener('sui:wishlist', onWish); };
  }

  C.registerView('me', { title: '我的档案', page: 'me', stage: true, render: render });
})();
