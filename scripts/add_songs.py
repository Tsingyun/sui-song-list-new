# -*- coding: utf-8 -*-
"""Quick add/update songs in song_data.json and rebuild the site.

Usage:
    python -X utf8 scripts/add_songs.py --name "流沙" --date "2026-06-14"
    python -X utf8 scripts/add_songs.py --name "新歌名" --artist "原唱" --lang "中文" --date "2026-06-14"
    python -X utf8 scripts/add_songs.py --batch "流沙,2026-06-14;One Last Kiss,2026-06-14"
"""
import argparse, sys

def _norm_tilde(s):
    """波浪号归一化：全角〜(U+301C)/～(U+FF5E) -> 半角~(U+007E)。"""
    return s.replace('\u301c', '~').replace('\uff5e', '~')

def find_song(songs, name):
    """Find a song by name (exact match, tilde-normalized, case-insensitive fallback)."""
    exact = [s for s in songs if s['name'] == name]
    folded = _norm_tilde(name).casefold()
    hits = exact or [s for s in songs if _norm_tilde(s['name']).casefold() == folded]
    if len(hits) > 1:
        raise ValueError(f'《{name}》对应多个曲库条目，请核对原名')
    return hits[0] if hits else None


def add_or_update(data, name, date, artist=None, lang=None):
    """Add a new song or update an existing one. Returns (action, song)."""
    songs = data['songs']
    existing = find_song(songs, name)

    if existing:
        existing['count'] = existing.get('count', 0) + 1
        # Only the newly confirmed performance can extend the known range.
        if existing.get('first') and date < existing['first']:
            existing['first'] = date
        if date > (existing.get('last') or ''):
            existing['last'] = date
        # Update tier based on new count
        c = existing['count']
        # tier 只是数据自洽用的中文档位（站内一律由 count 推导，见 datalayer.py）
        existing['tier'] = '常唱' if c >= 5 else ('偶尔' if c >= 2 else '稀有')
        return 'updated', existing
    else:
        new_song = {
            'name': name,
            'translated': '',
            'artist': artist or '',
            'lang': lang or '中文',
            'count': 1,
            'tier': '稀有',
            'first': date,
            'last': date
        }
        songs.append(new_song)
        return 'added', new_song

def main():
    parser = argparse.ArgumentParser(description='Quick add/update songs for 岁己SUI song list')
    parser.add_argument('--name', '-n', help='Song name')
    parser.add_argument('--artist', '-a', default=None, help='Original artist (for new songs)')
    parser.add_argument('--lang', '-l', default=None, help='Language: 中文/日语/英文/韩语 (for new songs)')
    parser.add_argument('--date', '-d', help='Performance date (YYYY-MM-DD)')
    parser.add_argument('--batch', '-b', help='Batch mode: "name1,date1;name2,artist2,lang2,date2;..."')
    parser.add_argument('--no-rebuild', action='store_true', help='Skip rebuilding the site')
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--source')
    args = parser.parse_args()

    if not args.name and not args.batch:
        parser.print_help()
        sys.exit(1)

    rows, metadata = [], {}

    if args.batch:
        # Batch mode: "name1,date1;name2,artist2,lang2,date2;..."
        entries = args.batch.split(';')
        for entry in entries:
            parts = [p.strip() for p in entry.split(',')]
            if not entry.strip():
                continue
            if not 2 <= len(parts) <= 4:
                parser.error(f'批次行格式错误: {entry}')
            name = parts[0]
            if len(parts) == 2:
                # name,date
                date = parts[1]
                artist, lang = None, None
            elif len(parts) == 3:
                # name,date,lang  OR  name,artist,date
                if parts[2] in ('中文', '日语', '英文', '韩语'):
                    name, date, lang = parts[0], parts[1], parts[2]
                    artist = None
                else:
                    name, artist, date = parts
                    lang = None
            else:
                # name,artist,lang,date
                name, artist, lang, date = parts[0], parts[1], parts[2], parts[3]

            rows.append((date, name, None))
            metadata[len(rows)] = (artist, lang)
    else:
        if not args.date or not args.name:
            parser.error('需要 --date 和 --name')
        rows.append((args.date, args.name, None))
        metadata[1] = (args.artist, args.lang)
    from process_submission import run
    try:
        run(rows, source=args.source, metadata={k:v for k,v in metadata.items() if any(v)},
            do_rebuild=not args.no_rebuild, fetch_recent=False, dry_run=args.dry_run)
    except (ValueError, RuntimeError, OSError) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()
