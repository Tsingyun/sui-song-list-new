# -*- coding: utf-8 -*-
"""性能基线：首屏字节数、请求数、关键时间点、缺懒加载/缺尺寸的图片。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

URL,_S = sitelib.setup()

JS = """() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource');
  const byType = {};
  let total = 0;
  res.forEach(r => {
    const t = r.initiatorType || 'other';
    const sz = r.transferSize || r.encodedBodySize || 0;
    byType[t] = byType[t] || { n: 0, bytes: 0 };
    byType[t].n++; byType[t].bytes += sz;
    total += sz;
  });
  const imgs = Array.from(document.images);
  return {
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    load: Math.round(nav.loadEventEnd || 0),
    fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
    docBytes: nav.transferSize || 0,
    resCount: res.length,
    resBytes: total,
    byType: byType,
    imgCount: imgs.length,
    imgNoLazy: imgs.filter(i => i.loading !== 'lazy').length,
    imgNoDim: imgs.filter(i => !i.getAttribute('width') || !i.getAttribute('height')).length,
    fonts: Array.from(document.fonts).filter(f => f.status === 'loaded').length,
    heapMB: performance.memory ? +(performance.memory.usedJSHeapSize/1048576).toFixed(1) : null
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    for label, route in [('home', ''), ('songs', '#/songs'), ('song', '#/song/%E6%B5%81%E6%B2%99')]:
        ctx = b.new_context(viewport={'width':1440,'height':900})
        pg = ctx.new_page()
        pg.goto(URL + route, wait_until='load', timeout=60000)
        pg.wait_for_timeout(2500)
        d = pg.evaluate(JS)
        print('== %s  doc=%dKB res=%d(%.0fKB) DCL=%dms load=%dms fcp=%dms' % (
            label, d['docBytes']//1024, d['resCount'], d['resBytes']/1024,
            d['domContentLoaded'], d['load'], d['fcp']))
        print('   byType:', {k:(v['n'], round(v['bytes']/1024)) for k,v in d['byType'].items()})
        print('   imgs=%d 非懒加载=%d 缺宽高=%d fonts=%d heap=%sMB' % (
            d['imgCount'], d['imgNoLazy'], d['imgNoDim'], d['fonts'], d['heapMB']))
        ctx.close()
    b.close()
