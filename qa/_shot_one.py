# -*- coding: utf-8 -*-
"""单页截图：py -3.10 -X utf8 qa/_shot_one.py <route> <viewport> <tag> [dark] [wait_ms]"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
route, vp, tag = sys.argv[1], sys.argv[2], sys.argv[3]
dark = len(sys.argv) > 4 and sys.argv[4] == 'dark'
wait = int(sys.argv[5]) if len(sys.argv) > 5 else 1500
out = os.path.join(sitelib.ROOT, '_shots', tag)
os.makedirs(out, exist_ok=True)
URL, SRV = sitelib.setup()
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport=sitelib.VIEWPORTS[vp], device_scale_factor=2 if vp == 'mobile' else 1)
    if dark:
        ctx.add_init_script("try{localStorage.setItem('sui-theme','dark')}catch(e){}")
    pg = ctx.new_page()
    sitelib.goto(pg, URL + route)
    pg.wait_for_timeout(wait)
    fn = os.path.join(out, '%s-%s%s.png' % (vp, route.strip('#/').replace('/', '_') or 'home', '-dark' if dark else ''))
    pg.screenshot(path=fn)
    print(fn)
    b.close()
if SRV: SRV.shutdown()
