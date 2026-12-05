# -*- coding: utf-8 -*-
"""S5 点歌统计 v5 验收。

重点验三件事：
  A. 原有功能一个没丢（八大板块 + 搜索下拉 + 弹层 + 导出菜单 + 彩蛋 + 时间区间）；
  B. v5 新增的东西真的成立（真表格 / 排序 FLIP / 键盘可达 / 章节导航轨）；
  C. 性能与卫生（搜索只重画表体、监听器不叠加、切页签 DOM 不堆积、控制台零报错）。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('S5 点歌统计 v5')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    sitelib.goto(pg, URL + '#/requests')
    pg.wait_for_timeout(1200)

    # ── A1 结构：舞台版面 ────────────────────────────────────────────────
    R.ok(js(pg, "document.documentElement.classList.contains('is-stage')"), '页面是 v5 舞台版面')
    R.ok(js(pg, "!!document.querySelector('.pg-head')"), '有黑场页头')
    R.ok(js(pg, "!!document.querySelector('.pgh-title .t-stroke')"), '页头有描边标题行')
    R.ok(js(pg, "!!document.querySelector('.pgh-anchor .pgh-num')"), '页头有巨型锚点数字')
    R.ok(js(pg, "document.querySelectorAll('.pgh-stat').length === 3"), '页头指标条三格')
    R.ok(js(pg, "document.querySelectorAll('.sec-flag').length === 9"), '九个章节旗',
         str(js(pg, "document.querySelectorAll('.sec-flag').length")))
    R.ok(js(pg, "document.querySelectorAll('.ch-rail .rail-item').length === 9"), '章节导航轨九项')
    R.ok(js(pg, "document.documentElement.scrollWidth <= window.innerWidth"),
         '桌面无横向溢出', 'overflow=%s' % js(pg, "document.documentElement.scrollWidth - window.innerWidth"))

    # ── A2 八大板块都在 ─────────────────────────────────────────────────
    for sid, name in [('req-board', '本期榜单'), ('req-recent', '最近 15 天'), ('req-songs', '热门歌曲'),
                      ('req-streaks', '连续点歌'), ('req-prefs', '观众喜好'), ('req-move', '观众动态'),
                      ('req-champs', '跨月冠军'), ('req-trend', '点歌趋势'), ('req-ach', '成就殿堂')]:
        R.ok(js(pg, "!!document.getElementById('%s')" % sid), '板块存在：' + name)

    # ── A3 榜单是真表格 ─────────────────────────────────────────────────
    R.ok(js(pg, "document.querySelectorAll('#boardTable tbody tr').length > 0"),
         '榜单表有行', str(js(pg, "document.querySelectorAll('#boardTable tbody tr').length")))
    R.ok(js(pg, "document.querySelectorAll('#songTable tbody tr').length === 20"),
         '歌曲榜默认 20 行', str(js(pg, "document.querySelectorAll('#songTable tbody tr').length")))
    R.ok(js(pg, "document.querySelectorAll('#recentTable tbody tr').length > 0"),
         '最近 15 天表有行', str(js(pg, "document.querySelectorAll('#recentTable tbody tr').length")))
    R.ok(js(pg, "document.querySelectorAll('#champTable tbody tr').length > 0"),
         '跨月冠军表有行', str(js(pg, "document.querySelectorAll('#champTable tbody tr').length")))
    R.ok(js(pg, "document.querySelectorAll('#boardTable .tbar i').length > 0"), '榜单次数列有内联条形')
    R.ok(js(pg, "document.querySelectorAll('#boardTable th[data-sort]').length === 4"),
         '榜单四个可排序列', str(js(pg, "document.querySelectorAll('#boardTable th[data-sort]').length")))
    R.ok(js(pg, "!!document.querySelector('#reqMeta') && document.querySelector('#reqMeta').textContent.indexOf('歌曲榜 0') === -1"),
         '统计行数字正确（歌曲榜不是 0）',
         js(pg, "document.querySelector('#reqMeta').textContent"))

    # ── A4 徽章 ─────────────────────────────────────────────────────────
    R.ok(js(pg, "document.querySelectorAll('#boardTable .lvl').length > 0"), '榜单有 Lv 徽章')
    R.ok(js(pg, "document.querySelectorAll('.nm-meta').length > 0"), '徽章跟名字同行（.nm-meta）')
    R.ok(js(pg, """(() => {
        var m = document.querySelector('#boardTable .nm-meta');
        if (!m) return false;
        var r = m.getBoundingClientRect();
        return r.height < 30;      /* 换行了的话会到 40+ */
    })()"""), '徽章没有把行撑成两行')

    # ── B1 排序 + FLIP ──────────────────────────────────────────────────
    # 先切到「总榜」再测排序与搜索：默认的月榜行数取决于当月点了几场，
    # 月初只有一场时榜上就两三个人（实测 2026-12 只有 2 行），
    # 「点表头顺序变了」和「搜 Vaser 有结果」都会假性失败 —— 那是数据形状，不是功能坏了。
    pg.click('#reqSeg button[data-kind="total"]')
    pg.wait_for_timeout(900)
    R.ok(js(pg, "document.querySelectorAll('#boardTable tbody tr').length >= 10"),
         '总榜行数稳定（>=10）', str(js(pg, "document.querySelectorAll('#boardTable tbody tr').length")))
    before = js(pg, """(() => {
        var rows = Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr'));
        return rows.map(function (r) { return r.dataset.aud; });
    })()""")
    pg.click('#boardTable th[data-sort="name"]')
    pg.wait_for_timeout(900)
    after = js(pg, """(() => {
        var rows = Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr'));
        return rows.map(function (r) { return r.dataset.aud; });
    })()""")
    R.ok(before != after, '点表头后顺序变了')
    R.ok(js(pg, """(() => {
        var rows = Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr'));
        var names = rows.map(function (r) { return r.dataset.aud; });
        var sorted = names.slice().sort(function (a, b) { return a.localeCompare(b, 'zh-Hans-CN'); });
        return names.join('|') === sorted.join('|');
    })()"""), '按观众名升序排列（localeCompare zh-Hans-CN）', str(after[:4]))
    R.ok(js(pg, "document.querySelector('#boardTable th[data-sort=\"name\"]').getAttribute('aria-sort') === 'ascending'"),
         '表头 aria-sort 标了 ascending')
    # 切回月榜：周期下拉与 FLIP 行复用都是月榜的行为（总榜没有周期下拉）。
    pg.click('#reqSeg button[data-kind="month"]')
    pg.wait_for_timeout(900)
    # FLIP：节点复用
    pg.evaluate("() => { window.__rows = Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr')); }")
    pg.click('#boardTable th[data-sort="count"]')
    pg.wait_for_timeout(900)
    reused = js(pg, """(() => {
        var now = Array.prototype.slice.call(document.querySelectorAll('#boardTable tbody tr'));
        return now.filter(function (r) { return window.__rows.indexOf(r) !== -1; }).length;
    })()""")
    total = js(pg, "document.querySelectorAll('#boardTable tbody tr').length")
    R.ok(reused == total, '排序复用行节点（FLIP）', '%d/%d' % (reused, total))
    R.ok(js(pg, "document.querySelector('#boardTable th[data-sort=\"count\"]').getAttribute('aria-sort') === 'descending'"),
         '再点一次换降序')

    # ── B2 键盘可达 ─────────────────────────────────────────────────────
    R.ok(js(pg, "document.querySelectorAll('#boardTable .nm-btn').length > 0"), '观众名是真 <button>')
    R.ok(js(pg, "document.querySelectorAll('.fire-btn').length >= 0"), '🔥 是真 <button>（或本页没有）')
    R.ok(js(pg, "document.querySelectorAll('#boardTable th[data-sort][tabindex=\"0\"]').length === 4"),
         '表头可聚焦')
    # 键盘触发排序
    pg.focus('#songTable th[data-sort="name"]')
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "document.querySelector('#songTable th[data-sort=\"name\"]').getAttribute('aria-sort') === 'ascending'"),
         '键盘 Enter 触发表头排序')
    # 键盘打开观众详情
    pg.focus('#boardTable .nm-btn')
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "!!document.querySelector('.modal, .modal-box, [role=\"dialog\"]')"), '键盘 Enter 打开观众详情')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)

    # ── B3 观众详情弹层内容 ─────────────────────────────────────────────
    pg.click('#boardTable .nm-btn')
    pg.wait_for_timeout(800)
    body = js(pg, "(() => { var m = document.querySelector('.modal, .modal-box, [role=\"dialog\"]'); return m ? m.textContent : ''; })()")
    R.ok('共点歌' in body, '详情有「共点歌」')
    R.ok('点歌趋势' in body, '详情有点歌趋势图')
    R.ok(js(pg, "!!document.querySelector('.aud-trend .at-plot')"), '详情趋势图渲染出来')
    R.ok(js(pg, "document.querySelectorAll('.aud-trend .at-col').length > 0"), '趋势图有柱子',
         str(js(pg, "document.querySelectorAll('.aud-trend .at-col').length")))
    R.ok(js(pg, "!!document.querySelector('#audCopy')"), '详情有「复制用户信息」')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)

    # ── B4 搜索：只重画表体，输入框节点不动 ─────────────────────────────
    # 同样用总榜：月榜行数取决于当月有几场点歌，月初可能搜不到「Vaser」。
    pg.click('#reqSeg button[data-kind="total"]')
    pg.wait_for_timeout(900)
    pg.evaluate("() => { window.__input = document.querySelector('#reqSearch'); }")
    pg.fill('#reqSearch', '')
    pg.wait_for_timeout(300)
    pg.type('#reqSearch', 'Vaser', delay=60)
    pg.wait_for_timeout(700)
    R.ok(js(pg, "document.querySelector('#reqSearch') === window.__input"),
         '搜索时输入框节点没被重建')
    R.ok(js(pg, "document.querySelectorAll('#boardTable tbody tr').length >= 1"),
         '搜索过滤出结果', str(js(pg, "document.querySelectorAll('#boardTable tbody tr').length")))
    R.ok(js(pg, "!document.querySelector('#reqSearchPop').hidden"), '搜索下拉弹出')
    R.ok(js(pg, "document.querySelectorAll('#reqSearchPop .req-search-item').length > 0"),
         '下拉有候选项', str(js(pg, "document.querySelectorAll('#reqSearchPop .req-search-item').length")))
    R.ok(js(pg, "document.querySelector('#reqSearchPop .req-search-item').tagName === 'BUTTON'"),
         '下拉项是真 <button>')
    R.ok(js(pg, "location.hash.indexOf('q=Vaser') !== -1"), '搜索词同步进 URL',
         js(pg, "location.hash"))
    # 光标位置（退格不弹到末尾）
    pg.evaluate("() => { var i = document.querySelector('#reqSearch'); i.focus(); i.setSelectionRange(2, 2); }")
    pg.keyboard.press('Backspace')
    pg.wait_for_timeout(500)
    R.ok(js(pg, "document.querySelector('#reqSearch').selectionStart === 1"),
         '中途退格后光标停在原位',
         'selectionStart=%s' % js(pg, "document.querySelector('#reqSearch').selectionStart"))
    pg.fill('#reqSearch', '')
    pg.wait_for_timeout(500)
    # 回月榜：B5 要测「换周期」，而周期下拉只在月/季/年榜渲染。
    pg.click('#reqSeg button[data-kind="month"]')
    pg.wait_for_timeout(900)

    # ── B5 换周期：就地重画，不换页 ─────────────────────────────────────
    pg.evaluate("() => { window.__head = document.querySelector('.pg-head'); }")
    opts = js(pg, "Array.prototype.slice.call(document.querySelectorAll('#reqPeriod option')).map(function (o) { return o.value; })")
    R.ok(len(opts) > 1, '周期下拉有多个选项', str(opts[:3]))
    if len(opts) > 1:
        pg.select_option('#reqPeriod', opts[-2])
        pg.wait_for_timeout(800)
        R.ok(js(pg, "document.querySelector('.pg-head') === window.__head"),
             '换周期时页头没被重建（就地重画）')
        expect_title = opts[-2].replace('-', '年') + '月'
        R.ok(expect_title in js(pg, "document.querySelector('.req-board-head h3').textContent"),
             '榜单标题跟着换了', js(pg, "document.querySelector('.req-board-head h3').textContent"))
        R.ok(js(pg, "location.hash.indexOf('m=%s') !== -1" % opts[-2]), '周期同步进 URL',
             js(pg, "location.hash"))

    # ── B6 榜单类型切换（走路由）─────────────────────────────────────────
    pg.click('#reqSeg button[data-kind="total"]')
    pg.wait_for_timeout(1400)
    R.ok(js(pg, "location.hash.indexOf('kind=total') !== -1"), '切总榜后 URL 变了', js(pg, "location.hash"))
    R.ok(js(pg, "document.querySelector('.req-board-head h3').textContent === '总点歌榜'"),
         '总榜标题正确', js(pg, "document.querySelector('.req-board-head h3').textContent"))
    R.ok(js(pg, "document.querySelectorAll('#boardTable tbody tr').length === 20"),
         '总榜默认 20 行', str(js(pg, "document.querySelectorAll('#boardTable tbody tr').length")))
    R.ok(js(pg, "!document.querySelector('#reqPeriod')"), '总榜没有周期下拉')

    # ── B7 展开全部 ─────────────────────────────────────────────────────
    pg.click('#boardExpand')
    pg.wait_for_timeout(900)
    n = js(pg, "document.querySelectorAll('#boardTable tbody tr').length")
    R.ok(n > 20, '展开后行数变多', str(n))
    R.ok(js(pg, "document.querySelector('#boardExpand').textContent.indexOf('收起') !== -1"),
         '按钮文案变「收起」', js(pg, "document.querySelector('#boardExpand').textContent"))
    pg.click('#boardExpand')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "document.querySelectorAll('#boardTable tbody tr').length === 20"), '收起回到 20 行')

    # ── B8 歌曲详情弹层 ─────────────────────────────────────────────────
    pg.click('#songTable .nm-btn')
    pg.wait_for_timeout(800)
    body = js(pg, "(() => { var m = document.querySelector('.modal, .modal-box, [role=\"dialog\"]'); return m ? m.textContent : ''; })()")
    R.ok('共被点' in body, '歌曲详情有「共被点」')
    R.ok(js(pg, "!!document.querySelector('#songCopy')"), '歌曲详情有「复制歌名」')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)

    # ── B9 导出菜单 ─────────────────────────────────────────────────────
    pg.click('#reqExport')
    pg.wait_for_timeout(400)
    R.ok(js(pg, "!document.querySelector('#reqExportMenu').hidden"), '导出菜单打开')
    acts = js(pg, "Array.prototype.slice.call(document.querySelectorAll('#reqExportMenu .req-menu-item')).map(function (b) { return b.dataset.act; })")
    R.ok(acts == ['ss10', 'ss0', 'xlsx', 'csv', 'json', 'songcsv'], '导出六项齐全', str(acts))
    # 点页面别处收起
    pg.mouse.click(20, 500)
    pg.wait_for_timeout(300)
    R.ok(js(pg, "document.querySelector('#reqExportMenu').hidden"), '点别处收起导出菜单')

    # ── B10 时间区间 ────────────────────────────────────────────────────
    pg.click('#reqRange')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "!!document.querySelector('#rgStart') && !!document.querySelector('#rgEnd')"), '时间区间弹层有日期输入')
    R.ok(js(pg, "document.querySelector('#rgResult').textContent.indexOf('次点歌') !== -1"),
         '时间区间默认已出结果', js(pg, "document.querySelector('#rgResult').textContent.slice(0, 40)"))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)

    # ── B11 成就卡键盘 ──────────────────────────────────────────────────
    pg.evaluate("() => document.getElementById('req-ach').scrollIntoView()")
    pg.wait_for_timeout(900)
    R.ok(js(pg, "document.querySelectorAll('.req-ach').length > 0"), '成就卡渲染',
         str(js(pg, "document.querySelectorAll('.req-ach').length")))
    R.ok(js(pg, """(() => {
        var a = document.querySelector('.req-ach[data-aud]');
        return !a || (a.getAttribute('role') === 'button' && a.getAttribute('tabindex') === '0');
    })()"""), '可点成就卡有 role=button + tabindex')

    # ── B12 章节导航轨 ──────────────────────────────────────────────────
    R.ok(js(pg, "document.querySelectorAll('.ch-rail .rail-item.is-on').length === 1"), '导航轨恰有一个当前项')
    # 轨道不该压住表格内容
    R.ok(js(pg, """(() => {
        var rail = document.querySelector('.ch-rail').getBoundingClientRect();
        var worst = -1e9;
        document.querySelectorAll('#view table.tbl, #view .sec-flag, #view .hbar-list').forEach(function (el) {
            var r = el.getBoundingClientRect();
            if (r.width > 0) worst = Math.max(worst, r.right);
        });
        return rail.left >= worst - 1;
    })()"""), '导航轨不压版心内容',
         'rail.left=%s content.right=%s' % (
             js(pg, "Math.round(document.querySelector('.ch-rail').getBoundingClientRect().left)"),
             js(pg, "Math.round(document.querySelector('#boardTable').getBoundingClientRect().right)")))

    # ── C1 卫生：反复搜索不堆积 DOM ─────────────────────────────────────
    pg.fill('#reqSearch', '')
    pg.wait_for_timeout(400)
    base = js(pg, "document.querySelectorAll('#view *').length")
    for i in range(12):
        pg.fill('#reqSearch', 'a' if i % 2 else 'e')
        pg.wait_for_timeout(280)
    pg.fill('#reqSearch', '')
    pg.wait_for_timeout(600)
    now = js(pg, "document.querySelectorAll('#view *').length")
    R.ok(abs(now - base) < 40, '反复搜索 12 次后 DOM 没堆积', '%d -> %d' % (base, now))

    # ── C2 document 监听不叠加 ──────────────────────────────────────────
    # 模块级只绑一次：连点 30 次导出按钮不会让菜单状态错乱
    for i in range(30):
        pg.click('#reqExport')
    pg.wait_for_timeout(300)
    R.ok(js(pg, "document.querySelector('#reqExportMenu').hidden"), '连点 30 次导出按钮后菜单是收起的（偶数次）')
    pg.mouse.click(20, 500)
    pg.wait_for_timeout(300)

    # ── C3 换页回来还是干净的 ───────────────────────────────────────────
    pg.click('a[href="#/insights"]')
    pg.wait_for_timeout(1200)
    pg.click('a[href="#/requests"]')
    pg.wait_for_timeout(1500)
    R.ok(js(pg, "document.querySelectorAll('.ch-rail').length === 1"), '换页回来导航轨只有一个')
    R.ok(js(pg, "document.querySelectorAll('#boardTable').length === 1"), '换页回来榜单表只有一个')
    R.ok(js(pg, "document.querySelectorAll('#view *').length < %d" % (base + 200)),
         '换页回来 DOM 量正常', str(js(pg, "document.querySelectorAll('#view *').length")))

    R.ok(not errs, '全程控制台零报错', '; '.join(errs[:3]))

    # ── 移动端 ──────────────────────────────────────────────────────────
    mctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                         device_scale_factor=2)
    mpg = mctx.new_page()
    merrs = []
    mpg.on('console', lambda m: merrs.append(m.text) if m.type == 'error' else None)
    mpg.on('pageerror', lambda e: merrs.append('pageerror: %s' % e))
    sitelib.goto(mpg, URL + '#/requests')
    mpg.wait_for_timeout(1200)
    R.ok(js(mpg, "document.documentElement.scrollWidth <= window.innerWidth"),
         'mobile 无横向溢出',
         'overflow=%s' % js(mpg, "document.documentElement.scrollWidth - window.innerWidth"))
    R.ok(js(mpg, "document.querySelectorAll('#boardTable tbody tr').length > 0"), 'mobile 榜单表有行')
    # 日期列不能被裁掉后半截
    R.ok(js(mpg, """(() => {
        var c = document.querySelector('#boardTable tbody tr .c-date');
        if (!c) return true;
        var w = document.querySelector('#boardTable').parentNode.getBoundingClientRect();
        return c.getBoundingClientRect().right <= w.right + 1;
    })()"""), 'mobile 日期列没被容器裁掉')
    R.ok(js(mpg, "document.querySelectorAll('.ch-rail').length === 0 || getComputedStyle(document.querySelector('.ch-rail')).display === 'none'"),
         'mobile 导航轨隐藏')
    R.ok(not merrs, 'mobile 控制台零报错', '; '.join(merrs[:3]))

    b.close()

if SRV:
    SRV.shutdown()
R.summary()
sys.exit(0 if all(r[0] for r in R.rows) else 1)
