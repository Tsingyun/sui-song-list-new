# 选曲电台 · 开发交接 2026-12-29

## 2026-12-30 本地复算

阶段 2 在独立工作树按已确认的发行编号计算专辑关系，排序版本为 `radio-v2-release`。
专辑标题仍是描述字段。只有同来源、同编号的发行组参与同专辑加权和解释。
确认的 iTunes collection_id、QQ 音乐 album_mid、MusicBrainz release_group 共覆盖 875 首。
网易云的图片或曲目编号不能证明同一发行。尚未建立跨来源对照表，同名发行可能暂时拆组。

已用本地历史向量缓存依次完成 30 首小样和 1,179 首全库复算，新增向量请求 0。
当前构建输出 `Radio mode: model`。固定 30 个方向的前四命中数，混合 19、仅向量 14、
纯资料 15、同歌手 6、标签 6。混合命中与上版一致。报告里的 tokens 统计包含历史缓存。
缓存、凭据和本地运行日志不入库。下文保留此前开发记录。

开发分支 feat/sui-semantic-radio。原始基线 main 9222af0。正式部署与投稿分别等待本人批准。没有正式发布。

## 进度与维护

- [x] 独立 worktree，原始曲库、录播与请求数据未改。沿用静态路由和播放器。新增数据包含 data/radio_edits.json 的主观联想和派生的候选编号，不含歌词。
- [x] 已固定 15 对 30 首，离线小样验证后全库索引。offline-pilot.json、offline-full.json 逐项保留命中与未命中。样本联想与编辑标签有重合，不能外推到其他听众。
- [x] 从歌曲 → 选曲电台，或搜索「类似 First Love」「温柔的日语歌」。自由选曲支持曲风、心情、主题、语言、录播同时筛选。主题为人工编辑，按选曲顺序播放可用版本。
- [x] 1536、390、320 Chromium 验证，装载后断网、清空、空集、分页返回、录播队列和搜索通过。独立复查后修正丢页、狭窄导航、中文虚词和入口冲突。
- [x] 6 项无网单测。浏览器脚本 check_radio、check_search_aliases、check_song_links、check_katakana_en、check_phase5、check_grooves、check_selection、check_listening、check_motion、check_tapes 通过。
- [x] 已实测基础额度。每批检查 tf_credits_tier 为 base，tf_credits_plan_pro 与 tf_credits_paid_today 均为 false。任何一项缺失或不符合即停止。
- [x] 用户确认已报名。正式发布与投稿仍待审批，不在本分支触发。

## 真实 AMD 回归

- 已先执行 30 首试验，再复用 30 条缓存扩展到 1,179 首。前四命中数按同原唱、同标签、元数据、纯向量、混合顺序，小样分别为 10、17、25、25、25，全库为 6、6、15、14、19。采用混合快照。逐项结果见 amd-pilot.json 与 amd-full.json。两份 usage 为累计值，勿相加。
- 服务用量接口核实 Qwen3-Embedding-8B 共 25 次成功、0 错误，47,045 个输入 token，约 0.001646575 pts，批次中位耗时 2,172 ms。未使用云积分。向量仅在本地缓存，生产页面仅含静态编号。
- 对比元数据，混合新增 5 项命中，丢失「夏天的风 → 花に亡霊」。Ref:rain → 雨爱 排第一，反向未入前四。样本量小且与编辑选曲有交集。未做独立听众实验。

## 常规构建、预览和回滚

在仓库根目录运行。构建只需 Python 3.10+，JS 语法检查需要 Node。浏览器测试另装 playwright 和 Chromium。

~~~sh
python -X utf8 qa/test_radio.py
python -X utf8 scripts/build_site.py
python -X utf8 qa/check_radio.py
python -m http.server 18772 --bind 127.0.0.1 --directory docs
~~~

访问 http://127.0.0.1:18772/#/radio 。PR 自动只读构建并上传 sui-static-preview，解压后在 index.html 所在目录启动静态服务。main 的 data 或 scripts 更新仍按原工作流重建，任何常规构建都没有 AMD 调用。合并时提交构建器生成的 docs/index.html，勿手改。若误上线，使用 GitHub Revert 撤销合并并重新生成 docs，保留后续主仓数据。若只回滚模型，删除本功能生成的 data/radio_neighbors.json 后重建即可。

## 手动试验和恢复

仅使用受信任本机的 AMD_API_KEY 环境变量。不要写进代码、命令行参数、聊天、PR、日志或浏览器。无需给 GitHub Actions 密钥。确认控制台禁用任何积分追加后方可使用 --base-only。若尚未配置，仍可执行 offline。AMD 的 [用途条款](https://amd-aim.github.io/radeon-cloud-docs/zh-cn/api/terms/) 限制为试用开发，禁止把生产负载接入端点。本站使用离线实验结果，生产构建不依赖服务。

~~~sh
python -X utf8 scripts/radio_refresh.py offline
python -m pip install numpy
python -X utf8 scripts/radio_refresh.py pilot --base-only
# 查看 practice/amd-pilot.json 中每个未命中，再决定是否执行下一条
python -X utf8 scripts/radio_refresh.py full --base-only
~~~

仅把公开歌名、译名、原唱、语言、作品、专辑、标签与编辑联想传给 AMD，不发送观众、个人收听记录、视频标题或歌词。使用 [文档模型](https://amd-aim.github.io/radeon-cloud-docs/zh-cn/models/qwen3-embedding-8b/) 的 1024 维归一化向量同库互检，余弦相似度与按标签稀有度、语种、演出重合、原唱和可播性加权的排序组合。每个原唱最多占 2 个候选。模型分支不低于三种离线候选的最高命中数才写入快照。签名失配回退到元数据，保留已验证的缓存。只有重新执行试验才更新模型快照。无须下载模型或另开服务器。

- 查询 [用量](https://amd-aim.github.io/radeon-cloud-docs/zh-cn/api/usage/) 和可用模型。串行最多 20 次/分钟，按账户限制下调。每批至多 48 条。按 [目录](https://amd-aim.github.io/radeon-cloud-docs/zh-cn/models/overview/) 核对当前输入价，2026-12-29 为 0.035 pts/百万 token，报价变化需更新 PRICE。剩余额度未知或小于保留量则停止。429 遵循 Retry-After 或北京时间零点重置，网络中断先查 /usage，避免重复计量。
- .radio-cache/batch-*.json 按批原子写入并保留 usage.prompt_tokens、耗时与向量，摘要按模型、维度和文本生成。不要提交缓存。中断后检查 .radio-cache/resume.json 及最近的成功批次，修复问题后原命令重试，已完成条目跳过。无响应的请求可能在服务端已计量，实际用量还需按控制台核对。变更模型、权重或样本后重跑 pilot。临时向量和模拟响应不可用于稿件。
- 全库评估与小样使用相同的 30 条查询。命中定义为指定配对进入前四。两项旧策略单独对比，按原唱重合或同语种共同标签数排序，按演唱次数打破同分。结果为候选排序，详情额外排除已在同场和同原唱区出现的歌曲。详情前端只读取候选编号。
- performance.json 是本地 1440×900 Chromium 各 7 次导航到歌曲页的 DOMContentLoaded 毫秒值，屏蔽外站，非公网性能。复现时给 qa/check_radio.py 传入基线服务的完整 index.html URL。
- 活动见 [魔搭 247](https://www.modelscope.cn/events/247)。报名截至 2026-12-31 23:59。未见单独投稿截止日期。本人在活动页报名、AMD Model API 页面验证 ADP 并关联。开发者实践标签「AMD GPU激励计划」，投稿需再批准，审核通过才可能计分。
