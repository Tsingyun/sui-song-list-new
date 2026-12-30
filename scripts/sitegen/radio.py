"""Build compact song indices. No network, credentials, vectors or optional packages."""
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

from .datalayer import DATA_DIR

DATA = Path(DATA_DIR)
MODEL = 'Qwen3-Embedding-8B'
DIM = 1024
WIDTH = 12
VERSION = 'radio-v2-release'


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class Library:
    def __init__(self, songs, dates):
        self.songs = songs
        self.groups = json.loads((DATA / 'radio_edits.json').read_text('utf8'))['groups']
        self.ids = {s['name']: i for i, s in enumerate(songs)}
        self.labels = [[] for _ in songs]
        for group in self.groups:
            for name in group['songs']:
                if name in self.ids:
                    self.labels[self.ids[name]].append(group['title'])
        self.days = [set(dates.get(s['name'], [])) for s in songs]
        self.features = []
        self.artists = []
        self.texts = []
        for s, labels in zip(songs, self.labels):
            artists = s.get('artists') or [s.get('artist')]
            self.artists.append(set(filter(None, artists)))
            tokens = set(s.get('tags', []) + labels)
            tokens.update('作品 ' + w for w in s.get('works', []))
            if s.get('albumKey'):
                tokens.add('专辑 ' + s['albumKey'])
            self.features.append(tokens)
            # Only descriptive catalog fields, never video titles, viewers or lyrics.
            parts = [('曲目', s['name']), ('译名', s.get('t')), ('原唱', s.get('artist')),
                     ('语种', s.get('lang')), ('作品', '、'.join(s.get('works', []))),
                     ('专辑', s.get('album')), ('曲库标签', '、'.join(s.get('tags', []))),
                     ('编辑联想', '、'.join(labels))]
            self.texts.append('；'.join(k + '：' + v for k, v in parts if v))
        self.key = digest([VERSION, MODEL, DIM, self.texts, dates,
                           [(bool(s.get('bili')),s.get('albumKey')) for s in songs]])
        freq = Counter(f for row in self.features for f in row)
        self.weight = {f: min(5, math.log((len(songs)+1)/(n+1))) for f, n in freq.items()}
        self.weight['流行'] = .13
        self.postings = defaultdict(list)
        for i, row in enumerate(self.features):
            for tag in row:
                self.postings[tag].append(i)

    def rank(self, i, candidates, similarities=None):
        shared = defaultdict(float)
        for f in sorted(self.features[i]):
            for j in self.postings[f]:
                shared[j] += self.weight[f]
        src = self.songs[i]
        def score(j):
            s = self.songs[j]
            # Diminishing returns for overlapping tags. Keep language a weak preference.
            value = min(1, shared[j]/7) + .14 * (s['lang'] == src['lang'])
            value += .15 * bool(self.artists[i] & self.artists[j]) + .04 * bool(s.get('bili'))
            # A shared live programme breaks low-information ties.
            value += .12 * min(2, len(self.days[i] & self.days[j]))
            if similarities is not None:
                value += 3 * float(similarities[i, j])
            return (-value, (j * 2654435761 + i * 65537) % 1000003)
        pool = [j for j in candidates if j != i and self.songs[j]['name'] != src['name']
                and (shared[j] or similarities is not None or self.artists[i] & self.artists[j])]
        result, seen = [], Counter()
        for j in sorted(pool, key=score):
            artist = self.songs[j].get('artist')
            if artist and seen[artist] >= 2:
                continue
            result.append(j)
            seen[artist] += 1
            if len(result) == WIDTH:
                break
        return result

    def export(self, path=None):
        path = path or DATA / 'radio_neighbors.json'
        neighbors = None
        if path.exists():
            saved = json.loads(path.read_text('utf8'))
            if saved.get('key') == self.key:
                neighbors = saved['neighbors']
                if len(neighbors) != len(self.songs) or any(
                    i in row or len(set(row)) != len(row) or not 1 <= len(row) <= WIDTH or
                    any(type(j) is not int or not 0 <= j < len(self.songs) for j in row)
                    for i, row in enumerate(neighbors)
                ):
                    raise ValueError('Invalid radio neighbor indices')
            else:
                print('Radio catalog changed. Using offline metadata until refresh.')
        mode = 'model' if neighbors is not None else 'metadata'
        if neighbors is None:
            neighbors = [self.rank(i, range(len(self.songs))) for i in range(len(self.songs))]
        groups = [{**g, 'songs': [self.ids[n] for n in g['songs'] if n in self.ids]}
                  for g in self.groups]
        return {'mode': mode, 'groups': groups, 'neighbors': neighbors}
