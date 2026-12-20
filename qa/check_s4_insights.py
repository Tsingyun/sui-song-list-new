# -*- coding: utf-8 -*-
"""数据洞察 v5.4（单页纵向叙事）真实浏览器验收。

这一版把四个页签拆成一页五段，所以断言的重心从「页签能不能切」
变成「**不点任何东西**，从上往下就能读到全部数据」：

  · 没有页签、没有明细表（用户明确要的「不要密集表格」）；
  · 四段按 01→04 顺序在 DOM 里，全部可见，不依赖交互；
  · 三个「之最」的数值必须与页面数据**独立重算**一致（不能是写死的）；
  · 日历：一年一条、一月一块，格子档位 = 当天演唱数，日期范围裁剪正确；
  · 悬停出当天歌单、点击进当天演出、方向键 ±1 天 / ±7 天；
  · 趋势：role=img + aria-label、点数 = 月数、峰值文案与数据一致；
  · 条形：首条最长、宽度比例正确、链接指向筛选后的歌曲页；
  · 旧链接 ?tab=trend 仍然可用（滚到对应段落，不是失效）；
  · 五个视口零横向溢出、零控制台错误。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib                                              # noqa: E402

sitelib.hush_stdout()
from playwright.sync_api import sync_playwright              # noqa: E402

rep = sitelib.Report('S4 数据洞察 v5.4（单页叙事）')
URL, SRV = sitelib.setup()

SECTIONS = ['ins-calendar', 'ins-trend', 'ins-tags', 'ins-artists']

STRUCT = """() => {
  const q = s => document.querySelector(s);
  const all = s => Array.from(document.querySelectorAll(s));
  return {
    isStage: document.documentElement.classList.contains('is-stage'),
    isHome: document.documentElement.classList.contains('is-home'),
    headW: q('.pg-head') ? Math.round(q('.pg-head').getBoundingClientRect().width) : 0,
    vw: window.innerWidth,
    stroke: !!q('.pgh-title .t-stroke'),
    title: q('.pgh-title') ? q('.pgh-title').getAttribute('aria-label') : null,
    anchor: q('.pgh-num') ? q('.pgh-num').textContent.replace(/,/g, '') : null,
    tabs: all('.ins-tab').length,
    tablist: !!q('.ins-tabs'),
    tables: all('table.tbl').length,
    sections: all('.ins-sec').map(e => e.id),
    flags: all('.ins-sec .flag-cn').map(e => e.textContent.trim()),
    pageCode: !!q('.page-code'),
    overflow: document.documentElement.scrollWidth - window.innerWidth
  };
}"""

FACTS = """() => {
  const all = s => Array.from(document.querySelectorAll(s));
  const D = window.SUIDomain;
  const idx = D.dayIndex();
  const days = Object.keys(idx).filter(d => d.slice(0, 7) >= '2022-09').sort();
  const byYear = {}, byMonth = {};
  days.forEach(d => {
    byYear[d.slice(0, 4)] = (byYear[d.slice(0, 4)] || 0) + idx[d].length;
    byMonth[d.slice(0, 7)] = (byMonth[d.slice(0, 7)] || 0) + idx[d].length;
  });
  let py = '', pv = -1;
  Object.keys(byYear).forEach(y => { if (byYear[y] > pv) { pv = byYear[y]; py = y; } });
  let pm = '', mpv = -1;
  Object.keys(byMonth).forEach(m => { if (byMonth[m] > mpv) { mpv = byMonth[m]; pm = m; } });
  let gap = 0;
  for (let i = 1; i < days.length; i++) {
    const g = Math.round((new Date(days[i]) - new Date(days[i - 1])) / 86400000);
    if (g > gap) gap = g;
  }
  const cards = all('.ins-fact').map(e => ({
    k: e.querySelector('.if-k').textContent.trim().split(' ')[0],
    v: e.querySelector('.if-v b').textContent.replace(/,/g, ''),
    vm: e.querySelector('.if-v').textContent.replace(/\s+/g, ' ').trim(),
    d: e.querySelector('.if-d').textContent.trim()
  }));
  const lead = document.querySelector('.ins-lead');
  return {
    cards: cards,
    leadText: lead ? lead.textContent.replace(/\\s+/g, ' ').trim() : '',
    expect: {year: py, perf: pv, month: pm, mperf: mpv, gap: gap,
             days: days.length, months: Object.keys(byMonth).length,
             first: days[0], last: days[days.length - 1]}
  };
}"""

CAL = """() => {
  const all = s => Array.from(document.querySelectorAll(s));
  const D = window.SUIDomain;
  const idx = D.dayIndex();
  const years = all('.iy');
  const blocks = years.map(y => ({
    year: y.dataset.year,
    days: +y.querySelector('.iy-meta b').textContent,
    monthBlocks: Array.from(y.querySelectorAll('.im')).filter(e => !e.classList.contains('iy-wd')).length,
    cells: Array.from(y.querySelectorAll('.heat-cell[data-date]')).length,
    wd: !!y.querySelector('.iy-wd')
  }));
  const cells = all('.im-grid .heat-cell[data-date]');
  const bad = [];
  cells.forEach(c => {
    const d = c.dataset.date;
    const n = (idx[d] || []).length;
    let lv = 0;
    if (n === 0) lv = 0;
    else if (n === 1) lv = 1; else if (n === 2) lv = 2; else if (n === 3) lv = 3;
    else if (n === 4) lv = 4; else if (n <= 6) lv = 5; else if (n <= 9) lv = 6;
    else if (n > 9) lv = 7;
    if (!c.className.includes('heat-l' + lv)) bad.push(d + ':n=' + n + ':' + c.className);
  });
  return {
    blocks: blocks,
    totalCells: cells.length,
    onCells: all('.heat-cell[data-on]').length,
    levelBad: bad.slice(0, 3),
    order: blocks.map(b => +b.year),
    tabbable: all('.heat-cell[tabindex="0"]').length,
    panel: !!document.querySelector('.cal-tooltip')
  };
}"""

TREND = """() => {
  const svg = document.querySelector('.trend-svg');
  const D = window.SUIDomain;
  const idx = D.dayIndex();
  const months = new Set();
  Object.keys(idx).filter(d => d.slice(0, 7) >= '2022-09').forEach(d => months.add(d.slice(0, 7)));
  return {
    exists: !!svg,
    role: svg ? svg.getAttribute('role') : '',
    aria: svg ? (svg.getAttribute('aria-label') || '') : '',
    dots: svg ? svg.querySelectorAll('circle').length : 0,
    lines: svg ? svg.querySelectorAll('path.chart-perf[d*=C]').length : 0,
    peak: document.querySelector('.chart-peak') ? document.querySelector('.chart-peak').textContent.trim() : '',
    months: months.size,
    nodes: Array.from(document.querySelectorAll('.in-item')).map(e => ({
      k: e.querySelector('.in-k').textContent.trim(),
      v: e.querySelector('.in-v').textContent.trim(),
      d: e.querySelector('.in-d').textContent.trim()
    }))
  };
}"""

BARS = """() => {
  const all = s => Array.from(document.querySelectorAll(s));
  const bars = all('.ins-bar');
  const info = bars.map(b => {
    const fill = b.querySelector('.ib-fill');
    return {
      label: b.querySelector('.ib-label').textContent.trim(),
      ratio: +(fill.style.getPropertyValue('--w') || 0),
      href: b.getAttribute('href') || ''
    };
  });
  return {
    count: bars.length,
    tags: all('#ins-tags .ins-bar').length,
    artists: all('#ins-artists .ins-bar').length,
    first: info[0] || null,
    second: info[1] || null,
    allTagLinks: all('#ins-tags .ins-bar').every(b => (b.getAttribute('href') || '').includes('tag=')),
    allArtistLinks: all('#ins-artists .ins-bar').every(b => (b.getAttribute('href') || '').includes('artist=')),
    maxRatio: Math.max.apply(null, info.map(i => i.ratio)),
    zero: info.filter(i => i.ratio <= 0).length,
    tail: !!document.querySelector('.ins-tail')
  };
}"""

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)

    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('console', lambda m: errs.append('console.error ' + m.text[:200]) if m.type == 'error' else None)

    # ══════════ A. 版面：还是那一套舞台骨架，但已经没有页签了 ══════════
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(1000)
    d = pg.evaluate(STRUCT)
    rep.ok(d['isStage'] and not d['isHome'], 'html.is-stage 已挂上')
    rep.ok(not d['pageCode'], '不注入旧版口行')
    rep.ok(d['headW'] >= d['vw'] - 1, '页头满幅出血', 'headW=%d vw=%d' % (d['headW'], d['vw']))
    rep.ok(d['stroke'], '巨型标题带描边行')
    rep.ok(d['title'] and '数据洞察' in d['title'], '巨型标题是「数据洞察」', str(d['title']))
    rep.ok(d['anchor'] and d['anchor'].isdigit(), '巨型锚点是演出场次', str(d['anchor']))
    rep.ok(d['tabs'] == 0 and not d['tablist'], '页签已全部拆掉（不点也能读）',
           'tabs=%d list=%s' % (d['tabs'], d['tablist']))
    rep.ok(d['tables'] == 0, '页面里没有一张明细表', 'tables=%d' % d['tables'])
    rep.ok(d['sections'] == SECTIONS, '四段按 01→04 顺序铺在 DOM 里', ' / '.join(d['sections']))
    rep.ok(d['flags'] == ['演唱日历', '月度趋势', '标签分布', '原唱排行'], '四段标题正确', ' / '.join(d['flags']))
    rep.ok(d['overflow'] <= 1, '桌面无横向溢出', 'overflow=%d' % d['overflow'])

    # ══════════ B. 开场：三个之最必须来自真实数据 ══════════════════════
    f = pg.evaluate(FACTS)
    ex = f['expect']
    cards = f['cards']
    rep.ok(len(cards) == 3, '开场三个之最', str(len(cards)))
    rep.ok(str(ex['months']) in f['leadText'], '总述写了月份跨度', f['leadText'][:40])
    if cards:
        rep.ok(int(cards[0]['v']) == ex['perf'] and ex['year'] in cards[0]['vm'],
               '「最亮的一年」= 独立重算的峰值年',
               '%s / %s(%d)' % (cards[0]['v'], ex['year'], ex['perf']))
        rep.ok(int(cards[1]['v']) == ex['mperf'],
               '「最热闹的一个月」= 独立重算的峰值月',
               '%s / %d' % (cards[1]['v'], ex['mperf']))
        rep.ok(ex['month'].replace('-', '.') in cards[1]['vm'],
               '峰值月写对了', cards[1]['d'])
    if len(cards) > 2:
        rep.ok(int(cards[2]['v']) == ex['gap'],
               '「最长的一次停歇」= 独立重算的最大间隔',
               '%s / %d' % (cards[2]['v'], ex['gap']))

    # ══════════ C. 演唱日历：一年一条，一月一块 ══════════════════════════
    c = pg.evaluate(CAL)
    rep.ok(len(c['blocks']) == 5, '五年各一条横带', str(len(c['blocks'])))
    rep.ok(c['order'] == sorted(c['order'], reverse=True), '年份自上而下由新到旧', str(c['order']))
    rep.ok(all(bb['wd'] for bb in c['blocks']), '每年带一条星期轴')
    rep.ok(sum(bb['monthBlocks'] for bb in c['blocks']) == 52, '一共 52 个月块',
           str(sum(bb['monthBlocks'] for bb in c['blocks'])))
    rep.ok(sum(bb['cells'] for bb in c['blocks']) == c['totalCells'], '月块里的格子都被数到')
    rep.ok(c['levelBad'] == [], '格子颜色档位 = 当天演唱数', str(c['levelBad']))
    rep.ok(c['onCells'] == ex['days'], '有演出记录的格子数 = 演出日数',
           '%d / %d' % (c['onCells'], ex['days']))
    y2022 = [bb for bb in c['blocks'] if bb['year'] == '2022'][0]
    rep.ok(y2022['monthBlocks'] == 4, '2022 只从 9 月开始（实测 %d 个月块）' % y2022['monthBlocks'])
    rep.ok(c['tabbable'] == 5, '每年一个 Tab 站位（roving tabindex）', str(c['tabbable']))
    rep.ok(c['panel'], '有当天歌单浮层')

    # 悬停 → 面板填内容
    cell = pg.query_selector('#ins-calendar .heat-cell[data-on]')
    target_date = cell.get_attribute('data-date')
    # 格子只有 10px，而滚动揭示动画会让它的 bounding_box 一直漂（实测 435~462px）。
    # 先瞬时滚动，再等矩形连续 6 帧不动；然后按最终矩形落鼠标，并以**面板内容**
    # 为闭环判据（:hover 伪类在 mouse.move 后偶发丢失，不能当判据）。
    pg.evaluate("""() => {
      const h = document.documentElement;
      h.style.scrollBehavior = 'auto';
      document.querySelector('#ins-calendar .heat-cell[data-on]')
        .scrollIntoView({block: 'center', behavior: 'instant'});
      h.style.scrollBehavior = '';
    }""")
    pg.evaluate("""() => new Promise(res => {
      const e = document.querySelector('#ins-calendar .heat-cell[data-on]');
      let last = '', still = 0, frames = 0;
      (function tick() {
        const r = e.getBoundingClientRect();
        const key = Math.round(r.x) + ',' + Math.round(r.y);
        still = (key === last) ? still + 1 : 0;
        last = key;
        frames++;
        if (still >= 6 || frames >= 120) res(key); else requestAnimationFrame(tick);
      })();
    })""")
    for _ in range(8):
      box = cell.bounding_box()
      pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
      pg.wait_for_timeout(320)
      cur = pg.evaluate("""() => {
        const p = document.querySelector('.cal-tooltip');
        const b = p.querySelector('.cal-tooltip-head b');
        return {date: b ? b.textContent.trim() : '',
                songs: p.querySelectorAll('.cal-tooltip li').length};
      }""")
      if cur['date'] == target_date and cur['songs'] >= 1:
        break
      # 移开再移回，强制重新触发 mouseenter
      pg.mouse.move(box['x'] - 30, box['y'] - 30)
      pg.wait_for_timeout(100)
    pg.wait_for_timeout(180)
    hd = pg.evaluate("""() => {
      const p = document.querySelector('.cal-tooltip');
      const b = p.querySelector('.cal-tooltip-head b');
      return {date: b ? b.textContent.trim() : '', songs: p.querySelectorAll('.cal-tooltip li').length,
              floating: !p.hidden && getComputedStyle(p).position === 'fixed'};
    }""")
    rep.ok(hd['date'] != '', '悬停格子 → 面板写出日期', hd['date'][:20])
    rep.ok(hd['songs'] >= 1, '面板列出当天歌单', str(hd['songs']))
    rep.ok(hd['floating'], '预览浮在光标旁，不占页面空间')

    want = hd['date']
    cell.click()
    pg.wait_for_selector('.day-preview a')
    rep.ok('#/insights' in pg.url, '点日期先预览当天歌单')
    pg.click('.day-preview + a')
    pg.wait_for_timeout(900)
    rep.ok('#/live/' in pg.evaluate('() => location.hash'), '点格子进当天演出页',
           pg.evaluate('() => location.hash')[:40])
    rep.ok(want in pg.evaluate('() => location.hash'), '进的就是那一天', want)

    # 方向键：右 = +7 天，下 = +1 天
    sitelib.goto(pg, URL + '#/insights')
    pg.wait_for_timeout(900)
    pg.evaluate("""() => {
      const c = document.querySelector('#ins-calendar .heat-cell[data-on]');
      c.scrollIntoView({block: 'center'});
      c.setAttribute('tabindex', '0');
      c.focus();
    }""")
    before = pg.evaluate("() => document.activeElement.dataset.i")
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(250)
    after = pg.evaluate("() => document.activeElement.dataset.i")
    rep.ok(int(after) - int(before) == 7, 'ArrowRight = 前进 7 天', '%s → %s' % (before, after))
    pg.keyboard.press('ArrowDown')
    pg.wait_for_timeout(250)
    after2 = pg.evaluate("() => document.activeElement.dataset.i")
    rep.ok(int(after2) - int(after) == 1, 'ArrowDown = 前进 1 天', '%s → %s' % (after, after2))
    rep.ok(pg.evaluate("() => document.querySelector('.cal-tooltip').textContent.length > 0"),
           '方向键移动时预览同步更新')

    # ══════════ D. 月度趋势 ══════════════════════════════════════════════
    t = pg.evaluate(TREND)
    rep.ok(t['exists'], '趋势图渲染出来了')
    rep.ok(t['role'] == 'img' and len(t['aria']) > 20, '趋势图有 role=img 与 aria-label', t['aria'][:40])
    rep.ok(t['lines'] == 1, '一条平滑主曲线', str(t['lines']))
    rep.ok(pg.eval_on_selector('path.chart-perf', "e => getComputedStyle(e).fill === 'none'"),
           '主曲线无实体填充')
    rep.ok(t['dots'] == t['months'], '数据点数 = 月数（%d）' % t['months'], str(t['dots']))
    rep.ok(t['peak'].startswith('峰值'), '峰值被标注出来', t['peak'][:28])
    rep.ok(len(t['nodes']) == 3, '图下三个关键节点', str(len(t['nodes'])))
    rep.ok(any('最高峰' in n['k'] for n in t['nodes']), '节点里有「最高峰」')
    rep.ok(any(ex['month'].replace('-', '.') in n['v'] for n in t['nodes']),
           '最高峰节点与数据一致', str([n['v'] for n in t['nodes']]))
    rep.ok(any('最近一个月' in n['k'] for n in t['nodes']), '节点里有「最近一个月」')

    # ══════════ E. 条形排行 ══════════════════════════════════════════════
    pg.evaluate("document.querySelector('#ins-tags').scrollIntoView({block:'start'})")
    pg.wait_for_timeout(1300)
    br = pg.evaluate(BARS)
    rep.ok(br['tags'] == 10, '标签只留前 10 名', str(br['tags']))
    rep.ok(br['artists'] == 12, '原唱只留前 12 名', str(br['artists']))
    rep.ok(br['count'] == br['tags'] + br['artists'], '条形总数对得上', str(br['count']))
    rep.ok(abs(br['maxRatio'] - 1.0) < 0.001, '首条最长（--w=1）', str(br['maxRatio']))
    rep.ok(br['zero'] == 0, '没有一条是 0 宽', str(br['zero']))
    rep.ok(br['first'] and br['second'] and br['first']['ratio'] >= br['second']['ratio'],
           '首位不短于第二位',
           '%s vs %s' % (br['first']['ratio'] if br['first'] else '',
                         br['second']['ratio'] if br['second'] else ''))
    rep.ok(br['allTagLinks'], '每个标签都能点进筛选后的歌曲页')
    rep.ok(br['allArtistLinks'], '每位原唱都能点进筛选后的歌曲页')
    rep.ok(br['tail'], '长尾有一行收口说明')
    wid = pg.evaluate("""() => {
      const f = document.querySelector('#ins-tags .ib-fill');
      const r = f.getBoundingClientRect();
      const t = f.parentElement.getBoundingClientRect();
      return {w: Math.round(r.width), tw: Math.round(t.width), op: getComputedStyle(f).opacity};
    }""")
    rep.ok(wid['w'] > wid['tw'] * 0.5, '首条几乎铺满轨道（%d / %d）' % (wid['w'], wid['tw']))
    rep.ok(wid['op'] == '1', '条形可见（透明度 1）', wid['op'])

    href = pg.evaluate("() => document.querySelector('#ins-tags .ins-bar').getAttribute('href')")
    rep.ok('songs' in href and 'tag=' in href, '标签条形的链接带 tag 参数', href[:40])

    # ══════════ F. 旧链接兼容 ════════════════════════════════════════════
    sitelib.goto(pg, URL + '#/insights?tab=trend')
    pg.wait_for_timeout(1500)
    pos = pg.evaluate("""() => {
      const r = document.querySelector('#ins-trend').getBoundingClientRect();
      return {top: Math.round(r.top), y: Math.round(window.scrollY)};
    }""")
    rep.ok(abs(pos['top']) < 140 and pos['y'] > 200,
           '?tab=trend 会滚到「月度趋势」那一段', 'top=%d y=%d' % (pos['top'], pos['y']))

    # ══════════ G. 视口 / 动效 / 报错 ════════════════════════════════════
    for tag, vp in (('1440', {'width': 1440, 'height': 900}),
                    ('1100', {'width': 1100, 'height': 800}),
                    ('820', {'width': 820, 'height': 1000}),
                    ('390', {'width': 390, 'height': 844}),
                    ('360', {'width': 360, 'height': 780})):
        pp = b.new_context(viewport=vp).new_page()
        pe = []
        pp.on('console', lambda m: pe.append(m.text) if m.type == 'error' else None)
        pp.on('pageerror', lambda e: pe.append(str(e)[:120]))
        sitelib.goto(pp, URL + '#/insights')
        pp.wait_for_timeout(900)
        ov = pp.evaluate("""() => {
          const d = document.documentElement;
          const cells = Array.from(document.querySelectorAll('.heat-cell[data-date]'));
          const miss = cells.filter(c => {
            const r = c.getBoundingClientRect();
            return r.width < 4 || r.height < 4;
          }).length;
          const wdEl = document.querySelector('.iy-wd');
          return {ov: d.scrollWidth - window.innerWidth, miss: miss,
                  wd: !!wdEl && getComputedStyle(wdEl).display !== 'none',
                  months: Array.from(document.querySelectorAll('.iy-months .im'))
                            .filter(e => !e.classList.contains('iy-wd')).length};
        }""")
        rep.ok(ov['ov'] <= 1, '%s 无横向溢出' % tag, 'overflow=%d' % ov['ov'])
        rep.ok(ov['miss'] == 0, '%s 所有日历格子都有可点面积' % tag, 'miss=%d' % ov['miss'])
        rep.ok(ov['months'] == 52, '%s 月块数量不变' % tag, str(ov['months']))
        if int(tag) <= 820:
            rep.ok(not ov['wd'], '%s 隐藏星期轴（月份换行后一条轴会骗人）' % tag)
        rep.ok(pe == [], '%s 控制台零报错' % tag, str(pe[:2]))
        pp.close()

    # 减弱动效：内容必须直接可见（不能等动画）
    pr = b.new_context(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce').new_page()
    sitelib.goto(pr, URL + '#/insights')
    pr.wait_for_timeout(800)
    rm = pr.evaluate("""() => {
      const els = Array.from(document.querySelectorAll('.im, .ins-fact, .ins-bar'));
      const hidden = els.filter(e => +getComputedStyle(e).opacity < 0.9).length;
      const f = document.querySelector('.ins-bar .ib-fill');
      return {hidden: hidden, total: els.length,
              fill: f ? getComputedStyle(f).transform : ''};
    }""")
    rep.ok(rm['hidden'] == 0, '减弱动效下所有块都可见（%d 个被藏）' % rm['hidden'],
           '%d/%d' % (rm['hidden'], rm['total']))
    rep.ok(not rm['fill'].startswith('matrix(0'), '减弱动效下条形不是 0 宽', rm['fill'][:20])
    pr.close()

    rep.ok(errs == [], '桌面控制台零报错', str(errs[:2]))
    b.close()

if SRV:
    SRV.shutdown()
sys.exit(0 if rep.summary() else 1)
