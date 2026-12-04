/* ═══════════════════════════════════════════════════════════════════════════
   分享卡片（Canvas 自绘 → PNG）
   ───────────────────────────────────────────────────────────────────────────
   1080 × 1350（4:5，社交平台通用竖版）。全部用 Canvas 2D 画，不依赖任何
   截图库：版式就是 v5 的「黑场 + 硬边细线 + 绯红/金色」。

   两条约束：
     · 不画封面。B站封面是跨域图，画进 canvas 会把画布染脏（tainted），
       toBlob 直接抛 SecurityError —— 宁可纯排印，也不做一张导不出来的卡。
     · 字体要等 document.fonts.ready：Google Fonts 是异步加载的，
       画的时候还没就绪就会掉回系统字体，卡片上全是「另一个字体」。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;

  var W = 1080, H = 1350, PAD = 84;

  var INK = '#f1ede4';
  var INK2 = 'rgba(241,237,228,.68)';
  var INK3 = 'rgba(241,237,228,.42)';
  var LINE = 'rgba(241,237,228,.16)';
  var GOLD = '#c9a76c';
  var ACCENT = '#d9544a';
  var PLATE = '#121211';

  var F_SANS = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  var F_DISPLAY = 'Oswald, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  var F_MONO = '"IBM Plex Mono", ui-monospace, Consolas, "Courier New", monospace';

  function fontsReady() {
    return (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  }

  /* 文字放不下就缩字号，直到 min 为止（歌名长度差异很大） */
  function fit(g, text, maxW, size, min, weight, family) {
    var s = size;
    while (s > min) {
      g.font = weight + ' ' + s + 'px ' + family;
      if (g.measureText(text).width <= maxW) break;
      s -= 4;
    }
    g.font = weight + ' ' + s + 'px ' + family;
    return s;
  }

  function line(g, x1, y, x2) {
    g.fillStyle = LINE;
    g.fillRect(x1, Math.round(y), x2 - x1, 1);
  }

  function plate(g) {
    g.fillStyle = PLATE;
    g.fillRect(0, 0, W, H);
    /* 右上角一圈暖光：唯一目的是让巨型标题读得清，与内页页头同一手法 */
    var rg = g.createRadialGradient(W * 0.88, 0, 0, W * 0.88, 0, W * 0.95);
    rg.addColorStop(0, 'rgba(201,167,108,.18)');
    rg.addColorStop(1, 'rgba(201,167,108,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
    /* 顶上一条绯红线：卡片的「当前」语义标记，与详情面板同一条 */
    g.fillStyle = ACCENT;
    g.fillRect(0, 0, W, 6);
  }

  function topBar(g, left, right) {
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = '500 24px ' + F_DISPLAY;
    g.fillStyle = GOLD;
    g.fillText(left, PAD, PAD + 24);
    if (right) {
      g.textAlign = 'right';
      g.fillStyle = INK3;
      g.fillText(right, W - PAD, PAD + 24);
      g.textAlign = 'left';
    }
    line(g, PAD, PAD + 52, W - PAD);
  }

  function foot(g) {
    line(g, PAD, H - PAD - 46, W - PAD);
    g.font = '500 22px ' + F_DISPLAY;
    g.fillStyle = INK3;
    g.textAlign = 'left';
    g.fillText('岁己SUI · 歌单档案', PAD, H - PAD);
    g.textAlign = 'right';
    g.font = '400 20px ' + F_MONO;
    g.fillText('suijisui.uk', W - PAD, H - PAD);
    g.textAlign = 'left';
  }

  /* 一行线框分栏的指标 */
  function metrics(g, y, items) {
    var n = items.length;
    var cw = (W - PAD * 2) / n;
    line(g, PAD, y, W - PAD);
    for (var i = 0; i < n; i++) {
      var x = PAD + cw * i;
      if (i) { g.fillStyle = LINE; g.fillRect(Math.round(x), y, 1, 118); }
      g.font = '500 18px ' + F_DISPLAY;
      g.fillStyle = INK3;
      g.fillText(items[i].k, x + (i ? 24 : 0), y + 36);
      g.font = '600 56px ' + F_DISPLAY;
      g.fillStyle = INK;
      g.fillText(items[i].v, x + (i ? 24 : 0), y + 96);
    }
    line(g, PAD, y + 118, W - PAD);
  }

  function drawYear(yd) {
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    plate(g);
    topBar(g, 'YEAR IN REVIEW', yd.year);

    /* 巨型描边年份 */
    g.font = '600 250px ' + F_DISPLAY;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(241,237,228,.92)';
    g.textBaseline = 'alphabetic';
    g.strokeText(yd.year, PAD - 6, PAD + 300);

    g.font = '900 76px ' + F_SANS;
    g.fillStyle = INK;
    g.fillText('年度回顾', PAD, PAD + 410);

    /* 巨型锚点数字 */
    var perf = D.fmtInt(yd.perf);
    g.font = '600 230px ' + F_DISPLAY;
    g.fillStyle = GOLD;
    g.fillText(perf, PAD - 4, PAD + 690);
    var pw = g.measureText(perf).width;
    g.font = '500 34px ' + F_SANS;
    g.fillStyle = INK2;
    g.fillText('次演唱', PAD + pw + 18, PAD + 690);

    metrics(g, PAD + 770, [
      { k: 'LIVE DAYS', v: D.fmtInt(yd.dayCount) },
      { k: 'DEBUTS', v: D.fmtInt(yd.debuts.length) },
      { k: 'ARTISTS', v: D.fmtInt(yd.artistCount) },
      { k: 'REQUESTS', v: D.fmtInt(yd.reqTotal) }
    ]);

    /* 唱得最多 */
    if (yd.topSongs.length) {
      var t = yd.topSongs[0];
      var y = PAD + 960;
      g.font = '500 20px ' + F_DISPLAY;
      g.fillStyle = ACCENT;
      g.fillText('MOST SUNG · 唱得最多', PAD, y);
      fit(g, t.s.name, W - PAD * 2, 64, 32, '900', F_SANS);
      g.fillStyle = INK;
      g.fillText(t.s.name, PAD, y + 78);
      g.font = '400 28px ' + F_SANS;
      g.fillStyle = INK2;
      g.fillText((t.s.artist || '—') + ' · ' + t.n + ' 次', PAD, y + 128);
    }

    foot(g);
    return cv;
  }

  function drawSong(s) {
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    plate(g);
    topBar(g, 'TRACK RECORD', 'SUI · ARCHIVE ' + ('0000' + (s.i + 1)).slice(-4));

    g.font = '500 22px ' + F_DISPLAY;
    g.fillStyle = ACCENT;
    g.fillText('SONG · 歌曲档案', PAD, PAD + 150);

    /* 歌名：两行以内自适应 */
    fit(g, s.name, W - PAD * 2, 110, 44, '900', F_SANS);
    g.fillStyle = INK;
    var nameSize = parseInt(g.font.replace(/[^0-9]/g, ''), 10) || 110;
    g.fillText(s.name, PAD, PAD + 150 + nameSize);

    if (s.t) {
      fit(g, s.t, W - PAD * 2, 40, 22, '400', F_SANS);
      g.fillStyle = GOLD;
      g.fillText(s.t, PAD, PAD + 150 + nameSize + 58);
    }

    var y2 = PAD + 470;
    g.font = '500 20px ' + F_DISPLAY;
    g.fillStyle = INK3;
    g.fillText('ORIGINAL · 原唱', PAD, y2);
    fit(g, s.artist || '—', W - PAD * 2, 60, 30, '700', F_SANS);
    g.fillStyle = INK;
    g.fillText(s.artist || '—', PAD, y2 + 68);

    /* 巨型次数 */
    g.font = '600 230px ' + F_DISPLAY;
    g.fillStyle = GOLD;
    var cnt = String(s.count || 0);
    g.fillText(cnt, PAD - 4, PAD + 890);
    var cw = g.measureText(cnt).width;
    g.font = '500 34px ' + F_SANS;
    g.fillStyle = INK2;
    g.fillText('次演唱', PAD + cw + 18, PAD + 890);

    metrics(g, PAD + 960, [
      { k: 'LANGUAGE', v: s.lang || '—' },
      { k: 'FIRST', v: (s.first || '—').replace(/-/g, '.') },
      { k: 'LAST', v: (s.last || '—').replace(/-/g, '.') }
    ]);

    if (s.tags && s.tags.length) {
      g.font = '400 24px ' + F_SANS;
      g.fillStyle = INK3;
      g.fillText(s.tags.slice(0, 6).join('  ·  '), PAD, PAD + 1140);
    }

    foot(g);
    return cv;
  }

  function exportPng(cv, name) {
    cv.toBlob(function (blob) {
      if (!blob) { C.toast('卡片生成失败'); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      C.toast('卡片已导出');
    }, 'image/png');
  }

  function show(cv, name, title) {
    var wrap = C.h(
      '<div class="card-pop">' +
        '<div class="card-cv"></div>' +
        '<div class="card-act">' +
          '<button type="button" class="btn btn-primary" id="cardDl">下载 PNG</button>' +
          '<span class="card-note">1080 × 1350 · 4:5</span>' +
        '</div>' +
      '</div>');
    wrap.querySelector('.card-cv').appendChild(cv);
    C.openModal({ kicker: 'SHARE CARD', title: title, body: wrap });
    wrap.querySelector('#cardDl').addEventListener('click', function () { exportPng(cv, name); });
  }

  function year(yd) {
    fontsReady().then(function () {
      show(drawYear(yd), 'sui-' + yd.year + '-review.png', yd.year + ' 年度回顾');
    });
  }

  function song(s) {
    fontsReady().then(function () {
      show(drawSong(s), 'sui-song-' + (s.i + 1) + '.png', s.name);
    });
  }

  window.SUICard = { year: year, song: song, drawYear: drawYear, drawSong: drawSong, W: W, H: H };
})();
