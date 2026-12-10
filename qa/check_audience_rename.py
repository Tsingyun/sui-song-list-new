# -*- coding: utf-8 -*-
"""点歌人改名验收：无响应失败小熊 → 恋诗夜（UID 9669499）。

守的东西：
  · 源数据 97 条 audience 全换，旧名在 raw_data 里清零；
  · user_uids 新增「恋诗夜 → 9669499」，观众档案 B站链接直达空间；
  · 构建期派生数据（榜单/月度/冠军/连续/偏好/raw/uids）全用新名；
  · 关于页历史版本日志里的 2 处旧名保留 —— 那是 changelog，不是当前指认。
"""
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sitelib
from playwright.sync_api import sync_playwright

R = sitelib.Report('点歌人改名 无响应失败小熊→恋诗夜')
sitelib.hush_stdout()
URL, SRV = sitelib.setup()
ROOT = sitelib.ROOT

OLD = '无响应失败小熊'
NEW = '恋诗夜'
UID = 9669499

# ── A 源数据 ────────────────────────────────────────────────────────
with io.open(os.path.join(ROOT, 'data', 'request_stats.json'), encoding='utf-8') as f:
    d = json.load(f)
raw = d['raw_data']
new_rows = [r for r in raw if r.get('audience') == NEW]
old_rows = [r for r in raw if r.get('audience') == OLD]
R.ok(len(new_rows) == 97, '源数据 97 条已改为「%s」（实际 %d）' % (NEW, len(new_rows)))
R.ok(not old_rows, '源数据旧名清零（残留 %d）' % len(old_rows))
R.ok(d.get('user_uids', {}).get(NEW) == UID,
     'user_uids 有「%s → %d」' % (NEW, UID),
     '实际 %r' % d.get('user_uids', {}).get(NEW))
R.ok(OLD not in d.get('user_uids', {}), 'user_uids 无旧名')

# ── B 产物 payload ──────────────────────────────────────────────────
with io.open(os.path.join(ROOT, 'docs', 'index.html'), encoding='utf-8') as f:
    html = f.read()
R.ok(html.count(OLD) == 2, '产物旧名仅剩关于页 2 处历史日志（实际 %d）' % html.count(OLD))
R.ok(NEW in html, '产物含新名')
R.ok('"%s":%d' % (NEW, UID) in html, '产物 uid 映射为新名 → %d' % UID)

# ── C 页面实测 ──────────────────────────────────────────────────────
with sync_playwright() as p:
    b = p.chromium.launch(args=sitelib.GL_ARGS)
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    sitelib.goto(pg, URL + '#/requests')
    pg.wait_for_timeout(900)

    payload = pg.evaluate("""() => {
      const R = window.SUI.requests || {};
      return {
        uid: (R.uids || {})['恋诗夜'],
        total: (R.boards && R.boards.total || []).find(x => x.n === '恋诗夜') || null,
        champ: (R.champStreaks || []).find(x => x.n === '恋诗夜') || null,
        rawCount: (R.raw || []).filter(x => x.a === '恋诗夜').length,
        oldRawCount: (R.raw || []).filter(x => x.a === '无响应失败小熊').length
      };
    }""")
    R.ok(payload['uid'] == UID, '前端 payload 的 uid 直达 %d（实际 %r）'
         % (UID, payload['uid']))
    R.ok(payload['total'] and payload['total']['c'] == 97,
         '总榜「%s」97 次（实际 %r）' % (NEW, payload['total']))
    R.ok(payload['champ'] and payload['champ']['len'] == 2,
         '跨月冠军名单已用新名（实际 %r）' % payload['champ'])
    R.ok(payload['rawCount'] == 97 and payload['oldRawCount'] == 0,
         '前端 raw 新名 97 / 旧名 0（实际 %d / %d）'
         % (payload['rawCount'], payload['oldRawCount']))

    # 打开观众档案，确认 B站链接用 uid 直达而不是搜索页
    pg.evaluate("""() => {
      const els = [...document.querySelectorAll('*')].filter(e =>
        e.children.length === 0 && (e.textContent || '').trim() === '恋诗夜');
      if (els.length) els[0].click();
    }""")
    pg.wait_for_timeout(500)
    href = pg.evaluate("""() => {
      const root = document.querySelector('.modal, .pal') || document;
      const a = [...root.querySelectorAll('a[href*="bilibili.com"]')]
        .find(x => /space\.bilibili\.com\/9669499|search\.bilibili\.com/.test(x.href));
      return a ? a.href : '';
    }""")
    R.ok('space.bilibili.com/9669499' in href,
         '观众档案 B站链接直达 UID 9669499（实际 %r）' % href[:80])

    pg.close()
    b.close()

sys.exit(0 if R.summary() else 1)
