"""Local writer lock, isolated build, and recoverable replacement of a submission."""
from contextlib import contextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
import hashlib
import json
import os
import re
import shutil

FILES = ('data/song_data.json', 'data/song_ids.json', 'data/sui_song_list_complete.json',
         'data/request_stats.json', 'data/submission_log.json',
         'data/song_bilibili_map.json', 'docs/robots.txt', 'docs/sitemap.xml', 'docs/index.html')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.exists() else None


def replace_file(dst, content):
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = NamedTemporaryFile(dir=dst.parent, delete=False)
    try:
        with tmp as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp.name, dst)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


@contextmanager
def writer(root):
    state = root / '.submission'
    state.mkdir(exist_ok=True)
    with (state / 'lock').open('a+b') as handle:
        try:
            if os.name == 'nt':
                import msvcrt
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as e:
            raise RuntimeError('已有录入在执行，请稍后重试') from e
        yield state


def recover(root, state):
    journal = state / 'pending.json'
    if not journal.exists():
        return False
    changes = json.loads(journal.read_text('utf8'))
    # Never undo a subsequent manual change to any member of the group.
    for name, (old, new) in changes.items():
        if name not in FILES and not re.fullmatch(r'data/clips/clips_\d{4}-\d{2}-\d{2}\.json', name):
            raise RuntimeError('待恢复路径异常')
        if digest(root / name) not in (old, new) or (old and digest(state/'old'/name) != old):
            raise RuntimeError(f'{name} 已被修改或备份缺失，请核查 .submission 后再恢复')
    for name, (old, _) in reversed(list(changes.items())):
        if old is None:
            (root / name).unlink(missing_ok=True)
        elif digest(root / name) != old:
            replace_file(root / name, (state/'old'/name).read_bytes())
    journal.unlink()
    return True


def publish(root, state, stage, original):
    changes = {}
    for name, old in original.items():
        if digest(root / name) != old:
            raise RuntimeError(f'录入期间 {name} 已更改，未覆盖')
        new = digest(stage / name)
        if new is None or old == new:
            continue
        if old:
            replace_file(state/'old'/name, (root/name).read_bytes())
        changes[name] = (old, new)
    if not changes:
        return
    journal = state / 'pending.json'
    replace_file(journal, json.dumps(changes).encode())
    try:
        for name in changes:
            replace_file(root / name, (stage / name).read_bytes())
        journal.unlink()
    except BaseException:
        recover(root, state)
        raise


def link_or_copy(src, dst):
    # Covers and wall images are read-only build inputs.
    try:
        os.link(src, dst)
    except OSError:
        shutil.copyfile(src, dst)


@contextmanager
def staged(root, state, cache, rebuild):
    with TemporaryDirectory(dir=state) as temp:
        stage = Path(temp)
        original = {n: digest(root/n) for n in (*FILES, cache)}
        (stage/'data').mkdir()
        for path in (root/'data').glob('*.json'):
            shutil.copyfile(path, stage/'data'/path.name)
        shutil.copytree(root/'scripts', stage/'scripts', ignore=shutil.ignore_patterns('__pycache__'))
        (stage/'docs').mkdir()
        if rebuild:
            for folder in ('covers', 'wall'):
                rel = 'docs/assets/' + folder
                if (root/rel).is_dir():
                    shutil.copytree(root/rel, stage/rel, copy_function=link_or_copy)
        yield stage, original
