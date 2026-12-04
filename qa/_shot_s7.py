# -*- coding: utf-8 -*-
"""S7 截图：检索面板 / 我的档案 / 播放器队列 / 移动端。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

URL, _SRV = sitelib.setup()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_shots')
os.makedirs(OUT, exist_ok=True)


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5)
    pg = ctx.new_page()

    # ── 检索面板：空查询 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(1200)
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(600)
    pg.screenshot(path=os.path.join(OUT, 'v5-pal-empty.png'))

    # ── 检索面板：有查询 + 键盘高亮第二项 ──
    pg.fill('#palInput', 'Love')
    pg.wait_for_timeout(450)
    pg.keyboard.press('ArrowDown')
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(OUT, 'v5-pal-query.png'))

    # ── 检索面板：无匹配空态 ──
    pg.fill('#palInput', 'zzz不存在zzz')
    pg.wait_for_timeout(450)
    pg.screenshot(path=os.path.join(OUT, 'v5-pal-none.png'))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)

    # ── 我的档案：先加几首 ──
    names = js(pg, "Array.from(document.querySelectorAll('[data-wish]')).slice(0, 6).map(b => b.getAttribute('data-wish'))")
    for n in names:
        js(pg, "window.SUIMe.toggle(%s)" % __import__('json').dumps(n))
        pg.wait_for_timeout(120)
    sitelib.goto(pg, URL + '#/me')
    pg.wait_for_timeout(1400)
    pg.screenshot(path=os.path.join(OUT, 'v5-me-full.png'))
    pg.screenshot(path=os.path.join(OUT, 'v5-me-head.png'),
                  clip={'x': 0, 'y': 0, 'width': 1600, 'height': 620})
    pg.evaluate("window.scrollTo(0, 520)")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, 'v5-me-table.png'))

    # ── 播放器队列 ──
    pg.click('#mePlayAll')
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(OUT, 'v5-player-queue.png'))
    pg.click('#playerClose')
    pg.wait_for_timeout(400)

    # ── 我的档案：空态 ──
    js(pg, "window.SUIMe.clear()")
    pg.wait_for_timeout(600)
    pg.screenshot(path=os.path.join(OUT, 'v5-me-empty.png'))
    ctx.close()

    # ── 移动端 ──
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    sitelib.goto(mp, URL + '#/songs')
    mp.wait_for_timeout(1200)
    mp.screenshot(path=os.path.join(OUT, 'v5-pal-m-head.png'),
                  clip={'x': 0, 'y': 0, 'width': 390, 'height': 180})
    mp.click('#globalSearch')
    mp.wait_for_timeout(600)
    mp.screenshot(path=os.path.join(OUT, 'v5-pal-m.png'))
    mp.fill('#palInput', 'Love')
    mp.wait_for_timeout(450)
    mp.screenshot(path=os.path.join(OUT, 'v5-pal-m-query.png'))
    mp.keyboard.press('Escape')
    mp.wait_for_timeout(400)
    js(mp, "['Plastic Love','君の知らない物語','One Last Kiss'].forEach(n => window.SUIMe.toggle(n))")
    mp.wait_for_timeout(300)
    sitelib.goto(mp, URL + '#/me')
    mp.wait_for_timeout(1300)
    mp.screenshot(path=os.path.join(OUT, 'v5-me-m.png'))
    mctx.close()
    b.close()

print('截图完成 →', OUT)
