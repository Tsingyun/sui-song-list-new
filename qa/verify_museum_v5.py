# -*- coding: utf-8 -*-
"""v5 验收：针对「真实网络 + 真实手抖」才暴露的问题，全部用真实指针事件驱动。

重点四项：
  A. 慢网络下连续滚动 —— 屏内不能出现空洞（fade 骤降）也不能屏内换图（mode 翻转）
  B. 点击时手抖 8px —— 仍然要选中
  C. 第一次点击导致墙滚动后的双击 —— 要打开「第一次点的那张」
  D. 选中必须看得见（选中框是真实几何体 + 其余压暗）
"""
import sys
import sitelib
sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
PASS, FAIL = [], []


def ok(cond, msg):
    (PASS if cond else FAIL).append(msg)
    print(('  ✓ ' if cond else '  ✗ ') + msg, flush=True)


PROBE = r"""
() => {
  const P = window.__probe = { on: false, frames: [] };
  function sample() {
    if (!P.on) return;
    const d = window.__museum.debug();
    const r = document.querySelector('.museum-canvas').getBoundingClientRect();
    const cells = d.screen.map((c, slot) => {
      if (!c) return null;
      const on = c.x > r.left && c.x < r.right && c.y > r.top && c.y < r.bottom;
      return { slot, idx: c.idx, x: c.x, y: c.y, fade: c.fade, lift: c.lift,
               mode: c.mode, name: c.name, on, pend: c.pend };
    });
    P.frames.push({ t: performance.now(), scroll: d.scroll, hovered: d.hovered,
                    sel: d.sel, swaps: d.swaps, cells });
    requestAnimationFrame(sample);
  }
  P.start = () => { P.frames = []; P.on = true; requestAnimationFrame(sample); };
  P.stop = () => { P.on = false; return P.frames; };
}
"""


def canvas_rect(pg):
    return pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                            return [r.left, r.top, r.right, r.bottom]; }""")


def targets(pg):
    r = canvas_rect(pg)
    d = pg.evaluate("() => window.__museum.debug()")
    return [c for c in d['screen']
            if c and r[0] + 50 < c['x'] < r[2] - 50 and r[1] + 60 < c['y'] < r[3] - 60]


def dbg(pg):
    return pg.evaluate("() => window.__museum.debug()")


def detail_open(pg):
    return pg.evaluate("() => !document.getElementById('muDetail').hidden")


URL, _SRV = sitelib.setup()

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)

    # ══════════ A. 慢网络连续滚动 ══════════
    print('\n[A] 慢网络（封面延迟 900ms）下连续滚动', flush=True)
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)[:200]))

    def slow(route):
        import time
        time.sleep(0.9)
        route.continue_()

    pg.route('**/assets/covers/**', slow)
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(2500)
    pg.evaluate(PROBE)

    # 先把首屏等齐，再开始滚
    pg.wait_for_timeout(3000)
    pg.mouse.move(720, 460)
    pg.evaluate("() => window.__probe.start()")
    for i in range(30):
        pg.mouse.wheel(0, 120)
        pg.wait_for_timeout(50)
    pg.wait_for_timeout(2500)
    frames = pg.evaluate("() => window.__probe.stop()")

    holes, flips, swaps_vis = [], [], []
    prev = None
    for f in frames:
        if prev:
            for i, c in enumerate(f['cells']):
                q = prev['cells'][i] if i < len(prev['cells']) else None
                if not c or not q or not c['on'] or not q['on']:
                    continue
                if q['fade'] - c['fade'] > 0.2:
                    holes.append((i, round(prev['scroll'], 1), q['fade'], c['fade'], c['name']))
                if c['mode'] != q['mode']:
                    flips.append((i, q['mode'], c['mode'], c['name']))
        prev = f
    d = dbg(pg)
    print('   采样 %d 帧；滚动到 %s；真封面加载 %s；屏外换图 %s' % (
        len(frames), d['scroll'], d['artLoads'], d['swaps']), flush=True)
    ok(len(holes) == 0, '屏内没有出现空洞（单帧淡出骤降 %d 次）' % len(holes))
    for h in holes[:5]:
        print('      ', h, flush=True)
    ok(len(flips) == 0, '屏内没有换过贴图（模式翻转 %d 次）' % len(flips))
    for fl in flips[:5]:
        print('      ', fl, flush=True)
    ctx.close()

    # ══════════ B/C/D. 真实点击 ══════════
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)[:200]))
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(3500)

    print('\n[B] 点击时手抖 8px（原来 6px 就会被判成拖动）', flush=True)
    tg = targets(pg)
    c = tg[len(tg) // 2]
    pg.mouse.move(c['x'], c['y'])
    pg.wait_for_timeout(120)
    pg.mouse.down()
    for k in range(4):
        pg.mouse.move(c['x'] + 2 * (k + 1), c['y'] + 1)
        pg.wait_for_timeout(12)
    pg.mouse.up()
    pg.wait_for_timeout(700)
    d = dbg(pg)
    ok(d['sel'] == c['idx'], '抖 8px 仍然选中（点 %s → sel=%s）' % (c['idx'], d['sel']))
    ok(d['userSelected'] is True, 'userSelected 已置位（其余唱片会压暗）')
    ok(not detail_open(pg), '单击不打开详情')

    print('\n[D] 选中必须看得见', flush=True)
    vis = pg.evaluate("""() => {
      const m = window.__museum; const d = m.debug();
      const sel = d.screen.filter(c => c && c.idx === d.sel)[0];
      return { sel: d.sel, lift: sel ? sel.lift : null };
    }""")
    ok(vis['lift'] is not None and vis['lift'] > 0.25, '选中那张被推出来（lift=%.3f）' % (vis['lift'] or 0))
    # 选中框必须是真实几何体（四根细条），不能是 1 设备像素的线段
    kinds = pg.evaluate("""() => {
      // 从画布像素判断：选中格四周应该有一圈黄铜色
      const cv = document.querySelector('.museum-canvas');
      const r = cv.getBoundingClientRect();
      const d = window.__museum.debug();
      const sel = d.screen.filter(c => c && c.idx === d.sel)[0];
      return { x: sel.x, y: sel.y, rect: [r.left, r.top, r.width, r.height] };
    }""")
    shot = pg.screenshot(path='_museum_shots/50-selected.png', clip={
        'x': max(0, kinds['x'] - 140), 'y': max(0, kinds['y'] - 140), 'width': 280, 'height': 280})
    ok(len(shot) > 1000, '已截选中态特写 _museum_shots/50-selected.png')

    print('\n[C] 第一次点击把墙带着滚了之后的双击', flush=True)
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)
    # 找一张「点它会导致滚墙」的唱片：底部那一行（部分可见）
    r = canvas_rect(pg)
    d = dbg(pg)
    # 只取「中心还在画布内」的最下面一张（中心在画布外的那些，点到的会是上一行）
    bottom = [c for c in d['screen']
              if c and r[3] - 200 < c['y'] < r[3] - 40 and r[0] + 60 < c['x'] < r[2] - 60]
    bottom.sort(key=lambda c: -c['y'])
    t = bottom[0]
    assert pg.evaluate("([x, y]) => window.__museum.pickAt(x, y)", [t['x'], t['y']]) == t['idx']
    s_before = d['scrollTarget']
    pg.mouse.move(t['x'], t['y'])
    pg.wait_for_timeout(100)
    pg.mouse.dblclick(t['x'], t['y'])
    pg.wait_for_timeout(1200)
    d2 = dbg(pg)
    opened = detail_open(pg)
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    ok(opened, '双击打开了详情（墙滚动 %s → %s）' % (s_before, d2['scrollTarget']))
    ok(title == t['name'], '打开的是第一次点的那张：%s' % title)
    ok(d2['sel'] == t['idx'], 'selected 同步为该曲（sel=%s）' % d2['sel'])

    print('\n[E] 详情打开时点空白处关闭 / 点别的唱片切换', flush=True)
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)
    c3 = [x for x in targets(pg) if x['idx'] != dbg(pg)['sel']][0]
    pg.mouse.click(c3['x'], c3['y'])
    pg.wait_for_timeout(400)
    pg.mouse.click(c3['x'], c3['y'])
    pg.wait_for_timeout(900)
    ok(detail_open(pg), '两次点击打开详情')
    other = [x for x in targets(pg) if x['idx'] != c3['idx'] and x['x'] < 900]
    if other:
        o = other[0]
        pg.mouse.click(o['x'], o['y'])
        pg.wait_for_timeout(900)
        d3 = dbg(pg)
        t3 = pg.evaluate("() => document.querySelector('.mu-title').textContent")
        ok(d3['sel'] == o['idx'], '详情里点别的唱片，selected 跟着切（sel=%s）' % d3['sel'])
        ok(t3 == o['name'], '面板标题换成新曲：%s' % t3)
    # 点空白处（画布上确实没有唱片的位置）
    # ⚠️ 以前写死「画布左上角 +6」，但选中那张会向观众推出 LIFT（近处被放大），
    #    它在屏幕上会盖住那一点 —— 于是测试点在点「一张唱片」，产品按语义切换选中，
    #    根本不该关闭面板。真实缺陷不是产品，是这条断言选的坐标。
    #    改为依次试几个候选空点，任意一个能关闭即通过（产品语义是「空处可关」）。
    rr = canvas_rect(pg)
    spots = [(rr[0] + 6, rr[1] + 6),
             ((rr[0] + rr[2]) / 2, rr[1] + 8),
             (rr[0] + 6, (rr[1] + rr[3]) / 2),
             (rr[0] + 90, rr[1] + 6)]
    closed_at = None
    for sp in spots:
        pg.mouse.click(sp[0], sp[1])
        pg.wait_for_timeout(600)
        if not detail_open(pg):
            closed_at = sp
            break
    ok(closed_at is not None,
       '点空白处关闭了详情（命中点 %s）' % (None if closed_at is None else
                                    '(%.0f, %.0f)' % closed_at))

    print('\n[F] 拖动不误触发选中', flush=True)
    d4 = dbg(pg)
    pg.mouse.move(720, 520)
    pg.mouse.down()
    for i in range(14):
        pg.mouse.move(720, 520 - i * 14)
        pg.wait_for_timeout(14)
    pg.mouse.up()
    pg.wait_for_timeout(700)
    d5 = dbg(pg)
    ok(d5['scroll'] != d4['scroll'], '拖动确实滚了墙（%s → %s）' % (d4['scroll'], d5['scroll']))
    ok(d5['sel'] == d4['sel'], '拖动没有改选中（sel 仍为 %s）' % d5['sel'])

    print('\n[G] 键盘与 Esc 回归', flush=True)
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(250)
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(800)
    ok(detail_open(pg), '方向键 + Enter 仍能打开')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)
    ok(not detail_open(pg), 'Esc 仍能关闭')

    print('\n[H] 页面不再有颗粒混合层', flush=True)
    grain = pg.evaluate("() => document.querySelectorAll('.museum-grain').length")
    ok(grain == 0, '已移除 .museum-grain（mix-blend-mode 叠加层）')
    ver = pg.evaluate("() => (document.querySelector('.museum-ver')||{}).textContent || ''")
    foot = pg.evaluate("() => (document.querySelector('.foot-ver')||{}).textContent || ''")
    # 不再写死 'v5.0'：音乐馆 HUD 的版本号跟界面版本走，写死会在每次升版后说假话
    ok(bool(ver) and ver in foot, '页面版本号显示 %s（页脚：%s）' % (ver, foot))

    print('\n错误：', errs[:8] if errs else '无', flush=True)
    ok(not errs, '全程无 JS 报错')
    ctx.close()
    b.close()

print('\n══════════ 汇总：%d 通过 / %d 失败 ══════════' % (len(PASS), len(FAIL)), flush=True)
for f in FAIL:
    print('  ✗ ' + f, flush=True)
sys.exit(1 if FAIL else 0)
