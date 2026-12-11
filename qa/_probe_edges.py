import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
ARGS = ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
URL,_S = sitelib.setup()
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for vp in ({'width':1600,'height':1000},{'width':1440,'height':900},{'width':390,'height':844}):
        pg = b.new_context(viewport=vp).new_page()
        pg.goto(URL+'#/museum', wait_until='domcontentloaded', timeout=60000)
        pg.wait_for_selector('.museum.is-ready', timeout=60000)
        pg.wait_for_timeout(2400)
        d = pg.evaluate("() => { const d = window.__museum.debug(); return {aim:d.aim, edges:d.edges, cols:d.cols}; }")
        print(vp, d)
    b.close()
