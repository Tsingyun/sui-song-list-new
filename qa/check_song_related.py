# -*- coding: utf-8 -*-
"""歌曲详情页「同原唱歌曲」可见性验收（2026-12-07）。

根因回顾：详情页是唯一用了 P.songTable / P.fillSongs 却没调 P.mount() 的视图 ——
行被 build() 打上 fx-rv（opacity:0），但没人挂表格揭示观察器，于是永远透明。
DOM 里 8 行都在，可见的却是一片空白。旧验收只查 tr[data-song] 存在，
查不出「有内容但看不见」，本套件专守可见性。

运行：py -3.10 -X utf8 qa/check_song_related.py
"""
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('歌曲详情页 · 同原唱歌曲可见性')


def song_url(name):
    return URL + '#/song/' + urllib.parse.quote(name)


def state(pg):
    """表的揭示状态 + 每行的计算样式。"""
    return pg.evaluate("""() => {
      var t = document.querySelector('#relTable');
      if (!t) return {missing:true};
      var rows = [].slice.call(t.tBodies[0].rows);
      return {
        table: t.className,
        n: rows.length,
        names: rows.map(function(r){return r.dataset.song;}),
        artists: rows.map(function(r){return (r.cells[2]||{}).textContent || '';}),
        classes: rows.map(function(r){return r.className;}),
        opacities: rows.map(function(r){return getComputedStyle(r).opacity;}),
        transforms: rows.map(function(r){return getComputedStyle(r).transform;}),
        sec: !!document.querySelector('.sd-sec[data-anchor="related"]'),
        head: (document.querySelector('.sd-sec[data-anchor="related"] .sec-flag')||{}).textContent || ''
      };
    }""")


def settle(pg, sel):
    """瞬时滚动 + 等矩形稳定，避免平滑滚动途中量到旧坐标。"""
    pg.evaluate("""(sel) => {
      var e = document.querySelector(sel);
      var prev = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      e.scrollIntoView({block:'center', behavior:'instant'});
      document.documentElement.style.scrollBehavior = prev;
    }""", sel)
    pg.wait_for_timeout(900)


with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ── A. 有同原唱的歌：DOM 有行，滚动后必须看得见 ──────────────────────
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    sitelib.goto(pg, song_url('花海'))
    pg.wait_for_selector('#relTable tbody tr[data-song]', timeout=20000)
    pg.wait_for_timeout(500)

    pre = state(pg)
    R.ok(pre.get('sec') is True, '同原唱区块存在')
    R.ok('RELATED' in pre.get('head', '') and '同原唱歌曲' in pre.get('head', ''),
         '区块页眉是 03 / RELATED / 同原唱歌曲', pre.get('head', '').strip())
    R.ok(pre.get('n') == 8, '同原唱最多 8 首', str(pre.get('n')))
    R.ok(len(set(pre.get('names', []))) == pre.get('n'), '同原唱表无重复行')
    R.ok('花海' not in pre.get('names', []), '排除自身')
    R.ok(all('周杰伦' in a for a in pre.get('artists', [])),
         '每行原唱都是周杰伦', ','.join(pre.get('artists', [])[:3]))

    settle(pg, '#relTable')
    seen = state(pg)
    R.ok('fx-in' in seen.get('table', ''), '滚动到表后表获得 fx-in', seen.get('table'))
    R.ok(all('fx-in' in c for c in seen.get('classes', [])),
         '滚动到表后每一行都获得 fx-in', ','.join(seen.get('classes', [])[:3]))
    R.ok(all(float(o) > 0.99 for o in seen.get('opacities', [])),
         '滚动到表后每行 opacity=1（核心回归点）',
         ','.join(seen.get('opacities', [])[:4]))
    R.ok(all(t in ('none', 'matrix(1, 0, 0, 1, 0, 0)')
             for t in seen.get('transforms', [])),
         '行位移归零，没有停在 translateY(10px)',
         ','.join(seen.get('transforms', [])[:3]))
    R.ok(seen.get('names') == pre.get('names'), '揭示只改样式、不改行顺序')
    R.ok(not errs, '页面无 JS 报错', '; '.join(errs[:2]))

    # ── B. 排序后仍可见（不能因为重排把 fx-in 丢了） ──────────────────────
    pg.click('#relTable th[data-sort="name"]')
    pg.wait_for_timeout(650)
    sorted_state = state(pg)
    R.ok(sorted_state.get('names') != seen.get('names', []),
         '点表头后顺序变化（排序可用）')
    R.ok(all(float(o) > 0.99 for o in sorted_state.get('opacities', [])),
         '排序后每行仍可见', ','.join(sorted_state.get('opacities', [])[:4]))
    R.ok(sorted_state.get('n') == 8, '排序后没丢行', str(sorted_state.get('n')))

    # ── C. 换页回来仍能揭示（observer 重挂、不复用旧 fx-in） ──────────────
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(400)
    sitelib.goto(pg, song_url('花海'))
    pg.wait_for_selector('#relTable tbody tr[data-song]', timeout=20000)
    pg.wait_for_timeout(400)
    settle(pg, '#relTable')
    again = state(pg)
    R.ok(again.get('n') == 8, '换页回来同原唱仍是 8 行', str(again.get('n')))
    R.ok('fx-in' in again.get('table', ''), '换页回来表仍获得 fx-in')
    R.ok(all(float(o) > 0.99 for o in again.get('opacities', [])),
         '换页回来每行仍可见', ','.join(again.get('opacities', [])[:4]))

    # ── D. 独苗歌手：没有同原唱时区块和表都不该出现空壳 ──────────────────
    # 用《恶作剧》(王蓝茵)：旧用例《想和你迎着台风去看海》的 artist 是
    # 桑拿猫黑糖/洛天依，多歌手拆分后洛天依名下有 15 首，已不再是独苗。
    sitelib.goto(pg, song_url('恶作剧'))
    pg.wait_for_timeout(900)
    lone = pg.evaluate("""() => ({
      sec: !!document.querySelector('.sd-sec[data-anchor="related"]'),
      rel: !!document.querySelector('#relTable'),
      title: document.title
    })""")
    R.ok(lone['sec'] is False and lone['rel'] is False,
         '没有同原唱时不渲染空区块',
         'sec=%s rel=%s' % (lone['sec'], lone['rel']))
    R.ok('恶作剧' in lone['title'], '独苗歌详情页本身正常', lone['title'])

    # ── E. reduced-motion 下内容直接可见 ────────────────────────────────
    pg2 = b.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    sitelib.goto(pg2, song_url('花海'))
    pg2.wait_for_selector('#relTable tbody tr[data-song]', timeout=20000)
    pg2.wait_for_timeout(400)
    rm = state(pg2)
    R.ok(all(float(o) > 0.99 for o in rm.get('opacities', [])),
         '减弱动效下不等滚动就可见', ','.join(rm.get('opacities', [])[:4]))
    pg2.close()
    pg.close()
    b.close()

ok = R.summary()
if SRV:
    SRV.shutdown()
sys.exit(0 if ok else 1)
