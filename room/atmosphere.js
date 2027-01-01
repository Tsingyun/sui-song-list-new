import * as T from 'three'

// A handful of bent petals outside the glass, rendered together in one call.
export function air(scene, halo){
 const geo=new T.SphereGeometry(1,10,6)
 const pink=new T.MeshBasicMaterial({color:0xffc7c5})
 const petals=new T.InstancedMesh(geo,pink,42)
 petals.frustumCulled=false
 scene.add(petals)
 const item=new T.Object3D()
 // Thin steam drifting above the porcelain; sprites vanish before the window mullion.
 const steam=Array.from({length:18},()=>{
   const puff=new T.Sprite(new T.SpriteMaterial({map:halo,color:0xffeded,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
   scene.add(puff);return puff
 })
 // Shafts use the same angle as the low sun, softened towards the floor.
 const shafts=[]
 for(const [x,w] of [[-1.42,.51],[-.92,.09],[-.5,.44]]){
   const g=new T.PlaneGeometry(1,1)
   const p=g.attributes.position
   for(let i=0;i<p.count;i++){
     const t=.5-p.getY(i)
     p.setXYZ(i,x+w*p.getX(i)+1.23*t,2.45-t*1.52,-1.84+t*3.31)
   }
   const m=new T.ShaderMaterial({
     side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
     uniforms:{opacity:{value:.08}},
     vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:'varying vec2 v; uniform float opacity; void main(){float a=sin(v.x*3.14159)*smoothstep(0.,.85,v.y); gl_FragColor=vec4(1.,.61,.32,a*opacity);}'
   })
   const shaft=new T.Mesh(g,m);scene.add(shaft);shafts.push(shaft)
 }
 const day=new T.Color(0xffc9c0),moon=new T.Color(0xb3afff)
 return function(t,n,low){
   pink.color.copy(day).lerp(moon,n)
   petals.count=low?12:42
   for(let i=0;i<petals.count;i++){
     let u=(i*.618+t*(.045+.012*Math.sin(i)))%1
     item.position.set(-3.3+(i*1.73)%5.5+u*1.27+Math.sin(i+t*.8)*.24,3.75-u*3.6,-2.27-i%11*.172)
     item.scale.set(.011+i%3*.003,.026,.002)
     item.rotation.set(t+i,Math.cos(t+i)*1.5,i*2+t*1.13)
     item.updateMatrix();petals.setMatrixAt(i,item.matrix)
   }
   petals.instanceMatrix.needsUpdate=true
   for(const s of shafts)s.material.uniforms.opacity.value=low?0:.079*(1-n)
   steam.forEach((p,i)=>{
     let u=(i/steam.length+t*.31)%1
     p.position.set(-.298+u*.031*Math.sin(8*u+t),1.035+u*.29,-1.067+.018*Math.cos(8*u+t))
     p.scale.setScalar(.054+.15*u);p.material.opacity=low?0:.062*Math.sin(u*Math.PI)
   })
 }
}
