# -*- coding: utf-8 -*-
"""本轮截图：详情页历史演出 / 歌曲列表行 / 多缩放等效宽度。"""
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_shots', 'round2')
os.makedirs(OUT, exist_ok=True)

SONG = '#/song/' + urllib.parse.quote('君の知らない物語')

# 浏览器缩放等效：1440 宽窗口在 125% / 150% / 200% 下，布局视口 = 1440/缩放
CASES = [
    ('d100', 1440, 900),
    ('d125', 1152, 720),
    ('d150', 960, 600),
    ('d200', 720, 480),
    ('wide', 2560, 1200),
    ('tablet', 820, 1180),
    ('mobile', 390, 844),
]

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    for tag, w, h in CASES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
        pg = ctx.new_page()
        # 歌曲详情：历史演出区域
        sitelib.goto(pg, URL + SONG)
        pg.wait_for_timeout(700)
        pg.evaluate("""() => {
          var el = document.querySelector('.date-list');
          if (el) el.scrollIntoView({block: 'center'});
        }""")
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, 'detail-%s.png' % tag))
        # 歌曲列表：首屏
        sitelib.goto(pg, URL + '#/songs')
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, 'songs-%s.png' % tag))
        ctx.close()
        print('shot', tag, w, 'x', h, flush=True)
    b.close()

if SRV:
    SRV.shutdown()
print('done ->', OUT)
