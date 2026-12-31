# -*- coding: utf-8 -*-
"""Song data layer: load, enrich and aggregate the song database.

Everything the frontend needs about SONGS is produced here at build time —
the JS layer only views/filters/sorts, it never re-derives statistics.

Business rules preserved from the old system (see REBUILD_NOTES.md §4):
  * tilde normalization (U+301C / U+FF5E -> U+007E) for B站 map lookups
  * performance dates parsed from "Y/M/D，Y/M/D,..." lists, zero-padded,
    garbage years (< 2022) dropped
  * aggregate stats recomputed from the songs array (stored stats are redundant)
  * tier is a display derivation from count (>=5 / 2-4 / 1), never trusted
"""
import json
import os
import re
from collections import Counter
from datetime import date, timedelta

from .katakana_en import en_aliases

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(os.path.dirname(SCRIPT_DIR))
DATA_DIR = os.path.join(PROJECT_ROOT, 'data')

MIN_DATE = '2022-09'   # heatmap / trend cutoff (drops 1901 garbage dates)

# 首页「久别重逢」（见 build_song_payload 的说明）
RETURN_GAP_YEARS = 2      # 「久别」：相邻两次演唱之间至少隔几个自然年
RETURN_WINDOW_DAYS = 180  # 「最近」：复唱日距档案末日不超过几天
RETURN_LIMIT = 5          # 首页只示意几首
RECENT_DAYS = 6           # 首页「最近演出」展示的天数（与「久别重逢」共用一栏，见 layout）


def _add_years(d, n):
    """d 的 n 年后；2/29 在非闰年退化到 2/28。用于「间隔 ≥ n 整年」判定。"""
    try:
        return d.replace(year=d.year + n)
    except ValueError:
        return d.replace(year=d.year + n, day=28)


def _span_months(a, b):
    """a → b 的整月数（b 的日小于 a 的日则借位），用于「X 年 Y 个月」文案。"""
    months = (b.year - a.year) * 12 + (b.month - a.month)
    if b.day < a.day:
        months -= 1
    return max(months, 0)


# 多歌手拆分：显示仍保留原始 artist 字符串，匹配/统计用拆好的独立歌手。
# 写法有 / & 、 ， feat. 几种；团名里恰好带顿号/逗号的用白名单挡掉，
# 但括号里的合唱者（如「25時、ナイトコードで。（初音ミク）」）仍单独拆出。
_ARTIST_SEP = re.compile(r'\s*(?:/|&|、|，)\s*')
_ARTIST_FEAT = re.compile(r'\s+feat\.?\s+', re.I)
_ARTIST_NO_SPLIT = {
    '25時、ナイトコードで。（初音ミク）',
    '接个吻，开一枪',
}


def split_artists(raw):
    """artist 字段 -> 独立歌手数组（去重保序）。"""
    a = (raw or '').strip()
    if not a:
        return []
    if a in _ARTIST_NO_SPLIT:
        base = re.sub(r'[（(].*?[）)]', '', a).strip()
        parts = [base] + [x.strip() for x in re.findall(r'[（(](.*?)[）)]', a) if x.strip()]
    else:
        s = _ARTIST_FEAT.sub('/', a)
        s = _ARTIST_SEP.sub('/', s)
        # 只去空白、不去括号：括号里常是译名/CV，去掉会留下半个名字
        parts = [p.strip() for p in s.split('/')]
    out = []
    for p in parts:
        if p and p not in out:
            out.append(p)
    return out


def norm_tilde(s):
    return s.replace('\u301c', '~').replace('\uff5e', '~')


def norm_date(d):
    """'2024-1-6' / '2024/1/6' -> '2024-01-06'; None if not a plausible date."""
    if not d:                      # 容许 None / ''（无日期的歌切，如第三方搬运）
        return None
    parts = d.replace('/', '-').split('-')
    if len(parts) != 3 or len(parts[0]) != 4 or not parts[0].isdigit():
        return None
    if not parts[1].isdigit() or not parts[2].isdigit():
        return None
    year = int(parts[0])
    if year < 2022:            # garbage filler dates (e.g. 1901-11-xx)
        return None
    return '%04d-%02d-%02d' % (year, int(parts[1]), int(parts[2]))


def load_json(name):
    with open(os.path.join(DATA_DIR, name), encoding='utf-8') as f:
        return json.load(f)


def album_key(record):
    """Compare only release identifiers within one provider's namespace."""
    source = record.get('source')
    field = {'itunes': 'collection_id', 'qq': 'album_mid',
             'coverartarchive': 'release_group'}.get(source)
    # A NetEase picture ID or song ID cannot establish an album relationship.
    if not field or not record.get('album') or record.get('status') != 'confirmed':
        return ''
    value = str(record.get(field) or '').strip()
    if not value or value == '0':
        return ''
    if source == 'itunes' and not value.isdecimal():
        return ''
    if source == 'qq' and not re.fullmatch(r'[a-zA-Z0-9]+',value):
        return ''
    if source == 'coverartarchive' and not re.fullmatch(
            r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}',value):
        return ''
    return f'{source}:{value}'


def load_artwork_map():
    """已确认的封面映射：{ (歌名, 原唱): {'file': ..., 'album': ...} }。

    只有 status=confirmed 且文件真的落盘了才用；候选（review）一律不用 ——
    封面准确性优先于覆盖率，拿不准的交给默认封面。

    album 一并带出来：详情页把封面当「唱片封套」展示，旁边要写它是哪张专辑，
    否则一张没有名字的方图放在纸面上，看的人不知道它在说什么。
    """
    try:
        doc = load_json('song_artwork.json')
    except OSError:
        return {}
    out = {}
    for rec in (doc.get('songs') or {}).values():
        if rec.get('status') != 'confirmed' or not rec.get('file'):
            continue
        rel = rec['file']
        if not os.path.exists(os.path.join(PROJECT_ROOT, 'docs', rel.replace('/', os.sep))):
            continue
        out[(rec.get('name', ''), rec.get('artist', ''))] = {
            'file': rel,
            'released': rec.get('release_date') or next((
                item['date'] for item in rec.get('candidates', [])
                if item.get('date') and rec.get('album') and item.get('album') == rec['album']
                and rec.get('release_group') and item.get('release_group') == rec['release_group']
            ), ''),
            'album': (rec.get('album') or '').strip(),
            'albumKey': album_key(rec),
            'src': (rec.get('source') or '').strip(),
        }
    return out


def identities(songs, registry):
    by_name = {}
    for i, (sid, entry) in enumerate(registry.items(),1):
        if sid != f'S{i:06d}':
            raise ValueError('曲目编号必须按顺序追加，停用项保留原位')
        name = entry.get('name')
        if name is None:
            continue
        if not name or name in by_name:
            raise ValueError('曲目名冲突，请先区分版本')
        by_name[name] = (sid,entry.get('old',[]))
    if len(songs)!=len(by_name) or set(by_name)!={s['name'] for s in songs}:
        raise ValueError('曲库与 song_ids.json 不一致，请核查改名或停用记录')
    return by_name


def build_song_payload():
    """Return the complete song-side payload dict for the frontend."""
    data = load_json('song_data.json')
    songs = data['songs']
    ids = identities(songs,load_json('song_ids.json'))
    checks = load_json('clip_checks.json')
    for bv, check in checks.items():
        if check.get('state') not in ('gone','timeout','restored','ok'):
            raise ValueError(f'录播核查状态无效 {bv}')
        date.fromisoformat(check['date'])
    artwork = load_artwork_map()
    try:
        sleeves = load_json('sleeve_colors.json')
    except FileNotFoundError:
        sleeves = {}
    search = load_json('search_aliases.json')
    works = {}
    for labels, names in search.get('works', {}).items():
        for name in names:
            works.setdefault(name, []).extend(labels.split('|'))

    # --- series / 出处索引（v5.7）---
    # 同系列 / 同出处：显式元数据，只认 song_series.json 里确凿登记的组。
    # 专辑关联另走 artwork.album（只取 confirmed 封面），两条路径互不污染。
    series_map = {}
    try:
        for grp in (load_json('song_series.json').get('series') or []):
            info = {
                'name': (grp.get('name') or '').strip(),
                'note': (grp.get('note') or '').strip(),
                'songs': [x.strip() for x in (grp.get('songs') or []) if x and x.strip()],
            }
            if not info['name'] or len(info['songs']) < 2:
                continue
            for nm in info['songs']:
                series_map.setdefault(nm, []).append(info)
    except OSError:
        pass

    # --- merge B站 clips (tilde-normalized keys) ---
    bili_map = {}
    try:
        bili = load_json('song_bilibili_map.json')
        bili_map = {norm_tilde(k): v for k, v in bili.get('matches', {}).items()}
    except OSError:
        pass

    # --- merge performance date lists from the source-site dump ---
    date_lookup = {}
    try:
        complete = load_json('sui_song_list_complete.json')
        for entry in complete:
            name = entry.get('song_name', '')
            raw = entry.get('date_list', '')
            if not name or not raw:
                continue
            dates = []
            for piece in raw.replace('，', ',').split(','):
                piece = piece.strip()
                if not piece:
                    continue
                nd = norm_date(piece)
                if nd:
                    dates.append(nd)
            if not dates:
                continue
            dates = sorted(set(dates))
            if name in date_lookup:
                date_lookup[name] = sorted(set(date_lookup[name]) | set(dates))
            else:
                date_lookup[name] = dates
    except OSError:
        pass

    out_songs = []
    dates_map = {}
    for i, s in enumerate(songs):
        name = s['name']
        song = {
            'i': i,
            'sid': ids[name][0],
            **({'oldNames':ids[name][1]} if ids[name][1] else {}),
            'name': name,
            't': s.get('translated', '') or '',
            'artist': s.get('artist', '') or '',
            'artists': split_artists(s.get('artist', '')),
            'lang': s.get('lang', '未知'),
            'count': s.get('count', 1),
            'first': s.get('first', '') or '',
            'last': s.get('last', '') or '',
        }
        # 片假名歌名（v5.6）：构建期派生英文/罗马字检索别名，显示名永不变。
        # 没有片假名的歌不会带 en 字段，日文检索路径完全不受影响。
        # 仅用于检索，不能把俗称、作品名当成正式译名或原唱。
        if name in works:
            song['works'] = works[name]
        if name in search['titles']:
            song['aliases'] = search['titles'][name]
        artist_keys = [key for artist in song['artists']
                       for key in search['artists'].get(artist, [])]
        if artist_keys:
            song['artistKeys'] = artist_keys
        en = en_aliases(name)
        if en:
            song['en'] = en
        alt = (s.get('alt_artists') or '').strip()
        if alt:
            song['alt'] = alt  # 关联歌手（可搜索，不改变 artist 显示）
        if name in series_map:
            song['series'] = series_map[name]
        tags = s.get('tags') or []
        if tags:
            song['tags'] = tags
        art = artwork.get((name, s.get('artist', '') or ''))
        if art:
            # 已确认的原曲封面（相对 docs/ 的路径）+ 它属于哪张专辑
            song['art'] = art['file']
            color = sleeves.get(art['file'])
            if color and re.fullmatch('[0-9a-f]{6}', color):
                song['sleeve'] = color
            # 唱片墙小图（256 方图，scripts/build_wall_assets.py 产出）。
            # 首页那面墙一次要用 132 张不同封面，用 640 原图线上要 5 MB / 5 秒；
            # 小图同批只要 1 MB。没生成就退回原图 —— 缺资源时只是慢，不能空着。
            wall = art['file'].replace('assets/covers/', 'assets/wall/', 1)
            if wall != art['file'] and os.path.exists(
                    os.path.join(PROJECT_ROOT, 'docs', wall.replace('/', os.sep))):
                song['wall'] = wall
            if art.get('released'):
                song['released'] = art['released']
            if art.get('album'):
                song['album'] = art['album']
                if art['albumKey']:
                    song['albumKey'] = art['albumKey']
            if art.get('src'):
                song['artSrc'] = art['src']
        clips = bili_map.get(norm_tilde(name))
        if clips:
            song['bili'] = [
                {'bv': c['bvid'],
                 **({'check':checks[c['bvid']]} if c['bvid'] in checks else {}),
                 **({'added': c['added']} if c.get('added') else {}),
                 't': c.get('title', ''),
                 'd': c.get('duration', 0),
                 'dt': norm_date(c.get('date') or '') or (c.get('date') or '')}
                for c in clips
            ]
            # 旧歌切日期字段口径不一。只链接标题明确且档案有记录的日期。
            for clip in song['bili']:
                match = re.search(r'(?<!\d)(20\d\d)[./-]?(\d\d)[./-]?(\d\d)(?!\d)', clip['t'])
                if match:
                    day = '-'.join(match.groups())
                else:
                    # 旧标题常写成「7.28直播歌切」，仅取投稿前三天内唯一的同月日记录。
                    short = re.search(r'(?<![\d.])(\d{1,2})\.(\d{1,2})\s*(?:直播|歌切)', clip['t'])
                    if not short or not norm_date(clip['dt']):
                        continue
                    suffix = '-%02d-%02d' % tuple(map(int, short.groups()))
                    candidates = [d for d in date_lookup.get(name, []) if d.endswith(suffix)
                                  and 0 <= (date.fromisoformat(clip['dt']) - date.fromisoformat(d)).days <= 3]
                    if len(candidates) != 1:
                        continue
                    day = candidates[0]
                if day in date_lookup.get(name, []):
                    clip['live'] = day
            song['bili'].sort(key=lambda clip: clip['dt'], reverse=True)
        out_songs.append(song)

        # 与旧系统一致：日期表只来自 complete 文件（热力图/趋势口径不变）。
        dates = date_lookup.get(name)
        if dates:
            dates_map[name] = dates

    # --- aggregate stats (recomputed; stored stats are redundant) ---
    counts = [s['count'] for s in out_songs]
    stats = {
        'total': len(out_songs),
        'performances': sum(counts),
        'frequent': sum(1 for c in counts if c >= 5),
        'occasional': sum(1 for c in counts if 2 <= c <= 4),
        'once': sum(1 for c in counts if c == 1),
    }
    firsts = [s['first'] for s in out_songs if s['first']]
    lasts = [s['last'] for s in out_songs if s['last']]
    all_dates = [d for ds in dates_map.values() for d in ds]
    stats['first'] = min(firsts + all_dates) if (firsts or all_dates) else ''
    stats['last'] = max(lasts + all_dates) if (lasts or all_dates) else ''
    # 演出场次 = 有演唱记录的去重日期数（口径与热力图一致：日期表只来自 complete 文件）。
    # v4 首页的巨型锚点用它 —— 前端不再自己数，避免两处口径漂移。
    stats['days'] = len(set(all_dates))

    langs = Counter(s['lang'] for s in out_songs)
    tags = Counter(t for s in out_songs for t in s.get('tags', []))
    artists = {}
    for s in out_songs:
        # 多歌手：每位歌手都记一次这首歌（同一次演出分别计入各自名下）。
        for name in (s.get('artists') or ['未知']):
            a = artists.setdefault(name, {'n': 0, 'perf': 0})
            a['n'] += 1
            a['perf'] += s['count']

    # --- recent performance days (for the home view) ---
    by_day = {}
    for name, ds in dates_map.items():
        for d in ds:
            by_day.setdefault(d, [])
            if name not in by_day[d]:
                by_day[d].append(name)
    recent = [{'date': d, 'songs': by_day[d]}
              for d in sorted(by_day, reverse=True)[:RECENT_DAYS]]

    # --- 久别重逢：隔了 ≥2 年没唱、最近又重新登台的曲目 ---
    # 口径（用户 2026-09-21 定义）：interval ≥ 2 年 且 复唱发生在「最近」。
    #  · 「2 年」按自然年算（_add_years），不按 730 天 —— 闰年会差一天，且口径说的是「年」；
    #  · 「最近」的锚点是**档案自身的最后一次演唱日**（all_dates 的 max），不是 now() ——
    #    builder.py 要求产物确定，同一份 data 必须构建出同一份 payload；
    #  · 从每首歌的日期序列**从后往前**找「最近一次复唱」，不能只看最后两首：
    #    复唱之后又唱过的歌（如「After 17」2026-06 复唱、其后还有场次）只看末尾会漏掉；
    #  · 找不到 2 年断档的歌（占了绝大多数）直接跳过，不进 payload。
    by_name = {s['name']: s for s in out_songs}
    return_list = []
    if all_dates:
        cutoff = (date.fromisoformat(max(all_dates))
                  - timedelta(days=RETURN_WINDOW_DAYS)).isoformat()
        for name, ds in dates_map.items():
            for i in range(len(ds) - 1, 0, -1):
                prev, back = date.fromisoformat(ds[i - 1]), date.fromisoformat(ds[i])
                if back >= _add_years(prev, RETURN_GAP_YEARS):
                    if ds[i] >= cutoff:
                        s = by_name.get(name, {})
                        months = _span_months(prev, back)
                        return_list.append({
                            'name': name,
                            'artist': s.get('artist', ''),
                            'count': s.get('count', 0),
                            'prev': ds[i - 1],
                            'back': ds[i],
                            'years': months // 12,
                            'months': months % 12,
                        })
                    break
        # 复唱日倒序；同日并列时把断档更久的排前面（「更久别」更值得看）
        return_list.sort(key=lambda r: (r['back'], r['years'] * 12 + r['months']),
                         reverse=True)

    # 「久别重逢之最」：所有符合口径的候选里，断档最久又被重新登台的那首。
    # 必须从**完整** return_list 里挑 —— 首页 list 被 RETURN_LIMIT 截断，
    # 最久的那首复唱日可能较早而被截掉（如《泡泡》2026-10 复唱、断档 4 年）。
    # 按实际天数比长短（比「整月数」精确）；并列时按歌名保证构建确定性。
    best = None
    if return_list:
        def _gap_days(r):
            return (date.fromisoformat(r['back']) - date.fromisoformat(r['prev'])).days
        best = dict(sorted(return_list, key=lambda r: (-_gap_days(r), r['name']))[0])
        best['gapDays'] = _gap_days(best)

    return {
        'stats': stats,
        'langs': [{'lang': k, 'count': v}
                  for k, v in langs.most_common()],
        'tags': [{'tag': k, 'count': v}
                 for k, v in tags.most_common()],
        'artists': [{'name': k, 'songs': v['n'], 'perf': v['perf']}
                    for k, v in sorted(artists.items(),
                                       key=lambda kv: (-kv[1]['n'], -kv[1]['perf']))],
        'songs': out_songs,
        'dates': dates_map,
        'recent': recent,
        'returns': {'gapYears': RETURN_GAP_YEARS,
                    'windowDays': RETURN_WINDOW_DAYS,
                    'best': best,
                    'list': return_list[:RETURN_LIMIT]},
    }
