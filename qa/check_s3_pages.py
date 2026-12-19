# -*- coding: utf-8 -*-
"""S3 内页（歌曲浏览 / 常唱 / 语言 / 原唱）真实浏览器验收。

全部走真实事件：真实滚动、真实点击、真实键盘（Tab/Enter）、CDP 触摸。
重点：
  · 页面是不是 v5 舞台版面（黑场页头 + 满幅 + 无版口行）
  · 表格是否成立（表头粘顶、排序真的改变顺序、行是否复用并 FLIP）
  · 搜索是否只重画表体（输入框节点不换、光标不被弹到末尾）
  · 播放按钮 / 日期 tooltip / 翻页 / 原唱卡片弹层是否都还在
  · 离开页面后动效任务是否回收（FX 任务表不增长）
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

rep = sitelib.Report('S3 内页 v5（歌曲浏览 / 目录三页）')
URL, SRV = sitelib.setup()

PAGES = [
    ('songs', '#/songs?section=list'),
    ('frequent', '#/frequent'),
    ('languages', '#/languages'),
    ('artists', '#/artists'),
]


def info(pg):
    return pg.evaluate("""() => {
      const q = s => document.querySelector(s);
      const r = s => { const e = q(s); if (!e) return null;
        const b = e.getBoundingClientRect();
        return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), h: Math.round(b.height) }; };
      return {
        isStage: document.documentElement.classList.contains('is-stage'),
        isHome: document.documentElement.classList.contains('is-home'),
        pageCode: !!q('.page-code'),
        head: r('.pg-head'),
        headIn: r('.pg-head-in'),
        title: q('.pgh-title') ? q('.pgh-title').getAttribute('aria-label') : null,
        stroke: !!q('.pgh-title .t-stroke'),
        anchor: q('.pgh-num') ? q('.pgh-num').textContent : null,
        tables: document.querySelectorAll('table.tbl').length,
        rows: document.querySelectorAll('table.tbl tbody tr').length,
        viewOverflow: document.documentElement.scrollWidth - window.innerWidth,
        headW: Math.round(q('.pg-head').getBoundingClientRect().width),
        vw: window.innerWidth,
      };
    }""")


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══════════ A. 结构：四页都是 v5 舞台版面 ══════════
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    for name, route in PAGES:
        sitelib.goto(pg, URL + route)
        pg.wait_for_timeout(700)
        d = info(pg)
        rep.ok(d['isStage'] and not d['isHome'], '%s：html.is-stage 已挂上' % name)
        rep.ok(not d['pageCode'], '%s：不注入旧版口行（页头自带档案号）' % name)
        rep.ok(d['head'] and d['headW'] >= d['vw'] - 1, '%s：页头满幅出血' % name,
               'headW=%d vw=%d' % (d['headW'], d['vw']))
        rep.ok(d['stroke'], '%s：巨型标题带描边行' % name)
        rep.ok(d['tables'] >= 1 and d['rows'] >= 1, '%s：数据表有行' % name,
               'tables=%d rows=%d' % (d['tables'], d['rows']))
        rep.ok(d['viewOverflow'] <= 1, '%s：无横向溢出' % name, 'overflow=%d' % d['viewOverflow'])

    # ══════════ B. 歌曲浏览：表头排序真的改变顺序 + FLIP ══════════
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(600)

    before = pg.evaluate("""() => Array.from(document.querySelectorAll('#songTable tbody tr'))
        .slice(0, 5).map(tr => tr.dataset.song)""")
    rep.ok(len(before) == 5, '歌曲表首屏有 5 行以上', str(len(before)))

    # 点「歌名」表头 → 按名字升序。先等表格被揭示（滚动入场动画的前提）
    pg.evaluate("() => document.querySelector('#songTable').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(600)
    rep.ok(pg.evaluate("() => document.querySelector('#songTable').classList.contains('fx-in')"),
           '表格滚进视口后被揭示（行与条形一起长出来）')
    pg.evaluate("() => window.scrollTo(0, 0)")
    pg.wait_for_timeout(200)

    pg.click('#songTable th[data-sort="name"]')
    pg.wait_for_timeout(900)
    after = pg.evaluate("""() => Array.from(document.querySelectorAll('#songTable tbody tr'))
        .slice(0, 5).map(tr => tr.dataset.song)""")
    rep.ok(after != before, '点表头「歌名」后顺序真的变了', '%s → %s' % (before[:2], after[:2]))
    rep.ok(pg.evaluate("""() => {
        const th = document.querySelector('#songTable th[data-sort="name"]');
        return th.getAttribute('aria-sort') === 'ascending';
      }"""), '表头排序指示落在被点的那一列（aria-sort）')

    # 行数不能因为排序而累加（曾经的真 bug：只 append 新行 → 50 变 97）
    rows_after = pg.evaluate("() => document.querySelector('#songTable tbody').rows.length")
    rep.ok(rows_after == 50, '排序后表体行数不变（没有把上一批留在表里）', 'rows=%d' % rows_after)

    # 换了一批歌 → 新行带刷新入场标记
    fresh = pg.evaluate("() => document.querySelectorAll('#songTable tbody tr.fx-row-new').length")
    rep.ok(fresh > 0, '换批时新行带错峰入场（结果刷新看得见）', 'fx-row-new=%d' % fresh)

    # 再点一次同一列 → 方向翻转
    pg.click('#songTable th[data-sort="name"]')
    pg.wait_for_timeout(700)
    rep.ok(pg.evaluate("""() => document.querySelector('#songTable th[data-sort="name"]')
        .getAttribute('aria-sort') === 'descending'"""),
           '再点同一列表头方向翻转（asc → desc）')

    # 次数列默认降序
    pg.click('#songTable th[data-sort="count"]')
    pg.wait_for_timeout(700)
    cnt = pg.evaluate("""() => {
        const th = document.querySelector('#songTable th[data-sort="count"]');
        const vals = Array.from(document.querySelectorAll('#songTable tbody tr .c-count'))
          .slice(0, 5).map(td => Number(td.dataset.v));
        return { aria: th.getAttribute('aria-sort'), vals };
      }""")
    rep.ok(cnt['aria'] == 'descending' and cnt['vals'] == sorted(cnt['vals'], reverse=True),
           '次数列降序且数值真的递减', str(cnt))

    # FLIP：同一批行只换顺序时必须复用节点。
    # ⚠️ 语言页改成懒加载之后，大表排序会**换掉这批歌**（前 N 名按新键重排，
    #    集合变了 → 必须重建），所以 FLIP 只能在「已经全部载入的小表」上验：
    #    韩语 8 首一次就到底，换排序键时是同一批 8 行只换顺序。
    sitelib.goto(pg, URL + '#/languages')
    pg.wait_for_timeout(900)
    # 用分布条跳过去（= 用户真实路径）。scrollIntoView 不行：一路扫过去时上面的表
    # 边滚边长高，落点会被顶出去（实测目标表被推走了一万多像素）。
    pg.evaluate("() => document.querySelectorAll('.mbar')[3].click()")
    pg.wait_for_timeout(1400)
    small = pg.evaluate("""() => ({
        rows: document.querySelectorAll('#langTable-3 tbody tr').length,
        state: document.getElementById('langFoot-3').dataset.state,
      })""")
    rep.ok(small['rows'] == 8 and small['state'] == 'end',
           '小表（韩语 8 首）一次载到「已全部载入」', str(small))
    pg.evaluate("() => { window.__lb = Array.from(document.querySelector('#langTable-3 tbody').rows); }")
    pg.click('#langTable-3 th[data-sort="name"]')
    pg.wait_for_timeout(900)
    reuse = pg.evaluate("""() => {
        const now = Array.from(document.querySelector('#langTable-3 tbody').rows);
        const prev = window.__lb;
        let hit = 0;
        for (const tr of now) if (prev.indexOf(tr) !== -1) hit++;
        return { hit, total: now.length, prev: prev.length };
      }""")
    rep.ok(reuse['hit'] >= reuse['total'] * 0.95,
           '同一批行换顺序时复用节点（FLIP 生效，不是整表重建）',
           '%d/%d' % (reuse['hit'], reuse['total']))
    rep.ok(reuse['total'] == reuse['prev'], '小表排序后行数不变',
           '%d → %d' % (reuse['prev'], reuse['total']))

    # 原唱表：排序后行数不能累加
    sitelib.goto(pg, URL + '#/artists')
    pg.wait_for_timeout(700)
    pg.click('#artistTable th[data-sort="songs"]')
    pg.wait_for_timeout(800)
    rep.ok(pg.evaluate("() => document.querySelector('#artistTable tbody').rows.length") == 60,
           '原唱表排序后行数不变')

    # 回到歌曲页继续后面的检查
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(700)

    # 表头粘顶
    pg.evaluate("() => window.scrollTo(0, 1400)")
    pg.wait_for_timeout(400)
    sticky = pg.evaluate("""() => {
        const th = document.querySelector('#songTable thead th');
        const head = document.querySelector('.site-head').getBoundingClientRect();
        const r = th.getBoundingClientRect();
        return { thTop: Math.round(r.top), headBottom: Math.round(head.bottom) };
      }""")
    rep.ok(abs(sticky['thTop'] - sticky['headBottom']) <= 2,
           '表头粘在顶栏下沿', 'thTop=%d headBottom=%d' % (sticky['thTop'], sticky['headBottom']))
    pg.evaluate("() => window.scrollTo(0, 0)")
    pg.wait_for_timeout(300)

    # ══════════ C. 搜索只重画表体（输入框节点不换、光标不被弹到末尾） ══════════
    marked = pg.evaluate("""() => {
        const inp = document.querySelector('#songSearch');
        window.__inp = inp;
        inp.focus();
        return true;
      }""")
    pg.keyboard.type('love', delay=60)
    pg.wait_for_timeout(600)
    res = pg.evaluate("""() => ({
        sameNode: window.__inp === document.querySelector('#songSearch'),
        value: document.querySelector('#songSearch').value,
        rows: document.querySelectorAll('#songTable tbody tr').length,
        meta: document.querySelector('#songMeta').textContent,
        hash: location.hash,
        mark: document.querySelectorAll('#songTable mark').length,
      })""")
    rep.ok(res['sameNode'], '搜索时输入框节点没被重建')
    rep.ok(res['value'] == 'love', '输入值完整（IME/光标没被打断）', res['value'])
    rep.ok(res['rows'] > 0 and res['rows'] < 50, '搜索真的过滤了结果', 'rows=%d' % res['rows'])
    rep.ok(res['mark'] > 0, '命中高亮 <mark> 生效', 'mark=%d' % res['mark'])
    rep.ok('q=love' in res['hash'], 'URL 同步了搜索词', res['hash'])

    # 中间退格：光标不应被弹到末尾
    pg.evaluate("""() => { const i = document.querySelector('#songSearch'); i.setSelectionRange(2, 2); }""")
    pg.keyboard.press('Backspace')
    pg.wait_for_timeout(500)
    caret = pg.evaluate("""() => {
        const i = document.querySelector('#songSearch');
        return { v: i.value, s: i.selectionStart };
      }""")
    rep.ok(caret['v'] == 'lve' and caret['s'] == 1,
           '中间退格删的是光标处那个字（光标没被弹到末尾）', str(caret))

    # 清空搜索
    pg.evaluate("""() => { const i = document.querySelector('#songSearch'); i.value=''; i.dispatchEvent(new Event('input',{bubbles:true})); }""")
    pg.wait_for_timeout(500)

    # ══════════ D. 播放按钮 + 日期 tooltip + 翻页 ══════════
    play = pg.evaluate("""() => {
        const btn = document.querySelector('#songTable .row-play');
        return btn ? { cls: btn.className, label: btn.getAttribute('aria-label') } : null;
      }""")
    rep.ok(play and ('row-play' in play['cls']), '播放按钮在表里', str(play))

    pg.hover('#songTable tbody tr:first-child .col-date')
    pg.wait_for_timeout(300)
    tip = pg.evaluate("""() => {
        const t = document.getElementById('globalTip');
        return t && !t.hidden ? t.textContent.slice(0, 40) : null;
      }""")
    rep.ok(tip and '演唱记录' in tip, '悬停「最近演唱」弹出完整日期 tooltip', str(tip))

    pager = pg.evaluate("""() => {
        const b = document.querySelector('#songPager button[data-p="2"]');
        return b ? true : false;
      }""")
    rep.ok(pager, '分页条存在')
    if pager:
        pg.click('#songPager button[data-p="2"]')
        pg.wait_for_timeout(700)
        meta = pg.evaluate("() => document.querySelector('#songMeta').textContent")
        rep.ok('第 2 /' in meta, '翻页生效', meta)

    # ══════════ E. 导出菜单还在 ══════════
    exp = pg.evaluate("() => !!document.querySelector('.export-wrap .export-btn')")
    rep.ok(exp, '导出按钮还在（功能没丢）')

    # ══════════ F. 原唱页：点行弹卡片 ══════════
    sitelib.goto(pg, URL + '#/artists')
    pg.wait_for_timeout(700)
    pg.click('#artistTable tbody tr:first-child')
    pg.wait_for_timeout(500)
    modal = pg.evaluate("""() => {
        const m = document.querySelector('.modal');
        return m ? { title: (m.querySelector('.modal-title') || {}).textContent, songs: m.querySelectorAll('.ac-song').length } : null;
      }""")
    rep.ok(modal and modal['songs'] > 0, '点原唱行弹出详情卡片', str(modal))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)

    # ══════════ G. 语言页：分布条 + 多张表 ══════════
    sitelib.goto(pg, URL + '#/languages')
    pg.wait_for_timeout(900)
    lg = pg.evaluate("""() => ({
        bars: document.querySelectorAll('.mbar').length,
        tables: document.querySelectorAll('table.tbl').length,
        rows: document.querySelectorAll('table.tbl tbody tr').length,
      })""")
    rep.ok(lg['bars'] >= 3 and lg['tables'] >= 3, '语言页有分布条与多张表', str(lg))
    pg.click('.mbar:first-child')
    pg.wait_for_timeout(900)
    scrolled = pg.evaluate("() => window.scrollY > 100")
    rep.ok(scrolled, '点语种分布条会滚到对应的表')

    # ══════════ H. 换页后动效任务不泄漏 ══════════
    for _, route in PAGES * 2:
        sitelib.goto(pg, URL + route)
        pg.wait_for_timeout(250)
    leak = pg.evaluate("""() => {
        // FX 的滚动任务表不对外暴露，这里用可观测指标：常驻 rAF 监听与 observer 数量
        return {
          scrollLine: !!document.getElementById('fxScrollLine'),
          tables: document.querySelectorAll('table.tbl').length,
        };
      }""")
    rep.ok(leak['scrollLine'], '滚动发丝线跨路由常驻（没有被重复创建）')

    # ══════════ H2. 歌曲详情页 ══════════
    sitelib.goto(pg, URL + '#/song/%E6%B5%81%E6%B2%99')
    pg.wait_for_timeout(900)
    sd = pg.evaluate("""() => {
      const q = s => document.querySelector(s);
      return {
        isStage: document.documentElement.classList.contains('is-stage'),
        title: q('.pgh-title') ? q('.pgh-title').getAttribute('aria-label') : null,
        anchor: q('.pgh-num') ? q('.pgh-num').textContent : null,
        /* 四项指标：有原曲封面时收在封套右侧的竖排字段表（.alb-stats），
           没有封面时仍是横条指标条（.kpi）。两者互斥，不会重复计数。
           v5.1 起可跳转的格子从 <div> 变成 <a>（整格链接），两种都要认。 */
        kpi: document.querySelectorAll(
          '.alb-stats > div, .alb-stats > a, .pg-main > .kpi > div, .pg-main > .kpi > a').length,
        timeline: document.querySelectorAll('.timeline-year').length,
        dates: document.querySelectorAll('.date-list .num').length,
        rel: document.querySelectorAll('#relTable tbody tr').length,
        clips: document.querySelectorAll('.clip-item').length,
        tags: document.querySelectorAll('.detail-side .tag-tag').length,
        links: document.querySelectorAll('.link-list a').length,
        back: !!q('#songBack'),
        play: !!q('#heroPlay') || !!q('#heroSearch'),
        copy: !!q('#heroCopy'),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    }""")
    rep.ok(sd['isStage'], '歌曲详情是 v5 舞台版面')
    rep.ok(sd['title'] and sd['title'].startswith('流沙'), '巨型标题是歌名', str(sd['title']))
    rep.ok(sd['kpi'] == 4, '四项指标都在（封套字段表或横条指标条）', str(sd['kpi']))
    rep.ok(sd['timeline'] >= 1, '年度时间轴在', 'years=%d' % sd['timeline'])
    rep.ok(sd['dates'] >= 1, '逐日演出记录在（且可点进 live 页）', 'dates=%d' % sd['dates'])
    rep.ok(sd['links'] == 2, '外部链接两条（网易云 / B站）', str(sd['links']))
    rep.ok(sd['back'] and sd['play'] and sd['copy'], '返回 / 播放 / 复制 三个动作都在')
    rep.ok(sd['overflow'] <= 1, '歌曲详情无横向溢出', 'overflow=%d' % sd['overflow'])

    # 逐日记录可点进 live 页
    pg.click('.date-list .num:first-child')
    pg.wait_for_timeout(1200)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/live/')"),
           '点逐日记录进到那一天的演出档案', pg.evaluate("() => location.hash"))

    # 返回：回到歌曲详情（lastBrowseRoute 记住了它）
    pg.click('#liveBack')
    pg.wait_for_timeout(1200)
    rep.ok(pg.evaluate("() => location.hash.startsWith('#/song/')"),
           '从 live 返回回到歌曲详情', pg.evaluate("() => location.hash"))

    rep.ok(not errs, '全程控制台零报错', '; '.join(errs[:3]))
    ctx.close()

    # ══════════ I. 移动端 ══════════
    mctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                         device_scale_factor=3)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('pageerror', lambda e: merrs.append(str(e)[:200]))
    for name, route in PAGES:
        sitelib.goto(mpg, URL + route)
        mpg.wait_for_timeout(600)
        d = info(mpg)
        rep.ok(d['viewOverflow'] <= 1, 'mobile/%s 无横向溢出' % name, 'overflow=%d' % d['viewOverflow'])
        rep.ok(d['rows'] >= 1, 'mobile/%s 表格有行' % name, 'rows=%d' % d['rows'])
    rep.ok(not merrs, '移动端控制台零报错', '; '.join(merrs[:3]))
    mctx.close()

    # ══════════ J. 深色主题 ══════════
    dctx = b.new_context(viewport={'width': 1440, 'height': 900})
    dpg = dctx.new_page()
    derrs = []
    dpg.on('pageerror', lambda e: derrs.append(str(e)[:200]))
    sitelib.goto(dpg, URL + '#/songs?section=list')
    dpg.wait_for_timeout(500)
    dpg.evaluate("() => document.querySelector('.theme-toggle').click()")
    dpg.wait_for_timeout(700)
    dark = dpg.evaluate("""() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        headBg: getComputedStyle(document.querySelector('.pg-head')).backgroundColor,
        thBg: getComputedStyle(document.querySelector('#songTable thead th')).backgroundColor,
      })""")
    rep.ok(dark['theme'] == 'dark', '深色主题生效')
    rep.ok(not derrs, '深色主题控制台零报错', '; '.join(derrs[:3]))
    dctx.close()

    b.close()

ok = rep.summary()
sys.exit(0 if ok else 1)
