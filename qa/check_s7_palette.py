# -*- coding: utf-8 -*-
"""S7 验收：⌘K 全局检索 / 我的档案（想听清单）/ 播放队列。

  A. 检索面板：快捷键 / 按钮 / 过滤 / 键盘导航 / 只重画结果区 / 跳转
  B. 想听清单：按钮 / localStorage / 徽章 / 我的档案页 / 排序 / 移除 / 清空
  C. 播放队列：点播放入队 / 下一首 / 上一首禁用态
  D. 卫生与移动端
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('S7 全局检索 / 我的档案 / 播放队列')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    ctx = b.new_context(viewport={'width': 1600, 'height': 1000})
    pg = ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: %s' % e))

    # ══════════════════════ A. 检索面板 ══════════════════════
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(900)

    R.ok(js(pg, "!!document.getElementById('globalSearch')"), '顶栏有检索入口')
    R.ok(js(pg, "!!document.getElementById('globalSearch').querySelector('svg')"), '入口带放大镜图标')
    R.ok(js(pg, "document.getElementById('palResults').hidden"), '顶栏面板初始收起')

    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(450)
    R.ok(js(pg, "!!document.getElementById('palResults') && !document.getElementById('palResults').hidden"),
         'Ctrl+K 打开面板')
    R.ok(js(pg, "document.getElementById('palInput').getAttribute('aria-expanded') === 'true'"), '输入框标记面板已展开')
    R.ok(js(pg, "document.documentElement.classList.contains('is-pal')"), '打开时锁住页面滚动')
    R.ok(js(pg, "document.activeElement.id === 'palInput'"), '焦点落在输入框')

    # 空查询展示示例、随机歌曲和场次，换一组时两项都不重复。
    links = pg.locator('.pal-discover-links a')
    before = links.evaluate_all('nodes => nodes.map(a => a.hash)')
    pg.click('[data-pal-pick]')
    after = links.evaluate_all('nodes => nodes.map(a => a.hash)')
    R.ok(len(before) == len(after) == 2 and all(a != b for a, b in zip(before, after)), '换一组更新两项')
    R.ok(pg.locator('.sui-panel-art').is_visible(), '空查询展示岁己插画')

    # 输入：只重画结果区
    js(pg, "window.__palInputRef = document.getElementById('palInput')")
    pg.fill('#palInput', 'Plastic')
    pg.wait_for_timeout(350)
    R.ok(js(pg, "document.getElementById('palInput') === window.__palInputRef"),
         '输入后输入框节点没被重建（IME / 光标不会被打断）')
    first = pg.locator('.pal-item strong').first.inner_text()
    R.ok('Plastic' in first, '首条命中「%s」' % first)
    R.ok(not pg.locator('.sui-panel-art').count(), '结果列表收起装饰')
    pg.keyboard.press('ArrowDown')
    R.ok(js(pg, "document.activeElement === document.querySelector('.pal-item')"), '↓ 选中首项')
    pg.keyboard.press('ArrowUp')
    R.ok(js(pg, "document.activeElement === [...document.querySelectorAll('.pal-item')].pop()"), '↑ 绕回末项')
    pg.keyboard.press('ArrowDown')
    R.ok(js(pg, "document.activeElement === document.querySelector('.pal-item')"), '↓ 绕回首项')
    pg.click('.pal-clear')
    R.ok(links.count() == 2, '清空后恢复推荐')

    # 搜原唱 / 观众 / 演出日（观众名从索引里取，不手写 —— 拼错就测不到）
    aud = js(pg, "window.SUIPalette.index().audiences.slice().sort((a, b) => b.n - a.n)[0].name")
    pg.fill('#palInput', '宇多田')
    pg.wait_for_timeout(350)
    R.ok(js(pg, "!!document.querySelector('.pal-group[data-g=artists]')"), '搜原唱命中「原唱」分组')
    pg.fill('#palInput', aud)
    pg.wait_for_timeout(350)
    R.ok(js(pg, "!!document.querySelector('.pal-group[data-g=audiences]')"),
         '搜观众命中「观众」分组（%s）' % aud)
    pg.fill('#palInput', '2026-11')
    pg.locator('.pal-group[data-g=days]').wait_for(timeout=3000)
    R.ok(js(pg, "!!document.querySelector('.pal-group[data-g=days]')"), '搜日期命中「演出日」分组')
    pg.fill('#palInput', 'zzzz不存在的歌zzz')
    pg.wait_for_timeout(350)
    R.ok(js(pg, "!!document.querySelector('.pal-suggest .sui-panel-art')"), '无匹配时显示空态')

    # Esc 关闭
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(400)
    R.ok(js(pg, "document.getElementById('palResults').hidden"), 'Esc 关闭面板')
    R.ok(not js(pg, "document.documentElement.classList.contains('is-pal')"), '关闭后解除滚动锁')

    # 顶栏按钮打开 + 点条目跳转
    pg.click('#globalSearch')
    pg.wait_for_timeout(400)
    R.ok(js(pg, "!document.getElementById('palResults').hidden"), '顶栏按钮也能打开')
    pg.fill('#palInput', 'Plastic Love')
    pg.wait_for_timeout(350)
    pg.locator('.pal-group[data-g=songs] .pal-item').first.click()
    pg.wait_for_timeout(900)
    R.ok(js(pg, "location.hash.indexOf('#/song/') === 0"), '点条目跳到歌曲详情（%s）' % js(pg, "location.hash")[:40])
    R.ok(js(pg, "document.getElementById('palResults').hidden"), '跳转后面板已关闭')

    # ⌘K 再开关一次（面板已建好，不应重复挂载）
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(350)
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(350)
    R.ok(js(pg, "document.querySelectorAll('#palResults').length") == 1, '反复开关只有一个面板节点')
    R.ok(js(pg, "document.getElementById('palResults').hidden"), 'Ctrl+K 再按一次是关闭')

    # ══════════════════════ B. 想听清单 ══════════════════════
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(1200)
    R.ok(js(pg, "document.querySelectorAll('[data-wish]').length > 0"), '歌曲表里有想听按钮')
    R.ok(js(pg, "document.querySelectorAll('[data-play]').length > 0"), '歌曲表里有播放按钮')
    R.ok(js(pg, "document.getElementById('meBadge').hidden"), '清单为空时徽章隐藏')

    name = js(pg, "document.querySelector('[data-wish]').getAttribute('data-wish')")
    pg.click('[data-wish="%s"]' % name)
    pg.wait_for_timeout(250)
    R.ok(js(pg, "document.querySelector('[data-wish=\"%s\"]').getAttribute('aria-pressed')" % name) == 'true',
         '点一下 → aria-pressed=true')
    R.ok(js(pg, "document.querySelector('[data-wish=\"%s\"]').classList.contains('is-on')" % name),
         '按钮进入 is-on 态')
    R.ok('"+"' in js(pg, "localStorage.getItem('sui-wishlist')") or name in js(pg, "localStorage.getItem('sui-wishlist')"),
         'localStorage 已写入')
    R.ok(js(pg, "document.getElementById('meBadge').textContent") == '1', '顶栏徽章显示 1')
    R.ok(not js(pg, "document.getElementById('meBadge').hidden"), '徽章可见')

    # 再加两首
    names = js(pg, "Array.from(document.querySelectorAll('[data-wish]')).slice(1, 3).map(b => b.getAttribute('data-wish'))")
    for n in names:
        pg.click('[data-wish="%s"]' % n)
        pg.wait_for_timeout(150)
    R.ok(js(pg, "document.getElementById('meBadge').textContent") == '3', '徽章显示 3')

    # 我的档案页
    pg.click('a[data-nav="me"]')
    pg.wait_for_timeout(1000)
    R.ok(js(pg, "location.hash.indexOf('#/me') === 0"), '导航进入 #/me')
    R.ok(js(pg, "document.documentElement.classList.contains('is-stage')"), '我的档案是 v5 舞台版面')
    R.ok(js(pg, "!!document.querySelector('.pg-head .pgh-title .t-stroke')"), '页头有描边标题')
    R.ok(js(pg, "(document.querySelector('.pgh-no')||{}).textContent") == 'PERSONAL · FILE',
         '档案标识是 PERSONAL · FILE')
    R.ok(js(pg, "document.querySelectorAll('#meTable tbody tr').length") == 3, '表格 3 行')
    R.ok(js(pg, "document.querySelector('.pgh-num').textContent") == '3', '页头锚点数字是 3')
    R.ok(js(pg, "document.querySelectorAll('.pgh-stat').length") == 3, '页头三个指标')

    # 排序
    pg.click('#meTable th[data-sort="name"]')
    pg.wait_for_timeout(500)
    R.ok(js(pg, "document.querySelector('#meTable th[data-sort=name]').getAttribute('aria-sort')") == 'ascending',
         '点表头 → aria-sort=ascending')
    order = js(pg, "Array.from(document.querySelectorAll('#meTable tbody tr')).map(r => r.dataset.song)")
    # 用页面自己的 localeCompare 比 —— Python 的 sorted 是 UTF-16 码元序，
    # 和 JS 的 zh-Hans-CN 排序不是一回事，跨语种混排时结论会相反。
    R.ok(js(pg, """(() => { const o = Array.from(document.querySelectorAll('#meTable tbody tr'))
                              .map(r => r.dataset.song);
                            return o.every((n, i) => i === 0 || o[i - 1].localeCompare(n, 'zh-Hans-CN') <= 0); })()"""),
         '按歌名升序排好了（%s）' % ' / '.join(order))
    R.ok(js(pg, "location.hash.indexOf('sort=name-asc') !== -1"), '排序写进 URL')
    pg.click('#meTable th[data-sort="count"]')
    pg.wait_for_timeout(500)
    cnt = js(pg, """Array.from(document.querySelectorAll('#meTable tbody tr'))
                      .map(r => parseInt(r.querySelector('.col-count').dataset.v, 10))""")
    R.ok(cnt == sorted(cnt, reverse=True), '按演唱次数降序（%s）' % cnt)

    # 移除一首：表体只重画，页头数字跟着变
    js(pg, "window.__meHead = document.querySelector('.pg-head')")
    pg.click('#meTable [data-wish="%s"]' % name)
    pg.wait_for_timeout(450)
    R.ok(js(pg, "document.querySelectorAll('#meTable tbody tr').length") == 2, '移除后剩 2 行')
    R.ok(js(pg, "document.querySelector('.pgh-num').textContent") == '2', '页头数字跟着变 2')
    R.ok(js(pg, "document.querySelector('.pg-head') === window.__meHead"), '页头节点没被重建（只重画表体）')
    R.ok(js(pg, "document.getElementById('meBadge').textContent") == '2', '顶栏徽章变 2')

    # 换页回来仍在（localStorage 持久）
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "document.getElementById('meBadge').textContent") == '2', '换页后徽章仍是 2')
    sitelib.goto(pg, URL + '#/me')
    pg.wait_for_timeout(900)
    R.ok(js(pg, "document.querySelectorAll('#meTable tbody tr').length") == 2, '换页回来清单还在')

    # 清空：两段式
    pg.click('#meClear')
    pg.wait_for_timeout(200)
    R.ok('确认' in js(pg, "document.getElementById('meClear').textContent"), '第一次点只是进入确认态')
    R.ok(js(pg, "document.querySelectorAll('#meTable tbody tr').length") == 2, '确认态下清单没动')
    pg.click('#meClear')
    pg.wait_for_timeout(500)
    R.ok(js(pg, "!!document.querySelector('.me-empty')"), '再点一次 → 清空并显示空态')
    R.ok(js(pg, "document.getElementById('meBadge').hidden"), '徽章隐藏')
    R.ok(js(pg, "localStorage.getItem('sui-wishlist')") in ('[]', None), 'localStorage 已清空')

    # ══════════════════════ C. 播放队列 ══════════════════════
    # 验证本站实际发给播放器的 BV。隔离第三方播放器内部的网络和统计上报。
    frames = []
    def player_frame(route):
        frames.append(route.request.url)
        route.fulfill(status=200, content_type='text/html', body='<!doctype html><title>Player</title>')

    pg.route('https://player.bilibili.com/player.html?*', player_frame)
    sitelib.goto(pg, URL + '#/songs?section=list')
    pg.wait_for_timeout(1200)
    pg.click('#songTable [data-play]')
    pg.wait_for_timeout(700)
    R.ok(js(pg, "!document.getElementById('playerPanel').hidden"), '点播放 → 播放器打开')
    pos = js(pg, "document.getElementById('playerQueuePos').textContent")
    R.ok('/' in pos, '播放器显示队列位置（%s）' % pos)
    total = int(pos.split('/')[1].strip())
    R.ok(total > 1, '队列里有不止一首（%d）' % total)
    R.ok(js(pg, "document.getElementById('playerPrev').disabled"), '第一首时「上一首」禁用')
    R.ok(not js(pg, "document.getElementById('playerNext').disabled"), '「下一首」可用')

    before = js(pg, "document.getElementById('playerSongName').textContent")
    pg.click('#playerNext')
    pg.wait_for_timeout(600)
    after = js(pg, "document.getElementById('playerSongName').textContent")
    R.ok(after != before, '下一首换歌（%s → %s）' % (before, after))
    R.ok(js(pg, "document.getElementById('playerQueuePos').textContent").startswith('2'),
         '位置变成 2')
    R.ok(not js(pg, "document.getElementById('playerPrev').disabled"), '第二首时「上一首」可用')
    pg.click('#playerPrev')
    pg.wait_for_timeout(600)
    R.ok(js(pg, "document.getElementById('playerSongName').textContent") == before, '上一首回到原曲')
    bvs = js(pg, "SUIQueue.items().slice(0, 2).map(s => s.bili[0].bv)")
    R.ok(len(frames) == 3 and all('bvid=' + bvs[i] in frame for i, frame in zip([0, 1, 0], frames)),
         '播放器收到首曲、下一首、首曲的三个对应 BV 请求')
    pg.click('#playerClose')
    pg.wait_for_timeout(500)

    # ══════════════════════ D. 卫生 ══════════════════════
    # 想听监听不能改到别的页面
    sitelib.goto(pg, URL + '#/about')
    pg.wait_for_timeout(800)
    before_html = js(pg, "document.getElementById('view').innerHTML.length")
    js(pg, "window.SUIMe.toggle('Plastic Love')")
    pg.wait_for_timeout(300)
    R.ok(js(pg, "document.getElementById('view').innerHTML.length") == before_html,
         '在别的页面改想听不会动当前页 DOM')
    js(pg, "window.SUIMe.clear()")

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

    sitelib.goto(mp, URL + '#/songs?section=list')
    mp.wait_for_timeout(1200)
    R.ok(js(mp, "document.documentElement.scrollWidth <= window.innerWidth + 1"),
         '移动端歌曲页无横向溢出')
    R.ok(js(mp, "getComputedStyle(document.querySelector('.pal-form kbd')).display") == 'none',
         '移动端隐藏快捷键提示')
    mp.click('#globalSearch')
    mp.wait_for_timeout(500)
    R.ok(js(mp, "!document.getElementById('palResults').hidden"), '移动端能打开面板')
    R.ok(js(mp, "document.querySelector('.pal-results').getBoundingClientRect().right <= window.innerWidth + 1"),
         '移动端面板不超出视口')
    mp.fill('#palInput', 'Plastic')
    mp.wait_for_timeout(350)
    R.ok(js(mp, "document.querySelectorAll('.pal-item').length") > 0, '移动端能过滤')
    mp.keyboard.press('Escape')
    mp.wait_for_timeout(400)

    sitelib.goto(mp, URL + '#/me')
    mp.wait_for_timeout(1000)
    R.ok(js(mp, "document.documentElement.scrollWidth <= window.innerWidth + 1"),
         '移动端我的档案无横向溢出')

    R.ok(not merrs, '移动端无控制台报错（%d 条）' % len(merrs))
    if merrs:
        for e in merrs[:6]:
            print('      ' + e)
    mctx.close()
    b.close()

R.summary()
sys.exit(0 if all(r[0] for r in R.rows) else 1)
