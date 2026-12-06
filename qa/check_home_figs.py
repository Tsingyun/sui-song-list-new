# -*- coding: utf-8 -*-
"""首页「01 数字」五张卡的滚轮分页验收。

这块的风险全在「时序」上，不看数据看不出来：
  · 一格滚轮是不是只走一张卡（还是一格就掠过两三张）；
  · 连滚五下是不是仍只换一张（缓冲期有没有真的挡住）；
  · 最后一张停稳后能不能把滚轮还给浏览器（不能变成永远滚不出去）；
  · 第一张再往上能不能**连续**退回去（不能变成卡在第一章 —— 只滚一格验证不出来，
    真 bug 是「第一格放行了、第二格又被拽回第一张」，用户表现就是怎么滚都上不去）；
  · 首页顶部往上一滚会不会被反着拽进卡片区（旧实现 y 0 → 2562）；
  · 进卡片区的那一下是补位动画还是瞬移（瞬移读作「抽一下」）；
  · 从下往上回来时落在第几张（落错就会「一进来就跳一张」）；
  · 起始屏那一格滚轮是不是**一次**就把整段过场播完（舞台段 1502px，原生
    滚要 26 格；中途被下一格重启会读作「卡一下又加速」）。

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
      const hs = document.getElementById('homeStage');
      const n0 = cards[0] && cards[0].querySelector('[data-count]');
      return {
        cur, pinned, pins,
        tops: tops.map(t => Math.round(t * 10) / 10),
        y: Math.round(scrollY), vh: innerHeight,
        p: hs ? (hs.style.getPropertyValue('--p') || '') : '',
        counted: n0 ? (n0.dataset.counted || '') : '',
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
    # ⚠️ 这里必须**同步派发**：一次 pg.mouse.wheel 是一次 CDP 往返，机器一忙
    # 「五下」就能拉成 1000ms+，本来就该换两张，断言会无故失败（实测 1 → 3）。
    # 同一 tick 里派五个 cancelable 的 wheel，测的才是「缓冲期有没有挡住连滚」。
    prev = g['cur']
    pg.evaluate("""() => {
      for (let i = 0; i < 5; i++) {
        window.dispatchEvent(new WheelEvent('wheel', {
          deltaY: 120, deltaMode: 0, bubbles: true, cancelable: true }));
      }
    }""")
    pg.wait_for_timeout(950)
    g = geo(pg)
    R.ok(g and g['cur'] == prev + 1,
         '连滚五下仍只翻一张（%d → %s）' % (prev, g and g['cur']))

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

    # 连续向上四格：每一格都必须真的往上走。只滚一格是验不出问题的 ——
    # 第一格确实会放行（原生滚 120px），但**第二格**会被 `y - ad <= tEnd` 那条
    # 判据重新接管、把页面拽回第一张，于是 y 在 t0-120 和 t0 之间来回弹，
    # 用户读作「想往上回到首页起始页，怎么都上不去」。
    ys = [y0]
    for _ in range(4):
        wheel(pg2, -120)
        pg2.wait_for_timeout(260)
        ys.append(geo(pg2)['y'])
    R.ok(all(ys[i + 1] < ys[i] for i in range(len(ys) - 1)),
         '第一张再往上能连续退出卡片区', 'y 轨迹 %s' % ys)
    R.ok(ys[-1] <= y0 - 400, '四格滚轮共退出 %d px' % (y0 - ys[-1]))
    f2 = figs(pg2) or {}
    R.ok(f2.get('engaged') is False and f2.get('releaseUp') is True,
         '退出后停在「向上放行」状态，不再抢回滚轮',
         'engaged=%s releaseUp=%s' % (f2.get('engaged'), f2.get('releaseUp')))

    # ══ B2 首页顶部向上滚：不能反过来把页面拽进卡片区 ══════════════
    # 旧判据「向上 = y - ad <= tEnd」在卡片区**上方**同样成立，
    # 于是停在首页立绘那屏往上一滚，y 直接 0 → 2562（实测），
    # 读作「首页怎么都滚不上去」。
    top = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(top, URL + '#/')
    top.wait_for_timeout(1000)
    top.mouse.wheel(0, -140)
    top.wait_for_timeout(420)
    y_top = geo(top)['y']
    R.ok(y_top == 0, '首页顶部向上滚保持不动（y=%d）' % y_top)
    R.ok((figs(top) or {}).get('engaged') is False, '首页顶部向上滚不进接管状态')

    # ══ B3 卡片区下方继续往下：不能被吸回最后一张 ═══════════════════
    below = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(below, URL + '#/')
    below.wait_for_timeout(1000)
    t_b = figs(below)['targets']
    below.evaluate("(v) => window.scrollTo({ top: v, behavior: 'instant' })", t_b[-1] + 300)
    below.wait_for_timeout(420)
    y_b = geo(below)['y']
    below.mouse.wheel(0, 200)
    below.wait_for_timeout(520)
    y_b2 = geo(below)['y']
    R.ok(y_b2 > y_b + 100, '卡片区下方继续向下滚不被吸回（%+d px）' % (y_b2 - y_b))

    # ══ B4 进入卡片区的补位是动画，不是瞬移 ════════════════════════
    anim = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(anim, URL + '#/')
    anim.wait_for_timeout(1000)
    t_a = figs(anim)['targets']
    anim.evaluate("(v) => window.scrollTo({ top: v, behavior: 'instant' })", t_a[0] - 130)
    anim.wait_for_timeout(420)
    y_from = geo(anim)['y']
    # 别用「等 70ms 再取一个 y」：一次 evaluate 往返在负载下就能吃掉 100ms+，
    # 采样点飘到动画末尾，测出来永远像瞬移。改成逐帧记录 scrollY，数**中间帧**——
    # 瞬移只有一跳，补位动画至少留下几帧中间值。与机器快慢无关。
    # 逐帧记 scroll 事件（时间戳 + 位置）：瞬移只会有一次位置变化、时间跨度≈0；
    # 动画则是一串中间位置、跨度≈动画时长。多开页面时 rAF 会被节流，
    # 但 scroll 事件照样按「位置真的变了」触发，比 rAF 采样稳。
    anim.evaluate("""() => {
      window.__figSeen = [];
      window.addEventListener('scroll', function () {
        window.__figSeen.push([Math.round(performance.now()), Math.round(scrollY)]);
      }, { passive: true });
    }""")
    anim.mouse.wheel(0, 200)
    anim.wait_for_timeout(600)
    seen = anim.evaluate('() => window.__figSeen')
    ys = [p[1] for p in seen]
    span = (seen[-1][0] - seen[0][0]) if len(seen) > 1 else 0
    mids = [v for v in ys if y_from < v < t_a[0]]
    R.ok(span >= 100, '补位是一段动画（位置变化跨 %d ms）' % span, str(seen[:6]))
    R.ok(len(mids) >= 2, '补位途中经过中间位置（%d 个）' % len(mids), str(ys[:8]))
    y_end = geo(anim)['y']
    R.ok(abs(y_end - t_a[0]) <= 2, '补位终点=第一张卡（%d vs %d）' % (y_end, t_a[0]))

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
    delta, tries = 0, 0
    while tries < 3:
        tries += 1
        y_a = red.evaluate('() => Math.round(scrollY)')   # 每次重试都要重置基准，
        red.mouse.wheel(0, 600)                           # 否则两格都滚进去会累加成
        red.wait_for_timeout(500)                         # +1200，反而判成失败
        delta = red.evaluate('() => Math.round(scrollY)') - y_a
        if abs(delta - 600) < 160:
            break
    R.ok(abs(delta - 600) < 160, '减弱动效下滚轮仍是原生位移',
         '第 %d 次：%+d px' % (tries, delta))

    # ══ G 起始屏 → 01 数字：一格滚轮播完整段过场 ═══════════════════
    # 舞台段自带 1502px 的 --p 推进跨度，加上滑出到第一张卡还有 1063px，
    # 原生滚要 26 格。要求：**一次**滚轮 → 整段过场自己播完 → 直接落到第一张卡；
    # 期间触控板惯性连发的 wheel 一个都不许穿透（否则会多翻一张 / 把动画重启）。
    intro = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    ierr = []
    intro.on('console', lambda m: ierr.append(m.text) if m.type == 'error' else None)
    sitelib.goto(intro, URL + '#/')
    intro.wait_for_timeout(1400)

    ti = figs(intro)['targets']
    y_top0 = geo(intro)['y']
    R.ok(y_top0 == 0 and ti[0] > 2000,
         '起点在首页顶端、第一张卡在 2000px 之外（t0=%d）' % ti[0])

    # 逐帧记 scroll 事件（时间戳 + 位置 + --p），注入在前、滚轮在后
    intro.evaluate("""() => {
      window.__it = [];
      window.addEventListener('scroll', function () {
        const h = document.getElementById('homeStage');
        window.__it.push([Math.round(performance.now()), Math.round(scrollY),
                          h ? (h.style.getPropertyValue('--p') || '-') : '-']);
      }, { passive: true });
    }""")
    intro.mouse.wheel(0, 100)
    intro.wait_for_timeout(260)
    early = figs(intro)
    y_early = geo(intro)['y']
    R.ok(early and early['intro'] is True, '一格滚轮就启动过场（intro=True）')
    R.ok(y_early > 60, '过场 260ms 内画面已经在推进（y=%d）' % y_early)

    # 中途连发五格（模拟触控板惯性）：必须被一口吞掉，不能重启也不能多翻
    intro.evaluate("""() => {
      for (let i = 0; i < 5; i++) {
        window.dispatchEvent(new WheelEvent('wheel',
          { deltaY: 120, deltaMode: 0, bubbles: true, cancelable: true }));
      }
    }""")
    intro.wait_for_function(
        "() => { const f = window.__homeFigs; return f && f.get().intro === false; }",
        timeout=4000)
    intro.wait_for_timeout(240)

    gi = geo(intro)
    fi = figs(intro)
    R.ok(abs(gi['y'] - ti[0]) <= 2, '过场落点正好是第一张卡（%d vs %d）' % (gi['y'], ti[0]))
    R.ok(gi['cur'] == 0, '落点停读第一张（cur=%s）' % gi['cur'])
    R.ok(fi and fi['engaged'] is True and fi['idx'] == 0,
         '过场结束即接管第一张（engaged/idx）',
         'engaged=%s idx=%s' % (fi and fi['engaged'], fi and fi['idx']))
    R.ok(gi['p'] and float(gi['p']) >= 0.999,
         '舞台推进完整播到 p=1（%s）' % gi['p'])
    R.ok(gi['counted'] == '1', '第一张的数字过场后开始滚（counted=%r）' % gi['counted'])

    tr = intro.evaluate('() => window.__it')
    ys = [v[1] for v in tr]
    span = (tr[-1][0] - tr[0][0]) if len(tr) > 1 else 0
    R.ok(len(tr) >= 8, '过场留下连续滚动帧（%d 帧）' % len(tr), str(tr[:5]))
    R.ok(span >= 800, '过场是一整段动画（位置变化跨 %d ms）' % span)
    R.ok(all(ys[i + 1] >= ys[i] for i in range(len(ys) - 1)),
         '过场全程单向前进、没有回头/重启', str(ys[:10]))
    R.ok(ierr == [], '过场期间控制台零报错', str(ierr[:2]))

    # 过场结束后仍能正常翻第二张（缓冲期没把人锁死）
    intro.wait_for_timeout(820)
    intro.mouse.wheel(0, 120)
    intro.wait_for_timeout(950)
    g = geo(intro)
    R.ok(g and g['cur'] == 1, '过场之后一格仍只翻一张（cur=%s）' % (g and g['cur']))

    # 从舞台段中段（不是顶端）滚一格，同样一口气播完 —— 中途停下也不该卡在半路
    mid = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(mid, URL + '#/')
    mid.wait_for_timeout(1400)
    t_m = figs(mid)['targets']
    mid.evaluate("() => window.scrollTo({ top: 900, behavior: 'instant' })")
    mid.wait_for_timeout(400)
    mid.mouse.wheel(0, 100)
    mid.wait_for_function(
        "() => { const f = window.__homeFigs; return f && f.get().intro === false"
        " && f.get().engaged === true; }", timeout=4000)
    mid.wait_for_timeout(200)
    gm = geo(mid)
    R.ok(abs(gm['y'] - t_m[0]) <= 2, '从舞台中段滚一格也落到第一张卡（%d vs %d）'
         % (gm['y'], t_m[0]))
    R.ok(float(gm['p'] or 0) >= 0.999, '中段出发同样把推进播到 p=1（%s）' % gm['p'])

    b.close()

sys.exit(0 if R.summary() else 1)
