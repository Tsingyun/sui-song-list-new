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
# hero/ 下 19 张由 scripts/build_hero_assets.py 从源图统一生成（只取透明底 PNG，
# 白底 JPG 不抠图直接跳过；裁到人物包围盒、限高 1600、WebP q82）。
# 要换图：改脚本里的源清单后重跑即可，勿手改产物。
HERO_ART = [
    'sui-fullbody.webp', 'sui-short.webp', 'sui-chibi.webp',   # 早期三张（首项兼作加载失败兜底）
    'hero/hero-01.webp', 'hero/hero-02.webp', 'hero/hero-03.webp', 'hero/hero-04.webp',
    'hero/hero-05.webp', 'hero/hero-06.webp', 'hero/hero-07.webp', 'hero/hero-08.webp',
    'hero/hero-09.webp', 'hero/hero-10.webp', 'hero/hero-11.webp', 'hero/hero-12.webp',
    'hero/hero-13.webp', 'hero/hero-14.webp', 'hero/hero-15.webp', 'hero/hero-16.webp',
    'hero/hero-17.webp', 'hero/hero-18.webp', 'hero/hero-19.webp',
]

# 桌宠（可选功能，默认不加载）：整目录发布到 docs/assets/pet/。
# 资源由 scripts/build_pet_assets.py 整理生成（贴图 PNG→WebP、vendor three.js、PMX 模型），
# 前端只在用户点顶栏开关时才 import —— 首屏零成本。
# 若要下线这个功能：删除 scripts/sitegen/assets/pet/ 即可，构建与其余功能不受影响。
PET_ASSETS = 'pet'

# 3D 音乐档案馆：ES 模块整目录发布到 docs/assets/museum/，同样只在进入 #/museum 时才 import。
# three.js 运行时从 assets/pet/ 里那份已 vendor 的 r171 复制到 museum/vendor/，
# 模块内用相对路径 import —— 不依赖 importmap，桌宠下线也不影响音乐馆。
MUSEUM_ASSETS = 'museum'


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
    # museum.css 放最后：音乐馆是独立视觉版面，允许覆盖通用排版
    files = ['tokens.css', 'base.css', 'sui.css', 'layout.css', 'components.css',
             'views.css', 'responsive.css', 'museum.css']
    return '\n'.join(read_asset('css', f) for f in files)


def js_bundle():
    files = ['domain.js', 'core.js', 'components.js', 'view-home.js',
             'view-songs.js', 'view-song.js', 'view-catalogs.js',
             'view-insights.js', 'view-requests.js', 'view-about.js',
             'view-museum.js', 'app.js']
    return '\n'.join(read_asset('js', f) for f in files)


def copy_static_assets():
    """Binary art assets referenced by relative path from docs/index.html."""
    out_dir = os.path.join(DOCS_DIR, 'assets')
    os.makedirs(out_dir, exist_ok=True)
    for fn in ['logo.png', 'sui-avatar.webp', 'sui-chibi.webp', 'sui-portrait.webp',
               'sui-fullbody.webp', 'sui-short.webp', 'sui-bird.png', 'sui-cursor.png',
               'sui-gallery-ribbon.webp', 'sui-gallery-smile.webp',
               'sui-gallery-summer.webp', 'sui-gallery-heart.webp',
               'sui-gallery-star.webp'] + HERO_ART:
        src = os.path.join(ASSETS_DIR, fn)
        if os.path.exists(src):
            dst = os.path.join(out_dir, fn)
            # HERO_ART 允许放子目录（hero/…），按原结构落盘，前端相对路径才成立
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy(src, dst)


def copy_pet_assets():
    """桌宠资源整目录拷贝。

    刻意用 dirs_exist_ok 而不是先 rmtree：构建脚本跑在 GitHub Actions 里，
    对 docs/ 下的目录只增不删更安全（残留的旧贴图只是多占几 KB，不会让站点出错）。
    """
    src = os.path.join(ASSETS_DIR, PET_ASSETS)
    if not os.path.isdir(src):
        return
    shutil.copytree(src, os.path.join(DOCS_DIR, 'assets', PET_ASSETS), dirs_exist_ok=True)


def copy_museum_assets():
    """3D 音乐档案馆：模块目录 + three.js 运行时。

    模块内 `import * as THREE from './vendor/three.module.js'`，走相对路径而不是
    importmap —— 桌宠是否启用、甚至 pet 目录是否还在，都不影响音乐馆。
    真找不到 three 时只打印警告：前端会降级成封面网格，整站不受影响。
    """
    src = os.path.join(ASSETS_DIR, MUSEUM_ASSETS)
    if os.path.isdir(src):
        shutil.copytree(src, os.path.join(DOCS_DIR, 'assets', MUSEUM_ASSETS),
                        dirs_exist_ok=True)
    vendor = os.path.join(DOCS_DIR, 'assets', MUSEUM_ASSETS, 'vendor')
    os.makedirs(vendor, exist_ok=True)
    for fn in ('three.module.js', 'three.core.js'):
        for base in (os.path.join(ASSETS_DIR, 'pet'), os.path.join(src, 'vendor')):
            cand = os.path.join(base, fn)
            if os.path.exists(cand):
                shutil.copy(cand, os.path.join(vendor, fn))
                break
        else:
            print('WARN: 缺少 three 运行时 %s，音乐馆将降级为封面网格' % fn)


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


def build():
    js = js_bundle()
    check_js_syntax(js)          # 先验后写：语法坏了宁可不出产物
    payload = {'songs': datalayer.build_song_payload(),
               'requests': reqstats.build_request_payload(),
               'heroArt': ['assets/' + fn for fn in HERO_ART]}

    with open(os.path.join(ASSETS_DIR, 'logo.png'), 'rb') as f:
        logo_uri = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

    html = read_asset('skeleton.html')
    html = html.replace('__BILI_SPACE_URL__', BILI_SPACE_URL)
    html = html.replace('__LOGO_DATA_URI__', logo_uri)
    html = html.replace('<!--INLINE_CSS-->', '<style>\n' + css_bundle() + '\n</style>')
    html = html.replace('<!--INLINE_DATA-->',
                        '<script>window.SUI=' + payload_json(payload) + ';</script>')
    html = html.replace('<!--INLINE_JS-->', '<script>\n' + js + '\n</script>')

    out = os.path.join(DOCS_DIR, 'index.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    copy_static_assets()
    copy_pet_assets()
    copy_museum_assets()
    print('Written: %s (%.1f KB)' % (out, os.path.getsize(out) / 1024))
    return out
