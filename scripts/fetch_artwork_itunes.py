# -*- coding: utf-8 -*-
"""歌曲封面补全（iTunes / Apple Music Search API）—— MusicBrainz 的第二源。

背景（见 AGENTS 规则 27 与 fetch_artwork.py）：
  `fetch_artwork.py` 走 MusicBrainz + Cover Art Archive，口径是「准确优先」：
  标题必须精确命中、且能找到同名发行才确认。跑完一轮后仍有 700+ 首没有原曲封面，
  其中大量是华语流行、Vocaloid 同人、动画角色歌 —— 这些在 MB 里常常没有独立发行，
  但在 Apple Music 目录里是齐全的。

本脚本做的事：
  · 只查 **尚未确认** 的歌（confirmed 一律不碰；review 允许用独立证据升级）；
  · 语言决定曲库地区：中文→TW、日语→JP、韩语→KR、英语→US，其余先 JP 再 TW；
  · 中文歌查询词与比较都先做简→繁转换（opencc），否则「林俊杰 / 林俊傑」永远对不上；
  · **严格核对三件事**才允许确认：歌名归一化后相等、原唱匹配、发行不是
    Live / Karaoke / Instrumental / Tribute / 钢琴版；
  · 同一首歌命中多张专辑时，**取发行日期最早的非精选辑** —— 那才是原专辑，
    精选辑封面不该冒充原专辑封面；
  · 产物与 fetch_artwork.py 完全同规格：640px、四周补 (16,18,23) 底、WebP q82，
    落 `docs/assets/covers/<前两位>/<12位slug>.webp`，键仍是「归一化歌名+原唱」哈希。

用法：
    py -3.10 scripts/fetch_artwork_itunes.py --limit 12 --dry   # 先看匹配质量，不写盘
    py -3.10 scripts/fetch_artwork_itunes.py --limit 12          # 小批写入
    py -3.10 scripts/fetch_artwork_itunes.py                     # 全量（可断点续跑）

依赖：requests + Pillow + opencc（系统 Python 3.10；构建脚本本身仍是无依赖 stdlib）。
"""
import argparse
import io
import json
import os
import re
import sys
import time

import requests
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_artwork import (  # noqa: E402
    ARTWORK_JSON, COVER_DIR, QUALITY, ROOT, THUMB, artist_match,
    load_artwork, norm_artist, norm_title, save_artwork, song_key, slug,
)

try:
    from opencc import OpenCC
    _CC = OpenCC('s2twp')
    _T2S = OpenCC('t2s')
except Exception:                                   # noqa: BLE001
    _CC = None
    _T2S = None

API = 'https://itunes.apple.com/search'
UA = 'SuiSongArchive/1.0 ( https://suijisui.uk )'
SLEEP = 1.2          # 实测 1.2s 足够（偶发 429 由 fetch() 退避处理）
BAD_ALBUM = re.compile(
    r'(karaoke|カラオケ|オルゴール|instrumental|インスト|tribute|best\s*hits?|piano|'
    r'remix|live\s*(at|version|album)?|ライブ|演唱会|演唱會|伴奏|鋼琴|钢琴)', re.I)
COMPILATION = re.compile(r'(精[选選]|best|greatest|collection|ベスト|オムニバス|全集|合[辑輯]|'
                         r'antology|anthology|hits|セレクション|オールタイム)', re.I)
# 括号里的「版本标记」：这些是重唱 / 现场 / 改编 / 伴奏版，封面不等于原曲封面。
# feat. 不算 —— 原曲本身就常带 feat.，那正是原版。
BAD_VER = re.compile(r'(live|duet|ver\.?\b|version|remaster|rerecord|re-record|acoustic|inst\b|'
                     r'instr|karaoke|off\s*vocal|remix|demo|edit|acapella|a\s*cappella|'
                     r'ライブ|弾き語り|歌ってみた|カバー|first\s*take)', re.I)
BRACKET = re.compile(r'[\(（\[【]([^\)）\]】]*)[\)）\]】]')

COUNTRY = {'中文': 'TW', '粤语': 'HK', '日语': 'JP', '韩语': 'KR', '英语': 'US'}
# 同一人的艺名 / 译名：iTunes 目录里只登记艺名，直接按中文名检索会漏。
ARTIST_ALIAS = {
    '曾轶可': ['Yico Tseng'],
    '黄绮珊': ['小霞'],
    '温岚': ['温嵐'],
    '汪峰': ['Wang Feng'],
}
TITLE_ALIAS = {
    '夏天的风': ['夏日の風'],
}
FEAT_TAIL = re.compile(r'\s*feat\.?.*$', re.I)


def s2t(s):
    return _CC.convert(s) if _CC and s else s


def t2s(s):
    return _T2S.convert(s) if _T2S and s else s


def _variants(s, zh, title=False):
    """简繁双向候选：s2twp 的词表不覆盖人名（林俊杰->林俊傑），必须 t2s 兜底。"""
    if not zh:
        return [norm_title(s) if title else s]
    vals = [s2t(s), t2s(s), s]
    if title:
        vals = [norm_title(v) for v in vals]
    return list(dict.fromkeys(v for v in vals if v))


def _artist_ok(want, got, zh):
    wants = _variants(want, zh) + [a for alias in ARTIST_ALIAS.get(want, []) for a in _variants(alias, zh)]
    return any(artist_match(w, [g]) for w in wants for g in _variants(got, zh))


def _match_title(s):
    """供比对用：去掉 feat. 后接的guest名（iTunes 常把 feat. 写进 trackName）。"""
    return norm_title(FEAT_TAIL.sub('', s or ''))


def fetch(term, country, entity='song', limit=25):
    """带退避重试的检索。iTunes 偶发 SSLEOF / 503，单次失败不该让整轮崩掉。"""
    for attempt in range(4):
        try:
            r = requests.get(API, params={'term': term, 'entity': entity, 'limit': limit,
                                          'country': country, 'media': 'music'}, timeout=25)
            if r.status_code == 200:
                try:
                    return r.json().get('results', []) or []
                except ValueError:
                    return []
            if r.status_code in (403, 429, 503):
                time.sleep(4 + attempt * 8)
                continue
            return []
        except Exception:                          # noqa: BLE001  SSL/超时/连接重置
            time.sleep(2 + attempt * 4)
    return []


def art_url(it, size=600):
    u = it.get('artworkUrl100') or ''
    if not u:
        return ''
    return u.replace('/100x100bb', '/%dx%dbb' % (size, size))


def download(url, name_slug):
    """下载 → 等比缩进 640 正方形（不裁切，四周补深色底）→ WebP。"""
    content = None
    for attempt in range(3):
        try:
            r = requests.get(url, timeout=30)
            if r.status_code == 200 and r.content:
                content = r.content
                break
        except Exception:                           # noqa: BLE001
            pass
        time.sleep(1.0 + attempt)
    if not content:
        return None, '下载失败'

    try:
        im = Image.open(io.BytesIO(content))
        im.load()
    except Exception as e:                          # noqa: BLE001
        return None, '解码失败: %s' % str(e)[:60]

    im = im.convert('RGB')
    w, h = im.size
    scale = min(THUMB / w, THUMB / h)
    new = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    canvas = Image.new('RGB', (THUMB, THUMB), (16, 18, 23))
    canvas.paste(new, ((THUMB - new.size[0]) // 2, (THUMB - new.size[1]) // 2))

    out = os.path.join(COVER_DIR, name_slug[:2], name_slug + '.webp')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    canvas.save(out, 'WEBP', quality=QUALITY, method=6)
    return out, None


def pick(song, results, country):
    """严格核对后返回最优那一条，否则 None。"""
    name = song.get('name', '')
    artist = song.get('artist', '') or ''
    zh = song.get('lang') in ('中文', '粤语')
    wants = set(_variants(name, zh, title=True))
    for alias in TITLE_ALIAS.get(name, []):
        wants |= set(_variants(alias, zh, title=True))

    ok = []
    for it in results:
        tn = it.get('trackName') or ''
        tn2 = s2t(tn) if zh else tn
        # 双向比对：iTunes 用「髮如雪」（头发义），s2twp 会把我们的「发如雪」转成
        # 「發如雪」（发出义），异体字对不上。用 t2s 把返回名也归一回简体再比。
        got_titles = (_variants(tn, zh) if zh else [tn])
        if not any(_match_title(v) in wants for v in got_titles):
            continue
        # 版本变体：括号里出现 live / duet / ver. / remix … 就不是原曲本体
        vers = BRACKET.findall(tn2)
        if any(BAD_VER.search(v) for v in vers):
            continue
        an = it.get('artistName') or ''
        if not _artist_ok(artist, an, zh):
            continue
        album = it.get('collectionName') or ''
        if BAD_ALBUM.search(album) or BAD_ALBUM.search(tn):
            continue
        # 合辑的破绽：collectionArtistName = 群星 / 别人的名字。
        # 原专辑这一项要么没有，要么就是本人。
        ca = it.get('collectionArtistName') or ''
        if ca and not _artist_ok(artist, ca, zh):
            continue
        if not art_url(it):
            continue
        ok.append(it)
    if not ok:
        return None

    # 精选辑 / 大合辑的封面不是这首歌的原专辑封面。曲目数是可用信号：
    # 原专辑一般 10–16 轨，精选辑动辄 25–40 轨。
    def compilation_like(it):
        album = it.get('collectionName') or ''
        if COMPILATION.search(album):
            return True
        return int(it.get('trackCount') or 0) > 18

    def key(it):
        # 取「最早发行的非精选发行」= 原专辑。
        # 不要优先单曲：数字再版的单曲（如 2018 年重发的 Single）日期更新、
        # 封面也不是原专辑，优先单曲反而会把原专辑挤掉。
        # 日期相同时靠 API 的相关度排序（sort 是稳定的）兜底。
        # 只取日期部分：同一张专辑的不同曲目 releaseDate 的时分秒带时区偏差
        # （08:00Z / 12:00Z），按完整字符串比会把「同日发行的原专辑」排到后面。
        return (
            1 if compilation_like(it) else 0,
            (it.get('releaseDate') or '9999')[:10],
        )

    ok.sort(key=key)
    if compilation_like(ok[0]):
        return None
    return ok[0]


def clean_album(a):
    """`Lemon - Single` → `Lemon`；展示与记录都用干净名字。"""
    a = re.sub(r'\s*-\s*(Single|EP)$', '', a or '', flags=re.I)
    return a.strip()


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
        rec = doc['songs'].get(k) or {}
        if not force and rec.get('checked_itunes') == time.strftime('%Y-%m-%d'):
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
        lang = s.get('lang') or ''
        zh = lang in ('中文', '粤语')
        q_name = s2t(name) if zh else name
        q_artist = s2t(artist) if zh else artist
        countries = [COUNTRY.get(lang, 'JP')]
        if countries[0] != 'TW':
            countries.append('TW')

        best, used = None, ''
        for c in countries:
            q_alias = ARTIST_ALIAS.get(artist, [])[0] if ARTIST_ALIAS.get(artist) else q_artist
            term = ('%s %s' % (q_name, q_alias)).strip()
            res = fetch(term, c)
            time.sleep(SLEEP)
            best = pick(s, res, c)
            if best:
                used = c
                break
            if not res:                              # 该地区完全没有结果，换下一个
                continue
            # 有结果但没有精确匹配 → 也只再试一个地区，避免无限放宽
        if not best:
            rec = doc['songs'].setdefault(song_key(name, artist), {})
            rec.setdefault('name', name)
            rec.setdefault('artist', artist)
            rec.setdefault('lang', lang)
            rec.setdefault('key', song_key(name, artist))
            rec.setdefault('status', 'none')
            rec['checked_itunes'] = time.strftime('%Y-%m-%d')
            if i % 20 == 0 and not dry:
                save_artwork(doc)
            print('[%3d/%3d] miss %s — %s' % (i, len(todo), name[:26], artist[:18]), flush=True)
            continue

        album = clean_album(best.get('collectionName') or '')
        if dry:
            hit += 1
            print('[%3d/%3d] HIT  %-26s %-16s -> %-34s %s' % (
                i, len(todo), name[:26], artist[:16], album[:34], (best.get('releaseDate') or '')[:10]),
                flush=True)
            continue

        slugv = slug(name, artist)
        path, err = download(art_url(best), slugv)
        if not path:
            print('[%3d/%3d] IMG-ERR %s %s' % (i, len(todo), name[:24], err), flush=True)
            continue

        rec = {
            'name': name, 'artist': artist, 'lang': lang,
            'key': song_key(name, artist),
            'status': 'confirmed', 'confirmed': True,
            'source': 'itunes', 'source_url': art_url(best),
            'album': album, 'album_artist': best.get('artistName') or '',
            'release_date': (best.get('releaseDate') or '')[:10],
            'collection_id': best.get('collectionId'),
            'market': used,
            'release_group': '', 'file': 'assets/covers/%s/%s.webp' % (slugv[:2], slugv),
            'checked': time.strftime('%Y-%m-%d'),
            'checked_itunes': time.strftime('%Y-%m-%d'),
            'license_note': '封面版权归原发行方所有，此处仅作歌曲识别用途；来源 Apple Music / iTunes',
            'candidates': [],
        }
        # review → confirmed：保留 MusicBrainz 当时的候选，便于回溯
        old = doc['songs'].get(rec['key']) or {}
        if old.get('candidates'):
            rec['mb_candidates'] = old['candidates'][:3]
        doc['songs'][rec['key']] = rec
        hit += 1
        print('[%3d/%3d] HIT  %-26s %-16s -> %-34s %s' % (
            i, len(todo), name[:26], artist[:16], album[:34], rec['release_date']), flush=True)

        if i % 10 == 0:
            save_artwork(doc)
        time.sleep(0.3)

    if not dry:
        save_artwork(doc)
    print('\n本次命中 %d / %d（%.0f%%）' % (hit, len(todo), 100.0 * hit / max(1, len(todo))), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--only', default='')
    ap.add_argument('--dry', action='store_true', help='只打印匹配结果，不下载不写盘')
    ap.add_argument('--force', action='store_true', help='今天已查过的也重查')
    ap.add_argument('--db', default='', help='写独立封面库副本（并行跑避免互相覆盖）')
    a = ap.parse_args()
    run(a.limit, a.only, a.dry, a.force, a.db)


if __name__ == '__main__':
    main()
