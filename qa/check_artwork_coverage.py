# -*- coding: utf-8 -*-
"""封面补全验收（2026-12-09）：泠鸢/ChiliChill 修正落进产物、封面映射自洽、
首页唱片墙仍能拿到 256 小图、缺封面歌曲清单与数据文件一致。"""
import json
import os
import sys
from urllib.parse import quote

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('封面补全 / 泠鸢标签 / ChiliChill 原唱合并')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

art = json.load(open(os.path.join(ROOT, 'data', 'song_artwork.json'), encoding='utf-8'))['songs']
songs = json.load(open(os.path.join(ROOT, 'data', 'song_data.json'), encoding='utf-8'))['songs']
confirmed = [v for v in art.values() if v.get('status') == 'confirmed']
missing_file = [v['name'] for v in confirmed if not v.get('file') or not os.path.exists(
    os.path.join(ROOT, 'docs', v['file'].replace('/', os.sep)))]
missing_wall = [v['name'] for v in confirmed if v.get('file') and not os.path.exists(
    os.path.join(ROOT, 'docs', v['file'].replace('assets/covers/', 'assets/wall/', 1).replace('/', os.sep)))]

PAYLOAD = """() => {
  const S = window.SUI.songs;
  const by = {}; S.songs.forEach(s => by[s.name] = s);
  const chili = ['丑马', 'Pink Flavor', '眼镜的葬礼'].map(n => by[n]);
  return {
    total: S.songs.length,
    withArt: S.songs.filter(s => s.art).length,
    withWall: S.songs.filter(s => s.wall).length,
    yousa: ['社畜烧酒', '黑猫', '萤梦'].map(n => by[n]),
    chili: chili,
    faxue: (() => { const x = by['发如雪']; return x && { art: x.art, artist: x.artist }; })(),
    anyOld: S.songs.filter(s => /ChiliChill演唱/.test(s.artist)).map(s => s.name)
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    sitelib.goto(pg, URL + '#/')
    pg.wait_for_timeout(700)
    d = pg.evaluate(PAYLOAD)

    R.ok(d['total'] == len(songs), '产物歌曲数 %d 与数据一致' % d['total'])
    R.ok(d['withArt'] == len(confirmed), '产物封面数 %d 与封面库一致' % d['withArt'],
         '产物 %d / 库 %d' % (d['withArt'], len(confirmed)))
    R.ok(d['withArt'] >= 900, '封面覆盖 ≥900 首（实际 %d）' % d['withArt'])
    R.ok(missing_file == [], 'confirmed 记录都有图片文件', str(missing_file[:5]))
    R.ok(missing_wall == [], 'confirmed 记录都有首页 256 小图', str(missing_wall[:5]))
    R.ok(d['withWall'] == d['withArt'], '产物 wall 路径齐全', '%d/%d' % (d['withWall'], d['withArt']))

    a, b2, c = d['yousa']
    R.ok(a and '古风' not in (a['tags'] or []), '《社畜烧酒》不再标古风', str(a and a['tags']))
    R.ok(b2 and '古风' not in (b2['tags'] or []), '《黑猫》不再标古风', str(b2 and b2['tags']))
    R.ok(c and '古风' in (c['tags'] or []), '《萤梦》保留古风', str(c and c['tags']))
    R.ok(all(x and x['artist'] == 'ChiliChill' for x in d['chili']),
         '3 首 ChiliChill 原唱已合并', str([x and x['artist'] for x in d['chili']]))
    R.ok(d['anyOld'] == [], '产物无「ChiliChill演唱」残留', str(d['anyOld'][:5]))
    # 《丑马》在曲库里只有「翻自乐正绫」版本，没有可确认的原曲封面，留默认封面
    R.ok(all(x and x.get('art') for x in d['chili'] if x['name'] != '丑马'),
         '《Pink Flavor》《眼镜的葬礼》封面已跟着原唱合并迁过来')

    # 详情路由：封面能渲染出来
    sitelib.goto(pg, URL + '#/song/' + quote('Pink Flavor', safe=''))
    pg.wait_for_timeout(600)
    loaded = pg.evaluate("""() => Array.from(document.images).some(
        im => /Pink|3cd67f6/.test(im.src) && im.naturalWidth > 0)""")
    R.ok(loaded, '详情页《Pink Flavor》封面可加载')
    R.ok(bool(d['faxue'] and d['faxue'].get('art')),
         '《发如雪》有封面（異體字 髮/發 双向匹配回归）', str(d['faxue']))
    R.ok(not errs, '无控制台错误', str(errs[:3])[:200])
    pg.close()
    b.close()

R.summary()
