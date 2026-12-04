# -*- coding: utf-8 -*-
"""按滚动位置逐屏截图：py -3.10 -X utf8 qa/_shot_scroll.py <vp> <tag> <y1,y2,...>"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
vp, tag = sys.argv[1], sys.argv[2]
ys = [int(x) for x in sys.argv[3].split(',')]
out = os.path.join(sitelib.ROOT, '_shots', tag)
os.makedirs(out, exist_ok=True)
URL, SRV = sitelib.setup()
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport=sitelib.VIEWPORTS[vp], device_scale_factor=2 if vp == 'mobile' else 1)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(3000)
    print('文档高度 =', pg.evaluate('() => document.documentElement.scrollHeight'))
    for y in ys:
        pg.evaluate('(y) => window.scrollTo(0, y)', y)
        pg.wait_for_timeout(1200)
        fn = os.path.join(out, '%s-y%05d.png' % (vp, y))
        pg.screenshot(path=fn)
        print(fn)
    print('报错：', errs if errs else '无')
    b.close()
if SRV: SRV.shutdown()
