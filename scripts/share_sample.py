"""Ten local-only social preview samples. Deliberately not part of build_site."""
from argparse import ArgumentParser
from html import escape
from pathlib import Path
from urllib.parse import quote
import re

from sitegen.builder import SITE_URL, DOCS_DIR
from sitegen.datalayer import build_song_payload

SAMPLE = ('S000003','S000066','S000182','S000974','S000490','S000646','S000648','S000735','S000946','S001178')


def render(song, dates, port):
    sid = song['sid']
    if not re.fullmatch(r'S[0-9]{6}',sid):
        raise ValueError(sid)
    name = escape(song['name'])
    artist = escape(song.get('artist') or '原唱待核')
    detail = SITE_URL + '/#/song/' + quote(song['name'],safe='') + '?sid=' + sid
    title = name + ' · 岁己SUI 歌单档案'
    days = sorted(set(dates),reverse=True)
    summary = f'原唱 {artist} · 收录 {song["count"]} 次演唱，{len(days)} 个演唱日。'
    if days:
        summary += '最近一次登记于 ' + escape(days[0]) + '。'
    recent = ''.join(f'<a href="{SITE_URL}/#/live/{quote(d,safe="")}">{escape(d)} ↗</a>' for d in days[:3])
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>{title}</title>
<meta name="description" content="{summary}">
<meta property="og:type" content="website">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{summary}">
<meta property="og:url" content="http://127.0.0.1:{port}/{sid}/">
<meta property="og:image" content="{SITE_URL}/assets/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{summary}">
<style>
:root {{ color-scheme:light dark; --paper:#f6f3ec; --ink:#1d1a16; --muted:#645c54; --line:#c8c2b6; --red:#a52b2d }}
@media(prefers-color-scheme:dark) {{ :root {{ --paper:#191815; --ink:#f5f1e9; --muted:#c8c2b6; --line:#55514c; --red:#ff9994 }} }}
* {{ box-sizing:border-box }}
body {{ margin:auto; max-width:46rem; padding:clamp(1rem,6vw,3rem); color:var(--ink); background:var(--paper); font:1rem/1.65 system-ui,sans-serif }}
header, section div {{ display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0 1rem }}
header {{ border-bottom:2px solid; padding-bottom:.85rem; font-weight:700 }}
small, p {{ color:var(--muted) }}
h1 {{ font-size:clamp(2.2rem,8vw,4rem); line-height:1.2; overflow-wrap:anywhere; margin:1em 0 .25em }}
p {{ margin:.6rem 0 1.5rem }}
a {{ display:inline-flex; align-items:center; min-height:44px; color:var(--red); text-decoration-thickness:1px; text-underline-offset:5px }}
main > a {{ padding:.65rem 1rem; background:var(--red); color:var(--paper); text-decoration:none; font-weight:700 }}
section div {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(8rem,1fr)); gap:0 1rem }}
@media(max-width:480px) {{ section div {{ grid-template-columns:1fr }} section a {{ border-bottom:1px solid var(--line) }} }}
section {{ border-top:1px solid var(--line); margin:2rem 0; font-variant-numeric:tabular-nums }}
h2 {{ font-size:1rem; margin:1rem 0 .25rem }}
</style></head><body>
<header>岁己SUI　歌单档案<small>{sid}</small></header>
<main><h1>{name}</h1><p>{summary}</p>
<a href="{detail}">查看歌曲与录播 →</a>
{f'<section><h2>最近演唱日</h2><div>{recent}</div></section>' if recent else ''}
<small>演唱日按天去重，早期记录可能不完整。</small>
</main></body></html>"""


def build(out, port):
    out = out.resolve()
    if out.is_relative_to(Path(DOCS_DIR).resolve()):
        raise ValueError('试验文件请输出到 docs 之外')
    payload = build_song_payload()
    songs = {s['sid']:s for s in payload['songs']}
    for sid in SAMPLE:
        song = songs[sid]
        html = render(song,payload['dates'].get(song['name'],[]),port)
        folder = out / sid
        folder.mkdir(parents=True,exist_ok=True)
        (folder/'index.html').write_text(html,encoding='utf8')


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--port',type=int,default=18786)
    args = parser.parse_args()
    build(args.out,args.port)
