# -*- coding: utf-8 -*-
"""前几日歌切补搜验收：命令形状 / 失败降级 / 参数开关 / 真实幂等回跑。

用法：
    py -3.10 -X utf8 qa/check_clip_backfill.py

不改动任何业务数据 —— 前四组用替身拦住 subprocess.run / run，
最后一组在临时副本中补搜并重放缓存，避免真实新增写入工作树。
"""
import datetime
import io
import os
import subprocess
import sys
import shutil
import tempfile
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
sys.path.insert(0, HERE)

import sitelib                                              # noqa: E402

sitelib.hush_stdout()
import process_submission as ps                             # noqa: E402

rep = sitelib.Report('前几日歌切补搜')


class FakeResult:
    def __init__(self, code, stdout='', stderr=''):
        self.returncode = code
        self.stdout = stdout
        self.stderr = stderr


# A. 解释器必须能 import playwright（否则补搜会静默跳过）
py = ps._python_with_playwright()
rep.ok(bool(py), '找到带 playwright 的解释器', str(py))
if py:
    r = subprocess.run(py + ['-c', 'import playwright; print(1)'],
                       capture_output=True, text=True)
    rep.ok(r.returncode == 0 and r.stdout.strip() == '1',
           '该解释器确实能 import playwright', (r.stderr or '')[:80])

# B. 命令形状：抓最新 3 页、缓存落到当天
captured = []
real_run = ps.subprocess.run


def fake_run(cmd, **kw):
    captured.append(cmd)
    return FakeResult(0, 'added 0 new clips')


ps.subprocess.run = fake_run
with tempfile.TemporaryDirectory() as tmp:
    ok = ps.backfill_recent_clips('2026-12-06',root=tmp)
ps.subprocess.run = real_run
cmd = captured[0] if captured else []
today = datetime.date.today().isoformat()
rep.ok(ok is True, '补搜成功时返回 True')
rep.ok(any(x == '--save-clips' for x in cmd), '带 --save-clips 落缓存')
rep.ok(any(x.endswith('clips_%s.json' % today) for x in cmd),
       '缓存按当天日期命名', cmd[cmd.index('--save-clips') + 1] if '--save-clips' in cmd else '')
rep.ok('--max-pages' in cmd and cmd[cmd.index('--max-pages') + 1] == '3',
       '抓最新 3 页（覆盖 1~2 日延迟）')

# C. 抓取失败只降级、不抛异常
ps.subprocess.run = lambda cmd, **kw: FakeResult(1, '', 'network down')
err = io.StringIO()
old_err = sys.stderr
sys.stderr = err
try:
    with tempfile.TemporaryDirectory() as tmp:
        degraded = ps.backfill_recent_clips('2026-12-06',root=tmp)
finally:
    sys.stderr = old_err
    ps.subprocess.run = real_run
rep.ok(degraded is False, '抓取失败返回 False 而非中断')
rep.ok('WARN' in err.getvalue(), '失败时打 WARN 提示')

# D. --no-clip-fetch 真的关掉补搜
seen = {}
real_ps_run = ps.run
ps.run = lambda rows, **kw: seen.update(kw)
old_argv = sys.argv
sys.argv = ['process_submission.py', '--date', '2026-12-06',
            '--songs', '甲', '--no-clip-fetch', '--no-rebuild']
try:
    ps.main()
finally:
    sys.argv = old_argv
    ps.run = real_ps_run
rep.ok(seen.get('fetch_recent') is False, '--no-clip-fetch 关闭补搜')
rep.ok(seen.get('do_rebuild') is False, '--no-rebuild 仍然生效')
sys.argv = old_argv

# E. 真跑一次：幂等，且三首歌的歌切仍在
import json                                                 # noqa: E402
with tempfile.TemporaryDirectory() as tmp:
    copy = Path(tmp)
    (copy/'data').mkdir()
    (copy/'scripts').mkdir()
    for name in ('song_data.json','song_bilibili_map.json'):
        shutil.copyfile(Path(ROOT)/'data'/name,copy/'data'/name)
    for script in (Path(ROOT)/'scripts').glob('*.py'):
        shutil.copyfile(script,copy/'scripts'/script.name)
    target = copy/'data'/'song_bilibili_map.json'
    before = json.loads(target.read_text('utf8'))['matches']
    fetched = ps.backfill_recent_clips('2026-12-06',root=copy,today=today)
    rep.ok(fetched, '临时副本真实联网补搜成功')
    m = json.loads(target.read_text('utf8'))
    if fetched:
        for song, clips in m['matches'].items():
            known = {item['bvid'] for item in before.get(song,[])}
            for clip in clips:
                if clip['bvid'] not in known:
                    print('候选', song, clip['bvid'], clip.get('title',''))
        cache = copy/'data'/'clips'/('clips_%s.json' % today)
        subprocess.run([sys.executable,'-X','utf8','scripts/match_clips.py','--clips-file',str(cache)],
                       cwd=copy,check=True)
        rep.ok(json.loads(target.read_text('utf8')) == m, '同一缓存重放不再改变映射')
rep.ok(m['stats']['matched_songs'] >= 926 and m['stats']['total_clips'] >= 2733,
       '匹配数不回退', str(m['stats']))
for name in ['Poker Face', '希望有羽毛和翅膀', '在银河中孤独摇摆']:
    clips = m['matches'].get(name, [])
    rep.ok(bool(clips) and any(c.get('date') == '2026-12-06' for c in clips),
           '%s 的 12-06 歌切仍在' % name,
           clips[0]['bvid'] if clips else '')

sys.exit(0 if rep.summary() else 1)
