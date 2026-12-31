import * as T from 'three'

// Cycles diffuse irradiance uses UV1. Original material textures stay on UV0.
// Evaluate the specular BRDF at the live camera angle, never bake highlights.
export function finish(studio,day,moon,lit,night,lamp,weather){
  day.channel=1
  studio.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.geometry.attributes.uv1)return
    if(!mesh.material.isMeshStandardMaterial)return
    const m=mesh.material=mesh.material.clone()
    const name=m.name
    const fabric=/Linen|Ruby|Marine/.test(name)
    const wood=/Oak|Mahogany|Rosewood|Walnut/.test(name)
    const ceramic=/Porcelain|Tea/.test(name)
    if(fabric)m.roughness=.86
    if(wood){
      m.roughness=m.roughnessMap?1:.4
      if(m.map){m.map.anisotropy=8;m.color.setRGB(1.74,1.64,1.6)}
    }
    if(ceramic)m.roughness=.21
    if(m.metalness>.25)m.roughness=.28
    m.aoMap=day
    m.aoMapIntensity=0
    m.customProgramCacheKey=()=> 'studio-bounce-'+(fabric?'cloth':wood?'wood':'solid')
    m.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,{moonLight:{value:moon},lampLight:{value:lit},night,lamp,weather})
      sh.vertexShader='varying vec3 surfacePos;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfacePos=(modelMatrix*vec4(position,1.)).xyz;')
      sh.fragmentShader='varying vec3 surfacePos; uniform sampler2D moonLight,lampLight; uniform float night,lamp,weather;\n'+sh.fragmentShader
      if(wood||fabric)sh.fragmentShader=sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec3 p=surfacePos;
        float weave=${wood?'sin(p.z*795.+p.x*10.+4.*sin(p.x*6.+p.z*27.)+p.y*920.)':'sin(p.x*1750.)*sin(p.y*1380.+p.z*1700.)'};
        weave*=1.-smoothstep(.001,.004,length(fwidth(p)));
        roughnessFactor=clamp(roughnessFactor+weave*.045,.3,.95);
        diffuseColor.rgb*=1.+.065*weave;
      `)
      sh.fragmentShader=sh.fragmentShader.replace('#include <aomap_fragment>',`
        vec3 sunlit=texture2D(aoMap,vAoMapUv).rgb;
        vec3 blueHour=texture2D(moonLight,vAoMapUv).rgb;
        vec3 amber=max(vec3(0.),texture2D(lampLight,vAoMapUv).rgb-blueHour);
        vec3 wash=mix(sunlit,blueHour,night)+(1.-night*.2)*lamp*amber;
        wash=mix(wash,wash*vec3(.57,.73,.94),weather*(1.-night));
        reflectedLight.indirectDiffuse=material.diffuseContribution*(wash+vec3(.021,.025,.044)+night*vec3(.042,.064,.12));
        reflectedLight.directDiffuse*=.15;
        reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(2.3));
        reflectedLight.indirectSpecular*=clamp(.11+2.7*dot(wash,vec3(.32,.55,.13)),.12,1.);
      `)
    }
  })
}

// Capture a prefiltered probe at the edge of the turntable. Static geometry
// only. No cubemap work on animation frames.
export function reflect(renderer,scene){
  const pmrem=new T.PMREMGenerator(renderer)
  const capture=pmrem.fromScene(scene,.015,.045,24,{size:128,position:new T.Vector3(-.51,1.35,-.43)})
  scene.environment=capture.texture
  pmrem.dispose()
}
