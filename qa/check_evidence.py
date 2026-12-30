"""Local-only acceptance tests for the two annotated days and ten unfurled URLs."""
import csv
import sys
import tempfile
from copy import deepcopy
from pathlib import Path
from urllib.parse import quote

from playwright.sync_api import sync_playwright
import sitelib

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from sitegen.sharing import build, SAMPLE
from sitegen.builder import SITE_URL
from sitegen.datalayer import build_song_payload
from sitegen.sessions import annotations


def validate(data):
    before = deepcopy(data)
    rows = annotations(data)
    # Isolated fixture only. Repeated songs and split excerpts do not add a day.
    trial = deepcopy(rows)
    tracks = trial['2026-12-27'][1]['tracks']
    tracks.append(dict(tracks[0],segments=[['00:41:00','00:42:00'],['00:43:00','00:45:00']]))
    annotations(data,trial)
    assert data == before
    for key,value in [('sid','S999999'),('name','unknown'),('segments',[]),
                      ('segments',[['00:39:47','00:40:02']]),('segments',[['03:15:00','03:20:00']]),
                      ('segments',[['00:99:00','01:41:00']])]:
        bad=deepcopy(trial)
        bad['2026-12-27'][1]['tracks'][-1][key]=value
        try:
            annotations(data,bad)
        except ValueError:
            continue
        raise AssertionError((key,value))
    return rows


def check(browser, base, folder, catalog, notes, width):
    errors=[]
    def tab(js):
        p=browser.new_page(viewport=dict(width=width,height=850), java_script_enabled=js,
                           is_mobile=width<500,has_touch=width<500,reduced_motion='reduce')
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('https://**/*',lambda r:r.abort())
        p.set_default_timeout(4000)
        return p
    p,static=tab(True),tab(False)
    for day,shows in notes.items():
        p.goto(base+'#/live/'+day+'?at=setlist',wait_until='domcontentloaded')
        expected=[track['name'] for show in shows for track in show['tracks']]
        p.wait_for_function('n=>document.querySelector(".day-sessions span")?.textContent===n',arg=expected[0])
        assert p.locator('.day-sessions [data-jump] span').all_text_contents()==expected
        assert p.locator('#liveTable .nm').all_text_contents()==expected
        assert not p.locator('[data-take], #livePlayAll').count()
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        for i,name in enumerate(expected):
            link=p.locator('.day-sessions [data-jump]').nth(i)
            link.press('Enter')
            assert p.evaluate("document.activeElement.closest('tr')?.dataset.song")==name
            assert '?at=track-' in p.url
            p.reload(wait_until='domcontentloaded')
            assert p.locator('#liveTable .selected-take .nm').inner_text()==name
    p.goto(base+'#/live/2024-06-20',wait_until='domcontentloaded')
    p.wait_for_selector('.day-sessions',state='detached')
    p.wait_for_selector('#liveTable')
    results=[]
    for sid in SAMPLE:
        song=next(s for s in catalog['songs'] if s['sid']==sid)
        name=song['name']
        old='#/song/'+quote(name,safe='')
        static.goto(base+old,wait_until='domcontentloaded')
        old_title=static.locator('meta[property="og:title"]').get_attribute('content')
        static.goto((folder/sid/'index.html').as_uri())
        new_title=static.locator('meta[property="og:title"]').get_attribute('content')
        assert static.locator('h1').inner_text()==name and new_title.startswith(name+' ·')
        assert static.locator('meta[name=robots]').get_attribute('content')=='noindex'
        assert static.locator('meta[property="og:url"]').get_attribute('content').endswith('/'+sid+'/')
        assert static.locator('meta[property="og:url"]').get_attribute('content')==SITE_URL+'/share/'+sid+'/'
        assert (folder/sid/'index.html').read_bytes()==(Path(sitelib.DOCS)/'share'/sid/'index.html').read_bytes()
        assert static.evaluate('document.documentElement.scrollWidth<=innerWidth')
        detail=static.locator('main>a').get_attribute('href')
        assert detail==SITE_URL+'/'+old+'?sid='+sid
        for route in [old,detail.split('/',3)[3]]:
            p.goto(base+route,wait_until='domcontentloaded')
            p.wait_for_function('name=>document.title.startsWith(name+" ·")',arg=name)
            assert p.locator('.discover-tracks').count()==1
        copied=p.evaluate("n=>SUICore.songCopyText(SUIDomain.findSong(n))",name)
        assert copied.endswith(SITE_URL+'/share/'+sid+'/')
        results.append((sid,name,old_title,new_title,detail))
    assert len({r[3] for r in results})==10 and not errors,errors
    p.close()
    static.close()
    print(width,'2 dates, 4 sessions, 10 original and 10 annotated routes OK')
    return results


if __name__=='__main__':
    data=build_song_payload()
    notes=validate(data)
    server,base=sitelib.serve()
    try:
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            folder=Path(temp)
            build(folder,data,SITE_URL)
            browser=pw.chromium.launch()
            for width in (320,390,1280):
                rows=check(browser,base,folder,data,notes,width)
            browser.close()
            if len(sys.argv)>1:
                with Path(sys.argv[1]).open('w',encoding='utf-8-sig',newline='') as f:
                    csv.writer(f).writerows([['曲目编号','歌曲','原始分享标题','样本分享标题','详情链接'],*rows])
    finally:
        server.shutdown()
