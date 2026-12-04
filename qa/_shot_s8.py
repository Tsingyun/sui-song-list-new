# -*- coding: utf-8 -*-
"""S8 截图：年度回顾各章节 / 分享卡片预览 / 移动端。"""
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

    sitelib.goto(pg, URL + '#/review')
    pg.wait_for_timeout(1600)
    pg.screenshot(path=os.path.join(OUT, 'v5-rv-head.png'))

    for sid in ('rv-num', 'rv-hl', 'rv-rhythm', 'rv-top', 'rv-debut', 'rv-req'):
        pg.evaluate("document.getElementById('%s').scrollIntoView({block: 'start'})" % sid)
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, 'v5-rv-%s.png' % sid))

    pg.evaluate("window.scrollTo(0, 0)")
    pg.wait_for_timeout(400)
    pg.click('#rvCard')
    pg.wait_for_timeout(1600)
    pg.screenshot(path=os.path.join(OUT, 'v5-card-year.png'))
    # 直接把 canvas 导出来看一眼成品
    pg.evaluate("""(() => { const c = document.querySelector('.card-cv canvas');
                          c.toBlob(b => { window.__png = URL.createObjectURL(b); }, 'image/png'); })()""")
    pg.wait_for_timeout(600)
    data = js(pg, """(() => { const c = document.querySelector('.card-cv canvas');
                           return c.toDataURL('image/png'); })()""")
    import base64
    with open(os.path.join(OUT, 'v5-card-year-export.png'), 'wb') as f:
        f.write(base64.b64decode(data.split(',', 1)[1]))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)

    # 2025 年对比
    sitelib.goto(pg, URL + '#/review?y=2025')
    pg.wait_for_timeout(1500)
    pg.screenshot(path=os.path.join(OUT, 'v5-rv-2025-head.png'))
    ctx.close()

    # 移动端
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    sitelib.goto(mp, URL + '#/review')
    mp.wait_for_timeout(1600)
    mp.screenshot(path=os.path.join(OUT, 'v5-rv-m-head.png'))
    mp.evaluate("document.getElementById('rv-rhythm').scrollIntoView({block: 'start'})")
    mp.wait_for_timeout(900)
    mp.screenshot(path=os.path.join(OUT, 'v5-rv-m-rhythm.png'))
    mp.evaluate("document.getElementById('rv-top').scrollIntoView({block: 'start'})")
    mp.wait_for_timeout(900)
    mp.screenshot(path=os.path.join(OUT, 'v5-rv-m-top.png'))
    mp.evaluate("window.scrollTo(0, 0)")
    mp.wait_for_timeout(400)
    mp.click('#rvCard')
    mp.wait_for_timeout(1600)
    mp.screenshot(path=os.path.join(OUT, 'v5-card-m.png'))
    mctx.close()
    b.close()

print('截图完成 →', OUT)
