"""Offline recommendation audit. No API, editorial writes or production changes."""
import argparse
import csv
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from sitegen.datalayer import build_song_payload
from sitegen.radio import Library, digest

MODES = ('元数据', '混合', '约束重排')
LEVELS = ('候选12', '原始4', '相似4', '整页', '可听')
FIELDS = ['题号','任务','起点','候选','原唱','录播','判断','理由类别','是否陌生']


def usable(song):
    # The list player starts with the first clip, not any alternative.
    clips = song.get('bili') or []
    return bool(clips and clips[0].get('bv') and clips[0].get('check', {}).get('state') != 'gone')


def stratum(lib, i):
    return ('一次' if lib.songs[i]['count'] == 1 else '多次') + ('有组' if lib.labels[i] else '无组')


def sample(lib, excluded):
    pools = defaultdict(list)
    for i in range(len(lib.songs)):
        if i not in excluded:
            pools[stratum(lib,i)].append(i)
    selected = []
    for group, pool in sorted(pools.items()):
        random.Random('sui-discovery-1' + group).shuffle(pool)
        langs, clips = Counter(), Counter()
        for _ in range(min(len(pool), 6)):
            i = min(pool, key=lambda j: (clips[usable(lib.songs[j])], langs[lib.songs[j]['lang']]))
            langs[lib.songs[i]['lang']] += 1
            clips[usable(lib.songs[i])] += 1
            selected.append(i)
            pool.remove(i)
    return selected


def page_context(lib, dates):
    days = defaultdict(list)
    for name, ds in dates.items():
        for day in dict.fromkeys(ds):
            if name in lib.ids:
                days[day].append(lib.ids[name])
    for i, song in enumerate(lib.songs):
        related = sorted((j for j in range(len(lib.songs)) if i != j and lib.artists[i] & lib.artists[j]),
                         key=lambda j: -lib.songs[j]['count'])[:8]
        peers = next(([j for j in days[d] if j != i][:4] for d in reversed(dates.get(song['name'], []))
                      if len(days[d]) > 1), [])
        links = {j for j,s in enumerate(lib.songs) if song.get('albumKey') and song['albumKey']==s.get('albumKey')}
        links.update(lib.ids[n] for group in song.get('series', []) for n in group['songs'] if n in lib.ids)
        links.discard(i)
        yield set(related + peers), links


def reasons(lib, i, j):
    a,b = lib.songs[i],lib.songs[j]
    why = []
    if a.get('albumKey') and a['albumKey'] == b.get('albumKey'):
        why.append('同专辑')
    for key, label in [('works','作品'), ('tags','标签')]:
        why.extend(label + '·' + x for x in sorted(set(a.get(key,[])) & set(b.get(key,[]))))
    why.extend('编辑组·' + x for x in sorted(set(lib.labels[i]) & set(lib.labels[j])))
    return why


def diversify(lib, i, row, used):
    # Move at most one long-tail track. Do not add slots or sacrifice a usable clip.
    visible = [j for j in row if j not in used]
    if len(visible) <= 4 or any(lib.songs[j]['count']==1 for j in visible[:4]):
        return row
    for j in visible[4:]:
        if lib.songs[j]['count'] != 1 or not usable(lib.songs[j]):
            continue
        if not set(reasons(lib,i,j)) - {'标签·流行'}:
            continue
        if any(lib.artists[j] & lib.artists[k] for k in visible[:3]):
            continue
        trial = row.copy()
        trial.remove(j)
        trial.insert(trial.index(visible[3]),j)
        return trial
    return row


def evaluate(lib, dates):
    snapshot = lib.export()
    if snapshot['mode'] != 'model':
        raise ValueError('快照签名已变，无法比较混合方案。请保留元数据回退。')
    results = {mode:[] for mode in MODES}
    for i,(used,links) in enumerate(page_context(lib,dates)):
        mixed = snapshot['neighbors'][i]
        rows = [lib.rank(i, range(len(lib.songs))),mixed,diversify(lib,i,mixed,used)]
        for mode,row in zip(MODES,rows):
            visible = [j for j in row if j not in used][:4]
            page = sorted(used | links | set(visible))
            playable = [j for j in visible if usable(lib.songs[j])]
            results[mode].append(dict(zip(LEVELS,[row,row[:4],visible,page,playable])))
    return results


def summarize(lib, rows, ids, targets):
    songs = lib.songs
    slots = [(i,j) for i in ids for j in rows[i]['相似4']]
    reached = {j for _,j in slots}
    duplicate = sum(len(a)-len(set(a)) for i in ids
                    if (a:=[songs[j]['artist'] for j in rows[i]['相似4'] if songs[j].get('artist')]))
    hits = [sum(j in rows[i][level] for i,j in targets.items()) for level in LEVELS]
    counts = [len(ids),len(slots),sum(len(rows[i]['可听']) for i in ids),
              sum(any(c.get('live') in lib.days[j] and c.get('check',{}).get('state')!='gone'
                      for c in songs[j].get('bili',[])) for _,j in slots),
              len(reached),sum(songs[j]['count']==1 for j in reached),
              sum(songs[j]['count']==1 for _,j in slots),duplicate,
              sum(not reasons(lib,i,j) for i,j in slots)]
    return hits,counts


def check_pages(lib, rows, ids):
    import sitelib
    from playwright.sync_api import sync_playwright
    server,url = sitelib.serve()
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch()
            p = b.new_page(reduced_motion='reduce')
            p.route('https://**/*',lambda r:r.abort())
            errors = []
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url,wait_until='domcontentloaded')
            for i in ids:
                name = lib.songs[i]['name']
                p.evaluate("""async name => {
                  const prev=document.querySelector('.discover-tracks');
                  location.hash='#/song/'+encodeURIComponent(name);
                  for(let t=0;t<120;t++){
                    const el=document.querySelector('.discover-tracks');
                    if(el && el!==prev) return;
                    await new Promise(requestAnimationFrame);
                  }
                  throw Error(name);
                }""",name)
                result = p.evaluate("""() => {
                  const all = (sel,fn) => Array.from(document.querySelectorAll(sel),fn);
                  const similar = all('.discover-tracks section:has(a[href="#/radio"]) [data-discover]',a=>a.dataset.discover);
                  const page = [...all('#relTable tr[data-song]',tr=>tr.dataset.song),
                    ...all('.sd-link-song',a=>a.textContent), ...all('[data-discover]',a=>a.dataset.discover)];
                  return [similar,page];
                }""")
                assert [lib.ids[n] for n in result[0]]==rows[i]['相似4'], (name,result[0])
                assert sorted({lib.ids[n] for n in result[1]})==rows[i]['整页'], (name,result[1])
            assert not errors,errors
            b.close()
    finally:
        server.shutdown()


def blind(lib,results,ids):
    tasks = []
    for i in ids:
        pool = sorted({j for mode in MODES for j in results[mode][i]['候选12']})
        for task in ('找关联','马上听'):
            for j in pool:
                s = lib.songs[j]
                if task=='马上听' and not usable(s):
                    continue
                bv = 'https://www.bilibili.com/video/'+s['bili'][0]['bv'] if usable(s) else ''
                tasks.append([task,lib.songs[i]['name'],s['name'],s.get('artist') or '',bv])
    random.Random('sui5-pool').shuffle(tasks)
    return [[f'Q{n:04}',*task,'','',''] for n,task in enumerate(tasks,1)]


def run(out, browser=False):
    data = build_song_payload()
    lib = Library(data['songs'],data['dates'])
    pairs = json.loads((ROOT/'practice/pairs.json').read_text('utf8'))
    targets = {lib.ids[x]:lib.ids[y] for a,b,_ in pairs for x,y in [(a,b),(b,a)]}
    ids = sample(lib,targets)
    results = evaluate(lib,data['dates'])
    tasks = blind(lib,results,ids)
    manifest = dict(key=lib.key, pool=digest(tasks), snapshot=digest(results),
                    catalog=digest([[s['name'],s['count'],s.get('bili')] for s in lib.songs]), seeds=[dict(name=lib.songs[i]['name'],
        group=stratum(lib,i),lang=lib.songs[i]['lang'],clip=usable(lib.songs[i])) for i in ids],
        modes={mode:{lib.songs[i]['name']:{k:[lib.songs[j]['name'] for j in row]
              for k,row in rows[i].items()} for i in ids} for mode,rows in results.items()})
    out.mkdir(exist_ok=True,parents=True)
    freeze = out/'freeze.json'
    if freeze.exists() and json.loads(freeze.read_text('utf8')) != manifest:
        raise ValueError('评测输入或排序已改变，请另建目录并保留原样本。')
    if browser:
        check_pages(lib,results['混合'],[*targets,*ids])
    freeze.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf8')
    for label in ('A','B'):
        path = out/f'blind-{label}.csv'
        if not path.exists():
            shuffled = tasks.copy()
            rng = random.Random('sui5-'+label)
            rng.shuffle(shuffled)
            # Keep listening sessions short. Each block covers just one seed and task.
            blocks = list(dict.fromkeys((r[1],r[2]) for r in shuffled))
            rng.shuffle(blocks)
            shuffled.sort(key=lambda r:blocks.index((r[1],r[2])))
            with path.open('x',encoding='utf-8-sig',newline='') as f:
                csv.writer(f).writerows([FIELDS,*shuffled])
    lines = ['# 推荐展示评测','',f'曲库 {len(lib.songs)} 首。旧题 {len(targets)} 个方向，来自 {len(pairs)} 对歌曲。'
             f'其中 {sum(bool(set(lib.labels[i]) & set(lib.labels[j])) for i,j in targets.items())} 个方向共享编辑组，仅作回归。',
             f'新种子 {len(ids)} 首，去重后每人 {len(tasks)} 题。未收集真人判断，保留现有排序。','']
    if browser:
        lines.append(f'Chromium 已核对混合方案 {len(ids)+len(targets)} 张详情页的相似区顺序和整页集合。其余方案为离线模拟。')
    lines += ['', '## 旧题命中数','', '|方案|'+'|'.join(LEVELS)+'|','|---|'+'---|'*5]
    groups = {'全库':range(len(lib.songs)),'盲审样本':ids}
    for g in sorted(set(stratum(lib,i) for i in ids)):
        groups[g] = [i for i in ids if stratum(lib,i)==g]
    for mode,rows in results.items():
        hits,_ = summarize(lib,rows,[],targets)
        lines.append('|'+mode+'|'+'|'.join(map(str,hits))+'|')
    lines += ['','## 相似区覆盖','', '|分层|方案|种子|槽位|可听|有对日版本|不同曲|不同一次曲|一次曲槽位|重复原唱|无说明|','|---|'+'---|'*10]
    for group,subset in groups.items():
        for mode,rows in results.items():
            _,counts = summarize(lib,rows,subset,{})
            lines.append(f'|{group}|{mode}|'+'|'.join(map(str,counts))+'|')
    lines += ['','整页合并同原唱、同专辑、系列、同场和相似区。可听只计相似区首个挂片有 BV 且未标记失效，未验证外站播放或完播。',
              '有对日版本指至少一段录播可与这首歌的登记日对应。一次曲按全期次数统计。重复原唱按非空原唱字段完全相同计多出的槽位。',
              '无说明表示没有共同作品、发行、编辑组或标签。约束重排只在前四缺一次曲时，从原候选里提一首可听、存在流行以外共同依据且与前三不重复原唱的一次曲到第四位。',
              '盲审按一次或多次、是否编组交叉抽样，优先平衡语言和挂片。两份表独立排序，只发对应表，不发答案或分组。']
    (out/'report.md').write_text('\n'.join(lines)+'\n','utf8')
    with (out/'evidence.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['方案','起点','名次','相似区','依据','可听','录播对应日'])
        for mode,rows in results.items():
            for i,row in enumerate(rows):
                for pos,j in enumerate(row['相似4'],1):
                    writer.writerow([mode,lib.songs[i]['name'],pos,lib.songs[j]['name'],
                                     ' / '.join(reasons(lib,i,j)),int(usable(lib.songs[j])),
                                     ' / '.join(sorted({c['live'] for c in lib.songs[j].get('bili',[])
                                          if c.get('live') in lib.days[j] and c.get('check',{}).get('state')!='gone'}))])
    with (out/'regression.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['组','起点','目标','共享编辑组','方案',*LEVELS])
        for n,(left,right,_) in enumerate(pairs,1):
            for a,b in [(left,right),(right,left)]:
                i,j=lib.ids[a],lib.ids[b]
                for mode,rows in results.items():
                    writer.writerow([n,a,b,' / '.join(sorted(set(lib.labels[i]) & set(lib.labels[j]))),
                                     mode,*[int(j in rows[i][level]) for level in LEVELS]])
    print('\n'.join(lines[:16]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--browser', action='store_true')
    args = parser.parse_args()
    run(args.out,args.browser)
