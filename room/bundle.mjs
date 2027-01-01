import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup,meshopt,prune} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {build} from 'esbuild'
import fs from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
if(!process.argv.includes('--js')){
 await MeshoptEncoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
 const doc=await io.read((process.env.STUDIO_OUT||'D:/SuiRoom')+'/studio.glb')
 // Preserve UV0 and UV1 through pruning. GLB defers the three light states to runtime.
 const root=doc.getRoot()
 // Blender exports the Veins vertex attribute, but drops the constant
 // pigment multiplied into it by MixRGB. Restore it before material dedup.
 const paints={pine:'17514F',jade:'338679',leaf:'73A969',lime:'B5CE6D',umber:'54342A'}
 for(const [key,hex] of Object.entries(paints)){
   const m=root.listMaterials().find(m=>m.getName()==='Botanical.'+key)
   if(!m)throw new Error('Missing botanical pigment '+key)
   m.setBaseColorFactor([...hex.match(/../g).map(v=>(parseInt(v,16)/255)**2.2),1])
 }
 const sky=root.listMaterials().find(m=>m.getName()==='Sky').getBaseColorTexture()
 const panorama=await loadImage(Buffer.from(sky.getImage()))
 const rgb=createCanvas(panorama.width,panorama.height)
 rgb.getContext('2d').drawImage(panorama,0,0)
 sky.setImage(rgb.toBuffer('image/jpeg',96)).setMimeType('image/jpeg')
 // Blender repacks the grayscale texture as RGBA. Oak's metallic factor is
 // zero, so the G channel of the source JPEG carries the same roughness.
 const oak=root.listMaterials().find(m=>m.getName()==='Oak')
 if(oak.getMetallicFactor()===0)oak.getMetallicRoughnessTexture()
   .setImage(fs.readFileSync('wood_table_001_rough_1k.jpg')).setMimeType('image/jpeg')
 const prefix=/^(Studio|Desk|Deck|Library|Drape)/
 const placeholder=root.listTextures()[0]
 for (const node of root.listNodes()){
   if (!prefix.test(node.getName()))continue
   for(const prim of node.getMesh().listPrimitives()){
     if(!prim.getAttribute('TEXCOORD_1')) throw Error('Missing light UV: '+node.getName())
     const m=prim.getMaterial()
     m.setOcclusionTexture(placeholder)
     m.getOcclusionTextureInfo().setTexCoord(1)
     if(!m.getNormalTexture())m.setNormalTexture(placeholder)
   }
 }
 root.listMaterials().find(m=>m.getName()==='Atlas').setBaseColorTexture(placeholder)
 await doc.transform(dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizeTexcoord:14}))
 for(const m of root.listMaterials()){
   if(m.getName()==='Atlas')m.setBaseColorTexture(null)
   if(m.getOcclusionTexture())m.setOcclusionTexture(null)
   if(m.getNormalTexture()===placeholder)m.setNormalTexture(null)
 }
 await io.write('../docs/room/studio.glb',doc)
 // Keep the six lighting textures below 48 MiB (RGBA with mipmaps) on small devices.
 for (const key of ['baked','moon','lit','bounce-baked','bounce-moon','bounce-lit']){
   const source=await loadImage('../docs/room/'+key+'.jpg')
   const w=key.startsWith('bounce')?1280:1024
   const thumb=createCanvas(w,w)
   const g=thumb.getContext('2d')
   g.imageSmoothingQuality='high'
   g.drawImage(source,0,0,w,w)
   fs.writeFileSync('../docs/room/compact-'+key+'.jpg',thumb.toBuffer('image/jpeg',92))
 }
}
await build({entryPoints:['world.js'],bundle:true,minify:true,outfile:'../docs/room/bundle.js',target:'es2022'})
fs.writeFileSync('../docs/room/licenses.txt',['three/LICENSE','meshoptimizer/LICENSE.md','n8ao/LICENSE','postprocessing/LICENSE.md'].map(x=>fs.readFileSync('node_modules/'+x,'utf8')).join('\n'))
