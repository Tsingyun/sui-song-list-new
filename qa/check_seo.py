# -*- coding: utf-8 -*-
"""阶段六验收：SEO / 分享元信息。

不只看 index.html 里的静态标签，**逐路由**验证换页后 title / description / og:*
是否跟着换、canonical 是否始终不动、JSON-LD 是否可解析、robots 与 sitemap 是否可达。
"""
import json
import os
import sys
import urllib.request

import sitelib

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright

PASS, FAIL = [], []


def ok(cond, msg):
    (PASS if cond else FAIL).append(msg)
    print(('  ✓ ' if cond else '  ✗ ') + msg, flush=True)


URL, _SRV = sitelib.setup()
# sitelib 给的地址指向 /index.html，取根目录要砍掉这一段，
# 否则会去抓 /index.html/robots.txt（404）
BASE = URL.rsplit('/index.html', 1)[0]

META = """() => {
  const g = (attr, key) => {
    const el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    return el ? el.getAttribute('content') : null;
  };
  const ld = document.querySelector('script[type="application/ld+json"]');
  const can = document.querySelector('link[rel="canonical"]');
  return {
    title: document.title,
    desc: g('name', 'description'),
    ogTitle: g('property', 'og:title'),
    ogDesc: g('property', 'og:description'),
    ogUrl: g('property', 'og:url'),
    ogImage: g('property', 'og:image'),
    twCard: g('name', 'twitter:card'),
    twImage: g('name', 'twitter:image'),
    canonical: can ? can.getAttribute('href') : null,
    ld: ld ? ld.textContent : null,
    themeColor: document.head.querySelectorAll('meta[name="theme-color"]').length,
  };
}"""


def img_size(path):
    with open(path, 'rb') as f:
        head = f.read(4)
        if head[:2] != b'\xff\xd8':
            return None
        f.seek(2)
        while True:
            b = f.read(1)
            while b != b'\xff':
                b = f.read(1)
            marker = f.read(1)
            while marker == b'\xff':
                marker = f.read(1)
            if marker in (b'\xc0', b'\xc1', b'\xc2'):
                f.read(3)
                h = int.from_bytes(f.read(2), 'big')
                w = int.from_bytes(f.read(2), 'big')
                return (w, h)
            ln = int.from_bytes(f.read(2), 'big')
            f.seek(ln - 2, 1)


def fetch(path):
    try:
        with urllib.request.urlopen(BASE + path, timeout=10) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except Exception as e:
        return None, str(e)


with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader',
                                '--enable-unsafe-swiftshader'])
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(URL, wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_timeout(1200)

    print('\n[A] 静态 head', flush=True)
    m = pg.evaluate(META)
    ok(m['canonical'] == 'https://suijisui.uk/', 'canonical = %s' % m['canonical'])
    ok(m['ogImage'] == 'https://suijisui.uk/assets/og.jpg', 'og:image 指向站内大图')
    ok(m['twCard'] == 'summary_large_image', 'twitter:card = summary_large_image')
    ok(m['twImage'] == m['ogImage'], 'twitter:image 与 og:image 一致')
    ok(m['themeColor'] >= 2, 'theme-color 明暗两套（%d 条）' % m['themeColor'])

    print('\n[B] JSON-LD', flush=True)
    try:
        ld = json.loads(m['ld'])
        ok(ld.get('@type') == 'WebSite', 'JSON-LD @type = %s' % ld.get('@type'))
        ok(ld.get('url') == 'https://suijisui.uk/', 'JSON-LD url 为站根')
        ok(ld.get('author', {}).get('name') == '岁己SUI', 'JSON-LD 作者 = 岁己SUI')
        ok('SearchAction' in json.dumps(ld, ensure_ascii=False), 'JSON-LD 声明站内搜索')
    except Exception as e:
        ok(False, 'JSON-LD 无法解析：%s' % e)

    print('\n[C] 分享图文件', flush=True)
    ogp = os.path.join(sitelib.ROOT, 'docs', 'assets', 'og.jpg')
    ok(os.path.exists(ogp), 'docs/assets/og.jpg 存在')
    if os.path.exists(ogp):
        sz = img_size(ogp)
        ok(sz == (1200, 630), '分享图尺寸 = %s（要求 1200×630）' % (sz,))
        kb = os.path.getsize(ogp) / 1024
        ok(kb < 300, '分享图体积 %.0f KB < 300 KB' % kb)
        st, _ = fetch('/assets/og.jpg')
        ok(st == 200, '分享图可通过 HTTP 取到（%s）' % st)

    print('\n[D] 首页元信息', flush=True)
    ok(m['title'] == '岁己SUI · 歌单档案', '首页 title = %s' % m['title'])
    ok('歌单档案' in (m['desc'] or ''), '首页 description 有内容')
    ok(m['ogUrl'] == 'https://suijisui.uk/', '首页 og:url 为站根')

    print('\n[E] 歌曲页换页同步', flush=True)
    pg.evaluate("() => { location.hash = '#/song/' + encodeURIComponent('君の知らない物語'); }")
    pg.wait_for_timeout(1500)
    s = pg.evaluate(META)
    ok(s['title'].startswith('君の知らない物語'), '歌曲页 title = %s' % s['title'])
    ok('君の知らない物語' in (s['desc'] or ''), '歌曲页 description 含歌名')
    ok('supercell' in (s['desc'] or ''), '歌曲页 description 含原唱：%s' % (s['desc'] or '')[:80])
    ok('演唱 19 次' in (s['desc'] or '') or '演唱 18 次' in (s['desc'] or ''),
       '歌曲页 description 含真实演唱次数')
    ok(s['ogTitle'] == s['title'], 'og:title 与 title 同步')
    ok(s['ogDesc'] == s['desc'], 'og:description 与 description 同步')
    ok('#/song/' in (s['ogUrl'] or ''), 'og:url 带上具体页面：%s' % s['ogUrl'])
    ok(s['canonical'] == 'https://suijisui.uk/', '歌曲页 canonical 不动（仍为站根）')

    print('\n[F] 演出页换页同步', flush=True)
    d = pg.evaluate("() => (window.SUIDomain.dates() || {})")
    day = pg.evaluate("""() => { const D = window.SUIDomain;
        const ds = D.stats ? D.stats().last : null; return ds; }""")
    pg.evaluate("(dt) => { location.hash = '#/live/' + dt; }", d and day or '2026-12-10')
    pg.wait_for_timeout(1500)
    l = pg.evaluate(META)
    ok('演出' in (l['title'] or ''), '演出页 title = %s' % l['title'])
    ok('直播' in (l['desc'] or ''), '演出页 description 是该场次的：%s' % (l['desc'] or '')[:80])
    ok(l['canonical'] == 'https://suijisui.uk/', '演出页 canonical 不动')

    print('\n[G] 回到首页要恢复', flush=True)
    pg.evaluate("() => { location.hash = '#/'; }")
    pg.wait_for_timeout(1200)
    h = pg.evaluate(META)
    ok(h['title'] == '岁己SUI · 歌单档案', '回首页 title 复原')
    ok(h['desc'] == '虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。',
       '回首页 description 复原（不残留歌曲页文案）')

    print('\n[H] robots / sitemap', flush=True)
    st, txt = fetch('/robots.txt')
    ok(st == 200, 'robots.txt 可取（%s）' % st)
    ok('Sitemap: https://suijisui.uk/sitemap.xml' in (txt or ''), 'robots 指向 sitemap')
    st2, sm = fetch('/sitemap.xml')
    ok(st2 == 200, 'sitemap.xml 可取（%s）' % st2)
    ok('<loc>https://suijisui.uk/</loc>' in (sm or ''), 'sitemap 含站根')
    ok('<lastmod>' in (sm or ''), 'sitemap 带 lastmod')
    ok('#/' not in (sm or ''), 'sitemap 不含 hash 地址（非法条目）')

    ok(not errs, '全程无 JS 报错%s' % ('' if not errs else '：' + errs[0]))
    b.close()

print('\n══════════ 汇总：%d 通过 / %d 失败 ══════════' % (len(PASS), len(FAIL)))
for f in FAIL:
    print('  ✗ ' + f)
sys.exit(1 if FAIL else 0)
