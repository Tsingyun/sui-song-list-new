# -*- coding: utf-8 -*-
"""点歌统计页截图（改造前 / 改造后对照用）。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
TAG = sys.argv[1] if len(sys.argv) > 1 else 'before'
OUT = os.path.join(sitelib.ROOT, '_shots', 's5')
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    sitelib.goto(pg, URL + '#/requests')
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(OUT, TAG + '-top.png'))

    total = pg.evaluate('document.documentElement.scrollHeight')
    y, i = 900, 1
    while y < total and i < 6:
        pg.evaluate('() => window.scrollTo(0, %d)' % y)
        pg.wait_for_timeout(1600)
        pg.screenshot(path=os.path.join(OUT, '%s-%02d.png' % (TAG, i)))
        y += 900
        i += 1

    mpg = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                        device_scale_factor=2).new_page()
    sitelib.goto(mpg, URL + '#/requests')
    mpg.wait_for_timeout(800)
    mpg.screenshot(path=os.path.join(OUT, TAG + '-m-top.png'))
    mpg.evaluate('() => window.scrollTo(0, 900)')
    mpg.wait_for_timeout(1400)
    mpg.screenshot(path=os.path.join(OUT, TAG + '-m-mid.png'))
    mpg.evaluate('() => window.scrollTo(0, 2600)')
    mpg.wait_for_timeout(1400)
    mpg.screenshot(path=os.path.join(OUT, TAG + '-m-bot.png'))
    b.close()

print('shots ->', OUT, 'total height', total)
