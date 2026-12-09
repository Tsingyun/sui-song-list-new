# -*- coding: utf-8 -*-
"""歌曲封面补全第四源（QQ音乐）—— iTunes / 网易云都没命中时的华语兜底。

背景（AGENTS 规则 27 / 35）：
  · MusicBrainz：口径最严，华语流行/Vocaloid/动画曲常无独立发行 → 覆盖低；
  · iTunes：繁富但异体字（髮/發）与人名需双向归一（见 fetch_artwork_itunes.py）；
  · 网易云：全量搜索接口约 25 次后 405 限流，降级 suggest 只回 4 条；
  · **QQ音乐（本脚本）**：华语目录齐全，搜索接口稳定，`albummid` 可直接拼封面直链。
    典型补回场景：《发如雪》——iTunes 因「髮/發」异体字漏配、网易云被限流，
    QQ音乐第一条即周杰伦《十一月的萧邦》原版。

严格匹配口径同前三源：歌名归一相等、原唱匹配、专辑非 Live/伴奏/翻唱/精选。
产物同规格：800px 源图 → 640 正方形 WebP q82，
落 docs/assets/covers/<前两位>/<12位slug>.webp，键仍是「归一化歌名+原唱」哈希。

用法：
    py -3.10 scripts/fetch_artwork_qq.py --limit 10 --dry
    py -3.10 scripts/fetch_artwork_qq.py --force --db data/_artwork_qq_work.json
"""
import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_artwork import (  # noqa: E402
    ROOT, artist_match, load_artwork, save_artwork, song_key, slug,
)
from fetch_artwork_itunes import (  # noqa: E402
    ARTIST_ALIAS, BAD_ALBUM, BAD_VER, BRACKET, COMPILATION,
    TITLE_ALIAS, _artist_ok, _variants, clean_album, download, s2t, t2s,
)
from fetch_artwork_netease import (  # noqa: E402
    BAD_ALBUM_EXTRA, BAD_EXTRA, PREFER_ALBUM, _norm_eq, title_ok,
)

# 上面这行导入已把匹配所需符号带进模块作用域，pick() 直接复用。

API = 'https://c.y.qq.com/soso/fcgi-bin/client_search_cp'
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
           'Referer': 'https://y.qq.com/'}
SLEEP = 0.6


def fetch(term, limit=20):
    try:
        r = requests.get(API, params={'p': 1, 'n': limit, 'w': term,
                                      'format': 'json'}, headers=HEADERS, timeout=20)
        t = r.text.strip()
        if t.startswith('callback('):
            t = t[len('callback('):-1]
        j = json.loads(t)
        return ((j.get('data') or {}).get('song') or {}).get('list') or []
    except Exception:                                # noqa: BLE001
        return []


def pic_url(albummid):
    return 'https://y.qq.com/music/photo_new/T002R800x800M000%s.jpg' % (albummid or '')


def to_date(pubtime):
    try:
        ts = int(pubtime or 0)
        if ts > 4102444800:                          # 毫秒
            ts //= 1000
        if ts <= 0 or ts > 4102444800:
            return ''
        return datetime.fromtimestamp(ts, timezone.utc).strftime('%Y-%m-%d')
    except (OSError, ValueError, OverflowError):
        return ''


def pick(song, results):
    name, artist = song.get('name', ''), song.get('artist', '') or ''
    zh = song.get('lang') in ('中文', '粤语')
    ok = []
    for it in results:
        sname = it.get('songname') or ''
        if not title_ok(sname, name, zh):
            continue
        singers = it.get('singer') or []
        singer_names = [a.get('name') or '' for a in singers if isinstance(a, dict)]
        if not any(_artist_ok(artist, n, zh) for n in singer_names):
            continue
        album = it.get('albumname') or ''
        if not album or BAD_ALBUM.search(album) or BAD_EXTRA.search(album):
            continue
        if COMPILATION.search(album) or BAD_ALBUM_EXTRA.search(album):
            continue
        mid = it.get('albummid') or ''
        if not mid:
            continue
        ok.append((it, album, mid))
    if not ok:
        return None

    def key(row):
        it, album, _ = row
        prefer = 0 if album == PREFER_ALBUM.get(name) else 1
        same = 0 if _norm_eq(album, name, zh) else 1
        return (prefer, same, to_date(it.get('pubtime')))

    ok.sort(key=key)
    return ok[0]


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
        if not force and doc['songs'].get(k, {}).get('checked_qq') == time.strftime('%Y-%m-%d'):
            continue
        if only and only not in (s.get('name', '') + (s.get('artist') or '')):
            continue
        todo.append(s)
    if limit:
        todo = todo[:limit]
    print('待查 %d 首（已确认 %d 不重查）' % (len(todo), len(have)), flush=True)

    hit = 0
    for i, s in enumerate(todo, 1):
        name, artist = s.get('name', ''), s.get('artist', '') or ''
        zh = s.get('lang') in ('中文', '粤语')
        qn = s2t(name) if zh else name
        qa = ARTIST_ALIAS.get(artist, [artist])[0] if ARTIST_ALIAS.get(artist) else artist
        qa = s2t(qa) if zh else qa
        term = ('%s %s' % (qn, qa)).strip()
        try:
            r = requests.get('https://c.y.qq.com/soso/fcgi-bin/client_search_cp',
                             params={'p': 1, 'n': 20, 'w': term, 'format': 'json'},
                             headers={'User-Agent': 'Mozilla/5.0', 'Referer': 'https://y.qq.com/'},
                             timeout=20)
            res = ((json.loads(r.text.strip()).get('data') or {}).get('song') or {}).get('list') or []
        except Exception:                            # noqa: BLE001
            res = []
        best = pick(s, res)
        time.sleep(SLEEP)

        if not best:
            rec = doc['songs'].setdefault(song_key(name, artist), {})
            rec.setdefault('name', name)
            rec.setdefault('artist', artist)
            rec.setdefault('lang', s.get('lang') or '')
            rec.setdefault('key', song_key(name, artist))
            rec.setdefault('status', 'none')
            rec['checked_qq'] = time.strftime('%Y-%m-%d')
            if i % 20 == 0 and not dry:
                save_artwork(doc)
            if i % 10 == 0 or only:
                print('[%3d/%3d] miss %s — %s' % (i, len(todo), name[:26], artist[:18]), flush=True)
            continue

        it, album, mid = best
        url = pic_url(mid)
        if dry:
            hit += 1
            print('[%3d/%3d] HIT  %-24s %-16s -> %-28s %s' % (
                i, len(todo), name[:24], artist[:16], album[:28],
                to_date(it.get('pubtime')) or '未知'), flush=True)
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
            'source': 'qq', 'source_url': url,
            'album': clean_album(album),
            'album_artist': '/'.join(a.get('name') or '' for a in (it.get('singer') or []) if isinstance(a, dict)),
            'release_date': to_date(it.get('pubtime')),
            'song_id': it.get('songid'), 'album_mid': mid, 'market': 'CN',
            'release_group': '', 'file': 'assets/covers/%s/%s.webp' % (slugv[:2], slugv),
            'checked': time.strftime('%Y-%m-%d'),
            'checked_qq': time.strftime('%Y-%m-%d'),
            'license_note': '封面版权归原发行方所有，此处仅作歌曲识别用途；来源 QQ音乐',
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
    ap.add_argument('--db', default='')
    a = ap.parse_args()
    run(a.limit, a.only, a.dry, a.force, a.db)


if __name__ == '__main__':
    main()
