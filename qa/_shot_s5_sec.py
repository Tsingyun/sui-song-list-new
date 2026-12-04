# -*- coding: utf-8 -*-
"""点歌页后段区块定位截图（按 section 滚到视口顶部）。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
TAG = sys.argv[1] if len(sys.argv) > 1 else 'after'
OUT = os.path.join(sitelib.ROOT, '_shots', 's5')
os.makedirs(OUT, exist_ok=True)

SECS = ['req-board', 'req-recent', 'req-songs', 'req-streaks', 'req-prefs',
        'req-move', 'req-champs', 'req-trend', 'req-ach']

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    sitelib.goto(pg, URL + '#/requests')
    pg.wait_for_timeout(1200)
    head_h = pg.evaluate("() => { var h = document.querySelector('.site-head'); return h ? h.offsetHeight : 60; }")
    for sid in SECS:
        ok = pg.evaluate("""(sid) => {
            var el = document.getElementById(sid);
            if (!el) return false;
            window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - %d + 2);
            return true;
        }""" % head_h, sid)
        if not ok:
            print('MISSING section', sid)
            continue
        pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(OUT, '%s-sec-%s.png' % (TAG, sid)))
    b.close()
print('done ->', OUT)
