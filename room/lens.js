import { HalfFloatType, WebGLRenderTarget, Vector2 } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { N8AOPass } from 'n8ao'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

// Only roll off bright emissive edges. The room still works on hardware
// without filterable floating point targets, with no offscreen allocations.
export function lens(renderer, scene, camera) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  let composer, contact
  return {
    resize(width, height, tier) {
      const auto = tier==='auto' && width>=1024 && width*height<3200000 && !matchMedia('(pointer:coarse)').matches
      if (!hdr || !(auto || tier==='high' || tier==='ultra')) {
        if (composer) {
          // Keep a single instance across tier switches. Shrink its internal
          // render targets while the user is in direct-render mode.
          contact.setSize(2,2)
          composer.passes.forEach(pass=>{if(pass!==contact)pass.dispose()})
          composer.dispose()
          composer = null
        }
        return
      }
      if (!composer) {
        const target = new WebGLRenderTarget(width, height, {type:HalfFloatType, depthBuffer:false})
        composer = new EffectComposer(renderer,target)
        if(!contact){
          contact=new N8AOPass(scene,camera,width,height)
          contact.autoDetectTransparency=false
          Object.assign(contact.configuration,{
            gammaCorrection:false,aoRadius:.16,distanceFalloff:.85,
            intensity:2.1,halfRes:true,denoiseRadius:5,denoiseIterations:1
          })
          // ANGLE cannot derive an implicit mip level at divergent blur taps.
          // Both buffers have only level zero. Sample it explicitly.
          contact.standardDenoiseMaterial.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader
              .replaceAll('texture2D(tDiffuse, uv + offset)','textureLod(tDiffuse, uv + offset, 0.)')
              .replaceAll('texture2D(sceneDepth, uv + offset)','textureLod(sceneDepth, uv + offset, 0.)')
          }
          contact.beautyRenderTarget.samples=Math.min(4,renderer.capabilities.maxSamples)
        }
        composer.addPass(contact)
        composer.addPass(new UnrealBloomPass(new Vector2(width,height),.105,.36,1.62))
        composer.addPass(new OutputPass())
      }
      composer.setSize(width,height)
    },
    draw(){
      if(composer)composer.render()
      else renderer.render(scene,camera)
    }
  }
}
