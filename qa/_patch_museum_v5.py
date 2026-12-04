# -*- coding: utf-8 -*-
"""S6 · 音乐馆：把「档案室黄铜」换成 v5 的绯红 + 纸面档案卡。

每条替换断言命中恰好 1 次；MISS / AMBIG 直接退出，不做部分写入。
"""
import io
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(ROOT, 'scripts', 'sitegen', 'assets', 'css', 'museum.css')

src = io.open(CSS, encoding='utf-8').read()
n_total = 0


def sub(old, new, label):
    global src, n_total
    n = src.count(old)
    if n != 1:
        print('  ✗ %-34s 命中 %d 次（应为 1）' % (label, n))
        sys.exit(1)
    src = src.replace(old, new)
    n_total += 1
    print('  ✓ %s' % label)


# ══════════════ 1. token 块：加纸面档案卡 token，强调色改绯红 ══════════════
sub(
    """  --mu-brass: #d9b36c;
  --mu-panel: #141210;
""",
    """  /* 强调色 = 绯红（黑场上的提亮版）。语义只有三个：当前 / 选中 / 播放中。
     全站唯一的强调色 —— 这里以前是「档案室黄铜」，和 v5 的金色（稀有 / 精选 /
     之最）撞语义，也和内页的绯红不是同一个色，扫一遍就看得出来是另一套。 */
  --mu-accent: #d9544a;
  --mu-accent-rgb: 217, 84, 74;

  /* 详情面板是一张**纸面档案卡**：黑场舞台上唯一一块纸。
     固定浅色，不跟主题翻转 —— 音乐馆整屏恒定是黑场 + 一张纸，
     切主题时这里的对比关系不会突然变样。 */
  --mu-paper: #f6f3eb;
  --mu-paper-rgb: 246, 243, 235;
  --mu-paper-2: #fbf9f4;
  --mu-paper-ink: #151513;
  --mu-paper-ink-2: #55524c;
  --mu-paper-ink-3: #8b8882;
  --mu-paper-line: rgba(21, 21, 19, .20);
  --mu-paper-line-2: rgba(21, 21, 19, .10);
  --mu-paper-accent: #ae3132;      /* 纸面上的绯红用深一档（浅色主题值） */
  --mu-paper-accent-rgb: 174, 49, 50;
""",
    'token 块',
)

# ══════════════ 2. 顶栏 kicker / 标题 v5 化 ══════════════
sub(
    """.museum-kicker {
  margin: 0 0 .35rem;
  display: flex;
  align-items: center;
  gap: .6rem;
  font-family: var(--mono);
  font-size: .625rem;
  letter-spacing: .26em;
  text-transform: uppercase;
  color: rgba(217, 179, 108, .82);
}
.museum-title {
  margin: 0;
  font-family: var(--serif);
  font-size: clamp(1.15rem, 2.1vw, 1.6rem);
  font-weight: 600;
  letter-spacing: .01em;
  color: #f6f1e6;
}
.museum-title em {
  font-style: normal;
  color: var(--mu-dim);
  margin-left: .3em;
}
""",
    """.museum-kicker {
  margin: 0 0 .55rem;
  display: flex;
  align-items: center;
  gap: .7rem;
  font-family: var(--display);
  font-size: .625rem;
  letter-spacing: .26em;
  text-transform: uppercase;
  color: var(--mu-dim);
  animation: muFade .7s var(--ease-out) both;
}
.museum-kicker b { font-weight: 500; color: var(--gold); }
.museum-kicker i {
  flex: 0 0 30px;
  height: 1px;
  background: var(--mu-line);
}

/* 标题沿用首页 / 内页的签名：实色一行 + 描边一行。
   音乐馆的「页头」是整屏三维舞台本身，所以字号压到工具栏尺度，不抢封面。 */
.museum-title {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 .5em;
  font-family: var(--display);
  font-weight: 900;
  line-height: 1;
  letter-spacing: -.01em;
  color: var(--mu-ink);
}
.museum-title .t-line,
.museum-title .t-stroke {
  font-size: clamp(1.2rem, 2.3vw, 1.85rem);
  white-space: nowrap;
  animation: muRise .95s var(--ease-expo) both;
}
.museum-title .t-line { animation-delay: 70ms; }
.museum-title .t-stroke {
  animation-delay: 190ms;
  color: transparent;
  -webkit-text-stroke: 1px var(--mu-dim);
}

/* 顶栏其余部分错峰入场，与内页页头同一套节奏 */
.museum-tools { animation: muFade .7s var(--ease-out) both; animation-delay: 150ms; }
.museum-cats { animation: muFade .7s var(--ease-out) both; animation-delay: 260ms; }
@keyframes muFade {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: none; }
}
@keyframes muRise {
  from { opacity: 0; transform: translateY(.42em) rotate(1.4deg); filter: blur(5px); }
  to { opacity: 1; transform: none; filter: none; }
}
""",
    '顶栏 kicker + 标题',
)

sub('  border-color: rgba(217, 179, 108, .7);\n', '  border-color: rgba(var(--mu-accent-rgb), .7);\n', '搜索框 focus 描边')
sub(
    '.museum-back:hover { color: #fff; border-color: rgba(217, 179, 108, .55); }',
    '.museum-back:hover { color: #fff; border-color: rgba(var(--mu-accent-rgb), .55); }',
    '返回按钮 hover',
)

# ══════════════ 3. 分类 tab：编号 + 绯红激活 ══════════════
sub(
    """.mu-cat em {
  font-family: var(--mono);
  font-style: normal;
  font-size: .625rem;
  color: rgba(241, 235, 223, .22);
  transition: color var(--dur);
}
.mu-cat::after {
  content: '';
  position: absolute;
  left: .8rem; right: .8rem; bottom: .12rem;
  height: 1px;
  background: var(--mu-brass);
  transform: scaleX(0);
  transition: transform .22s var(--ease);
}
.mu-cat:hover { color: var(--mu-ink); }
.mu-cat.active { color: var(--mu-brass); }
.mu-cat.active em { color: rgba(217, 179, 108, .6); }
.mu-cat.active::after { transform: scaleX(1); }
""",
    """.mu-cat i,
.mu-cat em {
  font-family: var(--mono);
  font-style: normal;
  font-size: .625rem;
  color: rgba(241, 235, 223, .22);
  transition: color var(--dur);
}
.mu-cat i { letter-spacing: .08em; }
.mu-cat::after {
  content: '';
  position: absolute;
  left: .8rem; right: .8rem; bottom: .12rem;
  height: 1px;
  background: var(--mu-accent);
  transform: scaleX(0);
  transition: transform .22s var(--ease);
}
.mu-cat:hover { color: var(--mu-ink); }
.mu-cat:focus-visible { outline: 1px solid var(--mu-accent); outline-offset: 3px; }
.mu-cat.active { color: var(--mu-accent); }
.mu-cat.active i { color: var(--mu-accent); }
.mu-cat.active em { color: rgba(var(--mu-accent-rgb), .6); }
.mu-cat.active::after { transform: scaleX(1); }
""",
    '分类 tab',
)

sub('  color: rgba(217, 179, 108, .88);\n', '  color: rgba(var(--mu-accent-rgb), .88);\n', '状态行计数')
sub('  border-top-color: var(--mu-brass);\n', '  border-top-color: var(--mu-accent);\n', '加载圈')

# ══════════════ 4. 详情面板 → 纸面档案卡 ══════════════
sub(
    """/* ─────────────── 详情面板 ───────────────
   实色哑光 + 1px 细线。不用 backdrop-filter：那既是「到处玻璃」，
   也是每帧一次全屏模糊，开着详情滚动时很吃性能。 */
.mu-detail {
  position: absolute;
  top: 4.6rem;
  right: clamp(1rem, 3vw, 2.6rem);
  bottom: 5.4rem;
  z-index: 9;
  width: min(370px, 34vw);
  display: flex;
  flex-direction: column;
  padding: 1.4rem 1.4rem 1rem;
  border: 1px solid var(--mu-line);
  border-radius: 3px;
  background: var(--mu-panel);
  box-shadow: 0 24px 60px rgba(0, 0, 0, .5);
  opacity: 0;
  transform: translateX(16px);
  transition: opacity .3s var(--ease), transform .3s var(--ease);
  overflow: hidden;
}
.mu-detail.open { opacity: 1; transform: none; }
/* 打开时会把焦点移进面板（否则跨域播放器会把键盘吃掉），不要默认 focus 描边 */
.mu-detail:focus,
.mu-detail:focus-visible { outline: none; }
.museum.is-detail .museum-status { opacity: 0; transition: opacity .2s; }

.mu-detail-x {
  position: absolute;
  top: .7rem; right: .7rem;
  z-index: 2;
  width: 30px; height: 30px;
  display: grid; place-items: center;
  border: 1px solid var(--mu-line);
  border-radius: 2px;
  background: transparent;
  color: var(--mu-dim);
  font-size: 16px; line-height: 1;
  cursor: pointer;
  transition: color var(--dur), border-color var(--dur);
}
.mu-detail-x:hover { color: #fff; border-color: rgba(217, 179, 108, .6); }

.mu-detail::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: 0;
  height: 36px;
  pointer-events: none;
  background: linear-gradient(to top, var(--mu-panel), rgba(20, 18, 16, 0));
}
.mu-detail-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: .3rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(241, 235, 223, .2) transparent;
}
.mu-detail-scroll::-webkit-scrollbar { width: 4px; }
.mu-detail-scroll::-webkit-scrollbar-thumb {
  background: rgba(241, 235, 223, .18); border-radius: 2px;
}
""",
    """/* ─────────────── 详情面板 ───────────────
   一张**纸面档案卡**：黑场舞台上唯一的一块纸（v5 的「黑 → 纸 → 黑」在单屏里的
   浓缩）。明度差就是它的层级 —— 不靠阴影堆叠，也不用 backdrop-filter：
   那既是「到处玻璃」，也是每帧一次全屏模糊，开着详情滚动时很吃性能。 */
.mu-detail {
  position: absolute;
  top: 4.6rem;
  right: clamp(1rem, 3vw, 2.6rem);
  bottom: 5.4rem;
  z-index: 9;
  width: min(380px, 34vw);
  display: flex;
  flex-direction: column;
  padding: 1.5rem 1.4rem 1rem;
  background: var(--mu-paper);
  color: var(--mu-paper-ink);
  box-shadow: 0 24px 60px rgba(0, 0, 0, .55);
  opacity: 0;
  transform: translateX(18px);
  transition: opacity .32s var(--ease), transform .32s var(--ease-expo);
  overflow: hidden;
}
.mu-detail.open { opacity: 1; transform: none; }
/* 顶上一条绯红线 = 「这是当前选中的那张」的语义标记 */
.mu-detail::before {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 0;
  z-index: 3;
  height: 2px;
  background: var(--mu-paper-accent);
}
/* 打开时会把焦点移进面板（否则跨域播放器会把键盘吃掉），不要默认 focus 描边 */
.mu-detail:focus,
.mu-detail:focus-visible { outline: none; }
.museum.is-detail .museum-status { opacity: 0; transition: opacity .2s; }

.mu-detail-x {
  position: absolute;
  top: .8rem; right: .8rem;
  z-index: 2;
  width: 30px; height: 30px;
  display: grid; place-items: center;
  border: 1px solid var(--mu-paper-line);
  background: transparent;
  color: var(--mu-paper-ink-3);
  font-size: 16px; line-height: 1;
  cursor: pointer;
  transition: color var(--dur), border-color var(--dur);
}
.mu-detail-x:hover { color: var(--mu-paper-ink); border-color: var(--mu-paper-ink); }
.mu-detail-x:focus-visible { outline: 1px solid var(--mu-paper-accent); outline-offset: 2px; }

.mu-detail::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: 0;
  height: 36px;
  pointer-events: none;
  background: linear-gradient(to top, var(--mu-paper), rgba(var(--mu-paper-rgb), 0));
}
.mu-detail-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: .3rem;
  scrollbar-width: thin;
  scrollbar-color: rgba(21, 21, 19, .24) transparent;
}
.mu-detail-scroll::-webkit-scrollbar { width: 4px; }
.mu-detail-scroll::-webkit-scrollbar-thumb {
  background: rgba(21, 21, 19, .22);
}
""",
    '详情面板外框',
)

sub(
    """.mu-cover {
  flex: 0 0 112px;
  width: 112px;
  aspect-ratio: 1;
  border-radius: 2px;
  overflow: hidden;
  background: #0d0c0b;
}""",
    """.mu-cover {
  flex: 0 0 112px;
  width: 112px;
  aspect-ratio: 1;
  overflow: hidden;
  background: #e6e1d6;
  box-shadow: 0 1px 0 var(--mu-paper-line), 0 8px 20px rgba(21, 21, 19, .14);
}""",
    '封面底座',
)

sub(
    """  color: rgba(217, 179, 108, .72);
}
.mu-title {
  margin: 0;
  font-family: var(--serif);
  font-size: 1.5rem;
  line-height: 1.28;
  font-weight: 600;
  color: #f8f3e8;
  word-break: break-word;
}
.mu-trans {
  margin: .4rem 0 0;
  font-size: var(--fs-sm);
  color: var(--mu-faint);
  line-height: 1.5;
}
.mu-byline {
  margin: .85rem 0 0;
  font-size: var(--fs-md);
  color: rgba(241, 235, 223, .8);
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem;
}
.mu-artist span {
  font-family: var(--mono);
  font-size: .625rem;
  letter-spacing: .1em;
  color: var(--mu-faint);
  margin-right: .4rem;
}
.mu-dot { color: rgba(241, 235, 223, .25); }
.mu-lang {
  font-family: var(--mono);
  font-size: .6875rem;
  padding: .1rem .4rem;
  border: 1px solid var(--mu-line);
  border-radius: 2px;
  color: var(--mu-dim);
}

.mu-tags { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .75rem; }
.mu-tag {
  font-size: .6875rem;
  padding: .15rem .5rem;
  border: 1px solid var(--mu-line);
  border-radius: 2px;
  color: var(--mu-dim);
}
""",
    """  color: var(--mu-paper-accent);
}
.mu-title {
  margin: 0;
  font-family: var(--display);
  font-size: 1.5rem;
  line-height: 1.24;
  font-weight: 700;
  color: var(--mu-paper-ink);
  word-break: break-word;
}
.mu-trans {
  margin: .4rem 0 0;
  font-size: var(--fs-sm);
  color: var(--mu-paper-ink-3);
  line-height: 1.5;
}
.mu-byline {
  margin: .85rem 0 0;
  font-size: var(--fs-md);
  color: var(--mu-paper-ink-2);
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem;
}
.mu-artist span {
  font-family: var(--mono);
  font-size: .625rem;
  letter-spacing: .1em;
  color: var(--mu-paper-ink-3);
  margin-right: .4rem;
}
.mu-dot { color: rgba(21, 21, 19, .25); }
.mu-lang {
  font-family: var(--mono);
  font-size: .6875rem;
  padding: .1rem .4rem;
  border: 1px solid var(--mu-paper-line);
  color: var(--mu-paper-ink-2);
}

.mu-tags { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .75rem; }
.mu-tag {
  font-size: .6875rem;
  padding: .15rem .5rem;
  border: 1px solid var(--mu-paper-line);
  color: var(--mu-paper-ink-2);
}
""",
    '详情文字层',
)

sub(
    """  border-top: 1px solid var(--mu-line);
  border-bottom: 1px solid var(--mu-line);
}
.mu-stats div { display: flex; flex-direction: column; gap: .22rem; }
.mu-stats dt {
  font-family: var(--mono);
  font-size: .625rem;
  letter-spacing: .1em;
  color: var(--mu-faint);
}
.mu-stats dd {
  margin: 0;
  font-family: var(--mono);
  font-size: .75rem;
  letter-spacing: -.01em;
  color: rgba(241, 235, 223, .92);
""",
    """  border-top: 1px solid var(--mu-paper-ink);
  border-bottom: 1px solid var(--mu-paper-line);
}
.mu-stats div { display: flex; flex-direction: column; gap: .22rem; }
.mu-stats dt {
  font-family: var(--mono);
  font-size: .625rem;
  letter-spacing: .1em;
  color: var(--mu-paper-ink-3);
}
.mu-stats dd {
  margin: 0;
  font-family: var(--mono);
  font-size: .75rem;
  letter-spacing: -.01em;
  color: var(--mu-paper-ink);
""",
    '统计条',
)

sub(
    """  letter-spacing: .06em;
  color: var(--mu-dim);
}
.mu-rec-count {
  font-family: var(--mono);
  font-size: .625rem;
  color: var(--mu-faint);
}""",
    """  letter-spacing: .06em;
  color: var(--mu-paper-ink-2);
}
.mu-rec-count {
  font-family: var(--mono);
  font-size: .625rem;
  color: var(--mu-paper-ink-3);
}""",
    '记录表头',
)

sub(
    """  border-bottom: 1px solid rgba(241, 235, 223, .06);
  background: transparent;
  color: rgba(241, 235, 223, .72);
  font-family: var(--mono);
  font-size: var(--fs-sm);
  text-align: left;
  cursor: default;
  transition: color var(--dur), background var(--dur);
}
.mu-rec.is-playable { cursor: pointer; }
.mu-rec.is-playable:hover {
  color: #fff;
  background: rgba(217, 179, 108, .07);
}
.mu-rec-act { font-size: .6875rem; color: rgba(217, 179, 108, .85); }
.mu-rec:disabled { color: rgba(241, 235, 223, .38); }
.mu-rec:disabled .mu-rec-act { color: rgba(241, 235, 223, .2); }
.mu-rec-empty {
  padding: .6rem 0;
  font-size: var(--fs-sm);
  color: var(--mu-faint);
}

.mu-actions { margin: 1.1rem 0 .4rem; }
.mu-open-song {
  width: 100%;
  justify-content: center;
  border-color: var(--mu-line);
  color: rgba(241, 235, 223, .82);
}
.mu-open-song:hover { border-color: rgba(217, 179, 108, .55); color: #fff; }
""",
    """  border-bottom: 1px solid var(--mu-paper-line-2);
  background: transparent;
  color: var(--mu-paper-ink-2);
  font-family: var(--mono);
  font-size: var(--fs-sm);
  text-align: left;
  cursor: default;
  transition: color var(--dur), background-color var(--dur), padding-left var(--dur);
}
.mu-rec.is-playable { cursor: pointer; }
.mu-rec.is-playable:hover {
  color: var(--mu-paper-ink);
  background: rgba(var(--mu-paper-accent-rgb), .06);
  padding-left: .35rem;
}
.mu-rec:focus-visible { outline: 1px solid var(--mu-paper-accent); outline-offset: 2px; }
.mu-rec-act { font-size: .6875rem; color: var(--mu-paper-accent); }
.mu-rec:disabled { color: rgba(21, 21, 19, .34); }
.mu-rec:disabled .mu-rec-act { color: rgba(21, 21, 19, .2); }
.mu-rec-empty {
  padding: .6rem 0;
  font-size: var(--fs-sm);
  color: var(--mu-paper-ink-3);
}

.mu-actions { margin: 1.1rem 0 .4rem; }
.mu-open-song {
  width: 100%;
  justify-content: center;
  border-color: var(--mu-paper-ink);
  color: var(--mu-paper-ink);
}
.mu-open-song:hover {
  border-color: var(--mu-paper-accent);
  background: var(--mu-paper-accent);
  color: var(--mu-paper);
}
""",
    '演唱记录行 + 跳转按钮',
)

# ══════════════ 5. 窄屏 / 减少动效 ══════════════
sub(
    """@media (max-width: 900px) {
  .museum-stage { inset: 5.2rem 0 5.8rem 0; }
  .museum-title em { display: none; }
  .museum-hint { display: none; }""",
    """@media (max-width: 900px) {
  .museum-stage { inset: 5.2rem 0 5.8rem 0; }
  .museum-title .t-stroke { display: none; }
  .museum-hint { display: none; }""",
    '900px 标题描边行',
)

sub(
    """  .mu-cat { padding: .36rem .62rem; }
  .mu-cat em { display: none; }
  .mu-cat::after { left: .62rem; right: .62rem; }
""",
    """  .mu-cat { padding: .36rem .62rem; }
  .mu-cat em { display: none; }
  .mu-cat::after { left: .62rem; right: .62rem; }
""",
    '900px 分类（计数隐藏、编号保留）',
)

sub(
    """    transform: translateY(100%);
  }
  .mu-detail.open { transform: none; }""",
    """    transform: translateY(100%);
    box-shadow: 0 -18px 48px rgba(0, 0, 0, .5);
  }
  .mu-detail.open { transform: none; }""",
    '窄屏抽屉阴影',
)

sub(
    """  .museum-kicker { font-size: .56rem; letter-spacing: .2em; }
  .museum-title { font-size: 1.05rem; }
  /* 窄屏标题栏是上下两行、不跟搜索抢宽度，副题就留着了 */
  .museum-title em { display: inline; font-size: .78em; }""",
    """  .museum-kicker { font-size: .56rem; letter-spacing: .2em; }
  .museum-kicker i { flex-basis: 18px; }
  /* 窄屏标题栏是上下两行、不跟搜索抢宽度，描边行就留着了 */
  .museum-title .t-line,
  .museum-title .t-stroke { font-size: 1.05rem; }
  .museum-title .t-stroke { display: inline; -webkit-text-stroke-width: .8px; }
  .mu-cat i { display: none; }""",
    '560px 标题',
)

sub(
    """@media (prefers-reduced-motion: reduce) {
  .museum-stage { transition: none; }
  .mu-detail { transition: opacity .12s linear; transform: none; }
  .mu-detail:not(.open) { opacity: 0; }
  .museum-spinner { animation-duration: 2.4s; }
  .mu-fb-card:hover .mu-fb-art { transform: none; }
  .museum-back:active { transform: none; }
}""",
    """@media (prefers-reduced-motion: reduce) {
  .museum-stage { transition: none; }
  .mu-detail { transition: opacity .12s linear; transform: none; }
  .mu-detail:not(.open) { opacity: 0; }
  .museum-spinner { animation-duration: 2.4s; }
  .mu-fb-card:hover .mu-fb-art { transform: none; }
  .museum-back:active { transform: none; }
  .mu-rec.is-playable:hover { padding-left: .1rem; }
  .museum-kicker,
  .museum-tools,
  .museum-cats,
  .museum-title .t-line,
  .museum-title .t-stroke { animation: none; }
}""",
    'reduced-motion',
)

# ══════════════ 6. 头部说明改掉「黄铜」措辞 ══════════════
sub(
    """   取向「档案室」：
     · 底色是暖中性的黑，不是藏青；全页只有一个强调色（黄铜）。
     · 不做玻璃拟态、不做模糊、不做大面积渐变和光晕 —— 那些都会和封面抢注意力。
     · 封面是唯一被照亮的东西，所以暗角只压上下两条边，中间不压。
     · 面板用实色哑光，边界靠 1px 细线，不靠阴影堆叠。""",
    """   取向「档案室」，但强调色并入全站 v5 语言：
     · 底色是暖中性的黑，不是藏青；全页只有一个强调色 —— 绯红（当前 / 选中）。
     · 不做玻璃拟态、不做模糊、不做大面积渐变和光晕 —— 那些都会和封面抢注意力。
     · 封面是唯一被照亮的东西，所以暗角只压上下两条边，中间不压。
     · 详情面板是一张纸面档案卡：黑场里唯一的一块纸，靠明度差立住层级。""",
    '文件头说明',
)

# ══════════════ 复核：不该再有黄铜残留 ══════════════
left = [k for k in ('--mu-brass', '217, 179, 108', 'd9b36c', '--mu-panel') if k in src]
if left:
    print('  ✗ 仍有黄铜 / 旧面板残留：%s' % left)
    sys.exit(1)
print('  ✓ 黄铜与旧面板色已清零')

io.open(CSS, 'w', encoding='utf-8', newline='\n').write(src)
print('\n完成：%d 处替换 → %s' % (n_total, CSS))
