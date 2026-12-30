"""Optional annotations. Never add songs, days, counts or playable clips."""
import json
from datetime import date
from pathlib import Path
from .datalayer import DATA_DIR


def seconds(value, parts):
    fields = value.split(':')
    if len(fields) != parts or any(len(v)!=2 or not v.isascii() or not v.isdecimal() for v in fields):
        raise ValueError(value)
    h, m, s = map(int, fields if parts == 3 else fields + ['00'])
    if h >= 24 or m >= 60 or s >= 60:
        raise ValueError(value)
    return 3600*h + 60*m + s


def annotations(catalog, notes=None):
    if notes is None:
        notes = json.loads((Path(DATA_DIR)/'session_notes.json').read_text('utf8'))
    names = {s['sid']:s['name'] for s in catalog['songs']}
    for day, sessions in notes.items():
        if date.fromisoformat(day).isoformat() != day or not sessions:
            raise ValueError(day)
        last = 0
        for session in sessions:
            start = seconds(session['start'],2)
            end = seconds(session['end'],2)
            if end < start:
                end += 86400
            if start < last or start == end:
                raise ValueError(f'场次时间冲突 {day}')
            last = end
            previous = -1
            for item in session['tracks']:
                name = item['name']
                if (names.get(item['sid']) != name or day not in catalog['dates'].get(name,[])
                        or not item['segments']):
                    raise ValueError(f'请核对 {day} {name} 的歌曲编号、日期和时间点')
                for left,right in item['segments']:
                    a,b = seconds(left,3),seconds(right,3)
                    # Wall clock labels only have minute precision.
                    if not previous <= a < b <= end-start+59:
                        raise ValueError(f'片段重叠或超出场次 {day} {name}')
                    previous = b
    return notes
