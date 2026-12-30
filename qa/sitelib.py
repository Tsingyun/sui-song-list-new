# -*- coding: utf-8 -*-
"""v4 升级的测试支撑库：自带静态服务（随机空闲端口）+ 页面稳定判据。

沿用原仓库 `_sitelib.py` 的思路，路径改为相对本副本：
    qa/sitelib.py  →  ROOT = 副本根目录，DOCS = ROOT/docs

为什么不写死端口：Windows 的 excluded port range 会让固定端口直接
PermissionError [WinError 10013]。这里 bind(('127.0.0.1', 0)) 由系统分配。
"""
import functools
import http.server
import io
import os
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, 'docs')

# 无头 Chromium 要跑 WebGL（音乐馆）必须走软件渲染
GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']

VIEWPORTS = {
    'narrow': {'width': 320, 'height': 700},
    'desktop': {'width': 1440, 'height': 900},
    'tablet': {'width': 820, 'height': 1180},
    'mobile': {'width': 390, 'height': 844},
}

# 全站路由及需要参数的代表性落点
ROUTES = [
    ('home', '#/'),
    ('live', '#/live/2026-12-27?at=setlist'),
    ('review', '#/review?y=2024'),
    ('radio', '#/radio'),
    ('grooves', '#/grooves'),
    ('me', '#/me'),
    ('songs', '#/songs'),
    ('frequent', '#/frequent'),
    ('languages', '#/languages'),
    ('artists', '#/artists'),
    ('insights', '#/insights'),
    ('requests', '#/requests'),
    ('about', '#/about'),
    ('song', '#/song/%E6%B5%81%E6%B2%99'),
]


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):   # noqa: A003
        pass

    def list_directory(self, path):
        self.send_error(403, 'Directory listing disabled')
        return None


class _Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        pass


def serve(docs=None):
    docs = docs or DOCS
    if not os.path.isdir(docs):
        raise SystemExit('docs 目录不存在：%s（先跑 python -X utf8 scripts/build_site.py）' % docs)
    handler = functools.partial(_QuietHandler, directory=docs)
    srv = _Server(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d/index.html' % srv.server_address[1]


def setup(argv=None):
    """返回 (base_url, server_or_None)。argv[1] 是 http 地址时尊重它。"""
    argv = sys.argv if argv is None else argv
    if len(argv) > 1 and argv[1].startswith('http'):
        return argv[1].rstrip('/'), None
    srv, url = serve()
    return url, srv


SETTLED = ("() => { var v = document.getElementById('view');"
           " return !!v && v.children.length > 0 && !v.classList.contains('view-out'); }")


def goto(page, url, timeout=30000):
    page.goto(url, wait_until='domcontentloaded', timeout=timeout)
    page.wait_for_function(SETTLED, timeout=timeout)


def settle(page, timeout=10000):
    page.wait_for_function(SETTLED, timeout=timeout)


def hush_stdout():
    """Windows 控制台 GBK 下打印 ✔/—/中文会炸，统一转 UTF-8。"""
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    return sys.stdout


class Report:
    """极简断言收集器：跑完统一打印，避免中途刷屏。"""

    def __init__(self, title):
        self.title = title
        self.rows = []

    def ok(self, cond, label, detail=''):
        self.rows.append((bool(cond), label, detail))
        return bool(cond)

    def summary(self):
        bad = [r for r in self.rows if not r[0]]
        print('\n' + '═' * 66)
        print('%s —— %d/%d 通过' % (self.title, len(self.rows) - len(bad), len(self.rows)))
        for good, label, detail in self.rows:
            print('%s %s%s' % ('✔' if good else '✘', label,
                               ('  · ' + detail) if detail else ''))
        print('═' * 66)
        return len(bad) == 0
