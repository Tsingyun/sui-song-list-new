# -*- coding: utf-8 -*-
"""详情页「关联歌曲」验收：同专辑 / 同系列双向推荐、可点跳转、排除自身。"""
import os
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'qa'))
import sitelib
from playwright.sync_api import sync_playwright

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('详情页关联歌曲：同专辑 / 同系列 / 跳转 / 排除自身')


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


def open_song(pg, name, wait=600):
    sitelib.goto(pg, URL + '#/song/' + urllib.parse.quote(name))
    pg.wait_for_timeout(wait)


def groups(pg):
    return js(pg, """[...document.querySelectorAll('.sd-link-group')].map(g => ({
      kind: g.getAttribute('data-kind'),
      head: (g.querySelector('.sd-link-head')?.innerText || '').replace(/\\s+/g, ' ').trim(),
      rows: [...g.querySelectorAll('.sd-link-row')].map(a => ({
        text: a.innerText.replace(/\\s+/g, ' ').trim(),
        href: a.getAttribute('href') || ''
      }))
    }))""")


def href_of(name):
    return '#/song/' + urllib.parse.quote(name)


with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=sitelib.GL_ARGS)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)

    # ── A. 数据层：专辑来自确认封面，系列来自显式元数据 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(500)
    data = js(pg, """(() => {
      const all = window.SUI.songs.songs || [];
      const f = n => all.find(s => s.name === n) || {};
      return {
        qingAlbum: f('晴天').album || '',
        dongAlbum: f('东风破').album || '',
        kissSeries: (f('Kiss Me').series || []).map(g => g.name),
        loneSeries: (f('The Loneliest Girl').series || []).map(g => g.name),
        plainSeries: (f('不该').series || []).length
      };
    })()""")
    R.ok(data['qingAlbum'] == '葉惠美', 'A1 数据层《晴天》album=葉惠美', data['qingAlbum'])
    R.ok(data['dongAlbum'] == '葉惠美', 'A2 数据层《东风破》album=葉惠美', data['dongAlbum'])
    R.ok('CAROLE & TUESDAY' in data['kissSeries'], 'A3 数据层 Kiss Me 带系列', str(data['kissSeries']))
    R.ok('CAROLE & TUESDAY' in data['loneSeries'], 'A4 数据层 Loneliest Girl 带系列', str(data['loneSeries']))
    R.ok(data['plainSeries'] == 0, 'A5 未登记歌曲不带 series', str(data['plainSeries']))

    # ── B. 同专辑：晴天 ↔ 东风破 ──
    open_song(pg, '晴天')
    g = groups(pg)
    R.ok(len(g) >= 1, 'B1 《晴天》有关联区块', str(len(g)))
    alb = next((x for x in g if x['kind'] == 'album'), None)
    R.ok(alb is not None, 'B2 存在同专辑分组')
    if alb:
        R.ok('葉惠美' in alb['head'], 'B3 分组展示专辑名', alb['head'])
        names = [r['text'].split()[0] for r in alb['rows']]
        R.ok('东风破' in names, 'B4 同专辑列出《东风破》', str(names))
        R.ok('晴天' not in names, 'B5 排除当前歌曲《晴天》', str(names))
        R.ok(len(names) == 4 and len(set(names)) == 4, 'B6 同专辑 4 首无遗漏无重复', str(names))
        row = next((r for r in alb['rows'] if r['text'].startswith('东风破')), None)
        R.ok(row is not None and row['href'] == href_of('东风破'),
             'B7 《东风破》行指向其详情页', row['href'] if row else 'NO ROW')
        R.ok(row is not None and '周杰伦' in row['text'],
             'B8 关联行展示原唱信息', row['text'] if row else 'NO ROW')

    open_song(pg, '东风破')
    g2 = groups(pg)
    alb2 = next((x for x in g2 if x['kind'] == 'album'), None)
    R.ok(alb2 is not None, 'B9 《东风破》也有同专辑分组')
    if alb2:
        names2 = [r['text'].split()[0] for r in alb2['rows']]
        R.ok('晴天' in names2 and '东风破' not in names2,
             'B10 反向推荐《晴天》且排除自身', str(names2))

    # ── C. 同系列：Kiss Me ↔ The Loneliest Girl ──
    open_song(pg, 'Kiss Me')
    g3 = groups(pg)
    ser = next((x for x in g3 if x['kind'] == 'series'), None)
    R.ok(ser is not None, 'C1 Kiss Me 存在同系列分组')
    if ser:
        R.ok('CAROLE & TUESDAY' in ser['head'], 'C2 展示作品/动画名', ser['head'])
        R.ok('动画' in ser['head'], 'C3 展示出处说明', ser['head'])
        text = ' '.join(r['text'] for r in ser['rows'])
        R.ok('The Loneliest Girl' in text, 'C4 列出同出处《The Loneliest Girl》', text)
        R.ok('Kiss Me' not in [r['text'].split()[0] for r in ser['rows']],
             'C5 排除当前歌曲 Kiss Me')
        row = next((r for r in ser['rows'] if 'The Loneliest Girl' in r['text']), None)
        R.ok(row is not None and row['href'] == href_of('The Loneliest Girl'),
             'C6 行指向 Loneliest Girl 详情页', row['href'] if row else 'NO ROW')
        R.ok(row is not None and 'Nai Br' in row['text'],
             'C7 关联行展示原唱信息', row['text'] if row else 'NO ROW')

    open_song(pg, 'The Loneliest Girl')
    g4 = groups(pg)
    ser2 = next((x for x in g4 if x['kind'] == 'series'), None)
    R.ok(ser2 is not None, 'C8 Loneliest Girl 也有同系列分组')
    if ser2:
        text2 = ' '.join(r['text'] for r in ser2['rows'])
        R.ok('Kiss Me' in text2 and 'The Loneliest Girl' not in text2,
             'C9 反向推荐 Kiss Me 且排除自身', text2)

    # ── D. 点击真的跳转 ──
    open_song(pg, '晴天')
    pg.locator('.sd-link-group[data-kind="album"] .sd-link-row').first.click()
    pg.wait_for_timeout(800)
    R.ok(urllib.parse.quote('东风破') in pg.url, 'D1 点同专辑行跳到《东风破》', pg.url[-60:])
    R.ok('东风破' in pg.title(), 'D2 跳转后详情页内容是《东风破》', pg.title())

    open_song(pg, 'Kiss Me')
    pg.locator('.sd-link-group[data-kind="series"] .sd-link-row').first.click()
    pg.wait_for_timeout(800)
    R.ok(urllib.parse.quote('The Loneliest Girl') in pg.url,
         'D3 点同系列行跳到《The Loneliest Girl》', pg.url[-70:])
    R.ok('The Loneliest Girl' in pg.title(),
         'D4 跳转后详情页内容是《The Loneliest Girl》', pg.title())

    # ── E. 无关联不空壳 / 链接结构 / 移动端 ──
    open_song(pg, '不该')
    R.ok(len(groups(pg)) == 0, 'E1 无专辑无系列的歌不渲染空区块')

    open_song(pg, '晴天')
    shape = js(pg, """(() => {
      const rows = [...document.querySelectorAll('.sd-link-row')];
      return {
        total: rows.length,
        anchors: rows.filter(a => a.tagName === 'A' && (a.getAttribute('href') || '').startsWith('#/song/')).length
      };
    })()""")
    R.ok(shape['total'] > 0 and shape['total'] == shape['anchors'],
         'E2 所有关联行都是可点歌曲链接', str(shape))

    pg.set_viewport_size({'width': 390, 'height': 844})
    open_song(pg, '晴天')
    pg.wait_for_timeout(300)
    mob = js(pg, """({
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      artistVisible: !!document.querySelector('.sd-link-artist') &&
        getComputedStyle(document.querySelector('.sd-link-artist')).display !== 'none'
    })""")
    R.ok(not mob['overflow'], 'E3 390 宽无横向溢出')
    R.ok(mob['artistVisible'], 'E4 窄屏原唱折行仍可见')

    R.ok(not errs, 'F 全程无 JS 报错', '; '.join(errs[:3]))
    b.close()

sys.exit(0 if R.summary() else 1)
