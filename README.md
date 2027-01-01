# 岁己SUI 歌单档案 · v5.5.0

查找[岁己SUI](https://space.bilibili.com/1954091502)唱过的歌，按日期还原一场直播的歌单，或对照同一首歌在不同年份的录播。

**[进入档案](https://suijisui.uk/)** · [完整歌单](https://suijisui.uk/#/songs?section=list) · [三首跨年导听](https://suijisui.uk/#/?guide=1) · [年度回顾](https://suijisui.uk/#/review?y=2024) · [如何补充资料](CONTRIBUTING.md)

![岁己SUI 歌单档案首页](docs/screenshot.png)

## 岁己的房间

首页舞台左上可进入海岸录音室，转动唱片、近看乐谱、翻看书架或在窗前听雨。海湾日落与月夜共用一套窗景，唱片和木饰面会随视角反光。支持鼠标和触控，声音默认关闭。详见[本地预览、构建与实测](room/README.md)。

![海岸录音室 09 · Blender 渲染](docs/room/poster.jpg)

## 从哪里开始听

- **找一首歌**　按 Ctrl / Cmd + K 搜索歌名、译名、作品或原唱。打开 [First Love](https://suijisui.uk/#/song/First%20Love)，可以按演唱日期挑选录播。
- **重温一场直播**　首页向下滚动一次就会自动播完开场动画，停在「最近演唱」。开启系统的减少动态效果后会直接进入列表。也可以直接看 [2026 年 12 月 27 日歌单](https://suijisui.uk/#/live/2026-12-27?at=setlist)。
- **回听某一年**　年度回顾优先播放所选年份的版本。当年没有录播时，由你选择是否换到其他年份。
- **发现新歌**　试试首页的盲盒抽歌，或从[语义电台](https://suijisui.uk/#/radio)挑选相近的歌曲。电台使用预先计算的推荐结果，缺少相关数据时使用歌曲元信息。
- **保存喜欢的歌**　在[我的档案](https://suijisui.uk/#/me)管理收藏和备份。个人记录保存在当前浏览器，换设备或清理浏览器数据前请先导出。

## 浏览曲库

[完整歌单](https://suijisui.uk/#/songs?section=list)支持列表和唱片两种视图，可按演唱频率、语言、原唱和标签筛选。列表中的专辑封面与歌名、译名和标签整体居中对齐。

歌曲详情页可直接加入想听清单，播放和快速试听会跳过已确认下架的录播。封面配色随页面离线提供。维护者更新封面后可用安装了 Pillow 的 Python 运行 `python scripts/sample_sleeves.py`，再正常构建。

![完整歌单的列表视图，展示专辑封面、译名、标签和最近演唱日期](docs/song-list.png)

[按语言浏览](https://suijisui.uk/#/languages) · [按原唱浏览](https://suijisui.uk/#/artists) · [常唱歌曲](https://suijisui.uk/#/frequent) · [点歌记录](https://suijisui.uk/#/requests) · [数据洞察](https://suijisui.uk/#/insights)

## 收录范围

演唱记录覆盖 **2022-09-04 至 2026-12-27**。

| 项目 | 数量 |
| --- | ---: |
| 收录歌曲 | 1,179 首 |
| 演唱次数 | 3,504 次 |
| 有演唱记录的日期 | 919 天 |
| 已匹配录播的歌曲 | 936 首 |
| 录播片段 | 2,769 段 |
| 点歌记录（自 2024 年 6 月起） | 935 条 |

同一天开播多场只计一个演唱日。同一首歌在当天唱了两次，有凭据时两次都计入演唱次数。场次信息用于核对直播时间，能否回听取决于是否匹配到录播片段。

## 本地运行与维护

在仓库根目录用 Python 运行以下命令。核心构建只依赖标准库。

```sh
python -X utf8 scripts/audit_catalog.py
python -X utf8 scripts/build_site.py
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

访问 [本地预览](http://127.0.0.1:8000/)。GitHub Pages 从 `main` 分支的 `docs/` 发布。修改界面时请编辑 [站点源码](scripts/sitegen/)，再重新构建，直接修改生成的 `docs/index.html` 会在下次构建时被覆盖。

**录入演唱记录**时，先按[维护指南](AGENTS.md)准备 TSV，替换下面的文件名和批次来源，检查预演结果后再去掉 `--dry-run`。

```sh
python -X utf8 scripts/process_submission.py --tsv input.tsv --source 直播-20261229 --dry-run
```

点歌记录统一维护在 [data/request_stats.json](data/request_stats.json)。请勿运行已停用的 `import_request_stats.py`。发布前检查数据、页面入口和截图，受影响的 README 内容随网站一起更新。

[构建说明](REBUILD_NOTES.md) · [界面设计](DESIGN.md) · [浏览器回归测试](qa/) · [数据变更记录](DATA_CHANGELOG.md) · [旧版 README 与完整开发日志](https://github.com/Tsingyun/sui-song-list-new/blob/33c3355f7fb9d795f5bf6c5c3d37e38251481ae8/README.md)

## 数据来源与致谢

- 歌曲基础数据：[suijisui.space](https://www.suijisui.space)（[PQL87/sui-song-list](https://github.com/PQL87/sui-song-list)）
- 演唱日期：suijisui.space + 本地统计表（2024-06 起以本地表为准）
- B站录播：岁己SUI 的投稿合集（标题归一化多策略匹配）
- 点歌数据：本站 `data/request_stats.json` 为唯一权威（旧项目 Tsingyun/sui-song-stats 已归档，仅供历史追溯）
- [岁己SUI](https://space.bilibili.com/1954091502) — 小岁小岁我们喜欢你
- 部分直播场次参考 [岁己直播回顾](https://www.suiji.site/?tab=records)

## 友情站点

- [岁己按钮](https://button.suiji.site/) — button.suiji.site

## License

[MIT License](LICENSE)
