# -*- coding: utf-8 -*-
"""本轮改动验收 A：历史演出分组 + 歌曲列表整行点击 / 图标排列。

全部真实鼠标事件（page.click 走真实命中测试与坐标），不调用内部函数伪造。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('本轮验收 A：历史演出 + 列表交互')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    # B站播放器是跨域 iframe，它自己的指纹上报脚本会在控制台打错，
    # 那不是本站代码，也不在我们能修的范围里 —— 只收自家的 error。
    THIRD_PARTY = ('bili-user-fingerprint', 'bilibili', 'bilivideo', 'mzstatic')
    pg.on('console', lambda m: errs.append(m.text)
          if m.type == 'error' and not any(k in m.text for k in THIRD_PARTY) else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    # 选一首「年份多、场次多」的歌做样本
    sitelib.goto(pg, URL + '#/songs?section=list')
    pick = js(pg, """(() => {
      var d = window.SUIDomain.dates(), best = null, bn = -1;
      Object.keys(d).forEach(function (k) {
        var ys = {}; d[k].forEach(function (x) { ys[x.slice(0, 4)] = 1; });
        var score = Object.keys(ys).length * 100 + d[k].length;
        if (score > bn) { bn = score; best = k; }
      });
      return best;
    })()""")
    R.ok(bool(pick), '找到历史演出样本歌曲', str(pick))

    sitelib.goto(pg, URL + '#/song/' + __import__('urllib.parse', fromlist=['x']).quote(pick))
    pg.wait_for_timeout(900)

    # ── A1. 结构：按年分组 ────────────────────────────────────────────
    years = js(pg, "Array.from(document.querySelectorAll('.date-list .dy-year')).map(e=>e.textContent)")
    R.ok(len(years) >= 3, '年份组头数量 ≥3', str(len(years)))
    R.ok(all(len(y) == 4 and y.isdigit() for y in years), '组头是 4 位年份（格式统一）', str(years[:4]))
    R.ok(years == sorted(years, key=int, reverse=True), '年份组按时间倒序（新的在上）', str(years))
    R.ok(len(set(years)) == len(years), '年份不重复（不出现同名组头）', str(len(set(years))))

    # ── A2. 年内日期：只写 MM-DD 且倒序 ──────────────────────────────
    groups = js(pg, """Array.from(document.querySelectorAll('.date-list .dy')).map(function (g) {
        var ds = Array.from(g.querySelectorAll('.dy-day')).map(function (a) {
          return a.textContent.replace(/(最新|初唱|唯一一场)$/, '');
        });
        return { y: g.querySelector('.dy-year').textContent,
                 n: g.querySelector('.dy-count').textContent, days: ds };
      })""")
    flat_ok = all(len(d) == 5 and d[2] == '-' for g in groups for d in g['days'])
    R.ok(flat_ok, '组内日期只写 MM-DD（年份不做每行前缀）',
         str(groups[0]['days'][:3]) if groups else '')
    desc_ok = all(g['days'] == sorted(g['days'], reverse=True) for g in groups)
    R.ok(desc_ok, '年内日期从新到旧', str([g['days'][:2] for g in groups[:2]]))

    total_flag = js(pg, "(document.querySelector('.flag-link')||{}).textContent||''")
    counted = sum(len(g['days']) for g in groups)
    R.ok(str(counted) in total_flag, '各组场次之和 = 章节标注的总场次',
         'sum=%d flag=%s' % (counted, total_flag))
    nums = [int(''.join(ch for ch in g['n'] if ch.isdigit())) for g in groups]
    R.ok(sum(nums) == counted, '每个组头自己的场次数也对得上', str(nums))

    # ── A3. 徽记语义：最新在第一组第一个，初唱在最后一组最后一个 ──────
    R.ok(js(pg, "document.querySelectorAll('.dy-day.is-last').length") == 1, '只有一个「最新」')
    R.ok(js(pg, "document.querySelectorAll('.dy-day.is-first').length") == 1, '只有一个「初唱」')
    first_group_last_mark = js(pg, """(() => {
      var g = document.querySelector('.date-list .dy');
      return g && g.querySelector('.dy-day').classList.contains('is-last');
    })()""")
    R.ok(first_group_last_mark, '「最新」落在第一组的第一颗日期上')
    last_group_first_mark = js(pg, """(() => {
      var gs = document.querySelectorAll('.date-list .dy');
      var days = gs[gs.length-1].querySelectorAll('.dy-day');
      return days[days.length-1].classList.contains('is-first');
    })()""")
    R.ok(last_group_first_mark, '「初唱」落在最后一组的最后一颗日期上')

    # ── A4. 可点且能进演出日 ──────────────────────────────────────────
    hrefs = js(pg, "Array.from(document.querySelectorAll('.dy-day')).map(a=>a.getAttribute('href'))")
    R.ok(all(h and '#/live/' in h for h in hrefs), '每颗日期都指向演出日详情', str(hrefs[0]))
    pg.click('.date-list .dy-day')
    pg.wait_for_timeout(800)
    R.ok('#/live/' in pg.url, '点击日期真的跳到演出日', pg.url.split('#')[-1])

    # ── B1. 列表：♡ 与 ▶ 左右并排 ────────────────────────────────────
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(700)
    box = js(pg, """(() => {
      var tr = document.querySelector('.tbl tbody tr[data-song]');
      var w = tr.querySelector('.row-wish').getBoundingClientRect();
      var pl = tr.querySelector('.row-play').getBoundingClientRect();
      return {wy: w.top + w.height/2, py: pl.top + pl.height/2,
              wx: w.left, px: pl.left, ww: w.width, pw: pl.width, ph: pl.height};
    })()""")
    R.ok(abs(box['wy'] - box['py']) <= 3, '♡ 与 ▶ 垂直居中对齐（不是上下两行）',
         'y差=%.1f' % abs(box['wy'] - box['py']))
    R.ok(box['px'] > box['wx'], '▶ 在 ♡ 右侧', 'dx=%.1f' % (box['px'] - box['wx']))
    R.ok(abs(box['ww'] - box['pw']) <= 1, '两个键等宽', '%.0f / %.0f' % (box['ww'], box['pw']))
    R.ok(box['ph'] >= 28 and box['ph'] <= 34, '点击区高度合理（≥28px 且不臃肿）', '%.0f' % box['ph'])
    R.ok(js(pg, "getComputedStyle(document.querySelector('.tbl tbody tr[data-song]')).cursor") == 'pointer',
         '整行光标是 pointer')

    # ── B2. 点歌名 → 进详情 ──────────────────────────────────────────
    name0 = js(pg, "document.querySelector('.tbl tbody tr[data-song] .nm').textContent")
    pg.click('.tbl tbody tr[data-song] .nm')
    pg.wait_for_timeout(700)
    R.ok('#/song/' in pg.url, '点标题进歌曲详情', pg.url.split('#')[-1])
    R.ok(name0 in __import__('urllib.parse', fromlist=['x']).unquote(pg.url), '进的正是那一首', name0)

    # ── B3. 点行内空白（原唱格 / 次数格）也进详情 ─────────────────────
    for sel, label in (('.tbl tbody tr[data-song] td.col-artist', '点原唱格'),
                       ('.tbl tbody tr[data-song] td.c-count', '点次数格')):
        sitelib.goto(pg, URL + '#/songs?section=list')
        pg.wait_for_timeout(500)
        before = pg.url
        pg.click(sel)
        pg.wait_for_timeout(700)
        R.ok('#/song/' in pg.url and pg.url != before, label + ' 也能进详情',
             pg.url.split('#')[-1])

    # ── B4. 点 ♡ 不跳页，只切想听 ────────────────────────────────────
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(500)
    pg.click('.tbl tbody tr[data-song] .row-wish')
    pg.wait_for_timeout(400)
    R.ok('#/songs' in pg.url, '点 ♡ 不跳走', pg.url.split('#')[-1])
    R.ok(js(pg, "document.querySelector('.tbl tbody tr[data-song] .row-wish').getAttribute('aria-pressed')") == 'true',
         '点 ♡ 之后进入已加入状态')
    pg.click('.tbl tbody tr[data-song] .row-wish')
    pg.wait_for_timeout(300)
    R.ok(js(pg, "document.querySelector('.tbl tbody tr[data-song] .row-wish').getAttribute('aria-pressed')") == 'false',
         '再点一次取消想听')

    # ── B5. 点 ▶ 不跳页，开播放器 ───────────────────────────────────
    idx = js(pg, """(() => {
      var trs = Array.from(document.querySelectorAll('.tbl tbody tr[data-song]'));
      for (var i = 0; i < trs.length; i++) {
        if (!trs[i].querySelector('.row-play').classList.contains('is-search')) return i;
      }
      return -1;
    })()""")
    R.ok(idx >= 0, '第一页存在可播放的行', str(idx))
    if idx >= 0:
        pg.click('.tbl tbody tr[data-song]:nth-child(%d) .row-play' % (idx + 1))
        pg.wait_for_timeout(600)
        R.ok('#/songs' in pg.url, '点 ▶ 不跳页', pg.url.split('#')[-1])
        R.ok(js(pg, "!!document.querySelector('.player.is-open, .player:not([hidden])')"),
             '点 ▶ 打开了播放器')

    # ── C. 同原唱表也整行可点（共用同一套表体）────────────────────────
    sitelib.goto(pg, URL + '#/song/' + __import__('urllib.parse', fromlist=['x']).quote(pick))
    pg.wait_for_timeout(700)
    has_rel = js(pg, "!!document.querySelector('#relTable tbody tr[data-song]')")
    if has_rel:
        # 点序号格：原唱格里是「看该原唱全部歌曲」的链接，点那里本来就该跳筛选页，
        # 用它测「整行可点」会一直失败（基线既有）。序号格才是纯行内空白。
        pg.click('#relTable tbody td.c-idx')
        pg.wait_for_timeout(700)
        R.ok('#/song/' in pg.url and __import__('urllib.parse', fromlist=['x']).unquote(pg.url).split('#/song/')[-1] != pick,
             '同原唱表整行可点，进到另一首', pg.url.split('#')[-1])

    R.ok(not errs, '控制台无报错', '; '.join(errs[:3]))
    ok = R.summary()
    if SRV:
        SRV.shutdown()
    sys.exit(0 if ok else 1)
