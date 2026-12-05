# -*- coding: utf-8 -*-
"""首页「01 数字」五张卡的滚轮分页验收。

这块的风险全在「时序」上，不看数据看不出来：
  · 一格滚轮是不是只走一张卡（还是一格就掠过两三张）；
  · 连滚五下是不是仍只换一张（缓冲期有没有真的挡住）；
  · 最后一张停稳后能不能把滚轮还给浏览器（不能变成永远滚不出去）；
  · 第一张再往上能不能退回去（不能变成卡在第一章）；
  · 从下往上回来时落在第几张（落错就会「一进来就跳一张」）。

断言全部基于**布局事实**：某张卡是否正好停在它的 sticky top 上（= 这一张正被读），
以及相邻两张卡之间的露出条是不是 1.6rem。不用 pager 自己的算术去验证它自己。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('首页数字卡滚轮分页')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

STEP_TXT = 1.6 * 16      # stack-card 的 --i 系数：1.6rem


def geo(pg):
    """返回当前正在被读的卡（最大的「已钉住」序号）与布局实况。"""
    return pg.evaluate("""() => {
      const sec = document.getElementById('ch-01');
      if (!sec) return null;
      const cards = [...sec.querySelectorAll('.stack-card')];
      const pins = cards.map(c => parseFloat(getComputedStyle(c).top) || 0);
      const tops = cards.map(c => c.getBoundingClientRect().top);
      const pinned = tops.map((t, i) => Math.abs(t - pins[i]) < 1.5);
      let cur = -1; pinned.forEach((p, i) => { if (p) cur = i; });
      return {
        cur, pinned, pins,
        tops: tops.map(t => Math.round(t * 10) / 10),
        y: Math.round(scrollY), vh: innerHeight,
      };
    }""")


def figs(pg):
    return pg.evaluate("""() => {
      const f = window.__homeFigs;
      return f ? f.get() : null;
    }""")


def to_section(pg):
    """把第一张卡滚到「正好钉在 sticky top 上」的位置（原生滚动，不经过 pager）。

    不用 pager 的目标值做基准：这里量的是**布局**（卡片自然位置 − 它的 sticky top），
    和 pager 内部那套算术互相独立，正好能互相校验。
    """
    pg.evaluate("""() => {
      const c = document.querySelector('#ch-01 .stack-card');
      const pin = parseFloat(getComputedStyle(c).top) || 0;
      window.scrollTo({ top: c.getBoundingClientRect().top + scrollY - pin, behavior: 'instant' });
    }""")
    pg.wait_for_timeout(450)


def wheel(pg, dy):
    pg.mouse.wheel(0, dy)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══ A 桌面：单格 / 连滚 / 边界 ══════════════════════════════════
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(1200)

    f = figs(pg)
    R.ok(f is not None, '桌面精确指针下 pager 已接管')
    R.ok(f is not None and len(f['targets']) == 5, '拿到五张卡的目标位置',
         'targets=%s' % (f['targets'] if f else '-'))

    to_section(pg)
    g = geo(pg)
    R.ok(g and g['cur'] == 0, '到达卡片区时停在第一张（cur=%s）' % (g and g['cur']))
    R.ok(g and abs(g['tops'][0] - g['pins'][0]) < 1.5, '第一张正好钉在 sticky top 上')

    # ── A1 一格滚轮 = 一张卡 ────────────────────────────────────────
    wheel(pg, 100)
    pg.wait_for_timeout(950)
    g = geo(pg)
    R.ok(g and g['cur'] == 1, '一格滚轮只翻一张（cur=%s）' % (g and g['cur']))
    R.ok(g and abs(g['tops'][1] - g['pins'][1]) < 1.5, '第二张停在它自己的 sticky top 上',
         'top=%.1f pin=%.1f' % (g['tops'][1], g['pins'][1]) if g else '')
    R.ok(g and abs((g['tops'][1] - g['tops'][0]) - STEP_TXT) < 2.5,
         '第一张的露出条正好 1.6rem', '%.1f' % (g['tops'][1] - g['tops'][0]) if g else '')
    R.ok(g and g['tops'][2] > g['pins'][2] + 100, '第三张还没上来（没跳过第二张）')

    # ── A2 缓冲期：连滚 5 下仍只换一张 ──────────────────────────────
    for _ in range(5):
        wheel(pg, 120)
        pg.wait_for_timeout(70)
    pg.wait_for_timeout(950)
    g = geo(pg)
    R.ok(g and g['cur'] == 2, '连滚五下仍只翻一张（cur=%s）' % (g and g['cur']))

    # ── A3 缓冲期过后恢复响应 ───────────────────────────────────────
    wheel(pg, 120)
    pg.wait_for_timeout(950)
    g = geo(pg)
    R.ok(g and g['cur'] == 3, '缓冲期过后还能继续翻（cur=%s）' % (g and g['cur']))

    wheel(pg, 120)
    pg.wait_for_timeout(950)
    g = geo(pg)
    R.ok(g and g['cur'] == 4, '翻到第五张（cur=%s）' % (g and g['cur']))
    R.ok(g and abs(g['tops'][4] - g['pins'][4]) < 1.5, '第五张完整停在视口里')

    # ── A4 最后一张之后交还原生滚动 ─────────────────────────────────
    y_before = geo(pg)['y']
    wheel(pg, 300)
    pg.wait_for_timeout(500)
    y_after = geo(pg)['y']
    R.ok(y_after - y_before >= 200, '最后一张之后滚轮交还浏览器（滚动 %d px）' % (y_after - y_before))
    wheel(pg, 300)
    pg.wait_for_timeout(500)
    y_more = geo(pg)['y']
    R.ok(y_more - y_after >= 200, '交还后继续正常往下滚（+%d px）' % (y_more - y_after))
    R.ok(errs == [], '桌面控制台零报错', str(errs[:2]))

    # ══ B 向上边界：第一张再往上要能退出去 ═════════════════════════
    pg2 = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg2, URL + '#/')
    pg2.wait_for_timeout(1000)
    to_section(pg2)
    wheel(pg2, 100)
    pg2.wait_for_timeout(950)
    R.ok((geo(pg2) or {}).get('cur') == 1, '（准备）先推到第二张')
    y1 = geo(pg2)['y']
    wheel(pg2, -100)
    pg2.wait_for_timeout(950)
    g = geo(pg2)
    R.ok(g and g['cur'] == 0, '往回滚一张（cur=%s）' % (g and g['cur']))
    y0 = g['y']
    wheel(pg2, -300)
    pg2.wait_for_timeout(600)
    g2 = geo(pg2)
    R.ok(g2 and g2['y'] <= y0 - 120, '第一张再往上就退出去（滚动 %d px）' % (g2['y'] - y0))

    # ══ C 从下往上进入：落在最后一张，不是第一张 ═══════════════════
    pg3 = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg3, URL + '#/')
    pg3.wait_for_timeout(1000)
    # 停在卡片区下沿之外 300px，再一格一格往上滚进来（模拟真实的「从下一章往上翻」）
    pg3.evaluate("""() => {
      const t = window.__homeFigs.get().targets;
      window.scrollTo({ top: t[t.length - 1] + 300, behavior: 'instant' });
    }""")
    pg3.wait_for_timeout(450)
    for _ in range(8):
        wheel(pg3, -140)
        pg3.wait_for_timeout(330)
        if (geo(pg3) or {}).get('cur') == 4:
            break
    pg3.wait_for_timeout(950)
    g = geo(pg3)
    R.ok(g and g['cur'] == 4, '从下方回到卡片区时落在第五张（cur=%s）' % (g and g['cur']))
    wheel(pg3, -100)
    pg3.wait_for_timeout(950)
    g = geo(pg3)
    R.ok(g and g['cur'] == 3, '从第五张继续往回翻（cur=%s）' % (g and g['cur']))

    # ══ D 弹层打开时不接管 ════════════════════════════════════════
    pg4 = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg4, URL + '#/')
    pg4.wait_for_timeout(1000)
    to_section(pg4)
    pg4.evaluate("() => document.getElementById('homeBlindbox').click()")
    pg4.wait_for_timeout(500)
    y_modal = geo(pg4)['y']
    wheel(pg4, 200)
    pg4.wait_for_timeout(500)
    g = geo(pg4)
    R.ok(g and abs(g['y'] - y_modal) < 4, '弹层打开时滚轮不翻卡（y 未变）')
    R.ok((figs(pg4) or {}).get('engaged') is False, '弹层打开时未进入接管状态')
    pg4.keyboard.press('Escape')
    pg4.wait_for_timeout(400)

    # ══ E 不接管的两类环境 ════════════════════════════════════════
    mob = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True).new_page()
    sitelib.goto(mob, URL + '#/')
    mob.wait_for_timeout(1000)
    R.ok(figs(mob) is None, '窄屏 / 触屏不接管滚轮（保持原生滚动）')

    red = b.new_context(viewport={'width': 1440, 'height': 900},
                        reduced_motion='reduce').new_page()
    sitelib.goto(red, URL + '#/')
    red.wait_for_timeout(1000)
    R.ok(figs(red) is None, '减弱动效不接管滚轮')

    # ══ F 不接管时原生滚动仍能跨过五张卡 ══════════════════════════
    to_section(red)
    red.mouse.move(720, 450)
    # 无头 Chromium 偶发吞掉紧随「瞬移滚动」之后的那一格滚轮（实测约 1/3，
    # 同一份代码对外面单独跑却是 3/3 正常）。这里重试，但每次都要真的位移才算过 ——
    # 真被接管的话重试也是 0，不会掩盖问题（「未接管」另有独立断言）。
    y_a = red.evaluate('() => Math.round(scrollY)')
    delta, tries = 0, 0
    while tries < 3:
        tries += 1
        red.mouse.wheel(0, 600)
        red.wait_for_timeout(500)
        delta = red.evaluate('() => Math.round(scrollY)') - y_a
        if abs(delta - 600) < 160:
            break
    R.ok(abs(delta - 600) < 160, '减弱动效下滚轮仍是原生位移',
         '第 %d 次：%+d px' % (tries, delta))

    b.close()

sys.exit(0 if R.summary() else 1)
