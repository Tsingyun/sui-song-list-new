# -*- coding: utf-8 -*-
"""音乐馆 HUD 几何探针：量出 canvas / 状态行 / 分类条 / 视口的真实矩形。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
URL, _SRV = sitelib.setup()

JS = """() => {
  const q = s => document.querySelector(s);
  const r = e => { if (!e) return null; const b = e.getBoundingClientRect();
                   return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
  return {
    vw: innerWidth, vh: innerHeight,
    head: r(q('.site-head')),
    museum: r(q('.museum')),
    stage: r(q('.museum-stage')),
    status: r(q('.museum-status')),
    cats: r(q('.museum-cats')),
    catFirst: r(q('.mu-cat')),
    ver: r(q('.museum-ver')),
    hintVisible: q('.museum-hint') ? getComputedStyle(q('.museum-hint')).display : null,
    headH: getComputedStyle(document.documentElement).getPropertyValue('--head-h').trim()
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    for label, vp, mob in [('desktop 1600x1000', {'width': 1600, 'height': 1000}, False),
                           ('desktop 1440x900', {'width': 1440, 'height': 900}, False),
                           ('mobile 390x844', {'width': 390, 'height': 844}, True)]:
        ctx = b.new_context(viewport=vp, is_mobile=mob, has_touch=mob, device_scale_factor=1)
        pg = ctx.new_page()
        pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
        pg.wait_for_selector('.museum.is-ready', timeout=60000)
        pg.wait_for_timeout(2500)
        print('==', label)
        for k, v in pg.evaluate(JS).items():
            print('   %-12s %s' % (k, v))
        ctx.close()
    b.close()
