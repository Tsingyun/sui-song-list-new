# 数据更新日志

> 每次歌曲/点歌数据的变更都在此留痕：日期、变更内容、涉及文件。
> 自 2026-09-19 起按「固定提交流程」维护（见 README「数据更新」段），更早的历史改动见 git log。

## 2026-12-27 · 12-26 / 12-27 两场点歌录入（均为已有歌，次数 +1）

- 提交原文中 12-24 的 8 行已于 `d1650c7` 录入，本次幂等跳过，只处理新增的 12-26 / 12-27：
  - `2026年12月26日\t妥协\t习得性无助回避型人格` / `爱人呢\t恋诗夜`
  - `2026年12月27日\t还是会寂寞` / `才二十三`（两首为岁己自决演唱，不写 `raw_data`）
- 四首次数 +1：妥协 5→6、爱人呢 1→2、还是会寂寞 14→15、才二十三 2→3。
- `raw_data` +2（933→935）；`live_dates` 新增 2026-12-26、2026-12-27。
- 新点歌人「习得性无助回避型人格」经 B 站搜索 + card 接口双重核对，昵称精确一致，补 UID 3546826040937362（int）进 `user_uids`（43→44）；`恋诗夜` 已有 UID 9669499。
- 联网歌切补搜（`match_clips.py` Playwright 抓最新 3 页）卡在 B 站页面超过 15 分钟，已中止；歌切统计不变（936 首 / 2,769 条），待直播归档后补匹配。离线匹配与站点重建均正常完成。
- 统计实算：1,179 首 / 3,504 次演唱 / 935 条点歌（96 位观众、532 首被点歌曲）；语言分布 中文 703 / 日语 395 / 英文 73 / 韩语 8。
- 数据哈希（SHA-256）：
  - `song_data.json` = `03256e4d25edc022c73fae5b658187e89b595898e19e0b0f6eb4df244300492b`
  - `sui_song_list_complete.json` = `e8a11a44db244e6114ce747b7d307c9d58bfac3f4f13c922403a25c9b815da1d`
  - `request_stats.json` = `143beb4762353fc866bf41e54c95c4685c6f5f9a524d2e6f5e4eedea0d35cd7a`
  - `song_bilibili_map.json` = `2071452937d1b4ffd4261927b2d5416acd51038fdf9d5d476cd0a95b3dda8ac8`
  - `song_artwork.json` = `be31ae144b26581de23caac55c5d9ea1b8f417913f33f0ce9d01e1319e970bd6`

## 2026-12-24 · 12-22 / 12-24 两场点歌录入（含两首新歌 + 两位新观众 UID）

- 提交原文：
  - `2026年12月22日\t半句再见\t好想打GG` / `莉莉安\t芝士Ayumu`
  - `2026年12月24日\tSnow halation` / `WHITE ALBUM\t岁己家的雨中月` / `好き！雪！本気マジック\tVaserkia` / `圣诞结\t恋诗夜` / `Into the Unknown` / `Do You Want to Build a Snowman?\tL1f3n0w0v3R710w_` / `Snowman` / `あなたに出会わなければ~夏雪冬花~`
- 歌名归一化：「あなたに出会わなければ~夏雪冬花~」按全角波浪号对齐曲库既有条目「あなたに出会わなければ〜夏雪冬花〜」，未新建重复条目。
- 新增两首英文歌（联网核实原唱）：
  - `Do You Want to Build a Snowman?` — Kristen Bell/Agatha Lee Monn/Katie Lopez，迪士尼《冰雪奇缘》(2013) 插曲，英文，译名「你想不想堆雪人」。
  - `Snowman` — Sia，2017 圣诞专辑《Everyday Is Christmas》原唱，英文，译名「雪人」（注：按圣诞代表曲录入，若主播实际演唱其他同名版本需再确认）。
- 已有 8 首次数 +1：半句再见 4→5、莉莉安 8→9、Snow halation 4→5、WHITE ALBUM 6→7、好き！雪！本気マジック 3→4、圣诞结 4→5、Into the Unknown 1→2、あなたに出会わなければ〜夏雪冬花〜 4→5。
- `raw_data` +6（927→933）；`live_dates` 新增 2026-12-22、2026-12-24。
- 两位新点歌人经 B 站搜索 + card 接口双重核对，昵称精确一致，补 UID（int）：好想打GG = 396604586、芝士Ayumu = 295669395；`user_uids` 41→43。全量核对 43 位 UID 一致、无改名。
- 歌切补搜抓最新 3 页，新增 11 条片段：936 首 / 2,769 条（原 933 首 / 2,758 条）。
- 统计实算：1,179 首 / 3,500 次演唱 / 933 条点歌（95 位观众、531 首被点歌曲）；语言分布 中文 703 / 日语 395 / 英文 73 / 韩语 8。
- 数据哈希（SHA-256）：
  - `song_data.json` = `dde6d2010decfad0e06251e436cda6646df83e4ba4cbfb2eb02f9974663c8f73`
  - `sui_song_list_complete.json` = `b5a0bd3b95a6b174c7832fc156ec0d1d6fa7442c26381c2db3117e334676622a`
  - `request_stats.json` = `4893251a7fe7a9e0d8de916871cb523b9541f974017d128c88a00c77ba952675`
  - `song_bilibili_map.json` = `2071452937d1b4ffd4261927b2d5416acd51038fdf9d5d476cd0a95b3dda8ac8`
  - `song_artwork.json` = `be31ae144b26581de23caac55c5d9ea1b8f417913f33f0ce9d01e1319e970bd6`

## 2026-12-24 · 语言分类纠错（rain stops, good-bye → 日语）

- 用户指出《rain stops, good-bye》不是英文，分类有误。
- 联网核实：Nio-P 作词作曲、初音ミク原唱，全曲日语歌词（Vocaloid Lyrics 归类 Japanese songs）→ 按「语种按原唱艺术家国籍」应为**日语**。
- 同步修正两份数据：`song_data.json`、`song_artwork.json` 的 `lang` 均由「英文」改为「日语」。
- 全库英文曲目（71 首）逐一排查，另核实易误判条目：知更鸟 3 首（中文译名但全曲英文演唱）、ECHO（GUMI V3 English 英文曲）、RTRT（Mili 全英文歌词），均分类正确。
- 修复后语言分布：中文 703 / 日语 395 / 英文 71 / 韩语 8（英文 72→71，日语 394→395）。
- 数据哈希（SHA-256）：
  - `song_data.json` = `ca1cec99c735645bf6b117965a0d8da6e6efb6fc16fbf581a971979960ba3bd5`
  - `song_artwork.json` = `be31ae144b26581de23caac55c5d9ea1b8f417913f33f0ce9d01e1319e970bd6`

## 2026-12-21 · 两首点歌录入（均为已有歌，次数 +1）

- 提交原文：`2026年12月21日\t退后\t仙布着急唱灭歌` / `暗号\t醋酸地塞迷松`。
- 两首均为曲库已有歌曲，次数 +1：`退后` 6→7、`暗号` 12→13。
- 两条点歌过程 → `raw_data` +2（925→927）；`live_dates` 新增 2026-12-21。
- 新点歌人「醋酸地塞迷松」经 B 站搜索 + card 接口双重核对，昵称精确一致，补 UID 402801199 进 `user_uids`（40→41）；`仙布着急唱灭歌` 已有 UID 1604425。
- 歌切补搜抓最新 3 页，无新片段（片段仍 933 首 / 2,758 条）。
- 统计实算：1,177 首 / 3,490 次演唱 / 927 条点歌（93 位观众、529 首被点歌曲）。
- 数据哈希（SHA-256）：
  - `song_data.json` = `956da325e9bdd01d8829a38494a67290bef5c8ef358ae480a893e6983663d258`
  - `sui_song_list_complete.json` = `ce597b935be0f33204e5e243565cf60ea6a9781209eb57e443999823c8b77bb8`
  - `request_stats.json` = `e21ec8c5b685ffba1f4a51e44de07966741d13c85d7cbb12d6243ea651073cc6`
  - `song_bilibili_map.json` = `b487fe5c388ea53e4a76d7db81c4e62d0eb57b7ffdaed605fae92c1bb7ead5dc`
  - `song_artwork.json` = `3201e5b43b92b7122232e6480dc59a70b2070805719a1b9e9fbe4516fc6078f8`

## 2026-12-20 · 原唱标注与封面补充

- 修正《Just Be Friends》《トリノコシティ》《メリュー》《夜宴风波》《花，太阳，彩虹，你》的原唱标注。
- 补充 31 首歌曲的发行封面，迁移 5 首更正原唱歌曲的封面映射。全库现有 1,105 / 1,177 首有封面，72 首仍待确认合适的发行封面。
- 数据哈希（SHA-256）
  - `song_data.json` = `8228133b5f1fde6015902c374c573df03eb0673f1b3cb4bb323acc3e90576d69`
  - `sui_song_list_complete.json` = `17837b0765eae97a5295d373148484d7dd7046c4da4bb8fc5319db4de7d117d6`
  - `song_artwork.json` = `3767b1a2f5eaaf3c661d6f01840164c1a7624c25ac875a7d41262c559251eb2b`

## 2026-12-19 · 《兰亭序》点歌录入

- 岁蛇点歌《兰亭序》（原唱周杰伦），演唱次数 5→6。
- 点歌记录新增 1 条，演出日新增 2026-12-19。
- 歌切补搜新增 3 条，现为 933 首 / 2,758 片段。
- 统计实算：1,177 首 / 3,488 次演唱 / 925 条点歌（92 位观众、529 首被点歌曲）。
- 数据哈希（SHA-256）：
  - `song_data.json` = `a394a5243caa854bc4a0ddb7222d33c7e297a4e9144c970249dcb1e3b5de3578`
  - `sui_song_list_complete.json` = `c53fd4254cd397fe2ccd3ea65e6bde6dc07a66e67b8873379474b86ce5e8a039`
  - `request_stats.json` = `f0c4ead6d669c03c92039ec31dc08b5edcb25191fe688731c3c926db343e8de8`
  - `song_bilibili_map.json` = `960285ffbe3c7a7de957be5adf24539982bf9a3987116d3f03a1050ab0e100ab`

## 2026-12-20 · 点歌人昵称确认更新

- 脑袋有问题的红魔族丶（UID 1835973）→ 神姬御雷，4 条点歌记录同步改名。
- Akananae（UID 6606769）→ Akananae宝，42 条点歌记录同步改名。
- `request_stats.json` SHA-256：`c51ff9479b6541f4cd68632601cc9d9cb7629cd171158a2b534ba7c00992a3a5`。

## 2026-12-18 · 两首点歌录入（均为已有歌，次数 +1）

- 提交原文：`2026年12月18日\t不可思議のカルテ\tAkananae` / `十年\tmisuji`。
- 两首均为曲库已有歌曲，次数 +1：`不可思議のカルテ` 5→6、`十年` 1→2。
- 两位观众均有点歌过程 → `raw_data` +2（922→924）；`live_dates` 新增 2026-12-18。
- 歌切补搜抓回 6 条新片段（933 首 / 2,755 片段，上一版 2,749）。
- 统计实算：1,177 首 / 3,487 次演唱 / 924 条点歌（92 位观众、529 首被点歌曲）。
- 数据哈希（SHA-256）：
  - `song_data.json` = `3aeedf5bd815c8576036f1e1728f2449ac9da83f5cdba37a5460d5964dde283f`
  - `sui_song_list_complete.json` = `f1672c5840fec8e3a1da12882051497b068b0c9bcf4aef1a8b961722258ad438`
  - `request_stats.json` = `a1eb66856478acbe8652da005dcaac61f4a48956a37269024fc541f5fbf3313a`
  - `song_bilibili_map.json` = `4c57dc71f08b2d61c69a6d84ba3e68918fbc697d16420064bc6864bf86257e30`

## 2026-12-16 · 六首歌录入（Vaserkia 点歌 1 + 主播自决 5）

- 提交原文（两批，12-13 三首上一轮已录入，本次剔除不重复计数）：
  `2026年12月16日\t最幸运的人` / `雛鳥` / `岁月成碑` /
  `time machine\tVaserkia` / `For フルーツバスケット` / `From The Start`。
- 两首**新歌**（原唱/语种联网核实后录入）：
  - **岁月成碑** — artist 不才/乐正绫（《三体》同人曲，2015，双本家：不才人声本家 /
    乐正绫 VOCALOID 本家，wing翼作编曲），lang 中文，tags 古风/抒情，首唱 2026-12-16。
  - **time machine** — artist mj apanay / aren park（用户确认版本，B站热门治愈系英文歌），
    lang 英文，tags 流行/抒情，首唱 2026-12-16。
- 四首已有歌次数 +1：最幸运的人 3→4、雛鳥 1→2、For フルーツバスケット 2→3、From The Start 3→4。
- `time machine` 由 Vaserkia 点歌 → `raw_data` +1（920→921→922）；其余五首自决演唱不入点歌池。
- 三首 12-13 歌切（延迟上传）被补搜抓回：修羅場 / シュガーソングとビターステップ /
  Kiss Me，片段 2,746 → 2,749。
- 统计实算：1,177 首 / 3,485 次演唱 / 922 条点歌（92 位观众、529 首被点歌曲）。
- 数据哈希（SHA-256）：
  - `song_data.json` = `97ef4c6f65ea3959cb58711e7298c04b44c946df37a9823922db877040220786`
  - `sui_song_list_complete.json` = `63b84905ea2064e8e845dbc0d6611e089d7c094fd956893639839b0af6af0db5`
  - `request_stats.json` = `42e2dfc74bb44410aedb550dd88a3015943144ccdac5758a3cead995951c115a`
  - `song_bilibili_map.json` = `00235050ee7e490c81c3e059cd357d5a66c1f311f321cfafe3f5a95c6cd36ccf`
- QA：13 项回归 12 项全过，`check_links` mobile A2 落点断言 `top=73`（期望 102）为已知时序偶发，
  desktop 35/35 + mobile 重跑通过，与本次数据无关。浏览器验收 6 首数字 / 演出日歌单 / 点歌弹层通过。

## 2026-12-13 · 三首歌录入（Vaserkia 点歌 1 + 主播自决 2）

- 提交原文（首行带日期，后续复用）：
  `2026年12月13日\tシュガーソングとビターステップ` /
  `修羅場\tVaserkia` / `Kiss Me`。
- 全库模糊匹配均为唯一条目，未新建条目：
  - 《シュガーソングとビターステップ》(UNISON SQUARE GARDEN) 2→3 次；无点歌人，
    按规则为主播自决演唱，**不入 `raw_data`**；tier 随阈值重算为「偶尔」。
  - 《修羅場》(東京事変) 6→7 次；**Vaserkia 点歌**，`raw_data` +1
    （该观众 2025-07-13 点过同曲，日期不同、非重复）。
  - 《Kiss Me》(Nai Br.XX / Celeina Ann) 1→2 次；无点歌人，不入 `raw_data`；
    tier 随阈值重算为「偶尔」。
- 三首 `date_list` 各追加 `2026/12/13`；`live_dates` +1（现 526 天）。
  SHA-256：song_data
  `03f9c6390484d8472c80ba0695a1dba43c4e254aacae728d99db61432ec9c553`、
  complete `c972fe5dad42dad892b1411e0f202a088ffb4f8da4f16227cd5a63e052e60fbb`、
  request_stats `2cadd8579173ea3f9bf7f82adcaa5e3f3ab95f6ac010d62b9cf16d771505f810`。
- 歌切补搜抓到 2 条延迟上传的 2026-12-12 片段（黑猫 / WHITE ALBUM，上一批提交），
  `song_bilibili_map.json`（SHA-256
  `8506b0758ca30974db25a4b305d3ff789f71a19734580912ac7bd94f0f64bd7c`）
  total_clips 2744→2746，matched_songs 931 不变。
- 统计实算刷新：1,175 首 / **3,479 次演唱** / **921 条点歌** / 92 位观众 / 528 首被点歌曲。
  原始歌手名、语种、封面、专辑、系列、关联模块与歌单其它字段均未改动。

## 2026-12-13 · 详情页新增「关联歌曲」（同专辑 / 同系列）

- 需求：歌曲详情页要能直接跳到相关歌曲，关联分两类 —— 同专辑（如《晴天》/《东风破》
  同属《葉惠美》）与同系列或同出处（如《Kiss Me》/《The Loneliest Girl》均出自
  TV 动画《CAROLE & TUESDAY》），都要双向推荐、清晰标注所属专辑或系列、排除当前歌。
- **同专辑**沿用构建期从 confirmed 封面带出的 `song.album`，不新增字段、不动原始
  `song_data.json`；当前 91 张专辑含 2 首以上，《葉惠美》5 首。
- **同系列**新增 `data/song_series.json`（SHA-256
  `1330a9f887af6895476e9aaeb5a5eb62bf4b14e38d5c98a57efcc2f3b74e0ed3`），
  只登记联网核实过的出处（AnisonList / 百度百科 / Anime News Network），当前一组
  CAROLE & TUESDAY（2019，BONES）：Kiss Me（OP1）/ The Loneliest Girl（IN）。
  `datalayer.py` 注入 `song.series`（SHA-256
  `dede955246e3d33e574f8c57dbaa889ccfcff5b3b1f88ca2691723fc7d8ee660`），
  未登记的歌不带该字段。
- `view-song.js`（SHA-256
  `18a6396c68d308693a3c411c2d406402f7476e7b3ad414c09c0a4311de4c1090`）新增
  `04 LINKS` 区块；`views.css` / `responsive.css` 配套展签样式（窄屏原唱折行不隐藏）。
  所有关联行都是可点歌曲链接，点击直接进对应详情页；一个关联都没有就不渲染区块。
- 验收 `qa/check_song_links.py` 33/33；全量回归 12 项全过（`check_links` 的
  mobile A2 落点断言在改动前产物上也稳定复现 top=73/期望 102，属既有环境差异，
  desktop 全过，与本次改动无关）。统计口径未变：1,175 首 / 3,476 次演唱 / 920 条点歌。

## 2026-12-13 · 《Kiss Me》原唱纠错：Sixpence None the Richer → Nai Br.XX / Celeina Ann

- 用户指出《Kiss Me》原唱应为 **Nai Br.XX / Celeina Ann**。联网核实：Billboard 与
  MusicBrainz 均写明该曲是 TV 动画《CAROLE & TUESDAY》第 1–12 话片头曲，
  由饰演 Carole / Tuesday 的 Nai Br.XX 与 Celeina Ann 演唱，Nulbarich 词曲，
  2019-05-29 随单曲《Kiss Me / Hold Me Now》发行；语言为英语。
  Sixpence None the Richer 的《Kiss Me》是 1999 年另一首同名歌，非本条曲目。
- 改动 `data/song_data.json`（artist）与 `data/sui_song_list_complete.json`（artist）；
  歌名、译名、语种（英文）、唱次（1）、首唱/最近日期（2025-11-08）、标签、歌切与点歌记录
  一律未动。SHA-256：song_data `1daf31cad920a473bc6b94e3c6b53fa36c3692af1edecf7b9d10fe2769f5f46d`、
  complete `b07ed596189efa91328eb844a05027cd11d6440137c1e1b3c5ce26231e53254a`。
- `data/song_artwork.json`（SHA-256 `fa12d2ae770be27eb89f19809909ce27dc683c57695ca2701cfcdc6baa0be5b6`）：
  原 confirmed 封面是 Sixpence 同名旧歌专辑《There She Goes》，属错配，撤下
  （status none + 去 file + 留 note），详情页走默认封面；按「封面准确性优先于覆盖率」处理。
- 聚合口径：Sixpence None the Richer 1→0 首；Nai Br.XX、Celeina Ann 各 2 首（含原《The Loneliest Girl》），
  两位歌手在 `?artist=` 与多歌手拆分下都能单独命中《Kiss Me》。
  README 统计实算复核：1,175 首 / 3,476 次演唱 / 920 条点歌，均未变化。
- 备份：工作区 `_backup_artist_kissme_2026-12-13/`（三个数据文件 + README + CHANGELOG 原件）。
- 验收：专项 14/14（payload / 两位歌手筛选 / 老原唱为空 / 详情 / 无错配封面 / 零报错）；
  全量回归 smoke 108 / s3 74 / links 105 / song_related 21 / text_wrap 26 /
  artwork 15 / song_art 87 / lang_lazy 168 / seo 36 / multi_artist 28 / katakana_en 33 全通过。
  `check_links` 的 mobile A2 落点断言偶发 top=73（与本次数据无关，重跑 105/105 通过）。

## 2026-12-13 · 片假名歌名支持英文 / 罗马字检索

- 用户要求《シュガーソングとビターステップ》输入 `Sugar Song and Bitter Step` 或
  `suger` 都能成为候选项，并把规则推广到所有含片假名的歌曲。
- **原始歌曲数据一字未改**：构建期 `scripts/sitegen/katakana_en.py`（SHA-256
  `3c2677174f7ecd03e75eb1462534e18b6ac3eb7432fdbb11b34f2543f1bcfb3e`）为 112 首
  含片假名的歌派生 `song.en`。官方 / 公认译名维护在 `data/song_en_aliases.json`
  （SHA-256 `eb863d9d0b5ec4d4304feb656a15e77891c48620cdafb2aeac607086396e8bf5`），
  其余用常见片假名词表 + Hepburn 罗马字兜底；别名只参与匹配，页面显示名不变。
- `domain.js` 统一 `D.enNorm` / `D.matchEn`：大小写、空格、连字符不敏感，编辑距离
  ≤ 1（长词 ≤ 2，含相邻字母颠倒），覆盖 `suger` / `sugr` / 无空格全串；日文原名
  仍走原来的 `indexOf`，检索行为不变。
- 接入全链路：全部歌曲 q 搜索、⌘K 候选项（低分，日文命中优先）、常唱金曲页搜索、
  点歌统计自动补全；无片假名歌曲不带 `en` 字段。产物只增大约 8 KB。
- 新增 `qa/check_katakana_en.py`（33 项）：译名 / 拼写偏差 / 大小写 / 空格 / 罗马字 /
  日文回归 / 详情页 / 零报错；全量回归 smoke 108 / s3 74 / links 105 /
  song_related 21 / text_wrap 26 / artwork 15 / song_art 87 / lang_lazy 168 /
  seo 36 / multi_artist 28 / palette 80 全通过。
- 规则固化：AGENTS 规则 54。

## 2026-12-13 · 多歌手拆分：任一位歌手都能搜索 / 筛选 / 统计

- 用户指出《不该》的 artist 是 `周杰伦 & 张惠妹`，按「周杰伦」或「张惠妹」单独筛选
  都找不到。根因：`?artist=` 用整串精确相等，多歌手串被当成一位歌手。
- **原始数据一字未改**（显示仍是 `周杰伦 & 张惠妹`）：构建期 `datalayer.split_artists()`
  派生 `song.artists` 数组，`/` `&` `、` `，` `feat.` 全部拆开；团名里带顿号 / 逗号的
  用白名单挡住（`接个吻，开一枪` 整体保留），括号里的合唱者仍拆出
  （`25時、ナイトコードで。（初音ミク）` → 团名 + 初音ミク）。
- 前端全链路统一：`domain.js` 精确筛选（任一片段命中，**整串老链接继续兼容**）与 q 搜索、
  `palette.js` 全局检索与原唱索引、`view-catalogs.js` 原唱页搜索 / 卡片、
  `view-song.js` 同原唱（共同歌手即算）、`view-me.js` / `view-review.js` 原唱计数、
  `datalayer` 原唱聚合。新增数据与既有数据都走同一条构建期规则，无需逐首补数据。
- 实例：筛选「张惠妹」出 13 首（含《不该》）、「周杰伦」67 首；
  《不该》详情页同原唱区块同时出现周杰伦与张惠妹名下的歌。
- 备份：工作区 `_backup_multi_artist_2026-12-13/`（7 个源码文件原件）。
- 新增 `qa/check_multi_artist.py`（28 项）：6 组多歌手逐位筛选、整串老链接、
  q 搜索、原唱页卡片、⌘K、详情页同原唱、团名不误拆、feat. 不留句点、零报错；
  全量回归 smoke 108 / s3 74 / links 105 / song_related 21 / text_wrap 26 /
  artwork 15 / song_art 87 / lang_lazy 34 / seo 36 全通过。
- 规则固化：AGENTS 规则 53。

## 2026-12-13 · 原唱合并：東京事変 / 东京事变 + 全库原唱写法排查

- 按用户要求，把《群青日和》的 artist 从简体 `东京事变` 统一到官方写法 `東京事変`；
  简体写法移到 `alt_artists`，搜索仍可命中（实测 `#/songs?q=东京事变` 出 3 首）。
  《修羅場》《落日》原本已是官方写法，`alt_artists=东京事变` 不变。
- 三个数据文件同步：`song_data`（artist + alt 对调）、`sui_song_list_complete`（artist）、
  `song_artwork`（该条 status=none、无封面文件，仅把 key 从 `f93b4c5be0bfa700`
  迁到 `c05e9fe1ad89f7dc` 并改内部 artist；两条 confirmed 封面未动）。
  歌名、唱次（6/6/1）、日期、点歌记录、语言分布一律未变。
- 备份：工作区 `_backup_merge_tokyojihen_2026-12-13/`（五个文件原件）。
- **全库原唱写法排查结论**（日文新字体 + 繁简 + 大小写 + NBSP + 标点归一化）：
  `song_data` 657 个 artist 中，真正同实体分裂仅 **2 组** ——
  ① 東京事変/东京事变（本次合并）；② ヰ世界情緒/ヰ世界情绪（各 1 首，待用户定夺）。
  `song_artwork` 同样 2 组；`sui_song_list_complete` 另有 27 组写法变体
  （NBSP/大小写/繁简，该文件只提供日期、artist 不参与展示，未改）。
  另有 23 组「别名仍作为独立 artist 存活」，均属既有 `alt_artists` 设计
  （如 鎖那↔锁那、早見沙織↔早见沙织），不是漏合并。
- 验收：artwork 15 / song_art 87 / lang_lazy 34 / smoke 108 / s3 74 /
  links 105 / song_related 21 / text_wrap 26 / seo 36 全通过；
  真实浏览器实测 `#/songs?artist=東京事変` 出 3 首（落日/修羅場/群青日和）、
  简体别名搜同 3 首、`#/song/群青日和` 显示官方写法且零破图零报错。

## 2026-12-13 · 原唱纠错：《黑猫》泠鸢yousa → 赤髮/GUMI

- 用户指出《黑猫》原唱应为 **赤髮/GUMI**。联网核实：VocaDB song 24329
  「黒猫」= 赤髪 feat. GUMI，2013-03-14 投稿、VOCALOID 原创曲；
  泠鸢yousa 是中文填词翻唱版。按项目「artist 标原唱」铁律纠正。
- 改动三处数据文件：`song_data`（artist + lang 中文→日语）、
  `sui_song_list_complete`（artist + language 华语→日语）、
  `song_artwork`（原封面是泠鸢《填词作品集》翻唱专辑，撤下：status none + 去 file）。
  曲库歌名、演唱次数（4）、点歌记录一律未动；语言分布 中文 703→702 / 日语 393→394。
- 封面：联网找过原唱专辑《NEXUS UTILITY》在 iTunes / 网易云 / MusicBrainz 均无可靠图，
  按「封面准确性优先于覆盖率，拿不准交给默认封面」撤下失配封面；详情页干净降级，
  用户选「以后找到原唱图再补」。
- 备份：工作区 `_backup_artist_heima_2026-12-13/`（三个数据文件原件）。
- 验收：coverage 15 / song_art 87 / lang_lazy 34 / s3 74 / smoke 108 / links 105 /
  seo 36 / song_related 21 / text_wrap 26 全通过；详情页实测原唱、语种、无残留封面
  正确，无 JS 报错。

## 2026-12-13 · 点歌录入（WHITE ALBUM / 黑猫）

- 两首均为库内已有歌曲，count 各 +1：WHITE ALBUM 5→6、黑猫 3→4，
  last 全部更新为 2026-12-12；无需新建条目（全库模糊匹配均唯一命中）。
- 点歌人 `WHITE ALBUM` = `Akananae`（老观众 UID 6606769，第 41 条）；
  《黑猫》该行无点歌人 → 自决演唱，只进 song_data + 热力图，不写 request_stats。
- `request_stats`：raw_data +1（919→920 条），live_dates +1（2026-12-12），
  user_uids 未动；观众 92 位、涉及歌曲 528 首不变。
- 歌切：3a 离线缓存 clips_2026-12-11.json（added 0）；3b 联网补搜最新 3 页
  → clips_2026-12-13.json，added 0（两首歌目前无歌切，交给每日抓取补）。
- README 统计按实算刷新：演唱 3,474→3,476 次、点歌 919→920 条；
  歌曲 1175、常唱 249 / 偶尔 443 / 仅一次 483、封面 1075（91.5%）不变。
- 验收：待重建后跑 QA。

## 2026-12-12 · 点歌记录纠错（删除两条误归属记录）

- 应用户要求，从观众 `人活着是为了02` 的点歌历史中删除两条记录：
  《小跳蛙》2026-11-22（1 次）、《迷宫》2026-08-29（1 次）。
  这两首歌**仍保留在曲库**，其他观众的同一首歌点歌记录未动。
- `request_stats.json` 只改 `raw_data`：921 → 919 条；`live_dates`（直播日期）
  与 `user_uids`（观众 UID）逐字节未动；观众数 92、涉及歌曲数 528 不变
  （这两首歌各有其他观众点过，歌曲维度不减）。
- 所有榜单 / 观众详情 / 月度冠军 / 成就等仍是构建时从 `raw_data` 派生，
  未手改任何派生字段；该观众累计由 36 条降为 34 条。
- 修改前备份：工作区 `_backup_delete_requests_2026-12-12/request_stats.json`，
  原文件 SHA-256 `3393e7d62f77fb476c5d5f123710142cbdc841355f22ebc9d82145d52db6761f`。
- README 统计按实算刷新：点歌 919 条 / 92 位 / 528 首；歌曲 1175、演唱 3474 等未变。

## 2026-12-11 · 解除旧项目 sui-song-stats 对主站的影响（数据零改动）

- 确立主站为点歌数据唯一权威；旧项目 sui-song-stats 归档，不再参与本站任何数据更新。
- `scripts/import_request_stats.py` 永久停用：改为守卫桩，任何调用（含传入旧快照）
  一律报错退出码 2，不读取参数、不写任何文件。实测 data/request_stats.json
  哈希前后一致（3393e7d6…），覆盖风险彻底消除。
- 文档同步：AGENTS.md / README.md / REBUILD_NOTES.md / reqstats.py 注释里
  「旧项目是数据源」的表述全部改为「已归档、禁止反向覆盖」；
  点歌唯一合法入口改为 process_submission.py（AGENTS.md §3.5）。
- GitHub Actions（rebuild.yml）、UID 每周核对自动化经排查均无旧项目引用，未改动。
- 本站数据文件与统计未改动；重建产物与全套 QA 通过。备份见工作区
  `_backup_decouple_2026-12-11/`。

## 2026-12-10 · 点歌录入（画沙 / 夜もすがら君想ふ / 忽然之间 / 成全）

- 4 首均为库内已有歌曲，count 各 +1（画沙 4→5、夜もすがら君想ふ 3→4、
  忽然之间 3→4、成全 8→9），last 全部更新为 2026-12-10；无需新建条目。
- 《成全》用户特别指定「按刘若英为原唱」：库内 artist 本就是刘若英
  （2001 年同名专辑原唱，非张信哲/其他翻唱版），核对一致，无需改动。
- 点歌人：`KorokkeSUI` 归到已确认同一人的正式名 `KorokkeSUI-3-`（UID 1673559）；
  `人活着是为了02` 沿用；新用户 `西湖牛肉萌` 经 B 站站内搜索 + 主页接口双重核实
  （昵称精确一致、唯一结果）→ 补 UID 441201088 到 user_uids（现 40 位）。
- raw_data +3（成全无点歌人=岁己自决演唱，按规则不入 raw_data，仅计 last 与热力图）。
  点歌记录 918→921 条 / 91→92 位 / 526→528 首，直播日 live_dates 524。
- 歌切：离线匹配缓存 clips_2026-12-09.json（0 新增）；3b 联网补搜最新 3 页
  → clips_2026-12-11.json，补回 3 条延迟上传片段（931 首 / 2740 条）。
- 统计实算刷新：3,470→3,474 次；常唱 248→249、偶尔 444→443、仅一次 483 不变；
  B站匹配 928→931、封面 1075 首（91.5%）不变。
- 注：sister 源 `sui-song-stats` 仍停留在 2026-07-01 旧快照（865 条、旧昵称），
  本轮沿用近期做法只更新主站 request_stats.json；如后续要恢复 import 流程，
  需先把主站全量回灌 sister 源，否则整体覆盖会回滚近 5 个月数据。

## 2026-12-10 · 歌名合并：《第几个一百天》→《第几个100天》

- 用户要求统一歌名写法。曲库里同一首林俊杰歌曲被拆成两条：
  「第几个100天」count=3（2023/5/19、5/25、2024/11/11，有原版封面、2 条歌切）
  与「第几个一百天」count=1（2024/11/11 带鱼点歌，无封面、无歌切）。
- 2024-11-11 在本地与 sister 源的 raw_data 里都只有一条点歌记录，「第几个一百天」
  是同一次点歌的写法变体被重复计数；合并后保留「第几个100天」（3 次不累加），
  删除重复条目 → 全库 1,177 首 / 3,470 次演唱，点歌记录 918 条不变。
- 同步改动：`song_data.json` / `sui_song_list_complete.json` / `song_artwork.json`
  （删无封面的旧 key）/ `song_bilibili_map.json`（unmatched 250→249）/ `request_stats.json`
  （raw_data 改名）/ `scripts/rebuild_final.py`（原唱映射表键名）。
- **源头同步**：sister 仓库 `sui-song-stats` 的 `song_data_processed.json` 里
  raw_data / song_leaderboard / search_index 三处一并改名，避免下次 import 回滚。
- README 统计按实算刷新；封面覆盖率 91.3% → 91.4%（删掉的是未确认封面的重复条目）。

## 2026-12-09 · 封面补全续：iTunes 异体字修复 + QQ音乐第四源（1014 → 1076 首）

- 用户质疑：《发如雪》出自周杰伦大热专辑《十一月的萧邦》，不该缺封面。查因：
  iTunes 命中了「发如雪 / 周杰伦 / 11月的萧邦」，但 `pick()` 只用 s2t 把查询词转繁
  （发如雪→發如雪），异体字「发」对不上「发」，误判 miss。已改成对返回歌名也走
  `_variants()` 的 t2s 双向兜底，iTunes 因此补回《发如雪》《说了再见》2 首。
- 新增第四源 `scripts/fetch_artwork_qq.py`（QQ音乐搜索 API + albummid 封面直链），
  对未确认的 163 首全量补查，命中 70 首（43%），含大量中文与 Vocaloid 同人曲。
- 回退 8 首拼盘/节目/翻唱合集命中（说唱脸谱、男孩、同一首歌、恭喜发财、宝贝宝贝、
  爱我你就抱抱我、横竖撇点折、繁华唱遍），删掉对应错图；保留为该作品创作的 OST。
- 覆盖 1014 → **1076 首**（86.1% → 91.3%），仍缺 101 首（中文 54 / 日语 44 / 英 2 / 韩 1）。
- `qa/check_artwork_coverage.py` 加《发如雪》异体字回归断言，15/15 通过。

## 2026-12-09 · 泠鸢古风标签修正 / ChiliChill 原唱合并 / 封面补全至 1014 首

- 泠鸢yousa 13 首一刀切的「古风」按百科与专辑逐首修正：《社畜烧酒》《黑猫》不再是古风，
  《小丑的品格》电子/摇滚、《与你有关》动画/抒情等；仅《萤梦》保留国风流行。
- 原唱「ChiliChill演唱」与「ChiliChill」合并（丑马 / Pink Flavor / 眼镜的葬礼 3 首），
  封面映射键与图片文件同步迁移；Pink Flavor 的路径前缀写错已修。
- 封面三源补全：`fetch_artwork_itunes.py` 简繁双向 + 艺名别名，`fetch_artwork_netease.py`
  新增（网易云，`--db` 并行副本 + suggest 限流兜底）。覆盖率 **71.7% → 86.1%**
  （845 → 1014 首，+169）；网易云 136 / iTunes 34（同曲去重后净增）。
- 4 首只命中合辑/节目精选的封面（说唱脸谱 / 从前慢 / 横竖撇点折 / 繁华唱遍）按准确优先回退。
- 新增 `qa/check_artwork_coverage.py`（14 项），`check_tags_clean.py` 摇滚总数 168→169。
- 涉及：`data/song_data.json`、`data/song_artwork.json`、`data/sui_song_list_complete.json`、
  `docs/assets/covers|wall/`、`docs/index.html`、`README.md`、`AGENTS.md`（规则 35 扩为三源）。

## 2026-12-09 · 标签清洗：汪峰两首改摇滚 + 全库排查（206 首）

- 用户要求：《在雨中》《花火》可以标摇滚；同时排查还有哪些 tag 该改。
  《花火》= 汪峰 2000 同名专辑、《在雨中》= 2002《爱是一颗幸福的子弹》，
  两首的音乐风格在百科均标注「摇滚」→ 由「流行」改为「摇滚 / 流行」。
  （12-08 录入时按「与库内《花火》保持一致」标了流行，本次纠正）
- 全库 1,178 首过了一遍，修五类问题，共动 206 首的标签：
- ① **艺术家名混进流派标签（40 处 / 6 个标签）**：EGOIST 11、ヨルシカ 11、supercell 8、
  ずっと真夜中でいいのに。4、結束バンド 3、Mili 3 —— 标签云里点这些名字只能看到同一个原唱的歌，
  不是流派。全部清掉并补真实流派（結束バンド / ずっと真夜中 → 摇滚，Mili → 独立，ninelie → 动画/流行）
- ② **Vocaloid 漏标（+93 首）**：n-buna、Orangestar、DECO*27、みきとP、40mP、じん、Neru、ギガP、
  kemu、doriko、wowaka、halyosy、カンザキイオリ、ilem、纳兰寻风……判据是 artist 里出现语音库
  （初音ミク / 初音未来 / 鏡音 / 巡音 / GUMI / Megpoid / IA / flower / 洛天依 / 乐正绫 / 言和 / 可不 / KAITO…）
- ③ **摇滚漏标（+35 首）**：汪峰 2、逃跑计划 2、新裤子 3、后海大鲨鱼 2、夏日入侵企画 3、梁博 6、
  RADWIMPS 2（スパークル / 前前前世 Slow ver.）、結束バンド 3、ずっと真夜中 4、…
- ④ **单曲错标**：Moon River（摇滚/音乐剧 → 影视/抒情/爵士）、说唱脸谱（旧标签被歌名里的「说唱」带跑）、
  稻香（无 rap）、My Heart Will Go On / Cry On My Shoulder（莫名标电子）、
  Love Me Like You Do / Young And Beautiful（标摇滚）、麦恩莉（方大同《回到未来》R&B，错标影视/动画）、
  地狱先生（相対性理論 电波系摇滚，错标古风）、前前前世（Slow ver.）（错标古风）、
  baby（说唱 → 流行/R&B）、bad guy（说唱 → 电子/流行）、Natural（氛围+电子 → 摇滚/流行）、
  Virtual to LIVE（にじさんじ 企划曲，不是动画）等
- ⑤ **空标签 23 首补齐**（陈奕迅《最佳损友》、孙燕姿《我不难过》、周杰伦《那天下雨了》等）
- ⑥ **tier 英文残留 173 首中文化**（frequent/occasional/rare → 常唱/偶尔/稀有）。站内一直由 count 推导
  （datalayer.py 明确「tier 不可信」），但源数据自洽性补上；根因 `add_songs.py` 写英文档位，一并改成中文
- 连带：标签种类 33 → 26；README「33 种流派与企划标签」→ 26；新增 `qa/check_tags_clean.py`（14 项）
- 验收：`qa/check_tags_clean.py` 14/14、`qa/check_s4_insights.py`、`qa/check_s3_pages.py` 全通过；
  产物 `docs/index.html` 重建（1,634.3 KB）

## 2026-12-08 · 点歌录入 3 首（新增《讨厌》《在雨中》，《私奔》复唱）

- 提交原文：「2026年12月8日 / 讨厌」「在雨中」「私奔 / 不愉快でっす」（后两首为岁己自决演唱）
- 全库模糊匹配：《讨厌》《在雨中》库内均无同名条目 → 新增；《私奔》为郑钧原唱，复唱 1 → 2 次
- 版本确认（同名多版本，先与用户核对再落库）：
  《讨厌》= 芮恩原唱（2002 华语 R&B；2026-07 杨丞琳 / 欧阳娜娜《天赐的声音7》翻唱版走红），
  非 Beyond 1998 粤语版、非郭美美 2010 版；
  《在雨中》= 汪峰版（2009《信仰在空中飘扬》），非刘家昌 / 尤雅 1985 男女对唱版
- 元数据：讨厌 artist=芮恩 / lang=中文 / tags=R&B；在雨中 artist=汪峰 / lang=中文 / tags=流行
  （汪峰库内先例《花火》标「流行」，保持一致；R&B 为库内既有标签）
- complete 补 index 1251 / 1252 及 artist / language（华语）/ song_count；私奔 song_count 1 → 2
- 点歌人「不愉快でっす」已有 UID 7232767，主页当前昵称一致（151 粉丝），本次无需新增映射；
  其历史点歌 9 → 10 次
- 歌切：离线缓存（12-07，91 条）+ 抓最新 3 页补搜，新增 4 条片段（928 首 / 2,737 条）；
  12-08 歌切尚未上传（符合晚 1~2 天规律），当日 0 条命中，等每日抓取补
- README 统计按实算刷新：1,178 首 / 3,471 次 / 918 条点歌 / 928 首匹配 / 2,737 片段；
  年度分布 2026 465 → 475（产物 dates 实测口径），分类 248 / 443 / 487
- 验收：录入抽检 20/20、`qa/check_s5_requests.py` 83/83、`qa/check_s3_pages.py` 74/74
- 产物 `docs/index.html` 重建（1,633.2 KB）

## 2026-12-07 · 修复洞察页说明文字短尾巴换行

- 用户截图反馈：「02 TREND 月度趋势」下面的说明文字不该换行（被截成「…一批新歌进 / 来的月份。」）
- 实测：该句 39 字、自然单行宽度 546px，但容器被 `max-width: 62ch` 卡在 521px ——
  第一行 476px、第二行只剩 70px（15%），右边却空了 863px
- 根因：`ch` 是数字「0」的宽度，中文一个字约等于 2ch，62ch 实际只放得下约 31 个汉字
- 修复：`views.css` 的 `.ins-sub` 改 `max-width: 44em`（616px）+ `word-break: keep-all`
  （必须折行时只在标点后断）；洞察页四段说明里短的两段（39 / 30 字）一行，
  长的两段（67 / 69 字）仍两行且比例均衡（448/465、271/603）
- 全站排查：11 条路由用 Range.getClientRects() 扫「最后一行 < 首行 35%」的短尾巴段落，
  修复前只有趋势段命中，修复后 0 命中；CSS 里 ch 单位已清零（另两处 em 约束本就合理）
- 新增 `qa/check_text_wrap.py`（26 项）：源码单位 / 四段行数与比例 / 820px 窄屏 /
  11 路由短尾巴扫描 / 无 JS 报错
- AGENTS 规则 50、README 验收表同步；`docs/index.html` 重建（1633.0 KB）

涉及提交：本提交（样式 + 验收 + 文档 + 重建）

## 2026-12-07 · 修复详情页「同原唱歌曲」空白

- 用户反馈：歌曲详情页「同原唱歌曲」下方空白，应该是显示渲染有内容
- 实测：`#relTable` 有 8 行（周杰伦），歌名/原唱/次数/日期齐全，但表 class 只有 `tbl`、
  行全是 `fx-rv` + `opacity:0` + `translateY(10px)` —— DOM 里有内容，视觉上全透明
- 根因：`P.fillSongs()` 给未揭示表的行打 `fx-rv`，揭示靠 `P.mount()` → `FX.revealTables()`
  挂观察器；详情页 v5.1 加同原唱表时是唯一没调 `P.mount()` 的视图（其它 5 个视图都有）
- 修复：`view-song.js` 渲染末尾补 `P.mount(container)`（与数字滚动共用统一收尾）；
  `docs/index.html` 重建（1632.5 KB）
- 新增 `qa/check_song_related.py`（21 项）：区块/页眉/8 行/排除自身/原唱正确、
  滚动后表与行都 `fx-in` 且逐行 opacity=1、排序后仍可见、换页回来仍可见、
  独苗歌手不渲染空区块、reduced-motion 直接可见
- 旧 `check_round2_detail_list.py` 只查 `tr[data-song]` 存在，查不出透明行 —— 新套件专守计算样式
- 验收：smoke 120 / round2 32 / song_art 87 / s3 74 / s4 83 / s5 83 / home_v5 55 /
  figs 48 / hero 19 / rail 95 / lang_lazy 34 / clip_backfill 15 / sui_strokes 24 /
  song_related 21 全通；privacy_check 通过
- AGENTS 新增规则 49；README 验收表加新脚本

涉及提交：本提交（脚本 + 验收 + 文档 + 重建）

## 2026-12-07 · 镂空 SUI 锯齿根治（字体自托管 + 整数描边）

- 用户反馈：首页镂空 SUI 字母仍有锯齿感（12-05 已修过一次非整数 DPR）
- 排查：本地四档 DPR（1 / 1.25 / 1.5 / 2）下 `--stroke-lg` 对齐正常、`document.fonts.check` 为 true；
  纯黑底白描边放大对比后字形轮廓是干净的 —— 真凶是 **Archivo Black 只走 Google Fonts CDN**，
  网络波动时掉回 Noto Sans SC，等宽直线字形描边后就是「CSS 硬画」的方格阶梯，且时好时坏
- 修复：Archivo Black 400 + Oswald 700 的 latin 子集（18.6 KB + 12.7 KB，均 SIL OFL）下载到
  `scripts/sitegen/assets/fonts/`，`tokens.css` 顶部加 `@font-face`、`skeleton.html` 加 preload；
  CDN link 移除这两个字重；`builder.py` 资源白名单加字体目录，构建后发布到 `docs/assets/fonts/`
- 描边基准 `--stroke-lg` 1.5px → **2px**（DPR=1/2 下天然落在整数物理像素），非整数 DPR 仍由
  `fx.js alignStrokes()` 对齐（1.25 → 2.4px = 3 dev px；1.5 → 2px = 3 dev px）
- 新增 `qa/check_sui_strokes.py`（24 项）：静态产物 / 四档 DPR / 显式 400 / 阻断 Google Fonts 后
  Archivo Black 仍加载且 S 字形逐像素一致（变化 2 / 24505 px）/ 页头 Oswald 700 本地加载
- AGENTS 规则 36 修订、README 签名元素与验收表同步；`docs/index.html` 重建（1632.2 KB）
- 顺带加固 `qa/check_s4_insights.py` 的日历悬停：10px 格子 + 滚动揭示动画会让 bounding_box
  在 435~462px 间漂，按旧坐标 hover 会落到隔壁格（实测落到 01-02 / 01-03）。改为瞬时滚动 +
  等矩形连续 6 帧稳定 + 以面板内容为闭环判据（`:hover` 伪类偶发丢失，不能当判据）；连跑三次 83/83
- `check_home_wall` 的「首批封面 5 秒内到位」在本机偶发超时（6447 / 7766 ms）；用 HEAD 旧产物
  A/B 复测同样超时（桌面 5604 / 手机 6077 ms），确认与本次字体改动无关，属机器负载时序波动

涉及提交：本提交（字体 + 样式 + 脚本 + 文档 + 重建 + 本日志）

## 2026-12-07 · 歌切前几日补搜（1~2 天延迟）

- 用户要求：以后提交歌名时**顺便匹配歌切，重点搜前几日的歌切**，因为 B站歌切不一定当天形成，
  常晚 1~2 天才上传
- 先按当天实际情况手动抓了一次最新歌切（合集倒序 3 页共 91 条），存
  `data/clips/clips_2026-12-07.json`（gitignore），再跑 `match_clips.py` 幂等匹配：
  **added 14 / enriched 0 / remapped 0**；匹配歌曲 922→926、片段 2719→2733
- 本次三首歌的 12-06 歌切全部命中：
  `Poker Face` BV1bzCgzBEok、`希望有羽毛和翅膀` BV1C3CgzoEwf（另保留 08-25 旧切）、
  `在银河中孤独摇摆` BV1PgCgzbEPo；同时补回 12-04（香格里拉 / 还是要幸福 / 虚拟 / 小步舞曲）、
  12-02（仰望）、11-30（海海海 / 月）、11-28、11-27 等此前被「严格早于提交日的缓存」漏掉的片段
- 一条未入库：`波澜`（B站标题无标准格式，且不在曲库；按规则不猜歌名）
- **流水线固化**：`process_submission.py` 第 3 步改成 3a（旧缓存离线，确定性基线）+ 3b
  （主动抓最新 3 页补搜，覆盖 1~2 日延迟，缓存按当天日期落 `data/clips/`）。
  抓取失败只打 WARN 不中断提交；缺 playwright 自动退回 `py -3.10`；`--no-clip-fetch` 可纯离线回归
- 文档：AGENTS §3.5 重写 + 规则 48；README 数据更新固定流程加第 4 条、验收表加 `check_clip_backfill`
- 验收：`qa/check_clip_backfill.py`（15 项）—— 命令形状 / 失败降级 / 参数开关 / 真实联网回跑
  added 0 且三首歌的 12-06 歌切仍在；`docs/index.html` 重建（1629.8 KB）
- 隐私预检通过；`data/clips/` 为 gitignore 中间产物，只提交 `song_bilibili_map.json`

涉及提交：本提交（脚本 + 数据 + 文档 + 重建 + 本日志）

## 2026-12-06 · 录入 2026-12-06 场次（3 首）

**1 首点歌 + 2 首自决演唱**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| Poker Face（扑克脸） | Lady Gaga | 英文 | （岁己自决演唱，无点歌过程） | 新增歌曲：count 1、first/last=2026-12-06、tier rare |
| 希望有羽毛和翅膀 | 知更鸟 | 英文 | We1le5s | count 1→2、last=2026-12-06、tier rare→occasional |
| 在银河中孤独摇摆 | 知更鸟 | 英文 | （岁己自决演唱，无点歌过程） | 新增歌曲：count 1、first/last=2026-12-06、tier rare |

- 提交原文：`2026年12月6日 Poker Face / 希望有羽毛和翅膀 We1le5s / 在银河中孤独摇摆`（首行日期，后续行复用 2026-12-06）
- 曲库模糊匹配：三个歌名按归一化（大小写 / 标点 / 空格 / 译名）全库比对 —— 《Poker Face》无「扑克脸 / poker」别名条目、《在银河中孤独摇摆》无近形条目，确认均为新歌；《希望有羽毛和翅膀》**精确命中已有条目**（知更鸟 / 英文），只 +1 次，未建重复
- 原唱联网核实：`Poker Face` 原唱 Lady Gaga（《The Fame》，2008-09-26，英语，中文名「扑克脸」）；两首知更鸟曲均为《崩坏：星穹铁道》专辑《空气蛹 INSIDE》中知更鸟（配音 Chevy）演唱的英语歌，原唱标「知更鸟」与库内《希望有羽毛和翅膀》同口径
- 点歌人核对：`We1le5s` 已在 `request_stats.user_uids` 中；另两首无点歌人 → 按岁己自决演唱处理，不入点歌榜
- `song_data.json`：两首新歌各 count=1、tier=rare、first/last=2026-12-06；新增后补元数据（Lady Gaga / 知更鸟，英文，译名「扑克脸」）；《希望有羽毛和翅膀》count 1→2、tier→occasional
- `request_stats.json`：`raw_data` +1 条（希望有羽毛和翅膀 / We1le5s）→ 916 条；`live_dates` 补 2026-12-06 并排序
- `sui_song_list_complete.json`：三首各补 `2026/12/6`，并把 `process_submission` 建的稀疏条目补齐 `index`（1246–1248）/ `artist` / `language` / `song_count` / `BVID` 等字段，与上一批做法一致
- 歌切：仅用严格早于提交日的缓存 `data/clips/clips_2026-11-27.json` 离线匹配，结果 added 0 / enriched 0 / remapped 0；2026-12-06 当日 clip 待直播归档后按每日抓取补齐
- README 统计实算刷新：歌曲 1172→1174、演唱 3461→3464、偶尔 440→441、仅唱一次 484→485、有逐日 1162→1166（含上一批 12-04 的四首）、点歌 915→916 条 / 92 位 / 529→530 首；常唱 248、B站 922·2719、封面 845（72%）不变
- `docs/index.html`：重建两次（流水线一次，补齐元数据后一次），计数 / 榜单 / 热力图随数据同步

涉及提交：本提交（数据 + 重建 + README + 本日志）

## 2026-12-05 · 录入 2026-12-04 场次（4 首）

**2 首点歌 + 2 首自决演唱**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 香格里拉 | 魏如萱 | 中文 | （岁己自决演唱，无点歌过程） | count 6→7、last=2026-12-04 |
| 小步舞曲 | 陈绮贞 | 中文 | L1f3n0w0v3R710w_ | count 4→5、last=2026-12-04、tier 升 frequent |
| 虚拟 | 陈粒 | 中文 | 不愉快でっす | count 12→13、last=2026-12-04 |
| 还是要幸福 | 田馥甄 | 中文 | （岁己自决演唱，无点歌过程） | count 2→3、last=2026-12-04 |

- 提交原文：`2026年12月2日 仰望 / 2026年12月4日 香格里拉 / 小步舞曲 L1f3n0w0v3R710w_ /
  虚拟 不愉快でっす / 还是要幸福`（首行日期，后续行复用 2026-12-04）
- 曲库模糊匹配：5 个歌名在 1,172 首中**全部精确命中**，无近形/译名变体歧义 ——
  仰望（杨丞琳）、香格里拉（魏如萱）、小步舞曲（陈绮贞）、虚拟（陈粒）、还是要幸福（田馥甄）
- **《仰望》（2026-12-02）按重复提交跳过**：库内已有该场记录（见 2026-12-03 条目，自决演唱、
  count=1、first/last 均为 2026-12-02），同日同曲再计入会虚增一次演唱，故未重复录入；
  若当天确实唱了两遍，请告知补记。核对后《仰望》仍为 count=1，未被改动
- 点歌人核对：`L1f3n0w0v3R710w_` 与 `不愉快でっす` 均已在 `request_stats.user_uids` 中（92 位观众）
- `song_data.json`：四首各 count+1、last 更新为 2026-12-04；tier 重算（5+：247→248，2–4：441→440）
- `request_stats.json`：`raw_data` +2 条（小步舞曲 / 虚拟，含 audience）→ 915 条；
  香格里拉 / 还是要幸福 为自决演唱不入 raw_data；`live_dates` 补 2026-12-04 并排序
- `sui_song_list_complete.json`：四首各补 `2026/12/4`（仰望未动）
- 歌切：仅用严格早于提交日的缓存 `data/clips/clips_2026-11-27.json` 离线匹配，
  结果 added 0 / enriched 0 / remapped 0；2026-12-04 当日 clip 待直播归档后按每日抓取补齐

## 2026-12-04 · 封面映射首次建立

- 新增 `data/song_artwork.json`：以「归一化歌名 + 原唱」哈希为键，与数组下标无关；
  记录 `status / confirmed / source / album / release_group / file / candidates`。
- 封面来源：MusicBrainz 检索 → Cover Art Archive 取 front 图 → 下载转 640×640 WebP
  存 `docs/assets/covers/`（不裁切，等比放入方框）。未确认的一律 `review`，页面用默认封面。
- 不改 `song_data.json` 任何字段；构建期只把 confirmed 且文件存在的记录挂进 payload。
- 首轮为分批检索（脚本支持 `--repair` 重试下载、断点续跑），覆盖率报告见
  `data/artwork_report.json`；准确性优先，剩余歌曲继续以默认封面呈现。
- 当晚修掉一处会「配错图」的实现缺陷：格子里的封面只按数组下标复核在途请求，
  列表换序后同下标已是另一首歌，旧图仍会贴上；改为每次重画作废旧请求 +
  校验「歌名+原唱」。修前实测 8 个格子里有 3 格张冠李戴，修后逐格核对全部一致。

## 2026-12-03

**自决演唱录入（1 首，无点歌人）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 仰望 | 杨丞琳 | 中文 | （岁己自决演唱，无点歌过程） | 新增歌曲：count 1、first/last=2026-12-02、tier rare |

- 提交原文：`2026.12.2 仰望 杨丞琳`。第三字段先按「点歌人 ID」核对：全站 92 位观众中无「杨丞琳」，
  且该名恰为《仰望》原唱 → 经与用户确认，判定为**原唱标注**，本场按自决演唱处理
- 曲库模糊匹配：1,171 首中无「仰望」及近形变体（含译名/标点变体），确认是新歌而非重复条目
- 原唱联网核实：杨丞琳 2011-07-29 同名专辑《仰望》主打，陈威全作曲、吴易纬/Wonderful 作词，国语
- `song_data.json`：新增《仰望》（杨丞琳/中文），count=1、tier=rare、first/last=2026-12-02
- `request_stats.json`：自决演唱不入 raw_data（913 条不变），live_dates 补 2026-12-02 并排序
- `sui_song_list_complete.json`：新增热力图条目（index 1245，date_list `2026/12/2`），字段与相邻条目同构
- `song_bilibili_map.json`：`match_clips` 幂等重算，new 歌进入 unmatched 列表（249→250），matches 922 首不变
- 歌切匹配：无 2026-12-02 当日缓存，按流程用 `clips_2026-11-27.json` 离线匹配 → added 0；当日歌切待归档后由每日抓取补齐
- 统计口径变化：歌曲总数 1,171→1,172、演唱 3,456→3,457、仅唱一次 483→484；点歌（913 条/92 位/529 首）不变；README 头部与数据统计表同步刷新
- 涉及提交：9ad09b0（数据 + 重建 + README）；本次（本日志）

## 2026-10-18

**歌切匹配补齐（距上次抓取 2026-10-02 已 16 天）**

- 倒序抓取 B站歌切列表 8 页（210 条原始链接，无 cookie 直连）
- `match_clips.py` 幂等匹配：新增 22 条歌切（matches 914 → 915 首 / 2675 clips）
- 手动补《我》（蔡依林，2026-10-17 自决演唱）歌切 `BV122Jq6NEqn`：标题为「"我用别人的爱定义存在，怕生命空白"｜《我》 翻唱【20261017歌切】」，通用解析未命中「我」，已人工核对归属并归入 `我` 键 → matches 916 首 / 2676 clips
- 跳过 1 条非库内歌（NOT_IN_DB，无需处理）
- 涉及提交：1158c70

## 2026-10-17

**自决演唱录入（1 首，无点歌人）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 我 | 蔡依林 | 中文 | （岁己自决演唱，无点歌过程） | 新增歌曲：count 1、first/last=2026-10-17、tier rare |

- `song_data.json`：新增《我》（蔡依林/中文，2012 专辑《MUSE》，作曲蔡健雅、作词小寒，已联网核实）；count=1、first/last=2026-10-17
- `request_stats.json`：自决演唱不入 raw_data（883 不变）；live_dates 补 2026-10-17
- `sui_song_list_complete.json`：新增热力图条目（index 1235，date_list 含 2026/10/17）
- 歌名模糊匹配：用户提交歌名「我」过短易歧义，先全库模糊匹配（49 首含「我」字、无 exact 匹配），据此确认「（蔡依林）」为原唱标注、本场为自决演唱，未误建重复条目
- 歌切匹配：无早于提交日的 clips 缓存，按 §3.5 流程跳过（不抓取当日），直播归档后由每日抓取补齐
- 统计口径变化：歌曲总数 1,164→1,165、演唱 3,411→3,412、仅唱一次 486→487、有逐日记录 1,155→1,156；点歌（883 条/88 位/515 首）不变；README 头部与数据统计表同步刷新
- 涉及提交：7f98c53（数据 + 重建）；本次（README 统计 + 本日志）

## 2026-10-13

**点歌录入 2 首（One more time, One more chance / 刻在我心底的名字）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| One more time, One more chance | 山崎まさよし | 日语 | Akananae | count 5→6，last→2026-10-13（库内已有带逗号版本，无逗号提交并入此条，未新建重复条目）|
| 刻在我心底的名字 | 卢广仲 | 中文 | 龙卷龍卷 | count 3→4，last→2026-10-13 |

- request_stats.raw_data +2（2026-10-13）；live_dates 含 2026-10-13
- 歌切匹配：未找到严格早于 2026-10-13 的 clips 缓存，跳过当日抓取（直播归档后由每日抓取步骤补）
- 涉及提交：03ea139

## 2026-10-12

**点歌录入 2 首（屑屑 / 恋爱困难少女）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 屑屑 | ChiliChill | 中文 | 瑞弥岁悠灵栞礼米帕___ | count 1→2，last→2026-10-12 |
| 恋爱困难少女 | ChiliChill | 中文 | Akananae | count 10→11，last→2026-10-12 |

- request_stats.raw_data +2（2026-10-12）；live_dates 含 2026-10-12
- 两首均为在库歌曲（ChiliChill/中文），仅更新计数，未改原唱/语言
- 歌切匹配：未找到严格早于 2026-10-12 的 clips 缓存，跳过当日抓取（直播归档后由每日抓取步骤补）
- 涉及提交：`e79964b`（数据+重建）；本次（README 统计 + 本日志）

**修正（同日补录）**：`恋爱困难少女` 2026-10-12 实为岁己**自决演唱**（无点歌人），已从 `request_stats.raw_data` 摘除该点歌记录 `{date:2026-10-12, song:恋爱困难少女, audience:Akananae}`。`song_data` 计数（11）与 `complete` 热力图（含 2026/10/12）保留为正式演出。点歌记录 882→881 条；观众数（88）、点歌歌曲数（514）不受影响（Akananae 仍有 36 条其他记录，恋爱困难少女仍有 3 条其他点歌）。数据提交：`86dc502`。

## 2026-10-11

**歌单全量排查修正（原唱纠错 + 重复合并）**

| 歌名 | 字段 | 原值 | 修正值 | 说明 |
|------|------|------|--------|------|
| 昨日青空 | artist | 赵英博/任敏/章若楠/辛云来/朱丹妮 | 尤长靖 | 原唱为首唱尤长靖，旧值为电影主演重唱版 cast |
| 紅蓮の弓矢 | artist | WishmasterLuya | Linked Horizon | 原唱为 Linked Horizon（Revo），旧值为翻唱/二创 UP |
| ダイヤモンド クレバス | artist | 雪露·诺姆（May'n） | May'n | 统一为原唱歌手名 May'n |
| 鳥の詩 | 重复条目 | 2 条（Lia 日语 / Lia（《AIR》OP) 中文） | 1 条（Lia 日语） | 同一首歌重名录入两次，合并去重 |
| 友谊地久天长 / 友谊天长地久 | 重复条目 | 2 条译名变体 | 1 条（友谊地久天长） | Auld Lang Syne 两种译名，合并去重 |

- 去重后歌曲总数 1,167 → 1,165；演唱总次数 3,416 → 3,413（修正重复计数）
- 按用户要求保留未改：初恋（莫文蔚→林志美）、Yellow（神山羊→Coldplay）
- 占位条目「(歌曲名缺失-源数据问题)」已删除（歌名缺失且无可复原逐日记录，artist 标周杰伦亦无法核实）；歌曲总数再 1,165 → 1,164、演唱 3,413 → 3,407
- 含《第三人称》原唱 戚薇 → hush！（用户单独要求，已一并纳入）
- 涉及文件：data/song_data.json、data/sui_song_list_complete.json、docs/index.html（重建）
- 最终总数：歌曲 **1,164** 首 / 演唱 **3,407** 次 / 常唱 241 / 偶尔 436 / 仅唱一次 487

## 2026-09-19

**点歌数据（首例按「日期 → 歌名 → 点歌人ID」格式提交）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 香格里拉 | 魏如萱 | 中文 | 无响应失败小熊 | 累计次数 5 → 6，最近演唱更新为 2026-09-19 |
| First Love | 宇多田ヒカル | 日语 | KseiyaNya | 累计次数 9 → 10，KseiyaNya 为首次出现的点歌人 |

- `request_stats.json`：raw_data 追加 2 条（865 → 867），live_dates 补 2026-09-19
- `sui_song_list_complete.json`：两首歌的热力图逐日记录追加 2026-09-19
- 统计口径变化：观众 87 → 88 人；README 数据统计表同步刷新
- 涉及提交：`12d8c5a`（数据）、本次（README 统计 + 本日志）

## 2026-09-20

**B站歌切匹配（账号 9669499「可爱主人的忠诚笨狗」歌切合集，倒序排序后抓取前 10 页）**

抓取范围：300 条 clip，日期覆盖 2026-02-26 ~ 2026-09-19；库内上次匹配停在 2026-08-04。

### 新增歌切片段（47 条）

其中 **8 首首次获得歌切**：

| 演唱日期 | 歌名 | BV |
|----------|------|----|
| — | 最佳损友 | `BV1an336mEs8` |
| 2026-09-14 | 独自美丽 | `BV1Ukej67EkZ` |
| 2026-09-13 | 泪海 | `BV12rY66GEJ6` |
| 2026-09-12 | 真夜中のドア〜Stay With Me | `BV11kY66rEWa` |
| 2026-09-08 | 我的秘密 | `BV1cMY76qEUD` |
| 2026-09-04 | 星降る海 | `BV1cgtr6REeL` |
| 2026-08-25 | 希望有羽毛和翅膀 | `BV16Vhj64ETK` |
| 2026-08-18 | 思念是一种病 | `BV1Cr876AEL7` |

另有 39 条片段补入已有歌切的歌曲：

| 演唱日期 | 歌名 | BV |
|----------|------|----|
| 2026-09-19 | 香格里拉 | `BV1zbea6GEw1` |
| 2026-09-19 | First Love | `BV1zbea6GEPA` |
| 2026-09-18 | 入秋的第一场雨真让人矫情 | `BV1SWeQ67EbY` |
| 2026-09-18 | 芭蕉夜雨 | `BV1tseQ62E9M` |
| 2026-09-17 | 男孩们的旅行 | `BV1bseQ62ExD` |
| 2026-09-12 | ドライフラワー | `BV12rY66GELs` |
| 2026-09-08 | あなたに出会わなければ〜夏雪冬花〜 | `BV1wMY76qEBX` |
| 2026-09-07 | 恋爱困难少女 | `BV1dubT6nEG9` |
| 2026-09-06 | 半醒 | `BV1qCbN6JEgZ` |
| 2026-09-06 | 暗恋人类日记 | `BV1qCbN6JEWy` |
| 2026-09-06 | Letter Song | `BV1YDbN6yEvx` |
| 2026-09-04 | Tell Your World | `BV1wgtr6REF1` |
| 2026-09-04 | ひかりふる | `BV1cgtr6REas` |
| 2026-08-29 | 迷宫 | `BV13d4m6sEtA` |
| 2026-08-29 | Angel | `BV1Qd4m6WEc4` |
| 2026-08-28 | Letting Go | `BV1Ud4161Ept` |
| 2026-08-28 | 如果可以 | `BV1ud4162Ew6` |
| 2026-08-25 | Departures 〜あなたにおくるアイの歌〜 | `BV1E5hj6dEXG` |
| 2026-08-24 | 素颜 | `BV19xhN6UE37` |
| 2026-08-23 | Love Story | `BV1LB8869EvV` |
| 2026-08-23 | 夕日坂 | `BV1dB886XEvP` |
| 2026-08-18 | 雨水一盒 | `BV1Cr876AEzn` |
| 2026-08-16 | Forever Young | `BV1dwbq6qEQb` |
| 2026-08-16 | 我很快乐 | `BV17Zbi63EmD` |
| 2026-08-15 | After 17 | `BV1o9bR6dETn` |
| 2026-08-15 | サマータイムレコード | `BV1j9bR6dEqz` |
| 2026-08-13 | 你要的爱 | `BV1mWgW6gEk5` |
| 2026-08-13 | 兔子先生 | `BV1MWgW63EhQ` |
| 2026-08-12 | 花田错 | `BV1vWgn6CE68` |
| 2026-08-11 | 如果有来生 | `BV1LWgn6CEP1` |
| 2026-08-11 | 爱的飞行日记 | `BV1Vxgn6GEQg` |
| 2026-08-11 | 衡山路宛平路 | `BV1Rxgn6GEEC` |
| 2026-08-10 | 歌に形はないけれど | `BV1Rxgn6GEcZ` |
| 2026-08-10 | 風になる | `BV1pMgn69Esj` |
| 2026-08-09 | 地球最後の告白を | `BV1wggn6WEow` |
| 2026-08-09 | 歩いても歩いても、夜空は僕を追いかけてくる | `BV1Hggn6WEoM` |
| 2026-08-09 | 星が瞬くこんな夜に | `BV1wggn6WEWx` |
| 2026-07-23 | 別の人の彼女になったよ | `BV161gt6rE9e` |
| 2026-07-23 | 亲爱的，那不是爱情 | `BV1zDgt6MEb5` |


### 补全残缺元数据（47 条）

这些记录此前缺 duration / date，或标题是 `「歌名 YYYYMMDD」` 这类占位写法 —— 站点歌切列表会
展示日期/标题/时长，属用户可见的残缺。本次只填「缺失」字段，**不覆盖已有有效值**。

- 仅补时长（17 条）：虚拟、サリシノハラ、人质、地球最後の告白を、好久不见、水星记、滥俗的歌、航向你的海岛、和你、蝴蝶、Syrup、8.32、心愿便利贴、愛言葉IV、小丑的品格、采茶纪、落泪
- 补时长 + 日期（3 条）：春擬き、心墙、秒針を噛む
- 补时长 + 日期 + 官方标题（27 条）：还是会寂寞、乌梅子酱、宝贝、Pretender、嘘月、Alice、小夜子、蜉蝣、丑马、如果的事、被驯服的象、鳥の詩、プラネタリウム、理想情人、MILABO、五块钱的伞、小镇姑娘、Don't Look Back In Anger、Just Be Friends、霜雪千年、I Really Want to Stay at Your House、メリュー、横竖撇点折、rain stops, good-bye、私じゃなかったんだね。、Dear Mr 「F」、Departures 〜あなたにおくるアイの歌〜

### 键归位（29 个陈旧键）

`matches` 里有若干键与 `song_data` 歌名不一致。站点按 `norm_tilde` 精确查找
（`sitegen/datalayer.py`），**这些键此前在页面上完全取不到 clip（涉 83 条）**；另有 4 组归一化后碰撞
（全角/半角波浪号写法），站点字典只保留其中一个，另一组 clip 同样不可见。
本次改写为规范名并按 BV 去重合并。

| 旧键 | 规范名 |
|------|--------|
| `City of Stars` | `City Of Stars` |
| `DAYBREAK FRONTLINE` | `Daybreak Frontline` |
| `Departures ~あなたにおくるアイの歌~` | `Departures 〜あなたにおくるアイの歌〜` |
| `Forever  Young` | `Forever Young` |
| `God knows` | `God knows...` |
| `I Really Want to Stay At Your House` | `I Really Want to Stay at Your House` |
| `I love you 3000` | `I Love You 3000` |
| `Letting go` | `Letting Go` |
| `Love 2000` | `LOVE 2000` |
| `Me Me She` | `me me she` |
| `Remember me` | `Remember Me` |
| `Virtual To LIVE` | `Virtual to LIVE` |
| `after 17` | `After 17` |
| `again` | `Again` |
| `first love` | `First Love` |
| `lemon` | `Lemon` |
| `secret base ~君がくれたもの~` | `secret base 〜君がくれたもの〜` |
| `someone you loved` | `Someone You Loved` |
| `upupu` | `Upupu` |
| `あなたに出会わなければ~夏雪冬花~` | `あなたに出会わなければ〜夏雪冬花〜` |
| `エウテルペ（Euterpe）` | `エウテルペ` |
| `シュガーソングとビターステップ (Sugar Song and Bitter Step)` | `シュガーソングとビターステップ` |
| `シリョクケンサ（视力检查）` | `シリョクケンサ` |
| `シンクロサイクロトロン・スピリチュアライザー` | `シンクロサイクロトロン・スピリチュアライザー。` |
| `シンクロサイクロトロン・スピリチュアライザー。（Synchrocyclotron · Spiritualizer。）` | `シンクロサイクロトロン・スピリチュアライザー。` |
| `メリーメリー（Merry Merry）` | `メリーメリー` |
| `メルト（Melt）` | `メルト` |
| `真夜中のドア~Stay With Me` | `真夜中のドア〜Stay With Me` |
| `神的随波逐流（中文）` | `神的随波逐流` |

安全性校验：**0 个 BV 消失**；唯一 BV 数净增 47（恰为本次新片段数）；合并掉的 65 条是同一
BV 挂在两个键下的冗余记录。

### 列表排序修正

每首歌的 clip 列表统一改为按日期降序（无日期的「外部歌切」排最后）。此前 **105 首歌**的列表
未排序 —— 新追加的片段排在末尾，导致站点「▶ 播放最新录播」会播放旧录播。

### 代码改动

- `scripts/match_clips.py`
  - `BASE` 此前硬编码指向 2026-09-19 已删除的旧工作区副本 → 改为跟随脚本位置（顺带消除本机绝对路径）
  - `_norm` 增加内部空白折叠（修 `Forever  Young` 类漏配）
  - 标题前缀兼容 `【岁己】` 变体（此前要求 `【岁己SUI】`，导致 2 条漏配）
  - 新增 `TITLE_OVERRIDES`：非标准标题（第三方搬运合集）走人工白名单，不从任意标题启发式猜歌名
  - 新增「补全缺失元数据」「键归位」「统一排序」三个幂等环节（重复运行结果一致）
- `scripts/sitegen/datalayer.py`：`norm_date` 对 `None` 日期加保护 —— 无日期歌切此前会让站点
  构建抛 `AttributeError` 崩溃

### 统计变化

| 指标 | 变更前 | 变更后 |
|------|--------|--------|
| B站匹配歌数（`matches` 长度） | 932 | 914 |
| B站歌切片段 | 2,671 | 2,653 |
| 站点实际渲染 | 915 首 / 2,657 条 | 不变 |

> 匹配歌数变化不是丢数据：旧值 932 含 29 个站点根本用不上的陈旧键；本次 −29（键归位）
> ＋8（首次获得歌切）＋3（归位后新出现的键）＝ 914。片段数 −18 ＝ ＋47（新片段）−65（跨键冗余合并）。

- 涉及提交：`7a6a369`（数据 + 脚本）、本次（README 统计 + 本日志）

## 2026-09-20（点歌数据）

**2026-09-20 直播场次点歌（含岁己自决演唱）**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 太陽と向日葵 | Flower | 日语 | Vaserkia | 累计次数 2 → 3，最近演唱更新为 2026-09-20 |
| 听见下雨的声音 | 周杰伦 | 中文 | 人活着是为了02 | 累计次数 6 → 7，最近演唱更新为 2026-09-20 |
| 君が生まれた日 | DATEKEN/初音ミク | 日语 | （岁己自决演唱，无点歌过程） | 累计次数 8 → 9，最近演唱更新为 2026-09-20 |

- `request_stats.json`：raw_data 追加 2 条（867 → 869）；君が生まれた日 为岁己自决演唱，不计入点歌记录；live_dates 补 2026-09-20
- `sui_song_list_complete.json`：三首歌的热力图逐日记录均追加 2026-9-20
- 统计口径变化：演唱总次数 3,401 → 3,404；点歌记录 867 → 869 条 / 88 位观众（不变）/ 512 首（太陽と向日葵 首次进入点歌库）；README 数据统计表同步刷新
  - 另修正「有逐日记录的歌曲」：原 README 写 1,160，实算为 1,157（此为既有偏差，非本次改动引起；`song_data.json` 含 1 个重复歌名 `鳥の詩`，已另行记录待清理）
- 涉及提交：`4bb55aa`（数据 + 重建）、本次（README 统计 + 本日志）

## 2026-09-25（点歌数据）

**2026-09-25 直播场次点歌**

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 寄明月 | S.I.N.G | 中文 | 岁己家出卖世界蛇 | 累计次数 8 → 9，最近演唱更新为 2026-09-25 |
| 晓秋月明 | SolPie/初音ミク | 中文 | Vaserkia | 累计次数 2 → 3，最近演唱更新为 2026-09-25 |

- `request_stats.json`：raw_data 追加 2 条（869 → 871）；live_dates 补 2026-09-25
- `sui_song_list_complete.json`：两首歌的热力图逐日记录均追加 2026-9-25
- 歌切匹配：当日无早于提交日的 clips 缓存，按 §3.5 流程跳过（不抓取当日），直播归档后由每日抓取补齐
- 统计口径变化：演唱总次数 3,404 → 3,406；点歌记录 869 → 871 条 / 88 位观众（不变）/ 513 首（寄明月 首次进入点歌库）；README 数据统计表同步刷新
- GitHub 介绍页维护：README 头部/统计表实算刷新 + 首页截图 `docs/screenshot.png` 重拍（1280×1080，含 2026-09-25 最近演唱与新统计）
- 涉及提交：`d3f7bd9`（数据 + 重建）、本次（README + 截图 + 本日志）

## 2026-09-28（演唱记录，自决演唱）

**2026-09-28 直播场次演唱**（无点歌人 → 岁己自决演唱，不入点歌记录）

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| ひまわりの約束 | 秦基博 | 日语 | （岁己自决演唱） | 累计次数 7 → 8，最近演唱更新为 2026-09-28 |

- `song_data.json`：count 7→8，last=2026-09-28；艺术家/语言与联网核实一致（秦基博/日语，STAND BY ME ドラえもん 主题曲）
- `request_stats.json`：自决演唱不入 raw_data（871 不变）；live_dates 补 2026-09-28
- `sui_song_list_complete.json`：热力图逐日记录追加 2026-9-28
- 歌切匹配：无早于提交日的 clips 缓存，按 §3.5 流程跳过（不抓取当日），直播归档后由每日抓取补齐
- 统计口径变化：演唱总次数 3,406 → 3,407；其余（歌曲总数 1,170 / tier 241·434·495 / 点歌 871 条·88 位·513 首 / 逐日记录 1,157）不变；README 头部与数据统计表同步刷新
- 站点维护：README 新增「友情站点」区块（button.suiji.site）
- 涉及提交：`cd22667`（数据 + 重建）、本次（README 友情站点 + 统计 + 本日志）

## 2026-09-29 数据质量回填：ひまわりの約束 歌切日期

- 背景：歌曲页 3 个「外部歌切」(BV1UC4y1Q7G9/BV1d64y1p7d9/BV1iMnueNEo7) 原 `date=''`、时长 0，页面显示 `?`
- 依据（用户规则）：歌切上传日 ∈ [演唱日, 演唱日+2天]（北京时间）。取 B站 API 真实 pubdate 后
  唯一命中该歌 date_list 演唱日：上传 2023-12-17→2023-12-16；上传 2023-12-20→2023-12-19；
  上传 2024-04-26→2024-04-25（注：该 clip 简介写"2024年4月23日"，按规则映射到 date_list 的 4/25）
- 同步补 duration（301/312/312s），重排日期降序；新增 `scripts/fix_clip_dates.py`（幂等、`--dry` 预演）
- 待用户确认：①`BV1yzLJzHE3q`「4.24直播歌切」`date='2025-04-25'` 年份疑似笔误（应 2024，对应 date_list 2024/4/25）；
  ②`BV1iMnueNEo7` 简介 4/23 与 date_list 4/25 不一致，若 4/23 才是真演唱日需补 date_list 条目
- 涉及提交：`d759d13`（map + 重建）、本次（页脚友情链接 + README 命名 + 工具脚本 + 本日志）

## 2026-09-29 全库空日期歌切批量回填

- 背景：审计发现不止 ひまわりの約束 一首有缺漏——全库 914 首已匹配歌中，**253 首**共 **374 条**歌切 `date` 为空；
  其中 372 条为「(外部歌切)」（粉丝上传、标题无日期，与ひまわりの約束同类型缺漏），2 条标题亦无日期。
- 方法：`fix_clip_dates.py` 扩展为 `--all` 处理全曲；逐条查 B站 API 真实 pubdate（北京时间），按「上传日 ∈ [演唱日,演唱日+2天]」
  映射到 `sui_song_list_complete.json` 的 date_list 演唱日；命中多个取「最近一场」平局后写入；命中 0 / 接口报错一律跳过。
- 结果（实写 302 条）：**293 条唯一命中 + 9 条歧义平局**自动填入 `date` 并补 `duration`（原 0）；
  剩余 **72 条未动** = 54 条上传日不在任何已记录演出±2天内（2 真孤儿 / 20 可±7天救 / 13 可±30天救 / 19 超30天延后上传）+ 18 条 B站限流报错（62012/62002 可重试、2 条 -400）。
- 影响：全库空日期歌切从 374 降至 72；页面 `?` 显示相应减少。统计口径（歌曲数/演唱次数/点歌等）不变，README 无需改。
- 待办：72 条未处理项留人工/放宽窗口复核；`scripts/fix_clip_dates.py` 已支持 `--all` 与 `--song` 复用。
- 涉及提交：本次（data/song_bilibili_map.json + docs/index.html 重建 + 工具脚本增强 + 本日志），未推送

## 2026-09-29 第二批回填：WBI 签名 + 放宽窗口至 ±30 天

- 给 `fix_clip_dates.py` 加 B站 WBI 签名（破解风控 -412/-400/62002）+ `--window N` 参数；nav 接口未登录仍返回 `data.wbi_img`，直接取密钥。
- 放宽到 ±30 天后，从剩余 72 条中再救回 **30 条**（唯一 26 + 歧义最近场平局 4），累计已填 **332 条**。
- 对始终报错的 18 条逐一分类（5 次重试 + 5s 退避）：
  - **8 条死链/坏数据（永久无法恢复）**：2 条 -400 坏 bvid（`BV1SKP4etEx5BV1rnZJYVE2T` 字段被两条 BV 拼接损坏、`BV1FN4y1a7`）；6 条 62002「稿件不可见」（已删/私密/区域限制）：`BV1tt421t7Fx` `BV1E14y1871H` `BV1bt4y1R76g` `BV1E14y1V7KP` `BV1hG411J7Cz` `BV1bt4y1R76g`→`BV16N4y127kt`。
  - **10 条疑似 IP 限流（62012）**：`BV1Vd4y137gh` `BV1Uu4y1H7FP` `BV1th4y1z7gu` `BV16y421h7Yg` `BV1cK411h7YA` `BV1kj411Q7Sg` `BV1xc411y7xP` `BV1dc411b7Fn` `BV14Y4y1K7Jk` `BV1Ac41117wP`——本会话已发 ~1100+ 次请求触发 IP 限流，冷却后重试可解，暂不动以免延长限流。
- 当前剩余空日期歌切：**42 条** = 24 条上传日晚于演出 >30 天/真孤儿（±30 仍无命中）+ 18 条报错（8 死链 + 10 限流）。
  - 涉及提交：本次（data + docs 重建 + 脚本增强 + 本日志），未推送。

## 2026-09-29（点歌数据）：Lover Girl

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| Lover Girl | Laufey | 英文 | L1f3n0w0v3R710w_ | 累计次数 1 → 2，最近演唱更新为 2026-09-29，tier rare → occasional |

- `song_data.json`：Lover Girl count 1→2、last 2026-07-18→2026-09-29、tier rare→occasional
- `request_stats.json`：raw_data 追加 1 条（871 → 872，audience=L1f3n0w0v3R710w_）；live_dates 补 2026-09-29
- `sui_song_list_complete.json`：Lover Girl 热力图逐日记录追加 2026/9/29
- `docs/index.html`：重建（最近演唱随 complete 同步）
- README 统计实算刷新：演唱总次数 3,407→3,408、点歌 871→872 条/514 首、偶尔 434→435、仅一次 495→494、有逐日记录 1,157→1,160
- 涉及提交：本次（data + docs 重建 + README + 本日志），未推送

## 2026-09-29（点歌数据）：达尔文（+ Lover Girl 重复说明）

| 歌名 | 原唱 | 语言 | 点歌人 | 变更 |
|------|------|------|--------|------|
| 达尔文 | 蔡健雅 | 中文 | 大笨酱 | 累计次数 7 → 8，最近演唱更新为 2026-09-29，tier 常唱（≥5，不变） |
| Lover Girl | Laufey | 英文 | L1f3n0w0v3R710w_ | 本轮提交与前次 2026-09-29 录入重复，**已跳过**（库内已为 count=2 / last=2026-09-29，不再 count+1） |

- `song_data.json`：达尔文 count 7→8、last 2025-02-08→2026-09-29、tier 常唱（不变）；artist/lang=蔡健雅/中文，已联网核实与库内一致（原唱 蔡健雅，2007《Goodbye & Hello》，国语）
- `request_stats.json`：raw_data 追加 1 条（872 → 873，audience=大笨酱）；live_dates 已含 2026-09-29（Lover Girl 首轮录入已补，本次未重复写）
- `sui_song_list_complete.json`：达尔文 热力图逐日记录追加 2026/9/29
- `docs/index.html`：重建（最近演唱随 complete 同步）
- README 统计实算刷新：演唱总次数 3,408→3,409、点歌 872→873 条（观众 88 / 被点歌曲 514 不变）
- 涉及提交：本次（data + docs 重建 + README + 本日志）


## 2026-09-29（深夜）限流重试结果
- 对第二批分类出的 10 条 IP 限流(62012) BV 做冷却后重试（`_retry_throttle.py`，WBI 签名 + 慢节奏 6 次重试仍全失败）。
- 结论：10 条仍全部 62012 —— 本机会话累计 ~1100+ 次 B站 web-interface/view 请求触发**出口 IP 持续限流**（非死链，可恢复）。
- 处置：10 条暂留空（等 IP 解封后单独补，或换出口重跑 `_retry_throttle.py`）。全库已填 332 条不变；死链 8 条永久不可恢复。
- 当前未填空日期歌切：42 条（24 超±30天/孤儿 + 8 死链 + 10 限流）。

## 2026-09-29（深夜+）带登录 cookie 重试仍失败
- 用户提供 B站登录 cookie（SESSDATA/bili_ticket 等），仅经环境变量/临时文件传入，未写盘未打印未提交。
- `fix_clip_dates.fetch_bvid` 加 `cookie` 参数（带 Cookie 头重试那 10 条 62012）——仍全 62012。
- 另探 `www.bilibili.com/video/BVxxx` 服务端直出 HTML 备用接口：页面内嵌 `__INITIAL_STATE__.error.trueCode=62012`，视频数据同走被限后端。
- 结论：**本机出口 IP 被 B站对视频数据接口硬限流（62012），与是否登录/WBI 签名/接口路径无关**，只能等 IP 解封或换出口 IP 后单独跑 `_retry_throttle.py`（已支持 --cookie 经环境变量）补这 10 条。
- `fix_clip_dates.py` 增强：fetch_bvid 支持 cookie 参数（无 cookie 时行为不变）。


## 2026-10-01

**歌名纠错（6 首）+ 自决演唱录入（泡泡）**

审计发现 6 首歌名错误（多字 / 漏字 / 异体字），全部修正；其中 3 首为与正确条目的重复误录，按「合并 + 日期去重、不重复计数」处理：

| 原歌名（错） | 修正后 | 类型 | 合并 / 改名处理 |
|------|------|------|--------|
| 请你杀死我的浪漫 | 请杀死我的浪漫 | 多字（多「你」） | 改名（李润祺 2021 单曲，官方名无「你」） |
| 莉回る空うさぎ | 回る空うさぎ | 多字（多「莉」） | 合并：错条 2025/1/19 已含于正确条，未重复计入 → 回る空うさぎ 仍 7 |
| メリーメリ | メリーメリー | 漏长音「ー」 | 合并：错条 2024/10/7 为新增演唱日 → メリーメリー 1 → 2 |
| あの夏が飽和する | あの夏が飽和する。 | 漏句号「。」 | 改名（カンザキイオリ 官方名带句号） |
| 命に嫌われている | 命に嫌われている。 | 漏句号「。」 | 改名（カンザキイオリ 官方名带句号） |
| 星间飞行 | 星間飛行 | 异体字 / 简繁重复 | 合并：错条 2024/10/31 已含于正确条，未重复计入 → 星間飛行 仍 6 |

- `song_data.json`：删除 3 个错名条目（莉回る空うさぎ / メリーメリ / 星间飞行），改名 3 个；歌曲总数 1,170 → 1,167；演唱总次数 3,409 → 3,408（两处重复演唱日未重复计、メリーメリー 新增 1 日、泡泡 +1）
- `song_bilibili_map.json`：对应 key 改名 / 合并（莉 / メリ / 星间 旧 key 本不存在，仅移动其 clips；其余改名 key）
- `sui_song_list_complete.json`：歌名同步改名 / 合并（日期按去重合并）
- `request_stats.json`：raw_data 中 3 个错名 song 字段改名（莉→回る / メリ→メリーメリー / 星间→星間），不影响条数（873）；被点歌曲去重 514 → 512
- `scripts/match_tags.py` / `scripts/rebuild_final.py`：修正遗留的错名字典 key（メリーメリ→メリーメリー、莉回る空うさぎ→回る空うさぎ、星间飞行→星間飛行）

**泡泡（自决演唱，无点歌人）**
- `song_data.json`：泡泡 count 1 → 2、last 2022-09-24 → 2026-10-01、tier 稀有→偶尔（artist/lang 牛佳钰 / 中文 不变）
- `sui_song_list_complete.json`：泡泡 热力图逐日记录追加 2026/10/1
- 不进 `request_stats.json`（无 audience，属自决演唱）

- `docs/index.html`：重建（歌名 / 计数 / 热力图随数据同步）
- README 统计实算刷新：歌曲 1,170→1,167、演唱 3,409→3,408、偶尔 435→437、仅唱一次 494→489、有逐日记录 1,160→1,155、点歌被点歌曲 514→512、跨度 2026.09→2026.10
- 涉及提交：本次（data ×4 + docs 重建 + README + 两脚本 + 本日志）

## 2026-10-02

**点歌录入（2 首，含点歌人）**

| 歌曲 | 点歌人 | song_data 变更 | request_stats | complete 热力图 |
|------|------|------|------|------|
| Don't Look Back In Anger | 岁己家的维斯 | count 4→5、last→2026-10-02、tier occasional→frequent（artist Oasis / 英文 不变） | raw_data +1（date=2026-10-02, audience=岁己家的维斯） | 追加 2026/10/2 |
| Moon River | 无响应失败小熊 | count 1→2、last→2026-10-02、tier rare→occasional（artist Audrey Hepburn / 英文 不变） | raw_data +1（date=2026-10-02, audience=无响应失败小熊） | 追加 2026/10/2 |

- 流水线：`process_submission.py` 编排（add_songs + update_request_stats 幂等 + ensure_complete + 离线歌切匹配 + 重建）
- 歌切匹配：当日 clip 尚未生成，按规则只取「严格早于提交日」的缓存，本次无更早缓存 → 跳过；直播归档后补匹配请在本地运行 `scripts/match_clips.py --save-clips data/clips/clips_$(date +%F).json`

**数据清理：合并 `sui_song_list_complete.json` 12 处重复歌名条目（修复热力图丢失日期）**

- 发现 12 个歌名在 complete 中出现两次（历史残留）：Melody / 告白 / Baby / 鳥の詩 / 可愛くてごめん / Yellow / 喜欢你 / 爱你 / 好き！雪！本気マジック / 同一首歌 / 失恋无罪 / Don't Look Back In Anger
- 根因：`datalayer` 按 `song_name` 覆盖取值，重复时只取最后一个副本，导致热力图丢失其余副本的日期
- 合并策略：保留首个条目，date_list 取所有副本日期并集（去重、按时间升序），删除副本。条目 1,248 → 1,236，零信息损失
- 修复后恢复完整热力图的 5 首（此前丢失主条目日期）：可愛くてごめん（2023/1/15 + 2025/3/30）、喜欢你（补回 2023/4/3,2023/4/17,2023/12/25,2024/1/6）、好き！雪！本気マジック（补回 2023/8/19,2025/12/24）、同一首歌（补回 2024/6/1）、失恋无罪（补回 2024/5/28）；其余 7 首合并后无变化（副本为子集）

- README 统计实算刷新：演唱 3,408→3,410、常唱(5+次) 241→242、仅唱一次 489→488、点歌 873→875 条 / 512→513 首（偶尔 437、B站匹配 914/2,653、有逐日记录 1,155 不变）
- `docs/index.html`：重建（歌名 / 计数 / 热力图随数据同步）

## 2026-10-06 / 2026-10-07

**点歌录入（3 首含点歌人）+ 自决演唱（1 首）**

| 歌曲 | 日期 | 点歌人 | song_data 变更 | request_stats | complete 热力图 |
|------|------|------|------|------|------|
| 小夜子 | 2026-10-06 | Akananae | count 7→8、last→2026-10-06、tier frequent（不变） | raw_data +1（date=2026-10-06, audience=Akananae） | 追加 2026/10/6 |
| 连名带姓 | 2026-10-06 | 不愉快でっす | count 6→7、last→2026-10-06、tier 常唱（不变） | raw_data +1（date=2026-10-06, audience=不愉快でっす） | 追加 2026/10/6 |
| 爱情讯息 | 2026-10-07 | 仙布着急唱灭歌 | count 3→4、last→2026-10-07、tier occasional（不变） | raw_data +1（date=2026-10-07, audience=仙布着急唱灭歌） | 追加 2026/10/7 |
| 反方向的钟 | 2026-10-07 | —（无点歌人，自决演唱） | count 11→12、last→2026-10-07、tier 常唱（不变） | **不进 raw_data** | 追加 2026/10/7 |

- 流水线：`process_submission.py` 编排（add_songs + update_request_stats 幂等 + ensure_complete + 离线歌切匹配 + 重建）
- 自决演唱判定：`反方向的钟` 提交行无第三列点歌人 → 仅 song_data + complete 热力图，raw_data 不追加（与 2026-09-20「君が生まれた日」同规则）
- 歌切匹配：提交日（10-06/10-07）clip 尚未生成，按规则只取「严格早于提交日」的缓存，本次无更早缓存 → 跳过；直播归档后补匹配请在本地运行 `scripts/match_clips.py --save-clips data/clips/clips_$(date +%F).json`
- README 统计实算刷新：演唱 3,410→3,414、点歌 875→878 条（常唱 242 / 偶尔 437 / 仅唱一次 488、B站匹配 914/2,653、有逐日记录 1,155、点歌观众 88、被点歌曲 513 不变）
- `docs/index.html`：重建（歌名 / 计数 / 热力图随数据同步）

## 2026-10-08

**点歌录入（2 首，含点歌人）**

| 歌曲 | 点歌人 | song_data 变更 | request_stats | complete 热力图 |
|------|------|------|------|------|
| 晚婚 | L1f3n0w0v3R710w_ | count 8→9、last→2026-10-08、tier 常唱（不变） | raw_data +1（date=2026-10-08, audience=L1f3n0w0v3R710w_） | 追加 2026/10/8 |
| 昨日青空 | 岁己家出卖世界蛇 | count 7→8、last→2026-10-08、tier 常唱（不变） | raw_data +1（date=2026-10-08, audience=岁己家出卖世界蛇） | 追加 2026/10/8 |

- 流水线：`process_submission.py` 编排（add_songs + update_request_stats 幂等 + ensure_complete + 离线歌切匹配 + 重建）
- 歌切匹配：提交日（10-08）clip 尚未生成，按规则只取「严格早于提交日」的缓存，本次无更早缓存 → 跳过；直播归档后补匹配请在本地运行 `scripts/match_clips.py --save-clips data/clips/clips_$(date +%F).json`
- README 统计实算刷新：演唱 3,414→3,416、点歌 878→880 条（常唱 242 / 偶尔 437 / 仅唱一次 488、B站匹配 914/2,653、有逐日记录 1,155→1,157、点歌观众 88、被点歌曲 513 不变）
- `docs/index.html`：重建（歌名 / 计数 / 热力图随数据同步）

## 2026-10-19

**自决演唱录入（1 首，新歌，无点歌人）**

| 歌曲 | 原唱 | 语言 | 日期 | song_data 变更 | request_stats | complete 热力图 |
|------|------|------|------|------|------|------|
| 雪の轍 | 駿太 (Shunta) | 日语 | 2026-10-19 | 新增条目（count=1、first/last=2026-10-19、tier=rare） | **不进 raw_data**（无点歌人，自决演唱） | 新增条目（index=1236, date_list=2026/10/19, language=日语, song_count=1） |

- 原唱/语言核实：联网确认《雪の轍》(Yuki no Wadachi) 原唱为 **駿太 (Shunta)**（CLOCK MUSIC 专辑），5sing 上茶太为翻唱版本；人类歌手非 VOCALOID 曲，语言日语
- 模糊匹配：曲库无《雪の轍》相近候选，确认为新歌，按规矩联网核实后录入（不擅建重复）
- 自决演唱判定：提交行仅「日期\t歌名」无第三列点歌人 → 仅 song_data + complete 热力图，raw_data 不追加（与 2026-09-20「君が生まれた日」同规则）
- 歌切匹配：提交日（10-19）clip 尚未生成，按规则只取「严格早于提交日」的缓存，本次无更早缓存 → 跳过；直播归档后补匹配请本地运行 `scripts/match_clips.py --save-clips data/clips/clips_$(date +%F).json`
- README 统计实算刷新：歌曲 1,165→1,166、演唱 3,412→3,413、仅唱一次 487→488、有逐日记录 1,156→1,157、B站歌切片段 2,653→2,676（实算补齐）、点歌 883/88/515、B站匹配 916 不变
- `docs/index.html`：重建（歌名 / 计数 / 热力图随数据同步）

涉及提交：c4964c6（数据+重建）、本提交（README+本日志）

## 2026-10-19（补录）

**自决演唱补录（Virtual to LIVE，已存在歌曲）**

| 歌曲 | 原唱 | 语言 | 本次日期 | song_data 变更 | request_stats | complete 热力图 |
|------|------|------|------|------|------|------|
| Virtual to LIVE | にじさんじ | 日语（complete 标英文，沿用不改） | 2026-10-19 | count 4→5、last 2025-12-03→2026-10-19、tier 升入 常唱(5+) | **不进 raw_data**（无点歌人，自决演唱） | date_list 追加 2026/10/19（2022/9/9，2023/1/29，2023/4/15，2024/4/13 → +2026/10/19），song_count 对齐为 5 |
| 雪の轍 | 駿太 | 日语 | 2026-10-19 | **无变更**（上一轮已录入该日，count=1） | 不进 raw_data | 无变更 |

- 模糊匹配：两首均已在曲库。《雪の轍》为上一轮（2026-10-19）刚录入，同日期重复列出 → 判定为重复确认，不重复计数；《Virtual to LIVE》已存在（last 2025-12-03），本次 2026-10-19 为新的一场 → 正常补录
- 自决演唱判定：提交行仅「日期\t歌名」无第三列点歌人 → 仅 song_data + complete 热力图，raw_data 不追加
- 原唱/语言沿用曲库既有值，未对《Virtual to LIVE》既有 にじさんじ/日语（与其 complete 的英文标注不一致为历史残留，本次不改动元数据）
- README 统计实算刷新：演唱 3,413→3,414、常唱 241→242、偶尔 437→436（歌曲 1,166、仅一次 488、有逐日记录 1,157、点歌 883/88/515、B站匹配 916 不变）
- `docs/index.html`：重建（计数 / 热力图随数据同步）

涉及提交：cf1ee44（数据+重建）、本提交（README+本日志）

## 2026-10-20 / 2026-10-23（点歌录入）

**两首均为库内歌曲，带第三列点歌人 → 点歌（非自决），同时进 song_data + request_stats.raw_data**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|
| 我不难过 | 孙燕姿 | 中文 | 2026-10-20 | 便宜嗓子就嗯造 | count 1→2、last 2026-07-30→2026-10-20、tier 升 偶尔(2+)；first 仍 2026-07-30 | **补建缺失条目**（index 1237，date_list=2026/7/30，2026/10/20，song_count=2，language 中文，artist 孙燕姿）—— 该曲此前无 complete 记录 | 追加 {2026-10-20, 便宜嗓子就嗯造, 我不难过}（幂等） | 补 2026-10-20 并排序 |
| 風を食む | ヨルシカ | 日语 | 2026-10-23 | Vaserkia | count 1→2、last 2026-02-26→2026-10-23、tier 升 偶尔(2+)；tags 保留 | date_list 2026/2/26 → 2026/2/26，2026/10/23，song_count 2 | 追加 {2026-10-23, Vaserkia, 風を食む}（首次点歌，幂等） | 补 2026-10-23 并排序 |

- 模糊匹配：两首均已在曲库（我不难过=孙燕姿/中文；風を食む=ヨルシカ/日语，tags 摇滚/流行/ヨルシカ），无新歌、无重复候选
- 点歌判定：提交行含第三列点歌人 ID → 进 `request_stats.raw_data`（与无第三列的自决演唱区分，规则见 2026-09-19 固化流程）
- 数据一致性修复：发现《我不难过》历史缺 complete 条目，本次补建并填全两次演唱日期（2026-07-30 + 2026-10-20，song_count=2），使「有逐日记录的歌曲」口径真实（+1）
- 《風を食む》song_data 旧 tier 值为历史残留「稀有」，本次随 count 重算规范为「occasional」
- README 统计实算刷新：演唱 3,414→3,416、偶尔 436→438、仅唱一次 488→486、有逐日记录 1,157→1,158、点歌 883→885 条 / 88→89 位 / 515→516 首（歌曲 1,166 / 常唱 242 / B站匹配 916 / 歌切 2,676 不变）
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）

涉及提交：b951041（数据+重建）、本提交（README+本日志）

## 2026-10-25（自决演唱 · 3 首新歌）

**提交行仅「日期 + 歌名」无第三列点歌人 → 自决演唱，只进 song_data + complete，不进 request_stats**

| 歌曲 | 原唱 | 语言 | 日期 | song_data 变更 | complete 变更 | request_stats |
|------|------|------|------|------|------|------|
| 我爱你 | 卢广仲 | 中文（song_data）/ 华语（complete） | 2026-10-25 | 新增条目（count=1、first/last=2026-10-25、tier=rare） | 新增 index=1238（date_list=2026/10/25，language=华语，song_count=1） | 不进 raw_data；live_dates 不加（自决） |
| 绝对占有，相对自由 | 陈粒 | 中文 / 华语 | 2026-10-25 | 新增条目（count=1、first/last=2026-10-25、tier=rare） | 新增 index=1239（date_list=2026/10/25，language=华语，song_count=1） | 不进 raw_data；live_dates 不加 |
| 那个女孩 | 张泽熙 | 中文 / 华语 | 2026-10-25 | 新增条目（count=1、first/last=2026-10-25、tier=rare） | 新增 index=1240（date_list=2026/10/25，language=华语，song_count=1） | 不进 raw_data；live_dates 不加 |

- 模糊匹配：三首均不在曲库（无相近候选）→ 确认为新歌
- 原唱/语言联网核实（各 1 次搜索）：
  - 《我爱你》原唱 **卢广仲**（台湾独立音乐人，2008 专辑《100种生活》）
  - 《绝对占有，相对自由》原唱 **陈粒**（2014/2015 专辑《如也》，标题含全角逗号「，」）
  - 《那个女孩》原唱 **张泽熙**（2018 同名专辑）
  - 三首均为华语/中文，人类歌手非 VOCALOID 曲
- 语言字段约定：song_data.lang 用「中文」（该文件主流 705 条），complete.language 用「华语」（该文件主流 633 条），各自对齐库内主口径
- 自决演唱判定：无第三列点歌人 → 不进 request_stats（raw_data 与 live_dates 均不动），与 2026-09-20「君が生まれた日」同规则
- README 统计实算刷新：歌曲 1,166→1,169、演唱 3,416→3,419、仅唱一次 486→489、有逐日记录 1,158→1,161（点歌 885/89/516、常唱 242、偶尔 438、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建

涉及提交：0181e5d（数据+重建）、本提交（README+本日志）

## 2026-10-27（点歌录入）

**提交行含第三列点歌人 → 点歌（非自决），同时进 song_data + request_stats.raw_data + complete + live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|
| Innocence | Avril Lavigne（艾薇儿·拉维尼） | 英文（song_data）/ 英语（complete） | 2026-10-27 | 无响应失败小熊 | 新增条目（count=1、first/last=2026-10-27、tier=rare） | 新增 index=1241（date_list=2026/10/27，language=英语，song_count=1） | 追加 {2026-10-27, 无响应失败小熊, Innocence}（幂等） | 补 2026-10-27 并排序 |

- 模糊匹配：曲库无《Innocence》相近候选 → 确认为新歌
- 原唱/语言联网核实（1 次搜索）：同名歌曲有 Avril Lavigne(2007) / Björk(2007) / Kirsty MacColl(1989) 等多首；歌单场景下最常见为 **Avril Lavigne** 版本（百度百科确认：歌曲原唱 艾薇儿·拉维尼，语言 英语，专辑《The Best Damn Thing》）。已按此录入；若实际为 Björk 或其他版本，请告知修正 artist
- 语言字段约定：song_data.lang 用「英文」（该文件主流 70 条），complete.language 用「英语」（该文件主流写法），各自对齐库内主口径
- 点歌判定：提交行含第三列点歌人 ID → 进 `request_stats.raw_data`（与无第三列的自决演唱区分）
- 观众数不变（89 位）：点歌人「无响应失败小熊」此前已在 audience 列表中
- README 统计实算刷新：歌曲 1,169→1,170、演唱 3,419→3,420、仅唱一次 489→490、有逐日记录 1,161→1,162、点歌 885→886 条 / 89 位 / 516→517 首（常唱 242、偶尔 438、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建
- 注：`request_stats` 主源为 sister 仓库 sui-song-stats（import_request_stats.py 整体覆盖），本地追加记录若该仓库未同步录入，重导入时可能被冲掉

涉及提交：ba93396（数据+重建）、本提交（README+本日志）

## 2026-10-31 / 2026-11-01（点歌录入 · 3 首，均库内已有）

**三行均含第三列点歌人 → 点歌（非自决），同时进 song_data + request_stats.raw_data + complete + live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|
| 画心 | 张靓颖 | 中文 / 华语 | 2026-10-31 | 岁己家的雨中月 | count 2→3、last 2025-10-31→2026-10-31、tier 保持 偶尔(occasional) | date_list 2023/5/6，2025/10/31 → +2026/10/31，song_count 2→3 | 追加 {2026-10-31, 岁己家的雨中月, 画心}（幂等） | 补 2026-10-31 并排序 |
| 小丑的品格 | 泠鸢yousa | 中文 / 华语 | 2026-11-01 | 仙布着急唱灭歌 | count 4→5、last 2026-07-14→2026-11-01、tier 升入 常唱(frequent, 5+) | date_list 2023/4/5，2024/6/12，2026/4/26，2026/7/14 → +2026/11/1，song_count 修正 3→5（原值漏算 1 个历史日期，本次对齐真实日期数） | 追加 {2026-11-01, 仙布着急唱灭歌, 小丑的品格}（幂等） | 补 2026-11-01 并排序 |
| 带我走 | 杨丞琳 | 中文 / 华语 | 2026-11-01 | 阿一古a1g | count 1→2、last 2023-05-31→2026-11-01、tier 升 偶尔(occasional) | date_list 2023/5/31 → +2026/11/1，song_count 1→2 | 追加 {2026-11-01, 阿一古a1g, 带我走}（幂等） | 补 2026-11-01 并排序 |

- 模糊匹配：三首都已在曲库（画心=张靓颖/中文；小丑的品格=泠鸢yousa/中文；带我走=杨丞琳/中文），无新歌、无重复候选
- 点歌判定：提交行含第三列点歌人 ID → 进 `request_stats.raw_data`（与无第三列的自决演唱区分）
- 数据一致性修复：《小丑的品格》complete.song_count 此前写 3，但其 date_list 实际有 4 个日期（与 song_data.count=4 一致），本次补录后一并修正为 5（=真实日期数）
- 观众数不变（89 位）：三位点歌人均已在 audience 列表中（非新观众）
- README 统计实算刷新：演唱 3,420→3,423、常唱 242→243、仅唱一次 490→489、点歌 886→889 条 / 89 位 / 517→518 首（歌曲 1,170、偶尔 438、有逐日 1,162、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）

涉及提交：0f98552（数据+重建）、本提交（README+本日志）

## 2026-11-03（数据修正 · 区间起始错误）

**问题**：网站「收录时间跨度」显示 `2022.02 — 2026.11`，与岁己 2022-09 出道事实不符（2 月系数据录入错误）。

**根因定位**：全库最早日期来自歌曲 **カタオモイ**（片思い / Aimer / 日语），其 `song_data.first` 与 `complete.date_list` 含一个误录的 `2022-02-06`。证据链：
- `song_bilibili_map` 中カタオモイ 有两条歌切：`BV1U84y1B7tK`（外部歌切，真实日期 **2022-10-12**，与库内 last 吻合）；`BV1Mv4y1B7tK`「**2.6**直播歌切」真实日期 **2023-02-07**
- 当初录入者把歌切标题里的「2.6」误读成「2022年2月6日」写进了库 → `2022-02-06` 是凭空的错误日期，且早于出道月
- 全库次早日期为 `2022-09-04`（多首），与出道时间一致，印证 9 月才是真实起点

**修复（幂等，带断言）**：
- `song_data` カタオモイ：`first` 2022-02-06 → **2022-10-12**、`last` 2022-10-12 → **2023-02-07**（两段真实演出：2022-10-12 外部歌切 + 2023-02-07「2.6直播歌切」）、count 保持 2、tier 保持 偶尔(occasional)
- `complete` カタオモイ：`date_list` 2022/10/12，2022/2/6 → **2022/10/12，2023/2/7**、song_count 保持 2
- 站点区间由构建期 `stats.first/last` 实时计算 → 重建后 `first=2022-09-04`、`last=2026-11-01`，前端渲染为 `2022.09 — 2026.11` ✓
- README 第 139 行写死旧值 `2022.02 — 2026.10` → 更正为 `2022.09 — 2026.11`（顺带纠正此前漏刷的 2026.10）

**未改动**：演唱总次数 / tier 分布 / 点歌等统计不受影响（仅修正一条日期，count 不变）。

> 注：2023-02-07 取自歌切 clip 的实际发布日期；歌切标题「2.6直播歌切」若意指直播当日为 2 月 6 日，则该场真实日期应为 2023-02-06，与 2023-02-07 仅差一天、不影响区间。若需精确到日，请告知。

涉及提交：567ddb3（数据+重建）、本提交（README+本日志）

## 2026-11-03（点歌录入）

**提交行含第三列点歌人 → 点歌（非自决），同时进 song_data + request_stats.raw_data + complete + live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|
| Love Story | Taylor Swift | 英文 / 英语 | 2026-11-03 | L1f3n0w0v3R710w_ | count 3→4、last 2026-08-23→2026-11-03、tier 保持 偶尔(occasional) | date_list 2022/9/6，2025/12/8，2026/8/23 → +2026/11/3；**song_count 历史 bug 修正 2→4**（该字段旧值漏算日期，本次对齐真实日期数=count） | 追加 {2026-11-03, L1f3n0w0v3R710w_, Love Story}（幂等，该点歌人此前在 2026-08-23 点过同一首不同日期，本次为新场次） | 补 2026-11-03 并排序 |

- 模糊匹配：歌曲已在曲库（Love Story = Taylor Swift / 英文），无需新歌核实，沿用既有原唱/语言
- 点歌判定：提交行含第三列点歌人 ID → 进 `request_stats.raw_data`（与无第三列的自决演唱区分）
- 数据一致性修复：complete.song_count 此前写 2，但 date_list 实际有 3 个日期（与 song_data.count=3 一致），是历史漏算；本次补录后一并修正为 4（=真实日期数）
- 观众数不变（89 位）：点歌人 L1f3n0w0v3R710w_ 此前已在 audience 列表中（非新观众）
- README 统计实算刷新：演唱 3,423→3,424、点歌 889→890 条（歌曲 1,170、常唱 243、偶尔 438、仅一次 489、有逐日 1,162、89 位观众、518 首被点、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）

涉及提交：99654e6（数据+重建）、本提交（README+本日志）

## 2026-11-06 / 2026-11-09（点歌+自决录入 · 5 首，均库内已有）

**首行日期 + 歌名 + 第三列点歌人 ID → 点歌（进 raw_data）；首行日期 + 歌名（无第三列）→ 自决演唱（不进 raw_data，日期仍进 live_dates）**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 天ノ弱 | 164/GUMI | 日语 | 2026-11-06 | 人活着是为了02 | 点歌 | count 3→4、last 2026-05-21→2026-11-06、tier 保持 偶尔(occasional) | date_list +2026/11/6，song_count 3→4 | 追加 {2026-11-06, 人活着是为了02, 天ノ弱}（幂等） | 补 2026-11-06 并排序 |
| 干物女 | 封茗囧菌 | 中文 / 华语 | 2026-11-06 | 无响应失败小熊 | 点歌 | count 1→2、last 2026-02-10→2026-11-06、tier 升 偶尔(occasional) | date_list +2026/11/6，song_count 1→2 | 追加 {2026-11-06, 无响应失败小熊, 干物女}（幂等） | 补 2026-11-06 并排序 |
| 发如雪 | 周杰伦 | 中文 / 华语 | 2026-11-09 | — | 自决 | count 7→8、last 2024-05-13→2026-11-09、tier 保持 常唱(frequent) | date_list +2026/11/9，song_count 7→8 | 不进 raw_data | 补 2026-11-09 并排序 |
| 坏女孩 | 徐良 | 中文 / 华语 | 2026-11-09 | Akananae | 点歌 | count 2→3、last 2025-01-27→2026-11-09、tier 保持 偶尔(occasional) | date_list +2026/11/9，song_count 2→3 | 追加 {2026-11-09, Akananae, 坏女孩}（幂等） | 补 2026-11-09 并排序 |
| 多余的解释 | 许嵩 | 中文 / 华语 | 2026-11-09 | — | 自决 | count 4→5、last 2024-12-27→2026-11-09、tier 升 常唱(frequent, 5+) | date_list +2026/11/9，song_count 4→5 | 不进 raw_data | 补 2026-11-09 并排序 |

- 模糊匹配：五首均已在曲库精确命中（天ノ弱=164/GUMI/日语；干物女=封茗囧菌/中文；发如雪=周杰伦/中文；坏女孩=徐良/中文；多余的解释=许嵩/中文），无新歌、无重复候选
- 点歌判定：含第三列点歌人 ID 的三首（天ノ弱/干物女/坏女孩）进 `request_stats.raw_data`；无第三列的两首（发如雪/多余的解释）为自决演唱，不进 raw_data，但演出日进 live_dates
- 观众数不变（89 位）：三位点歌人均已在 audience 列表中（非新观众）
- README 统计实算刷新：演唱 3,424→3,429、常唱 243→244、仅一次 489→488、点歌 890→893 条 / 89 位 / 518→519 首（歌曲 1,170、偶尔 438、有逐日 1,162、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）；收录区间 last 延伸至 2026-11-09

涉及提交：0b58f61（数据+重建）、本提交（README+本日志）


## 2026-11-10（歌名修复）

**歌名更正：《超人》→《超人不会飞》（周杰伦，原唱一致）**

- 模糊匹配：全库仅一首《超人》（artist=周杰伦、lang=中文、count=1、first/last=2023-04-29、tier=稀有），为 2023-04-29 自决演唱（无点歌记录）；《超人不会飞》此前在曲库不存在 → 判定为单条更名、非重复合并（artist 已是周杰伦 = 《超人不会飞》原唱，无需联网核实）
- `song_data.json`：《超人》→《超人不会飞》（artist/语言/日期/次数/tier 全不变）
- `sui_song_list_complete.json`：同名热力图条目 song_name 同步更名（华语 / song_count 1 / date_list 2023/4/29 不变）
- `song_bilibili_map.json`：`matches` 键无"超人"（该曲当时未匹配到歌切，歌切显示不受影响）；`unmatched` 为匹配脚本自动重建清单，未手动改动
- `docs/index.html`：重建（歌名随数据注入，裸"超人"字符串已清零）
- 统计口径：歌曲总数 / 演唱次数 / tier 分布 / 点歌 / 匹配率等全部不变（仅歌名文本更正，无新增/删除条目）

涉及提交：0e99844（数据+重建）、本提交（本日志）


## 2026-11-10（点歌+自决录入 · 3 首）

**首行日期 + 歌名 + 第三列点歌人 ID → 点歌（进 raw_data）；首行日期 + 歌名（无第三列）→ 自决演唱（不进 raw_data，日期仍进 live_dates）**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 那天下雨了 | 周杰伦 | 中文 / 华语 | 2026-11-10 | Akananae | 点歌（新歌） | 新增条目 count=1、tier=稀有(rare)、first/last=2026-11-10、artist=周杰伦（联网核实：2026-03-25 专辑《太阳之子》原唱周杰伦、普通话） | 新增条目（index 1242、华语、artist 周杰伦、date_list 2026/11/10、song_count 1） | 追加 {2026-11-10, Akananae, 那天下雨了}（幂等） | 补 2026-11-10 并排序 |
| 一样的月光 | 徐佳莹 | 中文 / 华语 | 2026-11-10 | — | 自决 | count 6→7、last 2025-06-09→2026-11-10、tier 保持 常唱(frequent) | date_list +2026/11/10，song_count 6→7 | 不进 raw_data | 补 2026-11-10 并排序 |
| 下个，路口，见 | 李宇春 | 中文 / 华语 | 2026-11-10 | — | 自决 | count 2→3、last 2026-01-23→2026-11-10、tier 保持 偶尔(occasional) | date_list +2026/11/10，song_count 2→3 | 不进 raw_data | 补 2026-11-10 并排序 |

- 模糊匹配：提交歌名含中文逗号，全库精确命中《一样的月光》《下个，路口，见》（含逗号写法一致），无重复候选；《那天下雨了》库中无同名/近似变体（仅有《下雨天》《听见下雨的声音》，非同一首）→ 判定为全新歌曲，按规矩联网核实原唱/语言后再入库
- 点歌判定：含第三列点歌人 ID 的《那天下雨了》进 `request_stats.raw_data`；无第三列的两首为自决演唱，不进 raw_data，但演出日进 live_dates
- 观众数不变（89 位）：点歌人 Akananae 已在 audience 列表中（2026-11-09 坏女孩点歌时计入，非新观众）
- README 统计实算刷新：歌曲 1,170→1,171、演唱 3,429→3,432、仅一次 488→489、点歌 893→894 条 / 89 位 / 519→520 首（常唱 244、偶尔 438、有逐日 1,162、B站匹配 916、歌切 2,676 不变）
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）；收录区间 last 延伸至 2026-11-10
- `request_stats.live_dates` 数据清洗：剔除 2026-11-06/09 录入时误写入的 5 个歌名（发如雪 / 坏女孩 / 多余的解释 / 天ノ弱 / 干物女），演出天数 513→508（构建期 `liveDays` 计数随之修正；该数组此前被 song 名污染，前端未消费 `liveDates` 仅消费计数，故无渲染副作用）

涉及提交：7564d6c（数据+重建）、本提交（README+本日志）

## 2026-11-10（全库审计修正 · 67 首 + 歌切追平）

**背景**：全量联网审计（1170 首逐首「歌名+歌手」检索）发现 72 首疑点 / 76 处。本次修复其中 67 首；5 首因无法确定正确值暂留人工决定（见文末）。涉及 ChiliChill 的三首按指示**一律标「ChiliChill演唱」**。

### 一、artist 修正（52 首：翻唱误标原唱 / 拼写错 / 张冠李戴）

| 歌名 | 原值 | 新值 |
|------|------|------|
| 恶作剧 | 林依晨 | 王蓝茵 |
| 366日 | 清水翔太 | HY（仲宗根泉） |
| 夕立のりぼん | mayuみきとP | みきとP feat. MAYU |
| 龙卷风 | 邓紫棋 | 周杰伦 |
| 你啊你啊 | 魏若萱 | 魏如萱 |
| 眼镜的葬礼 | 小旭音乐 | **ChiliChill演唱** |
| 离人 | 林志炫 | 张学友 |
| 一番の宝物 | YUI | LiSA |
| 你比从前快乐 | 周杰伦 | 吴宗宪 |
| 前前前世（Slow ver.） | 泠鸢yousa | RADWIMPS |
| 同一首歌 | 北京市少年宫合唱团 | 刘畅 |
| 同桌的你 | 胡夏 | 老狼 |
| 喜欢你 | 邓紫棋 | Beyond（黄家驹） |
| 地狱先生 | 小缘 | 相対性理論 |
| 大东北我的家乡 | 二手玫瑰 | 何玉 |
| 女儿情 | 李玲玉 | 吴静 |
| 屋顶 | 周杰伦 | 吴宗宪、温岚 |
| 干物女 | 封茗囧菌 | 洛天依、乐正绫 |
| 宝贝宝贝 | 宋梓欣 | 李昕融 |
| rain stops, good-bye | The Script | におP（nio-P）/初音ミク |
| キセキ～未来へ～ | HoneyWorks | whiteeeen |
| アイディスマイル | tuki. | 25時、ナイトコードで。（初音ミク） |
| センチメンタルな愛慕心 | ハチ（米津玄師）/初音ミク | GUMI |
| 夏霞 | aiko | Atarayo（あたらよ） |
| 小手拉大手 | 梁静茹 | 辻亚弥乃 |
| 南屏晚钟 | 徐小凤 | 崔萍 |
| 丑马 | ChiliChill | **ChiliChill演唱** |
| 心墙 | 林俊杰 | 郭静 |
| 暗涌 | 杨丞琳 | 王菲 |
| Pink Flavor | ChiliChill | **ChiliChill演唱** |
| 可愛くなりたい | 雨宮天 | 鎖那（sana） |
| 给远在天边的你 | 中島愛 | Belle（中村佳穂） |
| 绮凝盏 | 双笙 | 海伊 |
| 群青日和 | 椎名林檎 | 东京事变 |
| 老娘驾到 | 阿肆 | 小黄飞 |
| 蒼い鳥 | 金井麻美 | 今井麻美 |
| 蓝精灵 | 宝宝巴士 | 朱明瑛 |
| 藍二乗 | aiko | ヨルシカ（n-buna） |
| 行かないで | 中森明菜 | 玉置浩二 |
| 问（DJ版） | 李宗盛 | 于春洋、DJ阿布 |
| 星降る海 | Aqu3ra | 月見ヤチヨ（CV.早見沙織） |
| 雪の轍 | 駿太 | 茶太 |
| 莉莉安 | 宋东野 | 宋冬野 |
| The Loneliest Girl | Nai Br.XX | Nai Br.XX & Celeina Ann |
| 世界は恋に落ちている | CHiCO | CHiCO with HoneyWorks |
| 二時間だけのバカンス | 宇多田ヒカル | 宇多田ヒカル feat. 椎名林檎 |
| いのちの名前 | 広橋真紀子 | 木村弓 |
| 不该 | 周杰伦 | 周杰伦 & 张惠妹 |
| 听见下雨的声音 | 周杰伦 | 魏如昀 |
| 当你 | 林俊杰 | 王心凌 |
| from Y to Y | Jimmy Eat World | 初音ミク/JimmyThumb-P |
| We Don't Talk Anymore | harlie Puth/Selena Gomez | Charlie Puth/Selena Gomez |

### 二、lang 修正（16 首）

| 歌名 | 原值 | 新值 |
|------|------|------|
| Ghost of a smile | 英文 | 日语 |
| 心拍数#0822 | 中文 | 日语 |
| 懐中道标 | 中文 | 日语 |
| 深海少女 | 中文 | 日语 |
| Rainbow Girl | 英文 | 日语 |
| from Y to Y | 英文 | 日语 |
| 地狱先生 | 中文 | 日语 |
| 妄想感傷代償連盟 | 中文 | 日语 |
| 又三郎 | 中文 | 日语 |
| 夏霞 | 中文 | 日语 |
| 樱花草 | 日语 | 中文 |
| 群青日和 | 中文 | 日语 |
| 藍二乗 | 中文 | 日语 |
| ECHO | 日语 | 英文 |
| No title | 英文 | 日语 |
| Psycho | 中文 | 韩语 |

### 三、改名 + 同歌合并

- **给她一电炮 → 给他一电炮**（王莎莎，无撞名、无 B站键）
- **上海1943 合并入 上海一九四三**（周杰伦，同一首歌名字写法差异；库中本已存在「上海一九四三」，故为合并而非改名。两键同指 BV1vy411b756，删「上海1943」键；按日期去重 count=2）
- **页脚情书 合并入 页角情书**（同一首歌的重复误标：页脚情书=泠鸢yousa count2、页角书=双笙 count1，均为《页角情书》by 泠鸢yousa；按日期去重 count=2；raw_data 中 1 条「页脚情书」点歌记录改指向「页角情书」；B站键「页脚情书」改名「页角情书」以保留其 2 条片段）

### 四、《听见下雨的声音》周杰伦可搜索（新增关联歌手字段）

- 新增可搜索字段 `alt_artists`（关联歌手）：`artist` 仍显示「魏如昀」，但搜索框输入「周杰伦」亦可命中该歌
- `scripts/sitegen/datalayer.py` 透传 `alt`；`scripts/sitegen/assets/js/domain.js` 的 `querySongs` 搜索纳入 `s.alt`
- 该歌曲 `alt_artists` 设为「周杰伦」（其作曲/执导电影、并有知名翻唱）

### 五、歌切追平（联网抓取 + 解析器修复）

- **根因**：B站新歌切标题改为「"歌词引子"｜《歌名》 翻唱【日期歌切】」，旧解析器只认「【岁己SUI】歌名【日期歌切】」→ 近 3 周歌切全部漏配（《坏女孩》《发如雪》《干物女》《天ノ弱》等均 NOT_IN_DB）
- 修复 `match_clips.name_from_title`：**优先提取《》内歌名**；`TITLE_OVERRIDES` 改为**优先于前缀解析**
- 新增 3 条边界覆盖：`BV1KZnB66EQu` 雪の辙→雪の轍（简繁）、`BV1APCJBeEbe` Departures 无空格→有空格、`BV1naztBkE7V` 「我们都是骗子是「无赖」」→无赖（无日期）
- 抓取 20 页 600 条，**新增 21 条歌切**；最新片段 **2026-10-17 → 2026-11-09**（当日 11-10 片段尚未上传，属正常）
- 剩 1 条 `Clac.` 库内无此歌，正确跳过

### 六、未修（无法确定正确值，待人工决定）

- #8 悠哉日常（「のんのんびより」是动画名被当歌曲录入，需确认实际曲目）
- #11 爆刘继芬（网络梗歌，无明确原唱）
- #54 起飞了（疑为《起风了》误写，无法确认）
- #60 莹梦（未检索到双笙此曲）
- #72 Ditto（中文版）（中文翻唱者未知）

### 统计

歌曲 1171→**1169**（两次合并各 -1）、演唱 3432→**3430**（合并按日期去重各 -1）、仅一次 489→**487**、B站匹配 916→**920**、歌切 2676→**2696**、有逐日 1162→**1160**；语言 中文709→698 / 日语384→395 / 英文71→68 / 韩语7→8。

涉及提交：169b7aa（数据+脚本+重建）、本提交（README+本日志）


## 2026-11-16（点歌录入 · 2 首）

**首行日期 + 歌名 + 第三列点歌人 ID → 点歌（进 raw_data）**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 独自美丽 | 祁紫檀 | 中文 | 2026-11-16 | L1f3n0w0v3R710w_ | 点歌 | count 1→2、tier 稀有→偶尔(occasional)、last 2026-09-14→2026-11-16 | date_list +2026/11/16，song_count 1→2 | 追加 {2026-11-16, L1f3n0w0v3R710w_, 独自美丽}（幂等） | 补 2026-11-16 并排序 |
| いつも何度でも | 木村弓 | 日语 | 2026-11-16 | 仙布着急唱灭歌 | 点歌 | count 5→6、tier 保持 常唱(frequent)、last 2026-03-14→2026-11-16 | date_list +2026/11/16，song_count 5→6 | 追加 {2026-11-16, 仙布着急唱灭歌, いつも何度でも}（幂等） | 补 2026-11-16 并排序 |

- 模糊匹配：两首歌名全库**精确命中**（含日文 «いつも何度でも»），均为已存在条目、非新歌，artist/lang 沿用库内既有值，无需联网核实
- 修正 `sui_song_list_complete.json` 两首的 `song_count`（process_submission 只更新 date_list 未同步 song_count，全库共有 153 条该字段为历史遗留不一致；本次仅把动到的两首修正为与 date_list 条数一致）
- 点歌人均为老观众（audience 总数 89 不变）；点歌歌曲 +1（独自美丽首次进 raw_data）：raw_data 894→896 条 / 89 位 / 520→521 首
- README 统计实算刷新：演唱 3430→3432、偶尔 438→439、仅一次 487→486、点歌 894→896 条·521 首；歌曲 1169、常唱 244、有逐日 1160、B站匹配 920·2696 片段均不变；last 延伸至 2026-11-16
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 注：本次 live_dates 未混入歌名（上次 11-06/09 的污染已清洗，现仅含纯日期）

涉及提交：9bde1b9（数据+重建）、本提交（README+本日志）


## 2026-11-18（自决录入 · 3 首）

**首行日期 + 歌名（无第三列点歌人 ID）→ 自决演唱（不进 raw_data，日期仍进 live_dates）**

| 歌曲 | 原唱 | 语言 | 场次日期 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|
| 走马 | 陈粒 | 中文 / 华语 | 2026-11-18 | 自决 | count 4→5、tier 偶尔→常唱(frequent)、last 2026-04-30→2026-11-18 | date_list +2026/11/18，song_count 4→5 | 不进 | 补 2026-11-18 并排序 |
| 双人船 | ChiliChill | 中文 / 华语 | 2026-11-18 | 自决 | count 13→14、tier 保持 常唱(frequent)、last 2026-05-25→2026-11-18 | date_list +2026/11/18，song_count 13→14 | 不进 | 补 2026-11-18 并排序 |
| 与你有关 | 泠鸢yousa | 中文 / 华语 | 2026-11-18 | 自决 | count 7→8、tier 保持 常唱(frequent)、last 2024-12-31→2026-11-18 | date_list +2026/11/18，song_count 7→8 | 不进 | 补 2026-11-18 并排序 |

- 模糊匹配：三首歌名全库**精确命中**（走马/陈粒、双人船/ChiliChill、与你有关/泠鸢yousa），均为已存在条目、非新歌，artist/lang 沿用库内既有值，无需联网核实
- 自决演唱：三首均无第三列点歌人 ID，不进 raw_data，但演出日进 live_dates（raw_data 保持 896 条 / 89 位 / 521 首不变）
- 修正 `sui_song_list_complete.json` 三首的 `song_count`（process_submission 只更新 date_list 未同步 song_count，全库 153 条该字段为历史遗留不一致；本次仅把动到的三首修正为与 date_list 条数一致）
- README 统计实算刷新：演唱 3432→3435、常唱 244→245（走马升级）、偶尔 439→438；歌曲 1169、仅一次 486、点歌 896·89·521、有逐日 1160、B站 920·2696 片段均不变；last 延伸至 2026-11-18
- `docs/index.html`：重建（计数 / 热力图随数据同步）
- 注：本次 live_dates 未混入歌名，仅含纯日期

涉及提交：f383aa2（数据+重建）、本提交（README+本日志）


## 2026-11-19（点歌录入 · 4 首）

**首行日期 + 歌名 + 第三列点歌人 ID → 点歌（进 raw_data）**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| シリョクケンサ | 40mP/GUMI | 日语 | 2026-11-19 | Vaserkia | 点歌 | count 5→6、tier 保持 常唱(frequent)、last 2026-07-11→2026-11-19 | date_list +2026/11/19，song_count 7→6（原历史不一致，按 date_list 条数校正） | 追加 {2026-11-19, Vaserkia, シリョクケンサ}（幂等） | 补 2026-11-19 并排序 |
| 给我一个理由忘记 | A-Lin | 中文 / 华语 | 2026-11-19 | 岁己家的雨中月 | 点歌 | count 1→2、tier 稀有→偶尔(occasional)、last 2025-10-10→2026-11-19 | date_list +2026/11/19，song_count 1→2 | 追加 {2026-11-19, 岁己家的雨中月, 给我一个理由忘记}（幂等） | 补 2026-11-19 并排序 |
| 蒲公英的约定 | 周杰伦 | 中文 / 华语 | 2026-11-19 | 不愉快でっす | 点歌 | count 2→3、tier 偶尔(occasional)、last 2026-04-20→2026-11-19 | date_list +2026/11/19，song_count 2→3 | 追加 {2026-11-19, 不愉快でっす, 蒲公英的约定}（幂等） | 补 2026-11-19 并排序 |
| 唯一 | 告五人 | 中文 / 华语 | 2026-11-19 | 仿生人偶尔也会打错字 | 点歌 | count 5→6、tier 常唱(frequent)、last 2023-08-22→2026-11-19 | date_list +2026/11/19，song_count 5→6 | 追加 {2026-11-19, 仿生人偶尔也会打错字, 唯一}（幂等） | 补 2026-11-19 并排序 |

- 模糊匹配：四首歌名全库**精确命中**（含日文 «シリョクケンサ»），均为已存在条目、非新歌，artist/lang 沿用库内既有值，无需联网核实
- 新观众 +1：「仿生人偶尔也会打错字」首次点歌（其余三位为老观众）；点歌歌曲 +2（シリョクケンサ 已在 raw_data，唯一/给我一个理由忘记/蒲公英的约定中给我一个理由忘记已在，新增 唯一、蒲公英的约定）
- 修正 `sui_song_list_complete.json` 四首的 `song_count`（process_submission 只更新 date_list 未同步 song_count，全库 153 条该字段为历史遗留不一致；本次把动到的四首校正为与 date_list 条数一致。注：シリョクケンサ 原 song_count 7 但 date_list 仅 5 条，校正后为 6）
- README 统计实算刷新：演唱 3435→3439、偶尔 438→439、仅一次 486→485、点歌 896→900 条 / 89→90 位 / 521→523 首；歌曲 1169、常唱 245、有逐日 1160、B站 920·2696 片段均不变；last 延伸至 2026-11-19
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 注：本次 live_dates 未混入歌名，仅含纯日期

涉及提交：ba4f9f1（数据+重建）、本提交（README+本日志）


## 2026-11-21 / 11-22 / 11-24（点歌 7 首 + 自决 1 首 · 新歌 1 首）

**3 列（日期+歌名+点歌人）= 点歌进 raw_data；2 列（日期+歌名）= 自决，不进 raw_data，日期仍进 live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 当你 | 王心凌 | 中文 / 华语 | 2026-11-21 | 岁己家的陈醋 | 点歌 | count 6→7、tier 常唱保持、last 2025-10-23→2026-11-21 | date_list +2026/11/21，song_count 6→7 | 追加 {2026-11-21, 岁己家的陈醋, 当你} | 补 2026-11-21 并排序 |
| 如果有来生 | 谭维维 | 中文 / 华语 | 2026-11-21 | Akananae | 点歌 | count 7→8、tier 常唱保持、last→2026-11-21 | date_list +2026/11/21，song_count 6→8（按 date_list 条数校正） | 追加 {2026-11-21, Akananae, 如果有来生} | 补 2026-11-21 并排序 |
| 小跳蛙 | 青蛙乐队 | 中文 / 华语 | 2026-11-22 | 人活着是为了02 | 点歌 | count 2→3、tier 偶尔保持、last→2026-11-22 | date_list +2026/11/22，song_count 2→3 | 追加 {2026-11-22, 人活着是为了02, 小跳蛙} | 补 2026-11-22 并排序 |
| 快乐的扑满 | 邵丽棠 | 中文 / 华语 | 2026-11-22 | 无响应失败小熊 | 点歌 | count 1→2、tier 稀有→偶尔、last 2024-06-01→2026-11-22 | date_list +2026/11/22，song_count 1→2 | 追加 {2026-11-22, 无响应失败小熊, 快乐的扑满} | 补 2026-11-22 并排序 |
| 不怕 | 赵蓓/赵蕾 | 中文 / 华语 | 2026-11-22 | L1f3n0w0v3R710w_ | 点歌 | count 1→2、tier 稀有→偶尔、last 2024-06-01→2026-11-22 | date_list +2026/11/22，song_count 1→2 | 追加 {2026-11-22, L1f3n0w0v3R710w_, 不怕} | 补 2026-11-22 并排序 |
| You'll see | Tizzy Bac | 中文 / 华语 | 2026-11-24 | — | 自决（新歌） | 新建 count=1、tier 稀有、first=last=2026-11-24、artist=Tizzy Bac、tags 流行/抒情 | 新建条目 index=1243、song_count=1、language 华语、BVID 空 | 不进 | 补 2026-11-24 并排序 |
| 东风破 | 周杰伦 | 中文 / 华语 | 2026-11-24 | 虚构喵 | 点歌 | count 4→5、tier 偶尔→常唱、last 2024-04-25→2026-11-24 | date_list +2026/11/24，song_count 4→5 | 追加 {2026-11-24, 虚构喵, 东风破} | 补 2026-11-24 并排序 |
| 绝世舞姬 | 张晓涵/戚琦 | 中文 / 华语 | 2026-11-24 | 雲间清醒梦_ | 点歌 | count 3→4、tier 偶尔保持、last 2023-02-08→2026-11-24 | date_list +2026/11/24，song_count 3→4 | 追加 {2026-11-24, 雲间清醒梦_, 绝世舞姬} | 补 2026-11-24 并排序 |

- 去重：用户本次贴出的 11-19 四首（シリョクケンサ / 给我一个理由忘记 / 蒲公英的约定 / 唯一）与上一批完全一致，已在 ba4f9f1 录入且 raw_data / live_dates 均已存在，本次跳过，未重复计数
- 模糊匹配：7 首已存在歌名全库**精确命中**；「You'll see」在 song_data / complete（含 see / you 相关变体）均无匹配，确认为新歌
- 新歌联网核实：同名原唱两版 —— Madonna 1995 英文《You'll See》、Tizzy Bac 2004 中文《You'll see》。2026-11-03 Tizzy Bac 发行 20 周年重制版《You'll See_XX》，原曲又因 Netflix《影后》插曲近期热度高，按 **Tizzy Bac 中文原唱**录入（song_data artist=Tizzy Bac / lang=中文 / tags 流行·抒情；complete language=华语 / index=1243 / BVID 空）。若实际演唱为 Madonna 版需改 artist/lang
- 录入事故与补录：首次用 `--tsv` 文件时首行带 UTF-8 BOM，导致 11-21 两行被解析跳过（stderr：WARN 跳过无日期行）；已改用 `--date/--songs/--audiences` 显式参数补录，最终 8 首全部入库
- raw_data +7（自决《You'll see》不进）；live_dates +3 天（11-21 / 11-22 / 11-24），仅含纯日期
- 新观众 +2：虚构喵、雲间清醒梦_（均 11-24 首点）；其余 5 位为老观众
- 修正 `sui_song_list_complete.json` 八首 `song_count`（其中「当你」6→7、「如果有来生」6→8 属历史不一致，按 date_list 实际条数校正）
- 本批次 tier 统一回中文（add_songs.py 会写成英文 frequent/occasional/rare）：东风破 偶尔→常唱、快乐的扑满/不怕 稀有→偶尔，其余保持
- README 统计实算刷新：歌曲 1169→1170、演唱 3439→3447、常唱 245→246、偶尔 439→440、仅一次 485→484、有逐日 1160→1162、点歌 900→907 条 / 90→92 位 / 523→527 首；B站 920·2696 不变；last 延伸至 2026-11-24
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 隐私预检通过：6 个待提交文件未发现可疑内容

涉及提交：751c78d（数据+重建）、本提交（README+本日志）


## 2026-11-26（点歌 2 首 + 自决 1 首）

**3 列（日期+歌名+点歌人）= 点歌进 raw_data；2 列（日期+歌名）= 自决，不进 raw_data，日期仍进 live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 浴室 | deca joins | 中文 / 华语 | 2026-11-26 | — | 自决 | count 3→4、tier 偶尔保持、last→2026-11-26 | date_list +2026/11/26，song_count 3→4；artist 中的 NBSP 已规范为普通空格 | 不进 | 补 2026-11-26 并排序 |
| 五块钱的伞 | ChiliChill | 中文 / 华语 | 2026-11-26 | 仙布着急唱灭歌 | 点歌 | count 4→5、tier 偶尔→常唱、last→2026-11-26 | date_list +2026/11/26，song_count 3→5（原值与 date_list 条数不符） | 追加 {2026-11-26, 仙布着急唱灭歌, 五块钱的伞} | 补 2026-11-26 并排序 |
| 易燃易爆炸 | 陈粒 | 中文 | 2026-11-26 | L1f3n0w0v3R710w_ | 点歌 | count 1→2、tier 稀有→偶尔、last→2026-11-26 | date_list +2026/11/26，song_count 1→2 | 追加 {2026-11-26, L1f3n0w0v3R710w_, 易燃易爆炸} | 补 2026-11-26 并排序 |

- 模糊匹配：三首歌名全库**精确命中**（浴室/deca joins、五块钱的伞/ChiliChill、易燃易爆炸/陈粒），均为已存在条目，无需联网核实
- 自决演唱：《浴室》无点歌人，不进 raw_data，日期进 live_dates
- 修正 `sui_song_list_complete.json` 三首 `song_count`（process_submission 只更 date_list 未同步）；顺手把《浴室》complete artist 里的 NBSP（U+00A0）规范为普通空格，与 song_data 的 `deca joins` 一致
- 本批次 tier 统一回中文（add_songs.py 会写成英文 frequent/occasional/rare）
- README 统计实算刷新：演唱 3447→3450、常唱 246→247、仅一次 484→483、点歌 907→909 条；歌曲 1170、偶尔 440、点歌 92 位/527 首、有逐日 1162、B站 920·2696 均不变；last 延伸至 2026-11-26
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 隐私预检通过：5 个待提交文件未发现可疑内容

涉及提交：b4fe0e8（数据+重建）、本提交（README+本日志）


## 2026-11-27（点歌 1 首 + 自决 1 首）

**3 列（日期+歌名+点歌人）= 点歌进 raw_data；2 列（日期+歌名）= 自决，不进 raw_data，日期仍进 live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| またあした | 悠木碧 | 日语 | 2026-11-27 | — | 自决 | count 5→6、tier 常唱保持、last→2026-11-27 | date_list +2026/11/27，song_count 5→6 | 不进 | 补 2026-11-27 并排序 |
| 请杀死我的浪漫 | 李润祺 | 中文 / 华语 | 2026-11-27 | Vaserkia | 点歌 | count 1→2、tier 稀有→偶尔、last→2026-11-27 | date_list +2026/11/27，song_count 1→2 | 追加 {2026-11-27, Vaserkia, 请杀死我的浪漫}（首次进点歌榜） | 补 2026-11-27 并排序 |

- 模糊匹配：两首全库**精确命中**（またあした/悠木碧、请杀死我的浪漫/李润祺），均为已存在条目，无需联网核实
- 自决演唱：《またあした》无点歌人，不进 raw_data，日期进 live_dates
- 点歌歌曲 +1：《请杀死我的浪漫》首次进入 raw_data（点歌歌曲 527→528）
- 修正 `sui_song_list_complete.json` 两首 `song_count`；tier 统一回中文（add_songs.py 会写成英文 frequent/occasional/rare）
- README 统计实算刷新：演唱 3450→3452、偶尔 440→441、仅一次 483→482、点歌 909→910 条 / 527→528 首；歌曲 1170、常唱 247、点歌观众 92 位、有逐日 1162、B站 920·2696 均不变；last 延伸至 2026-11-27
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 隐私预检通过：5 个待提交文件未发现可疑内容

涉及提交：2267181（数据+重建）、本提交（README+本日志）


## 2026-11-27（B站歌切同步）

- 从 `space.bilibili.com/9669499/lists/6453496?type=season` 倒序抓取最新 5 页（150 条），先存本地缓存 `data/clips/clips_2026-11-27.json`（按 `.gitignore` 约定不入库），再离线匹配
- `match_clips` 结果：added 23 / enriched 0 / remapped 0；匹配歌曲 920→922、片段 2696→2719、未匹配 250→248
- 新匹配上的两首：《You'll see》(BV1AjyrzUEhG, 11-24)、《那天下雨了》(BV1QaWj6ZEY3, 11-10)。其中《You'll see》歌切标题歌词为「但也许我们只能远望不相逢」，**实证为 Tizzy Bac 中文版**而非 Madonna 版（印证 11-24 录入时的判断）
- 23 条新片段覆盖 11-10～11-26，与近期录入记录一一对应（双人船 / 与你有关 / 走马 / 唯一 / シリョクケンサ / いつも何度でも / 独自美丽 / 蒲公英的约定 / 给我一个理由忘记 / 当你 / 如果有来生 / 东风破 / 绝世舞姬 / 小跳蛙 / 不怕 / 快乐的扑满 / 五块钱的伞 / 浴室 / 易燃易爆炸 / 下个，路口，见 / 一样的月光 / 那天下雨了 / You'll see）
- 三条硬约束校验：① matches 键 922 个全部与 song_data.name 一致（norm_tilde 精确）② 每首 clip 按日期降序、无日期最后 PASS ③ date=None 2 条，消费方防空逻辑保持
- README 统计实算刷新：B站录播匹配 920→922 首、歌切片段 2,696→2,719 条（项目结构说明同步）；其余统计不变
- `docs/index.html`：重建（新片段随数据同步）
- 隐私预检通过：3 个待提交文件未发现可疑内容

涉及提交：5a4ef18（数据+重建）、本提交（README+本日志）


## 2026-11-28（自决 1 首 · 点歌 1 首 · 新歌 1 首）

**3 列（日期+歌名+点歌人）= 点歌进 raw_data；2 列（日期+歌名）= 自决，不进 raw_data，日期仍进 live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 也许 | 林忆莲 | 中文 / 华语 | 2026-11-28 | — | 自决（新歌） | 新建 count=1、tier 稀有、first=last=2026-11-28、artist=林忆莲、tags 流行/抒情 | 新建条目 index=1244、song_count=1、language=华语、BVID 空 | 不进 | 补 2026-11-28 并排序 |
| さよならミッドナイト | YurryCanon/ユリイ・カノン/GUMI | 日语 | 2026-11-28 | 岁己家的雨中月 | 点歌 | count 2→3、tier 偶尔保持、last 2025-10-25→2026-11-28 | date_list +2026/11/28，song_count 2→3（按 date_list 条数校正） | 追加 {2026-11-28, 岁己家的雨中月, さよならミッドナイト} | 补 2026-11-28 并排序 |

- 模糊匹配：《也许》全库**无精确条目**，最接近《也许明天》（张惠妹）与《明天也许会》（岁己SUI），经用户确认为**林忆莲的《也许》**后按新歌录入；《さよならミッドナイト》全库**精确命中**（YurryCanon/GUMI/日语）
- 新歌联网核实：林忆莲《也许》由林忆莲、李焯雄作词，恭硕良、常石磊作曲，2012-09-21 收录于专辑《盖亚》（普通话流行），2024 年再收录于《易感人群》；confirm 原唱=林忆莲、语言=中文
- B站歌切探测：抓最新 2 页（60 条）确认 11-28 歌切尚未上传（最新为 11-27 的《请杀死我的浪漫》与《またあした》），无 11-28 标题实证；歌切匹配缓存仍用 11-27，本次 added 0、保持 922 首/2719 片段
- 自决演唱：《也许》无点歌人，不进 raw_data，日期进 live_dates
- 新歌元数据：`song_data` artist 原为空已补林忆莲、tier rare→稀有、tags 流行/抒情；`complete` 新建条目 index=1244（沿用 You'll see=1243 递增）、artist=林忆莲、language=华语、BVID 空
- 修正《さよならミッドナイト》complete.song_count（2→3），tier 回中文（occasional→偶尔）
- README 统计实算刷新：歌曲 1170→1171、演唱 3452→3454、仅一次 482→483、有逐日 1162→1163、点歌 910→911 条；常唱 247、偶尔 441、点歌 92 位/528 首、B站 922·2719 不变；last 延伸至 2026-11-28
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 隐私预检通过：6 个待提交文件未发现可疑内容

涉及提交：72910a9（数据+重建）、本提交（README+本日志）


## 2026-11-30（原唱署名修正 · 《月》）

- 《月》（Guiano，日语，count=6）的 artist 由 `Guiano` 改为 `Guiano/ヰ世界情緒`，`song_data.json` 与 `sui_song_list_complete.json` 两处同步
- 联网核实：Guiano 2023 年专辑《花鳥風月》收录「月 feat. ヰ世界情緒」（QQ音乐 / Shazam / 神椿观测站均署名 Guiano/ヰ世界情緒）；原曲 2022-11-23 由星界演唱，专辑另有 Guiano 自演版。按用户要求把 ヰ世界情緒 补进歌手署名
- 仅改 artist 字段：count / first / last / tier / date_list / song_count / BVID 均不变；README 统计无变化
- `docs/index.html`：重建（原唱分类 / 搜索 / 歌曲详情随署名同步）
- 隐私预检通过：3 个待提交文件未发现可疑内容

涉及提交：本提交（数据+重建+本日志）


## 2026-11-30（艺术家搜索别名补全）

- 用户要求 F.I.R. 加上「飞儿乐团」，并排查所有类似情况。利用既有 `alt_artists` 字段（datalayer 透传为前端 `alt`，`domain.js` 搜索时 `s.alt.toLowerCase().indexOf(q)`）补可搜索别名，**只增搜索命中、不改 artist 显示**
- 联网核实：F.I.R.=飞儿乐团/飛兒樂團（台湾乐团，英文名 Fairyland In Reality）；苏打绿=鱼丁糸（2020 版权纠纷改名，2023 改回）；さユり=酸欠少女さユり=Sayuri；宇多田ヒカル=宇多田光；米津玄師=ハチ；ヨルシカ=Yorushika/夜鹿；Dorico、Aimer、LiSA 等
- 别名族（只收「同一实体不同文字写法」：繁简 / 日文↔中文译名 / 团名中英 / 艺名）：F.I.R.→飞儿乐团、初音ミク↔初音未来、鏡音リン↔镜音リン/镜音铃、巡音ルカ→巡音流歌/巡音露卡、東京事変↔东京事变、ヰ世界情緒↔ヰ世界情绪/异世界情绪、さユり↔酸欠少女さユり/Sayuri、ヨルシカ→Yorushika/夜鹿、宇多田ヒカル↔宇多田光/Utada、米津玄師↔ハチ/Kenshi Yonezu、中島美嘉→中岛美嘉、中村佳穂→中村佳穗、倉木麻衣→仓木麻衣、絢香→绚香、LiSA→织部里沙、结束バンド→结束乐队、S.H.E→SHE、邓紫棋→G.E.M.、A-Lin↔黄丽玲、苏打绿→鱼丁糸
- **刻意跳过**：纯大小写差异（Orangestar/orangestar、40mP/40mp、Dorico/doriko、泠鸢yousa/YOUSA）——搜索词与字段都 toLowerCase，本就能命中；中文用户几乎不用的纯拉丁艺名（周杰伦→Jay Chou、蔡依林→Jolin、林俊杰→JJ Lin、五月天→Mayday）也不加，避免 alt 字段膨胀
- 写入脚本幂等：每次替换断言命中、按 artist 片段匹配并跳过 artist 已含写法与已有别名（如《听见下雨的声音》原有 alt=周杰伦 保留）；首跑改 166 首，复跑 0 改动；含原有一条共 167 首带 alt_artists
- 覆盖量：初音未来 82、镜音铃 15、Yorushika/夜鹿 12、宇多田光 10、巡音流歌 8、G.E.M. 6、织部里沙 6、飞儿乐团 3 等
- 浏览器实测（HTTP 服务 + Playwright 调 `SUIDomain.querySongs()`）：飞儿乐团/飛兒樂團→月牙湾·你的微笑·Lydia；初音未来→85 首；东京事变→落日·修羅場·群青日和；异世界情绪→月·シリウスの心臓·パンドラコール；夜鹿→12 首；G.E.M.→6 首；鱼丁糸→3 首；ハチ→9 首
- 仅改 `song_data.json` 的 alt_artists 字段 + 重建 `docs/index.html`；歌曲数/次数/统计不变，README 无需刷新
- 隐私预检通过：3 个待提交文件未发现可疑内容

涉及提交：本提交（数据+重建+本日志）


## 2026-11-30（艺术家搜索别名补全 · 第二轮全库复查）

- 用户要求把剩余写法差异也全部排查核实。本轮**从数据出发**系统扫描（不再依赖已知别名清单）：拆分复合 artist 为 687 个独立艺人，做 NFKC+大小写+t2s 繁简归一化、包含关系、编辑距离（ratio≥0.82）、括号署名、日文假名、异体字六维聚类，逐组联网核实
- 联网核实（6 次）：Dorico/doriko=きりたんP（QQ音乐/百度百科）、DECO*27=DECO27（萌娘百科，星号为分隔符）、GUMI=Megpoid=グミ=咕咪（百度/维基，中岛爱献声的虚拟歌手）、歌愛ユキ=歌爱雪、鏡音レン=镜音连、中島みゆき=中岛美雪；并确认 **Flower（《太陽と向日葵》女子组合）与 v flower（《8.32》VOCALOID）是不同实体，不加互搜**
- 本轮新增别名族（35 组样例，65 首受影响）：记号/拼写变体 DECO*27↔DECO27、doriko↔Dorico；虚拟歌手 GUMI↔Megpoid/グミ/咕咪；繁简中文 中島みゆき→中岛美雪、中島愛→中岛爱、佐咲紗花、坂本真綾、岡崎律子、平野綾、日笠陽子、早見沙織、東山奈央、種崎敦美、花澤香菜、茅野愛衣、藤井風、鎖那、雨宮天、高橋洋子、高鈴、樹海、浮雲、優里、緑黄色社会、花譜；异体字/新字体 鏡音レン→镜音连、歌愛ユキ→歌爱雪、琴吹紬↔琴吹䌷、平沢唯↔平泽唯；社团通称 にじさんじ→彩虹社
- 刻意跳过：纯大小写（ChiliChill/chilichill、Orangestar/orangestar、三无Marblue/MarBlue、岁己SUI/Sui、泠鸢yousa/YOUSA、40mP/40mp、Dorico/doriko 已按拼写变体单独处理）——搜索词与字段均 toLowerCase，本就能命中
- 幂等脚本首跑改 65 首、复跑 0 改动；与上一轮别名合并去重（如 GUMI 的歌原有 alt=初音未来，现追加 Megpoid/グミ/咕咪）
- 浏览器实测（HTTP 服务 + Playwright 调 `SUIDomain.querySongs()`）：DECO27/DECO*27→6 首、Megpoid/グミ/咕咪→21 首、中岛美雪→糸、中岛爱→2 首、镜音连→4 首、歌爱雪→2 首、平泽唯→3 首、琴吹䌷→2 首、花泽香菜、藤井风、彩虹社、doriko/Dorico→4 首，全部命中
- 仅改 `song_data.json` 的 alt_artists 字段 + 重建 `docs/index.html`；歌曲数/次数/统计不变，README 无需刷新

涉及提交：本提交（数据+重建+本日志）


## 2026-11-30（点歌 2 首）

**3 列（日期+歌名+点歌人）= 点歌进 raw_data；2 列（日期+歌名）= 自决，不进 raw_data，日期仍进 live_dates**

| 歌曲 | 原唱 | 语言 | 场次日期 | 点歌人 | 判定 | song_data 变更 | complete 变更 | raw_data | live_dates |
|------|------|------|------|------|------|------|------|------|------|
| 月 | Guiano/ヰ世界情緒 | 日语 | 2026-11-30 | 岁己家出卖世界蛇 | 点歌 | count 6→7、tier 常唱保持、last 2026/4/12→2026-11-30 | date_list +2026/11/30，song_count 6→7 | 追加 {2026-11-30, 岁己家出卖世界蛇, 月} | 补 2026-11-30 并排序 |
| 海海海 | 阿悄 | 中文 / 华语 | 2026-11-30 | 麦麦脆汁鸡Ro5 | 点歌 | count 6→7、tier 常唱保持、last 2024/12/8→2026-11-30 | date_list +2026/11/30，song_count 6→7 | 追加 {2026-11-30, 麦麦脆汁鸡Ro5, 海海海} | 补 2026-11-30 并排序 |

- 模糊匹配：两首全库**精确命中**（月/Guiano·ヰ世界情緒/日语、海海海/阿悄/中文），《月》库内仅一条无同名歧义，均为已存在条目，无需联网核实
- 修正两首 `complete.song_count`（6→7，process_submission 只更 date_list 未同步），tier 回中文（frequent→常唱）
- 两位点歌观众均为老面孔（岁己家出卖世界蛇首点 2024-10-31、麦麦脆汁鸡Ro5 首点 2024-11-30），本批无新观众
- 歌切：使用 11-27 缓存离线匹配，added 0，保持 922 首/2719 片段（11-30 歌切尚未上传）
- README 统计实算刷新：演唱 3454→3456、点歌 911→913 条 / 528→529 首；歌曲 1171、常唱 247、偶尔 441、仅一次 483、有逐日 1163、点歌观众 92 位、B站 922·2719 均不变；last 延伸至 2026-11-30
- `docs/index.html`：重建（计数 / 点歌榜单 / 热力图随数据同步）
- 隐私预检通过：5 个待提交文件未发现可疑内容

涉及提交：482d65d（数据+重建）、本提交（README+本日志）


## 2026-12-02（v3.7.23 · 首页社交入口）

- 用户要求在主页合适位置添加岁己SUI 的 B站直播间 / B站主页 / 微博三个跳转链接，要符合网站整体美学、位置与图标不突兀
- 位置：首屏角色铭牌 `.masthead-facts`（银喉长尾山雀 · 出道 · 生日 · 角色档案 →）那一行**末尾**，像名片上的「去哪找她」——沿用现有 flex-wrap 行，不额外占高度、不挤立绘与桌宠；用一条极淡竖线（var(--line)）与前面的身份设定轻轻分组
- 图标：三个内联线性 SVG（直播=屏幕+播放键、B站=小电视、微博=眼睛），`currentColor` 描边 1.7px、`aria-hidden`，随浅/深主题自动翻转；配极短文字标签（直播 / B站 / 微博），15px 图标与 fs-xs 铭牌小字同高；hover 转绯红 `--accent`、键盘聚焦给金色描边，全部 `target=_blank rel=noopener noreferrer`
- 链接地址：直播间 `https://live.bilibili.com/blanc/25788785`、B站主页 `https://space.bilibili.com/1954091502`、微博 `https://weibo.com/u/7785772638`
- 响应式：≤600px 去掉竖线、整组 width:100% 独占一行；实测移动端 390px 三链接完整显示、不换行错乱、无横向溢出
- 实现：`view-home.js` 加 `socialLinks()`（幂等脚本 `_add_social_links.py`），`views.css` 加 `.masthead-social` 系列样式；幂等复跑 0 改动
- 版本号三处原本不一致（README v3.7.22 / 关于页与页脚 v3.7.19），本次统一到 **v3.7.23**：README 标题 + 当前版本 + 新增特性说明、关于页 CHANGELOG 首条 + 标题、页脚版本徽标
- 验证：Playwright 截图桌面浅色 / 桌面深色 / 移动端三态核对；链接 href/target/rel/图标尺寸断言通过；页脚与关于页版本号显示 v3.7.23、v3.7.23 日志可见；console 零报错
- 隐私预检通过：6 个待提交文件未发现可疑内容

涉及提交：本提交（代码+文档+重建+本日志）

## 2026-12-07 · 首页 03 重逢黑底满幅到视口右缘
- 现象：黑底右缘停在视口 −168px，右侧露出一条浅色带（规则 46 给章节轨退让的副作用）。
- 修复：`.reunion-best` 盒子保持退让以保证文字安全，新增 `::after` 伪元素把同色铺到视口右缘；
  `railTone()` 改为按轨中心是否落在黑块矩形里判反色，`onScroll()` 每帧刷一次。
- 验收：`qa/check_reunion_wide.py` 28 项全绿；`qa/check_home_rail.py` 回归全绿；
  2560/1920/1440/1280/1100/1024/820/390 截图核对黑底满幅、轨反色、文字不压轨。

## 2026-12-07 · 点歌观众改名（无响应失败小熊 → 恋诗夜）
- 用户反馈：UID 9669499 原昵称「无响应失败小熊」现为「恋诗夜」。
- 现状：request_stats.json 有 user_uids 字段（35 条），但**未**收录该用户；raw_data 仅存名字字符串，无 UID。
- 处理：raw_data 97 条 audience 全量改名（2024-06-20 ~ 2026-11-22）；user_uids 新增「恋诗夜 -> 9669499」
  （点歌档案的 B站链接由搜索页改为直达空间）。
- 关于页 v3.7.17 / v3.7.18 的版本日志里 2 处旧名属历史 changelog，保留不动。
- 验收：qa/check_audience_rename.py 12/12；qa/check_s5_requests.py 83/83；产物重建。

## 2026-12-07 · 点歌人批量改名 + UID 映射维护（规则 52）
- 用户提供新昵称，按「直接改名 + 补 UID」处理：
  岁己家出卖世界蛇→岁蛇(49)、misuj→misuji(11)、KorokkeSUI→KorokkeSUI-3-(8, UID 1673559)、
  龙卷龍卷→龙卷tatsumakii(2)、匣中三尺水丶→脑袋有问题的红魔族丶(4, UID 1835973 承接)。
- Iro4s(2)+We1le5s(2) 按用户指定合并为 We1le5s 4 首，UID 统一 2955509（现昵称对应账号）；
  user_uids 删 Iro4s、匣中三尺水丶旧键，加两个新键。
- 3 位新昵称（岁蛇/misuji/龙卷tatsumakii）B 站搜索接口触发风控(-412)、用户页需验证码，
  UID 暂未取到，已改名待补；不猜 UID。
- 新增 scripts/refresh_user_uids.py（只读，按 UID 拉 card 主页核当前昵称，
  输出一致/改名/失败，不自动写回）；首跑 36/36 全有效。
- 新建 WorkBuddy 每周自动化「点歌人 B 站 UID 每周核对」（每周一 10:00）。
- 验收 qa/check_audience_rename2.py 37/37；点歌页回归 83/83；产物已重建。

## 2026-12-08 · 检索面板内的滚轮不再触发首页强制翻页
- 用户反馈：点顶部检索入口、输入关键词后想把结果往下翻，结果触发了首页「01 数字」的
  强制翻页/过场动画（起始屏直接播完 1500ms 过场跳到 y=2564，进了卡片区则换卡）。
- 根因：`figOnWheel` 判断「有弹层打开就别接管」只认内联 `document.body.style.overflow`；
  模态（`components.js`）是内联锁，而**全局检索面板（`palette.js`）用 CSS 类锁**
  （`html.is-pal body { overflow:hidden }`），内联始终为空 → 判据失效 → 事件穿透到首页分页。
- 修复（`view-home.js`）：判据三条并列 —— 内联 overflow、`html.is-pal` 类、
  `closest('.overlay, #playerPanel, .ch-rail, .pal')`；面板内部滚轮一律不接管。
- 验收：新增 `qa/check_palette_wheel.py`（30 项，桌面 1440 + 平板 820）——面板内连滚 3 格
  scrollY 不动 / intro 不启动 / idx 不变 / 面板仍开 / `.pal-results.scrollTop` 确实增长；
  对照组面板关闭后一格照常进 01、再一格换卡。回归 `check_home_figs.py` 48/48、
  `check_s7_palette.py` 80/80。
- A/B 对照：拆掉修复后 y 0→2564、resTop 0→0；恢复后 y 保持 0、resTop 0→833。
- AGENTS.md 规则 38 ⑥ 更新 + 新增 ⑯；产物已重建。

## 2026-12-07 · 点歌录入（4 首：2 新增 2 复唱）
- 提交：`眼泪`（范晓萱）/ `使一颗心免于哀伤`（自决）/ `366日`（岁蛇）/ `Poker Face`（自决）。
- 新增 2 首：
  · `眼泪` —— 原唱范晓萱（黄国伦词曲，1995《自言自语》），中文；tags 流行/抒情/经典。
  · `使一颗心免于哀伤` —— 《崩坏：星穹铁道》知更鸟角色歌（HOYO-MiX，Chevy 演唱），
    英文；artist 标「知更鸟」、lang「英文」，与姐妹曲 `希望有羽毛和翅膀` / `在银河中孤独摇摆` 一致。
- 复唱：`366日` 10→11（2022-10-20 起）、`Poker Face` 1→2（12-06 起）。
- 点歌：`raw_data` +1（`366日` / 岁蛇），累计 917 条；`live_dates` 新增 2026-12-07。
  其余三首无点歌人 = 岁己自决演唱，只进 song_data 与热力图，不写 raw_data。
- UID 补全（规则 52，本轮 B 站风控已解除）：岁蛇=604035304、misuji=4184347、
  龙卷tatsumakii=431745551。三者均为**唯一精确同名**并逐个主页核对；misuji 签名
  「弥酥己想了一下，虵觉得这件事不简单」为旁证（岁己观众）。写入时保持 user_uids 原键序。
- 歌切：3a 离线缓存（2026-11-27，150 条）+ 3b 最新 3 页（90 个链接）→ added 0；
  2026-12-07 的歌切尚未上传（符合 1~2 天延迟），交给每日抓取补。
- `sui_song_list_complete`：两条新记录补全 index 1249/1250、artist、language（华语 / 英文）、
  song_count；BVID 留空待歌切。
- README 统计按实算刷新：歌曲 1,176 / 演唱 3,468 次 / 点歌 917 条·91 位·530 首；
  常唱 248、偶尔 442、仅一次 486；有逐日记录 1,246 首（complete 中 date_list 非空）。
- 验收：`check_s5_requests` 83/83、`check_s3_pages` 74/74、新歌落地抽检 13/13。

## 2026-12-10 · 重复歌曲合并 / 原唱统一 / 点歌写法对齐
- 用户拍板「合并，保留最官方最正式的名字；原唱字段也用最官方；点歌写法顺手对齐」。
- 合并 2 组同曲拆条（曲库 1177 → 1175 首，演唱总次数 3470 不变）：
  · `地狱先生`(1) + `地獄先生`(1) → **地獄先生**(2)，专辑《ハイファイ新書》官方日文原字；
    原唱 相対性理論；吸收「独立」标签；2025-07-08 起。
  · `ダイヤモンド クレバス`(3) + `ダイアモンド クレバス`(1) → **ダイアモンド クレバス**(4)，
    超时空要塞F ED《Diamond Crevasse》官方单曲名（第二个字 ア）；原唱统一 **May'n**
    （中島愛是《Lion》合唱，不属本曲）；3 条歌切从旧名键迁到官方名键。
- 原唱字段统一 9 组（官方写法）：`DECO27→DECO*27`、`40mp→40mP`、`Dorico→doriko`、
  `orangestar→Orangestar`、`鏡音リン/鏡音レン`（原为简体「镜音」）、`鎖那（sana）→鎖那`。
  其中 5 首封面哈希键随原唱变化，封面与小图已迁到新键（夕日坂 / Connecting / スキキライ /
  メランコリック / リモコン）；《ダイアモンド クレバス》保留更正式的 2008 官方单曲封面。
- 点歌记录 19 条写法对齐曲库正式名（波浪号 〜 vs ~、半/全角逗号、大小写、
  U+2011 连字符、`别那么骄傲→那么骄傲` 等），sister 主源同步改写 62 处、榜单 511→506 项；
  全库审计「点歌记录找不到歌名」从 18 条降到 **0**。
- `rebuild_final.py` / `match_tags.py` 的映射键同步；QA 两处旧断言更新
  （观众档案链接限定弹层内查找；岁蛇 49→50 反映 12-07 新增点歌）。
- README 统计按实算刷新：歌曲 1,175 / 演唱 3,470 / 封面 1,075（91.5%）/
  常唱 248·偶尔 444·仅一次 483 / 点歌 918 条·91 位·526 首 / 逐日记录 1,246 首。
- 验收：全库审计 13/13 项、全站冒烟 120/120、封面 15/15、标签 14/14、
  观众改名两组全通过、详情封套 87/87、洞察 83/83、交互跳转 105/105；产物已重建。
