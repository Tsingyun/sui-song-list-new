"""Exercise legacy links, renamed songs and lossless import in disposable Chromium profiles."""
import json
from pathlib import Path
from urllib.parse import quote
from playwright.sync_api import sync_playwright
import sitelib


def verify(b,base):
    p=b.new_context(reduced_motion='reduce',viewport=dict(width=390,height=844)).new_page()
    p.set_default_timeout(5000)
    p.route('https://**/*',lambda r:r.abort())
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base+'#/me')
    names=p.evaluate("""()=>SUIDomain.songs().map(s=>{
        const n=decodeURIComponent(encodeURIComponent(s.name));
        if(SUIDomain.findSong(n)!==s || SUIDomain.reference('',s.sid).song!==s) throw Error(n);
        return n;
    })""")
    print(len(names),'name and ID lookups OK')
    frozen=json.loads(Path(__file__).with_name('legacy_song_names.json').read_text('utf8'))
    assert p.evaluate("""names=>names.every((name,i)=>{
      const song=SUIDomain.findSong(name);
      return song?.sid==='S'+String(i+1).padStart(6,'0');
    })""",frozen)
    for n in names[::max(1,len(names)//10)][:10]:
        p.goto(base+'#/song/'+quote(n,safe=''))
        p.wait_for_function("n=>document.title.includes(n) && !!document.querySelector('#songBack')",arg=n)
    # Alter only a browser response. Never rename the source files.
    html=Path(sitelib.DOCS,'index.html').read_text('utf8')
    js="""<script>
      const example=SUI.songs.songs.find(s=>s.name==='虚拟');
      example.name='新名'; example.oldNames=['虚拟','旧版本'];
      SUI.songs.songs.find(s=>s.name==='暗号').oldNames=['旧版本'];
      example.bili[0].check={state:'gone',date:'2026-12-29'};
      example.bili[1].check={state:'timeout',date:'2026-12-29'};
      example.bili[2].check={state:'restored',date:'2026-12-29'};
    </script>"""
    pos=html.index('</script>',html.index('window.SUI='))+len('</script>')
    p.route(base+'*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body=html[:pos]+js+html[pos:]))
    p.goto(base+'?fixture#/song/虚拟')
    p.wait_for_function("document.title.includes('新名')")
    assert p.evaluate("SUIDomain.findSong('旧版本')===null")
    assert p.evaluate("example.bili.slice(0,4).map(SUIDomain.clipStatus)") == ['已下架','核查超时','已恢复','未核验']
    assert p.locator('#heroPlay').count() == 1
    assert p.evaluate('SUIDomain.defaultTake(example) === example.bili[1]')
    assert not p.locator('[data-pick="0"]').count()
    p.click('.clip-item[data-clip="0"]')
    p.wait_for_selector('.modal')
    assert not p.evaluate('SUIMe.log().history.length')
    p.keyboard.press('Escape')
    p.goto(base+'?fixture#/me')
    p.wait_for_selector('#meFile',state='attached')
    def upload(data):
        p.set_input_files('#meFile',dict(name='恢复.json',mimeType='application/json',buffer=json.dumps(data).encode()))
        p.wait_for_selector('#restoreApply')
    upload(['虚拟','旧版本'])
    p.click('#restoreCancel')
    assert not p.evaluate('SUIMe.count()')
    upload(['虚拟'])
    p.click('#restoreApply')
    assert p.evaluate("SUIMe.has('新名')")
    good=p.evaluate("({name:'旧版本',sid:example.sid,bv:example.bili[2].bv})")
    gone=p.evaluate("({name:'虚拟',bv:example.bili[0].bv})")
    data=dict(version=1,wishlist=['旧版本','缺少','虚拟'],history=[good],
              tracks=[gone,good],index=1,tapes=[dict(name='测试',tracks=[good,gone])],
              years={'2024':{'虚拟':4}})
    upload(data)
    p.evaluate("localStorage.setItem('sui-wishlist',JSON.stringify(['新名','暗号']))")
    p.click('#restoreApply')
    assert '变动' in p.inner_text('.restore-dialog [role=alert]')
    p.click('#restoreCancel')
    p.reload()
    before=p.evaluate('SUIMe.backup()')
    p.evaluate("""()=>{const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='sui-tapes-v1') throw new DOMException('quota','QuotaExceededError');
      save.call(this,k,v)};}""")
    upload(data)
    p.click('#restoreApply')
    assert p.inner_text('.restore-dialog [role=alert]')
    p.reload()
    assert p.evaluate('SUIMe.backup()')==before
    for _ in range(2):
        upload(data)
        p.click('#restoreApply')
        p.reload()
        saved=json.loads(p.evaluate('SUIMe.backup()'))
        assert len(saved['pending'])==4 and len(saved['tapes'])==1
        assert saved['years']['2024']['新名']==4 and saved['tracks'][0]['bv']==good['bv']
        assert saved['index']==0 and saved['tapes'][0]['tracks'][0]['sid']==good['sid']
    upload(saved)
    p.click('#restoreApply')
    assert p.evaluate('SUIMe.log().pending.length')==4
    p.evaluate('SUIMe.clearListening()')
    p.reload()
    assert p.evaluate('SUIMe.log().pending.length')==4
    other=p.context.new_page()
    other.goto(base+'#/me')
    other.evaluate("SUIMe.restore(['另一标签待核曲目'])")
    upload(['暗号'])
    p.click('#restoreApply')
    p.reload()
    assert p.evaluate("SUIMe.log().pending.some(r=>r.name==='另一标签待核曲目')")
    other.close()
    assert not errors,errors
    print('10 links, rename, split, status, cancel, conflict, rollback, reimport and re-export OK')


if __name__=='__main__':
    url,server=sitelib.setup()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch()
            verify(b,url)
            b.close()
    finally:
        if server:server.shutdown()
