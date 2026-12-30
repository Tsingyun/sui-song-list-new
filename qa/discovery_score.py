"""Score two independent, complete, anonymous sheets against a frozen candidate pool."""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

from discovery_eval import FIELDS, MODES, LEVELS, digest


def read(path, tasks):
    with path.open(encoding='utf-8-sig',newline='') as f:
        reader = csv.reader(f)
        if next(reader) != FIELDS:
            raise ValueError('表头已变更')
        records = sorted(reader)
    if digest([r[:6]+['','',''] for r in records]) != tasks:
        raise ValueError('题目与冻结批次不符，检查缺行、重复或改写')
    scores = {}
    for q, task, seed, song, _, _, rating, reason, novel in records:
        if rating not in ('0','1','2') or not reason.strip() or novel not in ('是','否'):
            raise ValueError(f'{path.name} {q} 缺少有效判断、理由或陌生度')
        scores[task,seed,song] = (int(rating),reason,novel)
    return scores


def score(out,a,b):
    if a.samefile(b):
        raise ValueError('请提供两份独立评分表')
    frozen = json.loads((out/'freeze.json').read_text('utf8'))
    ratings = [read(path,frozen['pool']) for path in (a,b)]
    groups = defaultdict(list)
    for item in frozen['seeds']:
        groups['全部'].append(item['name'])
        groups[item['group']].append(item['name'])
    with (out/'disagreements.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['任务','起点','候选','A判断','A理由','A陌生','B判断','B理由','B陌生'])
        for k,v in ratings[0].items():
            other = ratings[1][k]
            if other != v:
                writer.writerow([*k,*v,*other])
    with (out/'scores.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['评者','任务','层','方案','位置','种子数','相关候选命中','池内相关总数',
                         '有相关项的种子','愿继续种子','陌生项','已评槽位','愿继续相对混合最小留一差值'])
        for label,values in zip(('A','B'),ratings):
            for task in ('找关联','马上听'):
                relevant = defaultdict(set)
                for (kind,seed,song),value in values.items():
                    if kind==task and value[0]>=1:
                        relevant[seed].add(song)
                for g,seeds in groups.items():
                    for level in LEVELS:
                        def measures(mode,seed):
                            row = frozen['modes'][mode][seed][level]
                            rated = [values[task,seed,s] for s in row if (task,seed,s) in values]
                            return (len(set(row)&relevant[seed]),any(x[0]==2 for x in rated),
                                    sum(x[2]=='是' for x in rated),len(rated))
                        base = [measures('混合',s)[1] for s in seeds]
                        for mode in MODES:
                            hits,want,new,total = zip(*(measures(mode,s) for s in seeds))
                            delta = [int(x)-int(y) for x,y in zip(want,base)]
                            writer.writerow([label,task,g,mode,level,len(seeds),sum(hits),
                                sum(len(relevant[s]) for s in seeds),sum(bool(n) for n in hits),
                                sum(want),sum(new),sum(total),sum(delta)-max(delta)])
    print('已生成逐层结果与分歧表。整页仅计合并候选池内的已评项。不会自动更换推荐。')


if __name__=='__main__':
    score(*map(Path,sys.argv[1:]))
