"""Compare catalog counts, calendar, requests and clip ownership without editing sources."""
import argparse
from collections import Counter, defaultdict
import csv
from pathlib import Path
import sys

from submission_plan import days, read
from sitegen.datalayer import norm_tilde

ROOT = Path(__file__).resolve().parents[1]
HEADER = ('check','title_or_key','source_or_title_A','calendar_or_title_B','status','evidence')


def scan(data, preview=None):
    def load(name):
        if preview and name in preview:
            return preview[name]
        return read(data/name)

    catalog = load('song_data.json')['songs']
    complete = load('sui_song_list_complete.json')
    requests = load('request_stats.json')
    mapping = load('song_bilibili_map.json')['matches']
    log = load('submission_log.json') if preview or (data/'submission_log.json').exists() else {}
    calendar, raw = defaultdict(set), defaultdict(list)
    for row in complete:
        name = row['song_name']
        calendar[name].update(days(row))
        raw[norm_tilde(name).casefold()].append(name)
    songs = {s['name']:s for s in catalog}
    if len(songs) != len(catalog):
        raise ValueError('曲库存在同名条目，暂停自动归并')
    owners = defaultdict(dict)
    for name, clips in mapping.items():
        for clip in clips:
            owners[clip['bvid']][name] = clip.get('title') or ''
    reqs = [(r['song'],r['date']) for r in requests['raw_data']]
    pairs = {(n, day) for n in songs for day in calendar.get(n,())}
    live = set(requests['live_dates'])
    repeats = Counter()
    for batch in log.values():
        for row in batch:
            if row.get('repeat'):
                if (row['song'],row['date']) not in pairs:
                    raise ValueError('重唱凭据缺少对应演唱日')
                repeats[row['song']] += 1

    def original(n):
        candidates = raw[norm_tilde(n).casefold()]
        if n in candidates:
            return '原名命中，' + str(len(calendar[n])) + ' 个有效日期'
        return '近似原名待核 ' + ' / '.join(candidates) if candidates else '逐日表无同名行'

    for name, song in songs.items():
        ds = sorted(calendar.get(name,()))
        diff = song['count'] - repeats[name]
        for kind, left, right in [('count',diff,len(ds)), ('first',song.get('first') or '',ds[0] if ds else ''),
                                  ('last',song.get('last') or '',ds[-1] if ds else '')]:
            if left == right:
                continue
            status = '仍冲突'
            if not ds:
                status = '日期待补' if name in calendar else '名称待核'
            if not ds and not song.get('last'):
                status = '日期未知'
            evidence = original(name)
            if kind != 'count' and (name,left) in reqs:
                evidence += '，基础日期另有点歌记录'
            if kind == 'count' and repeats[name]:
                evidence += f'，已扣除 {repeats[name]} 次有凭据的重唱'
            yield kind,name,str(left),str(right),status,evidence

    order = {name:i for i,name in enumerate(songs)}
    for bv, tracks in owners.items():
        if len(tracks)>1:
            names = sorted(tracks, key=lambda n: order.get(n,len(order)))
            title = ' / '.join(dict.fromkeys(tracks.values()))
            for other in names[1:]:
                yield 'multi-title',bv,names[0],other,'归属待核，冻结归并',title
    for name, day in reqs:
        if (name,day) not in pairs:
            song = songs.get(name,{})
            source = original(name)
            if day in (song.get('first'),song.get('last')):
                source += '，点歌日与基础首末日相符'
            yield 'request',name,day,'','日期待补' if name in calendar else '名称待核',source
    for day in sorted(live - {d for _,d in pairs}):
        yield 'live-only',day,'','','演唱未覆盖','场次表有记录，未据此推断开唱'
    for day in sorted({d for _,d in reqs} - live):
        yield 'request-only-vs-live',day,'','','场次待核','有点歌记录，场次表未收录'


def signature(row):
    kind, key, a, b = row[:4]
    if kind == 'count':
        # A new singing day and one new performance preserve the old gap.
        return kind,key,int(a)-int(b)
    if kind == 'multi-title':
        return kind,key,*sorted([a,b])
    return kind,key,a,b


def new_issues(before, after):
    known = Counter(map(signature,before))
    for row in after:
        if known[signature(row)]:
            known[signature(row)] -= 1
        else:
            yield row


def write_report(path, rows):
    with path.open('w',encoding='utf8',newline='') as handle:
        writer = csv.writer(handle,delimiter='\t',lineterminator='\n')
        writer.writerow(HEADER)
        writer.writerows(rows)


def check_delta(before, after):
    extra = list(new_issues(before,after))
    if extra:
        details = ' / '.join(' '.join(r[:4]) for r in extra[:5])
        raise ValueError(f'发现 {len(extra)} 个新增差异，请核对：{details}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report',type=Path,help='写入不含点歌人姓名的核查表')
    parser.add_argument('--baseline',type=Path,default=ROOT/'qa/catalog_baseline.tsv')
    args = parser.parse_args()
    rows = list(scan(ROOT/'data'))
    if args.report:
        if args.report.resolve()==args.baseline.resolve():
            parser.error('请另存报告，人工核对后再更新基线')
        write_report(args.report,rows)
    with args.baseline.open(encoding='utf-8-sig',newline='') as f:
        baseline = list(csv.reader(f,delimiter='\t'))[1:]
    extra = list(new_issues(baseline,rows))
    print(len(rows),'项',dict(Counter(r[0] for r in rows)),'新增',len(extra),
          '不再出现',len(list(new_issues(rows,baseline))))
    for row in extra:
        print(*row,sep='\t')
    sys.exit(bool(extra))
