# -*- coding: utf-8 -*-
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
URL, SRV = sitelib.setup()
OUT = os.path.join(sitelib.ROOT, '_shots', 's4')
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    for tab in ['calendar', 'trend', 'tags', 'artists']:
        sitelib.goto(pg, URL + '#/insights?tab=' + tab)
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, tab + '-top.png'))
        pg.evaluate("() => window.scrollTo(0, 900)")
        pg.wait_for_timeout(2200)
        pg.screenshot(path=os.path.join(OUT, tab + '-mid.png'))
        pg.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
        pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(OUT, tab + '-bot.png'))
    # 移动端
    mpg = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                        device_scale_factor=2).new_page()
    for tab in ['calendar', 'tags']:
        sitelib.goto(mpg, URL + '#/insights?tab=' + tab)
        mpg.wait_for_timeout(700)
        mpg.screenshot(path=os.path.join(OUT, 'm-' + tab + '-top.png'))
        mpg.evaluate("() => window.scrollTo(0, 700)")
        mpg.wait_for_timeout(1800)
        mpg.screenshot(path=os.path.join(OUT, 'm-' + tab + '-mid.png'))
    # 深色
    dpg = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5).new_page()
    sitelib.goto(dpg, URL + '#/insights')
    dpg.wait_for_timeout(500)
    dpg.evaluate("() => document.querySelector('.theme-toggle').click()")
    dpg.wait_for_timeout(700)
    dpg.evaluate("() => window.scrollTo(0, 900)")
    dpg.wait_for_timeout(2200)
    dpg.screenshot(path=os.path.join(OUT, 'dark-calendar-mid.png'))
    b.close()
print('shots ->', OUT)
