import {lens} from './lens.js'
import {finish,reflect} from './finishes.js'
import {air} from './atmosphere.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {glass,view as coastalView} from './rain.js'
import {sound,cue,rain} from './sound.js'

const emit=detail=>document.dispatchEvent(new CustomEvent('roomstate',{detail}))
const canvas=document.querySelector('#world')
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=T.MathUtils.clamp
const V=(...v)=>new T.Vector3(...v)
let lost=false
function error(e){ console.error(e);lost=true;emit({error:true}) }
canvas.addEventListener('webglcontextlost',error)
canvas.addEventListener('webglcontextrestored',()=>location.reload())
async function start(){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 renderer.toneMapping=T.NeutralToneMapping
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.025,30)
 scene.background=new T.Color(0x31223a)
 const controls=new OrbitControls(camera,canvas)
 controls.enableDamping=true
 controls.dampingFactor=.095
 controls.maxPolarAngle=1.69;controls.minPolarAngle=1.05
 controls.minAzimuthAngle=-.53;controls.maxAzimuthAngle=.63
 controls.enablePan=false
 controls.minDistance=1.25;controls.maxDistance=5.6
 const compact=innerWidth<=720 || renderer.capabilities.maxTextureSize<4096 || navigator.deviceMemory<=4
 const tex=async name=>{
   if(compact)name='compact-'+name
   const t=await new T.TextureLoader().loadAsync(name+'.jpg?v=3')
   t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
 }
 const [{scene:studio},base,moon,lit,dayGI,moonGI,lampGI]=await Promise.all([
   new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('studio.glb?v=3'),
   ...['baked','moon','lit','bounce-baked','bounce-moon','bounce-lit'].map(tex)])
 scene.add(studio)
 const obj=n=>studio.getObjectByName(n)
 const rainfall={value:0},lamp={value:1},night={value:0},time={value:0}
 const atlas=obj('Room'),sky=obj('Coast'),disc=obj('Vinyl'),shade=obj('Shade')
 function layered(mesh,map,chunk){
   const mat=new T.MeshBasicMaterial({map})
   mat.customProgramCacheKey=()=>mesh.name
   mat.onBeforeCompile=sh=>{
     Object.assign(sh.uniforms,{moon:{value:moon},lit:{value:lit},lamp,night,time,rainfall})
     if(mesh===sky){
       sh.vertexShader='varying vec3 vWorld;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWorld=(modelMatrix*vec4(position,1.)).xyz;')
       sh.fragmentShader='uniform float rainfall; varying vec3 vWorld;\n'+sh.fragmentShader
     }
     sh.fragmentShader='uniform sampler2D moon,lit; uniform float lamp,night,time;\n'+sh.fragmentShader.replace('#include <map_fragment>',chunk).replace('void main() {',(mesh===sky?glass:'')+'void main() {')
   }
   mesh.material=mat
 }
 layered(atlas,base,`
 vec3 a=texture2D(map,vMapUv).rgb;
 vec3 b=texture2D(moon,vMapUv).rgb;
 vec3 c=texture2D(lit,vMapUv).rgb;
 diffuseColor.rgb=mix(a,b,night)+max(vec3(0.),c-b)*lamp*(.68+.32*night);`)
 layered(sky,sky.material.map,coastalView)
 const hemi=new T.HemisphereLight(0xffe8de,0xaf7585,1.45)
 const sun=new T.DirectionalLight(0xffc692,2.5)
 sun.position.set(-2.6,2.05,-5)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-4,right:4,bottom:-3,top:3,near:.1,far:13})
 sun.shadow.normalBias=.004;sun.shadow.bias=-.00025
 const bulb=new T.PointLight(0xffaa49,2.2,3)
 bulb.position.set(.683,1.42,-.68)
 const shelf=new T.PointLight(0xffb86b,.48,2.45)
 shelf.position.set(2.04,2.56,-1.25)
 const fill=new T.DirectionalLight(0xb4d8ff,.72)
 fill.position.set(1,2,3)
 scene.add(hemi,sun,bulb,shelf,fill)
 studio.traverse(o=>{
   if(!o.isMesh || o===atlas || o===sky)return
   o.castShadow=o.receiveShadow=true
   if(/^Botanical\.(pine|leaf|lime|jade)$/.test(o.material.name)){
     o.material=o.material.clone()
     o.material.color.multiplyScalar(.56)
     o.material.customProgramCacheKey=()=> 'coastal-foliage'
     o.material.onBeforeCompile=sh=>{
       sh.uniforms.night=night
       sh.fragmentShader='uniform float night;\n'+sh.fragmentShader.replace('#include <aomap_fragment>',`
         vec3 nLeaf=inverseTransformDirection(normal,viewMatrix);
         float translucent=pow(max(0.,dot(nLeaf,normalize(vec3(.52,-.41,1.)))),1.6);
         reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.65,.41,.11)*translucent*(1.-night);
       `)
     }
   }
   if(o.material.name==='Deck.Archive'){o.material.transparent=false;o.material.alphaTest=.45}
   if(o.material.name==='Deck.Pressed')o.material.roughness=.49
   if(o.parent===disc){
     o.material=o.material.clone()
     o.material.roughness=Math.max(.44,o.material.roughness)
     o.material.onBeforeCompile=sh=>{
       sh.fragmentShader=sh.fragmentShader.replace('#include <aomap_fragment>',`
         reflectedLight.directSpecular*=.31;
         reflectedLight.directDiffuse*=.7;
       `)
     }
   }
   if(o.material.metalness>.4)o.material.metalness*=.88
 })
 finish(studio,dayGI,moonGI,lampGI,night,lamp,rainfall)
 reflect(renderer,scene)
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 // Soft additive halos, depth-tested against room geometry.
 const glowCanvas=document.createElement('canvas')
 glowCanvas.width=glowCanvas.height=128
 const ctx=glowCanvas.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [r,a] of [[0,1],[.14,.56],[.4,.16],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 const halo=new T.CanvasTexture(glowCanvas)
 function flare(x,y,z,w,color,opacity){
   const sp=new T.Sprite(new T.SpriteMaterial({map:halo,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
   sp.position.set(x,y,z);sp.scale.setScalar(w);scene.add(sp);return sp
 }
 const pool=flare(.70,1.455,-.65,.76,0xff9632,.42)
 const sunbeam=flare(-2.04,2.04,-3.6,4,0xff9154,.39)
 const atmosphere=air(scene,halo)
 const particles=new T.BufferGeometry(),dust=[]
 for(let i=0;i<430;i++)dust.push(Math.random()*5-2.5,Math.random()*3,Math.random()*2.8-1.7)
 particles.setAttribute('position',new T.Float32BufferAttribute(dust,3))
 const motes=new T.Points(particles,new T.PointsMaterial({color:0xffe5bd,map:halo,size:.019,opacity:.68,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 scene.add(motes)
 // Camera poses use Three.js coordinates.
 const poses={
  home:[[1.65,2.35,3.98],[-.055,1.38,-1.2]],
  deck:[[-.34,1.81,.65],[-1.18,1.1,-1.04]],
  journal:[[.156,1.56,-.105],[.055,.898,-.73]],
  window:[[-.32,1.81,.26],[-1.19,1.76,-1.97]],
  books:[[1.06,1.75,.49],[2.07,1.48,-1.68]]
 }
 let current='home',travel,spin=false,wet=false,dark=false,on=true,level='auto',scale=1,last=0,count=0,stamp=0
 function go(view,instant=false){
   if(!Object.hasOwn(poses,view))return
   if(view==='deck' && current!=='deck')spin=true
   current=view
   const [p,t]=poses[view].map(v=>V(...v))
   if(innerWidth<innerHeight && view==='journal')p.set(.15,1.92,.22)
   if(innerWidth<innerHeight && view==='home'){p.set(.52,2.14,3.86);t.set(-.46,1.5,-1)}
   controls.minPolarAngle=view==='journal'?.25:1.05
   controls.minDistance=view==='journal'?.53:1.25
   controls.enabled=false
   travel={p,t,eye:camera.position.clone(),at:controls.target.clone(),progress:instant||reduce.matches?1:0}
   emit({view});if(!instant)cue(view)
 }
 controls.addEventListener('start',()=>travel=null)
 const frame=lens(renderer,scene,camera)
 function resize(){
   const aspect=innerWidth/innerHeight
   camera.aspect=aspect;camera.fov=clamp(2*Math.atan(.58/aspect)*180/Math.PI,34,58)
   camera.updateProjectionMatrix()
   const px=Math.min(devicePixelRatio,2)*scale
   renderer.setSize(Math.round(innerWidth*px),Math.round(innerHeight*px),false)
   frame.resize(canvas.width,canvas.height,level)
 }
 function quality(q){
   level=q
   scale=({low:.55,medium:.75,high:1,ultra:1,auto:innerWidth<660?.82:1})[q]||1
   const size=({low:0,medium:512,auto:1024,high:2048,ultra:4096})[q]
   renderer.shadowMap.enabled=!!size
   sun.castShadow=!!size
   sun.shadow.map?.dispose();sun.shadow.map=null
   sun.shadow.mapSize.setScalar(size||512)
   renderer.shadowMap.needsUpdate=true
   motes.visible=q!=='low'
   resize();count=0;stamp=performance.now()
 }
 addEventListener('resize',resize)
 const ray=new T.Raycaster()
 function hit(e){
   ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
   const h=ray.intersectObjects(studio.children,true)[0]
   if(!h)return
   let o=h.object
   while(o.parent!==studio)o=o.parent
   if(o.name==='StudioJournal')return 'journal'
   if(o===shade||o.name==='StudioLamp')return 'lamp'
   if(o===sky)return 'window'
   if(o===disc||o.name.startsWith('Deck'))return 'deck'
   if(o.name==='Library')return 'books'
 }
 let down=null
 canvas.addEventListener('pointerdown',e=>{down=e.isPrimary?[e.clientX,e.clientY]:null})
 canvas.addEventListener('pointermove',e=>{
   if(!e.buttons&&e.pointerType==='mouse')canvas.style.cursor=hit(e)?'pointer':'grab'
 })
 canvas.addEventListener('pointerup',e=>{
   if(!down||Math.hypot(down[0]-e.clientX,down[1]-e.clientY)>6)return
   const k=hit(e)
   if(k==='lamp')api.lamp(!on)
   else if(k==='window'&&current===k)api.night(!dark)
   else if(k){if(k==='deck')spin=!spin;go(k)}
 })
 const api=window.room={go,sound,quality,frames:0,
   rain(v){wet=v;rain(v);emit({rain:v})},
   night(v){dark=v;emit({night:v});cue('window')},
   lamp(v){on=v;emit({lamp:v});cue('lamp')}}
 canvas.addEventListener('keydown',e=>{
   if(e.key==='Home')go('home')
   if(e.key==='+'||e.key==='-')camera.position.lerp(controls.target,e.key==='+'?.1:-.1)
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     camera.position.sub(controls.target).applyAxisAngle(V(0,1,0),e.key==='ArrowLeft'?-.09:.09).add(controls.target)
     e.preventDefault()
   }
 })
 quality('auto');go('home',true)
 const minEye=V(-2.92,1.07,-.24),maxEye=V(2.86,3.23,5.1),sunset=new T.Color(0xffd29b),blue=new T.Color(0x7297ff)
 const warm=new T.Color(0xffe8de),cool=new T.Color(0x899eff)
 function tick(now){
   if(lost)return
   const dt=Math.min(.08,(now-last)/1000);last=now
   if(travel){
     const f=travel
     f.progress=Math.min(1,f.progress+dt/1.18)
     const k=f.progress*f.progress*(3-2*f.progress)
     camera.position.lerpVectors(f.eye,f.p,k)
     controls.target.lerpVectors(f.at,f.t,k)
     camera.lookAt(controls.target)
     if(k>=1){travel=null;controls.enabled=true}
   }else controls.update()
   const speed=reduce.matches?1:1-Math.exp(-dt*5)
   night.value+=(+dark-night.value)*speed;lamp.value+=(+on-lamp.value)*speed
   rainfall.value+=(+wet-rainfall.value)*speed
   const n=night.value,l=lamp.value
   atmosphere(time.value,n,level==='low')
   camera.position.clamp(minEye,maxEye)
   camera.lookAt(controls.target)
   sun.color.copy(sunset).lerp(blue,n)
   bulb.intensity=.83*l;pool.material.opacity=l*.24;sunbeam.material.opacity=(1-n)*(1-rainfall.value)*.18
   shade.material.emissiveIntensity=2.4*l
   hemi.color.copy(warm).lerp(cool,n)
   scene.environmentIntensity=.58-.31*n;hemi.intensity=1.04-.54*n;sun.intensity=(1.33-.68*n)*(1-.6*rainfall.value);fill.intensity=.62-.39*n
   if(!reduce.matches){
     time.value+=dt
     motes.position.set(.1*Math.sin(time.value*.42),.13*Math.sin(time.value*.56),0)
     if(spin)disc.rotation.y-=dt*3.49
   }
   frame.draw();api.frames++
   if(level==='auto'&&now-stamp>2200){
     const fps=count*1000/(now-stamp)
     const next=clamp(scale+(fps<38?-.15:fps>56?.06:0),.55,1)
     if(next!==scale){scale=next;resize()}
     count=0;stamp=now
   }
   count++;requestAnimationFrame(tick)
 }
 tick(performance.now());emit({ready:true})
}
start().catch(error)
