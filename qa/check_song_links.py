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

    # B. Only source-scoped release IDs support an album link.
    def album_rows(name):
        open_song(pg, name)
        group = next((g for g in groups(pg) if g['kind']=='album'), None)
        return group['rows'] if group else []

    rows = album_rows('晴天')
    R.ok({r['href'] for r in rows} == {href_of('轨迹'),href_of('断了的弦')},
         'B1 晴天只关联同一发行组，不跨来源猜测，排除自身', str(rows))
    R.ok(all('周杰伦' in r['text'] for r in rows), 'B2 关联行展示原唱')
    R.ok('葉惠美' in pg.locator('[data-kind="album"] .sd-link-head').inner_text(),
         'B3 分组保留专辑名')
    R.ok([r['href'] for r in album_rows('东风破')] == [href_of('你听得到')],
         'B4 同名不同来源保持隔离')
    jay = {'可爱女人','反方向的钟','龙卷风'}
    for title in sorted(jay):
        rows = album_rows(title)
        R.ok(len(rows)==2 and {r['href'] for r in rows}=={href_of(n) for n in jay-{title}},
             'B5 同名專輯只保留同号的另两首 · ' + title)
    R.ok(not album_rows('海芋恋'), 'B6 萧敬腾的同名專輯不混入周杰伦')
    R.ok(href_of('OverThink') in [r['href'] for r in album_rows('与你有关')],
         'B7 同号原声合辑保留跨艺人关联')
    R.ok(href_of('与你有关') in [r['href'] for r in album_rows('OverThink')],
         'B8 合辑双向可达')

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
    pg.locator('.sd-link-group[data-kind="album"] .sd-link-row').filter(has_text='轨迹').click()
    pg.wait_for_timeout(800)
    R.ok(urllib.parse.quote('轨迹') in pg.url, 'D1 点同专辑行跳到《轨迹》', pg.url[-60:])
    R.ok('轨迹' in pg.title(), 'D2 跳转后详情页内容是《轨迹》', pg.title())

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
