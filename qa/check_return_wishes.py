"""Exercise real navigation history, keyboard return and wishlist persistence offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / 'docs/index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in (1440, 390, 320):
        page = browser.new_page(viewport=dict(width=width,height=860), reduced_motion='reduce')
        page.set_default_timeout(4500)
        page.route('https://**/*', lambda route: route.abort())
        page.goto(url+'#/radio')
        row = '.air-row:nth-child(9) a'
        page.press(row,'Enter')
        page.wait_for_selector('#songBack')
        size = page.evaluate('history.length')
        page.click('#songBack')
        page.wait_for_selector(row+':focus')
        assert page.evaluate('history.length') == size
        page.go_forward()
        page.wait_for_selector('#songBack')
        page.go_back()
        page.wait_for_selector(row+':focus')
        page.evaluate("location.hash='#/me'")
        page.wait_for_selector('#meExport')
        names = page.evaluate('SUIDomain.songs().filter(SUIDomain.canPlay).slice(0,4).map(s=>s.name)')
        page.evaluate('names => names.forEach(n => SUIMe.toggle(n))', names[:3])
        page.evaluate('n=>SUIMe.toggle(n)', names[1])
        page.click('.wish-undo button')
        assert page.evaluate("JSON.parse(localStorage.getItem('sui-wishlist'))")==names[:3]
        page.click('#meClear')
        page.click('#meClear')
        page.evaluate('n=>SUIMe.toggle(n)',names[3])
        page.click('.wish-undo button')
        page.reload()
        page.wait_for_selector('#mePlayAll')
        assert page.evaluate("JSON.parse(localStorage.getItem('sui-wishlist'))")==names
        page.click('#mePlayAll')
        assert page.evaluate('SUIQueue.size()')==4
        page.click('#playerClose')
        page.click('#clearListening')
        page.wait_for_selector('.modal-x:focus')
        page.keyboard.press('Escape')
        page.evaluate("""() => {
          const write=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(k==='sui-wishlist')throw new DOMException('quota','QuotaExceededError');
            write.call(this,k,v);
          };
          SUIMe.toggle(SUIMe.list()[0].name);
          Storage.prototype.removeItem=function(){throw new DOMException('blocked','SecurityError')};
          SUIMe.clear();
        }""")
        assert page.evaluate('SUIMe.count()')==4
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.close()
        print(width,'OK')
