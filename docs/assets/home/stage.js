/* ═══════════════════════════════════════════════════════════════════════════
   岁己SUI · 首页舞台（v5）
   ───────────────────────────────────────────────────────────────────────────
   一间没有灯的圆形档案库：四壁是唱片封面，岁己站在正中的台面上。
   镜头由两件事驱动 —— 鼠标（视差）和滚动（推进）。

   三条硬教训（三维档案模块踩过的坑，不要重新踩）：
     1. 贴图不许「先默认、后真实」。这里干脆只放**有真实封面**的歌，
        封面没到之前格子是暗的（像没开灯的柜位），到了再整面墙从近到远亮起来。
     2. 射线检测只对叶子 Mesh 有效（Group.raycast 是空实现）。本模块不做拾取，
        交互全在 HTML 层，避免再踩一次。
     3. 画面必须能停：滚出视口 / 标签页隐藏 / 减弱动效时一律停循环。

   为什么全是 MeshBasicMaterial：封面是唯一的信息主体，必须原色输出。
   打光、阴影、反射只会把封面弄脏 —— 这间屋子靠「雾」和「暗」建立纵深。
   ═══════════════════════════════════════════════════════════════════════════ */

/* three.js r171 运行时与首页模块并列发布在 assets/vendor/three/，
   走相对路径 import，不依赖 importmap，也不进主 bundle。 */
import * as THREE from '../vendor/three/three.module.js';

const FOG_COLOR = 0x0a0908;
/* 墙上贴图的边长上限。256² × 132 张 ≈ 34 MB 显存，用 640 原图要 216 MB；
   而这些格子在屏幕上最多也就 400 px 宽，多出来的像素量看不出来，只换来更长的首屏。 */
const TEX_SIZE = 256;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function damp(cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); }

/**
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {{name:string, art:string, wall?:string}[]} opts.covers  只传有真实封面的歌
 *        （`wall` 是 256 小图，大图先用作兜底；都没有的格子保持暗着）
 * @param {string} opts.heroSrc                      立绘
 * @param {boolean} [opts.mobile]
 * @param {boolean} [opts.reduced]                   减弱动效：不做常驻旋转
 */
export function createStage(opts) {
  const canvas = opts.canvas;
  const covers = opts.covers || [];
  const mobile = !!opts.mobile;
  const reduced = !!opts.reduced;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !mobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (e) {
    return null;                       /* 调用方负责降级 */
  }
  renderer.setClearColor(FOG_COLOR, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  /* 雾密度：v6 从 .092/.088 收到 .088/.084（只收一档）。
     收太多（试过 .078）整面墙会亮到压住标题与读数 —— 真正让「一墙唱片」
     读得出来的是暗角的分区（左侧聚光、右侧透出封面），不是把雾抽干。 */
  scene.fog = new THREE.FogExp2(FOG_COLOR, mobile ? 0.088 : 0.084);

  const camera = new THREE.PerspectiveCamera(mobile ? 50 : 42, 1, 0.1, 60);
  const CAM_Z0 = mobile ? 7.6 : 6.9;
  const CAM_Z1 = mobile ? 3.0 : 1.9;
  camera.position.set(0, 0.2, CAM_Z0);

  /* ── 环形封面墙 ───────────────────────────────────────────────── */
  const ROWS = mobile ? 5 : 6;
  const COLS = mobile ? 14 : 22;
  const R = mobile ? 8.2 : 9.6;
  const step = (Math.PI * 2) / COLS;
  const cw = (2 * Math.PI * R / COLS) * 0.86;      /* 封面边长 */
  const rowGap = cw * 1.14;
  const WALL_Y = 0.45;

  const drum = new THREE.Group();
  scene.add(drum);

  const geo = new THREE.PlaneGeometry(cw, cw);
  const slots = [];
  const total = ROWS * COLS;
  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    /* 奇数行错半格：砖砌排布，视线不会沿着一条竖缝直穿到底 */
    const a = col * step + (row % 2 ? step / 2 : 0);
    const y = WALL_Y + (ROWS - 1) / 2 * rowGap - row * rowGap;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, map: null, transparent: true, opacity: 0,
      toneMapped: false, fog: true,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(Math.sin(a) * R, y, Math.cos(a) * R);
    m.rotation.y = a + Math.PI;         /* 正面朝向圆心（也就是朝向观众） */
    m.renderOrder = 1;
    drum.add(m);
    slots.push({ mesh: m, mat: mat, angle: a, row: row, loaded: false, target: 0, cur: 0, delay: 0 });
  }

  /* ── 台面 ─────────────────────────────────────────────────────── */
  /* 台面高度：必须落在镜头可见范围内。视口半高 ≈ tan(fov/2) × 距离 ≈ 2.44，
     机位看向 y≈0.25，所以可见下沿约 -2.19；台面放 -2.45 时立绘的脚会被切掉。 */
  const FLOOR_Y = -2.02;
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = floorCanvas.height = 256;
  (function paintFloor() {
    const c = floorCanvas.getContext('2d');
    const g = c.createRadialGradient(128, 128, 4, 128, 128, 128);
    g.addColorStop(0, 'rgba(201,167,108,.30)');
    g.addColorStop(.28, 'rgba(201,167,108,.11)');
    g.addColorStop(.7, 'rgba(201,167,108,.02)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  })();
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(R * 1.05, 64),
    new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false, toneMapped: false })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.renderOrder = 0;
  scene.add(floor);

  /* ── 立绘 ─────────────────────────────────────────────────────── */
  const HERO_H = mobile ? 3.5 : 3.9;
  /* 立绘尺寸：窄图按高度、宽图按宽度。
     上半身特写的宽高比比全身立绘大得多（0.56 vs 0.35），若也按 HERO_H 撑满高度，
     横向会撑出画面、头比别的立绘大一圈。限制宽度后按比例反算高度，
     两张切换时「人占的横向宽度」基本一致，看起来才像同一个镜头拉远拉近。
     位置一律**顶部对齐**（头顶固定在 FLOOR_Y + HERO_H）：切换时脸的位置不动，
     只有身体长短在变，比底部贴地（头顶跳一截）稳得多。 */
  /* 宽图（半身像）不能让高度接近 HERO_H：顶部对齐后底边会一路压到
     `.stage-lede` 那段文案上（实测 1440×900 下重叠 16px）。收一档，
     让底边留出空隙，渐隐也整个落在舞台可视区内。 */
  const HERO_W_MAX = HERO_H * (mobile ? 0.46 : 0.60);
  const heroMat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false,
  });
  const hero = new THREE.Mesh(new THREE.PlaneGeometry(HERO_H * 0.5, HERO_H), heroMat);
  hero.position.set(0, FLOOR_Y + HERO_H / 2, 0.55);
  hero.renderOrder = 5;
  scene.add(hero);

  let heroH = HERO_H;              /* 当前立绘的实际高度（顶部对齐要它） */

  function fitHero(aspect) {
    const a = (aspect && isFinite(aspect) && aspect > 0) ? aspect : 0.5;
    let h = HERO_H;
    let w = h * a;
    if (w > HERO_W_MAX) { w = HERO_W_MAX; h = w / a; }
    return { w: w, h: h };
  }

  function applyHero(fit) {
    hero.geometry.dispose();
    hero.geometry = new THREE.PlaneGeometry(fit.w, fit.h);
    heroH = fit.h;
  }

  const loader = new THREE.TextureLoader();
  let heroReady = false;
  let swap = 1, swapTo = 1;        /* 换图过渡：1 全显，0 全暗（避免硬切一下） */
  let heroToken = 0;
  loader.load(opts.heroSrc, function (tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const img = tex.image;
    const aspect = (img && img.width && img.height) ? img.width / img.height : 0.5;
    applyHero(fitHero(aspect));
    heroMat.map = tex;
    heroMat.needsUpdate = true;
    heroReady = true;
    heroTarget = 1;
    kick();
  }, undefined, function () { heroReady = false; });

  /* ── 贴图：按「离镜头多远」排优先级，从正前方往两侧铺开 ───────────
     每格优先用 256 小图（datalayer 注入的 `wall`），没有就退回 640 原图；
     原图比 TEX_SIZE 大得多时先画进 canvas 再建纹理 —— 132 张 640² 是 216 MB 显存，
     256² 只有 34 MB，而这些格子在屏幕上最多也就 400 px 宽，看不出差别。 */
  let pending = 0;
  let started = 0;
  let done = 0;
  /* 首屏只先跑看得见的那半圈（正前方的墙），剩下的等这批落地再补。
     132 张一起要，线上首屏就得排队等 5 MB；先给 56 张（约 0.42 MB），
     墙在 1 秒内就立起来了，远处的格子在这批亮完后立刻补满。 */
  const MAX_INFLIGHT = mobile ? 5 : 10;
  const FIRST_WAVE = Math.min(mobile ? 28 : 56, slots.length);
  const queue = [];
  for (let i = 0; i < slots.length; i++) {
    const c = covers[i % Math.max(1, covers.length)];
    if (!c) continue;
    /* 到镜头的角距离：0 = 正前方 */
    const d = Math.abs(Math.atan2(Math.sin(slots[i].angle), Math.cos(slots[i].angle)));
    queue.push({ slot: slots[i], src: c.wall || c.art, d: d });
  }
  queue.sort(function (a, b) { return a.d - b.d; });
  /* 亮起顺序：近的先亮，每一圈错开一点 */
  queue.forEach(function (q, i) { q.slot.delay = i * 0.014; });

  /* 源图过大就地缩到 TEX_SIZE：返回可用的纹理，旧纹理释放掉 */
  function fitTex(tex) {
    const img = tex.image;
    if (!img || !img.width || img.width <= TEX_SIZE * 1.25) return tex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = TEX_SIZE;
    cv.getContext('2d').drawImage(img, 0, 0, TEX_SIZE, TEX_SIZE);
    const small = new THREE.CanvasTexture(cv);
    tex.dispose();
    return small;
  }

  let gateOpened = false;

  function pump() {
    while (pending < MAX_INFLIGHT && queue.length) {
      /* 第一批没落完就先停手：闸门是按「已完成」开的，不是按「已派发」，
         否则刚派出 56 个就又补满并发，等于一点没分批。 */
      if (!gateOpened && started >= FIRST_WAVE) break;
      const job = queue.shift();
      pending++;
      started++;
      loader.load(job.src, function (tex) {
        tex = fitTex(tex);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        job.slot.mat.map = tex;
        job.slot.mat.needsUpdate = true;
        job.slot.loaded = true;
        job.slot.target = 1;
        pending--;
        done++;
        pump();
        kick();
      }, undefined, function () {
        /* 坏图：这个柜位保持暗着，不换成别的图（换了就是「先默认后真实」） */
        pending--;
        done++;
        pump();
        kick();
      });
    }
    if (!gateOpened && done >= FIRST_WAVE) {
      gateOpened = true;
      pump();
    }
  }
  pump();

  /* ── 状态 ─────────────────────────────────────────────────────── */
  let progress = 0;          /* 0..1，首页滚动进度（外部喂进来） */
  let px = 0, py = 0;        /* 指针归一化 -1..1 */
  let cx = 0, cy = 0;        /* 阻尼后的指针 */
  let spin = 0;              /* 墙的常驻自转角 */
  let heroTarget = 0, heroCur = 0;
  let clock = 0;
  let last = performance.now();
  let loopOn = false;
  let visible = true;
  let disposed = false;
  let renders = 0;
  let elapsed = 0;

  function renderFrame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    if (!reduced) spin += dt * 0.035;

    const e = easeInOut(clamp(progress, 0, 1));
    cx = damp(cx, px, 5, dt);
    cy = damp(cy, py, 5, dt);

    drum.rotation.y = spin + e * 2.4 + cx * 0.16;

    camera.position.z = lerp(CAM_Z0, CAM_Z1, e);
    camera.position.x = cx * 0.55;
    camera.position.y = lerp(0.2, 0.75, e) - cy * 0.28;
    camera.lookAt(cx * 0.12, lerp(0.25, 0.55, e) - cy * 0.06, 0);

    /* 封面淡入：到点才开始亮，亮起来之后不再变。
       减弱动效时不做「一张张亮起来」的过程 —— 每次重画都直接落到终值，
       否则 132 张贴图的延迟（最远 ≈2.4s）在只补几帧的情况下永远等不到，
       墙上会留下一大片永久的黑格。 */
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.cur !== s.target) {
        if (!reduced && s.target > 0 && elapsed < s.delay) continue;
        s.cur = reduced ? s.target : damp(s.cur, s.target, 4.2, dt);
        if (Math.abs(s.cur - s.target) < 0.004) s.cur = s.target;
      }
      const op = s.cur * lerp(1, 0.55, e);
      if (op !== s.mat.opacity) s.mat.opacity = op;   /* 稳定后不再每帧写样式 */
    }

    /* 立绘：滚动过半后淡出，把画面让给墙 */
    heroCur = reduced ? heroTarget : damp(heroCur, heroTarget, 3.2, dt);
    swap = reduced ? swapTo : damp(swap, swapTo, 9, dt);
    const scrollFade = 1 - clamp((progress - 0.52) / 0.38, 0, 1);
    heroMat.opacity = heroCur * scrollFade * (reduced ? 1 : swap);
    hero.position.y = FLOOR_Y + HERO_H - heroH / 2 + Math.sin(elapsed * 1.1) * 0.025;

    renderer.render(scene, camera);
    renders++;
  }

  function loop() { renderFrame(); }

  /* 「有事发生，请重画一次」的统一入口。
     贴图 / 立绘的加载回调是**异步**的，它们回来的时候 reduced 可能为真 ——
     以前这几处直接调 wake()，于是减弱动效的用户在贴图到位的瞬间又被拉回
     常驻循环（墙开始自转）。统一走 kick()：减弱动效只补一帧，不起循环。 */
  function kick() {
    if (reduced) paintOnce(); else wake();
  }

  function wake() {
    if (disposed || !visible || loopOn) return;
    loopOn = true;
    last = performance.now();
    renderer.setAnimationLoop(loop);
  }
  function sleep() {
    if (!loopOn) return;
    loopOn = false;
    renderer.setAnimationLoop(null);
  }

  /* 减弱动效：只画静止的一帧，不常驻转 */
  function paintOnce() {
    if (disposed) return;
    renderFrame();
  }

  function resize() {
    if (disposed) return;
    const w = canvas.clientWidth || canvas.width;
    const h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) paintOnce(); else wake();
  }

  /* ── 事件 ─────────────────────────────────────────────────────── */
  function onPointer(ev) {
    px = clamp((ev.clientX / window.innerWidth) * 2 - 1, -1, 1);
    py = clamp((ev.clientY / window.innerHeight) * 2 - 1, -1, 1);
    if (reduced) paintOnce();
  }
  function onVisibility() {
    if (document.hidden) sleep(); else kick();
  }
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', resize);

  let io = null;
  if (window.IntersectionObserver) {
    io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) { if (reduced) paintOnce(); else wake(); } else sleep();
    }, { threshold: 0.01 });
    io.observe(canvas);
  }

  resize();
  if (reduced) paintOnce(); else wake();

  /* ── 对外接口 ─────────────────────────────────────────────────── */
  return {
    /** 首页滚动进度 0..1（由视图层喂进来） */
    setProgress: function (p) {
      progress = clamp(p, 0, 1);
      if (reduced) paintOnce();
    },
    /** 换一张立绘（失败保持原图）。先淡到近零再换贴图，避免硬切一下。 */
    setHero: function (src) {
      if (disposed) return;
      const token = ++heroToken;      /* 代次：连点/连切时只认最后一次 */
      swapTo = 0;
      (function wait() {
        if (disposed || token !== heroToken) return;
        if (!reduced && swap > 0.03) { requestAnimationFrame(wait); return; }
        loader.load(src, function (tex) {
          if (disposed || token !== heroToken) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
          const img = tex.image;
          const aspect = (img && img.width && img.height) ? img.width / img.height : 0.5;
          const old = heroMat.map;
          heroMat.map = tex;
          heroMat.needsUpdate = true;
          applyHero(fitHero(aspect));
          if (old) old.dispose();
          heroReady = true;
          heroTarget = 1;
          swapTo = 1;
          kick();
        }, undefined, function () {
          if (token !== heroToken) return;
          /* 加载失败：保持原图，把淡出退回去 */
          swapTo = 1;
          kick();
        });
      })();
    },
    debug: function () {
      return {
        slots: slots.length,
        loaded: slots.filter(function (s) { return s.loaded; }).length,
        lit: slots.filter(function (s) { return s.cur > 0.5; }).length,
        renders: renders,
        loopOn: loopOn,
        visible: visible,
        progress: progress,
        camZ: +camera.position.z.toFixed(3),
        heroReady: heroReady,
        heroOpacity: +heroMat.opacity.toFixed(3),
        heroSwap: +swap.toFixed(3),
        heroH: +heroH.toFixed(3),
        /* 立绘平面在屏幕上的上下边界（CSS px，相对 canvas 顶）：验收靠它判断
           底边有没有撞到舞台下沿、有没有压到下方文案。 */
        heroRect: (function () {
          const p = new THREE.Vector3();
          hero.getWorldPosition(p);
          const a = p.clone(); a.y += heroH / 2;
          const b = p.clone(); b.y -= heroH / 2;
          a.project(camera); b.project(camera);
          const ch = canvas.clientHeight || 1;
          return {
            top: Math.round((1 - a.y) / 2 * ch),
            bottom: Math.round((1 - b.y) / 2 * ch),
            canvasH: ch,
          };
        })(),
        heroW: +(heroH * ((heroMat.map && heroMat.map.image)
          ? heroMat.map.image.width / heroMat.map.image.height : 0.5)).toFixed(3),
        texSize: TEX_SIZE,
      };
    },
    destroy: function () {
      if (disposed) return;
      disposed = true;
      sleep();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      if (io) io.disconnect();
      slots.forEach(function (s) { if (s.mat.map) s.mat.map.dispose(); s.mat.dispose(); });
      geo.dispose();
      floorTex.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      if (heroMat.map) heroMat.map.dispose();
      heroMat.dispose();
      hero.geometry.dispose();
      renderer.dispose();
    },
  };
}
