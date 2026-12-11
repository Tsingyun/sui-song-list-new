# -*- coding: utf-8 -*-
"""点歌人批量改名 + 合并验收（2026-12-07）。

守的东西：
  · 6 组旧名在 raw_data 清零，新名条数正确；
  · Iro4s+We1le5s 合并为 We1le5s 4 首，UID 2955509，旧 Iro4s 映射清除；
  · 已核对 UID 写入（KorokkeSUI-3- → 1673559、脑袋有问题的红魔族丶 → 1835973）；
  · 匣中三尺水丶 旧 uid 1835973 由新名承接；
  · 构建产物派生数据同步、页面可见。
"""
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('点歌人批量改名与合并 2026-12-07')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()
ROOT = sitelib.ROOT

# 旧名 -> (新名, 期望条数)
# ⚠️ 条数是**数据快照**：每来一场新的点歌，这些数字只会变大不会变小。
#    改名本身是否成立与条数无关（旧名清零 + 新名承接），条数对不上先看是不是
#    又录了新场次，别当成改错。2026-12-10 录入后：岁蛇 50 / KorokkeSUI-3- 9。
RENAMES = {
    '岁己家出卖世界蛇': ('岁蛇', 50),
    'misuj': ('misuji', 11),
    'KorokkeSUI': ('KorokkeSUI-3-', 9),
    '龙卷龍卷': ('龙卷tatsumakii', 2),
    '匣中三尺水丶': ('脑袋有问题的红魔族丶', 4),
    'Iro4s': ('We1le5s', 2),
}
UIDS = {
    'KorokkeSUI-3-': 1673559,
    '脑袋有问题的红魔族丶': 1835973,
    'We1le5s': 2955509,
}

with io.open(os.path.join(ROOT, 'data', 'request_stats.json'), encoding='utf-8') as f:
    d = json.load(f)
raw = d['raw_data']
uids = d['user_uids']

for old, (new, n) in RENAMES.items():
    old_hits = [r for r in raw if r.get('audience') == old]
    R.ok(not old_hits, '源数据旧名清零：%s（残留 %d）' % (old, len(old_hits)))

for old, (new, n) in RENAMES.items():
    hits = [r for r in raw if r.get('audience') == new]
    expect = n + (2 if new == 'We1le5s' else 0)   # We1le5s 原有 2 + 合并 2
    R.ok(len(hits) == expect, '新名 %s 共 %d 首（实际 %d）' % (new, expect, len(hits)))

for name, uid in UIDS.items():
    R.ok(uids.get(name) == uid, 'user_uids：%s → %d' % (name, uid))
R.ok('Iro4s' not in uids, 'Iro4s 旧映射已清除')
R.ok('匣中三尺水丶' not in uids, '匣中三尺水丶 旧映射已清除')

with io.open(os.path.join(ROOT, 'docs', 'index.html'), encoding='utf-8') as f:
    html = f.read()
def as_json_name(name):
    return '"n":"%s"' % name

for old in RENAMES:
    # 用 JSON 字符串边界判定，避免 misuj 命中 misuji、KorokkeSUI 命中 KorokkeSUI-3- 这种子串误报
    R.ok(as_json_name(old) not in html, '产物无旧名（精确字符串）：%s' % old)
for new in set(n for n, _ in RENAMES.values()):
    R.ok(new in html, '产物含新名：%s' % new)
for name, uid in UIDS.items():
    R.ok('"%s":%d' % (name, uid) in html, '产物 uid 映射：%s → %d' % (name, uid))

with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg, URL + '#/requests')
    pg.wait_for_timeout(900)
    payload = pg.evaluate("""() => {
      const R = window.SUI.requests || {};
      return {
        uids: R.uids || {},
        total: R.boards && R.boards.total || [],
      };
    }""")
    u = payload['uids']
    for name, uid in UIDS.items():
        R.ok(str(u.get(name)) == str(uid), '前端 uids：%s → %d' % (name, uid))
    top = {x.get('n'): x.get('c') for x in payload['total']}
    R.ok(top.get('岁蛇') == 50, '前端榜单：岁蛇 50 首（实际 %s）' % top.get('岁蛇'))
    R.ok(top.get('We1le5s') == 4, '前端榜单：We1le5s 合并 4 首（实际 %s）' % top.get('We1le5s'))
    b.close()

sys.exit(0 if R.summary() else 1)
