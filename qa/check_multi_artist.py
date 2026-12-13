# -*- coding: utf-8 -*-
"""多歌手拆分验收：每位歌手都能被搜索/筛选/索引命中，且原展示与老链接不坏。"""
import os, sys, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'qa'))
import sitelib
from playwright.sync_api import sync_playwright

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('多歌手拆分：搜索 / 筛选 / 原唱页 / 全局检索')

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def song_rows(pg):
    return js(pg, """[...document.querySelectorAll('.song-row, .song-list > li, [data-song]')]
      .map(r => r.innerText.replace(/\\s+/g, ' '))""")

def goto_hash(pg, path, params):
    q = '&'.join(k + '=' + urllib.parse.quote(str(v)) for k, v in params.items())
    sitelib.goto(pg, URL + '#/' + path + '?' + q)
    pg.wait_for_timeout(450)

# 代表性多歌手曲目：(歌名, [独立歌手...])
CASES = [
    ('不该', ['周杰伦', '张惠妹']),
    ('屋顶', ['吴宗宪', '温岚']),
    ('夕立のりぼん', ['みきとP', 'MAYU']),
    ('二時間だけのバカンス', ['宇多田ヒカル', '椎名林檎']),
    ('The Loneliest Girl', ['Nai Br.XX', 'Celeina Ann']),
    ('桃花笑', ['西门振', '洛天依', '言和', '乐正绫']),
]

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=sitelib.GL_ARGS)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)

    # ── A. payload：显示串保留 + artists 数组拆好 ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(500)
    payload = js(pg, """(() => {
      const find = n => (window.SUI.songs.songs || []).find(s => s.name === n);
      const a = find('不该'), b = find('失眠飞行'), c = find('夕立のりぼん');
      return {
        artist: a.artist, artists: a.artists,
        group: b.artists, feat: c.artists,
        names: (window.SUI.songs.artists || []).map(x => x.name)
      };
    })()""")
    R.ok(payload['artist'] == '周杰伦 & 张惠妹', 'A1 原 artist 显示串原样保留', payload['artist'])
    R.ok(payload['artists'] == ['周杰伦', '张惠妹'], 'A2 不该 → 两位独立歌手', str(payload['artists']))
    R.ok(payload['feat'] == ['みきとP', 'MAYU'], 'A3 feat. 也拆开（不留 ". "）', str(payload['feat']))
    R.ok(payload['group'] == ['接个吻，开一枪'], 'A4 团名里的逗号不误拆', str(payload['group']))
    R.ok('周杰伦' in payload['names'] and '张惠妹' in payload['names'],
         'A5 原唱聚合含两位歌手', '周杰伦=%s 张惠妹=%s' % ('周杰伦' in payload['names'], '张惠妹' in payload['names']))

    # ── B. 每位歌手都能筛选命中 ──
    for name, artists in CASES:
        for a in artists:
            goto_hash(pg, 'songs', {'artist': a})
            hit = [r for r in song_rows(pg) if name in r]
            R.ok(len(hit) >= 1, 'B ?artist=%s 命中《%s》' % (a, name), '%d 行' % len(hit))

    # ── C. 老链接整串写法仍命中（表格/详情页链接不坏）──
    goto_hash(pg, 'songs', {'artist': '周杰伦 & 张惠妹'})
    R.ok(any('不该' in r for r in song_rows(pg)), 'C1 老整串链接 ?artist=周杰伦 & 张惠妹 仍命中')

    # ── D. 全文搜索任一歌手 ──
    for a in ['周杰伦', '张惠妹']:
        goto_hash(pg, 'songs', {'q': a})
        R.ok(any('不该' in r for r in song_rows(pg)), 'D ?q=%s 命中《不该》' % a)

    # ── E. 原唱页卡片：点张惠妹应看到《不该》──
    goto_hash(pg, 'artists', {'q': '张惠妹'})
    pg.wait_for_timeout(400)
    tr = pg.query_selector('tr[data-artist="张惠妹"]')
    R.ok(tr is not None, 'E1 原唱页有「张惠妹」独立条目')
    if tr:
        tr.click()
        pg.wait_for_timeout(400)
        body = js(pg, "document.body.innerText")
        R.ok('不该' in body, 'E2 张惠妹卡片代表曲含《不该》')

    # ── F. 全局检索 ⌘K ──
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(400)
    pg.keyboard.press('Control+k')
    pg.wait_for_timeout(350)
    pg.fill('#palInput', '张惠妹')
    pg.wait_for_timeout(400)
    hits = js(pg, """[...document.querySelectorAll('.pal-item')]
      .map(e => e.innerText.replace(/\\s+/g,' '))""")
    R.ok(any('不该' in h for h in hits), 'F1 全局检索「张惠妹」命中《不该》', ' / '.join(hits[:3]))

    # ── G. 详情页同原唱区块 ──
    pg.keyboard.press('Escape')
    sitelib.goto(pg, URL + '#/song/' + urllib.parse.quote('不该'))
    pg.wait_for_timeout(500)
    body = js(pg, "document.body.innerText")
    R.ok('同原唱' in body or '同歌手' in body, 'G1 详情页有同原唱区块')
    R.ok(any(n in body for n in ['暗号', '花海', '人质', '反方向的钟']),
         'G2 同原唱区块含周杰伦/张惠妹名下其他歌')

    R.ok(not errs, 'H 全程无 JS 报错', '; '.join(errs[:3]))
    b.close()

sys.exit(0 if R.summary() else 1)
