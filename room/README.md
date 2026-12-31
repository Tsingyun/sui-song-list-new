# 岁己的房间 · 窗边的电台

房间独立发布在 docs/room/。在仓库根目录运行以下命令，然后打开 [房间](http://127.0.0.1:8764/room/)。GLB 需要 HTTP，双击 HTML 只能用静态回退。

```powershell
python -m http.server 8764 --bind 127.0.0.1 --directory docs
```

点击唱机靠近并转动唱片，再点停止。书架和唱机近景提供唱片长廊与电台入口。点击玻璃靠近，第二次切换昼夜。点击灯罩切换台灯。顶部可开雨景、声音与全屏。拖动、双指或滚轮改变镜头，选中画布后使用左右键、加减键和 Home。底部镜头也可键盘选择。相机活动范围限于布景内，窗外采用双层次的二维远景和三维花瓣，不能走到城市里。无 WebGL2 或资源加载失败时保留 Cycles 静帧与站内链接。

## 创作与构建

可直接打开 Studio.blend，四张图像已经打包。Blender 5.2.3、Node 24、Python 3.10 与 Playwright 是本次验证环境。Blender 脚本是可重复制作的源文件，主文件按家具组归并网格。细调家具尺寸请改 studio.py、turntable.py、library.py、flora.py。自定义改过的 blend 请另存，重新执行脚本会重建输出目录中的 Studio.blend。目录应专用于导出。

在 room 目录运行以下命令。重烘焙须使用原仓库内的 docs/assets/sui-bird.png 和 sui-avatar.webp。仅改前端运行 npm ci 和 node bundle.mjs --js 即可。修改封面布景后再将核对过的 Studio.blend 复制回 room 目录。

```powershell
npm ci
node coast.cjs
$env:STUDIO_OUT = "$PWD/output"
& "D:/AI-3D-Studio/environment/blender/blender-5.2.3-windows-x64/blender.exe" -b --factory-startup --python-exit-code 1 -P studio.py
node bundle.mjs
python -X utf8 ../scripts/build_site.py
```

- coast.cjs 用确定性绘制生成海湾和木纹。Cycles 输出 2560×1440 静帧，bake.py 为桌面和建筑表面展开单独 UV，使用 128 采样烘焙包含固有色、直接照明与间接漫反射的 2048 方图。接触遮蔽来自路径追踪。暮色与月光混合，再叠加月夜开灯与关灯之间的正差值。其他家具用实时 PBR 与缓存方向光阴影，灯罩和微粒用局部发光。不存在单独的全场 AO 贴图。
- bundle.mjs 使用 [glTF Transform](https://github.com/donmccurdy/glTF-Transform) 和 [Meshoptimizer](https://github.com/zeux/meshoptimizer) 压缩，构建期间保留稍后才绑定光照图的 UV。运行时使用 [Three.js](https://github.com/mrdoob/three.js) WebGL2、OrbitControls、GLTFLoader 和 MeshoptDecoder。许可见 docs/room/licenses.txt。插画取自本站，代码依赖许可证不授予站内美术再分发许可。
- world.js 与 atmosphere.js 驱动镜头、黑胶、蒸汽、实例化落花与光束。rain.js 将视线投回玻璃平面。sound.js 使用 Web Audio 合成。低档关闭动态阴影和部分气氛效果，自动档按帧率调整分辨率，极致档启用 4096 阴影图。没有独立几何 LOD 或 WebGPU 分支。为了即刻切换昼夜，进入房间后会同时加载全部光照图。
- 发布时保留 docs/room/ 整个目录和站点 assets，常规 Pages 构建无需 Blender 或 npm。先在独立分支部署预览，核对首页入口与返回。回滚时撤回本次房间提交并正常构建。单独导出的房间压缩包需要放回原站目录才有完整歌单链接。

## 实测

运行 python -X utf8 verify.py，默认写入 D:/SuiRoom/qa。另开本地 HTTP 服务后运行 python -X utf8 walk.py 覆盖首页跳转、断网后的物件点击、全屏和无 WebGL 的降级。benchmark.json 是本次原始记录。

| Chrome 无头浏览器 · RTX 5070 Ti | 平均提交帧率 |
|---|---:|
| 3840×2160 极致，静置 4 秒 | 133.32 |
| 3840×2160 极致，雨夜四镜巡游约 5.6 秒 | 133.18 |
| 1440×900 自动，静置 | 133.30 |
| 390×844 桌面触控模拟，自动 | 133.21 |

巡游帧间隔 P95 为 7.8 ms。测量基于 requestAnimationFrame 与实际调用 render 的计数，含浏览器调度影响，不能代表显示器呈现帧率、长时间温度表现或真机手机性能。未做公网冷加载与 iOS 实机验收。当前交付仅含房间，无三维角色与外部生成服务。
