# -*- coding: utf-8 -*-
"""3D 音乐档案馆 v4 验收 —— 全部用真实鼠标 / 触摸事件驱动。

旧版验收的盲区：它用键盘（方向键 + Enter）驱动选中，从没点过一次鼠标，
所以「点击完全失效」这种致命问题能一路全绿。这次每一条都走真实事件。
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


def canvas_rect(pg):
    return pg.evaluate("""() => {
      var r = document.querySelector('.museum-canvas').getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    }""")


def targets(pg):
    """画布内、避开上下工具栏的可点唱片。"""
    r = canvas_rect(pg)
    d = pg.evaluate("() => window.__museum.debug()")
    return [c for c in d['screen']
            if c and r[0] + 60 < c['x'] < r[2] - 60 and r[1] + 90 < c['y'] < r[3] - 90]


def open_museum(pg, url):
    pg.goto(url + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(2600)


def detail_open(pg):
    return pg.evaluate("() => !document.getElementById('muDetail').hidden")


URL, _SRV = sitelib.setup()

with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)

    # ══════════ 桌面 ══════════
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)[:180]))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text[:180]) if m.type == 'error' else None)
    open_museum(pg, URL)

    print('\n[一] 导航与 DEMO 标识', flush=True)
    nav = pg.evaluate("""() => {
      const items = [...document.querySelectorAll('#siteNav a')];
      const demo = document.querySelector('#siteNav .nav-demo');
      const nr = document.getElementById('siteNav').getBoundingClientRect();
      const dr = demo ? demo.getBoundingClientRect() : null;
      const link = items[0].getBoundingClientRect();
      return {
        order: items.map(a => a.dataset.nav),
        hasDemo: !!demo, demoText: demo ? demo.textContent.trim() : '',
        demoInMuseumLink: !!(demo && demo.closest('a[data-nav="museum"]')),
        demoH: dr ? Math.round(dr.height) : 0,
        navH: Math.round(nr.height), linkH: Math.round(link.height),
        demoVisible: dr ? (dr.width > 0 && dr.height > 0) : false,
      };
    }""")
    # v6 导航按「核心 / 索引」分两组重排：核心 = 首页·歌曲·点歌·洞察·音乐馆，
    # 索引 = 常唱·语言·原唱·我的档案·关于。断言随之更新，但**意图不变**：
    # 音乐馆必须仍在「点歌」之后、且 DEMO 在音乐馆链接内。
    ok(nav['order'] == ['home', 'songs', 'requests', 'insights', 'museum',
                        'frequent', 'languages', 'artists', 'me', 'about'],
       '导航顺序：音乐馆在「点歌」之后（%s）' % ','.join(nav['order']))
    ok(nav['hasDemo'] and nav['demoText'] == 'DEMO' and nav['demoInMuseumLink'],
       '导航项内含 DEMO 标识（不是独立导航项）')
    ok(nav['demoH'] > 0 and nav['navH'] <= nav['linkH'] + 2,
       'DEMO 不撑高导航（标识高 %dpx / 导航高 %dpx）' % (nav['demoH'], nav['navH']))

    page_demo = pg.evaluate("""() => {
      const el = document.querySelector('.museum .mu-demo');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { text: el.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height),
               inBar: !!el.closest('.museum-bar') };
    }""")
    ok(page_demo and page_demo['text'] == 'DEMO' and page_demo['w'] > 0,
       '页面内有 DEMO 标识（位于标题区，宽 %spx 高 %spx）'
       % (page_demo and page_demo['w'], page_demo and page_demo['h']))

    print('\n[二] 点击（真实鼠标事件）', flush=True)
    t = targets(pg)
    ok(len(t) >= 6, '画布内有可点唱片 %d 张' % len(t))
    tgt = t[len(t) // 2]

    pg.mouse.move(tgt['x'], tgt['y'])
    pg.wait_for_timeout(400)
    cur = pg.evaluate("() => document.querySelector('.museum-canvas').style.cursor")
    hov = pg.evaluate("() => window.__museum.debug().hovered")
    ok(cur == 'pointer' and hov == tgt['idx'],
       '① 悬停命中（光标 %s，hovered=%s = 目标 %s）' % (cur, hov, tgt['idx']))

    sel0 = pg.evaluate("() => window.__museum.debug().sel")
    pg.mouse.click(tgt['x'], tgt['y'])
    pg.wait_for_timeout(450)
    sel1 = pg.evaluate("() => window.__museum.debug().sel")
    ok(sel1 == tgt['idx'], '② 单击选中（%s → %s，命中目标）' % (sel0, sel1))
    ok(not detail_open(pg), '② 单击不会误开详情')

    lift = pg.evaluate("(i) => (window.__museum.debug().screen.filter(c => c && c.idx === i)[0] || {}).lift || 0",
                       tgt['idx'])
    ok(lift > 0.05, '③ 选中态有明确视觉反馈（向前推出 %.3f）' % lift)

    pg.mouse.click(tgt['x'], tgt['y'])
    pg.wait_for_timeout(900)
    ok(detail_open(pg), '④ 再点一次（=双击）打开详情')
    title = pg.inner_text('.mu-detail .mu-title') if detail_open(pg) else '-'
    ok(title == pg.evaluate("() => window.__museum.debug().listAtSel"),
       '④ 详情内容与选中唱片一致（%s）' % title)

    # 真正的双击（两次点击间隔很短）
    pg.keyboard.press('Escape')
    pg.wait_for_function("() => document.getElementById('muDetail').hidden", timeout=6000)
    # 唱片在缓慢自转，落点会漂；双击又只有两次点击的极短窗口。
    # 固定等待 + 固定落点偶发落空（实测 1/3 概率），所以「没开就重取坐标再试一次」。
    opened = False
    for _attempt in range(2):
        t2 = targets(pg)[2]
        pg.mouse.dblclick(t2['x'], t2['y'])
        for _ in range(10):
            pg.wait_for_timeout(250)
            if detail_open(pg):
                opened = True
                break
        if opened:
            break
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(500)
    ok(opened, '⑤ 原生双击（dblclick）也能打开详情')

    print('\n[三] 详情 ↔ 唱片架', flush=True)
    pg.keyboard.press('Escape')
    pg.wait_for_function("() => document.getElementById('muDetail').hidden", timeout=6000)
    ok(not detail_open(pg), '⑥ Esc 关闭详情回到唱片架')
    canvas_count = pg.evaluate("() => document.querySelectorAll('.museum-canvas').length")
    ok(canvas_count == 1, '⑥ 关闭后仍只有 1 个画布')

    print('\n[四] 滚动与拖动', flush=True)
    s0 = pg.evaluate("() => window.__museum.debug().scrollTarget")
    pg.mouse.move(720, 500)
    pg.mouse.wheel(0, 500)
    pg.wait_for_timeout(400)
    s1 = pg.evaluate("() => window.__museum.debug().scrollTarget")
    ok(s1 > s0, '⑦ 滚轮浏览（滚动目标 %.1f → %.1f）' % (s0, s1))

    selb = pg.evaluate("() => window.__museum.debug().sel")
    pg.mouse.move(720, 600)
    pg.mouse.down()
    pg.mouse.move(720, 520, steps=5)
    pg.mouse.move(720, 430, steps=5)
    pg.mouse.up()
    pg.wait_for_timeout(500)
    sela = pg.evaluate("() => window.__museum.debug().sel")
    s2 = pg.evaluate("() => window.__museum.debug().scrollTarget")
    ok(s2 > s1, '⑧ 拖动浏览（滚动目标 %.1f → %.1f）' % (s1, s2))
    ok(sela == selb and not detail_open(pg),
       '⑧ 拖动不会误触发点击（选中未变、详情未开）')

    print('\n[五] 滚动中的点击', flush=True)
    # 连续滚动过程中点不同唱片
    hits, tries = 0, 0
    for i in range(6):
        pg.mouse.wheel(0, 320)
        pg.wait_for_timeout(120)
        tt = targets(pg)
        if not tt:
            continue
        c = tt[(i * 3) % len(tt)]
        pg.mouse.click(c['x'], c['y'])
        pg.wait_for_timeout(150)
        tries += 1
        if pg.evaluate("() => window.__museum.debug().sel") == c['idx']:
            hits += 1
    ok(hits == tries and tries > 0, '⑨ 连续滚动中点击 %d/%d 次命中' % (hits, tries))

    # 快速滚动后立刻点击（不等阻尼停稳）
    for i in range(8):
        pg.mouse.wheel(0, 400)
    pg.wait_for_timeout(60)
    tt = targets(pg)
    ok(bool(tt), '⑩ 快速滚动后仍有可点唱片')
    if tt:
        c = tt[len(tt) // 2]
        pg.mouse.click(c['x'], c['y'])
        pg.wait_for_timeout(300)
        ok(pg.evaluate("() => window.__museum.debug().sel") == c['idx'],
           '⑩ 快速滚动后立即点击命中（下标 %s）' % c['idx'])

    print('\n[六] 闪烁', flush=True)
    pg.wait_for_timeout(2500)
    pg.evaluate("""() => {
      window.__flip = 0; window.__blank = 0; window.__last = null; window.__dup = 0;
      window.__poll = setInterval(() => {
        const d = window.__museum.debug();
        const sig = d.first.map(c => c.idx + ':' + c.mode).join('|');
        if (window.__last !== null && sig !== window.__last) {
          const a = window.__last.split('|'), b2 = sig.split('|');
          for (let i = 0; i < a.length; i++) {
            const [ia, ma] = a[i].split(':'), [ib, mb] = b2[i].split(':');
            if (ia === ib && ma !== mb) window.__flip++;   // 同一首歌换了贴图来源 = 闪一下
          }
        }
        window.__last = sig;
        const shown = d.first.filter(c => c.idx >= 0);
        window.__blank = Math.max(window.__blank, shown.filter(c => c.fade < 0.5).length);
        const ids = shown.map(c => c.idx);
        if (new Set(ids).size !== ids.length) window.__dup++;
      }, 25);
    }""")
    pg.mouse.move(720, 500)
    for i in range(18):
        pg.mouse.wheel(0, 260)
        pg.wait_for_timeout(150)
    pg.wait_for_timeout(2600)
    fl = pg.evaluate("""() => {
      clearInterval(window.__poll);
      const d = window.__museum.debug();
      return { flip: window.__flip, blank: window.__blank, dup: window.__dup,
               loopOn: d.loopOn, paints: d.paints, artLoads: d.artLoads };
    }""")
    ok(fl['flip'] == 0, '⑪ 滚动中封面贴图来源零翻转（实测 %d 次）' % fl['flip'])
    ok(fl['blank'] <= 2, '⑪ 滚动中没有格子「位置在、内容空」（峰值 %d）' % fl['blank'])
    ok(fl['dup'] == 0, '⑪ 同一时刻没有两张相同唱片（重复 %d 次）' % fl['dup'])

    # 先等预取的真实封面全部到位（它们陆续到达时各重绘一帧是合理的），
    # 再看是否真的静下来 —— 否则会把「封面还在加载」误判成「画面不静止」。
    try:
        pg.wait_for_function("() => window.__museum.debug().artInflight === 0", timeout=15000)
    except Exception:
        pass
    pg.wait_for_timeout(600)
    r0 = pg.evaluate("() => window.__museum.debug().renders")
    pg.wait_for_timeout(2000)
    r1 = pg.evaluate("() => window.__museum.debug().renders")
    loop_on = pg.evaluate("() => window.__museum.debug().loopOn")
    ok(r1 == r0 and not loop_on,
       '⑫ 封面到齐后画面真正静止（2 秒内渲染 %d 帧，循环已停）' % (r1 - r0))

    print('\n[七] 分类切换', flush=True)
    counts = []
    for cat in ('ja', 'zh', 'hot', 'recent', 'all'):
        pg.click('.mu-cat[data-cat="%s"]' % cat)
        pg.wait_for_timeout(1600)
        n = len(pg.evaluate("() => window.__museum.getList()"))
        counts.append((cat, n))
        dup = pg.evaluate("""() => {
          const d = window.__museum.debug();
          const ids = d.first.filter(c => c.idx >= 0).map(c => c.idx);
          return ids.length - new Set(ids).size;
        }""")
        if dup:
            ok(False, '分类 %s 出现重复唱片' % cat)
    ok(all(n > 0 for _, n in counts),
       '⑬ 连续切换 5 个分类均正常（%s）'
       % ' '.join('%s=%d' % c for c in counts))
    ok(pg.evaluate("() => window.__museum.debug().sel") == 0, '⑬ 切分类后回到首项')

    print('\n[八] 搜索', flush=True)
    pg.fill('#muSearch', '君の知らない物語')
    pg.wait_for_timeout(900)
    n = len(pg.evaluate("() => window.__museum.getList()"))
    ok(n == 1, '⑭ 搜索命中 1 首（%d）' % n)
    pg.fill('#muSearch', '')
    pg.wait_for_timeout(700)

    print('\n[九] 生命周期', flush=True)
    pg.goto(URL + '#/songs', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_timeout(1500)
    ok(pg.evaluate("() => document.querySelectorAll('.museum-canvas').length") == 0,
       '⑮ 离开后画布已销毁')
    ok(not pg.evaluate("() => document.documentElement.classList.contains('is-museum')"),
       '⑮ 离开后滚动锁已解除')
    pg.goto(URL + '#/museum', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_selector('.museum.is-ready', timeout=60000)
    pg.wait_for_timeout(2200)
    ok(pg.evaluate("() => document.querySelectorAll('.museum-canvas').length") == 1,
       '⑮ 返回后只有 1 个画布（无上下文泄漏）')

    print('\n[十] 控制台', flush=True)
    ok(not errs, '⑯ 无控制台错误 / 资源加载失败（%d 条）' % len(errs))
    if errs:
        for e in errs[:6]:
            print('      ' + e, flush=True)
    ctx.close()

    # ══════════ 移动端（触摸） ══════════
    print('\n[十一] 移动端触摸', flush=True)
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    merrs = []
    mp.on('pageerror', lambda e: merrs.append(str(e)[:180]))
    open_museum(mp, URL)
    mrect = canvas_rect(mp)

    def center_cells():
        return [c for c in mp.evaluate("() => window.__museum.debug().screen")
                if c and mrect[0] + 30 < c['x'] < mrect[2] - 30
                and mrect[1] + 70 < c['y'] < mrect[3] - 70]

    # 唱片在画面里的落点是**随机排布**的，某一次可能刚好全落在画布边缘之外
    # （实测同一份代码有 0 张 / 11 张两种结果）。这里等它滚到中间再取，
    # 而不是一次读空就判死 —— 下面还要拿它做真实触摸点击。
    mt = []
    for _ in range(24):
        mt = center_cells()
        if len(mt) >= 3:
            break
        mp.wait_for_timeout(400)
    ok(len(mt) >= 3, '移动端画布内可点唱片 %d 张' % len(mt))
    overflow = mp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    ok(overflow <= 1, '移动端无横向溢出（%dpx）' % overflow)

    if len(mt) < 3:
        # 没有可点目标就跳过触摸链路，别让后面 index 越界把整份报告崩掉
        ok(False, '⑰ 触摸单击选中（跳过：画布内无可点唱片）')
        ok(False, '⑱ 触摸再点一次打开详情（跳过）')
        c = None
    if len(mt) >= 3:
        c = mt[len(mt) // 2]
    if c is not None:
        mp.touchscreen.tap(c['x'], c['y'])
        mp.wait_for_timeout(600)
        ok(mp.evaluate("() => window.__museum.debug().sel") == c['idx'],
           '⑰ 触摸单击选中（下标 %s）' % c['idx'])
        mp.touchscreen.tap(c['x'], c['y'])
        mp.wait_for_timeout(900)
        ok(detail_open(mp), '⑱ 触摸再点一次打开详情')
        mp.wait_for_timeout(900)
    if c is not None:
        box = mp.evaluate("""() => {
          const el = document.querySelector('.mu-detail');
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom),
                   vh: window.innerHeight, radius: getComputedStyle(el).borderTopLeftRadius };
        }""")
        ok(box['bottom'] >= box['vh'] - 2 and box['top'] > 100,
           '⑱ 移动端详情为贴底抽屉（top=%d / 视口高=%d）' % (box['top'], box['vh']))
        mp.keyboard.press('Escape')
        mp.wait_for_function("() => document.getElementById('muDetail').hidden", timeout=6000)

    # 触摸上滑 = 浏览
    s_before = mp.evaluate("() => window.__museum.debug().scrollTarget")
    cdp = mctx.new_cdp_session(mp)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 195, 'y': 620}]})
    for y in (560, 490, 420, 350):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 195, 'y': y}]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    mp.wait_for_timeout(700)
    s_after = mp.evaluate("() => window.__museum.debug().scrollTarget")
    ok(s_after > s_before, '⑲ 触摸上滑浏览（滚动目标 %.1f → %.1f）' % (s_before, s_after))

    mnav = mp.evaluate("""() => {
      const demo = document.querySelector('#siteNav .nav-demo');
      const link = document.querySelector('#siteNav a[data-nav="museum"]');
      const nav = document.getElementById('siteNav');
      const lr = link.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      return { hasDemo: !!demo, text: demo ? demo.textContent.trim() : '',
               inView: lr.left >= nr.left - 2 && lr.right <= nr.right + 2,
               navScrollable: nav.scrollWidth > nav.clientWidth + 2 };
    }""")
    ok(mnav['hasDemo'] and mnav['text'] == 'DEMO', '⑳ 移动端导航 DEMO 标识存在')
    ok(mnav['inView'], '⑳ 移动端当前页导航项已自动滚入视野')
    ok(not merrs, '移动端无 JS 错误（%d 条）' % len(merrs))
    mctx.close()

    # ══════════ 降级 ══════════
    print('\n[十二] 降级', flush=True)
    fctx = b.new_context(viewport={'width': 1280, 'height': 860})
    fp = fctx.new_page()
    ferrs = []
    fp.on('pageerror', lambda e: ferrs.append(str(e)[:180]))
    fp.goto(URL + '?fallback=1#/museum', wait_until='domcontentloaded', timeout=60000)
    fp.wait_for_selector('.mu-fb-card', timeout=60000)
    fp.wait_for_timeout(2200)
    fb = fp.evaluate("""() => {
      const cards = [...document.querySelectorAll('.mu-fb-card')];
      return {
        cards: cards.length,
        withImg: cards.filter(c => c.querySelector('.mu-fb-art img')).length,
        canvas: document.querySelectorAll('.museum-canvas').length,
        demo: !!document.querySelector('.museum .mu-demo'),
      };
    }""")
    ok(fb['cards'] >= 24 and fb['canvas'] == 0, '㉑ 降级为封面网格（%d 张卡，无画布）' % fb['cards'])
    ok(fb['withImg'] >= fb['cards'] - 1,
       '㉑ 降级封面逐卡落位（%d / %d 张卡有图）' % (fb['withImg'], fb['cards']))
    ok(fb['demo'], '㉑ 降级态同样有 DEMO 标识')
    fp.click('.mu-fb-card')
    fp.wait_for_selector('.mu-detail.open', timeout=8000)
    ok(detail_open(fp), '㉒ 降级态可打开详情')
    ok(not ferrs, '降级态无 JS 错误（%d 条）' % len(ferrs))
    fctx.close()

    # ══════════ 减弱动效 ══════════
    print('\n[十三] 减少动态效果', flush=True)
    rctx = b.new_context(viewport={'width': 1280, 'height': 860}, reduced_motion='reduce')
    rp = rctx.new_page()
    rerrs = []
    rp.on('pageerror', lambda e: rerrs.append(str(e)[:180]))
    open_museum(rp, URL)
    ok(rp.evaluate("() => !!document.querySelector('.museum-canvas')"), '㉓ 减弱动效下正常挂载')
    ok(not rerrs, '㉓ 减弱动效下无 JS 错误')
    rctx.close()

    b.close()

if _SRV:
    _SRV.shutdown()

print('\n══════════════════════════════════════', flush=True)
print('通过 %d 项，失败 %d 项' % (len(PASS), len(FAIL)), flush=True)
if FAIL:
    print('失败项：', flush=True)
    for f in FAIL:
        print('  - ' + f, flush=True)
print('RESULT: ' + ('ALL PASS' if not FAIL else 'HAS FAILURES'), flush=True)
sys.exit(1 if FAIL else 0)
