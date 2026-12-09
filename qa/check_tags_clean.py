# -*- coding: utf-8 -*-
"""标签清洗验收（2026-12-09）：汪峰两首标摇滚、全库无艺术家名标签、无空标签、
标签种类收敛到 26、标签筛选真的能筛到、标签分布页与数据一致。"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('标签清洗（摇滚补标 / 艺术家名标签 / 空标签 / 分布口径）')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()

BAD_TAGS = ['EGOIST', 'ヨルシカ', 'supercell', '結束バンド', 'Mili', 'ずっと真夜中でいいのに。']
EN_TIERS = ['frequent', 'occasional', 'rare']

PAYLOAD = """() => {
  const S = window.SUI.songs;
  const byName = {};
  S.songs.forEach(s => { byName[s.name] = s; });
  const bad = S.songs.filter(s => (s.tags || []).some(t => BAD.includes(t))).map(s => s.name);
  const empty = S.songs.filter(s => !s.tags || !s.tags.length).map(s => s.name);
  const dup = S.songs.filter(s => new Set(s.tags || []).size !== (s.tags || []).length).map(s => s.name);
  const tooMany = S.songs.filter(s => (s.tags || []).length > 3).map(s => s.name);
  const tagNames = S.tags.map(t => t.tag);
  return {
    total: S.songs.length,
    tagNames: tagNames,
    tagCount: tagNames.length,
    wangfeng: { '在雨中': byName['在雨中'], '花火': byName['花火'] },
    bad: bad, empty: empty, dup: dup, tooMany: tooMany,
    vocaloid: S.songs.filter(s => (s.tags || []).includes('Vocaloid')).length
  };
}""".replace('BAD', repr(BAD_TAGS).replace("'", '"'))

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(700)
    d = pg.evaluate(PAYLOAD)

    R.ok(d['bad'] == [], '全库无艺术家名标签', str(d['bad'][:5]))
    R.ok(d['empty'] == [], '全库无空标签', str(d['empty'][:5]))
    R.ok(d['dup'] == [], '单曲标签无重复', str(d['dup'][:5]))
    R.ok(d['tooMany'] == [], '单曲标签 ≤3', str(d['tooMany'][:5]))
    for nm in ('在雨中', '花火'):
        s = d['wangfeng'][nm]
        R.ok(s and '摇滚' in s['tags'] and '流行' in s['tags'],
             '%s 标为 摇滚/流行' % nm, str(s and s['tags']))
    R.ok(d['tagCount'] == 26, '标签种类 26（实际 %d）' % d['tagCount'])
    R.ok('Vocaloid' in d['tagNames'] and d['vocaloid'] > 100,
         'Vocaloid 标签覆盖 %d 首' % d['vocaloid'])

    # 标签分布页：行数与种类一致，且能点进筛选
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(600)
    n = pg.evaluate("() => document.querySelectorAll('#ins-tags .ins-bar').length")
    R.ok(n == 10, '标签分布取前 10（实际 %d）' % n)
    flag = pg.evaluate("() => (document.querySelector('#ins-tags .flag-link')||{}).textContent||''")
    R.ok('26' in flag, '标签分布写「26 个标签」', flag.strip())

    # 筛选：摇滚 → 总数 169，且两首歌都在摇滚集合里
    sitelib.goto(pg, URL + '#/songs?tag=%E6%91%87%E6%BB%9A')
    pg.wait_for_timeout(600)
    meta = pg.evaluate("() => (document.querySelector('#songMeta')||{}).textContent||''")
    rows = pg.evaluate("() => Array.from(document.querySelectorAll('#songTable tr[data-song]')).map(tr => tr.dataset.song)")
    R.ok('共 169 首' in meta, '筛选「摇滚」总数 169', meta.strip())
    R.ok(len(rows) > 0, '摇滚筛选有结果行', 'rows=%d' % len(rows))
    R.ok(all(('摇滚' in (d['wangfeng'][n]['tags'])) for n in ('在雨中', '花火')),
         '两首歌都在「摇滚」集合内')
    pg.close()
    R.ok(not errs, '全程控制台零报错', str(errs[:2]))
    b.close()

sys.exit(0 if R.summary() else 1)
