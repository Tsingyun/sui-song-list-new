/* ═══════ 视图：关于 / 更新日志 ═══════ */
(function () {
  'use strict';
  var C = window.SUICore, P = window.SUIStage, FX = window.SUIFx;
  var esc = C.esc;

  var CHANGELOG = [
    ['v5.4.0', '移除「3D 音乐档案馆」：这是 v3.9–v3.10 上线的一间三维唱片收藏室（#/museum），' +
     '需要独立下载一份 three.js 运行时、单独维护一套 WebGL 生命周期与纹理预算，' +
     '和首页三维舞台在资源上互相牵连，长期看是两套要同时照看的三维系统，收益却只落在一个实验页面上。' +
     '本次把它整体下线：导航入口、页面视图、三维模块、封面墙前端、独立样式、专属素材与专项测试一并移除，' +
     '「关于」页里对应的三条历史日志也不再保留。three.js 运行时迁到 assets/vendor/three/，' +
     '只服务首页舞台（首页的三维立绘与唱片墙一切照旧）。' +
     '随之把档案号体系从九页收成八页：ARCHIVE 01–08，前七页编号不变，「关于」由 09 变为 08；' +
     '导航里的 DEMO 标识一同消失。'],
    ['v5.3.0', '全站审查与体验升级（v6）：先读手册再动手，只做能验证的改动，数据口径一个字没动。' +
     '①顶栏重排：十个入口分「核心 / 索引」两组（只改字重与字号、一条竖线分隔，入口一个没删），' +
     '检索入口从按钮改成输入框形态，主行动从实心红降为幽灵按钮 —— 原来两个实心块把视线从标题上拽走；' +
     '窄屏改成两行顶栏，首屏能直接看到的导航项从 2 个变成 5～7 个。' +
     '②首屏读数：1,175 / 3,474 从 12px 一行字改成「数字 + 标签」竖排仪表读数，舞台左侧加了一层横向聚光，' +
     '形成「灯打在左边字上、唱片墙在右边」的构图；窄屏保证读数不换行（换行会把标题顶到立绘脸上）。' +
     '③列表页瘦身：页头新增紧凑档（620 → 380px），筛选四排收成两排，标签抽屉在所有宽度生效，' +
     '窄屏筛选改单行横滚；桌面首屏从「一行歌都看不到」变成能看到 2～3 行。' +
     '④修一个真实缺陷：表格首屏 6 秒不显形 —— 滚动揭示的 IntersectionObserver 阈值 5% 对一张 50 行的表格' +
     '永远达不到，行一直停在 opacity:0，只能等 6 秒兜底。阈值改为 0 后立即显形。' +
     '⑤分享与搜索：补 canonical、og:*、Twitter 卡、WebSite + Person 的 JSON-LD；换页同步标题与描述；' +
     '歌曲页与演出页给出真实描述（歌名 / 原唱 / 演唱次数 / 首唱 / 最近）；新增 robots.txt 与 sitemap；' +
     '新增 1200×630 站级分享大图（用唱片墙缩略图拼，数字从数据现算）。' +
     '⑥收尾：图片补宽高与懒加载（避免抖动）、修掉播放器 iframe 的控制台警告。' +
     '验收：三十套真实浏览器脚本全绿，新增分享元信息专项 36 项；12 条路由 × 桌面/手机 改前改后截图逐张比对。'],
    ['v5.0.0', '整站视觉与交互重构（S1–S8 全量铺满）：v3 的「场刊 / 档案簿」升级为「纸面档案 × 舞台黑场」双版面 —— ' +
     '纸是基底、墨是内容，「舞台」是唯一允许发光的地方，两种版面交替出现，制造「密 → 空 → 密」的呼吸。' +
     '①首页推倒重做为整屏三维舞台：WebGL 环形封面墙 + 巨型描边标题（实色行 + 描边行）、巨型滚动带、sticky 堆叠数字卡、章节导航轨，' +
     '右下角「盲盒抽歌」直接复用点歌池。' +
     '②建立档案号体系：档案页带 ARCHIVE 编号与中英双页名，个人档案 / 年度回顾 / 歌曲详情 / 演出详情各有独立身位。' +
     '③全站动效引擎：页面「旧页退场 → 新页进场」、滚动揭示、数字滚动、表格 FLIP（行节点缓存复用、只动 transform）、共享元素过渡；' +
     '全部在「减弱动效」偏好下让位，切页不白屏。' +
     '④数据洞察页重做：图表粒度自适应、峰值常显数值、观众详情唯一入口，数据全部前端派生不额外加载体字段。' +
     '⑤点歌页新增点歌速览横向无缝轮播、跨月冠军与月度榜；检索 / 我的档案 / 队列做成独立档案页。' +
     '⑥新增年度回顾 #/review（YEAR IN REVIEW）与 Canvas 分享卡片。' +
     '⑦封面体系改为双源：MusicBrainz / Cover Art Archive 之外新增 Apple Music / iTunes 第二源（按语言选市场、五道关拦错配、' +
     '刻意不优先单曲），确认封面 444 → 845 首（72%），宁可留原创排印封面也不配错图。' +
     '⑧歌曲详情「历史演出」按年分组（年份只出现一次作组头、年内倒序、初唱 / 最新 / 唯一一场三种徽记）；' +
     '歌曲列表整行可点（含标题与空白区，拖选文字时不跳页），爱心与播放键由上下重叠改为左右并排。' +
     '⑨自适应重做：手机 / 平板 / 125% – 200% 缩放逐档核对，13 条路由 × 16 种宽度零横向溢出。' +
     '⑩移除桌宠（Pet），页面不再加载 three.js 宠物运行时。' +
     '性能实测：连续滚动 3 秒 181–182 帧，连续换页 60 次 DOM 节点不堆积，八路由 CLS 为 0'],
    ['v3.8.0', '全站动画体系升级：页面切换改为「旧页退场 → 新页进场」，连点导航只落最新一页，搜索/筛选不参与退场；弹窗桌面下沉缩小、移动端改为底部抽屉滑入，关闭有逆行且焦点回到触发按钮；联网匹配 / 盲盒抽取 / Excel 组件 / 桌宠启动统一旋转加载态；主题切换色彩平滑过渡、日月图标交叉淡入；按钮 / 芯片 / 导航下划线补齐按压与展开反馈；导出下拉 / Tooltip / Toast / 浮动播放器补进出场；首页区块、歌曲列表首屏、关于画廊、洞察页签滚动进入；盲盒结果分层揭晓。全部动画在 reduced-motion 下让位，切页不产生白屏，八路由 CLS 实测 0'],
    ['v3.7.23', '首页新增「社交入口」：首屏角色铭牌那一行末尾（银喉长尾山雀 · 出道 · 生日 · 角色档案之后）接上 B站直播间 / B站主页 / 微博三个外链，像名片上的「去哪找她」——不额外占高度、不挤立绘或桌宠。图标全部内联线性 SVG，currentColor 随浅 / 深主题翻转，配极短文字标签（直播 / B站 / 微博），一条极淡竖线与前面的身份设定轻轻分开；hover 转绯红强调色、键盘聚焦给金色描边，全部新标签页打开并带 rel=noopener noreferrer。窄屏（≤600px）去掉竖线、整组独占一行，实测不换行错乱、不横向溢出；浅色 / 深色 / 手机三种状态均已截图核对'],
    ['v3.7.22', '「久别重逢」新增「断档之最」：在 5 首最近复唱之上，用金色徽记卡置顶展示时隔最久才重新登台的一首（歌名可点进详情、原唱、断档时长与「上次 →▸ 复唱」时间轴）。之最从全部符合「隔 ≥2 年又复唱」口径的候选中按实际间隔天数挑出，不受首页 5 首展示上限影响——像《泡泡》断档 4 年整、复唱日较早被截在列表外，也能作为之最被看到'],
    ['v3.7.21', '首页立绘改为「顺序轮换」：候选从 3 张扩到 22 张（新增 19 张透明底立绘，统一裁到人物包围盒、限高 1600、压成 WebP，白底 JPG 不抠图直接不采用）。立绘每 5.6 秒按清单顺序自动切一张、走到末尾回环；图片下方新增「‹ 序号 / 总数 ›」手动切换，悬停或键盘聚焦时自动暂停、滚出视口停表、后台标签页不推进，尊重「减弱动效」偏好则不自动轮换。切换沿用原来的淡入淡出与固定占位盒，比例不同的立绘不会让页面跳动；加载失败先退回默认立绘，全部失败时显示虚线占位图（光环与竖排铭文保留）'],
    ['v3.7.20', '修复搜索框中途删除被「弹到末尾」的问题：以前每次输入都会把整页重渲一次，输入框节点被销毁重建，光标与选区随之丢失——在长文本中间退格删一个字，光标就被甩到字符串末尾，后续删除变成从尾部往前删，选中一段再删也会跳位。现在「全部歌曲」页搜索改为只重画结果列表 / 分页 / 统计，输入框节点常驻，URL 仍同步但不再触发重渲；「原唱分类」「点歌统计」这类必须整块重渲的页面则改为重渲前记住光标与选区、重渲后原位还原。输入法组合、搜索结果实时刷新、联想下拉与翻页筛选组合行为均不变'],
    ['v3.7.19', '「关于」页画廊补齐第 4 张插画「星夜盛装」：白金军装礼服 + 金枝光环的星空场景画，自带深色底色故不参与白底原画的 multiply 印刷，走金线细框装帧直陈；画廊网格由此排满 4 列整行'],
    ['v3.7.18', '简化「跨月冠军」的判定，只保留三条规则：① 连续两个自然月中点歌次数均为**唯一第一名**；② 只有已完全结束的自然月参与统计，当前未结束的月份不计；③ 某月没有唯一第一名（并列 / 全员持平）则该月作废，并断开它与相邻月份的跨月配对，从下一个有效月份重新开始。原先叠在上面的「并列亦计」「榜首须 ≥ 2 次」等额外门槛全部移除，月度榜的 👑（显著领先才戴冠）不受影响。名单相应调整为 2 位：Vaserkia 连 3 个月（2025-01—03）、无响应失败小熊 连 2 个月（2024-10—11）'],
    ['v3.7.17', '修复点歌页「跨月冠军」只剩 2 位的问题：v3.7.4 把本板块与月度榜的 👑 判定合并成了同一个「显著领先才戴冠」规则，而本板块的语义是「连续数月蝉联月度**榜首**」——两者不是一回事。2025-03 月度榜里 Vaserkia 以 7 次排第 1 却因只领先 1 次没有皇冠，跨月冠军就不认这一个月，连冠被硬生生截断。现两套判定解耦：👑 仍是「显著领先」的高亮（月度榜去噪，2026-09 全员各 1 次时不会满屏皇冠）；跨月冠军改回「月度榜首事实」，并列第一同样算登顶，唯一门槛是该月榜首至少 2 次（挡掉「全员各 1 次」凑出的伪连冠）。名单恢复为 4 位：Vaserkia 连 3 个月（2025-01—03）、无响应失败小熊 / 仙布着急唱灭歌 / L1f3n0w0v3R710w_ 各连 2 个月；靠并列月达成的会在行尾标注「与 N 人共享其中 N 个月的榜首」，与月度榜「该月无皇冠」不再矛盾'],
    ['v3.7.16', '观众详情里的歌曲列表改为按「最近点歌」倒序 —— 最近点的那首排最前，不再按累计次数排；同一天点多首时按次数多的在前，两者都相同再按歌名，顺序稳定可复现。本期段（X 月 / 季 / 年 点过的歌）与下方「过往歌曲」段同一口径'],
    ['v3.7.15', '首页新增「久别重逢」板块（最近演出下方）：把隔了 2 年以上没唱、最近又重新登台的曲目单独列出，每首给出上次演唱日 →（断档 X 年 Y 个月）→ 复唱日的时间轴与累计次数，点歌名直达详情。判定在构建期完成（按自然年算断档、以档案最后一次演唱日为「最近」的锚点，从后往前找最近一次复唱，避免漏掉复唱后又唱过的歌），数据里没有复唱时板块整段不渲染；「最近演出」相应由 12 天收到 6 天，让新板块的底边与右栏「盲盒抽歌」对齐'],
    ['v3.7.14', '点歌页新增观众点歌趋势图：展开任意观众（详情弹层）即可看到其点歌量随时间变化的柱状图——粒度自适应（跨度 ≤14 个月按月、更长按季），零值时段保留 2px 浅色痕以区分「沉寂期」与「无数据」，峰值柱常显数值、其余悬停显示，柱高生长动画在 reduced-motion 下自动关闭；随图给出活跃月数 / 跨度 / 累计次数 / 峰值时段一行摘要'],
    ['v3.7.13', '搜索与表单输入框不再被浏览器自动填充打扰：全站搜索框（歌曲 / 点歌 / 常唱 / 原唱）与「我要补充」表单统一关闭浏览器输入历史与自动填充（autocomplete=off + 打散字段名 + 关闭拼写纠正），密码管理器（LastPass / 1Password / Bitwarden / Dashlane）也不再往这些框里塞东西；输入、中文输入法、聚焦与重渲行为一切照旧'],
    ['v3.7.12', '顶栏小鸟 LOGO 垂直回正：原图上方自带约 30px 透明留白，居中后图标视觉偏下，现按实测值上移 5px 补偿，与品牌文字真正对齐（只做视觉位移，不影响顶栏布局）'],
    ['v3.7.11', '三项交互升级：歌曲详情页新增「← 返回」按钮，优先回到进入详情前的浏览页、直链打开时回歌曲列表；全站页面切换与弹层增加淡入过渡（reduced-motion 自动关闭）；原唱分类点击改为弹出详情卡片——渐变饰带、三项统计、代表曲 Top8 与「查看全部」，点歌名直达详情、ESC / 遮罩 / 关闭键均可关闭'],
    ['v3.7.10', '修复介绍词「结果」被拆到两行的问题：上一版的 balance 会在一行放得下时也强行拆成两行均衡，断点落在词语中间——现改为默认单行完整展示，窄屏需折行时启用 keep-all 只在标点后断行，任何词语都不会被拆开'],
    ['v3.7.9', '六处体验修复与打磨：点歌速览卡的皇冠改挂行尾，第二三名行首不再多出空位；修复搜索框在中文输入法下被截断的问题（组合输入期间不再整页重渲，选字上屏后才刷新结果）；修复观众/歌曲详情弹窗打开即滚到底部的问题，现在总是从内容顶部展示；歌曲详情页的头像印鉴从右上角（与装饰立绘重叠）移入信息行，成为「岁己SUI 演唱」署名徽标，与原唱并排、层级分明；页脚新增友情链接「岁己SUI应援站」（suiji.site）；标题与段落启用平衡断行，介绍词等短文本不再出现末行孤字'],
    ['v3.7.8', '主题策略调整：首次打开固定使用浅色主题，不再跟随系统 / 浏览器的深色偏好；手动切换与记忆不受影响，选择过深色的老访客依然保持深色'],
    ['v3.7.7', '全站新增浅色 / 深色主题切换：顶栏新增日月圆钮（独立于窄屏会整体隐藏的动作区，手机端常驻可点），点击即切换并写入 localStorage 永久记忆；未手动选择过的访客跟随系统偏好，且页面首帧前就写好主题属性，深色用户不会先闪一下白底。深色版面是同一套场刊版式的「深夜刊」——暖黑纸底、暖白墨字、绯红整体提亮保证对比度，藏青页脚 / 档案照 / 光环金等深色版面元素原样保留；散落各文件的硬编码颜色收拢为语义通道（随墨翻转的淡染、恒深阴影、恒深遮罩、随纸翻转的蒙层），打印时无论当前主题一律回到浅色纸面；画廊白底原画改挂恒浅卡纸衬底，multiply 印刷语言在深色墙上依然成立；洞察页 SVG 图表配色改为随主题翻转（次级曲线深色下改用发丝冰蓝）'],
    ['v3.7.6', '关于页新增「画廊」：四张岁己插画以装帧方式融入版面。三张白底原画不做键控抠图（主体银发与白底同色域，抠图必伤发丝与金环细线），预处理把近白噪声软钳为纯白后，用 multiply 混合模式把白底「印」进纸色页面——白底自然消失、翅尖以出血形式收在卡缘；夏日场景插画自带完整底色，沿用角色档案照的藏青装框语言。四张统一金线细框与图注，悬停轻抬升，响应式 4 → 2 → 1 列'],
    ['v3.7.5', '成就殿堂移除「一周年纪念」成就：原由点歌数据跨度 ≥ 365 天自动派生，与任何观众 / 解锁条件 / 奖励 / 独立成就计数均无关，现已删除其派生逻辑与随之产生的 start/end 死代码；成就殿堂改为仅含点歌之王 / 百首俱乐部 / 忠实观众三项。前端通用渲染与彩蛋（进入成就区视口撒彩纸）不受影响，成就本就是构建期从 raw 数据直接算出的列表，无需要清理的关联解锁 / 发放 / 进度逻辑'],
    ['v3.7.4', '点歌统计「月度点歌榜」的 👑 冠军标识改为只在「显著领先」时显示：原先凡与榜首同次数的观众全部戴冠，一个月里人人都是 1 次时 TOP 10 会整排顶着皇冠（2026-09 单月就有 12 个）。现在须三条同时成立 —— 唯一第一（并列则无人戴冠）、榜首 ≥ 2 次（只被点 1 次不算）、且显著领先（榜首 ≥ 2×次高 或 领先次高 ≥ 2 次）。于是「2 次 vs 其余各 1 次」是冠军，而「全员 1 次」「5 vs 4」「11 vs 11」都不是，该月一个皇冠都不显示；跨月冠军与「最近 15 天」沿用同一判定（前端不再自行重算），跨月冠军由 4 条收敛为 2 条，全站冠冕总数 48 → 11'],
    ['v3.7.3', '修复窄屏下极偶发的横向滚动条：首页「最近演出」「常唱金曲」、点歌页「点歌头部统计」等区块所在的网格，列宽原先写成裸 1fr —— 它的最小宽度等于内容宽度，内容一长就会把列轨道顶开（放大实验实测列宽可从 331px 被顶到 1120px），因此在 360px 视口下偶发撑出横向滚动条。现改用 minmax(0, 1fr) 把列宽锁死，同类写法（数字图块、页脚栏、点歌头部统计）一并加固；页面外观与排版无变化'],
    ['v3.7.2', '点歌统计页「点歌速览」的「点歌之王」卡片由只显示第一名改为按名次展示前三名：每行含名次徽标、昵称、累计点歌次数（第一名保留金冠）。数据直接取自站点「总榜」（次数降序 → 昵称）的头部三人，与页内总榜切换共用同一份数据与排序，不存在第二套口径'],
    ['v3.7.1', '修复「顶栏标签点了没反应」：弹层遮罩原先铺在顶栏之上，点导航的事件被遮罩接走（弹层只是被关掉、页面并不跳转）。现在把顶栏层级提到所有页面级浮层之上，弹层打开 / 点歌页彩蛋显示 / 播放器拖到最顶时，点标签都能正常跳转；同时弹层主动给顶栏让位，保证 ✕ 依旧可点'],
    ['v3.7.1', '修复窄屏导航够不到的问题：导航在窄屏靠横向滚动，但滚动条被隐藏，鼠标用户看不出可滚也滚不动（360px 时 8 个标签有 4 个完全点不到）。现在窄屏显示细滚动条；并把语言页锚点条的吸顶位置改为按顶栏实测高度对齐（不再写死，字体加载后也不会错位）'],
    ['v3.7', '首页右下角的「点歌速览」模块移除，改为「盲盒抽歌」：上方池子纵向自然滚动展示随机抽样的 24 首（每次打开都是新的一批），下方一键抽取，复用顶栏盲盒的滚轮动画与结果面板（歌名 / 原唱 / 语言 / 演唱次数 + 播放或去 B站搜）'],
    ['v3.7', '「点歌速览」迁至「点歌统计」页，并改为横向自然滚动带：点歌之王 / 最近点歌 / 常点歌曲 / 本月连续四组卡片循环经过，替代原来的圆点手动切换 —— 滚动是纯 CSS 的（无定时器），悬停暂停、尊重「减弱动效」偏好'],
    ['v3.6', '岁己符号系统上线：把「岁己」拆成一套可复用的图形符号（光环+四芒星 / 银喉长尾山雀 / 饼干 / 樱花 / 辣椒），统一收在 css/sui.css 一处维护，再按语义铺满全站 —— 每个页面标题区的大光环水印（逐页尺寸与倾角微差，由路由层统一注入，新增页面自动获得）、每个数据区块尾部的岁己注脚、所有空状态与清单空行的小鸟、返回顶部按钮上的栖枝小鸟（悬停振翅）、页脚新增角色署名条'],
    ['v3.6', '关于页新增「角色档案」：藏青档案照（半身立绘衬藏青渐变，金线细框）+ 官方设定表（种族 银喉长尾山雀 / 出道 2022.09.04 / 生日 2.05 / 粉丝名 饼干岁 / 口味 / 代表色 #87EAFF·#DA5D77 / 形象设计）与应援口号'],
    ['v3.5.1', '首页「点歌速览」行高稳定化：多个人名换行时不再把卡片撑高——轮播所有页共享同一锁定高度（取各页最大高度，字体就绪与窗口尺寸变化后自动重测），切换页面时页面总高全程恒定；同时单个「名字 + 附注」不再被拦腰拆行，人名保持完整可读'],
    ['v3.5', '左上角品牌位（小鸟 Logo + 「岁己SUI 歌单档案」）整块可点击，新标签页直达岁己的 B站个人空间（带 noopener noreferrer，悬停有轻微反馈）'],
    ['v3.5', '首页立绘随机轮换：每次打开或刷新从候选立绘清单（全身 / 短发 / Q 版）随机抽一张，同一会话内不与上一张重复；占位盒固定比例，切换不跳动，加载淡入，图片失效时自动退回默认立绘并保留光环与铭文'],
    ['v3.4', '点歌统计完整并入：原独立统计站的全部内容（最近 15 天 / 月·季·年·总榜 / 热门歌曲与常被一起点 / 观众喜好与新朋旧友 / 跨月冠军 / 成就殿堂 / 时间区间筛选 / 观众与歌曲详情 / CSV·JSON·Excel·PNG 导出 / 搜索彩蛋）迁入本站「点歌统计」页，并使用本站视觉体系重写；全站已不再指向外部统计站'],
    ['v3.4', '恢复自定义小鸟鼠标光标（仅在鼠标设备上启用，热区对齐翅膀，不影响触屏与性能）'],
    ['v3.3', '岁己视觉识别升级：首页主视觉换为 2023 形象双马尾全身立绘（透明背景人物立于舞台线，光环浮动，身后大光环水印，竖排金印铭文），歌曲详情页短发立绘从右上探出（印章叠盖），页脚小鸟吉祥物入驻，洞察图表配色统一至岁己身份色（瞳色绯红 / 贝雷藏青）'],
    ['v3.2', '岁己视觉识别系统：配色提取自立绘（瞳色绯红 / 贝雷藏青 / 光环金 / 发丝冰蓝 / 樱花粉），光环符号融入版式，藏青页脚与场刊照片式首页主视觉，歌曲详情页岁己印鉴，点歌之王 Q 版立绘；首页点歌速览改为 3 秒轮播（点歌之王 / 最近点歌 / 常点歌曲 / 本月连续，悬停暂停、圆点可切换）'],
    ['v3.1', '站点 LOGO 与顶栏品牌位更换为岁己的小鸟']
  ];

  var OLD_LOG = [
    ['2026-07-21', '修复更新日志展开后页面不自动滚动；移动端体验精修（防误触复制、搜索框 16px、安全区、横屏播放器、点按反馈等）'],
    ['2026-07-21', '移动端彻底重做：多断点（768/640/360）适配，歌单卡片式，控件全宽、图表与弹窗自适应'],
    ['2026-07-21', '播放器重构为可拖拽浮动小窗 + 放大/还原 + CRT 外框'],
    ['2026-07-07', '中文译名批量补全（280 首外语歌中 82 首新增公认中文译名）'],
    ['2026-06-23', '移动端 / 平板响应式优化'],
    ['2026-06-14', '角色插画背景层、自定义光标、favicon、语言锚点白屏修复、批量合并 30 对重复歌曲、艺术家与歌名审计'],
    ['基线', '四视角浏览 / 搜索高亮 / 多维排序筛选 / 流派标签 / 歌曲详情面板 / 数据洞察图表 / 歌单导出 / 盲盒抽歌 / 在线播放 / 日期悬浮提示 / 单击复制 / 我要补充 / 统计卡片筛选 / 点歌统计跳转']
  ];

  /* ═════════════════════════ 主渲染（v5 舞台版面） ═════════════════════════
     结构：黑场页头 → 01 角色档案 → 02 画廊 → 03 版权页 → 04 更新日志。

     更新日志有 62 条，全摊开会把页面拉到几万像素 —— 默认只给最近 8 条，
     其余收在「展开全部」后面（原来的功能一个没少，只是要先点一下）。 */
  var LOG_SHOW = 8;

  /* ═══════ 年轮：一年长一层 ═══════
     「岁」就是年轮，所以这里不是随便画的同心圆。用的是真实的树轮模型：
     **每年长一层，那一层的厚度＝那年唱了多少次**，半径逐层累加。
     第一版按「半径 ∝ 次数」画，结果 2022（483）与 2026（465）几乎重合、
     2024（705）与 2025（652）也叠在一起 —— 五年挤成三个圈，像靶心。
     换成累加厚度后：483 / 1,140 / 705 / 652 / 465 变成五条清晰的年层，
     厚的那年是 2023（她唱得最多的一年），一眼就能看出来。
     数据口径与全站一致：D.dayIndex() 里每天的歌名数加起来，就是那年的演唱次数。 */
  function archiveRings(D) {
    var idx = D.dayIndex(), days = D.dayList(), map = {}, years = [];
    days.forEach(function (d) {
      var y = d.slice(0, 4), n = (idx[d] || []).length;
      if (!map[y]) { map[y] = 0; years.push(y); }
      map[y] += n;
    });
    if (years.length < 2) return '';
    var max = 0;
    years.forEach(function (y) { if (map[y] > max) max = map[y]; });

    var CX = 130, CY = 130, R0 = 18, RMAX = 112;
    var total = 0;
    years.forEach(function (y) { total += map[y]; });
    var cum = 0;
    var items = years.map(function (y, i) {
      var band = total ? (RMAX - R0) * map[y] / total : 0;
      cum += band;
      return {
        y: y, n: map[y], i: i,
        /* 半径逐层累加：这一圈画在「这一层的终点」上 */
        r: Math.round(cum * 10) / 10,
        /* 这一层的厚度 —— 层越厚，环线越实 */
        w: Math.round(band * 10) / 10
      };
    });

    /* 一条从圆心指向右上的「量尺」：虚线 + 每穿过一圈留一道短刻度。
       这是年轮断代（dendrochronology）的读法，也是这张图唯一的「说明文字」。 */
    var ang = -62 * Math.PI / 180, ux = Math.cos(ang), uy = Math.sin(ang);
    var axis = '<line class="rgs-axis" x1="' + CX + '" y1="' + CY + '" x2="' +
      (CX + ux * RMAX * 1.14).toFixed(1) + '" y2="' + (CY + uy * RMAX * 1.14).toFixed(1) + '"/>';
    var ticks = items.map(function (it) {
      var px = CX + ux * (R0 + it.r), py = CY + uy * (R0 + it.r), tx = -uy * 4.5, ty = ux * 4.5;
      return '<line class="rgs-tick" x1="' + (px - tx).toFixed(1) + '" y1="' + (py - ty).toFixed(1) +
        '" x2="' + (px + tx).toFixed(1) + '" y2="' + (py + ty).toFixed(1) + '"/>';
    }).join('');
    /* 环是「铅笔画」：越靠外越新、也越清楚，最外一圈是正在长的这一层。
       底下一枚极淡的实心圆做「木质的体」，只画线会读成雷达靶。 */
    var rings = items.map(function (it, i) {
      var last = i === items.length - 1;
      return '<circle class="rgs-ring" cx="130" cy="130" r="' + (R0 + it.r) + '" style="stroke-opacity:' +
        (last ? 0.72 : 0.44) + ';stroke-width:' + (last ? 1.5 : (it.w > 18 ? 1.2 : 1)) + '"/>';
    }).join('');
    var field = '<circle class="rgs-field" cx="130" cy="130" r="' + RMAX + '"/>';

    /* 停在外圈上的小鸟：年轮是树，鸟栖在树上 —— 整套纹样里唯一「有角色」的一笔。
       位置按外圈半径算（-30° 处），脚正好踩在线上；不画第二只，不复制到别处。 */
    var perchAng = -30 * Math.PI / 180;
    /* 注意：踩的是「最外那圈画出来的线」—— R0 + 最后一层的累计半径，
       不是 RMAX（RMAX 只是给累加用的目标值，两者差一个 R0）。 */
    var perchR = R0 + items[items.length - 1].r;
    var perchX = 130 + Math.cos(perchAng) * perchR, perchY = 130 + Math.sin(perchAng) * perchR;
    var perch = '<i class="sui-bird rgs-perch" aria-hidden="true" style="left:' +
      (perchX / 260 * 100).toFixed(2) + '%;top:' + (perchY / 260 * 100).toFixed(2) + '%"></i>';

    return '<div class="sui-ringsig">' +
      '<figure class="rgs-fig">' + perch +
      '<svg class="rgs-svg" viewBox="0 0 260 260" role="img" aria-label="' +
        esc('年轮：' + items.map(function (it) { return it.y + ' 年 ' + it.n + ' 次'; }).join('，')) +
        '"><g>' + field + axis + ticks +
        '<circle class="rgs-inner" cx="130" cy="130" r="' + R0 + '" style="stroke-opacity:.30"/>' + rings + '</g>' +
        '<circle class="rgs-core" cx="130" cy="130" r="3"/></svg></figure>' +
      '<div class="rgs-body">' +
      '<p class="rgs-kicker">ARCHIVE RINGS <em>/ 年轮</em></p>' +
      '<p class="rgs-lede">「岁」是年轮。一年长一圈 —— 那一圈有多厚，就是那年她唱了多少。</p>' +
      '<ul class="rgs-years">' + items.map(function (it) {
        return '<li><b>' + esc(it.y) + '</b><i>' + D.fmtInt(it.n) + ' 次</i></li>';
      }).join('') + '</ul>' +
      '<p class="rgs-foot"><i class="sui-bird" aria-hidden="true"></i>' +
      '<span>按演出记录逐年统计，同一天的每一首都算一次；最外圈是 2026，也就是还在长的这一层。</span></p>' +
      '</div></div>';
  }

  function render(params, container) {
    var D = window.SUIDomain;
    var S = window.SUI.songs.stats;

    /* 更新日志是手写的，历史条目里夹着 **重点** 这种 Markdown 强调 —— 以前直接 esc
       出去，页面上就直愣愣印着四个星号。这里在转义之后再把成对星号换成 <b>：
       转义先行，所以 <b> 只可能来自这条规则，正文里的尖括号仍然安全。 */
    function logRows(list) {
      return list.map(function (e) {
        return '<li><span class="cl-date">' + esc(e[0]) + '</span><span class="cl-text">' +
          esc(e[1]).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>') + '</span></li>';
      }).join('');
    }

    var rest = CHANGELOG.length - LOG_SHOW;

    container.innerHTML =
      P.head({
        no: 'ARCHIVE 08 / 08',
        kicker: 'COLOPHON',
        cn: '关于本站',
        en: 'COLOPHON',
        sub: '一份持续更新的歌单档案',
        stats: [
          { v: D.fmtInt(S.total), k: '首收录' },
          { v: D.fmtInt(S.performances), k: '次演唱' }
        ],
        anchor: {
          v: D.fmtInt(S.days), count: S.days, unit: '场演出',
          sub: S.first.slice(0, 7).replace('-', '.') + ' — ' + S.last.slice(0, 7).replace('-', '.')
        },
        lede: '为虚拟主播<a class="il" href="https://space.bilibili.com/1954091502" target="_blank" rel="noopener">岁己SUI</a>建立的完整歌单档案。<br>' +
          '收录每一次演唱、每一首歌的演出历史与 B站录播片段，并集成了 2024 年 6 月以来的点歌互动数据。',
        actions: [
          { label: '项目源码 ↗', href: 'https://github.com/Tsingyun/sui-song-list-new' },
          { label: '提交歌曲补充 ↗', href: 'https://github.com/Tsingyun/sui-song-list-new/issues/new?labels=contribution,song-data' }
        ]
      }) +

      '<div class="pg-main">' +

      /* ── 01 角色档案：本站唯一的「岁己本人出场」板块，设定均取自官方资料 ── */
      '<section class="pg-sec" id="ab-profile">' +
      P.sec('01', 'CHARACTER FILE', '角色档案') +
      '<div class="sui-profile">' +
      '<div class="sui-profile-grid">' +
      '<figure class="sui-profile-photo">' +
      '<img src="assets/sui-portrait.webp" alt="岁己SUI 半身立绘" width="480" height="720" loading="lazy" decoding="async">' +
      '<figcaption>SUI · VirtuaReal 第十七期生</figcaption>' +
      '</figure>' +
      '<div class="sui-profile-body">' +
      '<p class="sui-profile-intro">原本是一只想要早起叫醒人类的小鸟，' +
      '结果因为自己也起不来，索性变成了人类。</p>' +
      '<dl class="sui-profile-table">' +
      '<div><dt>种族</dt><dd><i class="sui-bird" aria-hidden="true"></i>银喉长尾山雀</dd></div>' +
      '<div><dt>出道</dt><dd>2022 年 9 月 4 日</dd></div>' +
      '<div><dt>生日</dt><dd>2 月 5 日 · 水瓶座</dd></div>' +
      '<div><dt>粉丝名</dt><dd><i class="sui-cookie" aria-hidden="true"></i>饼干岁</dd></div>' +
      '<div><dt>偏好</dt><dd><i class="sui-chili" aria-hidden="true"></i>超辣火锅与辣椒，三餐无辣不欢</dd></div>' +
      '<div><dt>代表色</dt><dd class="sui-profile-colors">' +
      '<span class="sui-swatch" style="background:#87EAFF"></span><span class="mono">#87EAFF</span>' +
      '<span class="sui-swatch" style="background:#DA5D77"></span><span class="mono">#DA5D77</span></dd></div>' +
      '<div><dt>形象设计</dt><dd>Yukizawa 雪泽</dd></div>' +
      '</dl>' +
      '<p class="sui-profile-quote">「可以邀请你跟我一起飞行吗？人类不会飞的话，我悄悄载你！」</p>' +
      '<p class="sui-profile-from">以上设定摘自岁己公开资料；本页其余内容均为本站对演唱数据的整理。</p>' +
      '</div></div>' +
      archiveRings(D) +
      '</div>' +
      '</section>' +

      /* ── 02 画廊：四张插画的装帧式陈列。白底原画不做键控抠图（主体银发与白底
         同色域，抠图必伤发丝与金环细线），预处理钳白后以 multiply「印刷」进
         纸色页面；场景插画自带底色，直接装框。 ── */
      '<section class="pg-sec" id="ab-gallery">' +
      P.sec('02', 'GALLERY', '画廊') +
      '<div class="sui-gallery">' +
      '<div class="sui-gallery-grid">' +
      '<figure class="sui-gallery-item sui-gallery-item--blend">' +
      '<img src="assets/sui-gallery-ribbon.webp" alt="岁己SUI 插画：金枝光环与红缎带双马尾" width="720" height="1024" loading="lazy" decoding="async">' +
      '<figcaption>01 · 金枝与缎带</figcaption>' +
      '</figure>' +
      '<figure class="sui-gallery-item sui-gallery-item--blend">' +
      '<img src="assets/sui-gallery-smile.webp" alt="岁己SUI 插画：簪花微笑" width="720" height="1024" loading="lazy" decoding="async">' +
      '<figcaption>02 · 花与笑靥</figcaption>' +
      '</figure>' +
      '<figure class="sui-gallery-item sui-gallery-item--blend">' +
      '<img src="assets/sui-gallery-heart.webp" alt="岁己SUI 插画：悄悄比心" width="720" height="1024" loading="lazy" decoding="async">' +
      '<figcaption>03 · 悄悄比心</figcaption>' +
      '</figure>' +
      /* 场景插画：自带星空底色，不参与 multiply，直接装框 */
      '<figure class="sui-gallery-item">' +
      '<img src="assets/sui-gallery-star.webp" alt="岁己SUI 插画：星夜军装与金枝光环" width="720" height="1024" loading="lazy" decoding="async">' +
      '<figcaption>04 · 星夜盛装</figcaption>' +
      '</figure>' +
      '</div></div>' +
      '</section>' +

      /* ── 03 版权页 ── */
      '<section class="pg-sec" id="ab-colophon">' +
      P.sec('03', 'COLOPHON', '版权页') +
      '<div class="about-cols"><div class="about-block">' +
      '<h3>这是什么</h3>' +
      '<p>为虚拟主播<a class="il" href="https://space.bilibili.com/1954091502" target="_blank" rel="noopener">岁己SUI</a>建立的完整歌单档案：' +
      '收录每一次演唱、每一首歌的演出历史与B站录播片段，并集成了 2024 年 6 月以来的点歌互动数据。' +
      '本站为 v3.0 全新重制版 —— 数据与功能继承自历代版本，页面结构、视觉系统与交互完全重新设计。</p>' +

      '<h3>数据来源</h3>' +
      '<ul>' +
      '<li>歌曲基础数据：<a class="il" href="https://www.suijisui.space" target="_blank" rel="noopener">suijisui.space</a>（GitHub: <a class="il" href="https://github.com/PQL87/sui-song-list" target="_blank" rel="noopener">PQL87/sui-song-list</a>）</li>' +
      '<li>演唱日期：suijisui.space + 本地统计表（2024-06 起以本地表为准）</li>' +
      '<li>录播片段：岁己SUI 的 B站投稿合集（标题归一化多策略匹配）</li>' +
      '<li>点歌数据：直播间点歌记录（原 sui-song-stats 项目，2026-09 已完整并入本站「点歌统计」）</li>' +
      '<li>角色设定（仅「角色档案」板块）：岁己SUI 应援站与公开资料</li>' +
      '</ul>' +

      '<h3>数据怎么更新</h3>' +
      '<p>在 GitHub 网页上编辑 <code class="mono">data/song_data.json</code> 并提交，Actions 会自动重建网站；' +
      '本地可用 <code class="mono">python -X utf8 scripts/add_songs.py --name 歌名 --date 日期</code> 快速加歌。' +
      '网站为纯静态单文件，构建零第三方依赖。</p>' +

      '<h3>统计口径</h3>' +
      '<ul>' +
      '<li>常唱 = 演唱 ≥5 次；偶尔 = 2–4 次；仅唱一次 = 1 次</li>' +
      '<li>点歌占比：完整榜单向下取整、末项补齐余数，总和严格 100%</li>' +
      '<li>🔥 连续点歌：月内同观众在连续的「有点歌日」均点歌；纯主播日透明不中断；数量 = 连续场次 − 1</li>' +
      '<li>观众等级：Lv.1–5（1/11/31/61/100 次为界）</li>' +
      '</ul>' +
      '</div>' +

      '<div class="about-block">' +
      '<h3>链接</h3>' +
      '<div class="link-list">' +
      '<a href="#/requests">点歌统计<span class="mono">REQUESTS</span></a>' +
      '<a class="il" href="https://space.bilibili.com/1954091502" target="_blank" rel="noopener">岁己SUI 的 B站主页<span class="mono">BILIBILI</span></a>' +
      '<a href="https://github.com/Tsingyun/sui-song-list-new" target="_blank" rel="noopener">项目源码<span class="mono">GITHUB</span></a>' +
      '<a href="https://github.com/Tsingyun/sui-song-list-new/issues/new?labels=contribution,song-data" target="_blank" rel="noopener">提交歌曲补充<span class="mono">ISSUE</span></a>' +
      '</div>' +
      '<h3>协议</h3>' +
      '<p>MIT License。本项目（含全部源码、数据及资源）完全开源，可自由使用。</p>' +
      '<h3>致谢</h3>' +
      '<p>岁己SUI 以及所有记录、整理、补充数据的粉丝们 —— 小岁小岁我们喜欢你。</p>' +
      '</div></div>' +
      '</section>' +

      /* ── 04 更新日志 ── */
      '<section class="pg-sec" id="ab-log">' +
      P.sec('04', 'CHANGELOG', '更新日志') +
      '<div class="about-cols"><div class="about-block">' +
      '<h3>本站（新站）</h3>' +
      '<ul class="chlog">' + logRows(CHANGELOG.slice(0, LOG_SHOW)) + '</ul>' +
      (rest > 0
        ? '<div id="chlogRest" hidden><ul class="chlog">' + logRows(CHANGELOG.slice(LOG_SHOW)) + '</ul></div>' +
          '<button type="button" class="req-expand" id="chlogExpand">展开全部（共 ' + CHANGELOG.length + ' 条）▼</button>'
        : '') +
      '</div>' +
      '<div class="about-block">' +
      '<h3>历代界面</h3>' +
      '<ul class="chlog">' + logRows(OLD_LOG) + '</ul>' +
      '</div></div>' +
      '</section>' +
      '</div>';

    /* 更新日志展开 / 收起 */
    var exp = container.querySelector('#chlogExpand');
    if (exp) {
      exp.addEventListener('click', function () {
        var box = container.querySelector('#chlogRest');
        var open = box.hidden;
        box.hidden = !open;
        exp.textContent = open ? '收起 ▲' : '展开全部（共 ' + CHANGELOG.length + ' 条）▼';
      });
    }

    FX.countAll(container);
    FX.reveal(container, '.sui-profile, .sui-gallery-item, .about-cols');
  }

  C.registerView('about', { title: '关于', stage: true, render: render });
})();
