# -*- coding: utf-8 -*-
"""首页完整立绘、平滑换装和相机推进时的边界。"""
import sitelib
from playwright.sync_api import sync_playwright

URL, server = sitelib.setup()
with sync_playwright() as p:
    browser = p.chromium.launch(args=sitelib.GL_ARGS)
    for width, height in [(1440, 900), (390, 844)]:
        pg = browser.new_page(viewport=dict(width=width,height=height))
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://**/*", lambda r: r.abort())
        sitelib.goto(pg, URL + '#/')
        pg.wait_for_function('window.__homeStage?.debug().heroReady')
        assert pg.evaluate('SUI.heroArt.slice(0,2)') == ['assets/hero/hero-01.webp','assets/hero/hero-05.webp']
        pg.wait_for_function('window.__homeStage.debug().heroOpacity > .95')
        # 首张是窄幅粉色外套，第二张有双翼。观察完整的淡出和淡入。
        pg.wait_for_function('window.__homeStage.debug().heroSwap < .5', timeout=16000)
        pg.wait_for_function('''() => {
            const d = window.__homeStage.debug();
            return d.heroOpacity > .95 && d.heroW / d.heroH > .45;
        }''', timeout=16000)
        for step in [0,.35,.6,.8]:
            pg.evaluate('s => window.__homeStage.setProgress(s)', step)
            pg.wait_for_timeout(260)
            bounds = pg.evaluate('''() => {
                const d = window.__homeStage.debug();
                const r = d.heroRect;
                const cv = document.querySelector('.stage-canvas').getBoundingClientRect();
                const hud = document.querySelector('.hud-bottom').getBoundingClientRect();
                return [r.top, r.bottom, Math.min(r.canvasH,hud.top-cv.top),d.heroOpacity];
            }''')
            top, bottom, limit, opacity = bounds
            assert top > 0, (width, step, bounds)
            if not step:
                assert bottom <= limit
                initial = bottom - top
            else:
                assert bottom - top > initial * (1 + step)
            if step == .8:
                assert 0 < opacity < .35
        assert not errors, errors
        print(width, 'OK')
        pg.close()
    browser.close()
if server:
    server.shutdown()
