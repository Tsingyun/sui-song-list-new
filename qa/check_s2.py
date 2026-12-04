# -*- coding: utf-8 -*-
"""S2 首页 + 演出日详情 专项验收。

全部用真实事件：鼠标点击、键盘 Tab/Enter、CDP 触摸。不靠「直接调内部函数」伪造通过。
重点：首页巨型锚点、随机演出、live 页导航链路、键盘可达性、首屏 CLS。
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

rep = sitelib.Report('S2 首页 + 演出日详情')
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

    # ══════════ A. 首页结构与锚点 ══════════
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(2200)
    d = dbg(pg)
    rep.ok(d['plate'] == 'rgb(18, 18, 17)', '主视觉是舞台黑场', d['plate'])
    rep.ok(d['anchor'] == '904', '巨型锚点 = 演出场次 904', str(d['anchor']))
    rep.ok('场演出' in (d['anchorLabel'] or ''), '锚点标签是「场演出」', str(d['anchorLabel']))
    rep.ok(d['hero'] and d['heroReady'], '立绘已加载并淡入完成')
    rep.ok(len(d['figs']) == 5, '数字图块 5 个', str(len(d['figs'])))
    labels = [f['label'] for f in d['figs']]
    rep.ok(labels == ['演唱次数', '演出场次', '常唱 (5+)', '偶尔 (2-4)', '仅唱一次'],
           '图块标签与口径一致', str(labels))
    clickable = [f for f in d['figs'] if f['tag'] == 'A']
    rep.ok(len(clickable) == 4, '4 个图块是真链接（键盘可达 / 可新标签页打开）', str(len(clickable)))
    rep.ok(all(f['href'] for f in clickable), '每个可点图块都有 href')
    rep.ok(len(d['recentDates']) > 0 and all('/live/' in (h or '') for h in d['recentDates']),
           '最近演出的日期都指向 #/live/<日期>')

    # 版口
    code = pg.evaluate("() => { const e = document.querySelector('.page-code .pc-no'); return e ? e.textContent.trim() : null; }")
    rep.ok(code and code.startswith('ARCHIVE 01'), '首页版口 ARCHIVE 01', str(code))

    # 首屏：黑场 + 图块同时在视口内
    vis = pg.evaluate("""() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null;
        const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; };
      return { mast: r('.masthead'), figs: r('.figures'), vh: window.innerHeight };
    }""")
    rep.ok(vis['mast'] and vis['mast'][0] < vis['vh'] and vis['figs'] and vis['figs'][0] < vis['vh'],
           '首屏同时看得到黑场与数字图块', str(vis))

    # ══════════ B. CLS 实测 ══════════
    # 重新冷加载，用 PerformanceObserver 收 layout-shift
    pg2 = ctx.new_page()
    pg2.add_init_script("""
      window.__cls = 0;
      try {
        new PerformanceObserver(l => {
          for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
        }).observe({ type: 'layout-shift', buffered: true });
      } catch (e) {}
    """)
    pg2.goto(URL + '#/', wait_until='domcontentloaded', timeout=60000)
    pg2.wait_for_timeout(3500)
    cls = pg2.evaluate('() => window.__cls')
    rep.ok(cls < 0.1, '首屏 CLS < 0.1', 'CLS=%.4f' % cls)
    pg2.close()

    # ══════════ C. 随机一场演出（真实点击）══════════
    pg.click('#homeRandomLive')
    pg.wait_for_timeout(1500)
    d = dbg(pg)
    rep.ok(d['hash'].startswith('#/live/'), '点击「随机一场演出」进入 live 页', d['hash'])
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

    # ══════════ G. 键盘可达 ══════════
    pg.goto(URL + '#/', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1200)
    # Tab 到「随机一场演出」并用 Enter 触发
    found = False
    for _ in range(60):
        pg.keyboard.press('Tab')
        act = pg.evaluate("() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) : null; }")
        if act == 'homeRandomLive':
            found = True
            break
    rep.ok(found, 'Tab 能走到「随机一场演出」按钮')
    if found:
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(1400)
        rep.ok(dbg(pg)['hash'].startswith('#/live/'), '键盘 Enter 能触发随机演出', dbg(pg)['hash'])

    # 图块链接可被 Tab 聚焦
    pg.goto(URL + '#/', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1000)
    hit_fig = False
    for _ in range(60):
        pg.keyboard.press('Tab')
        act = pg.evaluate("() => { const a = document.activeElement; return a && a.classList && a.classList.contains('fig') ? a.getAttribute('href') : null; }")
        if act:
            hit_fig = True
            break
    rep.ok(hit_fig, '数字图块链接可被键盘聚焦')

    rep.ok(not errs, '全程控制台零报错', '; '.join(errs[:3]))
    ctx.close()

    # ══════════ H. 移动端 ══════════
    mctx = b.new_context(viewport=sitelib.VIEWPORTS['mobile'], device_scale_factor=2,
                         has_touch=True, is_mobile=True)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('pageerror', lambda e: merrs.append(str(e)[:200]))
    sitelib.goto(mpg, URL + '#/')
    mpg.wait_for_timeout(2000)
    ovf = mpg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    rep.ok(ovf <= 1, '移动端首页无横向溢出', 'overflow=%d' % ovf)
    # 立绘在视口内可见（不被截断到屏外）
    hero = mpg.evaluate("""() => { const e = document.querySelector('.hero-figure img');
      if (!e) return null; const b = e.getBoundingClientRect();
      return [Math.round(b.top), Math.round(b.bottom), window.innerHeight]; }""")
    rep.ok(hero and hero[0] < hero[2], '移动端立绘顶部在视口内', str(hero))
    # 触摸点「随机一场演出」
    box = mpg.query_selector('#homeRandomLive').bounding_box()
    mpg.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    mpg.wait_for_timeout(1500)
    md = dbg(mpg)
    rep.ok(md['hash'].startswith('#/live/'), '移动端触摸可触发随机演出', md['hash'])
    movf = mpg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    rep.ok(movf <= 1, '移动端 live 页无横向溢出', 'overflow=%d' % movf)
    rep.ok(md['liveRows'] > 0, '移动端 live 页有歌单', str(md['liveRows']))
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:2]))
    mctx.close()

    # ══════════ I. 深色主题 ══════════
    dctx = b.new_context(viewport={'width': 1440, 'height': 900})
    dctx.add_init_script("try{localStorage.setItem('sui-theme','dark')}catch(e){}")
    dpg = dctx.new_page()
    sitelib.goto(dpg, URL + '#/')
    dpg.wait_for_timeout(1800)
    plate = dpg.evaluate("() => getComputedStyle(document.querySelector('.masthead')).backgroundColor")
    rep.ok(plate == 'rgb(12, 12, 11)', '深色主题下黑场比纸更黑一档', plate)
    dctx.close()

    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
