"""Validate and plan a complete performance batch in memory."""
import datetime
import json
import re
from pathlib import Path

from add_songs import add_or_update, find_song
from sitegen.datalayer import norm_tilde


def parse_date(value):
    text = (value or '').strip()
    match = re.fullmatch(r'(\d{4})年(\d{1,2})月(\d{1,2})日', text)
    if not match:
        match = re.fullmatch(r'(\d{4})-(\d{1,2})-(\d{1,2})', text) or re.fullmatch(
            r'(\d{4})/(\d{1,2})/(\d{1,2})', text)
    if not match:
        return None
    try:
        d = datetime.date(*map(int, match.groups()))
    except ValueError:
        return None
    return d.isoformat() if d.year >= 2022 else None


def parse_tsv(text):
    rows, day = [], None
    for line, raw in enumerate(text.lstrip('\ufeff').splitlines(), 1):
        if not raw.strip() or raw.lstrip().startswith('#'):
            continue
        parts = [s.strip() for s in raw.split('\t')]
        candidate = parse_date(parts[0])
        if candidate:
            day, parts = candidate, parts[1:]
        elif not parts[0]:
            parts = parts[1:]
        elif re.match(r'^\d{4}\s*[年/.-]\s*\d|^20\d{6}$', parts[0]):
            raise ValueError(f'第 {line} 行日期无效')
        if not day or not parts or not parts[0] or len(parts) > 2:
            raise ValueError(f'第 {line} 行日期、歌名或列数有误')
        rows.append((day, parts[0], (parts[1] if len(parts)>1 else '') or None))
    return rows


def days(entry):
    return {day for token in re.split('[,，]', entry.get('date_list') or '')
            if (day := parse_date(token))}


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def plan(root, rows, source=None, repeats=None, metadata=None):
    if not rows:
        raise ValueError('没有可处理的歌曲行')
    repeats = repeats or {}
    if any(not 1 <= i <= len(rows) or not reason.strip() for i, reason in repeats.items()):
        raise ValueError('重唱需指定有效行号及凭据')
    if repeats and not source:
        raise ValueError('重唱需要固定的 --source 和 --repeat 行号=凭据')
    if source is not None and not source.strip():
        raise ValueError('来源批号不能为空')
    data = Path(root) / 'data'
    catalog = read(data/'song_data.json')
    complete = read(data/'sui_song_list_complete.json')
    requests = read(data/'request_stats.json')
    log = read(data/'submission_log.json') if (data/'submission_log.json').exists() else {}
    names = catalog['songs']
    by_name = {}
    for rec in complete:
        by_name.setdefault(rec['song_name'], []).append(rec)
    normalized = []
    for i, (day, raw, audience) in enumerate(rows, 1):
        name = raw.strip()
        if not name or not parse_date(day):
            raise ValueError(f'第 {i} 行日期或歌名无效')
        existing = find_song(names, name)
        canonical = existing['name'] if existing else name
        if not existing and any(norm_tilde(n).casefold() == norm_tilde(name).casefold() for n in by_name):
            raise ValueError(f'第 {i} 行《{name}》仅在旧日期表出现，需核对原名')
        record = {'date':parse_date(day), 'song':canonical, 'audience':audience or None}
        if i in repeats:
            record['repeat'] = repeats[i].strip()
        if metadata and i in metadata:
            record['artist'], record['lang'] = metadata[i]
        normalized.append(record)
    first = normalized[0]
    key = ('来源/' + source.strip() if source else
           '单曲/' + first['date'] + '/' + first['song'] if len(rows) == 1 else
           '日录/' + first['date'])
    old = log.get(key)
    if old is not None:
        for i in range(max(len(old),len(normalized))):
            if old[i:i+1] != normalized[i:i+1]:
                raise ValueError(f'{key} 第 {i+1} 行与已录内容不同，需修订原记录，整批未写入')
        print(f'[重放] {key} 共 {len(rows)} 行，零新增')
        return {}
    req = requests['raw_data']
    live = set(requests['live_dates'])
    added = asked = 0
    seen = set()
    proofs = {(r['song'],r['date'],r['repeat']) for batch in log.values() for r in batch if 'repeat' in r}
    for i, row in enumerate(normalized, 1):
        name, date, who = row['song'], row['date'], row['audience']
        current = find_song(names, name)
        if current and current['name'] != name:
            raise ValueError(f'第 {i} 行《{name}》与同批另一写法重复，请统一原名')
        entries = by_name.get(name, [])
        known = any(date in days(e) for e in entries)
        same = [r for r in req if r['date']==date and r['song']==name]
        if 'repeat' in row:
            proof = (name,date,row['repeat'])
            if not known or proof in proofs:
                raise ValueError(f'第 {i} 行重唱缺少首次记录或凭据已使用')
            proofs.add(proof)
        elif (date,name) in seen:
            raise ValueError(f'第 {i} 行同日同歌重复，确认重唱后请提供 --repeat {i}=凭据')
        elif known:
            if (same and not any(r['audience']==who for r in same)) or (who and not same):
                raise ValueError(f'第 {i} 行《{name}》已有当天演唱，点歌信息不同，需复核')
            print(f'[{i}] {date} {name} 当日已有，跳过')
            seen.add((date,name))
            continue
        elif same:
            raise ValueError(f'第 {i} 行已有请求但缺少演唱日，需核实旧记录')
        seen.add((date,name))
        action, song = add_or_update(catalog, name, date, row.get('artist'), row.get('lang'))
        if not known:
            if not entries:
                entry = {'song_name':name,'date_list':''}
                complete.append(entry)
                by_name[name] = [entry]
            else:
                entry = entries[0]
            d = datetime.date.fromisoformat(date)
            old_dates = entry.get('date_list') or ''
            entry['date_list'] = (old_dates + '，' if old_dates else '') + f'{d.year}/{d.month}/{d.day}'
        if who and not any(r['audience']==who for r in same):
            req.append({'date':date,'song':name,'audience':who})
            asked += 1
        live.add(date)
        added += 1
        tag = '已证重唱' if known else ('首录' if action=='added' else '新增')
        print(f"[{i}] {date} {name} {tag} → {song['count']} 次")
    print(f'[{key}] 演唱 +{added}，点歌 +{asked}')
    if not added:
        return {}
    requests['live_dates'] = sorted(live)
    log[key] = normalized
    ids = read(data/'song_ids.json')
    registered = {r['name'] for r in ids.values()}
    for song in names:
        if song['name'] not in registered:
            if any(song['name'] in r.get('old',[]) for r in ids.values()):
                raise ValueError('旧名已保留，请核查曲目身份')
            ids[f'S{len(ids)+1:06d}'] = {'name':song['name']}
    return {'song_data.json':catalog,'song_ids.json':ids,'sui_song_list_complete.json':complete,
            'request_stats.json':requests,'submission_log.json':log}
