# -*- coding: utf-8 -*-
"""整批预演、录入、歌切补搜与暂存构建。用 --recover 恢复意外中断。
例：python -X utf8 scripts/process_submission.py --source 直播-20261229 --tsv input.tsv --dry-run
去掉 --dry-run 后提交。固定来源批号，重试时保持原行顺序。详见 AGENTS.md §3.5。
"""
import argparse
import datetime
import glob
import json
import os
import re
import shutil
import subprocess
import sys

from pathlib import Path
from audit_catalog import scan, check_delta
from submission_plan import parse_date, parse_tsv, plan
from submission_store import publish, recover, staged, writer


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CLIPS_DIR = PROJECT_ROOT/'data'/'clips'


# ── 歌切缓存选择（严格早于提交日） ────────────────────────────────────────
def select_prior_clips(submit_max, clips_dir):
    """返回 (cache_path, cache_date) 中日期严格 < submit_max 的最新一份；无则 (None, None)。"""
    best, best_d = None, None
    if not os.path.isdir(clips_dir):
        return best, best_d
    for f in glob.glob(os.path.join(clips_dir, 'clips_*.json')):
        m = re.search(r'clips_(\d{4}-\d{2}-\d{2})\.json$', f)
        if not m:
            continue
        d = m.group(1)
        if d < submit_max:  # ISO 字符串比较即日期比较
            if best_d is None or d > best_d:
                best_d, best = d, f
    return best, best_d


# ── 前几日歌切补搜（延迟上传 1~2 天） ────────────────────────────────────
def _python_with_playwright():
    """返回能 import playwright 的解释器命令；当前解释器不行就退回 py -3.10。"""
    try:
        import playwright  # noqa: F401
        return [sys.executable]
    except ImportError:
        launcher = shutil.which('py')
        if launcher:
            return [launcher, '-3.10']
        return None


def backfill_recent_clips(submit_max, max_pages=3, root=None, today=None):
    """主动抓最新歌切（合集倒序）补匹配提交日前 1~2 日延迟上传的片段。

    失败只 WARN、不中断提交；缓存落 data/clips/clips_<今天>.json（gitignore）。
    """
    py = _python_with_playwright()
    if not py:
        print('\n[前几日歌切补搜] 找不到带 playwright 的解释器，跳过。')
        return False
    root = Path(root or PROJECT_ROOT)
    cache = root / 'data' / 'clips' / ('clips_%s.json' % (today or datetime.date.today().isoformat()))
    cache.parent.mkdir(parents=True, exist_ok=True)
    cmd = py + ['-X', 'utf8', str(root/'scripts'/'match_clips.py'),
                '--save-clips', str(cache), '--max-pages', str(max_pages)]
    print('\n[前几日歌切补搜] 抓最新 %d 页（重点覆盖 %s 前 1~2 日）'
          % (max_pages, submit_max))
    try:
        r = subprocess.run(cmd, cwd=root, capture_output=True, text=True, encoding='utf8',
                           timeout=180)
    except OSError as exc:
        print('WARN: 补搜启动失败', exc, file=sys.stderr)
        return False
    except subprocess.TimeoutExpired:
        print('WARN: 前几日歌切补搜超时（180s，多为 B站页面卡住），跳过（不影响提交）',
              file=sys.stderr)
        return False
    if r.returncode != 0:
        print('WARN: 前几日歌切补搜失败（不影响提交）：%s'
              % (r.stderr or r.stdout).strip()[:400], file=sys.stderr)
        return False
    print(r.stdout)
    return True


def match(stage, day, fetch, today):
    cache, _ = select_prior_clips(day, CLIPS_DIR)
    target = stage/'data'/'song_bilibili_map.json'
    if cache:
        previous = target.read_bytes()
        try:
            subprocess.run([sys.executable, '-X', 'utf8', 'scripts/match_clips.py',
                            '--clips-file', cache], cwd=stage, timeout=180, check=True)
        except (subprocess.SubprocessError, OSError) as exc:
            target.write_bytes(previous)
            print('WARN: 缓存匹配失败，保留原映射', exc, file=sys.stderr)
    if fetch:
        previous = target.read_bytes()
        if not backfill_recent_clips(day, root=stage, today=today):
            target.write_bytes(previous)
            (stage/'data'/'clips'/f'clips_{today}.json').unlink(missing_ok=True)
    json.loads(target.read_text('utf8'))


def run(rows, do_rebuild=True, fetch_recent=True, *, dry_run=False, source=None,
        repeats=None, metadata=None, recover_only=False):
    root = Path(PROJECT_ROOT)
    if dry_run:
        if (root/'.submission/pending.json').exists():
            raise RuntimeError('上次录入中断，请先 --recover')
        changes = plan(root, rows, source, repeats, metadata)
        if changes:
            check_delta(scan(root/'data'), scan(root/'data',changes))
        print('预演结束，未写入，未联网。')
        return
    with writer(root) as state:
        if recover(root, state):
            print('已恢复中断前的文件。')
        elif recover_only:
            print('没有待恢复的录入。')
        if recover_only:
            return
        today = datetime.date.today().isoformat()
        with staged(root, state, f'data/clips/clips_{today}.json', do_rebuild) as (stage, original):
            changes = plan(stage, rows, source, repeats, metadata)
            if not changes:
                return
            before = list(scan(stage/'data'))
            for name, value in changes.items():
                (stage/'data'/name).write_text(json.dumps(value, ensure_ascii=False, indent=2), 'utf8')
            match(stage, max(parse_date(r[0]) for r in rows), fetch_recent, today)
            check_delta(before,scan(stage/'data'))
            if do_rebuild:
                subprocess.run([sys.executable, '-X', 'utf8', 'scripts/build_site.py'],
                               cwd=stage, check=True, timeout=180)
                if not (stage/'docs/index.html').stat().st_size:
                    raise RuntimeError('构建产物为空')
            publish(root, state, stage, original)
    print('录入完成。' if do_rebuild else '数据已写入，已按要求跳过构建。')


def main():
    ap = argparse.ArgumentParser(description='歌曲提交编排（加歌 + 离线歌切匹配 + 重建）')
    ap.add_argument('--tsv', help='提交文件路径（每行 日期\\t歌名\\t点歌人，点歌人缺省=自决演唱）')
    ap.add_argument('--tsv-text', help='直接传提交文本（同 --tsv 格式）')
    ap.add_argument('--date', help='统一演出日期 YYYY-MM-DD（与 --songs 配合）')
    ap.add_argument('--songs', help='歌名列表，逗号分隔')
    ap.add_argument('--audiences', help='点歌人列表，逗号分隔，与 --songs 对齐；空串=自决演唱')
    ap.add_argument('--no-rebuild', action='store_true', help='跳过重建（仅改数据+匹配，测试用）')
    ap.add_argument('--no-clip-fetch', action='store_true', help='跳过前几日歌切联网补搜（纯离线回归用）')
    ap.add_argument('--source', help='固定来源批号，重试时沿用')
    ap.add_argument('--repeat', action='append', default=[], metavar='ROW=凭据',
                    help='已核实同日重唱，按有效数据行从 1 计数')
    ap.add_argument('--dry-run', action='store_true', help='整批预演，不写文件、不联网')
    ap.add_argument('--recover', action='store_true', help='仅恢复中断的写入')
    args = ap.parse_args()
    try:
        if args.recover:
            if any((args.dry_run, args.tsv, args.tsv_text, args.date, args.songs)):
                ap.error('--recover 需要单独执行')
            return run([], recover_only=True)
        if sum(x is not None for x in (args.tsv, args.tsv_text, args.songs)) != 1:
            ap.error('请选择一种输入方式')
        if args.songs is not None:
            d = parse_date(args.date)
            if not d:
                ap.error('演唱日期无效')
            names = [x.strip() for x in args.songs.split(',')]
            auds = [x.strip() for x in (args.audiences or '').split(',')]
            if any(auds[len(names):]):
                ap.error('点歌人多于歌曲')
            rows = [(d,n,(auds[i] or None) if i < len(auds) else None) for i,n in enumerate(names)]
        else:
            if args.date or args.audiences:
                ap.error('TSV 请在行内填写日期及点歌人')
            rows = parse_tsv(Path(args.tsv).read_text('utf-8-sig') if args.tsv else args.tsv_text)
        repeats = {}
        for item in args.repeat:
            number, _, proof = item.partition('=')
            if int(number) in repeats:
                ap.error('重唱行号重复')
            repeats[int(number)] = proof
        run(rows, do_rebuild=not args.no_rebuild, fetch_recent=not args.no_clip_fetch,
            dry_run=args.dry_run, source=args.source, repeats=repeats)
    except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
        ap.error(str(exc))


if __name__ == '__main__':
    main()
