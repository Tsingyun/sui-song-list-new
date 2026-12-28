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

  function vinyl(g, x, y, radius) {
    g.save();
    g.translate(x, y);
    for (let r = radius; r > radius*.35; r -= 9) {
      g.strokeStyle = r === radius ? GOLD : LINE;
      g.beginPath(); g.arc(0,0,r,0,Math.PI*2); g.stroke();
    }
    g.fillStyle = ACCENT;
    g.beginPath(); g.arc(0,0,radius*.34,0,Math.PI*2); g.fill();
    g.fillStyle = PLATE;
    g.beginPath(); g.arc(0,0,9,0,Math.PI*2); g.fill();
    g.restore();
  }

  function drawSong(s) {
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    plate(g);
    const art = document.querySelector('#albZoom img');
    if (art && art.complete && art.naturalWidth && art.getAttribute('src') === s.art &&
        new URL(art.src).origin === location.origin && location.protocol !== 'file:') {
      vinyl(g, 845, 854, 150);
      const scale = 300 / Math.max(art.naturalWidth, art.naturalHeight);
      g.drawImage(art, 705 - art.naturalWidth * scale / 2, 854 - art.naturalHeight * scale / 2,
        art.naturalWidth * scale, art.naturalHeight * scale);
    } else vinyl(g, 840, 854, 150);
    topBar(g, 'TRACK RECORD', 'SUI · ARCHIVE #' + (window.SUIDomain.rankMap()[s.name] || '—'));

    g.font = '500 22px ' + F_DISPLAY;
    g.fillStyle = ACCENT;
    g.fillText('SONG · 歌曲档案', PAD, PAD + 150);

    /* 歌名：两行以内自适应 */
    const family = s.lang === '日语' ? '"Noto Sans JP", ' + F_SANS : F_SANS;
    const width = W - PAD * 2;
    let lines = [s.name];
    let nameSize = fit(g, s.name, width, 110, 60, '900', family);
    if (g.measureText(s.name).width > width) {
      const chars = Array.from(s.name);
      const middle = Math.ceil(chars.length / 2);
      const space = chars.findIndex((c,i) => c === ' ' && Math.abs(i - middle) < chars.length / 6);
      const cut = space > 0 ? space : middle;
      lines = [chars.slice(0,cut).join(''), chars.slice(cut).join('').trim()];
      nameSize = Math.min(...lines.map(t => fit(g,t,width,84,32,'900',family)));
      g.font = '900 ' + nameSize + 'px ' + family;
    }
    g.fillStyle = INK;
    lines.forEach((t,i) => g.fillText(t, PAD, PAD + 150 + nameSize * (1 + i * 1.16), width));

    if (s.t) {
      fit(g, s.t, W - PAD * 2, 40, 22, '400', F_SANS);
      g.fillStyle = GOLD;
      g.fillText(s.t, PAD, PAD + 150 + nameSize * (lines.length === 2 ? 2.16 : 1) + 58, W - PAD * 2);
    }

    var y2 = PAD + 470;
    g.font = '500 20px ' + F_DISPLAY;
    g.fillStyle = INK3;
    g.fillText('ORIGINAL · 原唱', PAD, y2);
    fit(g, s.artist || '—', W - PAD * 2, 60, 30, '700', F_SANS);
    g.fillStyle = INK;
    g.fillText(s.artist || '—', PAD, y2 + 68, W - PAD * 2);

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
      g.fillText(s.tags.slice(0, 6).join('  ·  '), PAD, PAD + 1118);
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

  function ticket(date, names, number) {
    fontsReady().then(() => {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      plate(g);
      if (names.length <= 2) vinyl(g, W - PAD - 90, 1040, 184);
      topBar(g, 'SUI   /   LIVE ARCHIVE', 'NO. ' + String(number).padStart(4,'0'));
      g.fillStyle = GOLD;
      g.font = '600 128px ' + F_DISPLAY;
      g.fillText(date.replaceAll('-', '.'), PAD, 310);
      g.fillStyle = INK;
      g.font = '700 46px ' + F_SANS;
      g.fillText('岁己 SUI   ·   演出纪念票', PAD, 402);
      g.strokeStyle = GOLD;
      g.setLineDash([10,10]);
      g.beginPath(); g.moveTo(0,465); g.lineTo(W,465); g.stroke();
      g.fillStyle = INK2;
      g.font = '500 28px ' + F_MONO;
      g.fillText('SETLIST   /   ' + names.length + ' 首', PAD, 542);
      const lines = names.length > 9 ? [...names.slice(0,8),'另有 ' + (names.length-8) + ' 首'] : names;
      const step = Math.min(106, 610 / lines.length);
      lines.forEach((name,i) => {
        const y = 576 + (i+.75)*step;
        g.fillStyle = GOLD;
        g.font = '500 28px ' + F_MONO;
        g.fillText(i === 8 && names.length > 9 ? '··' : String(i+1).padStart(2,'0'), PAD, y);
        g.fillStyle = INK;
        fit(g, name, W-PAD*2-86, Math.min(64,step*.65),30,'700',F_SANS);
        g.fillText(name,PAD+86,y,W-PAD*2-86);
      });
      foot(g);
      show(cv, 'sui-live-' + date + '.png', '演出纪念票');
    });
  }

  async function fan(name, report) {
    await fontsReady();
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    plate(g);
    topBar(g, 'REQUESTS · 点歌纪念票', report.year || 'ALL YEARS');
    fit(g, name, W - PAD * 2, 94, 34, '900', F_SANS);
    g.fillStyle = INK;
    g.fillText(name, PAD, 335, W - PAD * 2);
    g.font = '400 32px ' + F_MONO;
    g.fillStyle = GOLD;
    g.fillText(report.first + ' — ' + report.last, PAD, 408);
    vinyl(g, 862, 602, 128);
    g.font = '600 144px ' + F_DISPLAY;
    g.fillText(report.count, PAD, 660);
    g.fillText(report.size, 393, 660);
    g.font = '500 30px ' + F_SANS;
    g.fillStyle = INK2;
    g.fillText('次点歌', PAD, 720);
    g.fillText('首不同歌曲', 393, 720);
    line(g, PAD, 794, W - PAD);
    g.fillStyle = GOLD;
    g.fillText('常点曲目', PAD, 865);
    report.top.forEach(([title,count],i) => {
      fit(g,title,720,46,24,'700',F_SANS);
      g.fillStyle = INK;
      g.fillText(title,PAD,958 + i * 95,720);
      g.font = '500 32px ' + F_SANS;
      g.textAlign = 'right';
      g.fillStyle = GOLD;
      g.fillText(count + ' 次',W - PAD,958 + i * 95);
      g.textAlign = 'left';
    });
    foot(g);
    show(cv, 'sui-requests-' + (report.year || 'all') + '.png', '点歌纪念票');
  }

  window.SUICard = { fan, ticket, year: year, song: song, drawYear: drawYear, drawSong: drawSong, W: W, H: H };
})();
