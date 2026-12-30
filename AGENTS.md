# AGENTS.md — 岁己SUI 歌单项目工作手册

> 本文档是给 AI Agent 阅读的项目手册：项目架构、数据约定、构建流程、业务规则、已知坑点。
> 新接手的 Agent 应先通读本文档与 `REBUILD_NOTES.md`，再开始工作。
>
> **设计规范在 `DESIGN.md`**：颜色语义与面积纪律、字体分工、字号跨度、间距网格、
> 组件规矩、动效时长与分层、各页视觉定位、以及**已被否决的方案**（提之前先看一遍）。
> 本文管「怎么改不出事故」，`DESIGN.md` 管「为什么长这样」。

---

## 1. 项目概述

为 B站虚拟主播 **岁己SUI**（UID: 37441530）打造的演唱档案网站，**v3.0 全新重制版**。

- **GitHub 仓库**: https://github.com/Tsingyun/sui-song-list-new
- **线上地址**: https://suijisui.uk （镜像 https://tsingyun.github.io/sui-song-list-new/）
- **部署**: GitHub Pages，从 `main` 分支 `docs/` 目录
- **形态**: 单文件 HTML（~1.69MB，随曲库增长），CSS/JS/数据全部内嵌，无运行时框架
- **视觉**: v3 基线是「场刊 / 档案簿」编辑风；**v5（2026-12-05 已合并上线）已换成
  「纸面档案 × 舞台黑场」双版面**，见 §4 规则 28–35 与 `REDESIGN_PLAN.md`
- **数据规模**: 1,172 首歌 / 3,457 次演唱 / 922 首录播匹配 / 913 条点歌记录（2024-06 起）
- **外部依赖**: 前端仅 Google Fonts CDN；XLSX 导出用 SheetJS CDN（点击时惰性加载）；无图表库

---

## 2. 项目结构

```
sui-song-list-new/
├── AGENTS.md / README.md / REBUILD_NOTES.md
├── .github/workflows/rebuild.yml       push data/ 或 scripts/ 时自动重建并提交 docs/index.html
├── data/
│   ├── song_data.json                  核心歌曲库（stats/tier/lang_counts 为冗余字段，构建时重算）
│   ├── song_bilibili_map.json          matches[歌名] = [{bvid,title,duration,date}]
│   ├── sui_song_list_complete.json     源站原始数据（date_list 是逐日演唱日期的唯一来源）
│   └── request_stats.json              点歌主源（raw_data/live_dates/user_uids），本站唯一权威，不再来自旧项目
├── scripts/
│   ├── build_site.py                   构建入口（Actions 固定调用此路径）
│   ├── import_request_stats.py         [已停用 2026-12-11] 仅历史占位，调用一律拒绝、不写数据
│   ├── add_songs.py                    加歌 CLI（自动更新 count/last/complete 表并重建）
│   ├── match_songs.py / fetch_bilibili.py / match_tags.py / apply_tags_fast.py
│   ├── audit_*.py / fix_*.py / rebuild_final.py   数据审计与修复工具
│   └── sitegen/                        新构建器（纯标准库，见 §4）
└── docs/                               GitHub Pages 部署目录（产物，勿手改）
    ├── index.html / CNAME / screenshot.png
```

---

## 3. 数据文件与规则

### 3.1 `data/song_data.json`

持久引用由 `data/song_ids.json` 分配。新歌通过统一入口在末尾追加，编号不得重排、复用或按榜单重算。
改名保留编号，将原名追加到该条目的 old 数组，同时核对日期、点歌、录播、系列和封面映射。停用用 name=null 保留位置。
历史同名或拆分需人工审核，不能将检索别名直接写作旧名。已冻结的旧名清单在 qa/legacy_song_names.json。
带 sid 的链接及备份按编号解析，无编号才走旧名。运行 `python -X utf8 qa/check_archive.py` 检查兼容性。

录播核查写入 data/clip_checks.json，以 BV 为键，值包含 date（YYYY-MM-DD）和 state。
ok 表示抽查可访问，timeout 表示无法确认，gone 只在明确下架后使用，restored 表示复核恢复。缺省为未核验。
请保留原始标题、链接和演唱日，不将登录要求、风控或超时判作下架。

每季度用 `python -X utf8 scripts/archive_snapshot.py 新文件.zip` 在本地导出并演练恢复。
仅对可信本机快照执行 `python -X utf8 scripts/archive_snapshot.py 文件.zip --verify --media-root 本地素材仓库根目录`。
快照不含浏览器私人档案、原始音视频和独立图片字体。保留对应本地资产副本，另在我的档案中导出个人备份。

每首歌：`name / translated / artist / lang / count / tier / first / last / tags`。
- `stats`、`tier`、`lang_counts` 是冗余字段——构建时从 songs 数组重算，手改无效
- `artist` 标注**原唱**（Vocaloid 曲写成 "P主/歌姬"，P主在前）
- 已知数据事实：`鳥の詩` 存在两条（日语版/中文版条目，都保留）；`群青` 无 first/last；
  `count` 分布 1–19

### 3.2 日期数据

- 逐日日期**只来自** `sui_song_list_complete.json` 的 `date_list`（"2022/9/4，…"）
- 构建期归一化为 `YYYY-MM-DD` 并过滤年份 <2022 的垃圾数据（旧版 1901 填充）
- 热力图/趋势只统计 ≥ 2022-09
- `add_songs.py` 加歌时会同步追加 complete 表，保证热力图覆盖

### 3.3 录播匹配（bili）

- 构建期把 `song_bilibili_map.json` 按歌名合并进歌曲；键与歌名均做**波浪号归一化**
  （U+301C/U+FF5E → U+007E），否则「真夜中のドア〜Stay With Me」这类歌会丢录播
- 匹配率 905/1170；未匹配的歌播放按钮显示为「B站搜索」跳转

### 3.4 点歌数据（request_stats.json）

主源字段：`raw_data`（{date, song, audience} 三元组）、`live_dates`（含纯主播场）、
`user_uids`、`data_version`。**所有榜单/占比/🔥/等级等一律在构建期从 raw_data 派生，
禁止手补**（stats 仓库的历史教训：手补数据曾严重漂移）。

**唯一权威与隔离规则（2026-12-11 固化）**：本站是点歌数据的唯一权威来源，
旧项目 sui-song-stats 已归档，其 song_data_processed.json 为旧快照，禁止导入/覆盖本站数据。
`import_request_stats.py` 已永久停用（调用即退出码 2、不读写任何文件）。
点歌数据的唯一合法更新入口是 §3.5 的 `process_submission.py`，更新方式：

```bash
python -X utf8 scripts/process_submission.py --date 2026-12-10 \
    --songs "画沙,成全" --audiences "KorokkeSUI-3-,,"
python -X utf8 scripts/build_site.py   # 通常 process_submission.py 已含重建，可省略
```

### 3.5 点歌提交即触歌切匹配（process_submission.py）

每次"接收到歌曲名"（点歌提交）走统一编排 `scripts/process_submission.py`，把加歌、点歌数据、
**歌切匹配**、重建串成一步，agent 直接调它即可（不要再手动分步拼 add_songs + 内联改 request_stats）。

```bash
# TSV（首行列日期，后续行复用；第三列=点歌人，缺省=岁己自决演唱）
python -X utf8 scripts/process_submission.py --tsv-text "2026年9月20日	太陽と向日葵	Vaserkia
听见下雨的声音	人活着是为了02
君が生まれた日"
# 或显式传参：audiences 与 songs 对齐，空串=自决演唱
python -X utf8 scripts/process_submission.py --date 2026-09-20 --songs "歌A,歌B" --audiences "观众1,,"
```

先预演，核对后去掉 `--dry-run` 录入。建议固定 `--source`，按非空、非注释的数据行从 1 编号。

    python -X utf8 scripts/process_submission.py --tsv input.tsv --source 直播-20261229 --dry-run

- 同一批次重放零新增。漏行、改行或重新排序均要先核对原批，不能通过换批号来更正已有记录。未指定来源时，单曲用日期与规范名，多行用首日作为默认批号，同天分批请显式区分来源。
- 日期按实际公历日期校验，完整歌名中含逗号用 TSV。相同日、相同歌只记一个演唱日。确有第二次演唱时，按行提供可核凭据，例如 `--repeat "4=录播BV号 01:23:45"`，同时指定来源。总次数增加，逐日表仍按天去重，请求三元组仍防重。
- 无点歌人时留空。新歌的原唱和语言需核对；未提供时沿用原空原唱、默认中文。旧日期、点歌人或来源冲突先复核，不自动合并或用另一张表覆盖。
- `data/submission_log.json` 由首次有效提交创建，随源数据一起保存。只填公开来源标识，勿写本地路径、私密账号或凭据。站点不嵌入批次日志。
- 构建和匹配在临时副本中进行，发布文件前会检查并发改动。异常时回滚，进程被强制关闭后先执行 `python -X utf8 scripts/process_submission.py --recover` 或直接重试原批。恢复前保留 .submission/，如已有手改冲突须先核对备份。旧 add_songs 命令共用同一防重与恢复流程，日常使用统一入口。
- 离线回归用 `python -X utf8 qa/test_submission.py`。
- 用 `python -X utf8 scripts/audit_catalog.py --report review.tsv` 复算核查表。对照 `qa/catalog_baseline.tsv` 检查新增项，按歌曲比较次数差额，扣除已登记的重唱。未核实的历史差异保留原值，禁止自动覆盖基线。确认证据后单独审核对应行，已解决的标记从基线移除。核查表不含点歌人。
- 同一 BV 挂多首歌时，匹配脚本保留现状并跳过自动补全。核对标题、分段和时间点前不合并。专辑只按确认封面记录中的来源与发行编号关联，跨来源需另行核对，详见 `practice/STATUS.md`。

流水线四步（脚本内已固化，勿拆回手改）：
1. 在隔离副本里用 `submission_plan.py` 统一更新 `song_data`（count+1/last）+ `sui_song_list_complete`（热力图逐日记录）
2. `request_stats`：有点歌人 → `raw_data` 追加 `{date,song,audience}`（幂等）；**自决演唱（无点歌人）不入 raw_data**，
   但演出日仍进 `live_dates`
3. **歌切匹配分两步（2026-12-07 起，用户明确要求「提交时顺便搜前几日歌切」）**：
   - 3a 选日期**严格早于**提交日的最新一份 `data/clips/clips_<date>.json` 缓存离线跑 `match_clips.py`
     （ISO 字符串比较 `<`）；无缓存则跳过并提示，不降级为实时抓取
   - 3b **主动抓最新 3 页歌切再幂等匹配一遍**（`--save-clips data/clips/clips_<今天>.json
     --max-pages 3`）。**B站歌切常比直播晚 1~2 天才上传**，只看旧缓存必然漏掉前几批的歌切；
     实测 2026-12-07 一次补回 14 条（含 12-04 / 12-02 / 11-30 三批）。
     抓取失败只打 WARN、不中断提交；当日尚未上传的仍交给每日抓取补，已上传的顺带命中不会重复入库
   - 纯离线回归加 `--no-clip-fetch`；缺 playwright 时自动退回 `py -3.10`，再没有就跳过
4. `build_site.py` 重建 → 首页「最近演唱」由 `complete` 在构建期派生（`datalayer.build_song_payload`
   的 `recent`），随 complete 更新自动同步，无需单独处理

**每日歌切抓取（直播归档后在本地跑，生成缓存并同步匹配）**：

```bash
python -X utf8 scripts/match_clips.py --save-clips data/clips/clips_$(date +%F).json
```

此命令既把当日 raw clips 存进 `data/clips/clips_YYYY-MM-DD.json`（供后续提交离线比对），
也顺手把当日 clip 匹配进 `song_bilibili_map.json`。`data/clips/` 已被 .gitignore 忽略（缓存为中间产物，
只提交匹配结果 `song_bilibili_map.json`）。（命令行里的 `$(date +%F)` 是 Git Bash 语法，
Windows 下直接写当天日期即可。）

验收：`qa/check_clip_backfill.py`（16 项）—— 命令形状 / 失败只 WARN 不中断 /
`--no-clip-fetch` 开关 / 临时副本联网补搜与同一缓存重放，三首歌的 12-06 歌切仍在。

---

## 4. 构建器（scripts/sitegen/）

```
build_site.py ──► sitegen.builder.build()
                    ├─ datalayer.build_song_payload()   歌曲域：合并bili、展开日期、聚合统计
                    ├─ reqstats.build_request_payload() 点歌域：榜单/占比/🔥/等级/冠军/趋势/热力
                    └─ 骨架 skeleton.html + 内联 CSS/JS + 注入 window.SUI
```

- **零第三方依赖**（Actions 环境无 pip install）
- **整包 JS 语法守卫**：写产物前用 `node --check` 校验拼接后的 bundle（`check_js_syntax()`）。
  单文件都合法、拼起来仍可能不合法 —— 典型是相邻字符串漏写 `+`（JS 没有隐式拼接），
  会抛 `Unexpected string`，主 bundle 一行都不执行、整站空白，而构建本身不报错。
  node 不在 PATH 上时只警告、不阻断（Actions 与无 node 机器都还能构建）
- 输出确定性：数据里不含时间戳，重复构建 diff 稳定
- JSON 注入时转义 `</`、U+2028/2029，防止提前闭合 script 标签
- 前端源码按序拼接（**顺序是硬约束，改之前先看规则 33**）：
  `domain.js → core.js → fx.js → palette.js → card.js → page.js → components.js →
  view-home/songs/song/live/catalogs/insights/requests/about/me/review.js → app.js`
  （domain = 纯函数域层；core = hash 路由/工具；fx = 动效引擎；palette = 检索/想听/队列；
  card = Canvas 分享卡片；page = 表格页公用件；components = 播放器/弹层/导出/页脚；
  view-* = 十个视图；app = 启动）
- **可配置常量集中在 `builder.py` 顶部**：`BILI_SPACE_URL`（左上角品牌位外链 → B站空间，
  骨架里是 `__BILI_SPACE_URL__` 占位）、`HERO_ART`（首页立绘轮换候选）。改这两处即可，
  不要散落硬编码到前端源码
- **首页「盲盒抽歌」与点歌页「点歌速览」的滚动带**：原首页右下角的「点歌速览」已移除，
  改为首页「盲盒抽歌」（池子纵向滚动 + 抽取按钮），原速览以横向滚动带的形式迁到点歌页；
  配套的 `lockHeight()` 锁高逻辑随之删除（滚动展示不存在「切换时高度变化」这个问题了）。
  滚动完全由 CSS 完成（`components.css` 的 `.marquee`）：内容原样复制一份，轨道匀速位移 −50%，
  因为轨道尺寸正好是一份内容的两倍，所以是无缝的、且不需要任何 JS 定时器。
  **改之前必读两条约束**：① 一份内容的尺寸必须精确可算 —— 垂直版靠固定行高（`--mq-row`），
  水平版靠 `.marquee-group` 的 `padding-right` 把组间距也计入一份（卡片宽度用 `flex-basis`
  写死，别改成自动宽度）；② 容器尺寸必须固定（垂直版 `--mq-h`），高度不随内容变化是它
  不产生布局抖动（CLS）的唯一前提

### 业务规则（改代码前必读，规则原文见 REBUILD_NOTES.md §4）

1. **统计口径**：frequent ≥5 / occasional 2–4 / once =1；performances = Σcount
2. **点歌占比**：分母 = 完整榜单总点歌数，**0.1% 粒度向下取整 + 最大余数法分配余数**，
   总和严格 100%；不得把余数全压到最后一项（旧版整数粒度 + 末项独吞导致 2 次点歌显示 0%、
   点 1 次却显示 24%），也不得在截断视图上重新归一化（旧版 Top10 补齐导致占比虚高，
   2026-07-22 被否决）。唯一实现在 `reqstats.py` 的 `floor_shares()`
3. **🔥 连续点歌**：月内把「有点歌的日期」排成序列，同观众在连续请求日都点过 = 一段 streak
   （长度 ≥2）；**纯主播日透明**（当天无任何点歌则不中断）；不跨月；🔥 数 = 场次 − 1（至少 1）
4. **观众等级**：1–5 级阈值 11/31/61/100；**月度冠军 👑**：仅当某人**显著领先**时才产生——① 唯一第一（并列则无人戴冠）② 榜首 ≥ 2 次（只被点 1 次不算）③ 显著领先：榜首 ≥ 2×次高 **或** 领先次高 ≥ 2 次。故「2 次 vs 其余各 1 次」是冠军，而「全员 1 次」「5 vs 4」「11 vs 11」都不是（该月一个皇冠都不显示）。判定唯一实现在 `reqstats.py` 的 `month_champions()`，月度榜与「最近 15 天」共用，前端只读结果不自行重算。**跨月冠军不使用本判定**——它用 `month_leader()`（该月唯一第一），见下方第 24 条
5. **榜单排序**：count 降序、名字并列 tiebreak（stats 站用拼音，本站无新增依赖用名字序）
6. **首页立绘随机轮换**：候选清单唯一维护点是 `builder.py` 的 `HERO_ART`（放图到
   `scripts/sitegen/assets/` + 清单加文件名，构建时自动拷贝并注入 `window.SUI.heroArt`）；
   前端 `view-home.js` 用 sessionStorage 保证同会话不与上一张重复；`.hero-figure img`
   固定 `aspect-ratio: 1080/2338` + `object-fit: contain`，换不同比例的图也不会跳动；
   图片全部失效时隐藏图片并保留光环/铭文。清单第一项即加载失败兜底图，建议放全身立绘
7. **岁己符号系统（v3.6）**：全站的岁己元素**不要在视图里零散写样式**，统一走
   `scripts/sitegen/assets/css/sui.css`（唯一维护点，改一处全站生效）：
   - 行内符号：`.sui-halo`（光环，角色签名）/ `.sui-star`（四芒星）/ `.sui-bird`
     （银喉长尾山雀＝种族本体，遮罩剪影、颜色随 `color` 走）/ `.sui-cookie`（饼干＝粉丝名）/
     `.sui-sakura`（樱花）/ `.sui-chili`（辣椒＝三餐无辣不欢）；尺寸按 `em`，跟随字号缩放
   - 承载件：`.sui-watermark`（页面水印）/ `.sui-note`（区块注脚）/ `.sui-perch`（栖枝）/
     `.sui-facts`（角色署名条，纸底用 `--paper` 变体）/ `.sui-spark`（星屑）/
     `.empty::before` 与 `.list-empty::before`（空状态小鸟，**一处规则覆盖全站空态**）
   - **水印由路由层注入**：`core.js` 的 `decoratePage()` 在 `renderCurrent()` 里往 `.view`
     插首个节点，因此**新增视图自动获得水印**，视图自己不用管；每页差异只由
     `.sui-watermark[data-page="路由名"]` 变体（尺寸/位移/倾角）决定
   - **两处硬约束（都踩过，别再破）**：① 基础规则 `right` 必须 ≥ 0，负值会让绝对定位元素
     撑出 `.view`（`.view` 已建层叠上下文 + `z-index:0`，水印 `z-index:-1` 稳沉内容下）
     在窄屏产生横向滚动条 —— 这也是「忘记登记新页面」时的兜底；② `<=640` 断点必须给
     `.sui-watermark[data-page]` 加 `transform:none`，因为 `106×49` 转 3° 后包围盒宽
     108.4px，会比 `right:0` 的锚点多出 1~2px 撑宽文档（实测 frequent/artists/insights/about
     各 +1~2px，v3.6 已修）。**改水印尺寸或角度后必须复跑横向溢出检查**
   - 素材：`assets/sui-bird.png`（遮罩剪影源，同时供空状态与栖枝）、
     `assets/sui-portrait.webp`（关于页角色档案照，480×720 含 alpha，由立绘裁切）。
     新增素材要同时加进 `builder.py` 的拷贝清单
   - 关于页「角色档案」的设定全部可溯源（种族/出道 2022.09.04/生日 2.05/粉丝名 饼干岁/
     代表色 #87EAFF·#DA5D77），**改文案前先核对公开资料，不要凭印象写**
8. **层级梯子：顶栏永远可点（v3.7.1，踩过的坑）**：`.site-head` 的 `z-index` 必须高于所有
   **页面级浮层**（弹层遮罩 900 / 彩蛋 905 / 侧栏 880 + 遮罩 870 / 播放器 800），现值 **910**；
   完整梯子写在 `layout.css` 顶部 `.site-head` 的注释里，**动任何一层的 z-index 都要回去对一遍**。
   理由：遮罩铺在顶栏之上时，点在导航上的事件会被遮罩接走 —— 弹层只是被关掉、页面并不跳转，
   用户看到的就是「点了没反应」（实测：点歌页打开观众弹层后，8 个标签**全部**失效）。
   配套四条不可拆：
   - 弹层本体要因此让位：`.modal` 的 `max-height` 含 `calc(100vh - 2 * var(--head-h) - 1rem)`，
     保证居中后上缘不躲到顶栏下面（否则 ✕ 被顶栏盖住点不到）
   - 播放器拖拽下界用 `headHeight() + 8`，不能用 8 —— 否则能把播放器拖到顶栏带上压住导航
   - 视图自己的全屏浮层（如点歌页彩蛋）不属于弹层体系，`closeAllModals()` 收不到，
     必须在 `C.onRoute()` 钩子里清掉，否则换页后它盖在新页面上，同样表现为「点标签没反应」
   - `--head-h`（顶栏实测高度）由 `components.js` 的 `syncHeadHeight()` 在加载 / resize /
     字体就绪时写回；语言页锚点条 `.lang-anchor` 与弹层都引用它，**不要再写死 3.6rem 这类常数**
9. **窄屏导航必须够得到**：`.site-nav` 是横向滚动条（`overflow-x:auto`），`<=640` 已把
   `scrollbar-width` 放成 `thin` 并把 `::-webkit-scrollbar` 从 `display:none` 改回来 ——
   否则鼠标用户既看不出可滚、也滚不动，溢出到视野外的标签等于「点了没反应」
   （实测修改前 480px 起、360px 时 8 个标签有 4 个完全够不到）。**不要在窄屏把滚动条藏回去**

10. **「点歌之王」只认总榜（v3.7.2）**：点歌速览带里的「点歌之王」卡片展示**总榜前三名**，
   数据直接取 `R.boards.total.slice(0,3)`（即站点「总榜」那套：次数降序 → 名字 tiebreak），
   **不要再写第二套取法**（后端 `king` 字段是 `most_common(1)`，只够第一名，留作兜底与
   「谁是点歌大王」彩蛋用）。每行 = 名次徽标 + 昵称 + 累计次数，第一名金色名次 + 👑；
   名次徽标定宽（`.rb-rk`）才能三行左对齐。成就殿堂里的「点歌之王」是另一回事（只授第一名）

11. **grid 列一律写 `minmax(0, ·)`（v3.7.3，规范早有但漏网）**：§6 规则 7 早已写明
   「单列自适应一律写 `minmax(0, 1fr)`」，但 `.home-grid`（`1fr` / `1.6fr 1fr`）、
   `.figures`（`repeat(5, 1fr)` / `repeat(2, 1fr)`）、`.site-foot-inner`（`1fr`）、
   `.req-head-figs`（`repeat(4, 1fr)` / `repeat(2, 1fr)`）仍是裸 fr。
   裸 `fr` 的 min = `min-content`，**轨道会被内容顶开**：放大实验实测 `.home-grid` 列宽被从
   331px 顶到 **1120px**、`.figures` 从 165px 顶到 **1145px**、`.req-head-figs` 从 305.6px 顶到
   **1145px**；改 `minmax(0,·)` 后列宽纹丝不动。这正是 `_verify_overflow.py` 在 360px 偶发报
   `#/` 溢出 31px 的机制（越界元素是 `.home-grid > section`，宽 376.3 > 容器 331.2）。
   **新增任何 grid 都按这条写**。
   ⚠ **查漏必须自动发现，不能手写清单**：本轮漏网点是一批批冒出来的 —— 手写 8 个目标时
   只查到 3 个，扩到 12 个立刻又挖出 `.req-head-figs`；最终改成「自动发现页面上全部
   `display:grid` 容器」才收敛（5 视口 × 8 路由 = 7855 组 / 21 个容器 / 0 缺口）。
   含固定列的（`.rowrow` / `.timeline-year`）实测总宽受固定列约束，暂未撑开，但同样建议加固

---

## 5. B站 API 与录播抓取（沿用旧工具链）

- 合集端点：`https://api.bilibili.com/x/polymer/web-space/seasons_archives_list`
  （mid 37441530：season 3194603、1004362；mid 9669499：season 6453496）
- 限流 `-352`：60s 起冷却重试 3 次，页间 3s，合集间 30s，断点续传 fetch_progress.json
- `pubdate ≠ 直播日期`：按视频标题中的日期判断月份
- 播放器嵌入：`https://player.bilibili.com/player.html?bvid={BV}&autoplay=1&high_quality=1&danmaku=0`
- 标题解析/匹配策略（NFKC 归一化、精确/基础名/译名/包含 ≥70%）见 `match_songs.py`

---

## 6. 环境注意事项

1. **Windows 编码**：所有 Python 命令加 `-X utf8`（cmd.exe 默认 GBK）
2. **Git push**：本机 credential manager 没存凭据（`credential.helper=manager` 会挂起），
   但 GitHub CLI 已登录（account `Tsingyun`，token scopes 含 `repo`/`workflow`，存于 keyring），
   直接拿它当 helper 即可，**不需要明文 token**：
   `git -c credential.helper= -c credential.helper='!"C:/Program Files/GitHub CLI/gh.exe" auth git-credential' push origin main`
   （前一个 `-c credential.helper=` 是清空继承来的 helper，否则 manager 先被调用会挂起；
   首次可把 `push` 换成 `push --dry-run` 验证连通）
   按用户约定：**代码改动默认直接 commit + push，不必再问**（遗留的「不要自行 push」已作废）
3. **bat 文件必须纯 ASCII**；bash 工具在本机不可用（cmd shell）
4. **本地预览**：`python -m http.server 8899` 后访问 `http://127.0.0.1:8899/docs/`；
   代理环境下 localhost 可能被拦截，注意端口冲突
5. **单文件产物**：不要手改 `docs/index.html`；改 `scripts/sitegen/assets/` 后重建
6. **hash 路由**：`#/songs?q=&lang=&tag=&quick=&sort=&page=`、`#/song/<encodeURIComponent(歌名)>`、
   `#/insights?tab=`、`#/requests?kind=&m=`；旧锚点 `#lang-日语` 自动兼容到语言视图
7. **grid 溢出**：单列自适应布局一律写 `minmax(0, 1fr)` 而不是 `1fr`
   （`1fr` 的 min=auto 会被 nowrap 内容撑破，已在移动端踩过）。
   **检测别靠眼力，靠断言**：往 grid item 注入一段 `white-space:nowrap` 的长文本，
   断言 `grid-template-columns` 注入前后**逐字相同** —— 相同＝轨道不会被撑开。
   2026-09-19 用此法才发现 `.home-grid`/`.figures`/`.site-foot-inner`/`.req-head-figs`
   四处漏网（见 §4 规则 11，脚本 `_amp_grid.py`）。
   **检测方法（别靠眼力，靠断言）**：往 grid item 里注入一段 `white-space:nowrap` 的长文本，
   断言 `grid-template-columns` 注入前后**逐字相同** —— 相同＝轨道不会被撑开。
   2026-09-19 用此法才发现 `.home-grid`/`.figures`/`.site-foot-inner` 三处漏网（见 §4 规则 11）

---

## 7. Git 与部署

每次发布前检查网站改动是否影响 README。涉及功能、入口、版本、数据统计、截图、目录结构或维护命令时，在同一批提交中同步更新根目录 README.md，界面明显变化时替换对应实机截图。推送后核对 GitHub 默认分支的 README 与本地发布版本一致。

- 代码在 `main` 分支；Pages 从 `main` 的 `docs/` 部署；`docs/CNAME` = suijisui.uk
- Actions（rebuild.yml）：push 影响 `data/**` 或 `scripts/**` → 运行 build_site.py →
  自动提交 docs/index.html
- 提交信息示例：`Add 愛言葉IV - first performance on 2026-06-13`、
  `Fix 香水: correct artist to 瑛人 and language to 日语`
- 数据更新后必须重建：本地跑 build_site.py 或依赖 Actions

---

## 8. 验证清单（改动后逐项自检）

1. `python -X utf8 scripts/build_site.py` 构建无报错
2. 统计数字：1,170 / 3,399 / 241 / 434 / 495（与 songs 数组重算值一致）
3. 录播匹配 905 首；逐日日期表 1,156 首
4. 点歌：865 条 / 87 人 / 511 首；各榜单占比总和 = 100；🔥 = 场次 − 1
5. 搜索/筛选/排序/分页正常；歌曲详情、播放器、盲盒、我要补充、导出可用
6. 移动端（≤640px）无横向溢出；控制台无错误
7. 首页立绘轮换：连刷数次应出现 ≥2 张候选且无连续重复；`.hero-figure img` 盒子尺寸
   每次相同（桌面 274×593、移动 230×498）；断网/图 404 时退回清单第一张、全失效则隐藏
8. 左上角品牌位：`a.brand` 的 href = `BILI_SPACE_URL`、`target=_blank`、
   `rel=noopener noreferrer`，点击弹出新标签页；桌面与移动端均可见可点且不溢出
9. 首页盲盒 + 点歌页速览滚动带：旧速览 DOM 无残留；池子在滚，且盲盒模块高与页面总高极差 = 0；
   从首页入口能抽出一首（歌名 + 原唱/语言/次数 + 后续动作）；速览横滚在动、轨道尺寸 = 两份
   内容尺寸、卡片张数符合当月数据（本月无连续点歌时只有 3 组，不是 bug）；
   悬停暂停 / 移开恢复 / reduced-motion 停止；360–640 全路由零溢出、无控制台报错
   （脚本 `.zcode/workspace/default/_verify_marquee.py`，24 项）
10. 岁己符号系统：8 路由水印 `data-page` 正确、9 视口 × 8 路由水印不压文字、
   页脚署名条齐全、关于页角色档案（照片 480×720 + 设定字段 + 代表色色块）、
   空状态小鸟遮罩、各页注脚数、栖枝加载、窄屏单列无报错
   （脚本 `.zcode/workspace/default/_verify_motifs.py`，42 项）
11. 横向溢出回归：`<=640` 全路由零溢出；水印兜底（未知 page 名）零溢出
   （脚本 `.zcode/workspace/default/_verify_overflow.py`，6 项）
12. 导航（标签）点击可用性：16 视口 × 8 路由，每个标签在**肉眼可见中心**必须命中自身；
   导航溢出时必须 ①可横向滚动 ②滚动条不是隐藏的 ③滚动后能点到；**弹层打开 / 彩蛋遮罩 /
   播放器拖到最顶时点导航都必须真的跳转**（而不是只把浮层关掉）、跳转后浮层被清掉、
   `body` 滚动锁解除；低视口（含 740×380 横屏）下弹层 ✕ 不被顶栏盖住且不超出视口；
   语言页锚点条紧贴顶栏下沿（`--head-h` 实测同步生效）；连点一圈 / 开关弹层 / 搜索后仍可点
   （脚本 `.zcode/workspace/default/_verify_nav.py`，22 项）
13. 点歌速览「点歌之王」卡片 = 总榜前三：卡片内恰好 3 行、名次 `01/02/03`、每行都有昵称 +
   次数 + 「次」、只有第一名戴 👑；数据三路互证（卡片 == 从 `raw` 独立重算的总榜前三 ==
   页内切「总榜」后榜单前三行，第一名 == `king` 字段）；**三行昵称左边缘必须相等**
   （定宽槽位生效的证据）、名次 < 昵称 < 次数的横向次序、卡片不高于同带最高卡、
   390px 仍是 3 行、强制宽字回退字体下仍不溢出且左对齐；速览带仍在自然滚动
   （脚本 `.zcode/workspace/default/_verify_king3.py`，22 项）

14. **grid 轨道抗撑开（放大实验，v3.7.3）**：这类缺陷复现率极低（数十轮才偶发一次），
   **不能用「多跑几次没复现」当结论**。改用**等价放大实验**：往 grid item 注入
   `white-space:nowrap` 的长文本，断言 `grid-template-columns` 注入前后**逐字相同**
   ——相同＝轨道不会被内容顶开。覆盖 3 视口（360/480/640）× 3 路由
   （`#/`、`#/requests`、`#/songs`）× 8 个 grid 容器（脚本
   `.zcode/workspace/default/_amp_grid.py`）。加固前 `.home-grid` 列宽 331→1120px、
   `.figures` 165→1145px、`.site-foot-inner` 320→1120px；加固后三者全部逐字相同

15. **点歌冠军 👑 显著性规则（v3.7.4）**：冠冕只在某人**显著领先**时出现，杜绝「全员各 1 次全戴冠」的冗余。判定唯一实现 `reqstats.month_champions()`（月度榜与「最近 15 天」共用，前端只读结果不自行重算）。回归脚本 `.zcode/workspace/default/_verify_champion.py`：覆盖 4 个代表性月份（2026-09 全员各 1 次→0 冠、2024-10 6 vs 4→1 冠、2025-03 7 vs 6→0 冠、2025-07 4 vs 2→1 冠）+ 点歌之王卡恒为 1 冠 + 最近 15 天随当月冠军 + 跨月冠军 2 条，全部断言。

16. **成就殿堂移除「一周年纪念」（v3.7.5）**：成就全部由 `reqstats.compute_achievements()` 构建期从 raw 数据直接算出，无独立「解锁条件 / 奖励发放 / 进度触发 / 成就计数」配置。删除只需移除该函数内的 `anniversary_1` 派生块（及随之产生的 `start, end` 死代码），前端 `achBlock()` 通用渲染 `R.achievements` 数组、彩蛋按整个成就区进入视口触发，均不依赖具体成就，无需改动。回归脚本 `.zcode/workspace/default/_verify_achievement.py`：真实渲染点歌统计页，断言成就区恰为 3 张卡（点歌之王 / 百首俱乐部 / 忠实观众）、不含一周年纪念卡、无空状态、无页面报错。

17. **关于页「画廊」的装帧式融入（v3.7.6）**：四张插画 assets/sui-gallery-{ribbon,smile,summer,heart}.webp（720×1024，由工作区 _prep_gallery.py 从 1357×1920 原图统一缩放；白底图做软拐点钳白，KNEE=235 / WHITEPT=246 消除 JPEG 白噪）。**不做键控抠图** —— 主体银发与白底同色域，抠图必伤发丝与金环细线。白底三张在卡内 mix-blend-mode: multiply 印进纸色页面（ribbon/heart 的翅尖原本就顶到画布边，出血到卡缘属预期）；夏日场景图自带底色直接装框。画廊 grid 遵守 minmax(0,·)：repeat(4, minmax(0,1fr))，≤1024 收 2 列、≤640 收 1 列（图版限宽 340px 居中）。回归：.zcode/workspace/default/_verify_gallery.py 断言画廊区恰 4 张卡、其中 3 张 blend、图片全部自然加载、桌面与 390px 视口零横向溢出。

18. **浅色 / 深色主题（v3.7.7）**：主题属性 `html[data-theme="dark"]`，切换按钮 `#themeToggle`
    （顶栏独立圆钮，**不在 .head-actions 里** —— 窄屏该区整体隐藏，开关必须常驻）。三层机制：
    ① skeleton.html head 内联引导脚本在 CSS 生效前写好 data-theme（防 FOUC），优先级
    `localStorage['sui-theme']` > 浅色（**v3.7.8 起首开固定浅色、不跟随 `prefers-color-scheme`**）；② components.js `initTheme()`
    负责点击切换 + 记忆；③ tokens.css 定义深色变量块与 `color-scheme: dark`。
    **新增颜色必须走语义变量，禁止写死 hex/rgba**：随墨翻转的淡染用 `rgba(var(--ink-rgb), α)`、
    随纸翻转的蒙层用 `--paper-rgb`、恒深阴影用 `--shade-rgb`、恒深遮罩（弹层/侧栏/彩蛋）用
    `--scrim-rgb`、绯红半透明用 `--accent-rgb`、绿用 `--green-rgb`；藏青页脚 / 档案照框 /
    光环金等「本来就是深底」的元素两版通用、原样保留。画廊白底原画的卡纸底是 `--mat`
    （恒浅，multiply 在深色下依然成立）。内联 SVG 的 presentation attribute 不支持 var()，
    图表配色走 views.css 的 `.chart-ink/.chart-grid/.chart-perf/.chart-new/.chart-area` 类；
    点歌 PNG 导出（view-requests exportPng）是离屏固定浅色版式，**不要**给它套主题变量。
    打印一律回浅色（responsive.css print 块对 data-theme=dark 重置关键 token）。
    回归：`.zcode/workspace/default/_verify_dark.py`，25 项（切换/记忆/防闪烁/对比度探针/
    图表渲染/移动端开关可见可点/零溢出/无报错）。


19. **文本断行与输入体验（v3.7.9）**：① 孤字防治 —— h1-h4 用 `text-wrap: balance`，
    p/li 用 `text-wrap: pretty`（末两行均衡，不支持的环境自动忽略）；短介绍段落
    （.sui-profile-intro）**v3.7.10 教训：短介绍段落禁用 balance**——它在一行放得下时也强行拆两行均衡，断点会落进词语中间（「结果」被拆）。现改为默认单行（max-width 40em）+ `word-break: keep-all`（CJK 字符间断行禁止，窄屏只在标点后折行）。回归 `.zcode/workspace/default/_verify_v379.py`
    内置 5 页 × 9 宽度的孤字审计（Range API 检测末行单字）。② 搜索框 IME 安全 —— 两处搜索
    （#songSearch / #reqSearch）的 input 处理必须带 `e.isComposing || e.keyCode === 229` 守卫 +
    `compositionend` 提交；组合期间整页重渲会销毁输入框、掐断输入法（用户感知为「输入被截断」）。
    重渲后 focus 需 `preventScroll: true` + setSelectionRange 回末尾。③ 弹窗（C.openModal）
    自动聚焦带 preventScroll，聚焦后 `body.scrollTop = 0` —— 长详情聚焦底部按钮会把内容滚到底。
④ 皇冠行尾 —— 点歌速览卡 rb-crown 只在冠军行渲染且挂行尾，不留前置占位槽。
⑤ 歌曲详情页分工 —— 立绘(.song-sui)=右上氛围装饰；头像印鉴(.sui-seal)=信息行「岁己SUI 演唱」
    署名徽标（static 定位），与原唱 small 标签并列。

20. **交互一致性（v3.7.11 / v3.7.12）**：① 详情页「← 返回」——`core.js` 的 `renderCurrent()`
    维护 `C.lastBrowseRoute`（最近一次非 `#/song/` 路由），按钮优先 `history.back()` 回该路由
    （保留其参数），直链打开时回 `#/songs`；按钮 `min-height:36px`，移动端必须可见可点。
    ② 页面切换（v3.8.0 重构）—— `core.js` 先给 `#view` 加 `.view-out` 淡出上移 170ms，
       渲染完成后用 inline 起始态 + CSS transition 淡入 240ms；`renderGen` 代次守卫保证
       连点只落最新路由，`C.replace` 走 instant 通道（搜索/筛选不闪）。
       旧 `view-in` 类与 `viewIn` keyframes 已移除，不要再加回来。
       弹层遮罩仍只有 `fadeIn`（components.css），**别再加第二个 overlayIn**；
       关闭走 `.overlay.closing` + `.modal.closing` 180ms，路由切换用 `closeAllModals(true)` 瞬时收掉。
       所有新增动画必须在 `prefers-reduced-motion` 媒体块里让位；切页/弹层在减弱动效下
       必须同步完成，不能出现「先透明等 170ms」的空白。
    ③ 原唱分类卡片 —— 点击原唱走 `view-catalogs.js` 的 `openArtistCard()`（`C.openModal` 弹层），
    不直接跳转；卡片内点歌名要先关卡片再进详情。
    ④ LOGO 垂直补偿 —— `logo.png` 画布 96×96 而小鸟只占 y=30~96，`contain` 渲染后视觉中心
    偏低 5.3px，`.brand-mark` 用 `transform: translateY(-5px)` 纯视觉回正（不参与布局）。
    **改 LOGO 素材后要重新量 alpha bbox 复核这个偏移值**。
    回归：`.zcode/workspace/default/_verify_v3711.py`（22 项；v3.8.0 起「页面过渡」
    改断言切页两段式：`.view-out` 出现 → 清除 → transition 进场，不再检查 `view-in`）。

21. **输入框「反自动填充」加固（v3.7.13）**：浏览器会自动记住并回填用户此前的输入
    （Edge/Chrome 的表单历史最明显），搜索框聚焦时把历史记录直接摊出来 —— 观感差，
    且浏览器不提供真正的关闭开关，只能叠弱手段。统一实现在 `core.js` 的 `C.hardenAutofill()`：
    `autocomplete/autocorrect/autocapitalize="off"` + `spellcheck="false"` + 随机 `name`
    （`naf-xxxx`，同 id 在会话内保持稳定）+ 插件忽略属性（`data-lpignore` / `data-1p-ignore` /
    `data-bwignore` / `data-form-type="other"`）。
    **两条硬约束**：① 调用点只有两个 —— `renderCurrent()` 渲染后（传 container）与
    `C.openModal()` 注入 body 后（**必须在 `focus()` 之前**，Edge 在聚焦那一刻弹下拉）；
    新增输入框不用单独处理，跟着这两个入口自动覆盖。② **不要改 `readonly` 门控**那类强手段 ——
    本站输入框每次输入都会整页重渲（见规则 19 的 IME 处理），重渲会生成新节点，
    readonly 会让移动端键盘与光标行为变得不可预期。真实效果由浏览器本地历史决定，
    Playwright 只能验证「属性到位 + 输入功能无回归」。
    回归：`.zcode/workspace/default/_verify_v3713.py`（22 项）。

22. **歌切数据（`data/song_bilibili_map.json`）的三条硬约束（2026-09-20 立）**：
    ① **键必须与 `song_data.json` 的 `name` 完全一致**。站点在
    `sitegen/datalayer.py` 里按 `norm_tilde(k)` 建 `bili_map` 再 `bili_map.get(norm_tilde(name))`
    查找 —— 只归一化波浪号，**不管大小写、标点、空白**。所以「Letting go」vs「Letting Go」
    这类键在页面上会完全取不到 clip（历史上累积了 29 个这样的陈旧键、涉 83 条 clip）。
    `match_clips.py` 已内置「键归位」环节自动改写规范名并合并重复，**不要绕过脚本手改键名**。
    ② **每首歌的 clip 列表按日期降序**，无日期的「外部歌切」排最后。站点「▶ 播放最新录播」
    取列表第 0 条，乱序会让它播到旧录播（脚本已内置统一排序）。
    ③ **`date` 允许为 `None`**（无日期歌切，如第三方搬运）；`datalayer.norm_date` 已加空值保护，
    新增消费 `date` 的代码必须同样防空，否则构建会抛 `AttributeError`。
    另外：`match_clips.py` 的所有环节幂等（新增 / 补全 / 归位 / 排序），重复运行输出恒为
    `added 0 … enriched 0 … remapped 0`；`BASE` 跟随脚本位置，**不要写死本机绝对路径**。
    回归：`.zcode/workspace/default/_verify_clips.py`（10 项）。
23. **观众点歌趋势图（`view-requests.js` 的 `audTrendHtml`，v3.7.14 立）**：
    数据从 `R.raw`（`{d,s,a}`）**前端即时派生**，不加进 payload（88 位观众 × 全量记录
    已在页面上，没必要再寄一份）。四条约束：
    ① **粒度自适应**：跨度 ≤14 个月按月、更长按季（`TREND_MONTH_MAX`）。28 个月的月度柱在
    320px 弹层里每根不足 10px，标签必然叠在一起；改按季后柱宽始终 ≥20px。改阈值前先量柱宽。
    ② **必须补齐零值时段**成空柱（2px 浅色痕）。补出的是「这条时间轴上的沉寂」，与「无数据」
    不是一回事，轴断了就失去时间语义。
    ③ **轴标签用最小索引间距贪心占位**，首/末/峰值优先，冲突时挤掉参照点。均匀取点 + 事后
    强制补峰值会让两个标签贴在一起（390px 实测过），不要退回那种写法。
    ④ **柱高比例 = 该时段次数 / 峰值**（不是 / 总数），峰值柱常显数值、其余悬停显示；
    颜色走 `--accent` / `rgba(var(--accent-rgb), .45)` 语义通道，深色主题自动跟随。
    `openAudience` 是观众详情的**唯一入口**（11 处调用都汇到这里），图表只需挂在这一处。
    回归：`.zcode/workspace/default/_verify_aud_trend.py`（129 项，含独立重算期望值交叉比对）。
24. **跨月冠军 ≠ 月度皇冠，且只有三条规则（v3.7.18 简化）**：语义 =「连续两个自然月中点歌次数均为该月**唯一第一名**」，判定 `reqstats.compute_champion_streaks()`（每月唯一第一由 `month_leader()` 给出，并列即返回 None）。三条：① 连续两个自然月都是唯一第一（连续月合并为一段，2025-01—03 算一条 3 个月的）；② **只统计已完全结束的自然月**，当前未结束的月份整月排除；③ 某月没有唯一第一名（并列 / 全员持平）则该月**作废**，既无榜首，也**断开与相邻月份的跨月配对**，从下一个有效月份重新开始。月份一律取自数据，**禁止硬编码**任何具体月份；也不要再加「最低次数」「显著领先」「并列亦计」之类额外门槛 —— v3.7.17 正是因为叠了这些，条数才在 4 / 2 之间来回改。它与月度榜 👑（规则 15，`month_champions()`，要求显著领先）仍是**两套判定，禁止合并**。回归见 `.zcode/workspace/default/_verify_champion.py`（断言 2 条 + 未结束月不出现 + 并列月作废后 L1f3 不出现）
24. **首页「久别重逢」板块（v3.7.15 立）**：把「隔 ≥2 年没唱、最近又重新登台」的曲目
    单列在首页「最近演出」下方，每首给「上次演唱 ── 断档 X 年 Y 个月 ─▸ 复唱日」时间轴 + 累计次数。
    数据在**构建期**派生（`datalayer.py` 的 `return_list`，随 payload 下发
    `songs.returns = {gapYears, windowDays, list}`），前端 `view-home.js` 的 `returnsBlock()` 只渲染。
    四条约束：
    ① **「2 年」按自然年判**（`_add_years`），不按 730 天 —— 闰年会差一天，而口径就是「年」。
    ② **「最近」的锚点是档案自身的最后一次演唱日**（`all_dates` 的 max），**不是 `now()`** ——
    `builder.py` 要求产物确定，同一份 data 必须构建出同一份 payload；用 now() 会让产物每天变。
    ③ **必须从日期序列末尾往前找「最近一次复唱」**，不能只看最后两首 ——
    复唱之后又唱过的歌（如「After 17」2026-06 复唱、其后还有场次）只看末尾会漏掉。
    ④ **`RECENT_DAYS` 与 `RETURN_LIMIT` 是一对参数，改一个必须重量另一个**：
    两栏的底边对齐靠 `.home-col > section:last-child{margin-top:auto}` +
    `.home-side .rowlist{margin-bottom:auto}`（富余空间吃掉在中段，不留在栏底）。
    两者自然高度差会在某一栏里变成一段空洞 —— 实测「12 天 / 6 首」时右栏「常唱金曲」与
    「盲盒抽歌」之间凭空多出 294px。当前取值 **6 天 / 5 首**（自然高度差 +12px）。
    回归：`.zcode/workspace/default/_verify_returns.py`（51 项：Python 独立重算逐行比对 DOM、
    底边/栏顶对齐 Δ=0、自然高度差 ≤32、五视口溢出与上一版基线对照、窄屏断档标签不压日期、
    深浅主题取色翻转）。另：数据里没有复唱时整段不渲染，`.home-col` 的吸底规则用
    `:not(:first-child)` 兜住「只剩一段」的情况。
25. **观众详情歌曲列表的排序口径（v3.7.16 立）**：`view-requests.js` 的 `openAudience()` 里，
    「点过的歌 / 过往歌曲」列表**默认按「这首歌最近一次被该观众点」的日期倒序**（最近点的排最前），
    不再按累计次数排。五条约束：
    ① **排序键是 `songLast[歌]`（该曲最后一次点歌日），而且它就是行内显示的日期** ——
    两者必须同源，否则会出现「排序看着乱」的假象（历史月份下该曲可能在更晚的月份也点过，
    行内日期会晚于本期标题，这是既有显示行为，不是排序错）。
    ② 日期是 `YYYY-MM-DD`，**字典序即时间序**，直接用字符串比，不要 new Date() 解析。
    ③ tiebreak 顺序固定为「日期↓ → 次数↓ → 歌名↑（UTF-16 码元序，与 JS `<` 一致）」；
    实证脚本用 Python 重算时必须按 `s.encode('utf-16-be')` 比歌名 —— emoji 等 BMP 外字符
    的 code point 序与 JS 的 UTF-16 码元序不同（如 `🥕` 会排错位）。
    ④ **本期段与「过往歌曲」段必须用同一个比较函数**（`byRecent`）—— 曾经本期段是升序、
    主列表是降序，同一次展开里两段方向相反。
    ⑤ 两段并存时，最近点的那首**在本期段里**（因为它是本期点的），所以「最近在最前」这条断言
    要在「按 DOM 顺序拼接两段」的序列上判，只看最后一段必然失败。
    无排序开关、URL 不带排序参数、也不落任何存储状态（默认口径即唯一口径）。
    回归：`.zcode/workspace/default/_verify_aud_sort.py`（75 项：Python 独立重算全序列逐行比对、
    首行日期 == 该观众 max(date)、段内单调性、分段归属、月/季/年/总榜与历史月入口一致、
    幂等、URL 无排序状态、邻近弹层回归、三视口无横向溢出）。

26. **动画体系（v3.8.0 立）**：全站动画按「微交互 120–180ms / 内容 240–320ms / 退场比进场快」
    分层，只动 `transform / opacity / translate`，不动 `width / height / top / left / margin`
    （播放器最大化是唯一例外，且已限制在固定层）。六条硬约束：
    ① **切页**：`renderCurrent` 的 `renderGen` 是唯一并发裁决者；退场期间 `.view-out` 设
    `pointer-events:none`；`C.replace` 必须走 instant，否则筛选会整页闪。
    ② **弹层**：`close()` 先从 `modalStack` 摘除再播 180ms 退场，`cleanup()` 才移除节点、
    解锁 body、还原焦点；路由切换必须 `closeAllModals(true)` 瞬时关闭，否则滚动锁会拖住导航。
    移动端（≤640）`modalUp/modalDown` 是底部抽屉，`max-height` 必须继续扣 `--head-h`。
    ③ **加载态**：统一 `C.setBusy(btn, on, text)`（spinner + disabled + `aria-busy`），
    必须成对调用；桌宠开关带 SVG，只能加 `.is-loading`，不要用它改 `textContent`。
    ④ **滚动揭示**：`C.reveal(root, selector, limit)` 只触发一次、搜索/翻页重绘不重放、
    6s 兜底强制显示；reduced-motion 下直接返回，不添加 `.reveal`。
    ⑤ **主题**：`.theme-shifting` 必须在改 `data-theme` 之前加，420ms 后移除；
    日月图标叠放靠 opacity/transform，不要退回 `display:none` 硬切。
    ⑥ **减弱动效**：每个新增 `@keyframes` / transition 都要有局部 `prefers-reduced-motion`
    让位（`animation:none !important` 或 `transition:none`），且功能等价可达。
    回归：`.zcode/workspace/default/_verify_anim_p01.py` ～ `_verify_anim_p15.py`、
    `_verify_anim_final.py`（切页/弹层/抽屉/加载/主题/反馈/下拉/播放器/揭示/盲盒，
    含 reduced-motion 与 CLS）；既有 `_verify_nav.py` 22 项、`_verify_marquee.py` 24 项、
    `_verify_overflow.py` 6 项必须保持全过。
    ⑦ **验证脚本自身**：一律用 `_sitelib.py` 自带本地服务（`setup()` 绑 0 号端口由系统
    分配），禁止再写死 8901/8911/8951 之类端口 —— 端口被占用时报 `WinError 10013`，
    只会催生 sed 出来的临时副本。跳转优先 `_sitelib.nav()`：先试 networkidle，超时自动
    降级为「domcontentloaded + 首屏渲染完成」，因为桌宠等异步资源会把 networkidle 拖到
    30s 超时。等待异步 UI 用 `wait_for_function` 等状态，不要用固定 `sleep` 赌时序
    （实测同浏览器另一页跑 WebGL 时，2.5s 的盲盒滚动会被拖到 3.5s）。
    旧脚本里 `view-in`、3 张立绘白名单、`.song-sui` 等断言已被后续版本取代，
    不要据此回滚实现。

27. **歌曲封面体系（v3.9.0 立）**：`data/song_artwork.json` 是封面映射的唯一来源，
    数据仍然只来自构建期 payload，**不允许**在前端硬编码或另存一份歌曲列表。
    ① **数据口径**：键是「归一化歌名+原唱」的哈希，**绝不能改数组下标做键**；构建时只把
    `status=confirmed` 且文件真实存在的记录挂到 payload 的 `art` 字段，`review` 一律不挂。
    ② **封面准确性**：自动确认必须同时满足「标题归一化后完全相等 + 原唱匹配（繁简/别名可由
    MusicBrainz 检索别名兜底）+ 正式发行（Single/EP/Album，且非 Live/Compilation/DJ-mix/
    Soundtrack/Remix）+ Cover Art Archive 有 front 图并成功下载」。缺一条就留在 `review`，
    页面不挂封面。宁可覆盖率低，不允许配错图。
    ③ **封面只有两种结局**：真原曲封面，或者干脆没有（`art` 缺席，前端画排印占位）。
    **不许**「先摆一张差不多的、以后再换」—— 那正是滚动闪烁的来源。
    ④ **消费方只有两处**，各有各的尺寸纪律：歌曲详情页封套读 `assets/covers/` 640 原图
    （显示宽 × DPR ≤ 640，见规则 39）；首页唱片墙只读 `assets/wall/` 256 小图（见规则 45）。
    原来还有第三个消费方（3D 音乐档案馆），v5.4.0 已整体下线；三维运行时仍在
    `assets/vendor/three/`，只服务首页舞台。

28. **首页舞台（v5 立）**：`#/` 是整屏版面，**不走 `.view` 的页宽与版口**——
    `view-home.js` 注册时带 `bare: true`，`core.js` 的 `decoratePage()` 见到 `bare`
    就不注入版口行与水印；`html.is-home` 负责把 `#view` 的 `max-width`/`padding` 清零，
    离开首页时由 `C.onRoute` 清掉。**改首页时不要顺手给别的页面加 `bare`**。

    三维部分在 `assets/home/stage.js`（ES 模块，进首页才 import；three.js 走
    `../vendor/three/three.module.js` 相对路径）。四条硬规矩：
    · **封面只放有真实封面的歌**（`song.art`）。没贴图之前格子保持暗着，到货后
      从正前方往两侧错峰亮起；**绝不做「先程序化封面、后换真实封面」** —— 那是
      被下线的那套三维模块踩过的闪烁根因，教训照旧有效。
    · **舞台上的文字不用 `mix-blend-mode`**：叠在 WebGL 画布上会逼合成器每帧重新
      混合整层。文字用实色 + 四周暗角保证可读。
    · **钉住高度要减掉顶栏**：`.stage-pin` 是 `top: var(--head-h); height: calc(100vh - var(--head-h))`。
      写成 `100vh` 会比视口高一截，底部按钮被挤出屏幕（v5 首版实测）。
    · **横向溢出用 `overflow-x: clip` 不能用 `hidden`**：`hidden` 会让 body 变成滚动
      容器，`position: sticky`（舞台钉住、数字卡堆叠）全部失效。
    · **减弱动效 / WebGL 不可用都必须能兜底**：前者只画静止一帧、数字卡不堆叠；
      后者 `createStage()` 返回 `null`，页面退化成 CSS 立绘 + 文字，链接一个不少。
    回归：`qa/check_home_v5.py`（55 项，全部真实鼠标 / 键盘 / 滚动 / 触摸 / 媒体查询模拟）。

29. **内页舞台版面与动效引擎（v5 S3，`stage.css` + `fx.js`）**：视图注册时带 `stage: true`
    即获得黑场页头 `.pg-head`（档案号 + 巨型描边标题 + 巨型锚点 + 导语 + 动作）。
    `fx.js` 是**唯一的 rAF 滚动引擎** —— 新增滚动动效一律挂 `FX`，**不要再写第二个 `scroll`
    监听或第二个 `requestAnimationFrame` 循环**。五条硬约束：
    ① **先读后写**（批量读 rect / scrollY，再批量写 transform，杜绝 layout thrash）；
    ② 滚动监听一律 `{ passive: true }`；③ 只动 `transform` / `opacity`，不碰
    `width/height/top/left/margin`；④ 标签页隐藏（`document.hidden`）即停；
    ⑤ 换页时回收 observer 与挂起任务（`C.onRoute` 里摘）。
    **sticky / 裁切两条老坑仍在**：钉住高度必须 `top: var(--head-h); height: calc(100vh - var(--head-h))`；
    横向裁切用 `overflow-x: clip`，**用 `hidden` 会让 body 变成滚动容器、sticky 全部失效**。
    回归：`qa/check_s3_pages.py`（73 项）、`qa/check_s8_polish.py`（40 项，含滚动帧率与换页 DOM 不堆积）。

30. **CSS 动画 / 优先级与 FLIP 的三处冲突（v5 踩过的坑）**：
    ① **`animation-fill-mode` 必须用 `backwards` 不能用 `both`** —— CSS 动画层高于 inline style，
       `to { transform: none }` 被 forwards 留住会**吃掉 FLIP 写进 `style.transform` 的
       `translateY`**，表现为「排序后行不动 / 归位跳一下」。
    ② **CSS 声明优先于 SVG presentation attribute**：`polyline` 上写 `fill="none"` 会被
       `.chart-perf { fill: var(--accent) }` 覆盖 —— SVG 里要禁填充就写 `style="fill:none"` 或改类。
    ③ **后加载的同特异性规则会覆盖档位色**：`.heat-cell { background }` 会盖掉 `views.css` 的
       `.heat-l0..l7` —— 新增通用类时先查有没有同特异性的既有规则。
    另：堆叠元素任何 `opacity < 1` 的瞬间都会让下层内容透上来；表格列宽由表头撑开
    （`.tbl thead th { letter-spacing: .18em }` 让「最近点歌」四个字占 82px）；
    窄屏表格若用 `overflow-x: auto` 容器，表头必须改 `position: static`。

31. **监听器与节点守卫（v5 血泪）**：
    ① **`#view` 是常驻节点** —— 监听器必须「替换式」绑定；`document.body.contains(container)`
       **永远是 true**，不能拿来当「还在当前页」的守卫，要用 `C.currentRoute().name`。
    ② **document 级监听必须模块级只绑一次** —— 写在 `render` 里每次重渲都再绑一个且从不卸载。
    ③ **就地重画复用同一节点时事件绑定要加守卫**（`box.__suiRowsBound` / `__suiTipsBound`），
       否则监听器叠加（点一次播两次）。
    ④ `render()` 的返回值 `core.js` **并不消费**，所以卸载不能靠 `onExit`，走 `C.onRoute`
       —— 它在每次渲染**之前**跑，正好在换页时把上一页的摘掉。
    ⑤ 判断元素「可见」要查 `getBoundingClientRect().height > 0`：
       `textContent` 会包含 `display:none` 的元素，`querySelectorAll` 也会数到 hidden 里的节点。

32. **`FX.fill` 的 build 回调不传位置**：行节点会被缓存复用（`tbody.__fxCache`），回调的
    第二参数（下标）**不可信**。名次这类依赖顺序的内容必须**先留空**，fill 之后遍历
    `tbody.rows` 按当前顺序统一回填（年度回顾 TOP 30 的 `#` 列曾整列显示 `NaN`）。

33. **S7 `palette.js` / S8 `card.js` 的硬约束**：
    ① **bundle 顺序里 `palette.js` 必须在 `page.js` 之前** —— `page.js` 顶层读
       `window.SUIMe` / `window.SUIQueue`，顺序反了整站表格页直接抛错。
    ② 想听清单 localStorage key = `sui-wishlist`；变更时派发 `sui:wishlist` 自定义事件。
       全站 `[data-wish]` 由 palette.js 的**文档级一次 click 委托**接管（内部 `stopPropagation`），
       **不要再给单个按钮绑 click**。
    ③ 检索面板**懒建**（首次 open 才建）、**只重画 `#palResults`**、输入框节点永不重建
       （重建会打断 IME 与光标）；`html.is-pal` 锁滚动，关闭时还原焦点；
       有 `.overlay:not(.closing)` 时 Esc 让给弹层。
    ④ 播放队列**只收有 `bili` 的歌**并重新对齐下标 —— B站播放器是跨域 iframe，听不到「播完了」，
       所以队列是手动的（`#playerPrev` / `#playerNext`）。
    ⑤ `card.js` 用 Canvas 自绘分享卡：**不画封面** —— B站封面是跨域图，画进 canvas 会把画布
       染脏（tainted），`toBlob` 直接抛 `SecurityError`，宁可纯排印也不做一张导不出来的卡；
       画之前必须 `await document.fonts.ready`，否则 Google Fonts 还没就绪会掉回系统字体。
    回归：`qa/check_s7_palette.py`（80 项）、`qa/check_s8_review.py`（59 项）。

34. **v5 验收脚本清单（改动后按需复跑，全部真实鼠标 / 键盘 / 触摸事件）**：
    `qa/smoke.py`（120）· `qa/check_home_v5.py`（55）· `qa/check_home_hero.py`（19）·
    `qa/check_home_figs.py`（48）· `qa/check_home_wall.py`（20）· `qa/check_home_rail.py`（20）· `qa/check_song_art.py`（87）· `qa/check_live.py`（21）·
    `qa/check_s3_pages.py`（73）· `qa/check_s4_insights.py`（83）· `qa/check_s5_requests.py`（83）·
    `qa/check_s6_about.py`（37）· `qa/check_s7_palette.py`（80）· `qa/check_s8_review.py`（59）·
    `qa/check_s8_polish.py`（40）· `qa/check_seo.py`（36）。测试支撑库 `qa/sitelib.py`
    （`setup()` / `goto` / `settle` / `Report` / `hush_stdout` / `GL_ARGS`）。
    **QA 断言自身的三条纪律**：① `js()` helper 是 `pg.evaluate('() => ' + expr)`，传 `() => {...}`
    会变成返回函数，要写 IIFE；② 排序断言别用 Python `sorted()`（UTF-16 码元序）去比
    JS `localeCompare('zh-Hans-CN')`（中文序），在页面里用 JS 自己比；③ 软件渲染（SwiftShader）
    只有 ~7fps，涉及 WebGL 的断言时序敏感，失败先重跑两次再判定，别急着改站点。

35. **封面四源与列表交互契约（2026-12-05 立，2026-12-09 三源，12-09 再扩为四源）**：
    ① **封面三个源，口径都是准确优先**：`scripts/fetch_artwork.py`（MusicBrainz + Cover Art
       Archive）为第一源，`scripts/fetch_artwork_itunes.py`（Apple Music / iTunes）补第一源
       补不到的，`scripts/fetch_artwork_netease.py`（网易云音乐）作第三源，
       `scripts/fetch_artwork_qq.py`（QQ音乐）作第四源 —— 华语独立/Vocaloid/动画角色歌
       在 MB 与 iTunes 常常没有独立发行，网易云与 QQ音乐目录最全。最容易踩的
       错配是**版本变体**（重唱 / 现场 / rerecord / Encore / 巡演）、**精选辑**、**群星合辑**
       /**综艺节目现场**，分别用「括号噪声正则」「精选辑正则 + 曲目数」「collectionArtistName
       必须是本人 / 专辑名黑名单」拦住；同一首命中多张专辑时取**最早发行的非精选发行**。
       华语歌查询与比较必须**简繁双向**：`s2twp` 对人名等词表外串不转换（林俊杰≠林俊傑），
       而且会把「发如雪」转成「發如雪」，iTunes 却收录「髮如雪」（头发义的异体字）——
       所以**搜索结果里的歌名也要走 `_variants(tn)` 的 t2s 兜底**，不能只把我们的查询词转繁，
       否则《发如雪》这种超级热的歌都会误判为无封面（2026-12-09 踩坑）。
       艺名/译名（曾轶可=Yico Tseng、黄绮珊=小霞）走 `ARTIST_ALIAS`。
       **拼盘/节目/合辑封面必须回退**：QQ音乐命中「拜年祭」「精彩音乐汇」「中华百年歌乐经典」
       「中文儿歌」「cover」等合集名时，封面是拼盘图不是原曲，宁缺勿错；
       但「影视/动画/游戏 OST」若该曲就是为作品创作（《不能说的秘密》《CLANNAD OST》
       《Frozen 2》）则保留，新歌+精选（《下雨天》收录于《优の良曲》）也算原版。
       产物规格必须一致（640px / 补 (16,18,23) 底 / WebP q82 /
       `assets/covers/<前2位>/<12位slug>.webp`）。三源都不得覆盖 `confirmed` 记录（除非
       `--force`）；并行跑第三源时用 `--db` 写独立副本，最后合并，别让两个进程同时写主库。
    ② **歌曲列表整行可点**（`page.js` 表体委托）：行内 `button/a/[data-wish]` 保持自己的行为；
       有文字选区（拖选复制）时**不跳页**；`tr[data-song]` 的 `cursor` 是 pointer。
       新增列时不要把可点区域做成 `<a>` 之外的第二套跳转。
    ③ **`♡` 与 `▶` 必须左右并排**：`.row-play` 是 `inline-grid`（block 级 grid 会独占一行），
       操作列 `.col-act` 桌面 5.2rem / ≤820 4.2rem，两键等高等大。
    ④ **历史演出按年分组**：年份是组头（`.dy` / `.dy-year`），**不要给组头挂 `.num`** ——
       `.num` 是日期芯片的类，挂上去会让「逐日揭示」与既有 QA 的 `.date-list .num`
       选择器错位（这条踩过一次：`qa/check_s3_pages.py` 直接超时）。

36. **镂空大字的字体与描边宽度（2026-12-05 固化，2026-12-07 修订）**：
    ① **镂空字不许用正文字体**。Noto Sans 的拉丁字形笔画等宽、转角方正，描边后像
       「用细线画出来的几何字」（用户原话），不是展示字体该有的样子。分工固定为：
       首页签名 `SUI` → `--block`（**Archivo Black**，宽块面，与中文黑体同族）；
       页头镂空英文 `TRACK RECORD` / `STAGE …` → `--display`（**Oswald 700**，窄体，
       十来个字母一行放得下）。中文描边（内页页头的巨型标题）继续走 `--sans`。
    ② **Archivo Black 只有 400 一个字重**：用在 `.stage-title .t-b` 时必须显式写
       `font-weight: 400`，否则继承 `.stage-title` 的 900 会合成伪粗体，笔画糊成一团。
    ③ **描边宽度只准用变量**：`--stroke-lg`（2）/ `--stroke-sm`（1）/ `--stroke-xs`（.8），
       不许再写死 px。新增描边元素要同时把它加进 `fx.js` 的 `STROKES` 表。
    ④ **锯齿有两层根因，两层都要堵**：
       (a) 非整数 DPR：`2px × 1.25 = 2.5`、`× 1.5 = 3` 个设备像素，非整数时轮廓沿线
           覆盖量在 1/2/3px 间跳 → 笔画忽粗忽细、弧线上出现方格阶梯。`fx.js` 的
           `alignStrokes()` 只对**非整数 DPR** 把宽度取整到整数设备像素（`k / dpr`）；
           整数倍屏保持 2px 基准（本身就是整数物理像素）。DPR 变化不一定触发 resize，
           所以 resize 时一律重算。
       (b) **字体掉回正文族**（2026-12-07 实测）：Archivo Black 原来只从 Google Fonts 拉，
           CDN 一卡就 fallback 到 Noto Sans SC —— 等宽直线字形描边后就是用户说的「CSS 硬画」
           方格阶梯，而且时好时坏。**镂空字字体必须自托管**：两个 latin 子集共 31 KB 放在
           `scripts/sitegen/assets/fonts/`，`tokens.css` 顶部 `@font-face` + `skeleton.html`
           preload；CDN link 里移除 Archivo Black 与 Oswald 700，避免重复请求。
           新增镂空字字体同样办理，不许只依赖 CDN。
    ⑤ 验证方法：纯黑背景 + 白色描边截单字母放大两倍看弧线；别在封面照片背景上判断，
       照片本身的灰阶会把「边缘过渡」和「锯齿」混在一起。
    ⑥ 验收 `qa/check_sui_strokes.py`（24 项）：四档 DPR 都落在整数物理像素、显式 400、
       阻断 Google Fonts 后 Archivo Black 仍加载且 S 字形与联网时逐像素一致（差异 <0.1%）、
       页头镂空英文走本地 Oswald 700。

37. **首页立绘是 WebGL 贴图，不是 DOM 图（2026-12-05 固化）**：
    v5 首页的立绘由 `assets/home/stage.js` 以 `PlaneGeometry + MeshBasicMaterial` 渲染，
    DOM 里只有一个兜底 `<img class="stage-fallback-art">`（WebGL 不可用时才显示）。
    ① **尺寸由 `fitHero()` 算，别去 CSS 找**：窄图按高度撑满 `HERO_H`，宽图按宽度上限
       （`HERO_W_MAX`，桌面 `HERO_H×0.60`、窄屏 `×0.46`）反算高度。半身像的宽高比是全身
       立绘的两倍，不设宽度上限会横向撑出画面、在手机上压住「场演出」数字；
       **但也不能让它撑满 `HERO_H`** —— 顶部对齐后底边会一路压到 `.stage-lede` 那段导语上
       （1440×900 实测重叠 16px，1440×768 更紧），渐隐还会跑出舞台可视区。
    ② **位置一律顶部对齐**（`FLOOR_Y + HERO_H - heroH/2`）：切换时头顶不动，只有身体长短变化。
       改成底部对齐会让不同比例立绘切换时脸上下跳一截。
    ③ **换图必须走 `setHero()`**：它先淡到近零（`swap`→0）再换贴图再淡入，并带**代次守卫**
       （`heroToken`）——连点/连切时旧回调直接丢弃，否则两张图会互相覆盖、出现「刚切完就被切走」。
       不要直接写 `heroMat.map`。
    ④ **首页只轮 `HERO_ART` 前两张**（`view-home.js` 的 `slice(0, 2)`），5.6 秒一张；
       `reduced()`（减弱动效）下完全不轮换。想恢复「轮全部」就把 `slice(0, 2)` 去掉。
    ⑤ **半身截断图必须在产图阶段处理**（`build_hero_assets.py` 的 `SOFT_EDGE` 表），不能在
       前端用 CSS/Shader 糊。`cut_white` 决定走哪条路：
       · **源图已是透明底 → `cut_white: False`，只做底部渐隐**。再按颜色抠一次是危险的：
         它的白衬衫、白手臂就是不透明内容，会被「高亮 + 平坦」判据当背景挖空。
       · **下半截是白色画布 → `cut_white: True`**：只做羽化会把白底变成一团**发光的白雾**，
         比硬切更扎眼。顺序是：去白底（局部方差 9×9 区分「平面白底」与「有笔触的白衣服」
         + 只吃与四边/已透明区连通的连通域）→ 反白底混合去白毛边 → 左右 2% 羽化 → 底部渐隐。
         底部渐隐带里被手臂隔开的白色碎片靠「底部带内平坦浅色一律当背景」兜住。
    ⑥ 验收看几何与 alpha 曲线，不看截图：`qa/check_home_hero.py`（19 项），
       其中「三档视口立绘底边不越过 `.stage-lede` 顶边」就是上面 ① 那条踩出来的。

38. **首页「01 数字」五张卡是受控滚轮分页，不是原生滚动（2026-12-05 固化）**：
    实现全在 `view-home.js` 的 figures pager（`figs` / `figStep` / `figEngage` / `figOnWheel`）。
    ① **一格滚轮 = 一张卡**，动画 620ms；动画结束后再挡 180ms（合计 800ms 缓冲期），
       这段时间内连滚多少下都只吞事件、不换卡——这是「一次快滑掠过五张」的直接对策。
       改 `FIG_TWEEN` 时 `FIG_LOCK` 要跟着走，缓冲期短于动画会出现「动画没完就接下一格」。
    ② **落地位置一律现算**：`目标_i = stackTop + Σ(前面各卡高度 + 下边距) − 这张卡的 sticky top`。
       `.stack` 不是 sticky（只有卡片是），它的文档位置任何时候都准；卡片高度与 margin 也不受
       sticky 影响，所以这套式子在任何滚动位置、任何窗口尺寸下都成立，**不要改成存状态**。
       ⚠️ 步长天然不等（每张卡高 = `100vh − 顶栏 − i×1.6rem`），**不许用「索引 × 常数」**。
    ③ **上下两端的边界必须交还原生滚动**：最后一张停稳后再往下、第一张再往上，都**不**
       `preventDefault`。放行标记 `releaseDown` **只能在「回到卡片区上方」时清**——
       实测在「刚滚过最后一张」时清会被下一格滚轮重新接管、把页面拽回第五张
       （6089 → 5789，表现成「怎么滚都滚不出去」）。向上那一半见 ⑩。
    ④ **进入卡片区的那一格不能白吞**：若已经正好停在某张卡上（`off` ≤ 1px），这一格要当
       普通翻页继续走；只有真的需要补位移（`|off| > 1`）才吃掉它并上锁。否则「点右侧章节导航
       01 再滚一下」会白滚一格、还连带 800ms 缓冲。
    ⑤ 从下往上进入要落到**最后一张**：`figNearest` 按**距离**取，不能按「已经过了哪张」
       （从下方接近时用户常停在两张之间，按后者会算成前一张，一进来就跳一格）。
       同理 `figOnScroll` 在非动画期间用 `figNearest` 校准序号，兜住滚动条 / 键盘改位置。
    ⑥ **只在精确指针 + 宽 > 720 + 未开减弱动效时接管**；触屏（swipe 本身一张一屏，
       硬接管要跟惯性打架）与减弱动效一律走原生滚动。弹层打开与
       `.overlay / #playerPanel / .ch-rail / .pal` 上的滚轮不接管。
       ⚠️ 「弹层打开」的滚动锁有**两种写法**，判据必须都认（见 ⑭）：模态走内联
       `style.overflow='hidden'`，全局检索面板走 `html.is-pal body { overflow:hidden }`。
    ⑦ 全站 `html { scroll-behavior: smooth }` 会让逐帧 `scrollTo` 自起动画，**滚之前必须
       临时把 `scroll-behavior` 设成 `auto`**（`figScroll()` 已封装），否则翻页会抖着走。
    ⑧ 分页接管时**不挂 IntersectionObserver 放数字**（五张卡叠在同一处，IO 会一次放完五个），
       改由 `figCount(i)` 逐张触发；没接管的环境仍走原来的视口判据。
    ⑩ **放行是「方向状态」，不是一次性动作；两个方向各一个标记**（2026-12-06 修）：
       `releaseDown` 管往下、`releaseUp` 管往上，**只在方向反过来时清**。
       旧版只有 `releaseDown`，症状是：第一张往上的**第一格**放行了（原生滚 120px），
       **第二格**又落进接管分支被 `figEngage` 补回卡上，y 在 `t0−120` 和 `t0` 之间反复弹
       —— 用户原话「想往上回到首页起始页，怎么都上不去」。
       ⚠️ 光加 `releaseUp` 不够，`entering` 判据得一起改（见 ⑪），两处是同一个触发链。
    ⑪ **`entering` 必须「方向 + 所在侧」同时成立**（2026-12-06 修）：在卡片区**上方**只接受
       往下进入（`y + Δ + 8 ≥ t0`）、在**下方**只接受往上进入（`y − Δ − 8 ≤ tEnd`）、
       已经在区间内（`t0−8 ≤ y ≤ tEnd+8`）才无条件接管（滚动条 / 键盘挪进来的）。
       旧版向上只判 `y − Δ ≤ tEnd`，卡片区上方同样满足 → 停在首页立绘那屏往上一滚，
       y 直接 `0 → 2562`，被反着拽进第一张卡。
    ⑫ **进卡片区的补位一律走动画，不许瞬移**（2026-12-06 修）：旧版 `|off| ≤ 240` 直接
       `scrollTo`，一进卡片区就硬跳 100~240px，滚轮上读作「抽了一下」。
       时长 `min(420, 140 + .55 × |off|)`（比一次翻页略短，读作「吸过来」）。
    ⑬ **`scroll-behavior` 只在每段动画的首尾各改一次**，不要每帧改：`figScroll()` 每帧
       `'auto'` → 还原 = 每秒 60 次内联样式失效 + 重算，是「偶发顿一下」的来源。
       直接 `window.scrollTo` 的动画循环里由 `figSmooth(true/false)` 包住首尾；
       还原成**「空」**而不是存原值 —— 万一撞上 `C.scrollY` 的临时 `auto`，存下来的
       就是 `auto`，还回去会把全站平滑滚动永久关掉。
    ⑭ 验收 `qa/check_home_figs.py`（48 项），断言基于**布局事实**（是否正好停在 sticky top、
       露出条是否 1.6rem），不要用 pager 自己的目标值验证它自己。
       ⚠️ 边界类断言必须测**连续多格**：旧版只滚一格就断言「能退出去」，于是 ⑩ 那个 bug
       一直绿着放过去。另外「是动画不是瞬移」不能用「等 70ms 再取一个 y」——
       一次 evaluate 往返在负载下就能吃掉 100ms+，采样点会飘到动画末尾；
       要**记录 scroll 事件流**看位置变化的时间跨度（瞬移≈0，动画≈时长）。
    ⑮ **起始屏 →「01 数字」是一整段过场，不是一格一格滚**（2026-12-06 夜间加）：
       舞台段 `--p` 的推进跨度 1502px（`stage 高 − stage-pin 高`），加上舞台滑出、
       01 从下方顶上来还有 1063px，第一张卡在 y=2565 —— 原生滚要 **26 格**才进得去。
       实现是 `figIntro()`：一格滚轮触发，rAF 直接推 `scrollTo` 播完整段，落点 = 第一张卡。
       ① 触发条件是「未接管 + 向下 + `y < t0 − 8`」，必须排在 `entering` 判据**之前**
          （后者要一格一格凑，从顶端出发要 26 格）。
       ② 时长 `min(1500, max(620, 500 + Δ × 0.38))`；缓动用**对称 sine**，不用
          easeInOutCubic —— cubic 起步导数 0，1500ms 里前 80ms 只走 15px，读作「没反应」。
       ③ **防打断要靠 `figs.intro` 这个独立标记**：过场期间 `engaged` 还是 false，
          没有它下一格会又落进「进入 01」那条、从半路重启动画（距离变短、时长变短 →
          「卡一下又加速」）。触控板一次滑动会连发十几格，全靠它吞。
       ④ 过场结束的落点要**重新现算一次** `figTargets()`：期间字体换上来会改卡片高度，
          差值 > 1px 就再用 `figSeek(..., 220)` 补一小段，不许瞬移。
       ⑤ **只接管向下**。向上退出仍是原生逐格（⑩ 的 `releaseUp` 放行），
          改成「一格倒放」会撞到「连续四格逐格退出去」那条手感与断言。
       ⑥ 验收在 `qa/check_home_figs.py` 的 G 组：一格起过场 / 260ms 内已在推进 /
          中途连发五格不重启不多翻 / 落点 = 第一张卡 / `--p` 播到 1 / 数字已滚 /
          跨 ≥ 800ms / 全程单调 / 过场后仍能翻第二张 / 舞台中段出发同样播完。

    ⑯ **弹层锁滚动有两种写法，判据要都认 —— 否则面板里翻页会传到首页（2026-12-07 修）**：
       `figOnWheel` 原来只判内联 `document.body.style.overflow === 'hidden'`
       （`components.js` 的模态正是这么锁的），但**全局检索面板（`palette.js`）用的是
       `html.is-pal body { overflow:hidden }` 这条 CSS 类锁，内联始终是空的** → 判据失效 →
       在检索框里往下翻搜索结果，滚轮落进下面的分支：起始屏直接播「起始屏 → 01」那整段
       1500ms 过场（页面在面板背后偷偷跳到 2564），已进卡片区则变成换卡。
       用户原话「点顶部搜索框搜内容，想往下翻页，结果触发了首页强制翻页那个动画」。
       → 判据改成三条并列：内联 overflow、`html.is-pal` 类、`closest('.pal')`。
       ⚠️ 别只放宽 `.pal` 一条就完事：锁滚动的是 `html` 上的类，事件 target 未必在面板里
       （veil 边缘、滚动条、将来换结构），类判据是兜底。
       ⚠️ QA 里滚轮落点**必须在视口内**：`mouse.move` 到 `.stack` 的 bounding_box 会落到
       视口外（它在文档里从 y≈2626 起），那一下只走原生滚动，会误判成「分页被修废了」。
       验证时用 `wheel_viewport()`（鼠标放视口中部）代替。
       验收 `qa/check_palette_wheel.py`（30 项，桌面 + 平板）：面板里连滚 3 格 → scrollY 不动、
       `intro` 不启动、idx 不变、面板仍开、`.pal-results.scrollTop` 真的增长（「不翻页」不能
       靠把滚轮吃掉换来）；对照组：面板关掉后同一位置一格照常进 01、再一格换卡。
       A/B：拆掉修复后 y 0→2564、resTop 0→0；恢复后 y 保持 0、resTop 0→833。

39. **详情页原曲封面按「唱片封套」摆，不许当横幅用（2026-12-05 固化）**：
    实现在 `view-song.js` 的 `artBlock` + `stage.css` 的 `.pg-album` 一组。
    ① **方图必须按正方形放**：封套 300×300（1024 收 200、640 以下 172~200），
       `object-fit: cover` 只是因为源图本来就是 1:1（`fetch_artwork.py` 会补底成正方形）。
       旧写法 `width:100% + max-height:22vh + object-fit:cover` 会把 640 的方图拉到
       1440×199 —— 封面上的标题被横向拉变形、只剩中间一条，这是上一版「意义不明」的全部原因。
    ② **分辨率铁律：封套显示宽 × 设备像素比 ≤ 640**（源图规格 `THUMB = 640`）。
       桌面 300×2=600、平板 200×2=400、手机 172×3=516。想放大封套先去提源图，
       只改 CSS 就等于把小图放大 —— 用户抱怨的正是这个。灯箱同样封顶
       `min(640px, calc(100vh - 280px))`，**两个上限缺一不可**：只封宽不封高，
       640 的图会把弹层标题栏顶出去、打开就要滚动（实测 900 高视口可用高度约 620）。
    ③ **三栏要对齐到底**：封套 / 展签 / 字段表顶边齐平、底边齐平（±2px）。
       字段表是原来横条 `kpi` 收成的竖排（`.alb-stats`），`grid-auto-rows: 1fr` 让它均分
       封套的高度；640 以下改单列时要把 `grid-auto-rows` 退回 `auto`，否则四行被压成 26px。
    ④ **整块必须有底边线**：展签字数不够铺满版心，右边必然留空气；没收边线读作「没做完」，
       有线才读作「留白」。同理展签贴顶排（不做 `space-between`）—— 注解贴底会和上面的
       原唱拉出 100px 空白、读成不相干的两块。
    ⑤ **`responsive.css` 在 bundle 里排在 `stage.css` 之前**，裸类名会被盖掉。
       这块的断点必须写成 `.pg-main .pg-album` / `.pg-main .alb-cover` 提特异性
       （实测 390 宽下裸类名仍是三列、横向溢出到 689px）。
    ⑥ 无封面（`status != confirmed`，326 首）**不渲染空壳**，退回 `.pg-main > .kpi`。
       展签里的专辑名与出处来自 `datalayer.py` 注入的 `song.album` / `song.artSrc`
       （只取 confirmed 记录的 `album` / `source`，`source` 前端映射成
       `Cover Art Archive` / `Apple Music`），`review` 仍然不展示 —— 准确性优先于覆盖率。
    ⑦ 验收 `qa/check_song_art.py`（40 项）：封套正方形、显示宽×DPR 不超源图、三栏顶/底齐平、
       灯箱 1:1 不滚动、长专辑名不撑破（用 `开往春天的地铁` 这种 30 字符专辑名测）、
       三视口零横向溢出、无封面歌（`愛言葉`）正确回退。`check_s3_pages.py` 的「指标条四格」
       已改成同时认 `.alb-stats > div` 与 `.pg-main > .kpi > div`。

40. **站内跳转与「可点」样式（v5.1，2026-12-05 固化）**：
    目标：凡是「有明确关联目标」的内容（原唱 / 语言 / 档次 / 场次 / 日期 / 月份 / 标签 /
    点歌人 / 数字统计）都要能点，且**看得出能点**。实现在 `core.js` 的 `jumpTo` /
    `jumpWithin` / `flash` / `scrollY` + 全站捕获阶段 `data-jump` 委托。
    ① **同页跳转绝不改 hash**：改 hash 会触发路由重渲（整页闪一下 + 回顶部 + 再滚下来）。
       同页一律 `data-jump="<锚点名>"`，由 `document` 捕获阶段 `preventDefault` 后交给
       `C.jumpWithin()`；跨页才用 `href="#/…"`。
    ② **落点现读顶栏**：`top = rect.top + scrollY − --head-h − 16`。`--head-h` 窄屏会变
       （390 下 70 上下、桌面 78），写死常数在窄屏会偏十几像素。
    ③ **`html{scroll-behavior:smooth}` 会吃掉 `behavior:'auto'`**：要「立刻到位」必须
       临时把 CSS 值设成 `auto`（`C.scrollY` / `scrollTopInstant` 同一手法），否则
       `?at=` 深链会从顶部一路平滑滚过去，看起来像加载慢。
    ④ **`?at=<anchor>` 是可分享锚点**，由 `finishRender()` 统一处理（首次进入 + 切页都走），
       等 `document.fonts.ready` + 300ms 兜底再定位 —— Web 字体换上来后页头变高，早定位偏几十像素。
    ⑤ **深链参数只摘自己那两个键**：`?aud=` / `?song=` 打开弹层后从 params 里删掉 aud/song、
       **其余原样保留**。用「重建 {kind,m}」的写法会把用户带来的参数改掉（地址栏变
       `#/requests?kind=month&m=2026-12`，踩过一次）。
    ⑥ **高亮必须闪得住**：`.is-flash` + `@keyframes jumpFlash` 1.9s，关键帧 8% 满强度、
       60% 仍留 .8/.55。只在开头闪一下等于没有（滚动缓动收尾约 900ms，那时已淡成残影）。
       重复点同一入口要**先摘类 → `void offsetWidth` → 再挂**，否则第二次不重放。
    ⑦ **`.il` 是唯一的「纯文字可点」样式**（`base.css`）。新增可点文字**必须复用它**，
       不要再写一套 hover。三条细节：用 `text-decoration` 不用 `border-bottom`（跟基线走、
       不占行高）；表格内改点线（一屏 50 行实线会像「填满横线」）；黑场 / 舞台页头改金色。
       整格链接（`.kpi > a` / `.alb-stats > a`）走「悬停底色 + 右下角 ↗」，触屏常留 .45 的 ↗。
    ⑧ **原唱筛选是 `?artist=` 精确匹配**，不是 `?q=` 模糊搜 —— 后者会带出翻唱、同名歌、
       以及歌名里含这几个字的别的曲子。`D.querySongs` 的 `artist` 项、`view-songs.js` 的
       state / syncUrl / 「当前范围」条三处要同步加，缺一处就会出现「点了但筛选没生效」。
       多歌手由构建期 `artists` 数组拆开后逐位匹配（整串老链接仍兼容），见规则 53。
    ⑨ **不做假入口**：页面上没有对应区块就不给入口。演出日页的「累计演唱 / 首唱」至今不可点，
       就是因为没有可去的地方 —— 假入口比没有入口更坏。
    ⑩ **滚动带 / marquee 里有链接必须 `:hover` 暂停动画**，否则滑着点不中。
    ⑪ 验收 `qa/check_links.py`（105 项，三视口）：落点贴顶栏 ±12px、`.is-flash` 真的挂上
       且 1.9s 后摘除、`?at=` 直进可复现、`?aud=` 弹层打开且地址栏不残留、`?artist=` 命中数
       与档案一致、`.il` 计算样式为 `underline`、**所有站内 hash 链接的路由都在白名单里**、
       四类页面零横向溢出、零 console 报错。**新增路由要同步 `ROUTES_OK`**（漏 `#/review`
       会把正常链接报成死链）。

41. **右栏视觉素材：歌曲页「唱片展台」/ 演出日「本场立绘」（v5.2，2026-12-05 固化）**：
    ① ~~**歌曲页的展台是网格直接子节点，不是 aside 的子节点**。~~
       **v5.3 起作废（封面进页头）**；下面这条的历史价值是「别把展台塞进 aside」这个教训，
       现在右栏首块换成了 `.side-record`，规则同构，以规则 43③ 为准。原记录：DOM 顺序 =
       `.side-album` → `.sd-col` → `.detail-side`；桌面靠 `grid-column/grid-row` 摆进
       右列第 1 行，手机（≤1024 单列）把三条定位 reset 成 `auto` 就按 DOM 顺序读，
       封面仍在页首第一屏。**别改成「塞进 aside 里」**——那样手机上封面会掉到
       「历史演出」后面（实测，见 `qa/check_song_art.py` 的 `封套在时间轴之前`）。
    ② **分辨率铁律不变**：封套显示宽 × DPR ≤ 640。桌面 300（600 @2x）、≤1024 收 240
       （480）、≤640 收 200（600 @3x）。单列后展台整块要封 520 宽，否则展签的字
       拉得比封面宽三倍、读成两张不相干的表。
    ③ **展签纵向顺序固定**：小标（ALBUM COVER）→ 封套 → 专辑名 → 原唱 → 注解 → 来源 →
       四格字段。专辑名必须留 `margin-top`（封套自带投影，贴上会像压在封面上）；
       `album` 为空（62 首，多为单曲）时标题退回「《歌名》」+ `.is-track` 斜体，
       不留没有主语的展签。
    ④ ~~**没有封面（326 首）不渲染空壳**：`.side-album` 不出现，页首照旧铺 `P.kpi` 四格。~~
       **v5.3 起作废**：封面已搬到页头、右栏固定为「演唱信息」，没有封面时页头不出空壳但右栏照旧四行，
       不再回退 `P.kpi`。以规则 43 为准。
    ⑤ **立绘清单唯一维护点是 `builder.py` 的 `LIVE_ART`**（注入 `window.SUI.liveArt`），
       只收**透明底**立绘（仓库里的成片是 `assets/hero/*.webp`，由透明 PNG 处理而来；
       `assets/hero-src/` 是空的，源 PNG 不在仓库里）。筛选口径：单人竖构图、
       重心在上半身（会被裁到 3:4）、深色/辨识度高的服装优先。
    ⑥ **立绘按日期确定性取模，禁止随机**：`h = h*31 + charCode(date)`，同一场刷新 /
       分享 / 前进后退都是同一张，不同演出日换人。用 `Math.random` / sessionStorage
       会让「本场」变成随机贴图。
    ⑦ **三条防突兀的处理缺一不可**：`aspect-ratio: 3/4` + `object-fit: cover` +
       `object-position: center top`（否则原比例 1:2.8 塞进 340 栏只有 120px 宽）；
       底边 `mask-image: linear-gradient(#000 0 58%, transparent 97%)`（cover 会裁掉
       小腿，半身立绘本来就在腰上，硬切口是一条直线）；
       `.live-grid { align-items: stretch }` + `.lv-art { margin-top: auto }`
       （否则右栏比左列短时立绘浮在半空，接不住页底）。
    ⑧ **≤1024 立绘封 400 宽并居中**，不要右对齐 —— 单列后 820 宽页面里右对齐会让它
       孤零零挂一边、左边空出半屏。
    ⑨ 验收 `qa/check_song_art.py`（69 项）：展台在第 2 列 / 与左列顶边齐平 ±2px /
       纵向各段递进 / 不超采样 / 长专辑名折行不溢出 / 无封面只剩两栏 / 手机封面在时间轴前；
       立绘 naturalWidth > 0、3:4、cover、mask 是 gradient、贴右栏底边 ±2px、不遮点歌记录、
       同日期同图、不同日期换图、窄屏 ≤ 400。改这块**必须重跑**它。

42. **岁己装饰体系 v6：年轮 / 唱片纹（2026-12-05 固化）**：
    ① **核心图形只有一种：同心圆**。选它是因为两条语义同时成立 ——「岁」＝年轮，
       而在音乐档案里同心细线就是黑胶唱片纹。**新增装饰前先问：这个图形有没有
       第二条语义？** 只有一条的，是贴纸，不做。
    ② **全部落在 `sui.css` 末尾的 v6 段落**（装饰唯一维护点）。四条分层纪律：
       纹（页头/页脚的半张唱片）／霜（黑场角落 `#87EAFF`，alpha ≤ .07）／
       色（冰蓝→绯红 1px，**全站只有一处**：页脚署名条上边线）／
       鸟（关于页年轮外圈上的一只，**全站仅此一只**）。
    ③ ⚠ **同特异性会被后加载文件整条盖掉**：bundle 顺序是
       `tokens → base → sui → layout → components → views → responsive → home → stage → palette`。
       `sui.css` 里给 `.pg-head::before` 写的背景会被 `stage.css` 的同名规则覆盖（实测背景被重置），
       正确写法是 `header.pg-head::before`；`.foot-sign` 同理要写 `.site-foot .foot-sign`
       （layout.css 用 `background` 简写会抹掉那条渐变线）。**改完必须看计算样式，不能只看源码**。
    ④ **伪元素纹样必须沉在内容之下**：`.pg-head-in` 要 `position:relative; z-index:1`，
       否则弧线压住标题 —— 颜色淡，第一眼未必看得出。同时纹样一律
       `position:absolute + pointer-events:none + 不进文档流`（v3.6 水印的负 `right`
       就在窄屏顶出过横向滚动条）。
    ⑤ **窄屏要「稀释」而不是「缩小」**：≤640 的细沟间距从 24px **拉到 26px**、主沟 156px、
       遮罩收到 18%→52%。按桌面密度直接缩，358px 版心会糊成网格（实测截图对比过）。
    ⑥ **`.sui-bird` 是遮罩空元素，`height:auto` 会塌成 0**。做「停在线上的鸟」时必须写死
       `width/height`，且位置按 `R0 + 最后一层累计半径` 算 —— 不是 `RMAX`（差一个 R0，第一版踩空）。
    ⑦ **关于页年轮是真数据**：每年长一层、**层厚 ∝ 当年演唱次数**、半径逐层累加。
       不要退回「半径 ∝ 次数」：2022（483）与 2026（465）会重合、五年挤成三圈，像靶心。
       环数必须等于年份数，图例数字必须能由 `D.dayIndex()` 独立重算出来。
    ⑧ 触屏上 `.pg-head:hover` 会「粘住」，点亮效果要包在 `@media (hover: hover)` 里；
       打印时页头/页脚的纯装饰层隐藏（黑场已翻白纸），年轮图保留。
    ⑨ 验收 `qa/check_motifs_v6.py`（36 项，含五视口 × 七路由零溢出）。改这块**必须重跑**它。

43. **歌曲页页头封套 + 右栏「演唱信息」（v5.3，2026-12-06 固化）**：
    ① **封面是页头网格的一等公民，不是绝对定位**。`P.head({ cover })` 让 `.pg-head-in` 挂
       `.has-cover`，切成 `"top top" / "title cover" / "bottom bottom"` 三行两列；封面在标题行、
       `align-self: start` 贴右上。用 `position: absolute` 会在长歌名换行时压到标题或动作键上 ——
       歌名字号是 clamp，行数不确定，绝对定位算不出安全位置。
    ② **`.has-cover` 只在传了 cover 时挂**，其余页头一个字都不动。别把两列网格写成全局。
    ③ **右栏首块必须是 `.side-record`（标题「演唱信息」）**：封面上去之后这一列不能删空，
       四项字段本来就属于这首歌，不是封面的附庸。没有封面的歌也照样有这一块 ——
       旧的「无封面 → 回退 `P.kpi` 横条」分支已删除，别再分两套布局。
    ④ **分辨率铁律沿用**：`clamp(150px, 19vw, 270px)`；270×2 = 540、156×3 = 468，都 ≤ 640 源图。
       想放大先提源图，别只改 CSS。
    ⑤ **「封面取自原曲专辑…与封面这张不是同一个录音」那句是用户明确要求删掉的**，
       不要以「更清楚」为理由补回来。图注只写 专辑名（歌名 ≠ 专辑名时）+ 来源；
       `album` 为空或等于歌名时写「原曲封面」，不留空标题。
    ⑥ 响应式：≤1024 页头回单列（档案号 → 标题 → 封面 → 动作行）；≤640 封面收 `clamp(128px,40vw,176px)`。
    ⑦ 验收 `qa/check_song_art.py`（87 项）：封套正方形 / 贴版心右缘 ±2px / 不压标题 /
       在档案号下、动作行上 / 右栏四行且不含图 / 灯箱 1:1 / 无封面空态 / 三视口不超采样。
       改这块**必须重跑**它。

44. **数据洞察：一页读到底（v5.4，2026-12-06 固化）**：
    ① **不要再加回页签或折叠**。用户要的是「从上往下滚就能看完」，任何一次点击都是理解成本。
       四段顺序固定：01 演唱日历 → 02 月度趋势 → 03 标签分布 → 04 原唱排行。
    ② **日历必须「一年一条、一月一块」**：每个 `.im` 自带 7 行网格与自己的月份标签。
       不要退回「一整年 53 列 + 独立月份标尺靠 grid-column 对齐」—— 列宽一四舍五入，
       标签就飘到隔壁月份头上（v5 的实测问题）。放不下时整月换行，**永不横向滚动**。
    ③ **星期轴只有一条，≤820 必须隐藏**：月份换行后一条轴只管第一排，留着反而骗人。
    ④ **「之最」的数字必须能被独立重算**：`qa/check_s4_insights.py` 用 `dayIndex` 复算
       峰值年 / 峰值月 / 最大停歇间隔去对账。写死数字会在下次数据刷新后静默变成谎话。
    ⑤ **条形默认就是最终宽度**，只在 `.fx-rv:not(.fx-in)` 时回到 `scaleX(0)` ——
       JS 没跑时条形必须本来就看得见（与规则 42⑦ 同一个原则）。
    ⑥ **四张明细表已删除，不要再加回来**（200 余行数字，用户明确说不要密集表格）。
       需要精确值时看条形右端的数。
    ⑦ 旧链接 `?tab=trend` / `?tab=tags` 仍要能用：映射到 `ins-trend` / `ins-tags` 段落并滚过去。
    ⑧ 验收 `qa/check_s4_insights.py`（83 项）：无页签无表格 / 四段顺序 / 之最对账 /
       档位 = 当天次数 / 悬停与方向键 / 趋势 role=img / 条形比例与链接 / 五视口零溢出 /
       减弱动效全可见。改这块**必须重跑**它，并同时跑 `qa/check_links.py`（锚点名单含 `record`）。

45. **首页唱片墙加载预算（2026-12-06 深夜固化）**：
    那是全站最大的单次资源开销 —— 6×22 = 132 个格子，每个都是不同封面。松一格，
    用户体感就是「首页要转半天」。此前线上实测 5.04 MB / 5 秒，改后 1.01 MB。
    ① **墙只用 `assets/wall/` 的 256 小图**（`datalayer` 注入的 `song.wall`）。
       640 原图只给详情页封套用（显示宽 270 × DPR2 = 540）。删掉 `wall` 或改回 `s.art`，
       首屏立刻回到 5 MB，界面上一点都看不出来，只有用户在等。
    ② **小图由 `scripts/build_wall_assets.py` 产出**（Pillow，`py -3.10` 跑，增量幂等）；
       `docs/assets/wall/` 入库，构建不生成它。加封面后要重跑。
    ③ **`TEX_SIZE`（=256）必须真的生效**：`stage.js` 的 `fitTex()` 把超尺寸源图缩进 canvas，
       旧纹理 `dispose()`。这个常量曾写了半个月却没被用过（132 张就白吃 216 MB 显存）。
    ④ **闸门按「已完成数」开，不按「已派发数」**（`FIRST_WAVE` 桌面 56 / 手机 28）。
       按已派发开闸，刚派出 56 个就补满并发，等于没分批。
    ⑤ **验收 `qa/check_home_wall.py`（20 项）**：`covers` 请求数必须为 0、总字节 ≤ 1.8 MB、
       单张 ≤ 48 KB、纹理 256、桌面 132 / 手机 70 格、首批 5 秒内、减弱动效照样铺满。
       数 `lit` 前要等 `delay`（最远 ≈1.85s），否则只数得到前排 —— 首版脚本就这样误报两条例。

46. **首页版心要给右侧章节轨让出安全区（2026-12-06 深夜三固化）**：
    用户截图：`02 场次` 的红色高亮压在正文那一行的「→」上。根因**不是层级**，是版心没让位 ——
    轨 `position:fixed; right:1.1rem`，选中项带中文时宽 100px，左缘在 `视口 − 118px`；
    首页版心只留 `--pad-x`（上限 56px），文字右缘在 `视口 − 56px`，**比轨还往右 62px**。
    内页早有 `html.is-stage:has(.ch-rail) .pg-main { padding-right }`，但首页是 `bare`、
    没有 `.pg-main`，就漏了。**动手前先看首页有没有这层容器，别照抄内页那条选择器。**
    ① 安全区是一个变量 `--pad-r`：`tokens.css` 默认 `= --pad-x`（无轨页面完全不受影响），
       `html.is-home` 撑到 `calc(--pad-x + 7rem)`（上限 168px），`≤1024` 收回。
       ⚠️ 默认值必须给，否则裸类名（`.sec-flag` 内页也用）在拿不到变量时整条 `padding`
       会变成 invalid，上下内边距一起丢。
    ② 透明容器只用 `padding-right: var(--pad-r)`；**有可见盒子的（`sec-flag` 底边线、
       `reunion-best` 黑底）必须 `margin-right: var(--pad-r)` + 右内边距归零** ——
       底线与底色画在 border-box 上，光靠 padding 收不住；两个都设会白退一倍。
    ③ `margin-left: auto` 要留着：内容在「扣除轨道后的区域」里居中，不是硬靠左。
    ④ **居中排版的块（`outro-inner`）不要留安全区** —— 最宽 400px，天然碰不到轨；
       留了只会让整块左偏。
    ⑤ 轨的配色要跟背景走（`view-home.js` 的 `railTone()`）：`--ink-3` 深灰压在黑场卡 /
       05 收尾 / 舞台段上等于看不见。舞台段 / `ch-05` / `ch-01` 的第 2、4 张卡
       （`nth-child(even)`）切 `on-plate`。翻页、接管、过场结束、拖滚动条停卡四条路径都要刷 ——
       **只写在 `engaged` 分支里不够**：拖滚动条进来时 `engaged` 一直是 false。
    ⑥ 验收 `qa/check_home_rail.py`（20 项）：**用 Range 取文字真实矩形**与轨求交，
       不许拿元素 border-box 比（`section` / 整屏背景天然全宽，必误报）。覆盖 6 视口 × 5 章节、
       轨 `fixed/z=300/宽≤120`、无横向溢出、`≤1024` 隐藏且安全区收回、7 个场景配色。

47. **语言分类页分批载入（2026-12-06 深夜四固化）**：
    旧版一进 `#/languages` 就把四张语言表全量建完（1172 行），4 倍 CPU 降速下最长帧 5113ms。
    改成每张表首屏 48 行、滚动续 60 行一批。
    ① **批次大小有实测依据**：120 行 = 67ms（4x 下 520ms，滚动会顿），60 行 = 38ms（281ms）。
       想再调先量，别凭感觉。
    ② **续载方向判据要分开**：只在脚注落在 `视口下沿 −400 ~ +120px` 时续；脚注已滚到上方
       = 用户正往上走，**不许续**（在他背后动页面）。同时 `state.seenTick === scrollTick`
       保证一个手势只续一批 —— 少了这条，触控板一次滑动会连开三批。
    ③ **`FX.fill` 的「前缀追加」分支不能删**：续载时旧行恰好是新顺序的前 k 行，走原来的
       「key 集合变了 → `tbody.textContent = ''` 整批重建」会闪。判前缀只 `appendChild`，
       已有行 `isSameNode` 不变。
    ④ **必须关滚动锚定**：`.tbl-wrap` 与 `.tb-foot` 加 `overflow-anchor: none`。
       否则追加行时浏览器补偿位置 → 脚注被钉在屏幕里 → 又触发下一轮续载 → 一屏载完
       甚至把视口拽走（实测 9360 / 10238px）。`paintPinned()` 记 `scrollY` 补回是第二道保险。
    ⑤ **跳转不许用 `scroll-behavior: smooth`**：异步期间上面的表还在长高，落点会过期
       （实测偏 1691px）。自绘 rAF + 对称 sine，`jumpLock` 锁到落地。
    ⑥ **`arm()` 必须幂等**：跳转会再调一次，不幂等就把表从 528 行缩回 48 行。
    ⑦ 验收 `qa/check_lang_lazy.py`（34 项，连跑三次）+ `qa/check_s3_pages.py`（74 项）。
       ⚠️ `check_s3_pages` 里语言页的 FLIP 只能在「已全部载入的小表」上验（点分布条跳韩语），
       大表排序会换掉这批歌，集合变了本就该重建。

48. **歌切匹配必须覆盖「前 1~2 日」的延迟上传（2026-12-07 固化）**：
    用户明确要求：以后提交歌名时顺便搜歌切，且**重点搜前几日的歌切**，因为 B站歌切不一定当天形成，
    常晚 1~2 天才上传。实现在 `process_submission.py` 的 3b：先按老规矩用严格早于提交日的缓存
    离线匹配（3a，确定性），再**主动抓最新 3 页**（合集倒序）落 `clips_<今天>.json` 并幂等重匹配。
    ① 别把 3a 删了 —— 它不依赖网络，是提交主流程的确定性基线；3b 是补充，不是替代。
    ② 抓取失败只 WARN、不中断提交；没有 playwright 时退回 `py -3.10`，再没有就跳过。
    ③ `data/clips/` 是 gitignore 中间产物，只提交 `song_bilibili_map.json`。
    ④ 实测一次补回 14 条，匹配歌曲 922→926、片段 2719→2733，覆盖 12-04 / 12-02 / 11-30
       三批此前漏掉的歌切 —— 这正说明「只看严格早于提交日的缓存」会漏。
    ⑤ 验收 `qa/check_clip_backfill.py`（15 项）。

49. **详情页的表格必须走 `P.mount(container)` 收尾（2026-12-07 固化）**：
    用户报「歌曲详情页『同原唱歌曲』下方空白」。实测 DOM 里 8 行都在、歌名/原唱/次数
    一应俱全，但表没有 `fx-in`、行全是 `fx-rv` + `opacity:0` —— 看得见的是一片空白。
    根因：`page.js` 的 `P.fillSongs()` 给未揭示表的行打上 `fx-rv`（等进入视口再一起亮），
    揭示靠 `P.mount()` → `FX.revealTables()` 挂观察器；详情页是唯一用了 `P.songTable()`
    却没调 `P.mount()` 的视图（v5.1 加同原唱表时漏补）。
    ① **新增/保留表格的视图，渲染末尾必须有 `P.mount(container)`** —— 它同时管数字滚动
       与表格揭示；只调 `FX.reveal()` 不够（那是时间轴/逐日列表那类元素）。
    ② 旧验收 `check_round2_detail_list.py` 只查 `tr[data-song]` 存在，查不出「有行但透明」；
       表格类验收必须查**计算样式** `opacity` / `fx-in`，不能只查 DOM。
    ③ 排序、换页回来、reduced-motion 三种情况都要保持行可见（`fx-in` 不该被重排丢掉）。
    ④ 验收 `qa/check_song_related.py`（21 项）。

50. **中文说明文字的宽度单位用 em，不用 ch（2026-12-07 固化）**：
    用户报洞察页「月度趋势」下面那句说明换行成「…一批新歌进 / 来的月份。」，
    第二行只剩 70px。`ch` 是数字「0」的宽度，中文一字约等于 2ch —— `62ch`
    实际只有 521px，39 字的短句放不下。改 `44em`（≈616px）+ `word-break: keep-all`：
    短句一行、长段落仍两行且只在标点后断。
    ① **中文段落的 max-width 一律用 em**（`34em` / `40em` / `44em` 都是站里既有值），
       不要用 ch；`ch` 只适合纯西文/数字。项目里只此一处用 ch，已清零。
    ② 必须折行时配 `word-break: keep-all`，别让中文断在词中间（同 `.pgh-lede`）。
    ③ 排查同类问题不能只看 CSS 声明：用 Range.getClientRects() 量每行宽度，
       「最后一行 < 首行 35%」就是短尾巴（本例 70/476 = 15%）。
       改写后全站 11 条路由扫一遍，只剩标签段 271/603 = 45%，属正常两行。
    ④ 验收 `qa/check_text_wrap.py`（26 项，含全站短尾巴扫描）。
51. **03 重逢黑底要满幅到视口右缘（2026-12-07 夜固化）**：
    用户截图：黑块右缘停在视口 − 168px，右侧露出一条浅色带。根因是规则 46 ② 让
    `.reunion-best` 用 `margin-right: var(--pad-r)` 给章节轨退让 —— 内容确实安全了，
    但**底色也跟着退了**。
    ① 修复不是改 margin/padding 去拉宽盒子（那会把日期、进度条一起挪走）：
       盒子保持退让，加 `.reunion-best::after { position:absolute; left:100%;
       width:var(--pad-r); background:var(--plate) }` 把同色补到视口右缘。
    ② 黑底铺过去后轨就压在黑块上，深灰刻度看不见：`railTone()` 要按**轨中心
       是否落在黑块矩形里**判反色，不能按章节一刀切 —— 黑块只占 03 上半截，
       下半是浅色列表，一刀切会让列表段的刻度变成浅底浅字。
       滚动中要刷：`onScroll()` 的 rAF 里调 `railTone(railChapter)`，
       `railChapter` 由 IO 回调维护、teardown 清空。
    ③ 验收 `qa/check_reunion_wide.py`（28 项）：5 桌面视口黑底贴右缘 + 文字距轨 ≥8px
       + 无横向溢出 + 黑块区反色、浅色列表区恢复；≤1024 轨隐藏后仍满幅。
       390 视口的 +1px 溢出是既有底噪（隐藏黑块后照样 +1），与本改动无关。
52. **点歌人 UID 映射要维护：新用户搜 UID + 定期核对（2026-12-07 固化）**：
    ① 提交点歌时若遇到**新的点歌人**（不在 data/request_stats.json 的 user_uids 里），
       必须去 B 站搜索该用户名，核对主页（昵称精确一致、签名/粉丝等旁证）后把 UID
       补进 user_uids。搜不到/多个同名/仅近似 → 不写，列入待确认清单交用户。
       绝不凭字面猜 UID，不把不确定当成功。
    ② UID 会随用户改名而"看起来对不上"（例：恋诗夜原无响应失败小熊；
       Iro4s↔We1le5s 曾互换昵称；匣中三尺水丶→脑袋有问题的红魔族丶）。
       发现改名先由用户确认是否同一人，再做 raw_data 改名 + user_uids 增新删旧；
       合并多人时按用户指定统一到某一名字与 UID。
    ③ 定期核对用 `python -X utf8 scripts/refresh_user_uids.py`：只按已知 UID 拉 card
       主页接口（不依赖常被风控的搜索接口），输出 一致/改名/失败 三类；
       改名只报告不自动写回。歌单站每周自动跑一次（WorkBuddy 每周自动化）。
    ④ 批量改名验收 `qa/check_audience_rename2.py`（37 项）：源数据旧名清零、
       新名条数、uid 增删、产物同步、前端榜单与 uids；点歌页回归 check_s5_requests.py。
    ⑤ 改名/合并后必须重建 docs/index.html 并 commit+push；user_uids 的 B站链接
       由搜索页改为直达空间。
53. **多歌手按独立歌手参与搜索 / 筛选 / 统计（2026-12-13 固化）**：
    ① `artist` 字段保留原始显示串（如 `周杰伦 & 张惠妹`），**不为了拆分去改原始数据**；
       构建期 `datalayer.split_artists()` 派生 `song.artists` 数组，前端所有匹配都读它。
    ② 分隔符：`/`、`&`、`、`、`，`、`feat.`。团名里恰好带顿号 / 逗号的用
       `_ARTIST_NO_SPLIT` 白名单挡掉（如 `接个吻，开一枪`）；括号里的合唱者仍单独拆出
       （`25時、ナイトコードで。（初音ミク）` → 团名 + 初音ミク）。
       遇到新写法先补白名单 / 分隔符，别在前端临时 `split()`。
    ③ 消费方全链路：`domain.js` 的 `?artist=`（整串兼容老链接 + 任一片段命中）与 `q` 搜索、
       `palette.js` 的检索 hay 与原唱索引、`view-catalogs.js` 原唱页搜索 / 卡片、
       `view-song.js` 同原唱（有共同歌手即算）、`view-me.js` / `view-review.js` 的原唱计数、
       `datalayer` 的 artists 聚合。今后新增读取 `artist` 的地方必须同时读 `artists`。
    ④ 验收 `qa/check_multi_artist.py`（28 项）；QA 的独苗用例是《恶作剧》(王蓝茵)，
       旧用例《想和你迎着台风去看海》因洛天依拆分后已有 15 首同原唱，不再是独苗。
54. **片假名歌名的英文 / 罗马字检索（2026-12-13 固化）**：
    ① 原始 `song_data.json` 一字不改；构建期 `scripts/sitegen/katakana_en.py` 的
       `en_aliases()` 给含片假名的歌派生 `song.en`（当前 112 首）。官方 / 公认译名放
       `data/song_en_aliases.json`，其余走常见片假名词表 + Hepburn 罗马字（长音双写 /
       不双写各一版）。别名只用于匹配，**不出现在页面上**。
    ② `domain.js` 的 `D.enNorm` / `D.matchEn` 是唯一匹配入口：大小写、空格、连字符
       不敏感，编辑距离 ≤ 1（长词 ≤ 2，含相邻颠倒，如 `suger` / `sugr` / `sugra`）。
       日文原名仍走原来的 `indexOf`，**不许改成模糊匹配**。
    ③ 新消费方必须同时接 `D.matchEn`：`querySongs` 的 q、`palette.js` 候选项
       （只给 0.8 低分，日文原名命中仍优先）、`view-catalogs.js` 常唱搜索、
       `view-requests.js` 自动补全。不含片假名的歌没有 `en`，天然不受影响。
    ④ 验收 `qa/check_katakana_en.py`（33 项）；改词表后必须重建并盯住产物体积
       （docs/index.html 约 1.68 MB，别名净增约 8 KB）。

55. **详情页关联歌曲（v5.7，2026-12-13 固化）**：
    ① 两条互不相干的路径：同专辑读 `song.album`（构建期从 confirmed 封面带出，
       源头 `song_artwork.json`）；同系列 / 同出处读 `song.series`
       （源头 `data/song_series.json` 显式登记）。原始 `song_data.json` 不改。
    ② 新增作品 / 动画 / 系列只允许往 `song_series.json` 加组，必须有可查来源；
       组内 `songs` 至少 2 首、写标准歌名。`datalayer` 原样注入，前端 `D.findSong`
       找不到的条目直接跳过，不产生死链。
    ③ `view-song.js` 的 `04 LINKS` 区块展示分组名（专辑名 / 作品名 + note）与
       歌曲行（歌名 / 原唱 / 次数）；整行是 `<a href="#/song/…">`，
       **跨页必须走 hash，不许用 `data-jump`**（后者只用于同页锚点，见规则 40）。
    ④ 渲染时必须排除当前歌曲、组内按歌名去重；一个关联都没有就不渲染区块，
       不留空壳。窄屏原唱折到第二行而不是隐藏（见 responsive.css 的 `.sd-link-row`）。
    ⑤ 验收 `qa/check_song_links.py`（33 项）：双向推荐、点击跳转、排除自身、
       href 结构、无封面无系列不空壳、390 宽不溢出。

