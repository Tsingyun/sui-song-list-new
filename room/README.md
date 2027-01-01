# 岁己的房间 · 海岸录音室 09

房间独立发布在 docs/room/。在仓库根目录运行以下命令，然后打开 [房间](http://127.0.0.1:8764/room/)。GLB 需要 HTTP，双击 HTML 只能用静态回退。

```powershell
python -m http.server 8764 --bind 127.0.0.1 --directory docs
```

点击唱机靠近并转动唱片，再点停止。书架和唱机近景提供唱片长廊与电台入口。点桌上的手稿可俯看原创练习谱，进入「我的档案」。点击玻璃靠近，第二次切换昼夜。点击灯罩切换台灯。顶部可开雨景、声音与全屏。拖动、双指或滚轮改变镜头，选中画布后使用左右键、加减键和 Home。底部镜头也可键盘选择。相机活动范围限于布景内，窗外采用二维海湾远景和三维花瓣，不能走到城市里。无 WebGL2 或资源加载失败时保留 Cycles 静帧与站内链接。

## 创作与构建

可直接打开 Studio.blend，九张图像已经打包。Blender 5.2.3、Node 24、Python 3.10 与 Playwright 是本次验证环境。Blender 脚本是可重复制作的源文件，主文件按家具组归并网格。仓库保留了前版 coast.cjs 和 grain.jpg 供旧版重建。细调家具尺寸请改 studio.py、architecture.py、seat.py、lamp.py、journal.py、turntable.py、library.py、flora.py。自定义改过的 blend 请另存，重新执行脚本会重建输出目录中的 Studio.blend。目录应专用于导出。

在 room 目录运行以下命令。重烘焙须使用原仓库内的 docs/assets/sui-bird.png 和 sui-avatar.webp。仅改前端运行 npm ci 和 node bundle.mjs --js 即可。修改封面布景后再将核对过的 Studio.blend 复制回 room 目录。

```powershell
npm ci
# 如需重绘海报、乐谱和唱片封套
node station.cjs
node journal.cjs
node library.cjs
$env:BAKE_SAMPLES = "128"
$env:STUDIO_OUT = "$PWD/output"
& "D:/AI-3D-Studio/environment/blender/blender-5.2.3-windows-x64/blender.exe" -b --factory-startup --python-exit-code 1 -P studio.py
node bundle.mjs
python -X utf8 ../scripts/build_site.py
```

- vista.png 是本项目生成的海湾远景，白天和月夜使用同一构图，由 rain.js 调整光色并生成雨滴与水面变化。coast.cjs 仅用于旧版远景。木纹来自 [Poly Haven Wood Table 001](https://polyhaven.com/a/wood_table_001)，包含 2K 底色、1K OpenGL 法线和粗糙度，按 [CC0](https://polyhaven.com/license) 使用。
- studio.py 生成带原始材质和灯光的工程与 2560×1440 静帧。bake.py 另存建筑表面漫反射图和家具照度图，每组均分暮色、月光、夜间开灯三种状态。UV0 保留木纹和照片，UV1 专用于家具照度。烘焙临时合并家具，导出时恢复独立物件。atlas.py 在烘焙前逐三角形检查 3584² 家具光照图的像素中心重叠。此次实测为 0，检查不涵盖亚像素边界或纹理缩小过滤。单独运行检查器的单元测试需 Python 和 NumPy，命令为 `python -m unittest -v test_atlas`。Cycles 先烘焙 17 cm 半径的短程遮蔽，再将遮蔽与三组漫反射照度合并。家具图在线性空间按 1/4 写入，为高光留两档余量。finishes.js 在着色时还原并压缩过亮区域。更新时必须同时替换光照图和 bundle.js。跨版本时同步调整 world.js、room.css 与 index.html 的缓存参数。
- lightmap.py 复用 Blender 的 [Open Image Denoise](https://www.openimagedenoise.org/documentation.html) RT HDR 滤镜，默认读取 Windows 版 blender.shared/OpenImageDenoise.dll。其他平台可设置 OIDN_LIBRARY 指向 2.x 共享库。发布重建请设 $env:BAKE_SAMPLES='128'。不手动设置时使用 64 采样，DRAFT=1 跳过静帧。
- finishes.js 用 [Three.js PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html) 从唱机旁捕获一次室内反射，随时间改变强度。镜面方向按实时相机求值。lens.js 在支持 HDR 的高、极致和部分桌面自动模式使用 [N8AO](https://github.com/N8python/n8ao) 半分辨率环境遮蔽、UnrealBloomPass 与 OutputPass，低档走直接渲染。窄屏、低内存或较小纹理上限的设备加载 1024 和 1280 的 compact 贴图。
- bundle.mjs 使用 [glTF Transform](https://github.com/donmccurdy/glTF-Transform) 和 [Meshoptimizer](https://github.com/zeux/meshoptimizer) 压缩，构建期间保留稍后才绑定光照图的 UV。运行时使用 [Three.js](https://github.com/mrdoob/three.js) WebGL2、OrbitControls、GLTFLoader 和 MeshoptDecoder。许可见 docs/room/licenses.txt。插画取自本站，代码依赖许可证不授予站内美术再分发许可。
- world.js 与 atmosphere.js 驱动镜头、黑胶、蒸汽、实例化落花与光束。rain.js 将视线投回玻璃平面。sound.js 使用 Web Audio 合成。低档关闭动态阴影和部分气氛效果，自动档按帧率调整分辨率，极致档启用 4096 阴影图。没有独立几何 LOD 或 WebGPU 分支。为了即刻切换昼夜，进入房间后只加载当前设备选中的一套光照图。
- 发布时保留 docs/room/ 整个目录和站点 assets，常规 Pages 构建无需 Blender 或 npm。先在独立分支部署预览，核对首页入口与返回。回滚时撤回本次房间提交并正常构建。单独导出的房间压缩包需要放回原站目录才有完整歌单链接。

## 实测

运行 python -X utf8 verify.py，默认写入 D:/SuiRoom/qa。另开本地 HTTP 服务后运行 python -X utf8 walk.py 覆盖首页跳转、断网后的物件点击、全屏和无 WebGL 的降级。benchmark.json 是本次原始记录。

| Chrome 无头浏览器 · RTX 5070 Ti | 平均提交帧率 |
|---|---:|
| 3840×2160 极致，静置 4 秒 | 133.35 |
| 3840×2160 极致，雨夜五镜巡游约 7 秒 | 133.45 |
| 1440×900 自动，静置 | 133.35 |
| 390×844 桌面触控模拟，自动 | 133.35 |

本次本地实测中，桌面加载资源共 11.76 MB，390 宽度加载 8.43 MB，均含六张光照图、GLB、静帧和脚本。桌面版与紧凑版分别加载，无需下载另一版。巡游帧间隔 P95 为 7.9 ms。测量基于 requestAnimationFrame 与实际调用 render 的计数，含浏览器调度影响，不能代表显示器呈现帧率、长时间温度表现或真机手机性能。未做公网冷加载与 iOS 实机验收。当前交付仅含房间，无三维角色与外部生成服务。
