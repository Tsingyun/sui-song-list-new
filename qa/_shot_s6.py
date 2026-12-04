# -*- coding: utf-8 -*-
"""关于页 / 音乐馆截图。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright
sitelib.hush_stdout()
URL, SRV = sitelib.setup()
TAG = sys.argv[1] if len(sys.argv) > 1 else 'v5'
OUT = os.path.join(sitelib.ROOT, '_shots', 's6')
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    sitelib.goto(pg, URL + '#/about')
    pg.wait_for_timeout(1400)
    pg.screenshot(path=os.path.join(OUT, TAG + '-about-top.png'))
    head_h = pg.evaluate("() => { var h = document.querySelector('.site-head'); return h ? h.offsetHeight : 60; }")
    for sid in ['ab-profile', 'ab-gallery', 'ab-colophon', 'ab-log']:
        pg.evaluate("""(sid) => {
            var el = document.getElementById(sid);
            if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - %d + 2);
        }""" % head_h, sid)
        pg.wait_for_timeout(1400)
        pg.screenshot(path=os.path.join(OUT, '%s-about-%s.png' % (TAG, sid)))
    # 展开更新日志
    pg.evaluate("() => { var b = document.querySelector('#chlogExpand'); if (b) b.click(); }")
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(OUT, TAG + '-about-log-open.png'))

    # 音乐馆
    mg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    sitelib.goto(mg, URL + '#/museum')
    mg.wait_for_timeout(3500)
    mg.screenshot(path=os.path.join(OUT, TAG + '-museum.png'))

    m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2).new_page()
    sitelib.goto(m, URL + '#/about')
    m.wait_for_timeout(1200)
    m.screenshot(path=os.path.join(OUT, TAG + '-about-m-top.png'))
    m.evaluate("() => window.scrollTo(0, 1600)")
    m.wait_for_timeout(1200)
    m.screenshot(path=os.path.join(OUT, TAG + '-about-m-mid.png'))
    b.close()
print('shots ->', OUT)
