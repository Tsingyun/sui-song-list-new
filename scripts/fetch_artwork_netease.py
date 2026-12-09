# -*- coding: utf-8 -*-
"""歌曲封面补全第三源（网易云音乐）—— iTunes / MusicBrainz 都没命中时的兜底。

设计原则同 AGENTS 规则 27：**准确性优先于覆盖率**。严格核对歌名、原唱、专辑，
只把「同名原曲 + 原唱登记在册 + 非 Live/伴奏/翻唱/精选」的结果确认为封面。

产物与另两个源完全同规格：600px → 640 正方形 WebP q82，
落 docs/assets/covers/<前两位>/<12位slug>.webp，键仍是「归一化歌名+原唱」哈希。

用法：
    py -3.10 scripts/fetch_artwork_netease.py --limit 10 --dry
    py -3.10 scripts/fetch_artwork_netease.py
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import sys
import time
from datetime import datetime, timezone

import requests
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_artwork import (  # noqa: E402
    ARTWORK_JSON, ROOT, THUMB, artist_match, load_artwork, save_artwork, song_key, slug,
)
from fetch_artwork_itunes import (  # noqa: E402
    ARTIST_ALIAS, BAD_ALBUM, BAD_VER, BRACKET, COMPILATION, QUALITY,
    TITLE_ALIAS, _artist_ok, _variants, clean_album, download, s2t, t2s,
)

API = 'https://music.163.com/api/search/get/web'
SUGGEST = 'https://music.163.com/api/search/suggest/web'
_FULL_BLOCKED = [False]   # 全量搜索一旦 405，本轮直接走 suggest，省掉无谓重试
HEADERS = {'User-Agent': 'Mozilla/5.0', 'Referer': 'https://music.163.com/',
           'Cookie': 'appver=2.0.2'}
MAGIC = b'3go8&$8*3*3h0k(2)2'
SLEEP = 0.7
BAD_EXTRA = re.compile(r'(翻自|cover\s*by|翻唱|伴奏|純音樂|纯音乐|現場|现场)', re.I)
BAD_ALBUM_EXTRA = re.compile(
    r'(车载|金唱盘|金唱片|慢摇|舞曲|合[集輯]|群星|various|tour|encore|human bloom|'
    r'演唱会|演唱會|串烧|串燒|dj\s*版|第\d+期|大学生|大學生|好聲音|好声音|'
    r'快乐女声|快樂女聲|聲生不息|声生不息|天赐的声音|天賜的聲音|蒙面唱将|蒙面唱將|'
    r'跨界歌王|经典咏流传|經典詠流傳|我是歌手|歌手\s*\d|明日之子|乐队的夏天|樂隊的夏天)', re.I)
PREFER_ALBUM = {
    'サリシノハラ': '僕は初音ミクとキスをした',
    'なんでもないや': '君の名は。',
}


def enc_id(pid):
    """网易云图片直链的 picId 加密（客户端同一算法）。"""
    b = bytearray(str(pid), 'utf-8')
    b = bytearray(x ^ MAGIC[i % len(MAGIC)] for i, x in enumerate(b))
    return base64.b64encode(hashlib.md5(b).digest()).replace(b'/', b'_').replace(b'+', b'-').decode()


def pic_url(pid, size=600):
    return 'https://p3.music.126.net/%s/%s.jpg?param=%dy%d' % (enc_id(pid), pid, size, size)


def fetch(term, title='', limit=20):
    if not _FULL_BLOCKED[0]:
        for attempt in range(2):
            try:
                r = requests.post(API, data={'s': term, 'type': 1, 'offset': 0,
                                             'limit': limit, 'total': 'true'},
                                  headers=HEADERS, timeout=25)
                j = r.json()
                if j.get('code') == 405:
                    _FULL_BLOCKED[0] = True
                    break
                if r.status_code == 200:
                    out = (j.get('result') or {}).get('songs') or []
                    if out:
                        return out
                    break
            except Exception:                       # noqa: BLE001
                pass
            time.sleep(1.0 + attempt * 2)
    # suggest 结果少（4 条）但不触发 405：先用歌名，再用「歌名 + 原唱」
    for q in dict.fromkeys([title, term]):
        if not q:
            continue
        try:
            r = requests.post(SUGGEST, data={'s': q}, headers=HEADERS, timeout=20)
            if r.status_code == 200:
                out = (r.json().get('result') or {}).get('songs') or []
                if out:
                    return out
        except Exception:                           # noqa: BLE001
            pass
    return []


def title_ok(name, song_name, zh):
    """归一化后歌名相等；括号里的 Live/翻唱/版本标记直接排除。"""
    for v in BRACKET.findall(name or ''):
        if BAD_VER.search(v) or BAD_EXTRA.search(v):
            return False
    if BAD_EXTRA.search(name or ''):
        return False
    if re.search(r'(encore|tour|live|吉他|钢琴|鋼琴|acoustic)', name or '', re.I):
        return False
    got = set(_variants(name, zh, title=True))
    want = set(_variants(song_name, zh, title=True))
    for alias in TITLE_ALIAS.get(song_name, []):
        want |= set(_variants(alias, zh, title=True))
    return bool(got & want)


def artist_ok(want, artists, zh):
    names = [a.get('name') or '' for a in (artists or [])]
    if not any(_artist_ok(want, n, zh) for n in names):
        return False
    alias = ARTIST_ALIAS.get(want, [])
    return True


def pick(song, results):
    name, artist = song.get('name', ''), song.get('artist', '') or ''
    zh = song.get('lang') in ('中文', '粤语')
    ok = []
    for it in results:
        if not title_ok(it.get('name') or '', name, zh):
            continue
        if not artist_ok(artist, it.get('artists'), zh):
            continue
        al = it.get('album') or {}
        album = al.get('name') or ''
        if not album or BAD_ALBUM.search(album) or BAD_EXTRA.search(album):
            continue
        if COMPILATION.search(album) or BAD_ALBUM_EXTRA.search(album):
            continue
        if int((it.get('album') or {}).get('size') or 0) > 30:
            continue
        pid = al.get('picId') or 0
        if not pid:
            continue
        ok.append((it, album, pid))

    if not ok:
        return None

    def key(row):
        it, album, _ = row
        # 已人工核实过的原专辑 > 同名专辑/单曲 > 发行时间最早的那张
        prefer = 0 if album == PREFER_ALBUM.get(name) else 1
        same = 0 if _norm_eq(album, name, zh) else 1
        ts = (it.get('album') or {}).get('publishTime') or 0
        return (prefer, same, ts, it.get('id') or 0)

    ok.sort(key=key)
    return ok[0]


def to_date(ms):
    try:
        ts = int(ms or 0) / 1000
        if ts <= 0 or ts > 4102444800:      # 1970-01-01 ~ 2100-01-01
            return ''
        return datetime.fromtimestamp(ts, timezone.utc).strftime('%Y-%m-%d')
    except (OSError, ValueError, OverflowError):
        return ''


def _norm_eq(a, b, zh):
    sa = set(_variants(a, zh, title=True))
    sb = set(_variants(b, zh, title=True))
    return bool(sa & sb)


def run(limit=0, only='', dry=False, force=False, db=''):
    if db:
        import fetch_artwork
        fetch_artwork.ARTWORK_JSON = db
    doc = load_artwork()
    songs_doc = json.load(open(os.path.join(ROOT, 'data', 'song_data.json'), encoding='utf-8'))
    songs = songs_doc if isinstance(songs_doc, list) else songs_doc.get('songs', [])
    have = {v.get('key') for v in doc['songs'].values() if v.get('status') == 'confirmed'}

    todo = []
    for s in songs:
        k = song_key(s.get('name', ''), s.get('artist', ''))
        if k in have:
            continue
        if not force and doc['songs'].get(k, {}).get('checked_netease') == time.strftime('%Y-%m-%d'):
            continue
        if only and only not in (s.get('name', '') + (s.get('artist') or '')):
            continue
        todo.append(s)
    if limit:
        todo = todo[:limit]
    print('待查 %d 首（已确认 %d 首不重查）' % (len(todo), len(have)), flush=True)

    hit = 0
    for i, s in enumerate(todo, 1):
        name, artist = s.get('name', ''), s.get('artist', '') or ''
        zh = s.get('lang') in ('中文', '粤语')
        qn = s2t(name) if zh else name
        qa = ARTIST_ALIAS.get(artist, [artist])[0] if ARTIST_ALIAS.get(artist) else artist
        qa = s2t(qa) if zh else qa
        term = ('%s %s' % (qn, qa)).strip()
        res = fetch(term, title=name)
        best = pick(s, res)
        time.sleep(SLEEP)

        if not best:
            rec = doc['songs'].setdefault(song_key(name, artist), {})
            rec.setdefault('name', name)
            rec.setdefault('artist', artist)
            rec.setdefault('lang', s.get('lang') or '')
            rec.setdefault('key', song_key(name, artist))
            rec.setdefault('status', 'none')
            rec['checked_netease'] = time.strftime('%Y-%m-%d')
            if i % 20 == 0 and not dry:
                save_artwork(doc)
            if i % 10 == 0 or only:
                print('[%3d/%3d] miss %s — %s' % (i, len(todo), name[:26], artist[:18]), flush=True)
            continue

        it, album, pid = best
        url = pic_url(pid)
        if dry:
            hit += 1
            print('[%3d/%3d] HIT  %-24s %-16s -> %-28s %s' % (
                i, len(todo), name[:24], artist[:16], album[:28],
                to_date((it.get('album') or {}).get('publishTime', 0)) or '未知'), flush=True)
            continue

        slugv = slug(name, artist)
        path, err = download(url, slugv)
        if not path:
            print('[%3d/%3d] IMG-ERR %s %s' % (i, len(todo), name[:24], err), flush=True)
            continue
        rec = {
            'name': name, 'artist': artist, 'lang': s.get('lang') or '',
            'key': song_key(name, artist),
            'status': 'confirmed', 'confirmed': True,
            'source': 'netease', 'source_url': url,
            'album': clean_album(album), 'album_artist': '/'.join(
                a.get('name') or '' for a in it.get('artists') or []),
            'release_date': to_date((it.get('album') or {}).get('publishTime', 0)),
            'song_id': it.get('id'), 'pic_id': pid, 'market': 'CN',
            'release_group': '', 'file': 'assets/covers/%s/%s.webp' % (slugv[:2], slugv),
            'checked': time.strftime('%Y-%m-%d'),
            'checked_netease': time.strftime('%Y-%m-%d'),
            'license_note': '封面版权归原发行方所有，此处仅作歌曲识别用途；来源 网易云音乐',
            'candidates': [],
        }
        old = doc['songs'].get(rec['key']) or {}
        if old.get('candidates'):
            rec['mb_candidates'] = old['candidates'][:3]
        doc['songs'][rec['key']] = rec
        hit += 1
        print('[%3d/%3d] HIT  %-24s %-16s -> %-28s %s' % (
            i, len(todo), name[:24], artist[:16], album[:28], rec['release_date']), flush=True)
        if i % 10 == 0:
            save_artwork(doc)
    if not dry:
        save_artwork(doc)
    print('\n本次命中 %d / %d（%.0f%%）' % (hit, len(todo), 100.0 * hit / max(1, len(todo))), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--only', default='')
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--db', default='', help='写独立封面库副本（并行跑避免互相覆盖）')
    a = ap.parse_args()
    run(a.limit, a.only, a.dry, a.force, a.db)


if __name__ == '__main__':
    main()
