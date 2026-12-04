/* ═══════════════════════════════════════════════════════════════════════════
   岁己SUI · 3D 音乐档案馆 —— 程序化唱片封面
   ───────────────────────────────────────────────────────────────────────────
   曲库里没有真实封面图（1172 首翻唱没有任何专辑图），所以封面必须「设计出来」
   而不是找图凑。这里按歌曲数据确定性地生成一套统一排印封面：

     · 同一套网格（外框 / 页眉编号 / 标题区 / 页脚署名）
     · 8 套暗色配色 × 4 种版式，由 歌名+原唱 的哈希决定 —— 每次打开都一样
     · 标题永远是主角，译名/原唱/演唱次数/语言做次级信息
     · 图形只用岁己的符号语汇：细圆环、星点、竖排细线，不引入无关装饰

   纯 Canvas 2D，无外部依赖，按需绘制（只画当前在场景里的那几十张）。
   ═══════════════════════════════════════════════════════════════════════════ */

const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC",SimSun,serif';
const SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
const MONO = '"IBM Plex Mono",ui-monospace,Consolas,monospace';

/* 配色：整体压暗，靠纸色/墨色区分，强调色只用在页眉线与图形上。
   这样 60 张唱片同屏时不会互相打架，也不会变成廉价的彩色糖纸。 */
export const PALETTES = [
  { id: 'ink', bg: '#1d2028', bg2: '#121419', ink: '#f0e9db', sub: '#a49a87', accent: '#c9a76c' },
  { id: 'navy', bg: '#232c40', bg2: '#161d2b', ink: '#e9eef7', sub: '#9fb0c6', accent: '#9db8dc' },
  { id: 'cream', bg: '#e9e2d4', bg2: '#d9d1c0', ink: '#241e17', sub: '#6f6455', accent: '#ae3132' },
  { id: 'wine', bg: '#4d2c26', bg2: '#301c19', ink: '#f2e7d8', sub: '#c0a696', accent: '#d8a95f' },
  { id: 'gold', bg: '#41361f', bg2: '#282013', ink: '#f2e8d1', sub: '#b7a887', accent: '#c9a76c' },
  { id: 'ice', bg: '#20323f', bg2: '#131f29', ink: '#e7eff3', sub: '#9db4c0', accent: '#9db8dc' },
  { id: 'plum', bg: '#2d2431', bg2: '#1a141d', ink: '#ece3eb', sub: '#b3a3b2', accent: '#e3b7c1' },
  { id: 'moss', bg: '#1e2c26', bg2: '#111a16', ink: '#e5ede5', sub: '#9db0a4', accent: '#7fae94' },
];

/* 语言 → 首选的几个配色：日语偏冷、中文偏暖纸、英文偏墨，让整面墙有区块感，
   但最终仍由哈希在候选里挑，避免同一语言一片死板同色。 */
const LANG_BIAS = {
  '日语': [1, 5, 7, 0],
  '中文': [2, 3, 4, 0],
  '英文': [0, 6, 5, 4],
  '韩语': [6, 3, 1, 7],
};

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function paletteFor(song) {
  const seed = hashString(song.name + '|' + (song.artist || ''));
  const bias = LANG_BIAS[song.lang];
  if (bias && seed % 100 < 62) return PALETTES[bias[seed % bias.length]];
  return PALETTES[seed % PALETTES.length];
}

/* ── 确定性伪随机（同一首歌每次画出来的星点位置完全一致） ── */
function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* 中英混排的通用折行：CJK 按字断，拉丁按词断，标点不落行首（简单约束即可）。 */
function wrapText(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  const tokens = [];
  let buf = '';
  for (const ch of text) {
    if (/[\u3000-\u303f\u3040-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(ch)) {
      if (buf) { tokens.push(buf); buf = ''; }
      tokens.push(ch);
    } else if (ch === ' ') {
      if (buf) { tokens.push(buf); buf = ''; }
      tokens.push(' ');
    } else {
      buf += ch;
    }
  }
  if (buf) tokens.push(buf);

  for (const tk of tokens) {
    const next = line + tk;
    if (ctx.measureText(next.trim()).width > maxWidth && line.trim()) {
      lines.push(line.trim());
      line = tk === ' ' ? '' : tk;
      if (maxLines && lines.length === maxLines - 1) break;
    } else {
      line = next;
    }
  }
  if (line.trim() && (!maxLines || lines.length < maxLines)) lines.push(line.trim());
  if (maxLines && lines.length > maxLines) lines.length = maxLines;
  return lines;
}

function fitTitle(ctx, text, maxWidth, maxLines, startSize, minSize) {
  let size = startSize;
  let lines = [];
  while (size >= minSize) {
    ctx.font = '600 ' + size + 'px ' + SERIF;
    lines = wrapText(ctx, text, maxWidth, maxLines);
    const widest = lines.reduce((w, l) => Math.max(w, ctx.measureText(l).width), 0);
    if (widest <= maxWidth && lines.length <= maxLines) break;
    size -= Math.max(2, Math.round(size * 0.06));
  }
  return { size, lines };
}

function ellipseRing(ctx, x, y, r, alpha, accent) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(1, r * 0.012);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/* 岁己符号语汇：细圆环 + 星点 + 短竖线，三种图形轮换 */
function drawMotif(ctx, variant, S, accent, seed) {
  const r = rng(seed);
  ctx.save();
  if (variant === 0) {
    ellipseRing(ctx, S * 0.80, S * 0.235, S * 0.155, 0.5, accent);
    ellipseRing(ctx, S * 0.80, S * 0.235, S * 0.062, 0.32, accent);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(S * 0.80, S * 0.235, S * 0.011, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 1) {
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const x = S * (0.845 + i * 0.032);
      ctx.beginPath();
      ctx.moveTo(x, S * 0.17);
      ctx.lineTo(x, S * 0.17 + S * (0.10 + i * 0.045));
      ctx.stroke();
    }
  } else if (variant === 2) {
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(S * 0.18, S * 0.84, S * 0.30, -Math.PI * 0.86, -Math.PI * 0.18);
    ctx.stroke();
  } else {
    ctx.fillStyle = accent;
    for (let i = 0; i < 7; i++) {
      const x = S * (0.63 + r() * 0.28);
      const y = S * (0.12 + r() * 0.14);
      const rad = S * (0.0025 + r() * 0.004);
      ctx.globalAlpha = 0.25 + r() * 0.5;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 把一首歌画成封面。
 * @param {HTMLCanvasElement} canvas 目标画布（会被 resize 到 size×size）
 * @param {object} song  payload 里的歌曲对象
 * @param {object} opts  { size, serial } serial = 全库序号（页眉 No.）
 */
export function drawCover(canvas, song, opts) {
  const S = (opts && opts.size) || 384;
  if (canvas.width !== S) { canvas.width = S; canvas.height = S; }
  const ctx = canvas.getContext('2d', { alpha: false });
  const p = paletteFor(song);
  const seed = hashString(song.name + (song.artist || ''));
  const variant = seed % 4;
  const serial = (opts && opts.serial) || song.i + 1;

  /* ── 底：上浅下深的极轻渐变，避免整块死色 ── */
  const g = ctx.createLinearGradient(0, 0, S * 0.35, S);
  g.addColorStop(0, p.bg);
  g.addColorStop(1, p.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  /* ── 纸纹：极稀疏的斜向细线，印刷感（深色纸也看得出材质） ── */
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = 1;
  const r = rng(seed ^ 0x9e3779b9);
  for (let i = 0; i < 26; i++) {
    const y = r() * S;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y - S * 0.06);
    ctx.stroke();
  }
  ctx.restore();

  drawMotif(ctx, variant, S, p.accent, seed);

  /* ── 外框：细线，距边 S*0.055 ── */
  const pad = Math.round(S * 0.055);
  ctx.save();
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 0.5, pad + 0.5, S - pad * 2 - 1, S - pad * 2 - 1);
  ctx.restore();

  const x0 = pad + Math.round(S * 0.062);
  const x1 = S - pad - Math.round(S * 0.062);
  const contentW = x1 - x0;

  /* ── 页眉：品牌 + 编号（等宽小字，档案感） ── */
  ctx.save();
  ctx.fillStyle = p.sub;
  ctx.globalAlpha = 0.9;
  ctx.font = '500 ' + Math.round(S * 0.026) + 'px ' + MONO;
  ctx.textBaseline = 'top';
  ctx.fillText('SUI / ARCHIVE', x0, pad + Math.round(S * 0.038));
  const no = 'NO.' + String(serial).padStart(4, '0');
  ctx.textAlign = 'right';
  ctx.fillText(no, x1, pad + Math.round(S * 0.038));
  ctx.restore();

  /* 页眉下的强调短线（唯一的强色，位置固定） */
  ctx.save();
  ctx.fillStyle = p.accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(x0, pad + Math.round(S * 0.082), Math.round(S * 0.075), Math.max(1, S * 0.004));
  ctx.restore();

  /* ── 标题：三种落位，决定整张封面的气质 ── */
  const titleSize = Math.round(S * 0.15);
  const maxW = contentW * (variant === 1 ? 0.86 : 1);
  const fitted = fitTitle(ctx, song.name, maxW, 4, titleSize, Math.round(S * 0.078));
  const lineH = fitted.size * 1.24;
  let ty;
  if (variant === 0) ty = pad + S * 0.28;
  else if (variant === 1) ty = pad + S * 0.24;
  else if (variant === 2) ty = pad + S * 0.42;
  else ty = pad + S * 0.20;

  ctx.save();
  ctx.fillStyle = p.ink;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = '600 ' + fitted.size + 'px ' + SERIF;
  fitted.lines.forEach(function (line, i) {
    ctx.fillText(line, x0, ty + i * lineH);
  });

  /* 译名：紧贴标题下方，明显小一号，只做注释 */
  const transY = ty + fitted.lines.length * lineH + S * 0.035;
  if (song.t) {
    ctx.fillStyle = p.sub;
    ctx.font = '400 ' + Math.round(S * 0.042) + 'px ' + SANS;
    const tLines = wrapText(ctx, song.t, maxW, 2);
    tLines.forEach(function (line, i) {
      ctx.fillText(line, x0, transY + i * S * 0.056);
    });
  }
  ctx.restore();

  /* ── 页脚：原唱 + 语言 + 演唱次数 ── */
  const footY = S - pad - Math.round(S * 0.072);
  ctx.save();
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0, footY - S * 0.028);
  ctx.lineTo(x1, footY - S * 0.028);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = p.ink;
  ctx.globalAlpha = 0.92;
  ctx.font = '500 ' + Math.round(S * 0.036) + 'px ' + SANS;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  let artist = song.artist || '未知原唱';
  while (ctx.measureText(artist).width > contentW * 0.62 && artist.length > 4) {
    artist = artist.slice(0, -2);
  }
  if (artist !== (song.artist || '未知原唱')) artist += '…';
  ctx.fillText(artist, x0, footY + S * 0.028);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.accent;
  ctx.font = '600 ' + Math.round(S * 0.036) + 'px ' + MONO;
  const cnt = song.count > 1 ? '×' + song.count : (song.lang || '');
  ctx.fillText(cnt, x1, footY + S * 0.028);

  if (song.count > 1) {
    ctx.textAlign = 'right';
    ctx.fillStyle = p.sub;
    ctx.font = '500 ' + Math.round(S * 0.028) + 'px ' + MONO;
    ctx.fillText(song.lang || '', x1 - ctx.measureText(cnt).width - S * 0.02, footY + S * 0.028);
  }
  ctx.restore();

  return { palette: p, variant: variant };
}

/** 给 HTML（降级网格 / 详情缩略图）用的一次性 dataURL。 */
export function coverDataURL(song, size, serial) {
  const canvas = document.createElement('canvas');
  drawCover(canvas, song, { size: size || 384, serial: serial });
  return canvas.toDataURL('image/jpeg', 0.82);
}
