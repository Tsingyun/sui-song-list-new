/* ═══════════════════════════════════════════════════════════════════════════
   岁己SUI · 3D 音乐档案馆 —— 三维唱片架（v4 · 重写）
   ───────────────────────────────────────────────────────────────────────────
   设计取向：**档案室**。一间很暗的收藏室，唱片是唯一被照亮的东西。
   不做玻璃罩、不做聚光灯光斑、不做粒子和霓虹；封面用「不受光」的材质原样
   输出（颜色与原图一致），盒子只负责给出厚度和落地的影子。

   三个必须记住的教训（都是实测出来的，不是推测）：

   1. 射线检测不能传 Group。`ray.intersectObjects(wall.children, false)` 里
      传入的是 Group，而 Group.raycast 是空实现 → 命中数恒为 0，点击/悬停
      全部失效。必须传**叶子 Mesh**，且不要关递归。
   2. 封面贴图不能「先默认、后真实」。异步加载回来的那一刻再换贴图，滚动时
      每换一格就闪一次。改为：贴图进 LRU 缓存 + 提前预取，命中即同步换上。
   3. 画面必须能真正静下来。旧版每帧都在动（呼吸位移 + 镜头漂移），而且
      永远重绘。现在是**按需渲染**：没有变化就不画，循环也会停掉。

   其它取舍：
     · 不用 transmission（玻璃折射要多渲染一遍全场景，且让封面发虚）；
     · 不用阴影贴图（平面墙上的投影收益极小），落地感交给接触阴影面片；
     · 透明物体只有三层且 renderOrder 全局固定，避免跨格子排序抖动；
     · 封面与盒面留 0.008 并开 polygonOffset，16 位深度缓冲的设备也不打架。
   ═══════════════════════════════════════════════════════════════════════════ */

import * as THREE from './vendor/three.module.js';
import { drawCover, paletteFor } from './covers.js';

/* ── 尺寸（世界单位，1 = 一张封面高） ── */
const CASE_W = 1.06;        // 唱片套宽
const CASE_H = 1.0;         // 唱片套高
const CASE_D = 0.068;       // 唱片套厚度（真实的盒子，不是贴图）
const COVER = 0.905;        // 封面画幅
const COL_GAP = 1.30;
const ROW_GAP = 1.15;
const COL_DEPTH = 0.30;     // 每列往后退一点：列与列之间有明确纵深

const FOV = 32;
const LIFT = 0.34;          // 选中后向观众推出多远
const HOVER_LIFT = 0.07;
const WALL_YAW = -0.14;     // 整面墙侧转：斜着看才有空间感
const WALL_PITCH = 0.012;
const COL_FILL = 0.98;      // 墙宽 / 画面宽：略小于 1，左右各留一点呼吸
const WALL_DROP = 0.15;     // 整墙略下沉，给「被选中那张推出来」留头顶余量
const CAM_RISE = 0.32;      // 机位略高，俯视一点点

const FOG_COLOR = '#0b0a09';
const ART_SIZE = 320;       // 封面贴图边长（程序化封面与真实封面同尺寸，锐度一致）
const ART_CACHE_MAX = 110;  // 真实封面贴图缓存上限（320² RGBA + mip ≈ 0.55MB/张）
const REPAINT_BUDGET = 12;  // 每帧最多重画几张程序化封面（真实封面命中缓存不计）
const ART_CONCURRENCY = 6;  // 同时加载的真实封面数
const DRAG_THRESHOLD = 10;  // 像素：按下后位移超过它才算拖动（6 太紧，手一抖点击就被吃掉）
const DBL_MS = 600;         // 两次点击间隔在此之内算双击
const DBL_PX = 24;          // 且两次落点相距不超过这么多像素

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
function isMobile() {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
}

/* 背景：一张极窄的竖向渐变（顶亮底暗），比纯色多一点「房间」的层次 */
function makeBackdrop() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#15120f');
  g.addColorStop(0.45, '#0e0c0b');
  g.addColorStop(1, '#070606');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* 环境贴图只给盒子/侧脊用：封面不受光，所以不需要多精致 */
function makeEnvTexture() {
  const w = 512, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a342c');
  g.addColorStop(0.5, '#17140f');
  g.addColorStop(1, '#060505');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rg = ctx.createRadialGradient(w * 0.26, h * 0.22, 0, w * 0.26, h * 0.22, 150);
  rg.addColorStop(0, 'rgba(255,226,186,.9)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadow() {
  const S = 96;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,.9)');
  g.addColorStop(0.5, 'rgba(0,0,0,.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountMuseum(host, options) {
  const opts = options || {};
  const reduceMotion = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let songs = (opts.songs || []).slice();
  let list = songs;                 // 当前分类/搜索后的列表
  let cols = 5, rows = 6, cellCount = 0;

  let scroll = 0, scrollTarget = 0;
  let yaw = 0, yawTarget = 0, pitch = 0, pitchTarget = 0;
  let camDist = 10, aimX = 0, aimY = 0, aimZ = 0;
  let aimTarget = new THREE.Vector3(0, 0, 0);
  let selected = 0, hovered = -1;
  let detailOpen = false;
  let userSelected = false;        // 用户真的点过东西（没点过就不压暗其它唱片）
  let strictArt = true;            // 开馆/换列表：等真封面；用户开始滚之后：先用程序化封面顶上
  let disposed = false;
  let swapAt = 0;                   // 换列表时「收架→上架」的中间时刻
  let lastTopRow = -1;
  let tick = 0;

  const dprCap = isMobile() ? 1.5 : 2;

  /* ── renderer / scene / camera ── */
  const canvas = document.createElement('canvas');
  canvas.className = 'museum-canvas';
  canvas.tabIndex = -1;             // 需要能被 focus()，否则关详情后焦点收不回来
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(FOG_COLOR, 1);
  /* 不用 ACES：它会压暗并偏移封面的颜色。档案馆里封面必须和原图一个颜色。 */
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const backdrop = makeBackdrop();
  scene.background = backdrop;
  scene.fog = new THREE.Fog(FOG_COLOR, 8, 26);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);

  const envSource = makeEnvTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(envSource);
  scene.environment = envRT.texture;
  envSource.dispose();
  pmrem.dispose();

  /* 灯光只作用在盒子与侧脊上（封面不受光），所以不需要多复杂 */
  scene.add(new THREE.HemisphereLight(0xb9a98f, 0x080706, 0.9));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.5);
  key.position.set(-4.2, 6.4, 6.0);
  scene.add(key);

  /* ── 共享材质 ── */
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: '#191612', roughness: 0.86, metalness: 0.04, envMapIntensity: 0.5,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xd8cbb4, transparent: true, opacity: 0.13, depthWrite: false,
  });
  /* 选中框：全站唯一的强调色（绯红，黑场上的提亮版），不发光。
     ⚠️ 不能用 LineSegments —— WebGL 的线宽恒为 1 个**设备像素**，在 2 倍屏上
     只有半个 CSS 像素，几乎看不见（这是「点了像没反应」的视觉原因之一）。
     改成有真实宽度的四根细条，任何分辨率下都一样清楚。 */
  const frameMat = new THREE.MeshBasicMaterial({
    color: 0xd9544a, toneMapped: false, transparent: true, opacity: 0.96, depthWrite: false,
  });
  const shadowTex = makeContactShadow();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex, transparent: true, opacity: 0.82, depthWrite: false,
  });

  /* ── 共享几何 ── */
  const sleeveGeom = new THREE.BoxGeometry(CASE_W, CASE_H, CASE_D);
  const coverGeom = new THREE.PlaneGeometry(COVER, COVER);
  const spineGeom = new THREE.BoxGeometry(0.066, CASE_H - 0.006, CASE_D + 0.004);
  const edgeGeom = new THREE.EdgesGeometry(sleeveGeom);
  const FRAME_T = 0.018;                       // 选中框线宽（世界单位）
  const FRAME_W = CASE_W + 0.06, FRAME_H = CASE_H + 0.06;
  const frameBarH = new THREE.BoxGeometry(FRAME_W, FRAME_T, 0.012);
  const frameBarV = new THREE.BoxGeometry(FRAME_T, FRAME_H, 0.012);
  const shadowGeom = new THREE.PlaneGeometry(CASE_W * 1.55, CASE_H * 1.4);

  const wall = new THREE.Group();
  scene.add(wall);
  const cells = [];

  function buildCell() {
    const group = new THREE.Group();

    const shadow = new THREE.Mesh(shadowGeom, shadowMat);
    shadow.position.z = -0.10;
    shadow.renderOrder = 1;
    group.add(shadow);

    /* 盒子正面在 z = 0 */
    const sleeve = new THREE.Mesh(sleeveGeom, sleeveMat);
    sleeve.position.z = -CASE_D / 2;
    group.add(sleeve);

    /* 封面：MeshBasicMaterial + toneMapped:false —— 原图什么颜色就显示什么颜色，
       不受灯影响（也就不会因为灯光/雾的微调而闪）。polygonOffset 保证它永远
       压在自己的盒子面上，16 位深度缓冲的设备也不会 z-fighting。 */
    const cv = document.createElement('canvas');
    cv.width = cv.height = ART_SIZE;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    const coverMat = new THREE.MeshBasicMaterial({
      map: tex, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const cover = new THREE.Mesh(coverGeom, coverMat);
    cover.position.z = 0.008;
    group.add(cover);

    const spineMat = new THREE.MeshStandardMaterial({
      color: '#2a2620', roughness: 0.78, metalness: 0.05, envMapIntensity: 0.4,
    });
    const spine = new THREE.Mesh(spineGeom, spineMat);
    spine.position.set(-(CASE_W / 2) + 0.03, 0, -CASE_D / 2 + 0.002);
    group.add(spine);

    const edges = new THREE.LineSegments(edgeGeom, edgeMat);
    edges.position.z = -CASE_D / 2;
    edges.renderOrder = 2;
    group.add(edges);

    const frame = new THREE.Group();
    const barTop = new THREE.Mesh(frameBarH, frameMat);
    barTop.position.set(0, FRAME_H / 2, 0);
    const barBottom = new THREE.Mesh(frameBarH, frameMat);
    barBottom.position.set(0, -FRAME_H / 2, 0);
    const barLeft = new THREE.Mesh(frameBarV, frameMat);
    barLeft.position.set(-FRAME_W / 2, 0, 0);
    const barRight = new THREE.Mesh(frameBarV, frameMat);
    barRight.position.set(FRAME_W / 2, 0, 0);
    [barTop, barBottom, barLeft, barRight].forEach(function (m) {
      m.renderOrder = 3;
      frame.add(m);
    });
    frame.position.z = 0.016;      // 压在封面（z=0.008）前面一点点
    frame.visible = false;
    group.add(frame);

    const cell = {
      group: group, sleeve: sleeve, coverMat: coverMat, spineMat: spineMat,
      frame: frame, shadow: shadow, canvas: cv, tex: tex,
      mode: 'gen', artTex: null, artKey: '', pendingArt: '', onScreen: false,
      songIndex: -1, slot: 0, col: 0, row: 0,
      fade: 0, want: 0, fadeDelay: 0, waitStart: 0,
      lift: 0, targetLift: 0, dim: 1, reveal: 1,
      spineBase: new THREE.Color('#2a2620'),
    };
    sleeve.userData.cell = cell;     // 射线检测直接打在盒子上，命中即得格子
    cells.push(cell);
    wall.add(group);
    return cell;
  }

  /* ── 真实封面：LRU 缓存 + 提前预取 ──
     关键点是「换格子时贴图已经在内存里」。旧版是换上去之后才去加载，
     加载回来再换贴图 —— 滚动时每换一格就闪一次（实测一次滚动里闪 5 次）。 */
  const artLoader = new THREE.TextureLoader();
  const stats = { paints: 0, artLoads: 0, swaps: 0, disposes: 0 };

  function downscale(img, size) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, size, size);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      return tex;
    } catch (e) {
      return null;
    }
  }
  const artCache = new Map();       // artKey -> { tex | null, used }
  const artPending = new Set();
  const artQueue = [];
  let artInflight = 0;

  function artKeyOf(song) {
    return (song.name || '') + '\u0000' + (song.artist || '');
  }

  function cacheGet(key) {
    const e = artCache.get(key);
    if (!e) return undefined;
    e.used = tick;
    return e;
  }

  function trimArtCache() {
    if (artCache.size <= ART_CACHE_MAX) return;
    const inUse = new Set();
    for (let i = 0; i < cellCount; i++) {
      const t = cells[i].artTex;
      if (t) inUse.add(t);
    }
    const entries = Array.from(artCache.entries())
      .sort(function (a, b) { return a[1].used - b[1].used; });
    let drop = artCache.size - Math.floor(ART_CACHE_MAX * 0.7);
    for (let i = 0; i < entries.length && drop > 0; i++) {
      const e = entries[i][1];
      if (e.tex && inUse.has(e.tex)) continue;   // 正在台上显示的不能丢
      if (e.tex) e.tex.dispose();
      artCache.delete(entries[i][0]);
      drop--;
    }
  }

  function requestArt(url, key) {
    if (!url || artCache.has(key) || artPending.has(key)) return;
    artPending.add(key);
    artQueue.push({ url: url, key: key });
    pumpArt();
  }

  function pumpArt() {
    while (artInflight < ART_CONCURRENCY && artQueue.length) {
      const job = artQueue.shift();
      artInflight++;
      artLoader.load(job.url, function (src) {
        artInflight--;
        artPending.delete(job.key);
        if (disposed) { src.dispose(); return; }
        /* 原图 640² 直接上传是 4 倍显存 + 4 倍上传耗时；格子在屏幕上只有两三百像素，
           按显示尺寸降采样后再建贴图。 */
        const tex = downscale(src.image, ART_SIZE);
        src.dispose();
        if (!tex) { pumpArt(); return; }
        artCache.set(job.key, { tex: tex, used: tick });
        stats.artLoads++;
        trimArtCache();
        swapPendingArt(job.key);
        wake();
        pumpArt();
      }, undefined, function () {
        artInflight--;
        artPending.delete(job.key);
        /* 记住失败：不再反复重试，静默保留程序化封面 */
        if (!disposed) artCache.set(job.key, { tex: null, used: tick });
        pumpArt();
      });
    }
  }

  /* 把视野附近（上下各多几行）的真实封面提前排进队列。
     顺序按「离当前滚动位置的距离」排：先保证正在看的，其次才是远处的。
     ⚠️ 这一步必须**滚动途中**也做。旧版只在循环完全停下时才预取，
     于是连续滚动时新进视野的那一行永远没有缓存 → 格子先空着等图 →
     图到了再淡入 = 用户看到的「闪」。 */
  function prefetchAround(base) {
    const from = Math.max(0, base - cols * 3);
    const to = Math.min(list.length, base + cols * (rows + 4));
    const order = [];
    for (let i = from; i < to; i++) order.push(i);
    order.sort(function (a, b) { return Math.abs(a - base) - Math.abs(b - base); });
    for (let k = 0; k < order.length; k++) {
      const s = list[order[k]];
      if (s && s.art) requestArt(s.art, artKeyOf(s));
    }
  }

  /* 真实封面到货：把还在等它的格子换上图。
     **只在格子还没进到画面里时才换** —— 已经在屏内的格子保持原样，
     屏内换图就是闪。宁可这一轮用程序化封面，也不让它在眼前跳一下。 */
  function swapPendingArt(key) {
    const e = cacheGet(key);
    for (let i = 0; i < cellCount; i++) {
      const c = cells[i];
      if (c.pendingArt !== key) continue;
      c.pendingArt = '';
      if (!e || !e.tex || c.songIndex < 0 || c.artKey !== key) continue;
      if (c.onScreen && c.fade > 0.05) continue;
      c.coverMat.map = e.tex;
      c.mode = 'art';
      c.artTex = e.tex;
      c.reveal = 1;
      stats.swaps++;
    }
  }

  function paintCell(cell, index) {
    const song = list[index];
    if (!song) return;
    stats.paints++;
    cell.songIndex = index;
    cell.artKey = artKeyOf(song);
    cell.spineBase.set(paletteFor(song).accent).multiplyScalar(0.42);

    const entry = song.art ? cacheGet(cell.artKey) : null;
    if (entry && entry.tex) {
      if (cell.mode !== 'art' || cell.artTex !== entry.tex) {
        cell.coverMat.map = entry.tex;
        cell.mode = 'art';
        cell.artTex = entry.tex;
        cell.reveal = 0;            // 轻微提亮过渡，避免硬切
      }
      cell.pendingArt = '';
      return;
    }
    /* 没有缓存：先用程序化封面顶上（同步画完，绝不留空洞），
       并记下「这一格还在等真封面」。真封面到了以后由 swapPendingArt 决定
       要不要换 —— 屏外就换，屏内不换。 */
    cell.pendingArt = (song.art && !entry) ? cell.artKey : '';
    if (song.art) requestArt(song.art, cell.artKey);
    drawCover(cell.canvas, song, { size: ART_SIZE, serial: song.i + 1 });
    cell.tex.needsUpdate = true;    // 复用同一张 GL 纹理，只做一次 texSubImage
    cell.coverMat.map = cell.tex;
    cell.mode = 'gen';
    cell.artTex = null;
  }

  /* ── 取景 ── */
  function visibleRowsFor(aspect) {
    if (aspect > 1.7) return 3.2;
    if (aspect > 1.2) return 3.4;
    if (aspect > 0.8) return 3.8;
    return 4.2;
  }

  function distanceFor(colsCount, aspect) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const a = aspect || 1;
    const dV = (visibleRowsFor(a) * ROW_GAP / 2) / tanH;
    const wallHalf = (Math.max(2, colsCount) - 1) / 2 * COL_GAP + CASE_W / 2;
    const dH = wallHalf / (tanH * a * COL_FILL);
    return Math.max(dV, dH);
  }

  function baseDistance() { return distanceFor(cols, camera.aspect || 1); }

  function visibleRows() {
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    return (2 * baseDistance() * tanH) / ROW_GAP;
  }

  function maxScroll() {
    return Math.max(0, list.length - cols * Math.ceil(visibleRows()));
  }

  function configureGrid() {
    const aspect = camera.aspect || 1;
    const vh = visibleRowsFor(aspect);
    const visibleCols = vh * (ROW_GAP / COL_GAP) * aspect;
    const nextCols = Math.min(9, Math.max(2, Math.ceil(visibleCols - 0.35)));
    const filledRows = (2 * distanceFor(nextCols, aspect)
      * Math.tan(THREE.MathUtils.degToRad(FOV) / 2)) / ROW_GAP;
    const nextRows = Math.ceil(Math.max(vh, filledRows)) + 2;

    if (nextCols === cols && nextRows === rows && cells.length) return false;
    cols = nextCols; rows = nextRows;

    while (cells.length < cols * rows) buildCell();
    cellCount = cols * rows;
    cells.forEach(function (c, i) {
      c.slot = i;
      c.col = i % cols;
      c.row = Math.floor(i / cols);
      c.songIndex = -1;
      c.fade = 0; c.want = 0; c.fadeDelay = 0;
      c.group.visible = false;
    });
    return true;
  }

  /* 墙侧转后左右留白天然不等。这里在布局变化时**一次性**数值求解视线偏移，
     不用「每帧量一帧再修正」—— 反馈式在低帧率下会左右摆，停不下来。 */
  function solveAimX() {
    if (cols < 2) return 0;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const dist = baseDistance();
    const aspect = camera.aspect || 1;
    wall.rotation.set(WALL_PITCH, WALL_YAW, 0);
    wall.updateMatrixWorld(true);
    /* 要对称的是**投影后的外缘**，不是列中心：墙侧转 + 逐列纵深之后，
       近侧那一列被放大、远侧那一列缩小，只对齐中心会让一边出血、一边留白。
       ⚠️ 别只取「一个点」当外缘：一张唱片套是个盒子，转过来以后四个角到
       相机的距离并不相同，内侧角会比外侧角更宽。这里把左右两列的四个外角
       都投上去，取真正的最小 / 最大，才是画面里看得见的那条边。 */
    const xL = -(cols - 1) / 2 * COL_GAP;
    const xR = +(cols - 1) / 2 * COL_GAP;
    const hw = CASE_W / 2;
    const deep = -(cols - 1) * COL_DEPTH;
    const pts = [
      new THREE.Vector3(xL - hw, 0, 0),
      new THREE.Vector3(xL + hw, 0, 0),
      new THREE.Vector3(xR - hw, 0, deep),
      new THREE.Vector3(xR + hw, 0, deep),
    ].map(function (v) { return v.applyMatrix4(wall.matrixWorld); });
    /* 求 (左外缘 + 右外缘) / 2 = 0 的那个机位。
       ⚠️ 不能用「前进一步、按偏差乘系数」的定点迭代：左右两侧深度不同，
       同一个步长系数对两边的 NDC 位移量是不一样的，迭代会在解附近来回震荡，
       12 步跑完停在意料之外的位置（实测就是这样：右侧白留 93px、左侧只剩 10px）。
       off 对 ax 严格单调（ax 增大 → 画面右移 → 两边都在减小），区间二分一定收敛。 */
    let lo = -4, hi = 4;
    for (let k = 0; k < 26; k++) {
      const ax = (lo + hi) / 2;
      camera.position.set(ax, CAM_RISE, dist);
      camera.lookAt(ax, 0, 0);
      camera.updateMatrixWorld();
      const a = Math.min(pts[0].clone().project(camera).x, pts[1].clone().project(camera).x);
      const b = Math.max(pts[2].clone().project(camera).x, pts[3].clone().project(camera).x);
      if ((a + b) / 2 > 0) lo = ax; else hi = ax;
    }
    return (lo + hi) / 2;
  }

  /* 末行没摆满时把那一行居中；结果不满一屏时整块上下居中 */
  function xFor(index) {
    const col = ((index % cols) + cols) % cols;
    const row = Math.floor(index / cols);
    const inRow = Math.min(cols, list.length - row * cols);
    const shift = (inRow > 0 && inRow < cols) ? (cols - inRow) * COL_GAP / 2 : 0;
    return (col - (cols - 1) / 2) * COL_GAP + shift;
  }

  function yShiftForShortList() {
    const totalRows = Math.ceil(list.length / cols);
    const vr = visibleRows();
    return totalRows > 0 && totalRows < vr ? (totalRows - vr) / 2 * ROW_GAP : 0;
  }

  function rowOrigin(index) {
    const idx = clamp(index, 0, Math.max(0, list.length - 1));
    const row = Math.floor(idx / cols);
    const baseRow = Math.floor(scrollTarget / cols);
    const frac = (scrollTarget - baseRow * cols) / cols;
    return {
      x: xFor(idx),
      y: ((visibleRows() - 1) / 2 - (row - baseRow) + frac) * ROW_GAP
        + yShiftForShortList() - WALL_DROP,
      z: -(idx % cols) * COL_DEPTH,
    };
  }

  /* ── 每帧：摆位置、换歌、淡入淡出、抬升 ── */
  function layoutCells(dt) {
    let moved = false;
    const topRow = Math.floor(scroll / cols);
    const frac = scroll / cols - topRow;
    const vr = visibleRows();
    const yShift = yShiftForShortList();
    let budget = REPAINT_BUDGET;
    const now = performance.now() / 1000;

    for (let i = 0; i < cellCount; i++) {
      const cell = cells[i];
      const waited = cell.waitStart ? now - cell.waitStart : 0;
      /* 环形复用：第 r 行的格子永远负责「绝对行号 ≡ r (mod rows)」的行。
         旧写法是 idx = base + slot —— 每滚一行整池 36 个格子全部换歌重画；
         环形之后每滚一行只重画新进入视野的那一行（cols 张），而且那一刻
         那张已经滚出画面上沿，重画发生在画外，不会看见「换图」。 */
      const rel = (((cell.row - topRow) % rows) + rows) % rows;
      const idx = (topRow + rel) * cols + cell.col;
      const inRange = idx >= 0 && idx < list.length;

      if (inRange && cell.songIndex !== idx && cell.fadeDelay <= 0) {
        const song = list[idx];
        const entry = song.art ? cacheGet(artKeyOf(song)) : null;
        if (entry && entry.tex) {
          paintCell(cell, idx);                       // 已在缓存里：同步贴图，零闪烁
        } else if (!strictArt || !song.art || entry || waited > 2.5) {
          /* 没有真实封面 / 已确认加载失败 / 等太久了 → 用程序化封面兜底。
             strictArt=false（用户已经在滚了）时一律立刻画程序化封面，
             绝不留空洞 —— 滚动中的空洞就是肉眼看到的「闪」。 */
          if (budget > 0 || cell.songIndex < 0) { budget--; paintCell(cell, idx); }
          cell.waitStart = 0;
        } else {
          /* 刚开馆 / 刚换列表：有真实封面但还没到 → 这一格先空着等图，
             图到了再淡入。开场要的是真封面，不能拿程序化封面先顶着。 */
          if (!cell.waitStart) cell.waitStart = now;
          requestArt(song.art, artKeyOf(song));
        }
      } else if (!inRange && cell.songIndex >= 0 && cell.fade <= 0.012) {
        cell.songIndex = -1;
        cell.waitStart = 0;
        cell.pendingArt = '';
      }

      /* 铁律：格子里显示的必须就是它该在的那首歌。
         来不及重画（预算用完）时让它淡出，而不是顶着别人的封面继续站在这儿 ——
         位置对了内容不对，滚动时看起来就是「闪了一下」。 */
      const ready = inRange && cell.songIndex === idx;
      if (cell.fadeDelay > 0) { cell.fadeDelay -= dt; cell.want = 0; }
      else cell.want = ready ? 1 : 0;

      const fadeBefore = cell.fade;
      if (reduceMotion) cell.fade = cell.want;
      else if (cell.fade !== cell.want) {
        cell.fade = damp(cell.fade, cell.want, cell.want ? 11 : 15, dt);
        if (Math.abs(cell.fade - cell.want) < 0.012) cell.fade = cell.want;
      }
      if (cell.fade !== fadeBefore) moved = true;
      /* 错峰上架的等待期也要算「还在动」，否则循环会提前停掉、动画卡在半路 */
      if (cell.fadeDelay > 0) moved = true;
      const shown = cell.fade > 0.012;
      if (cell.group.visible !== shown) { cell.group.visible = shown; moved = true; }
      if (!shown) continue;

      const isSel = idx === selected;
      const isHov = idx === hovered && !isSel && !detailOpen;
      cell.targetLift = isSel ? (detailOpen ? LIFT * 1.15 : LIFT) : (isHov ? HOVER_LIFT : 0);
      if (reduceMotion) cell.lift = cell.targetLift;
      else if (cell.lift !== cell.targetLift) {
        cell.lift = damp(cell.lift, cell.targetLift, 10, dt);
        if (Math.abs(cell.lift - cell.targetLift) < 0.0015) cell.lift = cell.targetLift;
        moved = true;
      }

      const y = ((vr - 1) / 2 - rel + frac) * ROW_GAP + yShift - WALL_DROP;
      const jitter = (cell.slot % 5) * 0.003 - 0.006;
      cell.group.position.set(xFor(idx), y, -cell.col * COL_DEPTH + cell.lift + jitter);
      /* 这一格有没有进到画面里（swapPendingArt 靠它决定能不能屏外换图） */
      cell.onScreen = Math.abs(y) < (vr / 2) * ROW_GAP + CASE_H / 2;
      cell.group.scale.setScalar(1 + cell.lift * 0.05);
      cell.group.rotation.y = isSel ? -WALL_YAW * 0.86 : 0;
      cell.shadow.scale.setScalar(1 + cell.lift * 0.3);

      /* 选中后把其它唱片压暗一点：只靠一圈细框，在亮封面上不够明显 */
      const wantDim = detailOpen ? (isSel ? 1 : 0.36) : (userSelected && !isSel ? 0.8 : 1);
      if (reduceMotion) cell.dim = wantDim;
      else if (cell.dim !== wantDim) {
        cell.dim = damp(cell.dim, wantDim, 8, dt);
        if (Math.abs(cell.dim - wantDim) < 0.004) cell.dim = wantDim;
        moved = true;
      }

      if (cell.reveal < 1) {
        cell.reveal = Math.min(1, cell.reveal + dt / 0.2);
        moved = true;
      }

      let k = cell.dim * cell.fade * (0.86 + 0.14 * cell.reveal);
      if (isHov) k *= 1.07;
      cell.coverMat.color.setScalar(Math.min(1.3, k));
      cell.spineMat.color.copy(cell.spineBase).multiplyScalar(Math.min(1.2, k));
      cell.frame.visible = isSel && cell.fade > 0.4;
    }
    return moved;
  }

  /* ── 相机 ── */
  function placeCamera(dt) {
    let moving = false;
    if (reduceMotion) {
      yaw = yawTarget; pitch = pitchTarget; camDist = aimDist;
    } else {
      if (yaw !== yawTarget) {
        yaw = damp(yaw, yawTarget, 7, dt);
        if (Math.abs(yaw - yawTarget) < 0.0002) yaw = yawTarget; else moving = true;
      }
      if (pitch !== pitchTarget) {
        pitch = damp(pitch, pitchTarget, 7, dt);
        if (Math.abs(pitch - pitchTarget) < 0.0002) pitch = pitchTarget; else moving = true;
      }
      if (camDist !== aimDist) {
        camDist = damp(camDist, aimDist, 5, dt);
        if (Math.abs(camDist - aimDist) < 0.002) camDist = aimDist; else moving = true;
      }
    }

    const cp = Math.cos(pitch);
    camera.position.set(
      aimTarget.x + Math.sin(yaw) * camDist * cp,
      aimTarget.y + Math.sin(pitch) * camDist + CAM_RISE,
      aimTarget.z + Math.cos(yaw) * camDist * cp
    );
    if (reduceMotion) { aimX = aimTarget.x; aimY = aimTarget.y; aimZ = aimTarget.z; }
    else {
      if (aimX !== aimTarget.x) {
        aimX = damp(aimX, aimTarget.x, 6, dt);
        if (Math.abs(aimX - aimTarget.x) < 0.001) aimX = aimTarget.x; else moving = true;
      }
      if (aimY !== aimTarget.y) {
        aimY = damp(aimY, aimTarget.y, 6, dt);
        if (Math.abs(aimY - aimTarget.y) < 0.001) aimY = aimTarget.y; else moving = true;
      }
      if (aimZ !== aimTarget.z) {
        aimZ = damp(aimZ, aimTarget.z, 6, dt);
        if (Math.abs(aimZ - aimTarget.z) < 0.001) aimZ = aimTarget.z; else moving = true;
      }
    }
    camera.lookAt(aimX, aimY, aimZ);

    wall.rotation.set(WALL_PITCH, WALL_YAW, 0);
    /* 雾跟着机位走：近处通透，深处化开 */
    scene.fog.near = camDist * 0.92;
    scene.fog.far = camDist * 2.6;
    return moving;
  }

  let aimDist = 10;

  function updateAim() {
    const base = baseDistance();
    if (detailOpen) {
      const cell = cells.find(function (c) { return c.songIndex === selected && c.group.visible; });
      const p = cell ? cell.group.position : rowOrigin(selected);
      /* 横屏：右侧面板盖住约四分之一，视线往右挪，唱片落到左半边。
         竖屏：详情是贴底抽屉，唱片得抬进上方那条可见带。 */
      const portrait = (camera.aspect || 1) <= 1.2;
      aimTarget.set(p.x + (portrait ? 0 : 0.62), p.y - (portrait ? 1.75 : 0), p.z + 0.2);
      aimDist = base * (portrait ? 0.92 : 0.38);
    } else {
      aimTarget.set(browseAimX, 0, 0);
      aimDist = base;
    }
  }

  let browseAimX = 0;

  /* ── 按需渲染 ──
     没有变化就不画；连续几帧都干净就把循环整个停掉，等下一次输入再唤醒。
     旧版每帧都在重绘（还有呼吸位移和镜头漂移），停下之后画面也静不下来。 */
  let dirty = true, loopOn = false, idleFrames = 0, renderCount = 0;

  function wake() {
    dirty = true;
    if (!loopOn && !disposed) {
      loopOn = true;
      idleFrames = 0;
      clock.getDelta();
      renderer.setAnimationLoop(renderLoop);
      /* 立刻同步画一帧：点击/选中后的反馈不能等下一帧。
         Edge 的「效率模式 / 睡眠标签页」会节流甚至暂停 requestAnimationFrame，
         只靠 setAnimationLoop 的话，点了之后画面可能一直不更新 —— 表现就是「点不动」。 */
      renderLoop();
      startWatchdog();
    } else if (loopOn && performance.now() - lastFrameAt > 100) {
      /* 循环还开着，但上一帧已经是 100ms 以前 —— rAF 卡住了。不等它，自己补一帧。 */
      renderLoop();
    }
  }

  /* rAF 看门狗：只要循环开着，就盯着「上一帧是什么时候画的」。
     超过 150ms 没新帧（rAF 被节流/暂停/丢帧）就自己补一帧，动画不会被卡死。 */
  let lastFrameAt = 0, watchdog = 0;
  function startWatchdog() {
    if (watchdog) return;
    watchdog = setInterval(function () {
      if (disposed || !loopOn) return;
      if (performance.now() - lastFrameAt > 150) renderLoop();
    }, 100);
  }
  function stopWatchdog() {
    if (watchdog) { clearInterval(watchdog); watchdog = 0; }
  }

  function renderLoop() {
    if (disposed) return;
    lastFrameAt = performance.now();
    const dt = Math.min(0.05, clock.getDelta());
    tick++;

    let moving = false;
    if (swapAt && performance.now() >= swapAt) { applySwap(); moving = true; }
    if (swapAt) moving = true;
    const scrollBefore = scroll;
    if (reduceMotion) { scroll = scrollTarget; }
    else if (scroll !== scrollTarget) {
      scroll = damp(scroll, scrollTarget, 9, dt);
      if (Math.abs(scroll - scrollTarget) < 0.002) scroll = scrollTarget; else moving = true;
    }
    /* 画面在滚：鼠标没动，但「悬停的那一张」已经不在光标下面了。
       不清掉的话会有张唱片莫名其妙一直抬着/亮着，跟着内容一起滑走 —— 看着就像闪。 */
    if (scroll !== scrollBefore && hovered !== -1) {
      hovered = -1;
      canvas.style.cursor = 'grab';
    }
    /* 滚动途中也要预取（只按「顶行变没变」触发，一行一次，不是每帧） */
    const topNow = Math.floor(scroll / cols);
    if (topNow !== lastTopRow) { lastTopRow = topNow; prefetchAround(topNow * cols); }

    updateAim();
    if (placeCamera(dt)) moving = true;
    if (layoutCells(dt)) moving = true;

    if (dirty || moving) {
      renderer.render(scene, camera);
      renderCount++;
      dirty = false;
    }
    if (moving || dirty) idleFrames = 0;
    else if (++idleFrames > 3) {
      loopOn = false;
      renderer.setAnimationLoop(null);
    }
  }

  /* ── 输入 ── */
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pressing = false, dragMoved = false;
  let downX = 0, downY = 0, lastX = 0, lastY = 0;
  let downIdx = -1;                 // 按下那一刻命中了谁（画面可能在 up 之前动过）
  let lastPointerUpAt = -1e9;       // 最近一次 pointerup 的时刻（给 click 兜底去重用）
  let lastClickIdx = -1, lastClickT = 0, lastClickX = 0, lastClickY = 0;
  let hoverRaf = 0, hoverX = 0, hoverY = 0;

  /* 射线检测：只把**叶子 Mesh**（每格的盒子）交给 Raycaster，并且不关递归。
     旧版传的是 Group 且 recursive=false → Group.raycast 是空实现 → 命中恒为 0，
     悬停/单击/双击全部失效（这是「点不动」的唯一根因）。 */
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    /* 滚动中矩阵可能落后一帧：拾取前先刷新，否则点的是「上一帧的位置」 */
    camera.updateMatrixWorld();
    wall.updateMatrixWorld(true);
    ray.setFromCamera(pointer, camera);
    const targets = [];
    for (let i = 0; i < cellCount; i++) {
      const c = cells[i];
      if (c.group.visible && c.songIndex >= 0) targets.push(c.sleeve);
    }
    if (!targets.length) return -1;
    const hits = ray.intersectObjects(targets, false);
    if (!hits.length) return -1;
    const cell = hits[0].object.userData.cell;
    return cell && cell.songIndex >= 0 ? cell.songIndex : -1;
  }

  function onPointerDown(ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    pressing = true; dragMoved = false;
    downX = lastX = ev.clientX; downY = lastY = ev.clientY;
    downIdx = pick(ev.clientX, ev.clientY);
    strictArt = false;
    try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }
  }

  function onPointerMove(ev) {
    if (pressing) {
      const dx = ev.clientX - lastX, dy = ev.clientY - lastY;
      lastX = ev.clientX; lastY = ev.clientY;
      if (!dragMoved) {
        /* 阈值之前什么都不动：旧版一有 1px 抖动就改滚动和视角，
           于是「想点的那张」自己滑走了。 */
        if (Math.abs(ev.clientX - downX) + Math.abs(ev.clientY - downY) <= DRAG_THRESHOLD) return;
        dragMoved = true;
        canvas.style.cursor = 'grabbing';
      }
      if (detailOpen) return;      // 详情打开时架子不动，免得唱片从面板后面滑走
      yawTarget = clamp(yawTarget - dx * 0.0020, -0.24, 0.24);
      /* 往上拖 → 架子跟着手往上走（内容跟手），与滚轮同向 */
      scrollTarget = clamp(scrollTarget - dy * 0.016, 0, maxScroll());
      wake();
      return;
    }
    if (detailOpen) return;
    hoverX = ev.clientX; hoverY = ev.clientY;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(function () {   // 悬停拾取每帧最多一次
      hoverRaf = 0;
      if (pressing || disposed) return;
      const idx = pick(hoverX, hoverY);
      if (idx !== hovered) {
        hovered = idx;
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
        if (opts.onHover) opts.onHover(idx >= 0 ? list[idx] : null);
        wake();
      }
    });
  }

  function onPointerUp(ev) {
    if (!pressing) return;
    pressing = false;
    lastPointerUpAt = performance.now();
    try { canvas.releasePointerCapture(ev.pointerId); } catch (e) { /* 忽略 */ }
    canvas.style.cursor = hovered >= 0 ? 'pointer' : 'grab';
    if (ev.type === 'pointercancel') return;                // 被系统取消：什么都不算
    if (dragMoved) {
      /* 拖过之后只有「落点几乎回到起点」才仍然算点击（纯粹手抖） */
      if (Math.abs(ev.clientX - downX) + Math.abs(ev.clientY - downY) > DBL_PX) return;
    }
    handleTap(ev.clientX, ev.clientY);
  }

  /* 一次「点中」的完整语义：pointerup / click / dblclick 三条路都走这里，
     所以任何一条事件被浏览器吞掉，另外两条照样能选中和打开。 */
  function handleTap(x, y) {
    /* up 这一刻画面可能已经滚过去了，所以先按 up 的位置拾取，拾不到再退回
       按下那一刻命中的那张 —— 否则「点的时候明明在这儿」就会点空。 */
    let idx = pick(x, y);
    if (idx < 0) idx = downIdx;
    if (idx < 0) {
      /* 点在空处：详情开着就关掉（最符合直觉），否则什么都不做 */
      if (detailOpen && opts.onDismiss) opts.onDismiss();
      return;
    }
    const now = performance.now();
    const prevIdx = lastClickIdx;
    const isDouble = prevIdx >= 0 && (now - lastClickT) <= DBL_MS &&
      Math.abs(x - lastClickX) + Math.abs(y - lastClickY) <= DBL_PX;
    lastClickIdx = idx; lastClickT = now;
    lastClickX = x; lastClickY = y;

    if (detailOpen) {
      if (idx !== selected) { select(idx, false); if (opts.onOpen) opts.onOpen(list[idx], idx); }
      return;
    }
    /* 双击：打开的是**第一次点的那张**。第一次点击可能已经把墙带着滚了一点，
       第二次落点下面已经换成别的唱片了 —— 按第二次的命中去开就永远开不对。 */
    if (isDouble) {
      const target = (prevIdx >= 0 && list[prevIdx]) ? prevIdx : idx;
      select(target, false);
      if (opts.onOpen) opts.onOpen(list[target], target);
      return;
    }
    if (idx === selected) { if (opts.onOpen) opts.onOpen(list[idx], idx); return; }
    select(idx, true);
  }

  /* click 兜底：pointer 事件被浏览器吞掉时（Edge 的某些模式、嵌入环境、
     指针捕获失败），浏览器仍然会派发最朴素的 click。pointerup 刚处理过就跳过，
     否则拖动结束时也会紧跟一个 click，会把拖动误判成点击。 */
  function onClick(ev) {
    if (pressing) return;
    if (performance.now() - lastPointerUpAt <= 150) return;   // pointerup 已经处理过这一次
    downIdx = -1;                                             // 别拿上一按的命中当兜底
    handleTap(ev.clientX, ev.clientY);
  }

  /* 原生 dblclick 兜底：万一两次 pointerup 都被判成拖动，浏览器还是会把
     dblclick 送过来，这里照样能开。 */
  function onDblClick(ev) {
    if (detailOpen) return;
    const fresh = lastClickIdx >= 0 && (performance.now() - lastClickT) <= DBL_MS;
    let target = fresh ? lastClickIdx : pick(ev.clientX, ev.clientY);
    if (target < 0) target = pick(ev.clientX, ev.clientY);
    if (target < 0 || !list[target]) return;
    select(target, false);
    if (opts.onOpen) opts.onOpen(list[target], target);
  }

  /* 指针捕获偶尔会失败（某些浏览器/嵌入环境），这时 pointerup 会落到别处。
     在 window 捕获阶段再兜一层：只要还在按着，就由这里收尾。 */
  function onWinPointerUp(ev) {
    if (pressing) onPointerUp(ev);
  }

  function onPointerLeave() {
    if (pressing) return;
    if (hovered !== -1) {
      hovered = -1;
      canvas.style.cursor = 'grab';
      if (opts.onHover) opts.onHover(null);
      wake();
    }
  }

  function onWheel(ev) {
    if (detailOpen) return;
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 18 : ev.deltaMode === 2 ? 400 : 1;
    strictArt = false;
    scrollTarget = clamp(scrollTarget + ev.deltaY * unit * 0.010, 0, maxScroll());
    wake();
  }

  function isTyping(ev) {
    const el = ev.target;
    if (!el || !el.tagName) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function onKey(ev) {
    if (isTyping(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (detailOpen) return;
    const step = ev.shiftKey ? cols * 2 : cols;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); select(selected + cols, true); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); select(selected - cols, true); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); select(selected + 1, true); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); select(selected - 1, true); }
    else if (ev.key === 'PageDown') { ev.preventDefault(); select(selected + step, true); }
    else if (ev.key === 'PageUp') { ev.preventDefault(); select(selected - step, true); }
    else if (ev.key === 'Home') { ev.preventDefault(); select(0, true); }
    else if (ev.key === 'End') { ev.preventDefault(); select(list.length - 1, true); }
    else if (ev.key === 'Enter') {
      if (opts.onOpen && list[selected]) { ev.preventDefault(); opts.onOpen(list[selected], selected); }
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointerup', onWinPointerUp, true);
  window.addEventListener('pointercancel', onWinPointerUp, true);
  window.addEventListener('keydown', onKey);
  canvas.style.cursor = 'grab';

  /* ── 选择 ── */
  /* 只有这张唱片**没有完整出现在画面里**时才滚墙。
     旧版按「行号是否在 topRow..topRow+span」判断，会把明明看得见的边缘行也滚走，
     于是点一下整面墙滑一截，紧接着的第二下就点到了别的唱片上（双击打不开）。 */
  function ensureVisible(idx) {
    const row = Math.floor(idx / cols);
    const vr = visibleRows();
    const topRow = Math.floor(scrollTarget / cols);
    const frac = (scrollTarget - topRow * cols) / cols;
    const pad = (CASE_H / 2) / ROW_GAP;          // 唱片自身半高（换算成行）
    const lo = pad - 0.5, hi = vr - 0.5 - pad;   // 行中心落在这个区间内 = 完整可见
    const r = row - topRow - frac;
    if (r < lo) scrollTarget += (lo - r) * cols;
    else if (r > hi) scrollTarget -= (r - hi) * cols;
    scrollTarget = clamp(scrollTarget, 0, maxScroll());
  }

  function select(index, notify) {
    if (!list.length) return;
    selected = clamp(index, 0, list.length - 1);
    userSelected = true;
    strictArt = false;
    ensureVisible(selected);
    if (notify && opts.onSelect) opts.onSelect(list[selected], selected);
    wake();
  }

  /* ── 换分类/搜索 ── */
  function setList(nextList, options) {
    const animate = !(options && options.instant) && !reduceMotion && list.length > 0;
    list = (nextList || []).slice();
    selected = 0; hovered = -1; detailOpen = false;
    userSelected = false; strictArt = true;
    scrollTarget = 0;
    if (!animate) {
      scroll = 0; swapAt = 0;
      cells.forEach(function (c) {
        c.songIndex = -1; c.fadeDelay = 0; c.fade = 0; c.want = 0; c.waitStart = 0;
      });
      prefetchAround(0);
      dirty = true;
      wake();
      return;
    }
    /* 逐格错峰「收架 → 上架」：先整体淡出，到点再换歌、依次淡入。
       不做缩放弹跳，也不在动画中途换贴图（那正是闪烁的来源之一）。 */
    cells.forEach(function (c) { c.want = 0; c.fadeDelay = 0; });
    swapAt = performance.now() + 200;
    wake();
  }

  function applySwap() {
    swapAt = 0;
    strictArt = true; userSelected = false;
    scroll = 0; scrollTarget = 0;
    cells.forEach(function (c) {
      c.songIndex = -1;
      c.fadeDelay = 0.02 + c.col * 0.018 + c.row * 0.010;
    });
    prefetchAround(0);
    dirty = true;
  }

  function focusSong(index) {
    if (!list.length) return;
    selected = clamp(index, 0, list.length - 1);
    userSelected = true; strictArt = false;
    scrollTarget = clamp(Math.floor(selected / cols) * cols - cols * 2, 0, maxScroll());
    if (opts.onSelect) opts.onSelect(list[selected], selected);
    wake();
  }

  /* ── 尺寸 ──
     只在列数真的变了才重置滚动位置；移动端地址栏伸缩那种几像素的变化
     不该让整面墙跳回顶部、封面全部重画。 */
  let lastW = 0, lastH = 0, resizeRaf = 0;

  function resize() {
    resizeRaf = 0;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2 && cells.length) return;
    lastW = w; lastH = h;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const changed = configureGrid();
    browseAimX = solveAimX();
    if (changed) {
      scroll = 0; scrollTarget = 0;
      strictArt = true; userSelected = false;
      cells.forEach(function (c) { c.songIndex = -1; c.fade = 0; c.fadeDelay = 0; c.pendingArt = ''; });
    }
    scrollTarget = clamp(scrollTarget, 0, maxScroll());
    aimDist = baseDistance();
    prefetchAround(Math.floor(scroll / cols) * cols);
    lastTopRow = Math.floor(scroll / cols);
    dirty = true;
    wake();
  }

  const ro = new ResizeObserver(function () {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(resize);
  });
  ro.observe(host);

  /* ── 初始化 ── */
  const clock = new THREE.Clock();
  configureGrid();
  resize();
  aimDist = camDist = baseDistance();
  browseAimX = solveAimX();
  aimTarget.set(browseAimX, 0, 0);
  aimX = browseAimX;
  prefetchAround(0);
  wake();

  function onVisibility() {
    if (document.hidden) {
      if (loopOn) { loopOn = false; renderer.setAnimationLoop(null); }
      stopWatchdog();
    } else if (!disposed) { dirty = true; wake(); }
  }
  document.addEventListener('visibilitychange', onVisibility);

  return {
    setList: setList,
    focusSong: focusSong,
    select: select,
    scrollBy: function (dy) {
      strictArt = false;
      scrollTarget = clamp(scrollTarget + dy, 0, maxScroll());
      wake();
    },
    setDetailOpen: function (open) {
      detailOpen = !!open;
      if (!open) ensureVisible(selected);
      wake();
    },
    getSelected: function () { return selected; },
    getList: function () { return list; },
    /* 验收用：把屏幕坐标换算成命中的歌曲下标（-1 = 没点中任何唱片） */
    pickAt: function (clientX, clientY) { return pick(clientX, clientY); },
    debug: function () {
      const selCell = cells.filter(function (c) {
        return c.songIndex === selected && c.group.visible;
      })[0];
      const p0 = cells[0] ? cells[0].group.position.clone().project(camera) : null;
      const p1 = cells[cols - 1] ? cells[cols - 1].group.position.clone().project(camera) : null;
      return {
        dist: +camDist.toFixed(3),
        aim: [+aimX.toFixed(3), +aimY.toFixed(3), +aimZ.toFixed(3)],
        fov: camera.fov, aspect: +camera.aspect.toFixed(3),
        cols: cols, rows: rows, cells: cellCount,
        host: [host.clientWidth, host.clientHeight],
        base: +baseDistance().toFixed(3),
        ndc0: p0 ? [+p0.x.toFixed(3), +p0.y.toFixed(3)] : null,
        ndcLast: p1 ? [+p1.x.toFixed(3), +p1.y.toFixed(3)] : null,
        sel: selected,
        /* 取景探针：实时相机下封面墙左右外缘的 NDC（-1 = 画面左沿，+1 = 右沿）。
           左右不等就说明墙在画面里是偏的 —— 像素截图看不准（深色封面会被判成背景）。 */
        edges: (function () {
          if (cols < 2 || !cells.length) return null;
          const hw = CASE_W / 2;
          const c0 = cells[0], cN = cells[cols - 1];
          const h0 = c0.group.position.z, hN = cN.group.position.z;
          const e = [
            new THREE.Vector3(c0.group.position.x - hw, 0, h0),
            new THREE.Vector3(c0.group.position.x + hw, 0, h0),
            new THREE.Vector3(cN.group.position.x - hw, 0, hN),
            new THREE.Vector3(cN.group.position.x + hw, 0, hN),
          ].map(function (v) { return v.applyMatrix4(wall.matrixWorld); });
          camera.updateMatrixWorld();
          const xs = e.map(function (v) { return +v.project(camera).x.toFixed(3); });
          return { pts: xs, left: Math.min(xs[0], xs[1]), right: Math.max(xs[2], xs[3]) };
        })(),
        hovered: hovered,
        selCell: selCell ? selCell.songIndex : -1,
        selSong: selCell && list[selCell.songIndex] ? list[selCell.songIndex].name : null,
        listAtSel: (list[selected] || {}).name || null,
        scroll: +scroll.toFixed(3),
        scrollTarget: +scrollTarget.toFixed(3),
        maxScroll: maxScroll(),
        renders: renderCount,
        loopOn: loopOn,
        paints: stats.paints,
        artLoads: stats.artLoads,
        swaps: stats.swaps,
        strictArt: strictArt,
        userSelected: userSelected,
        artCached: artCache.size,
        artInflight: artInflight,
        first: cells.slice(0, 8).map(function (c) {
          return {
            slot: c.slot, idx: c.songIndex,
            name: (list[c.songIndex] || {}).name || null,
            art: !!((list[c.songIndex] || {}).art),
            mode: c.mode,
            fade: +c.fade.toFixed(2),
            lift: +c.lift.toFixed(3),
          };
        }),
        /* 每格的屏幕坐标（供验收脚本做真实鼠标点击） */
        screen: cells.slice(0, cellCount).map(function (c) {
          if (!c.group.visible || c.songIndex < 0) return null;
          const v = c.group.position.clone().project(camera);
          const r = canvas.getBoundingClientRect();
          return {
            idx: c.songIndex,
            x: Math.round(r.left + (v.x * 0.5 + 0.5) * r.width),
            y: Math.round(r.top + (-v.y * 0.5 + 0.5) * r.height),
            lift: +c.lift.toFixed(3),
            fade: +c.fade.toFixed(2),
            mode: c.mode,
            on: !!c.onScreen,
            pend: !!c.pendingArt,
            name: (list[c.songIndex] || {}).name || null,
          };
        }),
      };
    },
    destroy: function () {
      disposed = true;
      renderer.setAnimationLoop(null);
      loopOn = false;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('wheel', onWheel);
      stopWatchdog();
      window.removeEventListener('pointerup', onWinPointerUp, true);
      window.removeEventListener('pointercancel', onWinPointerUp, true);

      cells.forEach(function (c) { c.tex.dispose(); c.coverMat.dispose(); c.spineMat.dispose(); });
      artCache.forEach(function (e) { if (e.tex) e.tex.dispose(); });
      artCache.clear();
      artQueue.length = 0;

      sleeveGeom.dispose(); coverGeom.dispose(); spineGeom.dispose();
      edgeGeom.dispose(); frameBarH.dispose(); frameBarV.dispose(); shadowGeom.dispose();
      sleeveMat.dispose(); edgeMat.dispose(); frameMat.dispose();
      shadowMat.dispose(); shadowTex.dispose();
      backdrop.dispose();
      scene.environment = null;
      if (envRT) envRT.dispose();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      cells.length = 0;
    },
  };
}
