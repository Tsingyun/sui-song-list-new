# -*- coding: utf-8 -*-
"""阶段六 · SEO / 分享：
   ① skeleton.html 补 canonical / theme-color / OG / Twitter / JSON-LD
   ② builder.py 加 SITE_URL 常量，并生成 robots.txt + sitemap.xml
   ③ core.js 在换页时同步 description / og:* （支持视图提供 view.desc）
   ④ 歌曲页与演出页提供真实描述（分享出去不是一句通用文案）
每条替换都断言命中恰好 1 次。"""
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', 'scripts', 'sitegen') + os.sep

FILES = {}


def load(p):
    if p not in FILES:
        with io.open(p, 'r', encoding='utf-8', newline='') as f:
            FILES[p] = f.read().replace('\r\n', '\n')
    return FILES[p]


def save(p):
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(FILES[p].replace('\n', '\r\n'))


def sub(p, old, new, what):
    t = load(p)
    n = t.count(old)
    if n != 1:
        print('MISS/AMBIG [%s] 命中 %d 次' % (what, n))
        sys.exit(1)
    FILES[p] = t.replace(old, new)
    print('ok  %s' % what)


SKEL = os.path.join(ROOT, 'assets', 'skeleton.html')
BUILDER = os.path.join(ROOT, 'builder.py')
CORE = os.path.join(ROOT, 'assets', 'js', 'core.js')
VSONG = os.path.join(ROOT, 'assets', 'js', 'view-song.js')
VLIVE = os.path.join(ROOT, 'assets', 'js', 'view-live.js')

# ── ① head ────────────────────────────────────────────────────────────────
sub(SKEL,
    """<meta name="description" content="虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。">""",
    """<meta name="description" content="虚拟主播岁己SUI的完整歌单档案：1175 首歌的演唱记录、录播片段、数据洞察与点歌统计。">
<meta name="author" content="岁己SUI 歌单档案">
<!-- 规范网址：hash 路由不是独立文档，所有页面共用这一个 canonical（片段被搜索引擎忽略，
     写 /#/song/xxx 只会让爬虫多抓一堆等价网址）。分享时具体到哪一页由 og:url 负责。 -->
<link rel="canonical" href="__SITE_URL__/">
<meta name="theme-color" content="#f6f3eb" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#121211" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<!-- 社交卡片：站点是单页 hash 路由，爬虫抓不到「每一首歌」的独立 HTML，
     所以分享图固定用一张 1200×630 的站级大图（scripts/build_og.py 生成）。 -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="岁己SUI · 歌单档案">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="岁己SUI · 歌单档案">
<meta property="og:description" content="虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。">
<meta property="og:url" content="__SITE_URL__/">
<meta property="og:image" content="__SITE_URL__/assets/og.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="岁己SUI 歌单档案：唱片墙与收录统计">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="岁己SUI · 歌单档案">
<meta name="twitter:description" content="虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。">
<meta name="twitter:image" content="__SITE_URL__/assets/og.jpg">""",
    'head 增加 canonical/theme-color/OG/Twitter')

sub(SKEL,
    """<!--INLINE_CSS-->""",
    """<!-- 结构化数据：告诉搜索引擎这是一个「网站 + 一个虚拟主播」，
     并声明站内搜索入口（Google 会在结果页给出站内搜索框）。 -->
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"WebSite",
 "name":"岁己SUI · 歌单档案","alternateName":"岁己SUI 歌单档案",
 "url":"__SITE_URL__/","inLanguage":"zh-CN",
 "description":"虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。",
 "author":{"@type":"Person","name":"岁己SUI","alternateName":"岁己",
   "url":"__BILI_SPACE_URL__","sameAs":["__BILI_SPACE_URL__"]},
 "potentialAction":{"@type":"SearchAction",
   "target":{"@type":"EntryPoint","urlTemplate":"__SITE_URL__/#/songs?q={search_term_string}"},
   "query-input":"required name=search_term_string"}}
</script>
<!--INLINE_CSS-->""",
    'head 增加 JSON-LD')

# ── ② builder：域名常量 + robots/sitemap ──────────────────────────────────
sub(BUILDER,
    """# 界面版本号：唯一来源。页脚与关于页都读它（构建时把 __SITE_VERSION__ 替换掉）。
SITE_VERSION = 'v5.2.0'""",
    """# 界面版本号：唯一来源。页脚与关于页都读它（构建时把 __SITE_VERSION__ 替换掉）。
SITE_VERSION = 'v5.3.0'

# 站点规范域名（与 docs/CNAME 一致）。canonical / og:url / sitemap 都用它，
# 别在这里写死成带 www 或带尾斜杠的变体 —— 三者必须完全同一个写法。
SITE_URL = 'https://suijisui.uk'""",
    'builder 增加 SITE_URL 并升版本')

sub(BUILDER,
    """    html = read_asset('skeleton.html')
    html = html.replace('__BILI_SPACE_URL__', BILI_SPACE_URL)""",
    """    html = read_asset('skeleton.html')
    html = html.replace('__BILI_SPACE_URL__', BILI_SPACE_URL)
    html = html.replace('__SITE_URL__', SITE_URL)""",
    'builder 替换 __SITE_URL__')

sub(BUILDER,
    """    copy_static_assets()
    copy_museum_assets()
    copy_home_assets()""",
    """    copy_static_assets()
    copy_museum_assets()
    copy_home_assets()
    write_seo_files(payload['songs']['stats'])""",
    'builder 调用 write_seo_files')

sub(BUILDER,
    """def build():""",
    """def write_seo_files(stats):
    \"\"\"robots.txt + sitemap.xml。

    ⚠️ 站点是 hash 路由：`#/songs`、`#/song/xxx` 都不是独立文档，
    搜索引擎与社交平台只会抓 index.html 一份。所以 sitemap 里**只放首页** ——
    把带 # 的地址塞进 sitemap 是无效条目，会降低整个 sitemap 的可信度。
    lastmod 用曲库最后一次演出的日期（数据变了它就会变，不需要手改）。\"\"\"
    robots = ('User-agent: *\\n'
              'Allow: /\\n'
              '\\n'
              '# hash 路由不是独立文档，索引一份就够\\n'
              'Sitemap: %s/sitemap.xml\\n' % SITE_URL)
    with open(os.path.join(DOCS_DIR, 'robots.txt'), 'w', encoding='utf-8', newline='\\n') as f:
        f.write(robots)

    lastmod = stats.get('last') or ''
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\\n'
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\\n'
               '  <url>\\n'
               '    <loc>%s/</loc>\\n'
               '%s'
               '    <changefreq>weekly</changefreq>\\n'
               '    <priority>1.0</priority>\\n'
               '  </url>\\n'
               '</urlset>\\n'
               % (SITE_URL,
                  ('    <lastmod>%s</lastmod>\\n' % lastmod) if lastmod else ''))
    with open(os.path.join(DOCS_DIR, 'sitemap.xml'), 'w', encoding='utf-8', newline='\\n') as f:
        f.write(sitemap)
    print('Written: robots.txt / sitemap.xml')


def build():""",
    'builder 增加 write_seo_files')

# ── ③ core.js 换页同步 meta ───────────────────────────────────────────────
sub(CORE,
    """    // 页面标题
    var t = '岁己SUI · 歌单档案';
    if (view.title) {
      var vt = typeof view.title === 'function' ? view.title(parsed.params, parsed) : view.title;
      if (vt) t = vt + ' · 岁己SUI 歌单档案';
    }
    document.title = t;""",
    """    // 页面标题 + 分享元信息
    var t = '岁己SUI · 歌单档案';
    if (view.title) {
      var vt = typeof view.title === 'function' ? view.title(parsed.params, parsed) : view.title;
      if (vt) t = vt + ' · 岁己SUI 歌单档案';
    }
    document.title = t;
    /* 描述跟着换页走：视图可以提供 view.desc（字符串或函数）。
       拿不到就退回站级描述 —— 宁可通用，也不要留上一篇的文案。 */
    var vd = '';
    try {
      vd = view.desc ? (typeof view.desc === 'function' ? view.desc(parsed.params, parsed) : view.desc) : '';
    } catch (e) { vd = ''; }
    syncMeta(t, vd);""",
    'core 换页同步 meta')

# 把 syncMeta 定义插在 C 的工具区（紧跟 esc 定义之后）
sub(CORE,
    """  /* ---------- DOM 助手 ---------- */""",
    """  /* ── 分享元信息 ──
     单页应用换页时 title 会变，但 <meta name="description"> 与 og:* 不会自己变，
     分享出去永远是一句通用文案。这里按路由把它们一起改掉。
     canonical 故意**不动**：hash 片段不是独立文档，canonical 必须恒为站根。 */
  var SITE_URL = 'https://suijisui.uk/';
  var DESC_HOME = '虚拟主播岁己SUI的完整歌单档案：演唱记录、录播片段、数据洞察与点歌统计。';

  function setMeta(attr, key, val) {
    if (!val) return;
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', val);
  }

  function syncMeta(title, desc) {
    var text = desc || DESC_HOME;
    var url = SITE_URL + (location.hash || '');
    setMeta('name', 'description', text);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', text);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', text);
  }

  /* ---------- DOM 助手 ---------- */""",
    'core 增加 syncMeta')

# ── ④ 歌曲页 / 演出页描述 ─────────────────────────────────────────────────
sub(VSONG,
    """  C.registerView('song', {
    stage: true,
    render: render,
    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || ''); }""",
    """  C.registerView('song', {
    stage: true,
    render: render,
    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || ''); },
    /* 分享描述用真实数据拼，不写套话：歌名 / 原唱 / 唱过几次 / 首唱与最近。 */
    desc: function (p, parsed) {
      var nm = decodeURIComponent(parsed.parts[1] || '');
      var s = D.findSong(nm);
      if (!s) return '岁己SUI 演唱过的歌曲档案。';
      var parts = [];
      if (s.artist) parts.push('原唱 ' + s.artist);
      parts.push('岁己SUI 演唱 ' + (s.count || 0) + ' 次');
      if (s.first) parts.push('首唱 ' + s.first.replace(/-/g, '.'));
      if (s.last) parts.push('最近 ' + s.last.replace(/-/g, '.'));
      return '《' + s.name + '》· ' + parts.join(' · ') + '。';
    },""",
    '歌曲页 desc')

sub(VLIVE,
    """    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || '') + ' 演出'; }""",
    """    title: function (p, parsed) { return decodeURIComponent(parsed.parts[1] || '') + ' 演出'; },
    desc: function (p, parsed) {
      var d = decodeURIComponent(parsed.parts[1] || '');
      var n = (D.songsOnDay(d) || []).length;
      return d.replace(/-/g, '.') + ' 这场直播' + (n ? '唱了 ' + n + ' 首歌' : '的演出')
        + '：完整歌单、录播片段与点歌记录。';
    },""",
    '演出页 desc')

for p in FILES:
    save(p)
print('写入完成')
