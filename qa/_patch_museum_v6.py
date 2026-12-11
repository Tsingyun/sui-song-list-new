# -*- coding: utf-8 -*-
"""阶段五 · 音乐馆 HUD 底部（地面雾 + 铭牌式状态行 + 分类条安全区）。
所有替换都断言「恰好命中 1 次」，命中数不对就中止，不做半改。"""
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', 'scripts', 'sitegen', 'assets') + os.sep
FILES = {}

def load(path):
    if path not in FILES:
        with io.open(path, 'r', encoding='utf-8', newline='') as f:
            FILES[path] = f.read().replace('\r\n', '\n')
    return FILES[path]

def save(path):
    with io.open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(FILES[path].replace('\n', '\r\n'))

def sub(path, old, new, what):
    txt = load(path)
    n = txt.count(old)
    if n != 1:
        print('MISS/AMBIG [%s] 命中 %d 次' % (what, n))
        sys.exit(1)
    FILES[path] = txt.replace(old, new)
    print('ok  %s' % what)

CSS = ROOT + 'css/museum.css'
JS = ROOT + 'js/view-museum.js'

# 1) 统一左右轴线 + 分类条高度变量
sub(CSS,
"""  --mu-accent: #d9544a;
  --mu-accent-rgb: 217, 84, 74;
""",
"""  --mu-accent: #d9544a;
  --mu-accent-rgb: 217, 84, 74;

  /* 左右安全轴：标题、铭牌行、分类条共用同一条左边界，视线才有竖轴可循 */
  --mu-pad-x: clamp(1rem, 3vw, 2.6rem);
  /* 分类条高度（含底部留白）：状态行直接叠在它上面，改一处就够 */
  --mu-cats-h: 4.4rem;
""",
'--mu 轴线与分类条高度变量')

# 2) 顶栏改用共享轴线
sub(CSS,
"  padding: 1.15rem clamp(1rem, 3vw, 2.6rem) 0;",
"  padding: 1.15rem var(--mu-pad-x) 0;",
'顶栏 padding 改用 --mu-pad-x')

# 3) 暗角：底部交给舞台自己的地面雾，这里只留一点点纵深
sub(CSS,
"""/* 只压上下两条边（给标题栏和分类栏垫底），中间不压 —— 封面不能被暗角吃掉。
   底部渐隐略厚：画面下沿总会露出半排唱片，不压暗会像被硬切。 */
.museum-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(to bottom,
    rgba(11, 10, 9, .92) 0, rgba(11, 10, 9, 0) 15%,
    rgba(11, 10, 9, 0) 80%, rgba(11, 10, 9, .72) 92%, rgba(11, 10, 9, .94) 100%);
  z-index: 2;
}""",
"""/* 只压上下两条边（给标题栏和分类栏垫底），中间不压 —— 封面不能被暗角吃掉。
   底沿不靠这一层收：画布的下边界和暗角的百分比不重合，按百分比调永远会
   留一排被硬切开的唱片。真正把底沿化进黑的是 .museum-stage::after（地面雾）。 */
.museum-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(to bottom,
    rgba(11, 10, 9, .92) 0, rgba(11, 10, 9, 0) 15%,
    rgba(11, 10, 9, 0) 82%, rgba(11, 10, 9, .42) 100%);
  z-index: 2;
}""",
'暗角底部减负')

# 4) 地面雾：在画布自己的底沿处化成纯黑
sub(CSS,
""".museum.is-ready .museum-stage { opacity: 1; }
.museum.is-fallback .museum-stage { display: none; }""",
""".museum.is-ready .museum-stage { opacity: 1; }
.museum.is-fallback .museum-stage { display: none; }

/* 地面雾：画布下沿一定会切断一排唱片，硬切看起来像页面没做完。
   把渐变的可用高度绑在画布自己身上（而不是整屏的百分比），
   最后一排在到达边界之前就已经化进黑场 —— 墙像是沉进地面，不是被裁掉。 */
.museum-stage::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: 0;
  height: 22%;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(to bottom,
    rgba(11, 10, 9, 0) 0, rgba(11, 10, 9, .58) 45%,
    rgba(11, 10, 9, .94) 80%, #0b0a09 100%);
}""",
'新增地面雾')

# 5) 分类条：固定高度 + 底部安全区
sub(CSS,
""".museum-cats {
  position: absolute;
  left: 0; right: 0; bottom: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .2rem;
  padding: .8rem clamp(1rem, 3vw, 2.6rem) 1.3rem;
  overflow-x: auto;
  scrollbar-width: none;
}""",
""".museum-cats {
  position: absolute;
  left: 0; right: 0; bottom: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .2rem;
  min-height: var(--mu-cats-h);
  /* 底边再留一层 safe-area：iPhone 的手势条不会盖住「最近」 */
  padding: .5rem var(--mu-pad-x) calc(.5rem + env(safe-area-inset-bottom, 0px));
  overflow-x: auto;
  scrollbar-width: none;
}""",
'分类条安全区')

# 6) 状态行：铭牌式（左：读数 + 提示 / 右：版本），不再居中压在墙上
sub(CSS,
"""/* ─────────────── 状态行 ─────────────── */
.museum-status {
  position: absolute;
  left: 50%;
  bottom: 4.5rem;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  align-items: center;
  gap: .9rem;
  max-width: 92vw;
  font-family: var(--mono);
  font-size: .6875rem;
  letter-spacing: .04em;
  color: var(--mu-faint);
  pointer-events: none;
  white-space: nowrap;
}
.museum-count {
  color: rgba(var(--mu-accent-rgb), .88);
  overflow: hidden;
  text-overflow: ellipsis;
}
.museum-hint {
  padding-left: .9rem;
  border-left: 1px solid var(--mu-line);
  color: rgba(241, 235, 223, .28);
}""",
"""/* ─────────────── 状态行 ───────────────
   一行「展厅铭牌」：左边读数与操作提示、右边版本，横跨整个画幅并贴齐左右安全轴。
   以前是居中一坨、正好压在封面墙最亮的地方，字又是 32% 灰 —— 几乎读不出来。
   左对齐之后它有了自己的轴线，也让底部和顶部（标题左 / 工具右）形成同一个骨架。 */
.museum-status {
  position: absolute;
  left: var(--mu-pad-x);
  right: var(--mu-pad-x);
  bottom: var(--mu-cats-h);
  z-index: 6;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  font-family: var(--mono);
  font-size: .6875rem;
  letter-spacing: .04em;
  color: var(--mu-faint);
  pointer-events: none;
  white-space: nowrap;
}
.museum-live {
  display: flex;
  align-items: baseline;
  gap: .9rem;
  min-width: 0;
}
.museum-count {
  /* 悬停时这里是「歌名 · 原唱」，长标题要能截断，不许把提示挤出去 */
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: rgba(var(--mu-accent-rgb), .88);
}
.museum-hint {
  flex: 0 1 auto;
  padding-left: .9rem;
  border-left: 1px solid var(--mu-line);
  color: rgba(241, 235, 223, .28);
  overflow: hidden;
  text-overflow: ellipsis;
}""",
'状态行改铭牌式')

# 7) 窄屏：分类条矮一档，状态行跟着走
sub(CSS,
"""  .museum-hint { display: none; }
  .museum-ver { border-left: 0; padding-left: 0; }
  .museum-status { bottom: 4.7rem; }""",
"""  .museum-hint { display: none; }
  .museum-ver { border-left: 0; padding-left: 0; }""",
'窄屏移除状态行写死的 bottom')

sub(CSS,
"""  .museum-cats { justify-content: flex-start; padding-bottom: 1.1rem; }""",
"""  .museum-cats { justify-content: flex-start; }""",
'窄屏分类条去掉重复 padding-bottom')

# 窄屏变量覆盖：插在 @media (max-width: 900px) 的开头
sub(CSS,
"""@media (max-width: 900px) {
  .museum-stage { inset: 5.2rem 0 5.8rem 0; }""",
"""@media (max-width: 900px) {
  .museum { --mu-cats-h: 4.05rem; }
  .museum-stage { inset: 5.2rem 0 5.8rem 0; }""",
'窄屏分类条高度变量')

# 8) DOM：读数与提示包成一组，铭牌才能两端对齐
sub(JS,
"""        '<div class="museum-status">' +
          '<span class="museum-count" aria-live="polite"></span>' +
          '<span class="museum-hint">滚轮或拖动浏览 · 单击选中 · 再点一次打开 · Esc 返回</span>' +
          '<span class="museum-ver">v5.0</span>' +
        '</div>' +""",
"""        '<div class="museum-status">' +
          '<span class="museum-live">' +
            '<span class="museum-count" aria-live="polite"></span>' +
            '<span class="museum-hint">滚轮或拖动浏览 · 单击选中 · 再点一次打开 · Esc 返回</span>' +
          '</span>' +
          '<span class="museum-ver">v5.0</span>' +
        '</div>' +""",
'状态行 DOM 分组')

for p in FILES:
    save(p)
print('写入完成')
