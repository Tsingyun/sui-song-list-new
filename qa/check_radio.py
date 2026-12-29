"""Local desktop/mobile navigation and offline acceptance. No model traffic."""
import json
import statistics
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import sitelib


def check(browser, base, width, height):
    context = browser.new_context(viewport=dict(width=width, height=height),
                                  reduced_motion='reduce' if width == 320 else 'no-preference')
    p = context.new_page()
    p.set_default_timeout(6500)
    errors, calls = [], []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda r: calls.append(r.url) if 'radeon/api' in r.url else None)
    p.route('https://**/*', lambda r: r.abort())
    p.goto(base + '#/songs')
    p.click('.radio-link')
    p.wait_for_selector('#airCount')
    p.wait_for_timeout(500)
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector(".air-presets").scrollWidth <= innerWidth')
    for q in ['温柔的日语歌', '想听温柔的日语歌', '轻快日语歌', '雨天的日语歌', '有录播的日语温柔歌曲', '我想听下雨天的歌', '热血 摇滚']:
        assert p.evaluate('q=>SUIPalette.search(q).songs.length && SUIDomain.querySongs({q}).length', q), q
    assert p.evaluate("SUIPalette.search('初恋').songs.some(x=>x.s.name==='First Love')")
    for query in ['像《First Love》这样的歌','类似 First Love','和First Love相似的歌']:
        assert p.evaluate('''q=>SUIPalette.search(q).songs[0]?.s.name ===
            SUIDomain.radioPicks(SUIDomain.findSong("First Love"))[0].name''',query)
    p.click('[data-station="2"]')
    p.select_option('[data-filter=mood]', '温柔')
    p.select_option('[data-filter=lang]', '日语')
    p.check('#airRecorded')
    p.reload()
    p.wait_for_selector('.air-row')
    assert p.evaluate("""Array.from(document.querySelectorAll('.air-row strong')).every(el=>{
      const s=SUIDomain.findSong(el.innerText);
      return s.lang==='日语' && s.bili?.length &&
        ['温柔','星月'].every(t=>SUIDomain.radioLabels(s).includes(t))
    })""")
    p.click('#airPlay')
    assert p.evaluate("SUIQueue.size()>0 && SUIQueue.items().every(s=>s.lang==='日语')")
    p.click('#playerClose')
    p.select_option('[data-filter=genre]', 'K-Pop')
    assert p.is_disabled('#airPlay') and p.is_visible('[data-clear]')
    p.click('[data-clear]')
    p.click('#airMore')
    p.reload()
    p.wait_for_selector('.air-row:nth-child(30)')
    assert p.input_value('[data-filter=theme]') == ''
    context.set_offline(True)
    p.click('.air-row:nth-child(30) a')
    p.wait_for_selector('#songBack')
    p.wait_for_timeout(550)
    p.click('#songBack')
    p.wait_for_selector('.air-row:nth-child(30)')
    p.wait_for_timeout(500)
    assert p.evaluate("document.querySelector('.air-row:nth-child(30)').getBoundingClientRect().top < innerHeight")
    p.click('[data-station="3"]')
    assert p.inner_text('#airName') == '怦然心动'
    assert not calls and not errors, (calls,errors)
    print(width,'offline and navigation OK',flush=True)
    context.close()


def perf(browser, url):
    p = browser.new_page(viewport=dict(width=1440,height=900))
    p.route('https://**/*', lambda r:r.abort())
    samples = []
    for _ in range(7):
        p.goto(url+'#/songs',wait_until='domcontentloaded')
        p.wait_for_selector('.book-links')
        samples.append(p.evaluate('performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd'))
        p.goto('about:blank')
    p.close()
    return dict(samples_ms=samples, median_ms=statistics.median(samples))


if __name__ == '__main__':
    server, url = sitelib.serve()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for w,h in [(1536,920),(390,844),(320,720)]:
                check(browser,url,w,h)
            if len(sys.argv)>1:
                data = dict(browser=browser.version, before=perf(browser,sys.argv[1]), after=perf(browser,url))
                print(data)
                Path('practice/performance.json').write_text(json.dumps(data,indent=2)+'\n','utf8')
            browser.close()
    finally:
        server.shutdown()
