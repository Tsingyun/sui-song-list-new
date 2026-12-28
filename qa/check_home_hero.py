# -*- coding: utf-8 -*-
"""首页封面、窄屏导航与滚动推进。"""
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
        art = pg.locator('.stage-portrait')
        pg.wait_for_function("document.querySelector('.stage-portrait')?.naturalWidth > 0")
        pin = pg.locator('.stage-pin').bounding_box()
        initial = art.bounding_box()
        assert initial['y'] >= pin['y']
        assert initial['x'] >= 0 and initial['x'] + initial['width'] <= width
        if width <= 640:
            assert pg.locator('#siteNav a:visible').count() == 5
            assert pg.locator('#siteNav').bounding_box()['y'] >= pin['y'] + pin['height'] - 1
        for step in [.35, .6, .8]:
            pg.evaluate('''s => {
              const travel = document.querySelector('.stage').offsetHeight -
                             document.querySelector('.stage-pin').offsetHeight;
              scrollTo({top: travel * s, behavior: 'instant'});
            }''', step)
            pg.wait_for_function('s => parseFloat(document.querySelector(".stage").style.getPropertyValue("--p")) >= s - .01', arg=step)
            assert art.bounding_box()['height'] > initial['height'] * (1 + step)
        opacity = pg.locator('.stage-print').evaluate('el => +getComputedStyle(el).opacity')
        assert 0 < opacity < .35
        assert not errors, errors
        print(width, 'OK')
        pg.close()
    browser.close()
if server:
    server.shutdown()
