"""Manual offline experiment. Never imported by the static build."""
import argparse
import json
import math
import os
import statistics
import time
import urllib.error
import urllib.request
from pathlib import Path

from sitegen import datalayer
from sitegen.radio import DATA, DIM, MODEL, Library, digest

ROOT = DATA.parent
CACHE = ROOT / '.radio-cache'
REPORT = ROOT / 'practice'
API = 'https://developer.amd.com.cn/radeon/api/v1/'
PRICE = 0.035  # pts / million input tokens, catalog checked 2026-12-29
CHUNK = 48


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf8')
    tmp.replace(path)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Factory:
    def __init__(self):
        self.key = os.environ.get('AMD_API_KEY', '').strip()
        if not self.key or not self.key.isascii() or any(c.isspace() for c in self.key):
            raise RuntimeError('Set AMD_API_KEY locally. No call made.')
        self.opener = urllib.request.build_opener(NoRedirect)
        self.interval = 3
        self.last = 0

    def request(self, route, body=None):
        time.sleep(max(0, self.last + self.interval - time.monotonic()))
        self.last = time.monotonic()
        request = urllib.request.Request(API + route,
            data=json.dumps(body, ensure_ascii=False).encode() if body else None,
            headers={'Authorization': 'Bearer ' + self.key, 'Content-Type': 'application/json'})
        try:
            with self.opener.open(request, timeout=75) as r:
                return json.load(r), round((time.monotonic() - self.last)*1000)
        except urllib.error.HTTPError as e:
            retry = e.headers.get('Retry-After', '')
            raise RuntimeError('HTTP %d, stopped. Retry after %s seconds or daily reset.' %
                               (e.code, retry if retry.isdigit() else 'unknown')) from None
        except (OSError, ValueError):
            raise RuntimeError('Unconfirmed response. Check /usage before resuming.') from None

    def check(self, texts):
        quota, _ = self.request('usage')
        if (quota.get('tf_credits_tier') != 'base' or
                quota.get('tf_credits_plan_pro') is not False or
                quota.get('tf_credits_paid_today') is not False):
            raise RuntimeError('Only confirmed free base tier is allowed.')
        rpm = int(quota.get('rpm_limit', 0))
        balance = float(quota.get('daily_cost_remaining_usd', 0))
        limit = float(quota.get('daily_cost_limit_usd', 0))
        # UTF-8 bytes plus ample allowance for special tokens; reserve 0.01 pts.
        reserve = sum(len(s.encode()) + 64 for s in texts) * PRICE / 1e6 + .01
        if not (rpm > 0 and reserve < balance <= limit < math.inf):
            raise RuntimeError('Unknown or insufficient daily quota. Resume after 00:00 Asia/Shanghai.')
        self.interval = max(3, 61/rpm)

    def embed(self, texts):
        self.check(texts)
        return self.request('embeddings', dict(model=MODEL, dimensions=DIM,
                                               encoding_format='float', input=texts))


def validate(v):
    return (isinstance(v, list) and len(v) == DIM and
            all(type(x) in (int, float) and math.isfinite(x) for x in v)
            and .96 < sum(x*x for x in v) < 1.04)


def load_vectors(texts, cache=CACHE, factory=Factory):
    # Each atomic chunk contains both the usage receipt and keyed vectors.
    keys = [digest([MODEL, DIM, text]) for text in texts]
    rows, receipts = {}, []
    for path in sorted(cache.glob('batch-*.json')):
        batch = json.loads(path.read_text('utf8'))
        if batch['model'] == MODEL and batch['dim'] == DIM:
            for k, v in batch['vectors'].items():
                if not validate(v):
                    raise RuntimeError('Invalid cached vector: ' + path.name)
                rows[k] = v
            receipts.append(batch['receipt'])
    pending = {k: text for k, text in zip(keys, texts) if k not in rows}
    if pending:
        client = factory()
        models, _ = client.request('models')
        if MODEL not in [x['id'] for x in models['data']]:
            raise RuntimeError('Model unavailable. Keep offline snapshot.')
        missing = list(pending)
        for start in range(0, len(missing), CHUNK):
            chunk = missing[start:start+CHUNK]
            payload = [pending[k] for k in chunk]
            if sum(map(len, payload)) > 1000000 or max(len(t.encode()) for t in payload) > 40000:
                raise RuntimeError('Review oversized catalog entries.')
            response, ms = client.embed(payload)
            data = sorted(response['data'], key=lambda d: d['index'])
            tokens = response['usage']['prompt_tokens']
            if (response['model'] != MODEL or type(tokens) is not int or tokens <= 0 or
                    [d['index'] for d in data] != list(range(len(chunk))) or
                    not all(validate(d['embedding']) for d in data)):
                raise RuntimeError('Invalid response. Check usage before retry.')
            receipt = dict(items=len(chunk), tokens=tokens, ms=ms)
            vectors = {k: d['embedding'] for k, d in zip(chunk, data)}
            save(cache / ('batch-' + digest(chunk) + '.json'),
                 dict(model=MODEL, dim=DIM, receipt=receipt, vectors=vectors))
            rows.update(vectors)
            receipts.append(receipt)
            print('Saved', min(start+CHUNK, len(missing)), '/', len(missing), receipt, flush=True)
    total = sum(r['tokens'] for r in receipts)
    return [rows[k] for k in keys], dict(cache_receipts=receipts, prompt_tokens=total,
        estimated_pts=round(total*PRICE/1e6, 9), new_items=len(pending),
        median_ms=statistics.median(r['ms'] for r in receipts) if receipts else None)


def evaluate(lib, pairs, pool, matrix=None):
    songs = lib.songs
    tests = [(lib.ids[a], lib.ids[b]) for x, y, _ in pairs for a, b in [(x,y),(y,x)]]
    rows = []
    for i, target in tests:
        seed = songs[i]
        artists = [j for j in pool if i != j and lib.artists[i] & lib.artists[j]]
        artists.sort(key=lambda j: -songs[j]['count'])
        common = lambda j: len(set(seed.get('tags', [])) & set(songs[j].get('tags', [])))
        tags = [j for j in pool if i != j and songs[j]['lang'] == seed['lang'] and common(j)]
        tags.sort(key=lambda j: (-common(j), -songs[j]['count']))
        ranks = {'artist': artists, 'tags': tags, 'offline': lib.rank(i, pool)}
        if matrix is not None:
            ranks['qwen'] = sorted((j for j in pool if i != j), key=lambda j: -matrix[i,j])
            ranks['hybrid'] = lib.rank(i, pool, matrix)
        rows.append(dict(seed=seed['name'], expected=songs[target]['name'],
            top4={k:[songs[j]['name'] for j in v[:4]] for k,v in ranks.items()}))
    hits = {k:sum(r['expected'] in r['top4'][k] for r in rows) for k in rows[0]['top4']}
    return dict(candidates=len(pool), queries=len(rows), hits=hits, rows=rows)


def run(stage, free):
    data = datalayer.build_song_payload()
    lib = Library(data['songs'], data['dates'])
    pairs = json.loads((REPORT / 'pairs.json').read_text('utf8'))
    sample = sorted(lib.ids[n] for pair in pairs for n in pair[:2])
    assert len(set(sample)) == len(sample) == 30
    full = list(range(len(lib.songs)))
    if stage == 'offline':
        for name, pool in [('pilot',sample), ('full',full)]:
            result = evaluate(lib, pairs, pool)
            print(name, result['hits'])
            save(REPORT / ('offline-' + name + '.json'), result)
        return
    if not free:
        raise RuntimeError('Confirm daily base allowance only with --base-only.')
    import numpy as np
    gate = CACHE / 'pilot-pass.json'
    signature = digest([lib.key, pairs, Path(__file__).read_text('utf8'),
                        (ROOT / 'scripts/sitegen/radio.py').read_text('utf8')])
    if stage == 'full' and (not gate.exists() or json.loads(gate.read_text()) != signature):
        raise RuntimeError('Run and review a passing pilot first.')
    pool = sample if stage == 'pilot' else full
    vectors, costs = load_vectors([lib.texts[i] for i in pool])
    x = np.asarray(vectors, dtype=np.float32)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    sub = x @ x.T
    matrix = np.zeros((len(full),len(full)), dtype=np.float32)
    matrix[np.ix_(pool,pool)] = sub
    result = evaluate(lib,pairs,pool,matrix)
    result.update(model=MODEL, dimension=DIM, usage=costs, key=lib.key)
    save(REPORT / ('amd-' + stage + '.json'), result)
    hits = result['hits']
    print(stage, hits, costs['prompt_tokens'], 'input tokens in cache')
    if hits['hybrid'] < max(hits['artist'],hits['tags'],hits['offline']):
        raise RuntimeError('Quality gate failed. Preserve static fallback and review misses.')
    if stage == 'pilot':
        save(gate, signature)
    else:
        save(DATA / 'radio_neighbors.json', dict(key=lib.key, model=MODEL,
             neighbors=[lib.rank(i, full, matrix) for i in full]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('stage', choices=['offline', 'pilot', 'full'])
    parser.add_argument('--base-only', action='store_true')
    args = parser.parse_args()
    try:
        run(args.stage, args.base_only)
        if args.stage != 'offline':
            save(CACHE / 'resume.json', dict(stage=args.stage, status='completed',
                 next='review pilot, then full' if args.stage == 'pilot' else 'review full, then rebuild'))
    except RuntimeError as exc:
        if args.stage != 'offline':
            save(CACHE / 'resume.json', dict(stage=args.stage, status='stopped',
                 reason=str(exc), cached_batches=len(list(CACHE.glob('batch-*.json')))))
        raise SystemExit(str(exc))
    except (KeyError, TypeError, ValueError, OSError):
        if args.stage != 'offline':
            save(CACHE / 'resume.json', dict(stage=args.stage, status='check usage and cache'))
        raise SystemExit('Unexpected data or storage error. Review cache and /usage before retrying.')
