# -*- coding: utf-8 -*-
"""边缘半露唱片：点它会滚墙，随后的双击必须仍然打开「第一次点的那张」。+ 最终截图。"""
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
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(3500)

    def rect():
        return pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                              return [r.left, r.top, r.right, r.bottom]; }""")

    r = rect()
    d = pg.evaluate("() => window.__museum.debug()")
    # 半露：中心在画布内，但离底边不到 30px（唱片下半截被裁掉）
    half = [c for c in d['screen']
            if c and r[0] + 60 < c['x'] < r[2] - 60 and r[3] - 30 <= c['y'] <= r[3] + 20]
    print('半露唱片 %d 张；画布底=%d' % (len(half), r[3]), flush=True)
    if not half:
        # 退一步：取最靠下的那张
        cand = [c for c in d['screen'] if c and r[0] + 60 < c['x'] < r[2] - 60 and c['y'] < r[3] + 20]
        cand.sort(key=lambda c: -c['y'])
        half = cand[:1]
    t = half[0]
    s0 = d['scrollTarget']
    # 唱片中心可能在画布底边之下（只有上半截露出来）→ 点它**露在画布里**的那部分
    cy = min(t['y'], r[3] - 45)
    print('目标 idx=%s《%s》@(%d,%d) → 实点 (%d,%d)  scrollTarget=%s' % (
        t['idx'], t['name'], t['x'], t['y'], t['x'], cy, s0), flush=True)
    hit = pg.evaluate("([x, y]) => window.__museum.pickAt(x, y)", [t['x'], cy])
    ok(hit == t['idx'], '可见部分能点中（pickAt=%s）' % hit)

    pg.mouse.move(t['x'], cy)
    pg.wait_for_timeout(120)
    pg.mouse.dblclick(t['x'], cy)
    pg.wait_for_timeout(1400)
    d2 = pg.evaluate("() => window.__museum.debug()")
    opened = pg.evaluate("() => !document.getElementById('muDetail').hidden")
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    print('结果：detail=%s title=%s sel=%s scroll %s → %s' % (
        opened, title, d2['sel'], s0, d2['scrollTarget']), flush=True)
    ok(opened, '半露唱片双击打开了详情')
    ok(title == t['name'], '打开的是第一次点的那张《%s》' % title)
    ok(d2['sel'] == t['idx'], 'selected 同步（sel=%s）' % d2['sel'])

    pg.keyboard.press('Escape')
    pg.wait_for_timeout(600)
    pg.screenshot(path='_museum_shots/51-final-browse.png')
    ok(True, '已截 _museum_shots/51-final-browse.png')

    # 选中态整页
    d3 = pg.evaluate("() => window.__museum.debug()")
    r = rect()
    ins = [c for c in d3['screen'] if c and r[0] + 80 < c['x'] < r[2] - 80 and r[1] + 80 < c['y'] < r[3] - 80]
    ins.sort(key=lambda c: c['idx'])
    t2 = ins[len(ins) // 2]
    pg.mouse.click(t2['x'], t2['y'])
    pg.wait_for_timeout(900)
    pg.screenshot(path='_museum_shots/52-final-selected.png')
    ok(True, '已截 _museum_shots/52-final-selected.png')
    pg.mouse.click(t2['x'], t2['y'])
    pg.wait_for_timeout(1100)
    pg.screenshot(path='_museum_shots/53-final-detail.png')
    ok(True, '已截 _museum_shots/53-final-detail.png')
    ctx.close()

    # 移动端
    m = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True,
                      device_scale_factor=2)
    mp = m.new_page()
    mp.on('pageerror', lambda e: errs.append('MOBILE ' + str(e)[:200]))
    mp.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    mp.wait_for_selector('.museum.is-ready', timeout=60000)
    mp.wait_for_timeout(3500)
    mp.screenshot(path='_museum_shots/54-final-mobile.png')
    ov = mp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    ok(ov <= 0, '移动端无横向溢出（%dpx）' % ov)
    ok(not errs, '全程无 JS 报错')
    m.close()
    b.close()

print('\n══ %d 通过 / %d 失败 ══' % (len(PASS), len(FAIL)), flush=True)
for f in FAIL:
    print('  ✗ ' + f, flush=True)
sys.exit(1 if FAIL else 0)
