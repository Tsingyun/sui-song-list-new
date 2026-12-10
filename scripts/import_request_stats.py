# -*- coding: utf-8 -*-
"""已停用（2026-12-11）：禁止用旧项目数据覆盖主站点歌数据。

背景：本站（sui-song-list-new）现为点歌数据的唯一权威来源。旧项目
Tsingyun/sui-song-stats 已归档，其 song_data_processed.json 停留在 2026-07
的旧快照，一旦导入会整体覆盖 data/request_stats.json，回滚数月数据。

本脚本保留仅为历史占位与来源追溯，调用一律拒绝，不读取任何参数、
不写入任何文件。点歌数据的唯一合法更新入口是 scripts/process_submission.py。
"""
import sys

RETIRED_MESSAGE = """\
[已停用] import_request_stats.py 于 2026-12-11 永久停用，拒绝执行。

本站 sui-song-list-new 是点歌数据的唯一权威来源；旧项目 sui-song-stats
已归档，其历史快照不得覆盖本站数据。本脚本不会读取参数、不会写入任何文件。

合法的点歌更新方式：
  python -X utf8 scripts/process_submission.py --date YYYY-MM-DD \
      --songs "歌A,歌B" --audiences "观众1,观众2"
（无点歌人用空串表示自决演唱；详见 AGENTS.md §3.5）
"""


def main():
    print(RETIRED_MESSAGE, file=sys.stderr)
    sys.exit(2)


if __name__ == '__main__':
    main()
