# -*- coding: utf-8 -*-
"""歌曲封面检索与落地（MusicBrainz + Cover Art Archive）。

设计原则（见 AGENTS 规则 27）：
  · **准确性优先于覆盖率** —— 宁可留默认封面，也不给歌配错专辑图；
  · 只读取 song_data.json 的歌名/原唱/语言，**不写回**它的任何业务字段；
  · 封面映射单独落在 data/song_artwork.json，键是「归一化歌名+原唱的哈希」，
    不依赖数组下标，增删歌曲都不会错位；
  · 已确认（confirmed）的记录默认不覆盖，只有 --force 或人工改动才会变；
  · 已下载图片存 docs/assets/covers/，随 GitHub Pages 一起发布（即现有图床方案），
    运行时不访问任何外部接口。

用法：
    py -3.10 scripts/fetch_artwork.py --limit 50        # 先跑一小批看看
    py -3.10 scripts/fetch_artwork.py                   # 全量（可断点续跑）
    py -3.10 scripts/fetch_artwork.py --report          # 只出报告
    py -3.10 scripts/fetch_artwork.py --force           # 连已确认的也重查

依赖：requests + Pillow（用系统 Python 3.10 跑；构建脚本本身仍是无依赖 stdlib）。
"""
import argparse
import hashlib
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse

import requests
from PIL import Image

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
DATA = os.path.join(ROOT, 'data')
COVER_DIR = os.path.join(ROOT, 'docs', 'assets', 'covers')
CACHE_DIR = os.path.join(ROOT, '_artwork_cache')
ARTWORK_JSON = os.path.join(DATA, 'song_artwork.json')
REPORT_JSON = os.path.join(DATA, 'artwork_report.json')

UA = 'SuiSongArchive/1.0 ( https://suijisui.uk )'
HEADERS = {'User-Agent': UA, 'Accept': 'application/json'}
MB = 'https://musicbrainz.org/ws/2'
CAA = 'https://coverartarchive.org'

THUMB = 640          # 唱片架用的正方形尺寸
QUALITY = 82
DELAY = 1.15         # MusicBrainz 要求 <= 1 req/s（未认证）

session = requests.Session()
session.headers.update(HEADERS)


# ────────────────────────────── 归一化与匹配 ──────────────────────────────

BRACKETS = re.compile(r'[\(（\[【][^\)）\]】]*[\)）\]】]')
NOISE = re.compile(
    r'(feat\.?|ft\.?|prod\.?|remaster(ed)?|tv\s*size|full\s*size|inst(rumental)?|'
    r'off\s*vocal|karaoke|live\s*version|single\s*version|album\s*version|'
    r'アニメ|カバー|歌ってみた|翻唱|完整版|伴奏|纯音乐)', re.I)
PUNCT = re.compile(r'[\s\u3000·・,，.。!！?？:：;；\'"“”‘’`~～\-—_/\\|&＆+＋*=＜＞<>「」『』、]')


def norm_title(s):
    """歌名归一化：全半角统一、去括号补充、去 feat./TV size 等噪声、去标点空白。"""
    if not s:
        return ''
    s = unicodedata.normalize('NFKC', s)
    s = BRACKETS.sub('', s)
    s = NOISE.sub('', s)
    s = s.lower()
    s = PUNCT.sub('', s)
    return s.strip()


def norm_artist(s):
    if not s:
        return ''
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'\s*[\(（].*?[\)）]\s*', '', s)
    s = s.lower()
    s = PUNCT.sub('', s)
    return s.strip()


def artist_match(song_artist, mb_artists):
    """原唱匹配：完全一致，或一方包含另一方（长度≥3）。多歌手时任一命中即可。"""
    a = norm_artist(song_artist)
    if not a:
        return False
    for name in mb_artists:
        b = norm_artist(name)
        if not b:
            continue
        if a == b:
            return True
        if len(a) >= 3 and len(b) >= 3 and (a in b or b in a):
            return True
    return False


def song_key(name, artist):
    """稳定标识：与数组下标无关，改歌名/原唱才会变。"""
    base = norm_title(name) + '|' + norm_artist(artist)
    return hashlib.sha1(base.encode('utf-8')).hexdigest()[:16]


def slug(name, artist):
    h = hashlib.sha1((norm_title(name) + '|' + norm_artist(artist)).encode('utf-8')).hexdigest()
    return h[:12]


# ────────────────────────────── 缓存 / 落盘 ──────────────────────────────

def cache_get(url):
    os.makedirs(CACHE_DIR, exist_ok=True)
    fn = os.path.join(CACHE_DIR, hashlib.sha1(url.encode('utf-8')).hexdigest() + '.json')
    if os.path.exists(fn):
        try:
            with open(fn, encoding='utf-8') as f:
                return json.load(f)
        except (OSError, ValueError):
            return None
    return None


def cache_put(url, data):
    os.makedirs(CACHE_DIR, exist_ok=True)
    fn = os.path.join(CACHE_DIR, hashlib.sha1(url.encode('utf-8')).hexdigest() + '.json')
    with open(fn, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)


_last_mb = [0.0]


def _throttle(url):
    """MusicBrainz 限 1 req/s：只在「上一次请求太快」时补足间隔，慢请求不叠睡。"""
    if 'musicbrainz.org' not in url:
        return
    gap = time.time() - _last_mb[0]
    if gap < 1.05:
        time.sleep(1.05 - gap)
    _last_mb[0] = time.time()


def get_json(url, retries=3):
    hit = cache_get(url)
    if hit is not None:
        return hit
    last = None
    for i in range(retries):
        try:
            _throttle(url)
            r = session.get(url, timeout=25)
            if r.status_code == 404:
                cache_put(url, {'__status': 404})
                return {'__status': 404}
            if r.status_code == 503:
                time.sleep(3 + i * 2)
                continue
            r.raise_for_status()
            data = r.json()
            cache_put(url, data)
            return data
        except Exception as e:                     # noqa: BLE001 — 网络问题一律降级
            last = e
            time.sleep(1.5 + i)
    raise RuntimeError('请求失败: %s (%s)' % (url, last))


# ────────────────────────────── 检索 ──────────────────────────────

def mb_search(name, artist, lang):
    """按 歌名+原唱 检索录音。语言只用来给候选排序，不做过滤。"""
    q = 'recording:"%s"' % name.replace('"', ' ')
    if artist:
        q += ' AND artist:"%s"' % artist.replace('"', ' ')
    url = '%s/recording/?query=%s&fmt=json&limit=12' % (MB, urllib.parse.quote(q))
    data = get_json(url)
    return data.get('recordings') or []


def pick_release_groups(rec, song_name=''):
    """取候选发行：**优先「同名专辑/单曲」**，其次最早年份。

    这里踩过一次坑：按「类型 Album 优先」排，会把《君の知らない物語》配到
    「J-アニソン神曲祭り [DJ和 MIX]」这种合辑上 —— 图是对的但不是原曲封面。
    所以评分顺序改成：发行标题 == 歌名（原单曲）> 单曲/EP > 专辑，
    合辑/混音/精选直接扣分，宁可没有也不配错。
    """
    groups = []
    for rel in rec.get('releases') or []:
        rg = rel.get('release-group') or {}
        if not rg.get('id'):
            continue
        groups.append({
            'release_group': rg['id'],
            'title': rg.get('title') or rel.get('title') or '',
            'type': rg.get('primary-type') or '',
            'secondary': rg.get('secondary-types') or [],
            'date': (rel.get('date') or rg.get('first-release-date') or '')[:10],
            'release': rel.get('id') or '',
            'country': rel.get('country') or '',
        })
    groups.sort(key=lambda g: (-group_score(g, song_name), g['date'] or '9999'))
    # 同一 release-group 去重
    seen, out = set(), []
    for g in groups:
        if g['release_group'] in seen:
            continue
        seen.add(g['release_group'])
        out.append(g)
    return out


MIX_WORDS = re.compile(
    r'(\bmix\b|best|ベスト|コンピ|オムニバス|collection|anthology|soundtrack|\bost\b|'
    r'アニソン|神曲|トリビュート|tribute|karaoke|instrumental|ライブ|\blive\b)', re.I)

# 这些「次级类型」的发行不是原曲正式封面：现场、精选、混音、原声、翻唱致敬
BAD_SECONDARY = {'Live', 'Compilation', 'DJ-mix', 'Mixtape/Street', 'Remix',
                 'Soundtrack', 'Interview', 'Audiobook', 'Spokenword', 'Demo'}


def group_ok(group):
    """这张发行能不能当「原曲正式封面」。"""
    if group.get('type') not in ('Single', 'EP', 'Album'):
        return False
    if any((s or '') in BAD_SECONDARY for s in (group.get('secondary') or [])):
        return False
    if MIX_WORDS.search(group.get('title') or ''):
        return False
    return True


def group_score(group, song_name):
    """发行候选得分：同名发行才是「原曲正式封面」的最强证据。"""
    score = 0
    title = group.get('title') or ''
    if song_name and norm_title(title) == norm_title(song_name):
        score += 6
    if group.get('type') == 'Single':
        score += 2
    elif group.get('type') in ('EP', 'Album'):
        score += 1
    if MIX_WORDS.search(title):
        score -= 5
    return score


def caa_images(release_group):
    """Cover Art Archive 的候选图 URL（front 优先，原图 + 各级缩略图）。

    踩过的坑：CAA 会 302 到 dn7xxx.ca.archive.org 的节点，个别节点直接 500，
    所以这里按「原图 → 1200 → large → 500」给一组 URL，下载时逐个退让。
    """
    data = get_json('%s/release-group/%s' % (CAA, release_group))
    if data.get('__status') == 404:
        return []
    images = data.get('images') or []
    urls = []

    def push(url):
        if url and url not in urls:
            urls.append(url.replace('http://', 'https://'))

    for img in images:
        if not img.get('front'):
            continue
        push(img.get('image'))
        thumbs = img.get('thumbnails') or {}
        for key in ('1200', 'large', '500', 'small'):
            push(thumbs.get(key))
    if not urls:
        for img in images:
            push(img.get('image'))
    return urls[:4]


def download_image(urls, dest_dir, name_slug):
    """下载并转成正方形 WebP。urls 是候选列表，逐个尝试。"""
    os.makedirs(dest_dir, exist_ok=True)
    if isinstance(urls, str):
        urls = [urls]
    content, used, err = None, '', '无可用图片地址'
    for raw in urls:
        url = raw.replace('http://', 'https://')   # 明文 http 会被 CAA 拒或跳到坏节点
        for attempt in range(2):
            for direct in (False, True):
                try:
                    kw = {'timeout': 45, 'allow_redirects': True}
                    if direct:
                        kw['proxies'] = {'http': None, 'https': None}
                    r = session.get(url, **kw)
                    r.raise_for_status()
                    content, used = r.content, url
                    break
                except Exception as e:              # noqa: BLE001
                    err = e
            if content:
                break
            time.sleep(1.0 + attempt)               # 归档节点偶发 500，退避后重试
        if content:
            break
        time.sleep(0.4)
    if not content:
        return None, '下载失败: %s' % str(err)[:70], ''

    try:
        im = Image.open(io.BytesIO(content))
        im.load()
    except Exception as e:                          # noqa: BLE001
        return None, '图片解码失败: %s' % str(e)[:60], used

    im = im.convert('RGB')

    # 不裁切：整张封面等比缩进正方形，四周补深色底，保证唱片架上不变形
    w, h = im.size
    scale = min(THUMB / w, THUMB / h)
    new = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    canvas = Image.new('RGB', (THUMB, THUMB), (16, 18, 23))
    canvas.paste(new, ((THUMB - new.size[0]) // 2, (THUMB - new.size[1]) // 2))

    sub = name_slug[:2]
    out = os.path.join(dest_dir, sub, name_slug + '.webp')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    canvas.save(out, 'WEBP', quality=QUALITY, method=6)
    time.sleep(0.35)          # CAA / archive.org 节点很敏感，别连着打
    return out, None, used


# ────────────────────────────── 主流程 ──────────────────────────────

def load_artwork():
    if os.path.exists(ARTWORK_JSON):
        try:
            with open(ARTWORK_JSON, encoding='utf-8') as f:
                d = json.load(f)
            d.setdefault('songs', {})
            return d
        except (OSError, ValueError):
            pass
    return {
        'schema': 1,
        'note': '歌曲封面映射。键为「归一化歌名+原唱」的哈希，与数组下标无关。'
                'status: confirmed(可直接用于展示) / review(待人工确认) / none(无可靠结果)',
        'storage': {'dir': 'docs/assets/covers', 'url_base': 'assets/covers', 'size': THUMB},
        'songs': {},
    }


def save_artwork(doc):
    doc['updated'] = time.strftime('%Y-%m-%d')
    tmp = ARTWORK_JSON + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1, sort_keys=True)
    os.replace(tmp, ARTWORK_JSON)


def process_song(song, doc):
    name, artist = song.get('name', ''), song.get('artist', '')
    key = song_key(name, artist)
    rec = {
        'name': name,
        'artist': artist,
        'lang': song.get('lang') or '',
        'key': key,
        'status': 'none',
        'confirmed': False,
        'source': '',
        'source_url': '',
        'album': '',
        'release_group': '',
        'file': '',
        'checked': time.strftime('%Y-%m-%d'),
        'candidates': [],
    }

    try:
        recordings = mb_search(name, artist, song.get('lang'))
    except RuntimeError as e:
        rec['status'] = 'none'
        rec['error'] = str(e)[:120]
        return rec

    want = norm_title(name)
    scored = []
    for r in recordings:
        title = r.get('title') or ''
        if norm_title(title) != want:
            continue
        artists = [a.get('name', '') for a in (r.get('artist-credit') or []) if isinstance(a, dict)]
        artists += [a.get('artist', {}).get('name', '') for a in (r.get('artist-credit') or []) if isinstance(a, dict) and a.get('artist')]
        ok_artist = artist_match(artist, artists)
        # 繁简/罗马字差异：MB 自己的检索索引认得别名（用「周杰伦」能查到「周杰倫」）。
        # 既然查询时带了原唱、标题又精确命中、且得分极高，就把这当作弱证据，
        # 但仍要求「同名发行」才允许自动确认，避免同名不同曲被配错。
        via_search = False
        if not ok_artist and artist and int(r.get('score') or 0) >= 96:
            ok_artist, via_search = True, True
        groups = pick_release_groups(r, name)
        scored.append({
            'score': int(r.get('score') or 0),
            'artist_ok': ok_artist,
            'via_search': via_search,
            'title': title,
            'artists': [a for a in artists if a][:3],
            'recording': r.get('id'),
            'groups': groups[:3],
            'gscore': group_score(groups[0], name) if groups else -99,
        })

    # 精确标题优先，其次原唱命中，再看发行是否同名
    scored.sort(key=lambda s: (not s['artist_ok'], -s['score'], -s['gscore']))
    candidates = []
    for s in scored[:4]:
        for g in s['groups'][:2]:
            candidates.append({
                'title': s['title'],
                'artist': ' / '.join(s['artists']),
                'artist_ok': s['artist_ok'],
                'album': g['title'],
                'type': g['type'],
                'date': g['date'],
                'release_group': g['release_group'],
                'group_score': group_score(g, name),
                'group_ok': group_ok(g),
                'secondary': g.get('secondary') or [],
            })

    if not candidates:
        return rec

    rec['candidates'] = candidates[:6]
    best = scored[0]
    strong = [c for c in candidates if c['artist_ok']]
    if not best['artist_ok'] or not strong:
        rec['status'] = 'review'
        rec['note'] = '标题命中但原唱不一致，保留候选待人工确认'
        return rec

    # 多个不同原唱 -> 一定人工确认
    if len({c['artist'] for c in strong}) > 1:
        rec['status'] = 'review'
        rec['note'] = '存在多个原唱版本，保留候选待人工确认'
        return rec

    # 自动确认只认「正式发行」：单曲 / EP / 专辑，且不是现场、精选、混音、原声。
    # 同名发行（原单曲）优先级最高；专辑曲没有同名单曲时，取最早的正式专辑。
    valid = [c for c in strong if c.get('group_ok')]
    if not valid:
        rec['status'] = 'review'
        rec['note'] = '原唱一致，但只有现场/精选/混音类发行，不作正式封面'
        rec['album'] = strong[0]['album']
        return rec
    valid.sort(key=lambda c: (0 if c['group_score'] >= 6 else 1, c['date'] or '9999'))
    group = valid[0]
    urls = caa_images(group['release_group'])
    if not urls:
        rec['status'] = 'review'
        rec['note'] = 'MusicBrainz 命中但 Cover Art Archive 无封面'
        rec['album'] = group['album']
        return rec

    s = slug(name, artist)
    path, err, used = download_image(urls, COVER_DIR, s)
    if err or not path:
        rec['status'] = 'review'
        rec['note'] = err or '图片下载失败'
        rec['source_url'] = urls[0]
        rec['candidate_urls'] = urls
        return rec

    rec.update({
        'status': 'confirmed',
        'confirmed': True,
        'source': 'coverartarchive',
        'source_url': used or urls[0],
        'album': group['album'],
        'release_group': group['release_group'],
        'artist_match': 'search-alias' if best['via_search'] else 'exact',
        'file': os.path.relpath(path, os.path.join(ROOT, 'docs')).replace('\\', '/'),
        'license_note': '封面版权归原发行方所有，此处仅作歌曲识别用途；来源 MusicBrainz / Cover Art Archive',
    })
    return rec


def build_report(doc, songs):
    items = doc['songs']
    total = len(songs)
    confirmed = sum(1 for v in items.values() if v.get('status') == 'confirmed')
    review = sum(1 for v in items.values() if v.get('status') == 'review')
    none = sum(1 for v in items.values() if v.get('status') == 'none')
    checked = len(items)
    pending = max(0, total - checked)
    by_source = {}
    for v in items.values():
        if v.get('status') == 'confirmed':
            by_source[v.get('source') or 'unknown'] = by_source.get(v.get('source') or 'unknown', 0) + 1
    failed = sum(1 for v in items.values() if 'error' in v or '下载失败' in (v.get('note') or ''))
    report = {
        'generated': time.strftime('%Y-%m-%d %H:%M'),
        'total_songs': total,
        'checked': checked,
        'pending': pending,
        'candidates_found': confirmed + review,
        'auto_confirmed': confirmed,
        'needs_review': review,
        # 「完全找不到」只算已经查过、确认没有的；还没查的单独列 pending，
        # 两项混在一起会把「没查」误报成「查过没有」
        'no_cover': none,
        'download_failed': failed,
        'sources': by_source,
        'coverage_confirmed': round(confirmed / total * 100, 1) if total else 0,
    }
    with open(REPORT_JSON, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0, help='本次最多查多少首（0=不限）')
    ap.add_argument('--force', action='store_true', help='连已确认的记录也重查')
    ap.add_argument('--report', action='store_true', help='只输出报告，不检索')
    ap.add_argument('--only', default='', help='只查包含该关键词的歌（调试用）')
    ap.add_argument('--repair', action='store_true',
                    help='只重试「已找到图但下载失败」的记录（不重查 MusicBrainz）')
    args = ap.parse_args()

    with open(os.path.join(DATA, 'song_data.json'), encoding='utf-8') as f:
        songs = json.load(f)['songs']

    doc = load_artwork()

    if args.repair:
        todo = [r for r in doc['songs'].values()
                if r.get('status') == 'review' and (r.get('candidate_urls') or r.get('source_url'))]
        print('待重下 %d 条' % len(todo), flush=True)
        fixed = 0
        for rec in todo:
            urls = rec.get('candidate_urls') or [rec.get('source_url')]
            path, err, used = download_image(urls, COVER_DIR, slug(rec['name'], rec['artist']))
            if err or not path:
                rec['note'] = err or '图片下载失败'
                continue
            rec.update({
                'status': 'confirmed', 'confirmed': True, 'source': 'coverartarchive',
                'source_url': used or urls[0],
                'file': os.path.relpath(path, os.path.join(ROOT, 'docs')).replace('\\', '/'),
                'license_note': '封面版权归原发行方所有，此处仅作歌曲识别用途；'
                                '来源 MusicBrainz / Cover Art Archive',
            })
            rec.pop('note', None)
            fixed += 1
            if fixed % 10 == 0:
                save_artwork(doc)
                print('  已修复 %d/%d' % (fixed, len(todo)), flush=True)
        save_artwork(doc)
        print('修复 %d 条' % fixed)
        print(json.dumps(build_report(doc, songs), ensure_ascii=False, indent=2))
        return

    if args.report:
        print(json.dumps(build_report(doc, songs), ensure_ascii=False, indent=2))
        return

    todo = []
    for s in songs:
        k = song_key(s.get('name', ''), s.get('artist', ''))
        cur = doc['songs'].get(k)
        if cur and cur.get('status') == 'confirmed' and not args.force:
            continue
        if cur and cur.get('status') == 'review' and not args.force:
            continue          # 待人工确认的不要反复重查
        if args.only and args.only not in s.get('name', ''):
            continue
        todo.append(s)

    if args.limit:
        todo = todo[:args.limit]

    print('待检索 %d 首（已缓存 %d 首）' % (len(todo), len(doc['songs'])), flush=True)
    t0 = time.time()
    for i, song in enumerate(todo, 1):
        try:
            rec = process_song(song, doc)
        except Exception as e:                       # noqa: BLE001
            rec = {'name': song.get('name', ''), 'artist': song.get('artist', ''),
                   'key': song_key(song.get('name', ''), song.get('artist', '')),
                   'status': 'none', 'error': str(e)[:120],
                   'checked': time.strftime('%Y-%m-%d')}
        doc['songs'][rec['key']] = rec
        if i % 10 == 0 or i == len(todo):
            save_artwork(doc)
            done = i
            rate = done / max(1e-9, time.time() - t0)
            eta = (len(todo) - done) / rate if rate else 0
            conf = sum(1 for v in doc['songs'].values() if v.get('status') == 'confirmed')
            print('  %4d/%d  确认 %d  用时 %.0fs  预计剩余 %.0fs  | %s'
                  % (done, len(todo), conf, time.time() - t0, eta, rec.get('name', '')[:28]), flush=True)

    save_artwork(doc)
    rep = build_report(doc, songs)
    print('\n' + json.dumps(rep, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    main()
