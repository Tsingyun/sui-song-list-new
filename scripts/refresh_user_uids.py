# -*- coding: utf-8 -*-
"""核对 user_uids 里的 UID 当前昵称是否仍与点歌人一致（只读，不改数据）。

用途：
  1) 点歌人改名往往先于我们更新，定期跑一遍及时发现；
  2) B 站搜索接口常被风控，但 card 主页接口稳定 —— 本脚本只按已知 UID 拉主页，
     不依赖搜索，所以对「UID→当前昵称」的核对很可靠。

输出：
  · 一致 / 改名（旧名→当前名）/ 拉取失败 三类清单；
  · 改名项只报告、不自动写回 —— 需要人工确认是否同一人后再改，避免误合并。

用法：
  python -X utf8 scripts/refresh_user_uids.py            # 默认全量
  python -X utf8 scripts/refresh_user_uids.py --json out.json
  python -X utf8 scripts/refresh_user_uids.py --only 恋诗夜,岁蛇   # 只查指定名字
"""
import argparse
import io
import json
import os
import sys
import time

try:
    import requests
except ImportError:
    sys.exit('需要 requests：pip install requests')

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
REQ_STATS = os.path.join(ROOT, 'data', 'request_stats.json')

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36')


def make_session():
    s = requests.Session()
    s.headers.update({
        'User-Agent': UA,
        'Referer': 'https://space.bilibili.com/',
        'Accept': 'application/json, text/plain, */*',
    })
    # 取 buvid3 cookie，card 接口更稳
    try:
        s.get('https://www.bilibili.com/', timeout=15)
    except Exception:
        pass
    return s


def card(session, mid, retries=2):
    for i in range(retries + 1):
        try:
            j = session.get('https://api.bilibili.com/x/web-interface/card',
                            params={'mid': mid}, timeout=15).json()
            if j.get('code') == 0:
                c = j['data']['card']
                return {'name': c.get('name'), 'fans': c.get('fans'),
                        'sign': (c.get('sign') or '')[:80]}
            last = 'code=%s/%s' % (j.get('code'), j.get('message'))
        except Exception as e:
            last = 'EXC %s' % str(e)[:60]
        if i < retries:
            time.sleep(1.2)
    return {'error': last}


def main():
    ap = argparse.ArgumentParser(description='核对点歌人 UID 当前昵称（只读）')
    ap.add_argument('--json', help='把结果另存 JSON')
    ap.add_argument('--only', help='只查指定名字，逗号分隔')
    ap.add_argument('--delay', type=float, default=0.5, help='每次请求间隔秒')
    args = ap.parse_args()

    with io.open(REQ_STATS, encoding='utf-8') as f:
        rs = json.load(f)
    uids = rs.get('user_uids', {})

    if args.only:
        want = [x.strip() for x in args.only.split(',') if x.strip()]
        missing = [x for x in want if x not in uids]
        if missing:
            print('以下名字不在 user_uids，跳过：%s' % ', '.join(missing))
        uids = {k: v for k, v in uids.items() if k in want}

    s = make_session()
    same, renamed, failed = [], [], []
    for name, mid in sorted(uids.items(), key=lambda kv: str(kv[1])):
        c = card(s, mid)
        cur = c.get('name')
        if cur == name:
            same.append({'name': name, 'uid': mid, 'fans': c.get('fans')})
        elif cur:
            renamed.append({'name': name, 'uid': mid, 'current': cur,
                            'fans': c.get('fans'), 'sign': c.get('sign')})
        else:
            failed.append({'name': name, 'uid': mid, 'reason': c.get('error', '未知')})
        print('%-24s uid=%-18s %s' % (
            name, mid,
            '一致' if cur == name else ('改为 ' + cur if cur else '失败 ' + c.get('error', ''))))
        time.sleep(args.delay)

    print('\n=== 汇总：一致 %d / 改名 %d / 失败 %d ===' %
          (len(same), len(renamed), len(failed)))
    for r in renamed:
        print('  改名待确认：%s(uid %s) → %s' % (r['name'], r['uid'], r['current']))
    if failed:
        print('  拉取失败（多为风控/账号异常）：')
        for r in failed:
            print('    %s(uid %s): %s' % (r['name'], r['uid'], r['reason']))

    if args.json:
        out = {'same': same, 'renamed': renamed, 'failed': failed}
        with io.open(args.json, 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        print('saved', args.json)


if __name__ == '__main__':
    main()
