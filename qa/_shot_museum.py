# -*- coding: utf-8 -*-
"""S6 音乐馆截图：桌面整屏 / 详情面板 / 移动端 / 移动端抽屉。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
URL, _SRV = sitelib.setup()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_shots')
os.makedirs(OUT, exist_ok=True)


def cells_in(pg, pad_l=60, pad_t=60):
    r = pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                          return [r.left, r.top, r.right, r.bottom]; }""")
    cs = pg.evaluate("() => window.__museum.debug().screen")
    return [c for c in cs if c and r[0] + pad_l < c['x'] < r[2] - pad_l
            and r[1] + pad_t < c['y'] < r[3] - pad_t]


with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)

    # ── 桌面 ──
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1.5)
    pg = ctx.new_page()
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(3500)
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-bar.png'),
                  clip={'x': 0, 'y': 0, 'width': 1600, 'height': 260})
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-full.png'))

    tg = cells_in(pg)
    c = tg[len(tg) // 2]
    pg.mouse.click(c['x'], c['y'])
    pg.wait_for_timeout(400)
    pg.mouse.click(c['x'], c['y'])
    pg.wait_for_timeout(1800)
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-detail.png'))
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-detail-zoom.png'),
                  clip={'x': 1100, 'y': 60, 'width': 500, 'height': 900})
    # 演唱记录区（纸面卡下半）
    pg.evaluate("""() => { const s = document.querySelector('.mu-detail-scroll');
                          if (s) s.scrollTop = s.scrollHeight; }""")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-detail-records.png'),
                  clip={'x': 1100, 'y': 60, 'width': 500, 'height': 900})
    # 分类激活态
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(600)
    pg.click('.mu-cat[data-cat="ja"]')
    pg.wait_for_timeout(2600)
    pg.screenshot(path=os.path.join(OUT, 'v5-museum-cats.png'),
                  clip={'x': 0, 'y': 780, 'width': 1600, 'height': 220})
    ctx.close()

    # ── 移动端 ──
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    mp.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    mp.wait_for_selector('.museum.is-ready', timeout=60000)
    mp.wait_for_timeout(3500)
    mp.screenshot(path=os.path.join(OUT, 'v5-museum-m.png'))
    mt = cells_in(mp, 30, 70)
    c = mt[len(mt) // 2]
    mp.touchscreen.tap(c['x'], c['y'])
    mp.wait_for_timeout(1600)
    # 软件渲染只有 7fps：选中会把墙带着滚，第一次 tap 的坐标到第二次已经失效。
    # 等墙停稳后重新取这张的屏幕坐标再点，否则点空。
    pos = mp.evaluate("""(i) => { const s = window.__museum.debug().screen
                                .filter(c => c && c.idx === i)[0];
                          return s ? [s.x, s.y] : null; }""", c['idx'])
    if pos:
        mp.touchscreen.tap(pos[0], pos[1])
    mp.wait_for_timeout(2200)
    mp.screenshot(path=os.path.join(OUT, 'v5-museum-m-detail.png'))
    mctx.close()
    b.close()

print('截图完成 →', OUT)
