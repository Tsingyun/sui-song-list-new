# -*- coding: utf-8 -*-
"""幂等替换：热力图宽屏铺满宽度。

背景：热力图列宽写死 15px，53 周只有 795px 宽，在 1092px 的视口里右半屏全空，
和 v5「满幅出血」的语言不一致。改成 1fr 列 + aspect-ratio 保持方格，
窄屏（≤820px）仍然回到固定 12px + 横向滚动。
"""
import io
import sys

P = 'scripts/sitegen/assets/css/stage.css'

# (old, new) —— 每条必须恰好命中 1 次
PAIRS = [
    # 1. 网格：列宽自适应，宽度铺满
    (
        """.heat-grid {
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: repeat(var(--weeks, 53), 15px);
  grid-template-rows: repeat(7, 15px);
  gap: 3px;
  width: max-content;
}""",
        """.heat-grid {
  display: grid;
  grid-auto-flow: column;
  /* 列宽自适应：53 周写死 15px 只有 795px 宽，右半屏全空。
     用 1fr 铺满容器，格子靠 aspect-ratio 保持正方形。 */
  grid-template-columns: repeat(var(--weeks, 53), minmax(0, 1fr));
  grid-template-rows: repeat(7, auto);
  gap: 3px;
  width: 100%;
}""",
    ),
    # 2. 格子：去掉写死尺寸，靠 aspect-ratio
    (
        """.heat-cell {
  width: 15px; height: 15px;
  cursor: pointer;
}""",
        """.heat-cell {
  aspect-ratio: 1 / 1;
  cursor: pointer;
}""",
    ),
    # 3. 内层容器跟着铺满
    (
        """.heat-inner { width: max-content; }""",
        """.heat-inner { width: 100%; }""",
    ),
    # 4. 月份标尺：列宽必须和格子完全一致才能对齐
    (
        """.heat-months {
  display: grid;
  grid-template-columns: repeat(var(--weeks, 53), 15px);
  gap: 3px;
  width: max-content;
  margin: .4rem 0 0 18px;""",
        """.heat-months {
  display: grid;
  /* 列宽必须和 .heat-grid 一模一样，否则月份标签会错位到别的周上 */
  grid-template-columns: repeat(var(--weeks, 53), minmax(0, 1fr));
  gap: 3px;
  width: 100%;
  margin: .4rem 0 0;""",
    ),
    # 5. 窄屏：回到固定 12px + 横向滚动
    (
        """  .heat-grid { grid-template-columns: repeat(var(--weeks, 53), 12px); grid-template-rows: repeat(7, 12px); }
  .heat-cell { width: 12px; height: 12px; }
  .heat-months { grid-template-columns: repeat(var(--weeks, 53), 12px); margin-left: 15px; }""",
        """  /* 窄屏不能铺满：53 列塞进 375px 每格只剩 6px，点不准也看不清。
     回到固定 12px，让 .heat-wrap 横向滚。 */
  .heat-inner { width: max-content; }
  .heat-grid { grid-template-columns: repeat(var(--weeks, 53), 12px); grid-template-rows: repeat(7, 12px); }
  .heat-cell { width: 12px; height: 12px; }
  .heat-months { grid-template-columns: repeat(var(--weeks, 53), 12px); }""",
    ),
]

src = io.open(P, encoding='utf-8').read()
fail = 0
for i, (old, new) in enumerate(PAIRS, 1):
    n = src.count(old)
    if n != 1:
        print('MISS/AMBIG #%d: count=%d' % (i, n))
        fail += 1
        continue
    src = src.replace(old, new, 1)
    print('ok #%d' % i)

if fail:
    print('未写入：%d 条没命中' % fail)
    sys.exit(1)

io.open(P, 'w', encoding='utf-8', newline='').write(src)
print('written: %s' % P)
