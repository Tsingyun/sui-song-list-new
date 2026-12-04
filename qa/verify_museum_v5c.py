# -*- coding: utf-8 -*-
"""C 项重测：第一次点击导致墙滚动后的双击，必须打开「第一次点的那张」。"""
import sys
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
PASS, FAIL = [], []


def ok(cond, msg):
    (PASS if cond else FAIL).append(msg)
    print(('  ✓ ' if cond else '  ✗ ') + msg, flush=True)


URL, _SRV = sitelib.setup()

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)[:200]))
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(3500)

    r = pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                          return [r.left, r.top, r.right, r.bottom]; }""")
    d = pg.evaluate("() => window.__museum.debug()")
    inside = [c for c in d['screen']
              if c and r[0] + 60 < c['x'] < r[2] - 60 and r[1] + 40 < c['y'] < r[3] - 40]
    inside.sort(key=lambda c: -c['y'])
    t = inside[0]
    print('目标：idx=%s《%s》@(%d,%d)  画布底=%d  滚动前 scrollTarget=%s' % (
        t['idx'], t['name'], t['x'], t['y'], r[3], d['scrollTarget']), flush=True)

    # 先点一下别处，确保目标不是当前选中
    pg.mouse.move(t['x'], t['y'])
    pg.wait_for_timeout(150)
    pg.mouse.down(); pg.wait_for_timeout(30); pg.mouse.up()
    pg.wait_for_timeout(900)
    d1 = pg.evaluate("() => window.__museum.debug()")
    print('第一击：sel=%s  scrollTarget %s → %s' % (d1['sel'], d['scrollTarget'], d1['scrollTarget']), flush=True)
    ok(d1['sel'] == t['idx'], '第一击选中了目标（sel=%s）' % d1['sel'])

    # 现在墙已经因为第一击滚过了：在**原来的屏幕位置**再点一次
    pg.mouse.down(); pg.wait_for_timeout(30); pg.mouse.up()
    pg.wait_for_timeout(1200)
    opened = pg.evaluate("() => !document.getElementById('muDetail').hidden")
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    d2 = pg.evaluate("() => window.__museum.debug()")
    print('第二击后：detail=%s  title=%s  sel=%s' % (opened, title, d2['sel']), flush=True)
    ok(opened, '第二击（间隔 >1s，落点没动）打开了详情')
    ok(title == t['name'], '打开的是第一次点的那张《%s》' % title)

    # 真·双击：全新目标，快速两下
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(600)
    d3 = pg.evaluate("() => window.__museum.debug()")
    r = pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                          return [r.left, r.top, r.right, r.bottom]; }""")
    inside = [c for c in d3['screen']
              if c and r[0] + 60 < c['x'] < r[2] - 60 and r[1] + 40 < c['y'] < r[3] - 40
              and c['idx'] != d3['sel']]
    inside.sort(key=lambda c: -c['y'])
    t2 = inside[0]
    s0 = d3['scrollTarget']
    pg.mouse.dblclick(t2['x'], t2['y'])
    pg.wait_for_timeout(1300)
    d4 = pg.evaluate("() => window.__museum.debug()")
    opened = pg.evaluate("() => !document.getElementById('muDetail').hidden")
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    print('真双击 idx=%s《%s》：detail=%s title=%s sel=%s  scroll %s→%s' % (
        t2['idx'], t2['name'], opened, title, d4['sel'], s0, d4['scrollTarget']), flush=True)
    ok(opened, '原生双击打开了详情')
    ok(title == t2['name'], '打开的是第一次点的那张《%s》' % title)

    # 手抖双击：两次按下之间各抖 9px
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(600)
    d5 = pg.evaluate("() => window.__museum.debug()")
    inside = [c for c in d5['screen']
              if c and r[0] + 60 < c['x'] < r[2] - 60 and r[1] + 40 < c['y'] < r[3] - 40
              and c['idx'] != d5['sel']]
    t3 = inside[len(inside) // 2]
    pg.mouse.move(t3['x'], t3['y'])
    pg.wait_for_timeout(120)
    for _ in range(2):
        pg.mouse.down()
        for k in range(3):
            pg.mouse.move(t3['x'] + 3 * (k + 1), t3['y'] + 1)
            pg.wait_for_timeout(10)
        pg.mouse.up()
        pg.wait_for_timeout(90)
    pg.wait_for_timeout(1200)
    opened = pg.evaluate("() => !document.getElementById('muDetail').hidden")
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    print('手抖双击 idx=%s《%s》：detail=%s title=%s' % (t3['idx'], t3['name'], opened, title), flush=True)
    ok(opened, '手抖 9px 的双击照样打开详情')
    ok(title == t3['name'], '打开的是《%s》' % title)

    print('\n错误：', errs[:6] if errs else '无', flush=True)
    ok(not errs, '全程无 JS 报错')
    b.close()

print('\n══ %d 通过 / %d 失败 ══' % (len(PASS), len(FAIL)), flush=True)
for f in FAIL:
    print('  ✗ ' + f, flush=True)
sys.exit(1 if FAIL else 0)
