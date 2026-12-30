# -*- coding: utf-8 -*-
"""演出日详情（#/live/<日期>）专项验收。

首页部分已由 qa/check_home_v5.py 覆盖，这里只测 live 页的导航链路与数据正确性。
全部走真实事件：鼠标点击、键盘、CDP 触摸。
v5：页面换成「黑场页头 + 指标条 + 当天歌单表」，所以选择器跟着换。
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

rep = sitelib.Report('演出日详情 #/live')
URL, SRV = sitelib.setup()


def dbg(pg):
    return pg.evaluate("""() => {
      const q = s => document.querySelector(s);
      return {
        hash: location.hash,
        isStage: document.documentElement.classList.contains('is-stage'),
        title: q('.pgh-title') ? q('.pgh-title').getAttribute('aria-label') : null,
        sub: q('.pgh-title .t-sub') ? q('.pgh-title .t-sub').textContent.trim() : null,
        anchor: q('.pgh-num') ? q('.pgh-num').textContent.trim() : null,
        anchorUnit: q('.pgh-unit') ? q('.pgh-unit').textContent.trim() : null,
        /* v5.1 起可跳转的格子是 <a>（整格链接），两种都要认 */
        kpi: [...document.querySelectorAll('.kpi > div, .kpi > a')].map(e => ({
          k: e.querySelector('span').textContent.trim(),
          v: e.querySelector('b').textContent.trim()
        })),
        rows: document.querySelectorAll('#liveTable tbody tr').length,
        names: [...document.querySelectorAll('#liveTable tbody tr .c-name .nm')].slice(0, 4).map(e => e.textContent),
        who: [...document.querySelectorAll('#liveTable tbody tr .live-who')].slice(0, 4).map(e => e.textContent),
        liveReqs: document.querySelectorAll('.live-req').length,
        liveClips: document.querySelectorAll('[data-live-clip]').length,
        overflow: document.documentElement.scrollWidth - window.innerWidth
      };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    pg.goto(URL + '#/live/2026-11-26', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1200)

    # ══════════ C. 直接访问 live 页 ══════════
    d = dbg(pg)
    first_day = d['hash'].split('/live/')[-1]
    rep.ok(d['hash'].startswith('#/live/'), '直接访问 #/live/<日期> 可用', d['hash'])
    rep.ok(d['isStage'], 'live 页是 v5 舞台版面')
    rep.ok(d['title'] and d['title'].startswith(first_day[5:].replace('-', '.')),
           '巨型标题是该日期（月.日）', str(d['title']))
    rep.ok(d['sub'] and 'DAY' in d['sub'], '副标题带档案编号（星期 + DAY nnn）', str(d['sub']))
    rep.ok(d['rows'] > 0, 'live 页有歌单行', str(d['rows']))
    rep.ok(d['anchor'] == str(d['rows']), '巨型锚点 = 当天歌单数', '%s vs %d' % (d['anchor'], d['rows']))
    rep.ok(len(d['kpi']) == 4, '指标条四格', str([k['k'] for k in d['kpi']]))
    rep.ok(d['overflow'] <= 1, '桌面无横向溢出', 'overflow=%d' % d['overflow'])

    # ══════════ D. 换一场 / 上下场 ══════════
    pg.click('#liveRandom')
    pg.wait_for_timeout(1300)
    d2 = dbg(pg)
    rep.ok(d2['hash'] != d['hash'], '「换一场」换到了另一个日期', '%s → %s' % (d['hash'], d2['hash']))

    nxt = pg.query_selector('.live-nav a:last-child')
    if nxt:
        before = dbg(pg)['hash']
        nxt.click()
        pg.wait_for_timeout(1300)
        after = dbg(pg)['hash']
        rep.ok(after != before and after.startswith('#/live/'), '「下一场」可导航', '%s → %s' % (before, after))

    # ══════════ E. live → 歌曲详情 → 返回（日期不能丢）══════════
    day_before = dbg(pg)['hash']
    pg.click('#liveTable tbody tr:first-child .c-name a')
    pg.wait_for_timeout(1300)
    rep.ok(dbg(pg)['hash'].startswith('#/song/'), '从歌单行进歌曲详情', dbg(pg)['hash'])
    pg.click('#songBack')
    pg.wait_for_timeout(1300)
    d3 = dbg(pg)
    rep.ok(d3['hash'].startswith('#/live/'), '返回回到 live 页', d3['hash'])
    rep.ok(d3['hash'] == day_before, '返回后日期没丢', '%s vs %s' % (d3['hash'], day_before))

    # ══════════ F. 播放按钮 ══════════
    has_play = pg.evaluate("() => [...document.querySelectorAll('#liveTable tbody tr')].every(r => r.querySelector('[data-track-share]') && r.querySelector('[data-take],.take-tools a'))")
    rep.ok(has_play, '每行都能分享并试听或补充')
    if pg.evaluate("() => !!document.querySelector('[data-live-clip]')"):
        pg.click('[data-live-clip]')
        pg.wait_for_timeout(700)
        rep.ok(pg.evaluate("() => !!document.querySelector('.player')"),
               '点录播条目弹出播放器')

    pg.goto(URL + '#/live/2022-09-04', wait_until='domcontentloaded')
    pg.wait_for_selector('#liveTable tbody tr')
    rep.ok(pg.evaluate("""() => [...document.querySelectorAll('#liveTable .live-who')].every(
        cell => cell.textContent === '未记录') && document.querySelector('#liveTable .live-who') !== null"""),
        '点歌资料未覆盖时不推断为主播自选')
    # ══════════ G. 直接访问不存在的日期 ══════════
    pg.goto(URL + '#/live/1999-01-01', wait_until='domcontentloaded')
    pg.wait_for_timeout(800)
    empty = pg.evaluate("() => !!document.querySelector('.empty')")
    rep.ok(empty, '不存在的日期显示空状态而不是报错')

    rep.ok(not errs, '桌面全程控制台零报错', '; '.join(errs[:3]))
    ctx.close()

    # ══════════ H. 移动端 ══════════
    mctx = b.new_context(viewport=sitelib.VIEWPORTS['mobile'], device_scale_factor=2,
                         has_touch=True, is_mobile=True)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('pageerror', lambda e: merrs.append(str(e)[:200]))
    sitelib.goto(mpg, URL + '#/live/2026-11-26')
    mpg.wait_for_timeout(1800)
    md = dbg(mpg)
    rep.ok(md['hash'].startswith('#/live/'), '移动端可访问 live 页', md['hash'])
    rep.ok(md['overflow'] <= 1, '移动端 live 页无横向溢出', 'overflow=%d' % md['overflow'])
    rep.ok(md['rows'] > 0, '移动端 live 页有歌单', str(md['rows']))
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:2]))
    mctx.close()

    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
