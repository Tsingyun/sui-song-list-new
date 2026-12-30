# -*- coding: utf-8 -*-
"""S8 验收：年度回顾 + 分享卡片。

  A. 年度回顾：路由 / 页头 / 六章节 / 数据正确性 / 年份切换
  B. 分享卡片：年度卡 + 歌曲卡，Canvas 尺寸与非空白、预览弹层、下载
  C. 卫生与移动端
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('S8 年度回顾 / 分享卡片')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    # ══════════════════════ A. 年度回顾 ══════════════════════
    sitelib.goto(pg, URL + '#/review')
    pg.wait_for_timeout(1400)

    R.ok(js(pg, "document.documentElement.classList.contains('is-stage')"), '年度回顾是 v5 舞台版面')
    R.ok(js(pg, "!!document.querySelector('.pg-head .pgh-title .t-stroke')"), '页头有描边标题行')
    R.ok(js(pg, "(document.querySelector('.pgh-no')||{}).textContent") == 'YEAR IN REVIEW',
         '档案标识是 YEAR IN REVIEW')

    years = js(pg, "window.SUIYear.years()")
    R.ok(len(years) >= 4, '年份列表（%s）' % ' / '.join(years))
    cur = js(pg, "window.SUIYear.data(window.SUIYear.years().slice(-1)[0]).year")
    R.ok(js(pg, "location.hash.indexOf('#/review') === 0"), '默认落在最新年份（%s）' % cur)

    ids = js(pg, "Array.from(document.querySelectorAll('.pg-sec')).map(s => s.id)")
    R.ok(ids == ['rv-num', 'rv-hl', 'rv-rhythm', 'rv-top', 'rv-debut', 'rv-req'],
         '六个章节顺序正确（%s）' % '/'.join(ids))
    R.ok(js(pg, "document.querySelectorAll('.pg-sec > .sec-flag').length") == 6, '六个章节旗')

    # ── 数据正确性：页面上显示的数字必须等于从 dates 现算的结果 ──
    yd = js(pg, "window.SUIYear.data(%s)" % cur)
    R.ok(js(pg, "document.querySelector('.pgh-num').textContent.replace(/,/g, '')") == str(yd['perf']),
         '锚点数字 = 该年演唱次数（%d）' % yd['perf'])
    R.ok(js(pg, "document.querySelectorAll('.kpi > div').length") == 4, '指标条四格')
    kpi = js(pg, "Array.from(document.querySelectorAll('.kpi b')).map(b => b.textContent.replace(/,/g, ''))")
    R.ok(kpi == [str(yd['perf']), str(yd['dayCount']), str(len(yd['debuts'])), str(yd['artistCount'])],
         '指标条数字与现算一致（%s）' % '/'.join(kpi))

    # 年度之最
    ncard = js(pg, "document.querySelectorAll('.rv-card').length")
    R.ok(ncard == 4, '年度之最 4 张卡（实得 %d）' % ncard)
    R.ok(js(pg, "document.querySelector('.rv-card .rv-v').textContent") == yd['topSongs'][0]['s']['name'],
         '「唱得最多」是该年第一（%s）' % yd['topSongs'][0]['s']['name'])
    R.ok(js(pg, "!!document.querySelector('.rv-card .rv-no')"), '卡片有编号')

    # 月度节奏
    R.ok(js(pg, "document.querySelectorAll('.rv-m').length") == 12, '月度柱 12 根')
    R.ok(js(pg, "document.querySelectorAll('.rv-m.is-zero').length") < 12, '不是全部为零')
    ms = js(pg, "Array.from(document.querySelectorAll('.rv-m b')).map(b => parseInt(b.textContent, 10))")
    expect = [yd['months'].get(str(m), yd['months'].get(m, 0)) for m in range(1, 13)]
    R.ok(ms == expect, '12 个月数字与现算一致')
    R.ok(js(pg, "Array.from(document.querySelectorAll('.rv-m')).reduce((a, m) => a + parseInt(m.querySelector('b').textContent, 10), 0)")
         == yd['perf'], '12 个月相加 = 全年演唱次数')
    # 柱图在首屏下方，IntersectionObserver 要滚到才触发 —— 先滚过去再断言
    pg.evaluate("document.querySelector('.rv-months').scrollIntoView({block: 'center'})")
    pg.wait_for_timeout(700)
    R.ok(js(pg, "document.querySelectorAll('.rv-months.fx-in').length") == 1, '滚到眼前时柱图触发入场（fx-in）')
    R.ok(js(pg, "getComputedStyle(document.querySelector('.rv-m:not(.is-zero) i u')).transform") != 'matrix(1, 0, 0, 0, 0, 0)',
         '柱子已经长出来（不是 scaleY(0)）')
    pg.evaluate("window.scrollTo(0, 0)")
    pg.wait_for_timeout(300)

    # 年度歌单
    nrows = js(pg, "document.querySelectorAll('#rvTable tbody tr').length")
    R.ok(nrows == min(30, len(yd['topSongs'])), '年度歌单行数（%d）' % nrows)
    R.ok(js(pg, "document.querySelectorAll('#rvTable [data-wish]').length") == nrows, '每行都有想听按钮')
    playable = [r['s']['name'] for r in yd['topSongs'][:30]
                if any(c.get('live', '').startswith(cur + '-') for c in r['s'].get('bili', []))]
    R.ok(js(pg, "Array.from(document.querySelectorAll('#rvTable [data-play]'), b=>b.dataset.play)") == playable,
         '仅有当年录播的曲目提供直接播放，顺序与榜单一致')
    R.ok(js(pg, "document.querySelectorAll('#rvTable .rv-other').length") == nrows-len(playable),
         '缺少当年录播的行均有其他入口')
    top = js(pg, "Array.from(document.querySelectorAll('#rvTable tbody tr .col-count')).map(td => parseInt(td.dataset.v, 10))")
    R.ok(top == sorted(top, reverse=True), '按该年次数降序')
    R.ok(js(pg, "document.querySelector('#rvTable tbody tr .col-name a').getAttribute('href').indexOf('#/song/') === 0"),
         '歌名链接指向 #/song/')
    # 名次列必须是 1..N 的连续整数（FX.fill 的 build 回调不传位置，曾出过 NaN）
    idx = js(pg, "Array.from(document.querySelectorAll('#rvTable tbody tr .col-idx')).map(td => td.textContent)")
    R.ok(idx == [str(i + 1) for i in range(nrows)], '名次列是 1..%d 的连续整数（首项 %s）' % (nrows, idx[0] if idx else '-'))

    # 年度首唱
    ndeb = js(pg, "document.querySelectorAll('.rv-debut').length")
    R.ok(ndeb == min(60, len(yd['debuts'])), '年度首唱卡片数（%d）' % ndeb)
    R.ok(js(pg, """(() => { const d = Array.from(document.querySelectorAll('.rv-debut em'))
                              .map(e => e.textContent.replace(/\\./g, '-'));
                            return d.length === 0 || d.every(x => x.slice(0, 4) === '%s'); })()""" % cur),
         '首唱日期全部落在该年')

    # 年度点歌
    if yd['reqTotal']:
        R.ok(js(pg, "document.querySelector('.rv-req-top b').textContent") == yd['topAud'][0]['name'],
             '年度点歌王（%s）' % yd['topAud'][0]['name'])
        R.ok(js(pg, "document.querySelectorAll('.rv-req-list li').length") == len(yd['topAud']),
             '点歌榜行数（%d）' % len(yd['topAud']))
    else:
        R.ok(js(pg, "!!document.querySelector('#rv-req .rv-none')"), '无点歌时给空态文案')

    # 年份切换
    if len(years) >= 2:
        prev = years[-2]
        pg.click('a[href*="y=%s"]' % prev)
        pg.wait_for_timeout(1100)
        R.ok(js(pg, "location.hash.indexOf('y=%s') !== -1" % prev), '点「← 年份」切到 %s' % prev)
        R.ok(js(pg, "window.SUIYear.data('%s').year === '%s'" % (prev, prev)), '页面数据跟着换年')
        yd2 = js(pg, "window.SUIYear.data(%s)" % prev)
        # 锚点数字有 outExpo 滚动动画，1100ms 可能还没落定 —— 先比 data-count（不依赖动画），
        # 再等动画走完比文本
        R.ok(js(pg, "document.querySelector('.pgh-num').getAttribute('data-count')") == str(yd2['perf']),
             '换年后锚点 data-count 跟着变（%d）' % yd2['perf'])
        pg.wait_for_timeout(1600)
        R.ok(js(pg, "document.querySelector('.pgh-num').textContent.replace(/,/g, '')") == str(yd2['perf']),
             '换年后锚点数字滚到位（%d）' % yd2['perf'])
        pg.click('a[href*="y=%s"]' % cur)
        pg.wait_for_timeout(900)
        R.ok(js(pg, "location.hash.indexOf('y=%s') !== -1" % cur), '再点「年份 →」切回来')

    # 直链带参数
    sitelib.goto(pg, URL + '#/review?y=' + years[0])
    pg.wait_for_timeout(1100)
    R.ok(js(pg, "window.SUIYear.data('%s').year === '%s'" % (years[0], years[0])),
         '直链 ?y=%s 生效' % years[0])
    sitelib.goto(pg, URL + '#/review?y=1999')
    pg.wait_for_timeout(1100)
    R.ok(js(pg, "!!document.querySelector('.pg-head')"), '非法年份回退到最新年而不是白屏')

    # ══════════════════════ B. 分享卡片 ══════════════════════
    sitelib.goto(pg, URL + '#/review?y=' + cur)
    pg.wait_for_timeout(1300)
    R.ok(js(pg, "!!document.getElementById('rvCard')"), '页头有「生成年度卡片」按钮')
    pg.click('#rvCard')
    pg.wait_for_timeout(1400)
    R.ok(js(pg, "!!document.querySelector('.overlay .card-pop')"), '点按钮弹出卡片预览')
    R.ok(js(pg, "!!document.getElementById('cardDl')"), '有下载按钮')
    cv = js(pg, """(() => { const c = document.querySelector('.card-cv canvas');
                          return c ? { w: c.width, h: c.height } : null; })()""")
    R.ok(cv and cv['w'] == 1080 and cv['h'] == 1350, 'Canvas 是 1080×1350（%s）' % cv)

    # 非空白：采样若干像素，四角应是黑场底、顶边应是绯红线
    px = js(pg, """(() => { const c = document.querySelector('.card-cv canvas');
                          const g = c.getContext('2d');
                          const at = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data).slice(0, 3).join(',');
                          return { top: at(540, 2), corner: at(20, 1340), mid: at(540, 600) }; })()""")
    R.ok(px['top'] == '217,84,74', '卡片顶边是绯红线（%s）' % px['top'])
    R.ok(px['corner'].startswith('18,18,17'), '卡片底色是黑场（%s）' % px['corner'])
    R.ok(len(set(px.values())) >= 2, '卡片不是一片纯色（%s）' % px)
    R.ok(js(pg, "document.querySelector('.card-cv canvas').getBoundingClientRect().width > 200"),
         '预览里的 canvas 有可见宽度')

    # 下载：toBlob 能出图（画布没被跨域图染脏）
    blob = js(pg, """new Promise(res => { const c = document.querySelector('.card-cv canvas');
                                        c.toBlob(b => res(b ? b.size : 0), 'image/png'); })""")
    R.ok(blob and blob > 20000, 'toBlob 能导出 PNG（%d 字节）' % (blob or 0))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)
    R.ok(js(pg, "document.querySelectorAll('.overlay').length") == 0, 'Esc 关掉预览')

    # 歌曲卡片
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(1100)
    first = js(pg, "document.querySelector('#songTable .col-name a').getAttribute('href')")
    pg.evaluate("location.hash = %s" % __import__('json').dumps(first))
    pg.wait_for_timeout(1300)
    R.ok(js(pg, "!!document.getElementById('heroCard')"), '歌曲详情有「生成卡片」按钮')
    pg.click('#heroCard')
    pg.wait_for_timeout(1400)
    R.ok(js(pg, "!!document.querySelector('.card-cv canvas')"), '弹出歌曲卡片')
    R.ok(js(pg, "document.querySelector('.card-cv canvas').width") == 1080, '歌曲卡也是 1080 宽')
    sblob = js(pg, """new Promise(res => { const c = document.querySelector('.card-cv canvas');
                                          c.toBlob(b => res(b ? b.size : 0), 'image/png'); })""")
    R.ok(sblob and sblob > 20000, '歌曲卡 toBlob 能导出（%d 字节）' % (sblob or 0))
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)

    # 洞察页有入口
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(1100)
    R.ok(js(pg, "!!document.querySelector('.pgh-actions a[href*=\"review\"]')"), '洞察页有年度回顾入口')

    # ══════════════════════ C. 卫生 ══════════════════════
    R.ok(not errs, '全程无控制台报错（%d 条）' % len(errs))
    if errs:
        for e in errs[:6]:
            print('      ' + e)
    ctx.close()

    # ══════════════════════ 移动端 ══════════════════════
    mctx = b.new_context(viewport={'width': 390, 'height': 844},
                         is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = mctx.new_page()
    merrs = []
    mp.on('console', lambda m: merrs.append(m.text) if m.type == 'error' else None)
    mp.on('pageerror', lambda e: merrs.append('pageerror: %s' % e))

    sitelib.goto(mp, URL + '#/review')
    mp.wait_for_timeout(1400)
    R.ok(js(mp, "document.documentElement.scrollWidth <= window.innerWidth + 1"),
         '移动端年度回顾无横向溢出')
    R.ok(js(mp, "document.querySelectorAll('.rv-m').length") == 12, '移动端仍是 12 根柱')
    R.ok(js(mp, "document.querySelectorAll('.rv-card').length") == 4, '移动端四张之最卡')
    R.ok(js(mp, "document.querySelector('#rvTable').getBoundingClientRect().right <= window.innerWidth + 1"),
         '移动端年度歌单不超出视口')

    mp.click('#rvCard')
    # 卡片的 canvas 是 click 之后才绘制的，固定 1400ms 在机器负载高时会不够
    # （实测偶发：canvas 还是 null，下一行的 rect 断言直接抛 TypeError）。
    # 改成先等节点出现，再留一小段给绘制落定；等不到也不失败，交给下面的断言报。
    try:
        mp.wait_for_selector('.card-cv canvas', timeout=8000)
    except Exception:
        pass
    mp.wait_for_timeout(400)
    R.ok(js(mp, "!!document.querySelector('.card-cv canvas')"), '移动端能生成卡片')
    R.ok(js(mp, "(() => { const c = document.querySelector('.card-cv canvas');"
                " return !!c && c.getBoundingClientRect().right <= window.innerWidth + 1; })()"),
         '移动端卡片预览不超出视口')

    R.ok(not merrs, '移动端无控制台报错（%d 条）' % len(merrs))
    if merrs:
        for e in merrs[:6]:
            print('      ' + e)
    mctx.close()
    b.close()

R.summary()
sys.exit(0 if all(r[0] for r in R.rows) else 1)
