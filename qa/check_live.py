# -*- coding: utf-8 -*-
"""演出日详情（#/live/<日期>）专项验收。

首页部分已由 qa/check_home_v5.py 覆盖，这里只测 live 页的导航链路与数据正确性。
全部走真实事件：鼠标点击、键盘、CDP 触摸。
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
        anchor: q('.anchor-num') ? q('.anchor-num').textContent.trim() : null,
        anchorLabel: q('.anchor-label') ? q('.anchor-label').textContent.trim() : null,
        plate: q('.masthead') ? getComputedStyle(q('.masthead')).backgroundColor : null,
        hero: !!q('.hero-figure img'),
        heroReady: q('.hero-figure img') ? q('.hero-figure img').classList.contains('is-ready') : false,
        figs: [...document.querySelectorAll('.figures .fig')].map(e => ({
          n: e.querySelector('.fig-num').textContent.trim(),
          label: e.querySelector('.fig-label').textContent.trim(),
          tag: e.tagName, href: e.getAttribute('href')
        })),
        recentDates: [...document.querySelectorAll('.recent-date')].map(e => e.getAttribute('href')),
        liveDate: q('.live-date') ? q('.live-date').textContent.trim() : null,
        liveRows: document.querySelectorAll('.live-row').length,
        liveReqs: document.querySelectorAll('.live-req').length,
        liveClips: document.querySelectorAll('[data-live-clip]').length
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
    rep.ok(d['hash'].startswith('#/live/'), '直接访问 #/live/<日期> 可用', d['hash'])
    first_day = d['hash'].split('/live/')[-1]
    rep.ok(d['liveDate'] == first_day, 'live 页显示的日期与 URL 一致', '%s vs %s' % (d['liveDate'], first_day))
    rep.ok(d['liveRows'] > 0, 'live 页有歌单行', str(d['liveRows']))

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
    day_before = dbg(pg)['liveDate']
    pg.click('.live-row .row-name')
    pg.wait_for_timeout(1300)
    rep.ok(dbg(pg)['hash'].startswith('#/song/'), '从歌单行进歌曲详情')
    pg.click('#songBack')
    pg.wait_for_timeout(1300)
    d3 = dbg(pg)
    rep.ok(d3['hash'].startswith('#/live/'), '返回回到 live 页', d3['hash'])
    rep.ok(d3['liveDate'] == day_before, '返回后日期没丢', '%s vs %s' % (d3['liveDate'], day_before))

    # ══════════ F. 直接访问不存在的日期 ══════════
    pg.goto(URL + '#/live/1999-01-01', wait_until='domcontentloaded')
    pg.wait_for_timeout(800)
    empty = pg.evaluate("() => !!document.querySelector('.empty')")
    rep.ok(empty, '不存在的日期显示空状态而不是报错')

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
    movf = mpg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    rep.ok(movf <= 1, '移动端 live 页无横向溢出', 'overflow=%d' % movf)
    rep.ok(md['liveRows'] > 0, '移动端 live 页有歌单', str(md['liveRows']))
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:2]))
    mctx.close()

    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
