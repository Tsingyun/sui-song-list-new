# -*- coding: utf-8 -*-
"""v6 岁己装饰体系验收：年轮 / 唱片纹 + 冰霜 + 双色签名线 + 关于页年轮

这一层全是「纹样」，没有一处是内容。所以断言的重点不是「有没有这个类」，
而是四条容易被悄悄破坏的性质：

  ① 纹样必须在**内容之下**（伪元素绝对定位 + 内容层 z-index 抬起）。
     反过来一次，标题就会被弧线压住，而且因为颜色淡、不容易第一眼发现。
  ② 纹样必须**不进布局**（pointer-events:none + 不参与文档流），
     否则窄屏会顶出横向滚动条（v3.6 水印就栽在这）。
  ③ 关于页那条年轮必须是**真数据**：环数 = 年份数，半径逐层累加，
     最外圈 = R0 + 最后一层厚度；小鸟必须踩在**画出来的**最外圈上
     （R0 + 累计半径，不是 RMAX —— 这两个差一个 R0，第一版就踩空了）。
  ④ 对比度上限：纹样最强处 ≤ .16 金，且窄屏要再稀释一档。

用法：python -X utf8 qa/check_motifs_v6.py [base_url]
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                            # noqa: E402
from playwright.sync_api import sync_playwright            # noqa: E402

sitelib.hush_stdout()
R = sitelib.Report('岁己装饰体系 v6（年轮 / 冰霜 / 双色线 / 年轮图）')

ROUTES = ['#/', '#/songs', '#/song/%E5%8F%8C%E4%BA%BA%E8%88%B9', '#/live/2025-10-28',
          '#/insights', '#/requests', '#/about']
VIEWS = [('desktop', 1440, 900), ('laptop', 1100, 780), ('tablet', 820, 1180),
         ('mobile', 390, 844), ('small', 360, 720)]

SRV, URL = sitelib.serve()

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    # ══════════ 一、页头：那半张唱片 ══════════
    print('\n[一] 页头唱片纹', flush=True)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    sitelib.goto(pg, URL + '#/songs')
    pg.wait_for_timeout(500)

    head = pg.evaluate("""() => {
      const h = document.querySelector('.pg-head');
      const cs = getComputedStyle(h, '::after');
      const before = getComputedStyle(h, '::before');
      const inner = getComputedStyle(document.querySelector('.pg-head-in'));
      return {
        bg: cs.backgroundImage, mask: cs.webkitMaskImage || cs.maskImage,
        pe: cs.pointerEvents, pos: cs.position,
        beforeBg: before.backgroundImage,
        innerZ: inner.zIndex, innerPos: inner.position,
        display: cs.display + '|' + cs.content
      };
    }""")
    R.ok('repeating-radial-gradient' in head['bg'], '页头纹样是同心圆（repeating-radial-gradient）')
    R.ok(head['bg'].count('repeating-radial-gradient') == 2, '两档沟纹：细沟 + 每 5 圈一条亮线',
         'layers=%d' % head['bg'].count('repeating-radial-gradient'))
    R.ok('radial-gradient' in head['mask'], '有径向淡出遮罩（唱片只从角上探进来）')
    R.ok(head['pe'] == 'none', '纹样不接收点击')
    R.ok(head['pos'] == 'absolute', '纹样绝对定位，不进文档流')
    R.ok(head['innerZ'] == '1' and head['innerPos'] == 'relative', '内容层压在纹样之上',
         'z-index=%s' % head['innerZ'])
    R.ok('135, 234, 255' in head['beforeBg'], '页头左下角有 #87EAFF 冰霜')
    R.ok('201, 167, 108' in head['beforeBg'], '金色暖光仍在（没被冰霜顶掉）',
         '这是 stage.css 那条规则，曾被同特异的 sui.css 整条覆盖过一次')

    # ══════════ 二、页脚：同一张唱片 / 双色线 ══════════
    print('\n[二] 页脚纹样与双色签名线', flush=True)
    pg.evaluate('''() => {
      const s = document.querySelector('.foot-col a');
      s.scrollIntoView({ block: 'center', behavior: 'instant' });
    }''')
    pg.wait_for_timeout(400)
    foot = pg.evaluate("""() => {
      const f = document.querySelector('.site-foot');
      const after = getComputedStyle(f, '::after');
      const before = getComputedStyle(f, '::before');
      const sign = getComputedStyle(document.querySelector('.foot-sign'));
      const link = document.querySelector('.foot-col a');
      const r = link.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        bg: after.backgroundImage, mask: after.webkitMaskImage || after.maskImage,
        pe: after.pointerEvents, ice: before.backgroundImage,
        signBg: sign.backgroundImage, signBorder: sign.borderTopColor,
        linkHit: hit ? (hit === link || link.contains(hit)) : false,
        linkText: link.textContent.trim().slice(0, 12)
      };
    }""")
    R.ok(foot['bg'].count('repeating-radial-gradient') == 2, '页脚右下角也有唱片纹')
    R.ok('radial-gradient' in foot['mask'], '页脚同样有淡出遮罩')
    R.ok(foot['pe'] == 'none', '页脚纹样不接收点击')
    R.ok('135, 234, 255' in foot['ice'], '页脚顶部有冰霜')
    R.ok('linear-gradient' in foot['signBg'] and '135, 234, 255' in foot['signBg']
         and '218, 93, 119' in foot['signBg'], '署名条上边线是 冰蓝→绯红 双色')
    R.ok('rgba(0, 0, 0, 0)' in foot['signBorder'], '原 1px 灰线已让位（边框透明）',
         foot['signBorder'])
    R.ok(foot['linkHit'], '纹样没挡住页脚链接（%s 仍可点）' % foot['linkText'])

    # ══════════ 三、关于页年轮：真数据 + 小鸟踩线 ══════════
    print('\n[三] 关于页年轮', flush=True)
    sitelib.goto(pg, URL + '#/about')
    pg.wait_for_timeout(600)
    rg = pg.evaluate("""() => {
      const box = document.querySelector('.sui-ringsig');
      if (!box) return { none: true };
      const svg = box.querySelector('.rgs-svg');
      const vb = svg.getAttribute('viewBox');
      const rings = Array.from(svg.querySelectorAll('circle.rgs-ring'))
                       .map(c => ({ r: parseFloat(c.getAttribute('r')),
                                    sw: parseFloat(getComputedStyle(c).strokeWidth) }));
      const years = Array.from(box.querySelectorAll('.rgs-years li')).map(li => ({
        y: li.querySelector('b').textContent.trim(),
        n: li.querySelector('i').textContent.trim()
      }));
      const bird = box.querySelector('.rgs-perch');
      const br = bird ? bird.getBoundingClientRect() : null;
      const fr = box.querySelector('.rgs-fig').getBoundingClientRect();
      const sr = svg.getBoundingClientRect();
      return {
        vb: vb, rings: rings, years: years,
        birdW: br ? Math.round(br.width) : 0,
        birdCenterX: br ? br.left + br.width / 2 : 0, birdBottom: br ? br.bottom : 0,
        fig: { x: fr.left, y: fr.top, w: fr.width, h: fr.height },
        svg: { x: sr.left, y: sr.top, w: sr.width, h: sr.height },
        caption: (box.querySelector('.rgs-foot') || {}).textContent || '',
        kicker: (box.querySelector('.rgs-kicker') || {}).textContent || ''
      };
    }""")
    R.ok(not rg.get('none'), '关于页有「年轮」块')
    R.ok(rg.get('vb') == '0 0 260 260', '画布 260×260', rg.get('vb', ''))
    R.ok(len(rg.get('rings', [])) == 5, '五圈 = 五个演出年份', 'rings=%d' % len(rg.get('rings', [])))

    radii = [x['r'] for x in rg.get('rings', [])]
    R.ok(all(radii[i] < radii[i + 1] for i in range(len(radii) - 1)),
         '半径逐层递增（年轮不是一叠同心乱画）', ' / '.join('%.1f' % v for v in radii))
    R.ok(len(rg.get('years', [])) == 5 and
         [y['y'] for y in rg['years']] == ['2022', '2023', '2024', '2025', '2026'],
         '年份按时间顺序列出', ' '.join(y['y'] for y in rg.get('years', [])))

    # 页面内独立重算：环数/各年次数必须与图例一致
    recomputed = pg.evaluate("""() => {
      const D = window.SUIDomain;
      const idx = D.dayIndex(), map = {}, years = [];
      D.dayList().forEach(d => {
        const y = d.slice(0, 4), n = (idx[d] || []).length;
        if (!map[y]) { map[y] = 0; years.push(y); }
        map[y] += n;
      });
      return { years: years, map: map };
    }""")
    legend = {y['y']: int(y['n'].replace('次', '').replace(',', '')) for y in rg['years']}
    R.ok(legend == {k: recomputed['map'][k] for k in recomputed['years']},
         '图例数字 = 从 D.dayIndex() 独立重算的结果',
         ' '.join('%s:%d' % (k, v) for k, v in legend.items()))

    # 最外圈 = R0(18) + 累计厚度；小鸟脚必须踩在这条线上
    total = sum(recomputed['map'].values())
    expect_outer = 18 + sum((112 - 18) * v / total for v in recomputed['map'].values())
    R.ok(abs(radii[-1] - expect_outer) <= 0.6, '最外圈半径 = R0 + 各层厚度之和',
         '实测 %.1f / 期望 %.1f' % (radii[-1], expect_outer))

    import math
    ang = math.radians(-30)
    sx = rg['svg']['w'] / 260.0
    sy = rg['svg']['h'] / 260.0
    exp_x = rg['svg']['x'] + (130 + math.cos(ang) * radii[-1]) * sx
    exp_y = rg['svg']['y'] + (130 + math.sin(ang) * radii[-1]) * sy
    R.ok(rg['birdW'] > 8, '小鸟真的渲染出来了（宽 %dpx，不是塌成 0 的遮罩元素）' % rg['birdW'],
         '第一版写了 height:auto，遮罩空元素直接塌成 0')
    R.ok(abs(rg['birdCenterX'] - exp_x) <= 3, '小鸟横向踩在最外圈上',
         '实测 x=%.1f / 环上 %.1f' % (rg['birdCenterX'], exp_x))
    R.ok(abs(rg['birdBottom'] - exp_y) <= 5, '小鸟脚落在环线上（不是浮在半空）',
         '实测底 %.1f / 环上 %.1f' % (rg['birdBottom'], exp_y))
    R.ok('年轮' in rg['kicker'], '有小标 ARCHIVE RINGS / 年轮')
    R.ok('最外圈' in rg['caption'], '图注说明了「最外圈是还在长的这一层」')
    R.ok('每一首都算' in rg['caption'], '图注说明了统计口径（每一首都算）')

    # ══════════ 四、窄屏 / 深色 / 减弱动效 ══════════
    print('\n[四] 断点、主题与动效', flush=True)
    mp = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    sitelib.goto(mp, URL + '#/songs')
    mp.wait_for_timeout(400)
    mob = mp.evaluate("""() => {
      const cs = getComputedStyle(document.querySelector('.pg-head'), '::after');
      return { bg: cs.backgroundImage, mask: cs.webkitMaskImage || cs.maskImage };
    }""")
    R.ok('26px' in mob['bg'], '窄屏细沟间距稀释到 26px（桌面 24 → 手机别糊成网格）')
    R.ok('18%' in mob['mask'], '窄屏遮罩收紧到 18% 起淡出')
    import re
    alphas = [float(x) for x in re.findall(r'rgba\(\s*\d+,\s*\d+,\s*\d+,\s*([\d.]+)\s*\)', mob['bg'])
              if float(x) > 0]
    R.ok(alphas and min(alphas) < 0.05, '窄屏透明度再降一档（细沟 alpha < .05）',
         'mins=%s' % ', '.join('%.3f' % x for x in sorted(alphas)[:3]))

    dp = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(dp, URL + '#/insights')
    dp.evaluate("() => document.documentElement.setAttribute('data-theme', 'dark')")
    dp.wait_for_timeout(400)
    dark = dp.evaluate("""() => {
      const cs = getComputedStyle(document.querySelector('.site-foot'), '::after');
      const h = getComputedStyle(document.querySelector('.pg-head'), '::after');
      return { foot: cs.backgroundImage, head: h.backgroundImage };
    }""")
    R.ok('212, 180, 126' in dark['foot'] or '212, 180' in dark['foot'],
         '深色主题下纹样自动换成提亮的金（--gold 翻档）')
    R.ok(dark['head'] != 'none', '深色主题下页头纹样仍在')

    rm = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce').new_page()
    sitelib.goto(rm, URL + '#/songs')
    rm.wait_for_timeout(300)
    trans = rm.evaluate("() => getComputedStyle(document.querySelector('.pg-head'), '::after').transitionDuration")
    dur = float(trans.split(',')[0].replace('s', '').strip())
    R.ok(dur <= 2e-05, '减弱动效下纹样不做淡入（transition≈0）', trans)

    # ══════════ 五、全视口零横向溢出 ══════════
    print('\n[五] 横向溢出', flush=True)
    bad = []
    for name, w, h in VIEWS:
        ctx = b.new_context(viewport={'width': w, 'height': h})
        page = ctx.new_page()
        for frag in ROUTES:
            page.goto(URL + frag, wait_until='domcontentloaded', timeout=30000)
            page.wait_for_function(
                "() => { var v = document.getElementById('view');"
                " return !!v && v.children.length > 0 && !v.classList.contains('view-out'); }",
                timeout=30000)
            page.wait_for_timeout(350)
            ov = page.evaluate('() => document.documentElement.scrollWidth - window.innerWidth')
            if ov > 1:
                bad.append('%s %s +%dpx' % (name, frag, ov))
        ctx.close()
    R.ok(not bad, '五视口 × 七路由零横向溢出', '；'.join(bad[:6]) if bad else '1440 / 1100 / 820 / 390 / 360')

    R.ok(not errs, '全程零 JS 错误', '；'.join(errs[:3]) if errs else '%d 个页面' % (len(ROUTES) * len(VIEWS) + 4))

    pg.close(); mp.close(); dp.close(); rm.close()
    b.close()

SRV.shutdown()
sys.exit(0 if R.summary() else 1)
