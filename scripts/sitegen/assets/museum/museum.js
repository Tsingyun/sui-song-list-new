/* ═══════════════════════════════════════════════════════════════════════════
   岁己SUI · 3D 音乐档案馆 —— 三维唱片架
   ───────────────────────────────────────────────────────────────────────────
   借鉴 Rhine Music 的空间语言（斜视阵列、玻璃盒、景深雾、阻尼镜头），
   但按本站的现实约束重写：

     · 没有 GLB/CD 模型 → 用基本几何体拼出「有厚度的盒子」：托盘 + 封面 +
       前盖玻璃 + 印刷侧脊 + 边缘高光条，厚度是真的，不是贴图假装的。
     · 1172 首歌不能同时建模 → 只维护 cols×rows 个格子循环复用（和 Rhine 的
       pool 同一思路），滚出视野的格子直接换歌换贴图。
     · 不用后处理链（SSAO/Bokeh 在移动端太贵）→ 用「同色雾 + 深度错位 +
       远处封面靠 mipmap 自然发虚 + CSS 暗角」建立纵深。
     · 玻璃分两档：high 用 transmission 真折射，mid 用高光 + 环境反射假玻璃。

   模块只做「场景 + 输入 + 相机」，界面/详情/搜索都在 view-museum.js 里，
   两者通过回调解耦。
   ═══════════════════════════════════════════════════════════════════════════ */

import * as THREE from './vendor/three.module.js';
import { drawCover, paletteFor } from './covers.js';

/* ── 唱片盒尺寸（世界单位，1 = 一张封面高） ── */
const CASE_W = 1.09;
const CASE_H = 1.0;
const CASE_D = 0.095;
const COVER = 0.92;
const COL_GAP = 1.40;
const ROW_GAP = 1.19;
const COL_DEPTH = 0.15;      // 每列的景深错位：右列往后站一点

const FOV = 34;
const LIFT = 0.40;           // 选中后向观众突出的距离

/* 墙面轻微侧转（制造斜视纵深）。转轴在原点，近侧会被放大、远侧缩小，
   左右留白因此对不上 —— 补偿量按屏幕比例变化，写死常数在窄屏会过度校正，
   所以改成每帧用最外两列的实际投影量出来（见 updateCamera 里的 autoDx）。 */
const WALL_YAW = -0.055;
const COL_FILL = 1.02;       // 墙宽相对画面的比值：>1 表示最外两张略微出血
const WALL_DROP = 0.09;      // 整墙略微下沉：选中那张会前移放大，顶排需要这点余量

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function isMobile() {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
}

/* ── 环境贴图：一张程序化的「暗室 + 两盏柔光」全景，玻璃才有东西可反射 ── */
function makeEnvTexture() {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#26303f');
  g.addColorStop(0.42, '#151b24');
  g.addColorStop(0.62, '#0b0e13');
  g.addColorStop(1, '#05070a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  function blob(x, y, r, color, alpha) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  blob(w * 0.22, h * 0.26, 230, '#ffe6bd', 0.85);   // 左上暖主光
  blob(w * 0.72, h * 0.30, 190, '#bcd4f2', 0.55);   // 右侧冷补光
  blob(w * 0.52, h * 0.06, 150, '#fff6e6', 0.35);   // 顶部灯带
  blob(w * 0.88, h * 0.72, 260, '#0a0d12', 0.9);    // 右下压暗

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* 封面体量小、贴图多，单独一张「柔光斑」给选中项当底光 */
function makeGlowTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,232,196,.55)');
  g.addColorStop(0.45, 'rgba(210,180,130,.20)');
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
  let dates = opts.dates || {};
  let cols = 5, rows = 6;
  let cellCount = 0;
  let list = songs;               // 当前分类/搜索后的列表

  let scroll = 0, scrollTarget = 0;
  let yaw = 0, yawTarget = 0, pitch = 0, pitchTarget = 0;
  let selected = 0;
  let hovered = -1;
  let detailOpen = false;
  let disposed = false;
  /* 画质：URL 上的 ?quality=high|mid 可强制指定（排障、截图用），
     否则桌面 high、移动端 mid，跑起来太慢还会自动降一档（见 renderLoop）。 */
  const qualityParam = (function () {
    const m = /[?&]quality=(high|mid)\b/.exec(location.search);
    return m ? m[1] : '';
  })();
  let quality = qualityParam || (isMobile() ? 'mid' : 'high');
  const qualityLocked = !!qualityParam;

  /* ── renderer / scene / camera ── */
  const canvas = document.createElement('canvas');
  canvas.className = 'museum-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor('#0a0d12', 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = quality === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0d12');
  scene.fog = new THREE.Fog('#0a0d12', 8, 24);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);

  const envSource = makeEnvTexture();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(envSource);
  scene.environment = envRT.texture;
  envSource.dispose();
  pmrem.dispose();

  /* ── 灯光：一盏暖主光 + 冷侧补 + 极低环境，暗室里的一束展陈光 ── */
  const hemi = new THREE.HemisphereLight(0x8fa6c4, 0x0a0806, 0.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff1dc, 1.75);
  key.position.set(4.6, 7.4, 6.2);
  key.castShadow = quality === 'high';
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 40;
  key.shadow.normalBias = 0.02;
  key.shadow.bias = -0.0004;
  scene.add(key);

  const warm = new THREE.PointLight(0xffd9a3, 42, 22, 2);
  warm.position.set(-5.4, 3.0, 4.6);
  scene.add(warm);

  const cool = new THREE.PointLight(0x9db8dc, 26, 20, 2);
  cool.position.set(6.2, -1.6, 3.4);
  scene.add(cool);

  /* ── 共享材质 ── */
  const trayMat = new THREE.MeshStandardMaterial({
    color: '#14161b', roughness: 0.82, metalness: 0.12,
  });

  function glassMaterial() {
    if (quality === 'high') {
      return new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        metalness: 0,
        roughness: 0.07,
        transmission: 0.96,
        thickness: 0.06,
        ior: 1.52,
        reflectivity: 0.42,
        envMapIntensity: 0.95,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: '#dfe8f2',
      metalness: 0,
      roughness: 0.12,
      transparent: true,
      opacity: 0.16,
      envMapIntensity: 1.8,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  let glassMat = glassMaterial();

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xe6f2ff, transparent: true, opacity: 0.30,
  });
  /* 顶边：从上往下看时能看见的那一条塑料厚度 */
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#c9d4e0', roughness: 0.3, metalness: 0.05,
    transparent: true, opacity: 0.55,
  });
  const rimGeom = new THREE.BoxGeometry(CASE_W, 0.016, CASE_D);

  /* 封面玻璃上那道斜向反光：一张渐变贴图，跟随镜头轻微位移 */
  function makeSheenTexture() {
    const w = 128, h = 128;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, h, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.46, 'rgba(255,255,255,0)');
    g.addColorStop(0.54, 'rgba(255,255,255,.42)');
    g.addColorStop(0.62, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const sheenTex = makeSheenTexture();
  const sheenMats = [];
  for (let i = 0; i < 6; i++) {
    sheenMats.push(new THREE.MeshBasicMaterial({
      map: sheenTex, transparent: true, opacity: 0.12 + (i % 3) * 0.035,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  }

  /* 墙后的一层房间光：不是背景图，是一块加色光斑，
     让墙的轮廓从纯黑里浮出来，也给玻璃边缘提供一点环境亮度。 */
  function makeRoomGlow(inner, mid) {
    const N = 256;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, N, N);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const roomWarmTex = makeRoomGlow('rgba(120,96,62,.85)', 'rgba(70,56,36,.30)');
  const roomWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 17),
    new THREE.MeshBasicMaterial({ map: roomWarmTex, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false })
  );
  roomWarm.position.set(-1.2, 0.8, -4.4);
  scene.add(roomWarm);

  const roomCoolTex = makeRoomGlow('rgba(60,92,132,.7)', 'rgba(34,52,78,.24)');
  const roomCool = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ map: roomCoolTex, transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false })
  );
  roomCool.position.set(5.6, -1.2, -3.6);
  scene.add(roomCool);

  /* 选中项的底光 */
  function makeContactShadow() {
    const w = 64, h = 64;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,.85)');
    g.addColorStop(0.55, 'rgba(0,0,0,.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const shadowTex = makeContactShadow();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex, transparent: true, opacity: 0.75, depthWrite: false,
  });
  const shadowGeom = new THREE.PlaneGeometry(CASE_W * 1.5, CASE_H * 1.35);

  const glowTex = makeGlowTexture();
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex, transparent: true, opacity: 0.0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(2.6, 2.6, 1);
  scene.add(glow);

  /* ── 墙（整组，方便整体倾斜/位移） ── */
  const wall = new THREE.Group();
  scene.add(wall);

  const coverGeom = new THREE.PlaneGeometry(COVER, COVER);
  const glassGeom = new THREE.BoxGeometry(CASE_W, CASE_H, 0.032);
  const trayGeom = new THREE.BoxGeometry(CASE_W - 0.012, CASE_H - 0.012, 0.072);
  const spineGeom = new THREE.BoxGeometry(0.092, CASE_H - 0.01, CASE_D);
  const edgeGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(CASE_W, CASE_H, CASE_D));
  const sheenGeom = new THREE.PlaneGeometry(COVER, COVER);

  const cells = [];

  const artLoader = new THREE.TextureLoader();

  function buildCell() {
    const group = new THREE.Group();

    const contact = new THREE.Mesh(shadowGeom, shadowMat);
    contact.position.z = -0.085;
    contact.renderOrder = -1;
    group.add(contact);

    const tray = new THREE.Mesh(trayGeom, trayMat);
    tray.position.z = -0.034;
    tray.castShadow = false;
    tray.receiveShadow = true;
    group.add(tray);

    const coverMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: 0.62, metalness: 0.04,
    });
    const cover = new THREE.Mesh(coverGeom, coverMat);
    cover.position.z = 0.0035;
    cover.receiveShadow = true;
    group.add(cover);

    const glass = new THREE.Mesh(glassGeom, glassMat);
    glass.position.z = 0.014;
    group.add(glass);

    const edges = new THREE.LineSegments(edgeGeom, edgeMat);
    group.add(edges);

    const spineMat = new THREE.MeshStandardMaterial({
      color: '#2a2620', roughness: 0.72, metalness: 0.06,
    });
    const spine = new THREE.Mesh(spineGeom, spineMat);
    spine.position.set(-(CASE_W / 2) + 0.039, 0, 0.002);
    group.add(spine);

    const rim = new THREE.Mesh(rimGeom, rimMat);
    rim.position.set(0, CASE_H / 2 - 0.008, 0.004);
    group.add(rim);

    const sheen = new THREE.Mesh(sheenGeom, sheenMats[cells.length % sheenMats.length]);
    sheen.position.z = 0.031;
    sheen.renderOrder = 2;
    group.add(sheen);

    const cv = document.createElement('canvas');
    cv.width = cv.height = quality === 'high' ? 384 : 320;

    const cell = {
      group: group, cover: cover, coverMat: coverMat, spineMat: spineMat,
      canvas: cv, texture: null, songIndex: -1, slot: 0, col: 0, row: 0,
      anim: null, pendingIndex: -1, pendingSerial: 0, lift: 0, targetLift: 0,
    };
    cells.push(cell);
    wall.add(group);
    return cell;
  }

  function disposeCellTexture(cell) {
    if (cell.texture) { cell.texture.dispose(); cell.texture = null; }
  }

  function paintCell(cell, index) {
    const song = list[index];
    if (!song) return;
    /* 关键：每次重画都作废所有在途的封面请求。
       只按下标复核是不够的 —— 列表换序后「同一个下标」会是另一首歌，
       旧请求回来时下标正好对得上，就会把别人的封面贴到这张上。 */
    cell.artToken = (cell.artToken || 0) + 1;
    cell.artKey = artKeyOf(song);
    drawCover(cell.canvas, song, {
      size: cell.canvas.width, serial: song.i + 1,
    });
    const tex = new THREE.CanvasTexture(cell.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    disposeCellTexture(cell);
    cell.texture = tex;
    cell.coverMat.map = tex;
    cell.coverMat.needsUpdate = true;
    cell.songIndex = index;
    cell.spineMat.color.set(paletteFor(song).accent).multiplyScalar(0.55);
    // 有确认过的原曲封面就换上；换不成功（404/离线）就保留刚画的默认封面
    if (song.art) loadArtwork(cell, cell.artToken, cell.artKey, song.art);
  }

  function artKeyOf(song) {
    return (song.name || '') + '\u0000' + (song.artist || '');
  }

  /* 真实封面是异步的：加载回来的那一刻，格子可能已经换成别的歌了，
     所以令牌（每次重画必换）与「歌名+原唱」双重核对，否则会出现「A 的歌配 B 的图」。 */
  function loadArtwork(cell, token, key, url) {
    artLoader.load(url, function (tex) {
      if (disposed || cell.artToken !== token || cell.artKey !== key) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      if (cell.texture && cell.texture !== tex) cell.texture.dispose();
      cell.texture = tex;
      cell.coverMat.map = tex;
      cell.coverMat.needsUpdate = true;
    }, undefined, function () {
      /* 加载失败：静默保留默认封面，不弹错、不留空白 */
    });
  }

  /* ── 网格重建（列数随视口变） ──
     取景不再「把整面墙塞进画面」：宽屏下那样会让每张封面小到看不清。
     改成先定「屏幕上要看几行」，据此算距离，再按距离反推该有多少列 + 一圈余量。
     于是墙总是略微出血到画面外，像真的走到一排唱片架前面。 */
  function visibleRowsFor(aspect) {
    if (aspect > 1.7) return 3.5;
    if (aspect > 1.2) return 3.7;
    if (aspect > 0.8) return 4.0;
    return 4.6;
  }

  function configureGrid() {
    const aspect = camera.aspect || 1;
    const vh = visibleRowsFor(aspect);
    const visibleCols = vh * (ROW_GAP / COL_GAP) * aspect;
    const nextCols = Math.min(10, Math.max(2, Math.ceil(visibleCols - 0.35)));
    // 行数缓冲按「取景距离真正能看到几行」来算：竖屏的距离是被列宽顶上去的，
    // 实际可见行数会多于目标行数，仍按目标行数留缓冲就会在滚动时露出空行。
    const filledRows = (2 * distanceFor(nextCols, aspect)
      * Math.tan(THREE.MathUtils.degToRad(FOV) / 2)) / ROW_GAP;
    const nextRows = Math.ceil(Math.max(vh, filledRows)) + 3;

    if (nextCols === cols && nextRows === rows && cells.length) return false;
    cols = nextCols; rows = nextRows;

    while (cells.length < cols * rows) buildCell();
    cellCount = cols * rows;
    cells.forEach(function (c, i) {
      c.slot = i;
      c.col = i % cols;
      c.row = Math.floor(i / cols);
      c.group.position.x = (c.col - (cols - 1) / 2) * COL_GAP;
      c.group.position.z = -c.col * COL_DEPTH;
      c.group.visible = i < cellCount;
      c.songIndex = -1;
    });
    key.shadow.camera.left = -(cols * COL_GAP) / 2 - 2;
    key.shadow.camera.right = (cols * COL_GAP) / 2 + 2;
    key.shadow.camera.top = (rows * ROW_GAP) / 2 + 2;
    key.shadow.camera.bottom = -(rows * ROW_GAP) / 2 - 2;
    key.shadow.camera.updateProjectionMatrix();
    return true;
  }

  /* 取景距离：纵向让「该看到的行数」铺满画面；横向保证整墙卡进画面。
     只按行数定距离的话，竖屏手机会因为画面窄而把左右两列各切掉 2 成多，
     看起来像被裁坏了 —— 所以再算一个「墙宽正好占满 102% 画面」的距离，取大的那个。
     谁更紧就用谁：宽屏是行数说了算，竖屏是列宽说了算。 */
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
  function rowOrigin(index) {
    const idx = clamp(index, 0, Math.max(0, list.length - 1));
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const baseRow = Math.floor(scrollTarget / cols);
    const frac = (scrollTarget - baseRow * cols) / cols;
    return {
      x: xFor(idx),
      y: ((visibleRows() - 1) / 2 - (row - baseRow) + frac) * ROW_GAP + yShiftForShortList() - WALL_DROP,
      z: -col * COL_DEPTH,
    };
  }

  /* 最后一行没摆满时（搜索只剩几首、筛选后收尾）把它居中，
     否则那几张会孤零零贴在左上角，看着像渲染失败。 */
  function xFor(index) {
    const col = ((index % cols) + cols) % cols;
    const row = Math.floor(index / cols);
    const inRow = Math.min(cols, list.length - row * cols);
    const shift = (inRow > 0 && inRow < cols) ? (cols - inRow) * COL_GAP / 2 : 0;
    return (col - (cols - 1) / 2) * COL_GAP + shift;
  }

  /* 结果不满一屏时整块上下居中（同样是搜索/筛选后的收尾状态） */
  function yShiftForShortList() {
    const totalRows = Math.ceil(list.length / cols);
    const vr = visibleRows();
    return totalRows > 0 && totalRows < vr ? (totalRows - vr) / 2 * ROW_GAP : 0;
  }

  /* ── 每帧：把格子摆到位置、换歌、做选中/悬停的抬升 ── */
  const pending = [];

  function applyPending(maxCount) {
    let n = 0;
    while (pending.length && n < maxCount) {
      const job = pending.shift();
      if (job.cell && job.cell.pendingIndex === job.index) paintCell(job.cell, job.index);
      n++;
    }
  }

  function layoutCells() {
    const base = Math.floor(scroll / cols) * cols;
    const frac = (scroll - base) / cols;
    for (let i = 0; i < cellCount; i++) {
      const cell = cells[i];
      const idx = base + cell.slot;
      const visible = idx >= 0 && idx < list.length;
      cell.group.visible = visible;
      if (!visible) continue;

      const targetSong = idx;
      if (cell.songIndex !== targetSong && cell.pendingIndex !== targetSong) {
        cell.pendingIndex = targetSong;
        if (cell.songIndex < 0) {
          paintCell(cell, targetSong);          // 首次上架直接画，不做过渡
          cell.pendingIndex = -1;
        } else {
          pending.push({ cell: cell, index: targetSong });
        }
      }

      const y = ((visibleRows() - 1) / 2 - cell.row + frac) * ROW_GAP - WALL_DROP;
      const breathe = reduceMotion ? 0 : Math.sin(clock.elapsedTime * 0.55 + cell.col * 0.7) * 0.006;
      cell.group.position.y = y + breathe + yShiftForShortList();
      cell.group.position.x = xFor(idx);
      cell.group.position.z = -cell.col * COL_DEPTH;

      const isSel = targetSong === selected && !detailOpen;
      cell.targetLift = isSel ? LIFT : (targetSong === hovered ? 0.08 : 0);
      cell.lift = reduceMotion ? cell.targetLift : damp(cell.lift, cell.targetLift, 9, lastDt);
      cell.group.position.z = -cell.col * COL_DEPTH + cell.lift;

      /* 详情态：只压暗「非当前这张」，环境后退、主角不跟着一起暗。
         改的是材质 color（乘在贴图上），比整体 filter 更准，也不用重建贴图。 */
      const wantDim = detailOpen && targetSong !== selected ? 0.42 : 1;
      cell.dim = reduceMotion ? wantDim : damp(cell.dim === undefined ? 1 : cell.dim, wantDim, 7, lastDt);
      if (cell.coverMat) cell.coverMat.color.setScalar(cell.dim);
      if (cell.spineMat) cell.spineMat.color.setScalar(cell.dim);

      const s = 1 + cell.lift * 0.045;
      cell.group.scale.setScalar(s);
      /* 固定种子的微错位：看起来像被人随手摆过，又不会每帧乱动 */
      const jitterZ = (cell.slot % 5) * 0.004 - 0.008;
      cell.group.position.z += jitterZ;
      cell.group.rotation.y = (detailOpen && isSel ? -0.10 : 0) + (cell.slot % 3) * 0.004;

      if (cell.anim) {
        cell.anim.t += lastDt;
        const p = clamp((cell.anim.t - cell.anim.delay) / cell.anim.dur, 0, 1);
        const k = 1 - 0.16 * Math.sin(Math.PI * p);
        cell.group.scale.multiplyScalar(k);
        if (p > 0.5 && cell.pendingIndex >= 0) {
          paintCell(cell, cell.pendingIndex);
          cell.pendingIndex = -1;
        }
        if (p >= 1) cell.anim = null;
      }
    }
  }

  /* ── 相机 ── */
  const aim = new THREE.Vector3(0, 0, 0);
  let camDist = 10;
  let autoDx = 0;              // 侧转造成的左右留白补偿（每帧按实际投影更新）

  /* 侧转补偿：墙面绕原点转 θ，近侧被放大、远侧被缩小，左右留白因此不等。
     偏移量随「半墙宽的平方 / 视距」增长（窄屏列少、离得远，几乎不用补；
     宽屏六列时最明显），系数按三档视口的实测留白差标定。
     写成开式而不是「量一帧再修正」：反馈式在低帧率下会左右摆，这个不会。 */
  function turnBias() {
    if (cols < 2) return 0;
    const x0 = (cols - 1) / 2 * COL_GAP;
    return 2.6 * x0 * x0 * Math.sin(WALL_YAW) / Math.max(1, baseDistance());
  }

  function updateCamera(dt) {
    const base = baseDistance();
    const idleYaw = reduceMotion ? 0 : Math.sin(clock.elapsedTime * 0.11) * 0.006;
    const idlePitch = reduceMotion ? 0 : Math.cos(clock.elapsedTime * 0.09) * 0.004;

    let targetAim;
    let targetDist;
    if (detailOpen) {
      const cell = cells.find(function (c) { return c.songIndex === selected && c.group.visible; });
      const p = cell ? cell.group.position : rowOrigin(selected);
      /* 两种详情排布：
         横屏 —— 右侧面板盖住 1/4 画面，视线往右挪，唱片落到左半边；
         竖屏 —— 详情是贴底抽屉，占掉下面 68%，唱片得抬到上方那条可见带里，
                 并且拉远一点（不拉远会被抽屉整个吃掉，只剩一片黑）。 */
      const portrait = (camera.aspect || 1) <= 1.2;
      const shift = portrait ? 0 : 0.62;
      /* 竖屏可见带只有画面上面三成，按那条带的高度反推：视线压到唱片下方 1.75，
         唱片就落在带内居中；距离只轻微拉近，太大就塞不进这条窄带。 */
      const lift = portrait ? 1.75 : 0;
      targetAim = new THREE.Vector3(p.x + shift, p.y - lift, p.z + 0.22);
      targetDist = base * (portrait ? 0.92 : 0.36);
    } else {
      autoDx = reduceMotion ? turnBias() : damp(autoDx, turnBias(), 6, dt);
      targetAim = new THREE.Vector3(autoDx, 0, 0);
      targetDist = base;
    }
    yaw = reduceMotion ? yawTarget : damp(yaw, yawTarget, 6, dt);
    pitch = reduceMotion ? pitchTarget : damp(pitch, pitchTarget, 6, dt);
    camDist = reduceMotion ? targetDist : damp(camDist, targetDist, 5, dt);

    const y = yaw + idleYaw;
    const p2 = pitch + idlePitch;

    camera.position.set(
      targetAim.x + Math.sin(y) * camDist * Math.cos(p2),
      targetAim.y + Math.sin(p2) * camDist + 0.55,
      targetAim.z + Math.cos(y) * camDist * Math.cos(p2)
    );
    aim.x = reduceMotion ? targetAim.x : damp(aim.x, targetAim.x, 6, dt);
    aim.y = reduceMotion ? targetAim.y : damp(aim.y, targetAim.y, 6, dt);
    aim.z = reduceMotion ? targetAim.z : damp(aim.z, targetAim.z, 6, dt);
    camera.lookAt(aim);

    wall.rotation.y = WALL_YAW;
    wall.rotation.x = 0.014;

    // 雾跟着机位走：保证「近处通透、深处必然化开」
    scene.fog.near = camDist * 0.95;
    scene.fog.far = camDist * 2.35;

    // 底光跟选中项
    const sel = rowOrigin(selected);
    const selCell = cells.find(function (c) { return c.songIndex === selected; });
    const gz = selCell ? selCell.group.position.z : sel.z;
    glow.position.set(sel.x, sel.y, gz - 0.12);
    glowMat.opacity = reduceMotion ? 0.55 : damp(glowMat.opacity, detailOpen ? 0.75 : 0.45, 5, dt);
  }

  let lastDt = 1 / 60;
  const clock = new THREE.Clock();

  function applyQuality(q) {
    if (q === quality || disposed) return;
    quality = q;
    renderer.shadowMap.enabled = quality === 'high';
    glassMat = glassMaterial();
    cells.forEach(function (c) {
      c.group.children.forEach(function (child) {
        if (child.material && child.material.transmission !== undefined) child.material = glassMat;
      });
    });
    resize();
  }

  /* 帧率看门狗：真机显卡吃力时（平均低于约 22fps）自动把 high 降到 mid ——
     关阴影、玻璃换成高光假玻璃。只降一次，不来回抖；?quality= 强制指定时不介入。 */
  let probeFrames = 0, probeTime = 0;

  function renderLoop() {
    if (disposed) return;
    const dt = Math.min(0.05, clock.getDelta());
    lastDt = dt;

    if (!qualityLocked && quality === 'high' && !document.hidden && probeFrames < 240) {
      probeFrames++;
      probeTime += dt;
      if (probeFrames === 240 && probeTime / probeFrames > 1 / 22) {
        applyQuality('mid');
      }
    }

    if (!reduceMotion) {
      scroll += (scrollTarget - scroll) * (1 - Math.exp(-8 * dt));
      if (Math.abs(scrollTarget - scroll) < 0.0005) scroll = scrollTarget;
    } else {
      scroll = scrollTarget;
    }

    layoutCells();
    applyPending(2);
    updateCamera(dt);
    renderer.render(scene, camera);
  }

  /* ── 输入 ── */
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging = false, dragMoved = false, lastX = 0, lastY = 0, downTime = 0;
  let lastClickIndex = -1, lastClickAt = 0;

  function pick(ev) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(wall.children, false);
    for (let i = 0; i < hit.length; i++) {
      let node = hit[i].object;
      while (node && node.parent !== wall) node = node.parent;
      if (!node) continue;
      const cell = cells.find(function (c) { return c.group === node; });
      if (cell && cell.songIndex >= 0) return cell.songIndex;
    }
    return -1;
  }

  function onPointerDown(ev) {
    if (detailOpen) return;
    dragging = true; dragMoved = false;
    lastX = ev.clientX; lastY = ev.clientY; downTime = performance.now();
    canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId);
  }

  function onPointerMove(ev) {
    if (dragging) {
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      lastX = ev.clientX; lastY = ev.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
      yawTarget = clamp(yawTarget - dx * 0.0022, -0.22, 0.22);
      /* 手指/鼠标往上拖 → 架子跟着往上走 → 露出下面一排（更靠后的歌）。
         取 -dy 才是「内容跟着手走」；写成 +dy 会反过来，像拖反了方向的滚动条。 */
      scrollTarget = clamp(scrollTarget - dy * 0.016, 0, maxScroll());
      if (dragMoved) canvas.style.cursor = 'grabbing';
      return;
    }
    if (detailOpen) return;
    const idx = pick(ev);
    if (idx !== hovered) {
      hovered = idx;
      canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
      if (opts.onHover) opts.onHover(idx >= 0 ? list[idx] : null);
    }
  }

  function onPointerUp(ev) {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = hovered >= 0 ? 'pointer' : 'grab';
    if (dragMoved || performance.now() - downTime > 600) return;
    const idx = pick(ev);
    if (idx < 0) return;
    const now = performance.now();
    const isDouble = idx === lastClickIndex && now - lastClickAt < 380;
    lastClickIndex = idx; lastClickAt = now;
    select(idx, true);
    if (isDouble && opts.onOpen) opts.onOpen(list[idx], idx);
  }

  function onWheel(ev) {
    if (detailOpen) return;
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 18 : ev.deltaMode === 2 ? 400 : 1;
    scrollTarget = clamp(scrollTarget + ev.deltaY * unit * 0.010, 0, maxScroll());
  }

  function onKey(ev) {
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
  canvas.addEventListener('pointerleave', function () { hovered = -1; canvas.style.cursor = 'grab'; });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  canvas.style.cursor = 'grab';

  /* ── 选择 ── */
  function select(index, notify) {
    if (!list.length) return;
    const next = clamp(index, 0, list.length - 1);
    selected = next;
    // 保证选中项在视野内
    const row = Math.floor(next / cols);
    const baseRow = Math.floor(Math.floor(scrollTarget / cols));
    if (row < baseRow) scrollTarget = clamp(row * cols, 0, maxScroll());
    else if (row > baseRow + rows - 2) scrollTarget = clamp((row - rows + 2) * cols, 0, maxScroll());
    scrollTarget = clamp(scrollTarget, 0, maxScroll());
    if (notify && opts.onSelect) opts.onSelect(list[next], next);
  }

  /* ── 换分类/搜索 ── */
  let rebuildTimer = 0;
  function setList(nextList, options) {
    const animate = !(options && options.instant) && !reduceMotion && list.length > 0;
    list = nextList.slice();
    selected = 0;
    hovered = -1;
    detailOpen = false;
    scrollTarget = 0;
    if (!animate) {
      scroll = 0;
      cells.forEach(function (c) { c.songIndex = -1; c.pendingIndex = -1; c.anim = null; });
      layoutCells();
      scroll = 0;
      applyPending(cells.length);
      return;
    }
    clearTimeout(rebuildTimer);
    // 逐格错峰「重新上架」：视觉上是把旧唱片收回去、新唱片推出来
    cells.forEach(function (c) {
      c.anim = { t: 0, delay: (c.col * 0.035) + (c.row * 0.012), dur: 0.42 };
      c.pendingIndex = -1;
    });
    rebuildTimer = setTimeout(function () {
      const base = Math.floor(scroll / cols) * cols;
      cells.forEach(function (c) {
        if (c.group.visible) c.pendingIndex = base + c.slot;
      });
    }, 210);
  }

  function focusSong(index) {
    const target = clamp(index, 0, list.length - 1);
    scrollTarget = clamp(Math.floor(target / cols) * cols - cols * 2, 0, maxScroll());
    selected = target;
    if (opts.onSelect) opts.onSelect(list[target], target);
  }

  /* ── 尺寸 ── */
  function resize() {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.4);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const changed = configureGrid();   // 必须在 aspect 更新之后，列数才对
    if (changed) {
      scroll = 0; scrollTarget = 0;
      cells.forEach(function (c) { c.songIndex = -1; c.pendingIndex = -1; });
      layoutCells();
      applyPending(cells.length);
    }
    scrollTarget = clamp(scrollTarget, 0, maxScroll());
  }

  const ro = new ResizeObserver(function () { resize(); });
  ro.observe(host);

  /* ── 初始化 ── */
  configureGrid();
  resize();
  scroll = 0; scrollTarget = 0;
  layoutCells();
  applyPending(cells.length);
  updateCamera(0.016);
  renderer.setAnimationLoop(renderLoop);

  // 页面不可见时停渲染（长时间挂后台不该烧 GPU）
  function onVisibility() {
    if (document.hidden) renderer.setAnimationLoop(null);
    else if (!disposed) { clock.getDelta(); renderer.setAnimationLoop(renderLoop); }
  }
  document.addEventListener('visibilitychange', onVisibility);

  return {
    setList: setList,
    focusSong: focusSong,
    select: select,
    scrollBy: function (dy) { scrollTarget = clamp(scrollTarget + dy, 0, maxScroll()); },
    setDetailOpen: function (open) {
      detailOpen = !!open;
      if (!open) {
        // 退出详情时把选中项带回视野中央
        scrollTarget = clamp(Math.floor(selected / cols) * cols - cols, 0, maxScroll());
      }
    },
    getSelected: function () { return selected; },
    getList: function () { return list; },
    debug: function () {
      function selCellInfo() {
        const c = cells.filter(function (x) {
          return x.songIndex === selected && x.group.visible;
        })[0];
        return { index: c ? c.songIndex : -1,
                 name: c && list[c.songIndex] ? list[c.songIndex].name : null };
      }
      const p0 = cells[0] ? cells[0].group.position.clone().project(camera) : null;
      const p1 = cells[cols - 1] ? cells[cols - 1].group.position.clone().project(camera) : null;
      const py0 = cells[0] ? cells[0].group.position.clone().project(camera) : null;
      return {
        dist: camDist, pos: camera.position.toArray().map(function (v) { return +v.toFixed(2); }),
        aim: aim.toArray().map(function (v) { return +v.toFixed(2); }),
        fov: camera.fov, aspect: +camera.aspect.toFixed(2),
        cols: cols, rows: rows, cells: cellCount,
        host: [host.clientWidth, host.clientHeight],
        base: +baseDistance().toFixed(2),
        ndc0: p0 ? [+p0.x.toFixed(3), +p0.y.toFixed(3)] : null,
        ndcLast: p1 ? [+p1.x.toFixed(3), +p1.y.toFixed(3)] : null,
        sel: selected,
        scroll: +scroll.toFixed(2),
        scrollTarget: +scrollTarget.toFixed(2),
        maxScroll: maxScroll(),
        selIdx: selCellInfo().index,
        selSong: selCellInfo().name,
        listAtSel: (list[selected] || {}).name || null,
        first: cells.slice(0, 8).map(function (c) {
          const img = c.coverMat && c.coverMat.map && c.coverMat.map.image;
          return {
            slot: c.slot, idx: c.songIndex,
            name: (list[c.songIndex] || {}).name || null,
            art: !!((list[c.songIndex] || {}).art),
            real: !!(img && img.tagName === 'IMG'),
          };
        }),
        ys: cells.map(function (c) { return +c.group.position.y.toFixed(2); }),
        ndcY: cells.map(function (c) { return +(c.group.position.clone().project(camera).y).toFixed(2); }),
        camMatrix: camera.projectionMatrix.elements.map(function (v) { return +v.toFixed(3); }),
      };
    },
    setQuality: function (q) { applyQuality(q); },
    destroy: function () {
      disposed = true;
      clearTimeout(rebuildTimer);
      renderer.setAnimationLoop(null);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      cells.forEach(function (c) { disposeCellTexture(c); });
      coverGeom.dispose(); glassGeom.dispose(); trayGeom.dispose();
      spineGeom.dispose(); edgeGeom.dispose(); sheenGeom.dispose();
      trayMat.dispose(); glassMat.dispose(); edgeMat.dispose(); rimMat.dispose(); rimGeom.dispose();
      shadowMat.dispose(); shadowTex.dispose(); shadowGeom.dispose();
      sheenMats.forEach(function (m) { m.dispose(); }); sheenTex.dispose();
      roomWarm.geometry.dispose(); roomWarm.material.dispose(); roomWarmTex.dispose();
      roomCool.geometry.dispose(); roomCool.material.dispose(); roomCoolTex.dispose(); glowMat.dispose(); glowTex.dispose();
      if (envRT) envRT.dispose();
      scene.environment = null;
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      cells.length = 0;
    },
  };
}
