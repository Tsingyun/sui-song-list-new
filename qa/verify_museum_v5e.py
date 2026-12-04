# -*- coding: utf-8 -*-
"""v5e 验收：
  A. 详情打开时点旁边的专辑 → 面板和三维唱片必须一起切（上一版漏的就是这个）
  B. pointer 事件全被吞掉时，只靠 click 也要能选中 / 打开
  C. requestAnimationFrame 被暂停（Edge 效率模式）时，点击仍然立刻有反馈、动画不卡死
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


def dbg(pg):
    return pg.evaluate("() => window.__museum.debug()")


def rect(pg):
    return pg.evaluate("""() => { const r = document.querySelector('.museum-canvas').getBoundingClientRect();
                          return [r.left, r.top, r.right, r.bottom]; }""")


def inside(pg, exclude=None):
    r = rect(pg)
    d = dbg(pg)
    out = [c for c in d['screen']
           if c and r[0] + 60 < c['x'] < r[2] - 60 and r[1] + 50 < c['y'] < r[3] - 50
           and (exclude is None or c['idx'] != exclude)]
    return out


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

    # ══════════ A. 详情里点旁边专辑 ══════════
    print('\n[A] 详情打开时点旁边的专辑', flush=True)
    tg = inside(pg)
    a = tg[len(tg) // 2]
    pg.mouse.click(a['x'], a['y'])
    pg.wait_for_timeout(350)
    pg.mouse.click(a['x'], a['y'])
    pg.wait_for_timeout(1100)
    ok(pg.evaluate("() => !document.getElementById('muDetail').hidden"), '先打开详情')
    d0 = dbg(pg)
    print('   打开的是 idx=%s《%s》 sel=%s' % (a['idx'], a['name'], d0['sel']), flush=True)

    # 详情面板盖住右侧，只挑面板左边（x < 1000）的唱片
    others = [c for c in inside(pg, exclude=a['idx']) if c['x'] < 1000]
    others.sort(key=lambda c: abs(c['x'] - a['x']) + abs(c['y'] - a['y']))
    t = others[0]
    pg.mouse.click(t['x'], t['y'])
    pg.wait_for_timeout(1400)
    d1 = dbg(pg)
    title = pg.evaluate("() => document.querySelector('.mu-title').textContent")
    print('   点旁边 idx=%s《%s》→ 面板标题=%s  三维 sel=%s' % (t['idx'], t['name'], title, d1['sel']), flush=True)
    ok(title == t['name'], '右侧面板切到了《%s》' % title)
    ok(d1['sel'] == t['idx'], '三维选中也跟着切（sel=%s）' % d1['sel'])
    selcells = [c for c in d1['screen'] if c and c['idx'] == d1['sel']]
    ok(bool(selcells), '被选中的那张在画面里')
    if selcells:
        ok(selcells[0]['lift'] > 0.25, '被选中的那张确实被推出来（lift=%.3f）' % selcells[0]['lift'])
    # 镜头是否真的对准了新唱片：它应该在画面左半边（详情面板在右）
    if selcells:
        r = rect(pg)
        cx = (r[0] + r[2]) / 2
        ok(selcells[0]['x'] < cx + 260, '镜头已移到新唱片（x=%d，画面中线=%d）' % (selcells[0]['x'], cx))

    pg.keyboard.press('Escape')
    # 软件渲染只有 7fps，相机从详情缩放回位要好几秒；等它彻底停稳再取坐标
    pg.wait_for_timeout(4000)

    # ══════════ B. pointer 事件全被吞掉 ══════════
    print('\n[B] pointerdown/up/move 全部不派发，只来 click', flush=True)
    pg.evaluate("""() => {
      const cv = document.querySelector('.museum-canvas');
      window.__swallow = ['pointerdown','pointerup','pointermove','pointercancel'].map(t => {
        const h = e => { e.stopImmediatePropagation(); e.preventDefault(); };
        cv.addEventListener(t, h, true);
        return [t, h];
      });
    }""")
    tg = inside(pg)
    t = tg[len(tg) // 3]
    d_before = dbg(pg)
    hit = pg.evaluate("([x, y]) => window.__museum.pickAt(x, y)", [t['x'], t['y']])
    ok(hit == t['idx'], '取点时该位置确实能点中（pickAt=%s）' % hit)
    pg.evaluate("""([x, y]) => {
      const cv = document.querySelector('.museum-canvas');
      cv.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 }));
    }""", [t['x'], t['y']])
    pg.wait_for_timeout(700)
    d_after = dbg(pg)
    ok(d_after['sel'] == t['idx'], '只靠 click 也能选中（点 %s → sel=%s）' % (t['idx'], d_after['sel']))
    pg.evaluate("""([x, y]) => {
      const cv = document.querySelector('.museum-canvas');
      cv.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 }));
    }""", [t['x'], t['y']])
    pg.wait_for_timeout(900)
    ok(pg.evaluate("() => !document.getElementById('muDetail').hidden"), '只靠 click 也能打开详情')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)
    pg.evaluate("""() => { window.__swallow.forEach(([t, h]) =>
        document.querySelector('.museum-canvas').removeEventListener(t, h, true)); }""")

    # ══════════ C. rAF 被暂停 ══════════
    print('\n[C] requestAnimationFrame 被完全暂停（模拟 Edge 效率模式）', flush=True)
    pg.evaluate("""() => {
      window.__rafOrig = window.requestAnimationFrame;
      window.requestAnimationFrame = function () { return 0; };   // 再也不派发任何一帧
    }""")
    tg = inside(pg)
    t = tg[len(tg) // 2]
    d0 = dbg(pg)
    pg.mouse.click(t['x'], t['y'])
    pg.wait_for_timeout(60)
    d1 = dbg(pg)
    ok(d1['sel'] == t['idx'], 'rAF 死掉时点击仍然立刻选中（sel=%s）' % d1['sel'])
    ok(d1['renders'] > d0['renders'], 'rAF 死掉时也立刻重绘了（renders %s → %s）' % (d0['renders'], d1['renders']))
    # 看门狗：选中动画（抬起）应该靠 setInterval 补帧继续走完
    pg.wait_for_timeout(1200)
    d2 = dbg(pg)
    sel = [c for c in d2['screen'] if c and c['idx'] == d2['sel']]
    ok(bool(sel) and sel[0]['lift'] > 0.25,
       'rAF 死掉时抬起动画仍然走完（lift=%.3f）' % (sel[0]['lift'] if sel else -1))
    ok(d2['renders'] > d1['renders'], '看门狗在补帧（renders %s → %s）' % (d1['renders'], d2['renders']))
    pg.evaluate("() => { window.requestAnimationFrame = window.__rafOrig; }")
    pg.wait_for_timeout(2500)

    print('\n错误：', errs[:6] if errs else '无', flush=True)
    ok(not errs, '全程无 JS 报错')
    b.close()

print('\n══ %d 通过 / %d 失败 ══' % (len(PASS), len(FAIL)), flush=True)
for f in FAIL:
    print('  ✗ ' + f, flush=True)
sys.exit(1 if FAIL else 0)
