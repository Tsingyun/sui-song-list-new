# -*- coding: utf-8 -*-
"""片假名歌名英文/罗马字检索验收：译名、大小写、空格、拼写偏差与日文原样保留。"""
import os
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'qa'))
import sitelib
from playwright.sync_api import sync_playwright

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('片假名歌名英文检索：译名 / 读音 / 模糊匹配 / 日文回归')

TARGET = 'シュガーソングとビターステップ'


def js(pg, expr):
    return pg.evaluate('() => ' + expr)


def song_rows(pg):
    return js(pg, """[...document.querySelectorAll('.song-row, .song-list > li, [data-song]')]
      .map(r => r.innerText.replace(/\\s+/g, ' '))""")


def goto_q(pg, view, q):
    sitelib.goto(pg, URL + '#/' + view + '?q=' + urllib.parse.quote(q))
    pg.wait_for_timeout(450)


# (查询词, 期望命中歌曲)
EN_CASES = [
    ('Sugar Song and Bitter Step', TARGET),
    ('sugar song and bitter step', TARGET),
    ('SUGAR SONG AND BITTER STEP', TARGET),
    ('SugarSongAndBitterStep', TARGET),
    ('suger', TARGET),
    ('sugr', TARGET),
    ('sugersongandbitterstep', TARGET),
    ('shuga songu to bita steppu', TARGET),
    ('melt', 'メルト'),
    ('idol', 'アイドル'),
    ('doraifurawaa', 'ドライフラワー'),
    ('planetarium', 'プラネタリウム'),
    ('pandora call', 'パンドラコール'),
    ('cruel angel', '残酷な天使のテーゼ'),
]

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=sitelib.GL_ARGS)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)

    # ── A. payload：只有含片假名的歌带 en，显示名不变 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(500)
    payload = js(pg, """(() => {
      const f = n => (window.SUI.songs.songs || []).find(s => s.name === n);
      const all = window.SUI.songs.songs || [];
      return {
        name: f(%r).name, en: f(%r).en || [],
        plain: !!f('不该').en, count: all.filter(s => s.en && s.en.length).length
      };
    })()""" % (TARGET, TARGET))
    R.ok(payload['name'] == TARGET, 'A1 显示歌名一字未改', payload['name'])
    R.ok('sugar song and bitter step' in [x.lower() for x in payload['en']],
         'A2 官方英文译名已进入别名', str(payload['en'][:2]))
    R.ok(not payload['plain'], 'A3 非片假名歌不带 en 字段')
    R.ok(payload['count'] >= 100, 'A4 全库百余首片假名歌都有别名', str(payload['count']))
    R.ok('sugar song to bitter step' in [x.lower() for x in payload['en']],
         'A5 通用读音表记也已派生', str(payload['en'][2:4]))

    # ── B. 歌曲页全文搜索 ──
    for q, want in EN_CASES:
        goto_q(pg, 'songs', q)
        rows = song_rows(pg)
        R.ok(any(want in r for r in rows), 'B 搜索「%s」命中《%s》' % (q, want),
             '%d 行' % len(rows))

    # ── C. 全局检索候选项 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(400)
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(350)
    for q in ['suger', 'Sugar Song and Bitter Step', 'SUGER SONG AND BITTER STEP']:
        pg.fill('#palInput', q)
        pg.wait_for_timeout(400)
        hits = js(pg, """[...document.querySelectorAll('.pal-item')]
          .map(e => e.innerText.replace(/\\s+/g,' '))""")
        R.ok(any('シュガーソング' in h for h in hits),
             'C 候选项「%s」含目标歌' % q, ' / '.join(hits[:2]))
        direct = js(pg, """window.SUIPalette.search(%r).songs.map(x => x.s.name)""" % q)
        R.ok(TARGET in direct, 'C 检索 API「%s」含目标歌' % q, str(direct[:3]))
    pg.keyboard.press('Escape')

    # ── D. 日文检索行为完全不变 ──
    for q in ['シュガーソング', 'ビターステップ', 'UNISON']:
        goto_q(pg, 'songs', q)
        R.ok(any(TARGET in r for r in song_rows(pg)), 'D 日文/原唱查询「%s」仍命中' % q)
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(350)
    pg.fill('#palInput', 'シュガーソング')
    pg.wait_for_timeout(350)
    hits = js(pg, """[...document.querySelectorAll('.pal-item')]
      .map(e => e.innerText.replace(/\\s+/g,' '))""")
    R.ok(any('シュガーソング' in h for h in hits), 'D 候选项日文查询仍命中')
    pg.keyboard.press('Escape')

    # ── E. 常唱金曲页也走同一匹配 ──
    for q, want in [('dry flower', 'ドライフラワー'), ('planetarium', 'プラネタリウム')]:
        goto_q(pg, 'frequent', q)
        R.ok(any(want in r for r in song_rows(pg)), 'E 常唱金曲搜索「%s」命中《%s》' % (q, want))

    # ── F. 详情页链接仍可打开 ──
    sitelib.goto(pg, URL + '#/song/' + urllib.parse.quote(TARGET))
    pg.wait_for_timeout(500)
    R.ok(TARGET in js(pg, 'document.body.innerText'), 'F 详情页正常打开')
    R.ok(not errs, 'G 全程无 JS 报错', '; '.join(errs[:3]))

    b.close()

sys.exit(0 if R.summary() else 1)
