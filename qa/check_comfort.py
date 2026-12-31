"""Offline interaction regression, with optional screenshot directory."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parents[1] / 'docs/index.html'
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in (1440,390,320):
        page = browser.new_page(viewport=dict(width=width,height=850), reduced_motion='reduce')
        page.set_default_timeout(3000)
        page.route('https://**/*', lambda r:r.abort())
        page.goto(base.as_uri()+'#/radio')
        page.click('[data-station="2"]')
        for key,val in [('mood','温柔'),('lang','日语'),('genre','K-Pop')]:
            page.select_option('[data-filter='+key+']',val)
        page.wait_for_selector('[data-relax=genre]')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if len(sys.argv)>1:
            page.screenshot(path=str(Path(sys.argv[1])/f'radio{width}after.png'))
        page.click('[data-relax=genre]')
        assert page.input_value('[data-filter=lang]')=='日语'
        assert page.locator('.air-row').count()
        page.click('#airReset')
        page.press('#airMore','Enter')
        assert page.evaluate("document.activeElement.matches('.air-row:nth-child(25) a')")
        page.evaluate("""() => {
          document.querySelector('#airReset').focus();
          SUICore.openModal({title:'测试',body:'<button disabled>禁用</button><a href="#/songs">歌曲</a>'});
        }""")
        for key,sel in [('Tab','.modal-x'),('Shift+Tab','.modal-body a'),('Escape','#airReset')]:
            page.keyboard.press(key)
            page.wait_for_selector(sel+':focus')
        assert page.evaluate("""() => {
          const bad={check:{state:'gone'}}, good={bv:'available'};
          return !SUIDomain.canPlay({bili:[bad]}) &&
            SUIDomain.defaultTake({bili:[bad,good]})===good &&
            !SUIDomain.canPlay({bili:[bad,good],selectedTake:bad});
        }""")
        print(width,'OK')
        assert page.evaluate('''() => {
          const song=SUIDomain.songs().find(s=>SUIDomain.canPlay(s));
          const good=SUIDomain.defaultTake(song);
          const gone={...good,bv:'missing',check:{state:'gone'}};
          const missing={...song,bili:[gone]}, mixed={...song,bili:[gone,good]};
          SUIQueue.set([missing,mixed],0);
          return SUIQueue.size()===1 && SUICore.currentTake().clip.bv===good.bv;
        }''')
        page.close()
