# -*- coding: utf-8 -*-
"""中文说明文字换行验收（2026-12-07）。

根因回顾：洞察页「月度趋势」下面那句 39 字说明被截成
「…一批新歌进 / 来的月份。」—— 第二行只剩 70px。原因是 .ins-sub 用了
max-width: 62ch；ch 是数字「0」的宽度，中文一字约等于 2ch，62ch 实际
只有 521px。改成 44em（616px）+ word-break:keep-all：短句一行放得下，
长段落仍两行且只在标点后断。

本套件守两件事：
  A. 四段 .ins-sub 的行数 / 行宽比例（短句 1 行、长句 2 行且尾巴 >= 40%）
  B. 全站 11 条路由扫一遍，不许再出现「第二行 < 首行 35%」的短尾巴段落

运行：py -3.10 -X utf8 qa/check_text_wrap.py
"""
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

sitelib.hush_stdout()
URL, SRV = sitelib.setup()
R = sitelib.Report('中文说明文字换行（洞察页导语 + 全站短尾巴扫描）')
ROOT = sitelib.ROOT

# ── A. 源码层：单位与 keep-all ──────────────────────────────────────────
src = open(os.path.join(ROOT, 'scripts', 'sitegen', 'assets', 'css', 'views.css'),
           encoding='utf-8').read()
block = src[src.index('.ins-sub {'):src.index('.ins-sub {') + 400]
R.ok('44em' in block and '62ch' not in block, '.ins-sub 宽度单位已从 ch 换成 em',
     block[:80].replace('\n', ' '))
R.ok('word-break: keep-all' in block, '.ins-sub 用 keep-all 防止词中折行')

# ── B. 四段导语的行数 / 行宽 ────────────────────────────────────────────
MEASURE = """() => [].slice.call(document.querySelectorAll('.ins-sub')).map(function(e){
  var rg=document.createRange(); rg.selectNodeContents(e);
  var rects=[].slice.call(rg.getClientRects()).filter(function(r){return r.width>2;});
  return {
    sec:(e.closest('.ins-sec')||{}).id,
    chars:e.textContent.trim().length,
    lines:rects.length,
    first:Math.round(rects[0]?rects[0].width:0),
    last:Math.round(rects.length?rects[rects.length-1].width:0),
    box:Math.round(e.getBoundingClientRect().width),
    wb:getComputedStyle(e).wordBreak,
    text:e.textContent.trim()
  };
})"""

ROUTES = ['/', '/songs', '/insights', '/languages', '/requests', '/about',
          '/me', '/live', '/review', '/museum',
          '/song/' + urllib.parse.quote('花海')]

SCAN = """() => {
  var out=[];
  var els=[].slice.call(document.querySelectorAll('p, [class*=lede], [class*=intro], [class*=sub], [class*=note], [class*=desc]'));
  els.forEach(function(e){
    var cs=getComputedStyle(e);
    if(cs.display==='none'||cs.visibility==='hidden') return;
    var txt=(e.textContent||'').trim();
    if(txt.length<15||txt.length>200) return;
    var max=cs.maxWidth;
    if(!max||max==='none') return;
    var rg=document.createRange(); rg.selectNodeContents(e);
    var rects=[].slice.call(rg.getClientRects()).filter(function(r){return r.width>2;});
    if(rects.length<2) return;
    var box=e.getBoundingClientRect();
    if(box.width<250) return;
    var first=rects[0].width, last=rects[rects.length-1].width;
    if(last < first*0.35){
      out.push({cls:e.className, chars:txt.length, first:Math.round(first),
        last:Math.round(last), text:txt.slice(0,50)});
    }
  });
  return out;
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_selector('#ins-trend .ins-sub', timeout=20000)
    pg.wait_for_timeout(600)

    subs = pg.evaluate(MEASURE)
    R.ok(len(subs) == 4, '洞察页四段说明都在', str(len(subs)))
    by = {s['sec']: s for s in subs}
    trend = by.get('ins-trend', {})
    R.ok(trend.get('chars') == 39, '趋势段文案 39 字（用户截图那句）', str(trend.get('chars')))
    R.ok(trend.get('lines') == 1, '趋势段一行显示（核心回归点）',
         '%d 行 %dpx' % (trend.get('lines', 0), trend.get('box', 0)))
    R.ok(trend.get('box', 0) >= 600, '容器不再被 62ch 卡在 521px', str(trend.get('box')))
    artists = by.get('ins-artists', {})
    R.ok(artists.get('lines') == 1, '原唱段 30 字也一行', str(artists.get('lines')))
    for key in ('ins-calendar', 'ins-tags'):
        s = by.get(key, {})
        R.ok(s.get('lines') == 2, '%s 长段落仍两行' % key, str(s.get('lines')))
        R.ok(s.get('last', 0) >= s.get('first', 1) * 0.40,
             '%s 两行比例均衡（尾巴不短）' % key,
             '%d / %d' % (s.get('last', 0), s.get('first', 0)))
    R.ok(all(s.get('wb') == 'keep-all' for s in subs), '四段都启用 keep-all')

    # ── C. 窄屏：允许折行，但不断在词里 ────────────────────────────────
    pg.set_viewport_size({'width': 820, 'height': 900})
    pg.wait_for_timeout(400)
    narrow = pg.evaluate(MEASURE)
    trend_n = next((s for s in narrow if s['sec'] == 'ins-trend'), {})
    R.ok(trend_n.get('lines', 0) >= 1, '820px 下仍能正常显示',
         '%d 行' % trend_n.get('lines', 0))
    R.ok(trend_n.get('wb') == 'keep-all', '窄屏仍 keep-all')
    pg.set_viewport_size({'width': 1440, 'height': 900})

    # ── D. 全站扫描短尾巴 ──────────────────────────────────────────────
    total_hits = 0
    for route in ROUTES:
        sitelib.goto(pg, URL + '#' + route)
        pg.wait_for_timeout(600)
        hits = pg.evaluate(SCAN)
        total_hits += len(hits)
        R.ok(not hits, '路由 %s 无短尾巴换行' % route,
             '; '.join('%s %d/%d' % (h['cls'], h['last'], h['first']) for h in hits[:2]))
    R.ok(not errs, '全程无 JS 报错', '; '.join(errs[:2]))
    b.close()

ok = R.summary()
if SRV:
    SRV.shutdown()
sys.exit(0 if ok else 1)
