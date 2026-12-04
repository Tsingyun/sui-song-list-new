# -*- coding: utf-8 -*-
"""S4 数据洞察（v5 舞台版面 + 先锋数据表格）真实浏览器验收。

全部走真实事件：真实点击、真实键盘（方向键 / Enter / Tab）、CDP 触摸。
重点：
  · 页面是不是 v5 舞台版面（黑场页头 + 满幅 + 无版口行）
  · 四个页签是否都能切、切换是否**就地重画**（页头节点不换 → 不闪）
  · 四张表是否成立（可排序、排序真的改顺序、行节点复用 + FLIP）
  · 热力图是否波纹点亮、方向键是否能在格子间移动、回车是否进 #/live
  · 趋势图是否描线、峰值是否标出、SVG 对读屏是否有 role=img + aria-label
  · 换年份 / 换页签后监听器与 observer 不泄漏
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

rep = sitelib.Report('S4 数据洞察 v5（热力图 / 趋势 / 标签 / 原唱）')
URL, SRV = sitelib.setup()

TABS = ['calendar', 'trend', 'tags', 'artists']


def info(pg):
    return pg.evaluate("""() => {
      const q = s => document.querySelector(s);
      return {
        isStage: document.documentElement.classList.contains('is-stage'),
        isHome: document.documentElement.classList.contains('is-home'),
        pageCode: !!q('.page-code'),
        headW: q('.pg-head') ? Math.round(q('.pg-head').getBoundingClientRect().width) : 0,
        vw: window.innerWidth,
        stroke: !!q('.pgh-title .t-stroke'),
        title: q('.pgh-title') ? q('.pgh-title').getAttribute('aria-label') : null,
        anchor: q('.pgh-num') ? q('.pgh-num').textContent : null,
        kpi: document.querySelectorAll('.kpi > div').length,
        tabs: document.querySelectorAll('.ins-tab').length,
        tables: document.querySelectorAll('table.tbl').length,
        rows: document.querySelectorAll('table.tbl tbody tr').length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    # ══════════ A. 结构：v5 舞台版面 ══════════
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(900)
    d = info(pg)
    rep.ok(d['isStage'] and not d['isHome'], 'html.is-stage 已挂上')
    rep.ok(not d['pageCode'], '不注入旧版口行（页头自带档案号）')
    rep.ok(d['headW'] >= d['vw'] - 1, '页头满幅出血', 'headW=%d vw=%d' % (d['headW'], d['vw']))
    rep.ok(d['stroke'], '巨型标题带描边行')
    rep.ok(d['title'] and '数据洞察' in d['title'], '巨型标题是「数据洞察」', str(d['title']))
    rep.ok(d['anchor'] and d['anchor'].replace(',', '').isdigit(), '巨型锚点是演出场次', str(d['anchor']))
    rep.ok(d['kpi'] == 4, '指标条四格', str(d['kpi']))
    rep.ok(d['tabs'] == 4, '四个页签', str(d['tabs']))
    rep.ok(d['overflow'] <= 1, '无横向溢出', 'overflow=%d' % d['overflow'])

    # 页签语义
    sem = pg.evaluate("""() => {
      const ts = Array.from(document.querySelectorAll('.ins-tab'));
      return {
        list: !!document.querySelector('.ins-tabs[role="tablist"]'),
        roles: ts.every(t => t.getAttribute('role') === 'tab'),
        selected: ts.filter(t => t.getAttribute('aria-selected') === 'true').length,
        controls: ts.every(t => t.getAttribute('aria-controls') === 'insightBody'),
        panel: !!document.querySelector('#insightBody[role="tabpanel"]'),
        roving: ts.filter(t => t.getAttribute('tabindex') === '0').length,
      };
    }""")
    rep.ok(sem['list'] and sem['roles'] and sem['controls'] and sem['panel'],
           '页签是 tablist / tab / tabpanel 语义', str(sem))
    rep.ok(sem['selected'] == 1 and sem['roving'] == 1, '只有一个页签被选中且可 Tab 聚焦', str(sem))

    # ══════════ B. 热力图：波纹点亮 + 交互 ══════════
    pg.evaluate("() => document.querySelector('.heat-grid').scrollIntoView({block:'center'})")
    pg.wait_for_timeout(1400)
    heat = pg.evaluate("""() => {
      const g = document.querySelector('.heat-grid');
      const cells = Array.from(g.querySelectorAll('.heat-cell'));
      const lit = cells.filter(c => Number(getComputedStyle(c).opacity) > .9).length;
      const delays = cells.slice(0, 40).map(c => getComputedStyle(c).animationDelay);
      return {
        total: cells.length, lit, inView: g.classList.contains('fx-in'),
        delays, levels: new Set(cells.map(c => c.className)).size,
        focusable: cells.filter(c => c.getAttribute('tabindex') === '0').length,
        labelled: cells.every(c => !!c.getAttribute('aria-label')),
        gridLabel: g.getAttribute('aria-label'),
      };
    }""")
    rep.ok(heat['total'] >= 365, '热力图有全年格子', 'cells=%d' % heat['total'])
    rep.ok(heat['inView'] and heat['lit'] == heat['total'],
           '滚进视口后全部格子点亮（波纹已播完）', 'lit=%d/%d' % (heat['lit'], heat['total']))
    rep.ok(len(set(heat['delays'])) > 5, '格子是错峰点亮的（不是一起亮）',
           '前 40 格有 %d 种 delay' % len(set(heat['delays'])))
    rep.ok(heat['levels'] >= 3, '档位分级生效（0–7 档）', 'class 种类=%d' % heat['levels'])
    rep.ok(heat['focusable'] == 1, 'roving tabindex：整张图只占一个 Tab 站位', str(heat['focusable']))
    rep.ok(heat['labelled'] and heat['gridLabel'], '每个格子都有 aria-label，网格有整体标签')

    # 悬停在图下方的「当日歌单」面板里显示当天唱了什么
    pg.hover('.heat-cell[data-on]')
    pg.wait_for_timeout(350)
    tip = pg.evaluate("""() => {
      const p = document.querySelector('.heat-detail');
      return p ? { text: p.textContent.slice(0, 60), songs: p.querySelectorAll('.hd-song').length,
                   live: p.getAttribute('aria-live') } : null;
    }""")
    rep.ok(tip and tip['songs'] > 0, '悬停有演唱的格子，面板显示当日歌单', str(tip))
    rep.ok(tip and tip['live'] == 'polite', '面板是 aria-live，读屏能听到变化')
    pg.mouse.move(5, 5)
    pg.wait_for_timeout(250)

    # 方向键移动（DOM 顺序 = 日期顺序：右 = +7 天）
    pg.evaluate("""() => {
      const c = document.querySelector('.heat-cell[tabindex="0"]');
      c.focus();
      window.__i0 = Number(c.dataset.i);
    }""")
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(200)
    moved = pg.evaluate("""() => {
      const a = document.activeElement;
      return { isCell: a.classList.contains('heat-cell'), i: Number(a.dataset.i), i0: window.__i0 };
    }""")
    rep.ok(moved['isCell'] and moved['i'] == moved['i0'] + 7,
           '方向键 → 移动到 7 天后（同一星期几）', str(moved))

    pg.keyboard.press('ArrowDown')
    pg.wait_for_timeout(200)
    down = pg.evaluate("() => Number(document.activeElement.dataset.i)")
    rep.ok(down == moved['i'] + 1, '方向键 ↓ 移动到下一天', '%d → %d' % (moved['i'], down))

    # 聚焦时面板也要跟着换（键盘用户看得到同样的信息）
    focus_tip = pg.evaluate("""() => {
      const p = document.querySelector('.heat-detail');
      const a = document.activeElement;
      return { head: p.querySelector('.hd-head b').textContent, date: a.dataset.date };
    }""")
    rep.ok(focus_tip['head'] == focus_tip['date'],
           '键盘聚焦时面板显示的是当前格子的日期', str(focus_tip))

    # 回车进 #/live
    pg.evaluate("""() => {
      const c = document.querySelector('.heat-cell[data-on]');
      c.focus();
    }""")
    pg.wait_for_timeout(150)
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(1300)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/live/')"),
           '回车进到当天的演出档案', pg.evaluate("() => location.hash"))

    # 面板里的歌名可点（固定面板，不会被指针甩掉）
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(900)
    pg.evaluate("() => document.querySelector('.heat-grid').scrollIntoView({block:'center'})")
    pg.wait_for_timeout(1200)
    pg.hover('.heat-cell[data-on]')
    pg.wait_for_timeout(350)
    panel = pg.evaluate("""() => {
      const p = document.querySelector('.heat-detail');
      const s = p.querySelector('.hd-song');
      return { songs: p.querySelectorAll('.hd-song').length,
               href: s ? s.getAttribute('href') : null,
               go: !!p.querySelector('.hd-go') };
    }""")
    rep.ok(panel['songs'] > 0 and panel['href'] and panel['href'].startswith('#/song/'),
           '面板里的歌名是链接', str(panel['href']))
    rep.ok(panel['go'], '面板里有「当天演出档案」入口')
    pg.click('.heat-detail .hd-song')
    pg.wait_for_timeout(1200)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/song/')"),
           '点面板里的歌名进歌曲详情', pg.evaluate("() => location.hash"))

    # ══════════ C. 换年份：就地重画，不整页重渲 ══════════
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(900)
    pg.evaluate("() => { window.__head = document.querySelector('.pg-head'); }")
    years = pg.evaluate("() => Array.from(document.querySelectorAll('.heat-controls .chip')).map(c => c.dataset.year)")
    rep.ok(len(years) >= 3, '年份切换器有多个年份', str(years))

    pg.click('.heat-controls .chip[data-year="%s"]' % years[0])
    pg.wait_for_timeout(900)
    yr = pg.evaluate("""() => ({
      headSame: window.__head === document.querySelector('.pg-head'),
      active: document.querySelector('.heat-controls .chip.active').dataset.year,
      hash: location.hash,
      meta: document.querySelector('.heat-controls .tbl-meta').textContent,
    })""")
    rep.ok(yr['headSame'], '换年份时页头节点没被重建（就地重画，不闪）')
    rep.ok(yr['active'] == years[0], '激活的年份切过去了', str(yr['active']))
    rep.ok('year=%s' % years[0] in yr['hash'], 'URL 同步了年份', yr['hash'])

    # 年度明细表：点年份按钮也能换年份
    pg.click('#yearTable .year-btn')
    pg.wait_for_timeout(800)
    rep.ok(pg.evaluate("() => document.querySelector('.heat-controls .chip.active').dataset.year") != years[0],
           '点年度明细表里的年份也能切换热力图')

    # ══════════ D. 页签切换：就地重画 ══════════
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(900)
    pg.evaluate("() => { window.__head2 = document.querySelector('.pg-head'); }")
    pg.click('.ins-tab[data-tab="trend"]')
    pg.wait_for_timeout(900)
    sw = pg.evaluate("""() => ({
      headSame: window.__head2 === document.querySelector('.pg-head'),
      selected: document.querySelector('.ins-tab[aria-selected="true"]').dataset.tab,
      hash: location.hash,
      svg: !!document.querySelector('.trend-svg'),
      table: !!document.querySelector('#monthTable'),
    })""")
    rep.ok(sw['headSame'], '换页签时页头节点没被重建（就地重画）')
    rep.ok(sw['selected'] == 'trend' and 'tab=trend' in sw['hash'], '页签与 URL 同步', str(sw['hash']))
    rep.ok(sw['svg'] and sw['table'], '趋势页有 SVG 与月度明细表')

    # 趋势图：描线 + 峰值 + 无障碍
    pg.evaluate("() => document.querySelector('.chart-wrap').scrollIntoView({block:'center'})")
    pg.wait_for_timeout(2600)
    tr = pg.evaluate("""() => {
      const svg = document.querySelector('.trend-svg');
      const lines = Array.from(svg.querySelectorAll('polyline'));
      const dots = Array.from(svg.querySelectorAll('circle'));
      return {
        role: svg.getAttribute('role'),
        label: svg.getAttribute('aria-label'),
        lines: lines.length,
        /* getComputedStyle 返回 '0px' 这类带单位的字符串，Number() 会得到 NaN */
        drawn: lines.every(l => parseFloat(getComputedStyle(l).strokeDashoffset) < 1),
        dots: dots.length,
        dotsVisible: dots.filter(c => Number(getComputedStyle(c).opacity) > .9).length,
        peak: svg.querySelectorAll('.is-peak').length,
        peakLine: svg.querySelectorAll('.chart-peak-line').length,
        peakText: (svg.querySelector('.chart-peak') || {}).textContent,
        area: !!svg.querySelector('.chart-area'),
      };
    }""")
    rep.ok(tr['role'] == 'img' and tr['label'], '趋势 SVG 有 role=img + aria-label', str(tr['label'])[:50])
    rep.ok(tr['lines'] == 2 and tr['drawn'], '两条折线都描完了（stroke-dashoffset 归零）')
    rep.ok(tr['dots'] > 0 and tr['dotsVisible'] == tr['dots'],
           '数据点全部显现', '%d/%d' % (tr['dotsVisible'], tr['dots']))
    rep.ok(tr['peak'] == 1 and tr['peakLine'] == 1 and tr['peakText'],
           '峰值月份被标出', str(tr['peakText']))
    rep.ok(tr['area'], '面积填充在')

    # 月度明细表可排序
    pg.evaluate("() => document.querySelector('#monthTable').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(700)
    before = pg.evaluate("""() => Array.from(document.querySelectorAll('#monthTable tbody tr'))
        .slice(0, 4).map(tr => tr.querySelector('.nm').textContent)""")
    pg.evaluate("() => { window.__rows = Array.from(document.querySelector('#monthTable tbody').rows); }")
    pg.click('#monthTable th[data-sort="perf"]')
    pg.wait_for_timeout(900)
    mt = pg.evaluate("""() => {
      const rows = Array.from(document.querySelector('#monthTable tbody').rows);
      const prev = window.__rows;
      let hit = 0;
      for (const tr of rows) if (prev.indexOf(tr) !== -1) hit++;
      return {
        aria: document.querySelector('#monthTable th[data-sort="perf"]').getAttribute('aria-sort'),
        first: rows.slice(0, 4).map(tr => tr.querySelector('.nm').textContent),
        reuse: hit, total: rows.length, prev: prev.length,
        vals: rows.slice(0, 6).map(tr => Number(tr.querySelector('.c-count').dataset.v)),
      };
    }""")
    rep.ok(mt['first'] != before, '点表头「演唱次数」后顺序真的变了', '%s → %s' % (before[:2], mt['first'][:2]))
    rep.ok(mt['aria'] == 'descending' and mt['vals'] == sorted(mt['vals'], reverse=True),
           '演唱次数降序且数值真的递减', str(mt['vals']))
    rep.ok(mt['reuse'] == mt['total'] == mt['prev'],
           '同一批行换顺序时复用节点（FLIP 生效，不是整表重建）',
           '%d/%d' % (mt['reuse'], mt['total']))
    rep.ok(pg.evaluate("() => document.querySelectorAll('#monthTable tbody tr.fx-row-new').length") == 0,
           '纯换序不触发「刷新入场」（那是换批才有的）')

    # 方向键切页签
    pg.focus('.ins-tab[aria-selected="true"]')
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(700)
    rep.ok(pg.evaluate("() => document.querySelector('.ins-tab[aria-selected=\"true\"]').dataset.tab") == 'tags',
           '方向键 → 切到下一个页签')

    # ══════════ E. 标签表 ══════════
    pg.wait_for_timeout(500)
    tg = pg.evaluate("""() => ({
      rows: document.querySelectorAll('#tagTable tbody tr').length,
      stars: document.querySelectorAll('#tagTable .c-idx b').length,
      links: document.querySelectorAll('#tagTable .tag-link').length,
      firstLink: (document.querySelector('#tagTable .tag-link') || {}).getAttribute('href'),
      note: (document.querySelector('.chart-note') || {}).textContent,
    })""")
    rep.ok(tg['rows'] >= 20, '标签表列出全部标签', 'rows=%d' % tg['rows'])
    rep.ok(tg['stars'] == 10, '前 10 名带金色星标', str(tg['stars']))
    rep.ok(tg['links'] == tg['rows'] and tg['firstLink'] and 'tag=' in tg['firstLink'],
           '每个标签都能点进歌曲浏览', str(tg['firstLink']))

    pg.evaluate("() => document.querySelector('#tagTable').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(800)
    rep.ok(pg.evaluate("() => document.querySelector('#tagTable').classList.contains('fx-in')"),
           '标签表滚进视口后被揭示（行与条形一起长出来）')
    bar = pg.evaluate("""() => {
      const i = document.querySelector('#tagTable .tbar i');
      const r = i.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), scale: getComputedStyle(i).transform };
    }""")
    rep.ok(bar['w'] > 20 and bar['h'] > 0, '内联条形真的画出来了（宽度不塌成 0）', str(bar))

    # 点标签进歌曲浏览
    pg.click('#tagTable .tag-link')
    pg.wait_for_timeout(1300)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/songs') && location.hash.includes('tag=')"),
           '点标签跳到歌曲浏览并带上 tag', pg.evaluate("() => location.hash"))

    # ══════════ F. 原唱表 ══════════
    sitelib.goto(pg, URL + '#/insights?tab=artists')
    pg.wait_for_timeout(1000)
    ar = pg.evaluate("""() => ({
      rows: document.querySelectorAll('#artistTopTable tbody tr').length,
      stars: document.querySelectorAll('#artistTopTable .c-idx b').length,
      bars: document.querySelectorAll('#artistTopTable .tbar').length,
      first: (document.querySelector('#artistTopTable .nm') || {}).textContent,
      note: (document.querySelector('.chart-note') || {}).textContent,
    })""")
    rep.ok(ar['rows'] == 50, '原唱表取前 50 位', 'rows=%d' % ar['rows'])
    rep.ok(ar['stars'] == 10, '前 10 名带金色星标', str(ar['stars']))
    rep.ok(ar['bars'] >= 100, '双指标条（演唱次数 + 收录歌曲）都在', 'bars=%d' % ar['bars'])
    rep.ok(ar['first'] == '周杰伦', '默认按演唱次数降序', str(ar['first']))

    pg.evaluate("() => document.querySelector('#artistTopTable').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(800)
    pg.evaluate("() => { window.__ar = Array.from(document.querySelector('#artistTopTable tbody').rows); }")
    pg.click('#artistTopTable th[data-sort="songs"]')
    pg.wait_for_timeout(900)
    ar2 = pg.evaluate("""() => {
      const rows = Array.from(document.querySelector('#artistTopTable tbody').rows);
      const prev = window.__ar;
      let hit = 0;
      for (const tr of rows) if (prev.indexOf(tr) !== -1) hit++;
      const vals = rows.slice(0, 6).map(tr => Number(tr.querySelectorAll('.c-count')[1].dataset.v));
      return { reuse: hit, total: rows.length, vals,
               aria: document.querySelector('#artistTopTable th[data-sort="songs"]').getAttribute('aria-sort') };
    }""")
    rep.ok(ar2['aria'] == 'descending' and ar2['vals'] == sorted(ar2['vals'], reverse=True),
           '点「收录歌曲」后降序且数值递减', str(ar2['vals']))
    rep.ok(ar2['reuse'] == ar2['total'], '原唱表换序复用节点（FLIP）', '%d/%d' % (ar2['reuse'], ar2['total']))

    # 点原唱进歌曲浏览
    pg.click('#artistTopTable .tag-link')
    pg.wait_for_timeout(1300)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/songs') && location.hash.includes('q=')"),
           '点原唱跳到歌曲浏览并带上搜索词', pg.evaluate("() => location.hash"))

    # ══════════ G. 深链 + 刷新 ══════════
    sitelib.goto(pg, URL + '#/insights?tab=tags')
    pg.wait_for_timeout(900)
    rep.ok(pg.evaluate("() => document.querySelector('.ins-tab[aria-selected=\"true\"]').dataset.tab") == 'tags',
           '深链 ?tab=tags 直接落在标签页签')

    sitelib.goto(pg, URL + '#/insights?tab=calendar&year=2023')
    pg.wait_for_timeout(900)
    rep.ok(pg.evaluate("() => document.querySelector('.heat-controls .chip.active').dataset.year") == '2023',
           '深链 ?year=2023 直接落在那一年')

    # 非法参数回退
    sitelib.goto(pg, URL + '#/insights?tab=nope&year=1999')
    pg.wait_for_timeout(900)
    fb = pg.evaluate("""() => ({
      tab: document.querySelector('.ins-tab[aria-selected="true"]').dataset.tab,
      year: document.querySelector('.heat-controls .chip.active').dataset.year,
      cells: document.querySelectorAll('.heat-cell').length,
    })""")
    rep.ok(fb['tab'] == 'calendar' and fb['year'] != '1999' and fb['cells'] >= 365,
           '非法 tab / year 回退到默认值', str(fb))

    # ══════════ H. 反复切换不泄漏 ══════════
    for i in range(6):
        for t in TABS:
            pg.click('.ins-tab[data-tab="%s"]' % t)
            pg.wait_for_timeout(120)
    pg.wait_for_timeout(600)
    # 最后一轮停在 artists（本来就没有热力图），切回 calendar 再查 DOM 有没有堆积
    pg.click('.ins-tab[data-tab="calendar"]')
    pg.wait_for_timeout(500)
    leak = pg.evaluate("""() => ({
      scrollLine: !!document.getElementById('fxScrollLine'),
      tabs: document.querySelectorAll('.ins-tab').length,
      bodies: document.querySelectorAll('#insightBody').length,
      grids: document.querySelectorAll('.heat-grid').length,
      tables: document.querySelectorAll('table.tbl').length,
    })""")
    rep.ok(leak['scrollLine'], '滚动发丝线跨路由常驻（没被重复创建）')
    rep.ok(leak['tabs'] == 4 and leak['bodies'] == 1 and leak['grids'] == 1,
           '反复切 24 次页签后 DOM 没堆积', str(leak))

    rep.ok(not errs, '全程控制台零报错', '; '.join(errs[:3]))
    ctx.close()

    # ══════════ I. 移动端 ══════════
    mctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                         device_scale_factor=3)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('pageerror', lambda e: merrs.append(str(e)[:200]))
    for t in TABS:
        sitelib.goto(mpg, URL + '#/insights?tab=' + t)
        mpg.wait_for_timeout(800)
        md = info(mpg)
        rep.ok(md['overflow'] <= 1, 'mobile/%s 无横向溢出' % t, 'overflow=%d' % md['overflow'])
        rep.ok(md['rows'] >= 1 or t == 'calendar', 'mobile/%s 表格有行' % t, 'rows=%d' % md['rows'])
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:3]))
    mctx.close()

    # ══════════ J. 深色主题 ══════════
    dctx = b.new_context(viewport={'width': 1440, 'height': 900})
    dpg = dctx.new_page()
    derrs = []
    dpg.on('pageerror', lambda e: derrs.append(str(e)[:200]))
    sitelib.goto(dpg, URL + '#/insights')
    dpg.wait_for_timeout(600)
    dpg.evaluate("() => document.querySelector('.theme-toggle').click()")
    dpg.wait_for_timeout(800)
    dpg.evaluate("() => document.querySelector('.heat-grid').scrollIntoView({block:'center'})")
    dpg.wait_for_timeout(1600)
    dark = dpg.evaluate("""() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      headBg: getComputedStyle(document.querySelector('.pg-head')).backgroundColor,
      cell0: getComputedStyle(document.querySelector('.heat-l0')).backgroundColor,
      cell7: getComputedStyle(document.querySelector('.heat-l7')).backgroundColor,
      thBg: getComputedStyle(document.querySelector('#yearTable thead th')).backgroundColor,
    })""")
    rep.ok(dark['theme'] == 'dark', '深色主题生效')
    rep.ok(dark['cell0'] != dark['cell7'], '深色下热力图档位仍然分得开', str(dark))
    rep.ok(not derrs, '深色主题控制台零报错', '; '.join(derrs[:3]))
    dctx.close()

    # ══════════ K. 减弱动效：内容不能被藏住 ══════════
    rctx = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    rpg = rctx.new_page()
    rerrs = []
    rpg.on('pageerror', lambda e: rerrs.append(str(e)[:200]))
    sitelib.goto(rpg, URL + '#/insights')
    rpg.wait_for_timeout(700)
    red = rpg.evaluate("""() => {
      const cells = Array.from(document.querySelectorAll('.heat-cell'));
      const rows = Array.from(document.querySelectorAll('#yearTable tbody tr'));
      return {
        cellsVisible: cells.filter(c => Number(getComputedStyle(c).opacity) > .9).length,
        cellsTotal: cells.length,
        rowsVisible: rows.filter(r => Number(getComputedStyle(r).opacity) > .9).length,
        rowsTotal: rows.length,
      };
    }""")
    rep.ok(red['cellsVisible'] == red['cellsTotal'],
           '减弱动效：热力图格子直接可见（不藏内容）',
           '%d/%d' % (red['cellsVisible'], red['cellsTotal']))
    rep.ok(red['rowsVisible'] == red['rowsTotal'],
           '减弱动效：表格行直接可见', '%d/%d' % (red['rowsVisible'], red['rowsTotal']))
    rep.ok(not rerrs, '减弱动效控制台零报错', '; '.join(rerrs[:3]))
    rctx.close()

    b.close()

ok = rep.summary()
sys.exit(0 if ok else 1)
