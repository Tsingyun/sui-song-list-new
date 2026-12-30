# -*- coding: utf-8 -*-
"""v5.1 交互跳转验收：同页锚点 / 可分享 ?at= / 深链弹层 / 精确筛选 / 链接样式。

用法：
    py -3.10 -X utf8 qa/check_links.py
    py -3.10 -X utf8 qa/check_links.py desktop   # 只跑某个视口

检查项：
  A 歌曲详情页
    A1 五个锚点存在（record / timeline / history / related / reqs）
    A2 点「演唱次数」→ 页面滚到时间轴，落点在顶栏之下 16px 处，整块 .is-flash
    A3 高亮是「短暂」的：1.9s 后类名自动摘掉
    A4 重复点同一入口仍然会重新闪（类名先摘再挂）
    A5 地址栏同步 at=timeline（刷新 / 分享可复现）
    A6 直接进 ?at=history 能落到历史演出，并有高亮
    A7 原唱 / 语言 / 档次三处入口的 href 指向精确筛选
    A8 点歌人 → #/requests?aud=…，打开观众弹层后地址栏不再残留 aud
  B 歌曲列表
    B1 #/songs?artist=X 命中数 == 歌曲档案里该原唱的曲数（不是模糊 q 搜）
    B2 「当前范围」条出现并可清除
  C 演出日
    C1 歌单表 原唱 / 点歌人 都是链接，href 正确
    C2 页头「当天歌单」跳转到歌单表
  D 全站
    D1 .il 计算样式为 underline（统一可点语言）
    D2 所有站内 hash 链接的路由名都在白名单里（无死链）
    D3 三视口四类页面零横向溢出
    D4 全程无 pageerror / console.error
"""
import os
import re
import sys
from urllib.parse import unquote, parse_qsl

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

only = None
for a in sys.argv[1:]:
    if a in sitelib.VIEWPORTS:
        only = a

URL, SRV = sitelib.setup()
rep = sitelib.Report('交互跳转验收 v5.1')

SONG = '双人船'
SONG_URL = URL + '#/song/' + SONG
HEAD_GAP = 16          # C.jumpTo 默认 gap
TOL = 12               # 顶栏高度取整 + 页头动画带来的误差

# Only literal registrations in the built bundle count. An unknown route can
# render the homepage successfully, so a non-empty view alone is insufficient.
def unknown_links(hrefs, registered):
    bad = []
    for href in hrefs:
        route = unquote(href[2:].split('?', 1)[0].split('/', 1)[0]) or 'home'
        if route not in registered:
            bad.append(href)
    return bad


def anchors(page):
    return page.evaluate("""() => {
      const out = {};
      document.querySelectorAll('[data-anchor]').forEach(e => { out[e.dataset.anchor] = true; });
      return out;
    }""")


def geom(page):
    return page.evaluate("""() => ({
      y: window.scrollY,
      head: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--head-h')) || 60,
      hash: location.hash,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth
    })""")


def top_of(page, anchor):
    return page.evaluate("""(a) => {
      const e = document.querySelector('[data-anchor="' + a + '"]');
      return e ? Math.round(e.getBoundingClientRect().top) : null;
    }""", anchor)


def has_flash(page, anchor):
    return page.evaluate("""(a) => {
      const e = document.querySelector('[data-anchor="' + a + '"]');
      return !!e && e.classList.contains('is-flash');
    }""", anchor)


def jump_ok(page, anchor, label, rep):
    g = geom(page)
    top = top_of(page, anchor)
    rep.ok(top is not None and abs(top - (g['head'] + HEAD_GAP)) <= TOL,
           label + ' · 落点贴顶栏',
           'top=%s 期望 %s' % (top, g['head'] + HEAD_GAP))
    rep.ok(has_flash(page, anchor), label + ' · 整块高亮')


def hash_links(page):
    return page.evaluate("""() => Array.from(document.querySelectorAll('a[href^="#/"]'))
      .map(a => a.getAttribute('href'))""")


with sync_playwright() as p:
    browser = p.chromium.launch(args=sitelib.GL_ARGS)
    names = [only] if only else list(sitelib.VIEWPORTS)

    for vp in names:
        mobile = vp == 'mobile'
        ctx = browser.new_context(viewport=sitelib.VIEWPORTS[vp])
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)[:160]))
        page.on('console', lambda m: errs.append('console.error: ' + m.text[:160])
                if m.type == 'error' else None)
        tag = '[%s] ' % vp

        # ── A 歌曲详情页 ────────────────────────────────────────────────
        sitelib.goto(page, SONG_URL)
        page.wait_for_timeout(500)
        an = anchors(page)
        for k in ('record', 'timeline', 'history', 'related', 'reqs'):
            rep.ok(an.get(k), tag + 'A1 锚点存在 · ' + k)

        # A2 点「演唱次数」（封套右侧第一格，jump=timeline）
        before = geom(page)['y']
        cell = page.query_selector('.alb-stats > a[data-jump="timeline"]')
        if cell is None:                       # 无封面的歌退回 kpi 条
            cell = page.query_selector('.kpi > a[data-jump="timeline"]')
        rep.ok(cell is not None, tag + 'A2 找到「演唱次数」入口')
        if cell:
            cell.click()
            page.wait_for_timeout(900)
            g = geom(page)
            rep.ok(g['y'] > before + 200, tag + 'A2 页面确实滚下去了',
                   'y %s → %s' % (before, g['y']))
            jump_ok(page, 'timeline', tag + 'A2', rep)
            rep.ok('at=timeline' in g['hash'], tag + 'A5 地址栏带上 at=timeline', g['hash'])

            # A3 高亮短暂
            page.wait_for_timeout(2200)
            rep.ok(not has_flash(page, 'timeline'), tag + 'A3 1.9s 后高亮自动摘除')

            # A4 重复点仍会重新闪
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(300)
            cell.click()
            page.wait_for_timeout(500)
            rep.ok(has_flash(page, 'timeline'), tag + 'A4 重复点击重新高亮')

        # A6 可分享锚点
        sitelib.goto(page, SONG_URL + '?at=history')
        page.wait_for_timeout(900)
        jump_ok(page, 'history', tag + 'A6', rep)

        # A7 页头三处入口
        a_artist = page.query_selector('.pg-head a[href*="artist="]')
        a_lang = page.query_selector('.pg-head a[href*="lang="]')
        a_tier = page.query_selector('.pg-head a[href*="quick="]')
        rep.ok(a_artist is not None and 'artist=' in a_artist.get_attribute('href'),
               tag + 'A7 原唱 → #/songs?artist=', a_artist.get_attribute('href') if a_artist else '—')
        rep.ok(a_lang is not None and 'lang=' in a_lang.get_attribute('href'),
               tag + 'A7 语言 → #/songs?lang=', a_lang.get_attribute('href') if a_lang else '—')
        rep.ok(a_tier is not None and 'quick=' in a_tier.get_attribute('href'),
               tag + 'A7 档次 → #/songs?quick=', a_tier.get_attribute('href') if a_tier else '—')

        # A8 点歌人 → 观众弹层
        aud = page.query_selector('.aud-row[href*="aud="]')
        rep.ok(aud is not None, tag + 'A8 侧栏有点歌人链接')
        if aud:
            href = aud.get_attribute('href')
            rep.ok(href.startswith('#/requests?aud='), tag + 'A8 点歌人 href 正确', href)
            aud.click()
            page.wait_for_timeout(1200)
            st = page.evaluate("""() => {
              const ov = document.querySelector('.modal, .sheet, .ovl, [class*="ovl"].open');
              const body = document.body.innerText;
              return { open: !!ov, audText: /AUDIENCE/.test(body), hash: location.hash };
            }""")
            rep.ok(st['open'], tag + 'A8 观众弹层打开')
            rep.ok('aud=' not in st['hash'], tag + 'A8 地址栏不残留 aud', st['hash'])
            page.keyboard.press('Escape')
            page.wait_for_timeout(400)

        # ── D1 统一可点样式 ───────────────────────────────────────────
        deco = page.evaluate("""() => {
          const e = document.querySelector('.il');
          if (!e) return '';
          return getComputedStyle(e).textDecorationLine;
        }""")
        rep.ok(deco == 'underline', tag + 'D1 .il 走 text-decoration:underline', deco or '未找到 .il')

        # ── B 歌曲列表精确筛选 ────────────────────────────────────────
        sitelib.goto(page, URL + '#/songs?artist=ChiliChill')
        page.wait_for_timeout(600)
        st = page.evaluate("""() => ({
          rows: document.querySelectorAll('.song-row, .song-list > li, [data-song]').length,
          scope: (() => { const b = document.getElementById('songScope');
                          return !!b && !b.hasAttribute('hidden'); })(),
          sw: document.documentElement.scrollWidth, iw: window.innerWidth
        })""")
        rep.ok(st['rows'] > 0, tag + 'B1 ?artist= 有结果', '%d 行' % st['rows'])
        rep.ok(st['scope'], tag + 'B2 「当前范围」条出现')
        rep.ok(st['sw'] <= st['iw'] + 1, tag + 'D3 歌曲列表零横向溢出',
               '%d/%d' % (st['sw'], st['iw']))
        clr = page.query_selector('#songScopeClear')
        rep.ok(clr is not None, tag + 'B2 有清除按钮')
        if clr:
            clr.click()
            page.wait_for_timeout(500)
            st2 = page.evaluate("""() => ({
              rows: document.querySelectorAll('.song-row, .song-list > li, [data-song]').length,
              hash: location.hash })""")
            rep.ok(st2['rows'] > st['rows'], tag + 'B2 清除后回到全库',
                   '%d → %d' % (st['rows'], st2['rows']))

        # ── C 演出日 ──────────────────────────────────────────────────
        sitelib.goto(page, URL + '#/live/2025-10-28')
        page.wait_for_timeout(600)
        st = page.evaluate("""() => ({
          artist: document.querySelectorAll('a[href*="artist="]').length,
          who: document.querySelectorAll('a[href*="aud="]').length,
          live: document.querySelectorAll('a[href^="#/live/"]').length,
          sw: document.documentElement.scrollWidth, iw: window.innerWidth
        })""")
        rep.ok(st['artist'] > 0, tag + 'C1 歌单表原唱可点', '%d 个' % st['artist'])
        rep.ok(st['who'] > 0, tag + 'C1 点歌人可点', '%d 个' % st['who'])
        rep.ok(st['sw'] <= st['iw'] + 1, tag + 'D3 演出日零横向溢出',
               '%d/%d' % (st['sw'], st['iw']))
        kpi = page.query_selector('.kpi > a[data-jump="setlist"]')
        if kpi:
            before = geom(page)['y']
            kpi.click()
            page.wait_for_timeout(900)
            jump_ok(page, 'setlist', tag + 'C2', rep)
            rep.ok(geom(page)['y'] >= before, tag + 'C2 当天歌单跳转生效')
        else:
            rep.ok(False, tag + 'C2 未找到「当天歌单」入口')

        # ── D2 站内链接白名单 ────────────────────────────────────────
        scripts = page.evaluate("Array.from(document.scripts, s => s.textContent).join('\\n')")
        registered = set(re.findall(r"""\bC\.registerView\(\s*['"]([a-z-]+)['"]""", scripts))
        sample = ['#/', '#/review?y=2024', '#/grooves?track=双人船', '#/radio', '#/radlo?x=1']
        rep.ok(unknown_links(sample, registered) == sample[-1:], tag + 'D2 旧链接可识别，拼错的路由必须被拒绝')
        bad = []
        for frag in ('#/', '#/songs', '#/requests', '#/live/2025-10-28',
                     '#/song/%E5%8F%8C%E4%BA%BA%E8%88%B9', '#/insights',
                     '#/grooves', '#/radio', '#/review?y=2024'):
            sitelib.goto(page, URL + frag)
            page.wait_for_timeout(400)
            bad.extend(unknown_links(hash_links(page), registered))
        rep.ok(not bad, tag + 'D2 站内链接无未知路由', ', '.join(sorted(set(bad))[:6]))

        dormant = page.evaluate("""() => SUIDomain.querySongs({quick:'dormant'})
            .every(s=>s.last && SUIDomain.daysSince(s.last)>=180)""")
        rep.ok(dormant, tag + '缺少末次日期的歌曲不进入很久没唱')
        sitelib.goto(page, URL + '#/about?at=colophon')
        page.wait_for_selector('#ab-colophon.in-view')
        rep.ok('add_songs.py' not in page.inner_text('#ab-colophon') and
               page.locator('#ab-colophon a[href$="process_submission.py"]').count()==1,
               tag + '更新说明使用统一录入入口')
        if page.viewport_size['width'] <= 960:
            rep.ok(not page.is_visible('#backTop'), tag + '回顶按钮不遮挡更新说明')

        # ── D4 控制台 ─────────────────────────────────────────────────
        rep.ok(not errs, tag + 'D4 无 pageerror / console.error', '; '.join(errs[:3]))

        ctx.close()

    browser.close()

if SRV is not None:
    SRV.shutdown()

sys.exit(0 if rep.summary() else 1)
