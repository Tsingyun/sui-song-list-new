# -*- coding: utf-8 -*-
"""Assemble the final single-file website: skeleton + inlined CSS/JS + JSON payload.

No third-party dependencies (GitHub Actions runs this with plain stdlib).
Output: docs/index.html  (deterministic — no timestamps inside the payload).
"""
import base64
import json
import os
import shutil
import subprocess
import tempfile

from . import datalayer, reqstats

SITEGEN_DIR = os.path.dirname(os.path.abspath(__file__))
ASSETS_DIR = os.path.join(SITEGEN_DIR, 'assets')
PROJECT_ROOT = os.path.dirname(os.path.dirname(SITEGEN_DIR))
DOCS_DIR = os.path.join(PROJECT_ROOT, 'docs')

# 外链常量（左上角品牌位指向岁己SUI 的 B站个人空间；改动只需改这一处）
BILI_SPACE_URL = 'https://space.bilibili.com/1954091502'

# 首页立绘候选清单（唯一的维护点）：
# 把新立绘放进 scripts/sitegen/assets/（可放子目录）后，在此加一行相对路径即可参与轮换，
# builder 会按原目录结构拷贝进 docs/assets/ 并注入前端 window.SUI.heroArt。
# 顺序 = 页面上的切换顺序（自动轮换与「上一张 / 下一张」同源）。
# 第一项同时作为加载失败时的兜底图，建议保持为 1080×2338 的全身立绘。
# hero/ 下 21 张由 scripts/build_hero_assets.py 从源图统一生成（只取透明底 PNG，
# 白底 JPG 不抠图直接跳过；裁到人物包围盒、限高 1600、WebP q82）。
# 要换图：改脚本里的源清单后重跑即可，勿手改产物。
HERO_ART = [
    # 2026-12-05 起首页主视觉固定为这两张轮换（完整立绘 ⇄ 上半身特写）。
    # 顺序即轮换顺序，首项兼作加载失败的兜底图。
    'hero/hero-01.webp', 'hero/hero-02.webp',
    'sui-fullbody.webp', 'sui-short.webp', 'sui-chibi.webp',   # 早期三张，留给其它位置
    'hero/hero-03.webp', 'hero/hero-04.webp', 'hero/hero-05.webp', 'hero/hero-06.webp',
    'hero/hero-07.webp', 'hero/hero-08.webp', 'hero/hero-09.webp', 'hero/hero-10.webp',
    'hero/hero-11.webp', 'hero/hero-12.webp', 'hero/hero-13.webp', 'hero/hero-14.webp',
    'hero/hero-15.webp', 'hero/hero-16.webp', 'hero/hero-17.webp', 'hero/hero-18.webp',
    'hero/hero-19.webp', 'hero/hero-20.webp', 'hero/hero-21.webp',
]

# 演出日详情页右栏的「本场舞台形象」候选（v5.2）。
# 筛选口径（都是从 HERO_ART 的透明底立绘里挑的，不再单独拷贝资源）：
#   · 单人竖构图、四肢完整、四周无文字水印；
#   · 构图重心在上半身 —— 这一格是「竖幅海报 + 底边渐隐」，会被裁到 3:4，
#     太靠下的人物（例如只到脚的那种）裁完只剩一条腿；
#   · 深色服装优先：这一格落在纸面右下角，浅色衣服会和纸底糊在一起。
# 前端按演出日取（同一日期永远同一张，见 view-live.js 的 liveArtFor）。
LIVE_ART = [
    'hero/hero-02.webp', 'hero/hero-05.webp', 'hero/hero-08.webp',
    'hero/hero-14.webp', 'hero/hero-18.webp', 'hero/hero-21.webp',
]

# 首页舞台：ES 模块整目录发布到 docs/assets/home/，只在进入 #/ 时才 import。
# three.js 运行时直接复用 assets/museum/vendor/（相对路径 import），不重复 vendor 一份。
HOME_ASSETS = 'home'

# 3D 音乐档案馆：ES 模块整目录发布到 docs/assets/museum/，只在进入 #/museum 时才 import。
# three.js r171 运行时 vendor 在 assets/museum/vendor/ 里，模块内用相对路径 import，
# 不依赖 importmap。
MUSEUM_ASSETS = 'museum'

# 界面版本号：唯一来源。页脚与关于页都读它（构建时把 __SITE_VERSION__ 替换掉）。
SITE_VERSION = 'v5.3.0'

# 站点规范域名（与 docs/CNAME 一致）。canonical / og:url / sitemap 都用它，
# 别在这里写死成带 www 或带尾斜杠的变体 —— 三者必须完全同一个写法。
SITE_URL = 'https://suijisui.uk'


def read_asset(*parts):
    with open(os.path.join(ASSETS_DIR, *parts), encoding='utf-8') as f:
        return f.read()


def payload_json(payload):
    """JSON safe to inline into a <script> block."""
    text = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    # '</' could close the script tag; U+2028/2029 break legacy JS strings
    return (text.replace('</', '<\\/')
                .replace('\u2028', '\\u2028')
                .replace('\u2029', '\\u2029'))


def css_bundle():
    # museum.css 放最后：音乐馆是独立视觉版面，允许覆盖通用排版。
    # stage.css 紧跟 home.css：内页 v5 版面与首页共用 .band / .sec-flag / .ch-rail，
    # 必须在 home.css 之后才能拿到同名选择器的最终值。
    # palette.css 在 stage.css 之后：全局面板与内页共用 .row-wish 等件，顺序不能反。
    files = ['tokens.css', 'base.css', 'sui.css', 'layout.css', 'components.css',
             'views.css', 'responsive.css', 'home.css', 'stage.css', 'palette.css',
             'museum.css']
    return '\n'.join(read_asset('css', f) for f in files)


def js_bundle():
    # fx.js 紧跟 core.js：全站动效引擎依赖 C.$$/C.onRoute，
    # 且各视图在加载时就要能调用 window.SUIFx。
    # palette.js 必须在 page.js **之前**：page.js 构建歌曲表行节点时就要问
    # window.SUIMe（想听状态），拿不到就渲染不出「已加入」。
    files = ['domain.js', 'core.js', 'fx.js', 'palette.js', 'card.js', 'page.js', 'components.js',
             'view-home.js', 'view-songs.js', 'view-song.js', 'view-live.js',
             'view-catalogs.js', 'view-insights.js', 'view-requests.js',
             'view-about.js', 'view-me.js', 'view-review.js', 'view-museum.js', 'app.js']
    return '\n'.join(read_asset('js', f) for f in files)


def copy_static_assets():
    """Binary art assets referenced by relative path from docs/index.html."""
    out_dir = os.path.join(DOCS_DIR, 'assets')
    os.makedirs(out_dir, exist_ok=True)
    for fn in (['logo.png', 'sui-avatar.webp', 'sui-chibi.webp', 'sui-portrait.webp',
                'sui-fullbody.webp', 'sui-short.webp', 'sui-bird.png', 'sui-cursor.png',
                'sui-gallery-ribbon.webp', 'sui-gallery-smile.webp',
                'sui-gallery-heart.webp', 'sui-gallery-star.webp',
                'fonts/archivo-black-latin.woff2', 'fonts/oswald-700-latin.woff2']
               + HERO_ART + LIVE_ART):
        src = os.path.join(ASSETS_DIR, fn)
        if os.path.exists(src):
            dst = os.path.join(out_dir, fn)
            # HERO_ART 允许放子目录（hero/…），按原结构落盘，前端相对路径才成立
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy(src, dst)


def copy_museum_assets():
    """3D 音乐档案馆：模块目录（含 vendor 的 three.js r171）整目录拷贝。

    模块内 `import * as THREE from './vendor/three.module.js'`，走相对路径而不是
    importmap。真找不到 three 时只打印警告：前端会降级成封面网格，整站不受影响。
    """
    src = os.path.join(ASSETS_DIR, MUSEUM_ASSETS)
    if not os.path.isdir(src):
        print('WARN: 缺少 assets/museum/，音乐馆不可用')
        return
    shutil.copytree(src, os.path.join(DOCS_DIR, 'assets', MUSEUM_ASSETS),
                    dirs_exist_ok=True)
    for fn in ('three.module.js', 'three.core.js'):
        if not os.path.exists(os.path.join(src, 'vendor', fn)):
            print('WARN: 缺少 three 运行时 %s，音乐馆将降级为封面网格' % fn)


def copy_home_assets():
    """首页舞台模块整目录拷贝（stage.js；three.js 走 ../museum/vendor/ 相对路径）。"""
    src = os.path.join(ASSETS_DIR, HOME_ASSETS)
    if not os.path.isdir(src):
        print('WARN: 缺少 assets/home/，首页将退化为 CSS 立绘')
        return
    shutil.copytree(src, os.path.join(DOCS_DIR, 'assets', HOME_ASSETS),
                    dirs_exist_ok=True)


def check_js_syntax(code):
    """整包 JS 语法守卫（构建前拦下「整站白屏」这类错误）。

    为什么需要它：每个 js 源文件单独看语法都对，拼进一个 <script> 里却可能出错。
    典型事故是相邻的两个字符串字面量忘了写 `+` —— JS 没有 C 那样的隐式拼接，
    直接抛 `Unexpected string`，主 bundle 一行都不执行，于是 `window.SUICore`
    不存在、所有路由空白。而构建本身不报错、页面也没有任何可见提示，只有打开
    控制台才看得到，很容易当成「页面没渲染」去查错方向。

    用 node --check 兜一层；node 不在 PATH 上时只提示不失败，
    这样 GitHub Actions 与无 node 的机器都还能正常构建。
    """
    node = shutil.which('node')
    if not node:
        print('WARN: 未找到 node，跳过 JS 语法检查')
        return
    tmp = os.path.join(tempfile.gettempdir(), 'sui_bundle_check.js')
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(code)
    try:
        r = subprocess.run([node, '--check', tmp],
                           capture_output=True, text=True, timeout=60,
                           encoding='utf-8', errors='replace')
        if r.returncode != 0:
            raise SystemExit('JS 语法检查未通过（这一版会整站白屏，已中止构建）：\n'
                             + (r.stderr or r.stdout).strip())
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def write_seo_files(stats):
    """robots.txt + sitemap.xml。

    ⚠️ 站点是 hash 路由：`#/songs`、`#/song/xxx` 都不是独立文档，
    搜索引擎与社交平台只会抓 index.html 一份。所以 sitemap 里**只放首页** ——
    把带 # 的地址塞进 sitemap 是无效条目，会降低整个 sitemap 的可信度。
    lastmod 用曲库最后一次演出的日期（数据变了它就会变，不需要手改）。"""
    robots = ('User-agent: *\n'
              'Allow: /\n'
              '\n'
              '# hash 路由不是独立文档，索引一份就够\n'
              'Sitemap: %s/sitemap.xml\n' % SITE_URL)
    with open(os.path.join(DOCS_DIR, 'robots.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(robots)

    lastmod = stats.get('last') or ''
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n'
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               '  <url>\n'
               '    <loc>%s/</loc>\n'
               '%s'
               '    <changefreq>weekly</changefreq>\n'
               '    <priority>1.0</priority>\n'
               '  </url>\n'
               '</urlset>\n'
               % (SITE_URL,
                  ('    <lastmod>%s</lastmod>\n' % lastmod) if lastmod else ''))
    with open(os.path.join(DOCS_DIR, 'sitemap.xml'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(sitemap)
    print('Written: robots.txt / sitemap.xml')


def build():
    js = js_bundle().replace('__SITE_VERSION__', SITE_VERSION)
    check_js_syntax(js)          # 先验后写：语法坏了宁可不出产物
    payload = {'songs': datalayer.build_song_payload(),
               'requests': reqstats.build_request_payload(),
               'heroArt': ['assets/' + fn for fn in HERO_ART],
               'liveArt': ['assets/' + fn for fn in LIVE_ART]}

    with open(os.path.join(ASSETS_DIR, 'logo.png'), 'rb') as f:
        logo_uri = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

    html = read_asset('skeleton.html')
    html = html.replace('__BILI_SPACE_URL__', BILI_SPACE_URL)
    html = html.replace('__SITE_URL__', SITE_URL)
    html = html.replace('__LOGO_DATA_URI__', logo_uri)
    html = html.replace('<!--INLINE_CSS-->', '<style>\n' + css_bundle() + '\n</style>')
    html = html.replace('<!--INLINE_DATA-->',
                        '<script>window.SUI=' + payload_json(payload) + ';</script>')
    html = html.replace('<!--INLINE_JS-->', '<script>\n' + js + '\n</script>')

    out = os.path.join(DOCS_DIR, 'index.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    copy_static_assets()
    copy_museum_assets()
    copy_home_assets()
    write_seo_files(payload['songs']['stats'])
    print('Written: %s (%.1f KB)' % (out, os.path.getsize(out) / 1024))
    return out
