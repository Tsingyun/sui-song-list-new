# -*- coding: utf-8 -*-
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright
URL, SRV = sitelib.setup()
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width':1440,'height':900}).new_page()
    msgs = []
    pg.on('console', lambda m: msgs.append(m.type + ': ' + m.text[:200]))
    pg.on('requestfailed', lambda r: msgs.append('FAILED ' + r.url[:120] + ' ' + str(r.failure)[:80]))
    pg.on('response', lambda r: msgs.append('HTTP %s %s' % (r.status, r.url[:120])) if r.status >= 400 else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(1500)
    print(pg.evaluate("""() => {
      const img = document.querySelector('.hero-art');
      const fig = document.querySelector('.hero-figure');
      const stack = document.querySelector('.hero-stack');
      const r = e => e ? (() => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; })() : null;
      return {
        heroArt: window.SUI.heroArt ? window.SUI.heroArt.length : 'NO heroArt',
        imgSrc: img ? img.getAttribute('src') : null,
        complete: img ? img.complete : null,
        nat: img ? [img.naturalWidth, img.naturalHeight] : null,
        opacity: img ? getComputedStyle(img).opacity : null,
        cls: img ? img.className : null,
        rects: { fig: r(fig), stack: r(stack), img: r(img) },
        ph: !!document.querySelector('.hero-art-ph')
      };
    }"""))
    print('--- 网络/控制台 ---')
    for m in msgs[:20]:
        print(m)
    b.close()
if SRV: SRV.shutdown()
