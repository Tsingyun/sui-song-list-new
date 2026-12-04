# -*- coding: utf-8 -*-
"""真实点击「随机一场演出」→ 截图 live 页。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
URL, SRV = sitelib.setup()
out = os.path.join(sitelib.ROOT, '_shots', 's2b')
os.makedirs(out, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(1500)
    print('点击前 hash =', pg.evaluate('() => location.hash'))
    pg.click('#homeRandomLive')
    pg.wait_for_timeout(1500)
    print('点击后 hash =', pg.evaluate('() => location.hash'))
    print('live-date =', pg.evaluate("() => { const e = document.querySelector('.live-date'); return e ? e.textContent.trim() : null; }"))
    print('歌单行数 =', pg.evaluate("() => document.querySelectorAll('.live-row').length"))
    print('点歌记录数 =', pg.evaluate("() => document.querySelectorAll('.live-req').length"))
    print('录播片段数 =', pg.evaluate("() => document.querySelectorAll('[data-live-clip]').length"))
    print('meta =', pg.evaluate("() => [...document.querySelectorAll('.live-meta span')].map(e => e.textContent.trim())"))
    pg.screenshot(path=os.path.join(out, 'desktop-live.png'))
    # 换一场
    pg.click('#liveRandom')
    pg.wait_for_timeout(1200)
    print('换一场后 hash =', pg.evaluate('() => location.hash'))
    # 下一场
    nxt = pg.query_selector('.live-nav a:last-child')
    if nxt:
        nxt.click()
        pg.wait_for_timeout(1200)
        print('下一场 hash =', pg.evaluate('() => location.hash'))
    # 进歌曲详情再返回
    row = pg.query_selector('.live-row .row-name')
    if row:
        row.click()
        pg.wait_for_timeout(1200)
        print('进详情 hash =', pg.evaluate('() => location.hash'))
        pg.click('#songBack')
        pg.wait_for_timeout(1200)
        print('返回后 hash =', pg.evaluate('() => location.hash'))
        print('返回后 live-date =', pg.evaluate("() => { const e = document.querySelector('.live-date'); return e ? e.textContent.trim() : null; }"))
    print('报错：', errs if errs else '无')
    b.close()
if SRV: SRV.shutdown()
