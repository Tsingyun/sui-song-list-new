import { HalfFloatType, WebGLRenderTarget, Vector2 } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

// Only roll off bright emissive edges. The room still works on hardware
// without filterable floating point targets, with no offscreen allocations.
export function lens(renderer, scene, camera) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  let composer
  return {
    resize(width, height, tier) {
      const auto = tier==='auto' && width>=1024 && width*height<3200000 && !matchMedia('(pointer:coarse)').matches
      if (!hdr || !(auto || tier==='high' || tier==='ultra')) {
        if (composer) {
          composer.passes.forEach(pass=>pass.dispose())
          composer.dispose()
          composer = null
        }
        return
      }
      if (!composer) {
        const target = new WebGLRenderTarget(width, height, {type:HalfFloatType, samples:2})
        composer = new EffectComposer(renderer,target)
        composer.addPass(new RenderPass(scene,camera))
        composer.addPass(new UnrealBloomPass(new Vector2(width,height),.14,.44,1.06))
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
