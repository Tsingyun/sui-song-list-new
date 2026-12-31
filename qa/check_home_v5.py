# -*- coding: utf-8 -*-
"""首页 v5 专项验收（整屏舞台）。

全部走真实事件：鼠标移动/点击、键盘 Tab/Enter、真实滚动、CDP 触摸、媒体查询模拟。
不靠「直接调内部函数」伪造通过。

重点：三维舞台是否真的挂上、滚动是否真的驱动镜头、章节排版是否成立、
交互链路是否通、离开页面是否干净销毁、减弱动效 / WebGL 不可用是否都能兜底。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

rep = sitelib.Report('首页 v5（整屏舞台）')
URL, SRV = sitelib.setup()

HEAD_H = 60          # 顶栏实测高度（下面会量真实值覆盖）


def stage_dbg(pg):
    return pg.evaluate("""() => {
      const s = window.__homeStage;
      return s ? s.debug() : null;
    }""")


def home_info(pg):
    return pg.evaluate("""() => {
      const q = s => document.querySelector(s);
      const r = s => { const e = q(s); if (!e) return null;
        const b = e.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom),
                 left: Math.round(b.left), right: Math.round(b.right) }; };
      return {
        hash: location.hash,
        isHome: document.documentElement.classList.contains('is-home'),
        stage: !!q('.stage'),
        is3d: !!q('.stage.is-3d'),
        canvasOpacity: q('.stage-canvas') ? getComputedStyle(q('.stage-canvas')).opacity : null,
        titleLines: document.querySelectorAll('.stage-title .t-line').length,
        titleOpacity: q('.stage-title') ? getComputedStyle(q('.stage-title')).opacity : null,
        anchor: q('.anchor-num') ? q('.anchor-num').textContent.trim() : null,
        anchorLabel: q('.anchor-label') ? q('.anchor-label').textContent.trim() : null,
        pageCode: !!q('.page-code'),
        cards: [...document.querySelectorAll('.stack-card')].map(e => ({
          tag: e.tagName, href: e.getAttribute('href'),
          num: e.querySelector('.stack-num').textContent.trim(),
          count: e.querySelector('.stack-num').dataset.count,
          label: e.querySelector('.stack-label').textContent.trim(),
        })),
        stageRows: [...document.querySelectorAll('.stage-row .sr-date')].map(e => e.getAttribute('href')),
        reunionBest: q('.rb-name') ? q('.rb-name').textContent.trim() : null,
        reunionRows: document.querySelectorAll('.reunion-row').length,
        hitRows: document.querySelectorAll('.hit-row').length,
        hitWithArt: document.querySelectorAll('.hit-row .track-art').length,
        headH: Math.round(q('.site-head').getBoundingClientRect().height),
        pin: r('.stage-pin'),
        hero: r('.stage'),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══════════ A. 结构 + 三维舞台 ══════════
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(3500)
    d = home_info(pg)
    HEAD_H = d['headH']

    rep.ok(d['isHome'], 'html.is-home 已挂上（整屏版面）')
    rep.ok(d['stage'] and d['is3d'], '三维舞台已挂载（不是 CSS 兜底）')
    rep.ok(not d['pageCode'], '整屏版面不注入版口行（bare）')
    rep.ok(d['titleLines'] == 2, '巨型标题两行（实色 + 描边）', str(d['titleLines']))
    # 场次不写死：录一场就会变，每次改数据都得回来改测试是脆弱断言。
    # 改成与 payload 的 stats.days 对比 —— 锚点必须等于真实场次，同样严格。
    stages = pg.evaluate("() => (window.SUIDomain && window.SUIDomain.stats().days) || 0")
    rep.ok(str(stages) == d['anchor'], '巨型锚点 = 演出场次（%s）' % stages, str(d['anchor']))
    rep.ok('场演出' in (d['anchorLabel'] or ''), '锚点标签是「场演出」', str(d['anchorLabel']))
    rep.ok(d['overflow'] <= 1, '桌面无横向溢出', 'overflow=%d' % d['overflow'])

    sd = stage_dbg(pg)
    rep.ok(sd is not None, '调试探针可用')
    if sd:
        rep.ok(sd['slots'] >= 100, '封面墙格子数足够', 'slots=%d' % sd['slots'])
        rep.ok(sd['loaded'] == sd['slots'], '全部封面贴图已到位（无「先默认后真实」）',
               '%d/%d' % (sd['loaded'], sd['slots']))
        # 亮起是从近到远错峰淡入的（最远一格延迟 ≈ 132 × 18ms），所以要等而不是取一次快照
        for _ in range(20):
            cur = stage_dbg(pg)
            if cur['lit'] == cur['slots']:
                break
            pg.wait_for_timeout(500)
        sd = stage_dbg(pg)
        rep.ok(sd['lit'] == sd['slots'], '全部封面已亮起（无永久空洞）', '%d/%d' % (sd['lit'], sd['slots']))
        rep.ok(pg.locator('.stage-portrait').evaluate('img => img.naturalWidth > 0'), '立绘已上屏',
               'DOM portrait')
        rep.ok(sd['loopOn'], '在视口内时渲染循环在跑')
        cam0 = sd['camZ']

    # 封面墙真的在动：两帧之间 renders 递增
    r1 = stage_dbg(pg)['renders']
    pg.wait_for_timeout(700)
    r2 = stage_dbg(pg)['renders']
    rep.ok(r2 > r1, '画面在持续重绘（封面墙自转）', '%d → %d' % (r1, r2))

    # ══════════ B. 滚动驱动镜头 ══════════
    # Measure inside the pinned interval, before the stage starts leaving the viewport.
    pg.evaluate('''() => {
        const range = document.querySelector('#homeStage').offsetHeight -
                      document.querySelector('.stage-pin').offsetHeight;
        window.scrollTo({top: range * .82, behavior: 'instant'});
    }''')
    pg.wait_for_timeout(1200)
    sd2 = stage_dbg(pg)
    rep.ok(sd2['camZ'] < cam0 - 0.3, '滚动让镜头向前推进', '%s → %s' % (cam0, sd2['camZ']))
    d2 = home_info(pg)
    rep.ok(abs(d2['pin']['top'] - HEAD_H) <= 1, '舞台钉在顶栏正下方', 'pin.top=%d head=%d' % (d2['pin']['top'], HEAD_H))
    rep.ok(float(d2['titleOpacity']) < 0.6, '滚动后巨型标题淡出', d2['titleOpacity'])

    # 滚到舞台末尾：立绘让位给封面墙
    pg.evaluate('() => window.scrollTo(0, %d)' % (d['hero']['bottom'] - HEAD_H - 60))
    pg.wait_for_timeout(1200)
    sd3 = stage_dbg(pg)
    opacity = float(pg.locator('.stage-print').evaluate('el => getComputedStyle(el).opacity'))
    rep.ok(opacity < 0.15, '滚到舞台末尾时立绘淡出', str(opacity))

    # ══════════ C. 章节排版 ══════════
    pg.evaluate('() => window.scrollTo(0, %d)' % (d['hero']['bottom'] + 200))
    pg.wait_for_timeout(900)
    d3 = home_info(pg)
    rep.ok(len(d3['cards']) == 5, '数字卡 5 张', str(len(d3['cards'])))
    rep.ok(sum(1 for c in d3['cards'] if c['tag'] == 'A') == 4, '4 张数字卡是真链接')
    labels = [c['label'] for c in d3['cards']]
    rep.ok(labels == ['演唱次数', '演出场次', '常唱金曲', '偶尔唱唱', '仅唱一次'],
           '数字卡口径与文案一致', str(labels))
    rep.ok(d3['stageRows'] and not d3['reunionRows'] and not d3['hitRows'], '首页保留最近演唱，久别重逢和金曲在歌曲页')

    # 数字滚动：滚到第一张卡并等它跑完
    card0 = pg.query_selector('.stack-card')
    card0.scroll_into_view_if_needed()
    pg.wait_for_timeout(2200)
    num = pg.evaluate("() => document.querySelector('.stack-card .stack-num').textContent.trim()")
    want = pg.evaluate("() => document.querySelector('.stack-card .stack-num').dataset.count")
    rep.ok(num.replace(',', '') == want, '数字滚动跑到终值', '%s / %s' % (num, want))

    # 堆叠：第二张卡钉住时，第一张只露出顶部一条
    pg.evaluate("""() => {
      const c = document.querySelectorAll('.stack-card')[1];
      const y = c.getBoundingClientRect().top + window.scrollY - %d;
      window.scrollTo(0, y);
    }""" % HEAD_H)
    pg.wait_for_timeout(900)
    tops = pg.evaluate("""() => [...document.querySelectorAll('.stack-card')]
        .map(e => Math.round(e.getBoundingClientRect().top))""")
    rep.ok(abs(tops[1] - (HEAD_H + 26)) <= 3, '第二张卡钉在「顶栏 + 1.6rem」',
           'tops=%s head=%d' % (tops, HEAD_H))
    rep.ok(tops[0] < tops[1] and tops[0] >= HEAD_H - 2, '第一张卡被压在下面只露一条',
           'tops=%s' % tops)

    # ══════════ D. 真实交互 ══════════
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_selector('.stage-row')
    d3 = home_info(pg)
    rep.ok(len(d3['stageRows']) > 0 and all('/live/' in (h or '') for h in d3['stageRows']),
           '最近演出每一行都指向 #/live/<日期>')
    sitelib.goto(pg, URL + '#/songs?section=reunion')
    pg.wait_for_selector('.reunion-row')
    d3 = home_info(pg)
    rep.ok(bool(d3['reunionBest']) and d3['reunionRows'] > 0, '久别重逢有「之最」与列表',
           '%s / %d 行' % (d3['reunionBest'], d3['reunionRows']))
    sitelib.goto(pg, URL + '#/songs?section=hits')
    pg.wait_for_selector('.hit-row')
    d3 = home_info(pg)
    rep.ok(d3['hitRows'] == 10, '常唱金曲 Top 10', str(d3['hitRows']))

    # 当前版封面常驻行内，悬停前后都不能消失。
    row = pg.locator('.hit-row:has(.track-art)').first
    row.scroll_into_view_if_needed()
    cover = row.locator('.track-art')
    cover.evaluate('img => img.decode()')
    rep.ok(cover.is_visible(), '金曲行直接展示专辑封面')
    row.hover()
    rep.ok(cover.is_visible() and cover.evaluate('img => img.naturalWidth > 0'), '悬停后金曲封面仍可见')

    sitelib.goto(pg, URL + '#/')
    # 点击「随机一场演出」
    pg.evaluate('() => window.scrollTo(0, 0)')
    pg.wait_for_timeout(600)
    pg.click('#homeRandomLive')
    pg.wait_for_timeout(1500)
    rep.ok(pg.evaluate('() => location.hash').startswith('#/live/'), '点击「随机一场演出」进入 live 页',
           pg.evaluate('() => location.hash'))

    # 到歌曲页，点最近演出的某一行
    pg.goto(URL + '#/songs', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(2000)
    srow = pg.locator('.stage-row .sr-date').first
    srow.scroll_into_view_if_needed()
    pg.wait_for_timeout(400)
    srow.click()
    pg.wait_for_timeout(1500)
    h = pg.evaluate('() => location.hash')
    rep.ok(h.startswith('#/live/'), '点击最近演出行进入对应场次', h)

    # 键盘：Tab 走到「随机一场演出」并 Enter
    pg.goto(URL + '#/', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1800)
    found = False
    for _ in range(80):
        pg.keyboard.press('Tab')
        act = pg.evaluate("() => { const a = document.activeElement; return a ? (a.id || '') : ''; }")
        if act == 'homeRandomLive':
            found = True
            break
    rep.ok(found, 'Tab 能走到「随机一场演出」')
    if found:
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(1500)
        rep.ok(pg.evaluate('() => location.hash').startswith('#/live/'), '键盘 Enter 能触发随机演出')

    # 抽歌按钮
    pg.goto(URL + '#/', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1500)
    btn = pg.locator('#homeBlindbox')
    btn.scroll_into_view_if_needed()
    pg.wait_for_timeout(300)
    btn.click()
    pg.wait_for_timeout(1200)
    rep.ok(pg.evaluate("() => !!document.querySelector('#modalRoot .modal, .modal')"),
           '「抽一首」打开了盲盒弹层')

    # ══════════ E. 生命周期 ══════════
    pg.goto(URL + '#/songs', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(1200)
    after = pg.evaluate("""() => ({
      isHome: document.documentElement.classList.contains('is-home'),
      probe: window.__homeStage === null || window.__homeStage === undefined,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    })""")
    rep.ok(not after['isHome'], '离开首页后 is-home 被清掉（别的页面恢复页宽）')
    rep.ok(after['probe'], '离开首页后三维舞台已销毁（探针置空）')
    rep.ok(after['overflow'] <= 1, '歌曲页没有被首页样式影响', 'overflow=%d' % after['overflow'])

    pg.goto(URL + '#/', wait_until='domcontentloaded')
    sitelib.settle(pg)
    pg.wait_for_timeout(3000)
    rep.ok(stage_dbg(pg) is not None, '回到首页三维舞台重新挂载')

    rep.ok(not errs, '全程控制台零报错', '; '.join(errs[:3]))
    ctx.close()

    # ══════════ F. 减弱动效 ══════════
    rctx = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    rpg = rctx.new_page()
    rerrs = []
    rpg.on('pageerror', lambda e: rerrs.append(str(e)[:200]))
    sitelib.goto(rpg, URL + '#/')
    rpg.wait_for_timeout(3000)
    rd = stage_dbg(rpg)
    rep.ok(rd is None and rpg.locator('.stage-portrait').evaluate(
        'img => img.naturalWidth > 0 && getComputedStyle(img).visibility === "visible"'),
        '减弱动效：跳过三维舞台，显示静态立绘')
    rinfo = home_info(rpg)
    rep.ok(float(rinfo['titleOpacity'] or 0) > 0.95, '减弱动效：标题不被滚动隐藏',
           str(rinfo['titleOpacity']))
    rep.ok(rpg.evaluate("() => getComputedStyle(document.querySelector('.stack-card')).position") == 'static',
           '减弱动效：数字卡不堆叠（静态排列）')
    rep.ok(not rerrs, '减弱动效下控制台零报错', '; '.join(rerrs[:2]))
    rctx.close()

    # ══════════ G. WebGL 不可用 ══════════
    nctx = b.new_context(viewport={'width': 1440, 'height': 900})
    nctx.add_init_script("""
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, o) {
        if (/webgl/i.test(t)) return null;
        return orig.call(this, t, o);
      };
    """)
    npg = nctx.new_page()
    nerrs = []
    npg.on('pageerror', lambda e: nerrs.append(str(e)[:200]))
    sitelib.goto(npg, URL + '#/')
    npg.wait_for_timeout(2500)
    nd = home_info(npg)
    rep.ok(nd['stage'] and not nd['is3d'], 'WebGL 不可用：退回 CSS 立绘兜底')
    rep.ok(npg.evaluate("""() => {
      const e = document.querySelector('.stage-portrait');
      return !!e && e.getBoundingClientRect().height > 100;
    }"""), '兜底立绘真的显示出来了')
    nstages = npg.evaluate("() => (window.SUIDomain && window.SUIDomain.stats().days) || 0")
    rep.ok(str(nstages) == nd['anchor'] and len(nd['cards']) == 5,
           '兜底模式下内容与链接一个不少（%s / %d 张卡）' % (nstages, len(nd['cards'])))
    rep.ok(not nerrs, '兜底模式控制台零报错', '; '.join(nerrs[:2]))
    nctx.close()

    # ══════════ H. 移动端 ══════════
    mctx = b.new_context(viewport=sitelib.VIEWPORTS['mobile'], device_scale_factor=2,
                         has_touch=True, is_mobile=True)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('pageerror', lambda e: merrs.append(str(e)[:200]))
    mpg.on('console', lambda m: merrs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)
    sitelib.goto(mpg, URL + '#/')
    mpg.wait_for_timeout(3200)
    md = home_info(mpg)
    rep.ok(md['overflow'] <= 1, '移动端无横向溢出', 'overflow=%d' % md['overflow'])
    rep.ok(md['is3d'], '移动端三维舞台也挂上了')
    # 标题不能压住立绘的脸：标题底边应在上半身之上
    geo = mpg.evaluate("""() => {
      const t = document.querySelector('.stage-title').getBoundingClientRect();
      const c = document.querySelector('.stage-canvas').getBoundingClientRect();
      return { titleBottom: Math.round(t.bottom), canvasTop: Math.round(c.top),
               canvasH: Math.round(c.height) };
    }""")
    rep.ok(geo['titleBottom'] < geo['canvasTop'] + geo['canvasH'] * 0.45,
           '移动端标题在上半屏，不压立绘的脸', str(geo))
    box = mpg.query_selector('#homeRandomLive').bounding_box()
    mpg.touchscreen.tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    mpg.wait_for_timeout(1500)
    rep.ok(mpg.evaluate('() => location.hash').startswith('#/live/'), '移动端触摸可触发随机演出')
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:2]))
    mctx.close()

    # ══════════ I. 深色主题 ══════════
    dctx = b.new_context(viewport={'width': 1440, 'height': 900})
    dctx.add_init_script("try{localStorage.setItem('sui-theme','dark')}catch(e){}")
    dpg = dctx.new_page()
    derrs = []
    dpg.on('pageerror', lambda e: derrs.append(str(e)[:200]))
    sitelib.goto(dpg, URL + '#/')
    dpg.wait_for_timeout(2500)
    rep.ok(dpg.evaluate("() => document.documentElement.getAttribute('data-theme') === 'dark'"),
           '深色主题生效')
    rep.ok(dpg.evaluate("() => getComputedStyle(document.body).backgroundColor") == 'rgb(22, 21, 18)',
           '深色纸底正确')
    rep.ok(stage_dbg(dpg) is not None, '深色主题下三维舞台正常')
    rep.ok(not derrs, '深色主题控制台零报错', '; '.join(derrs[:2]))
    dctx.close()

    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
