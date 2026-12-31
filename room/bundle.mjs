import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {dedup,meshopt,prune} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import {build} from 'esbuild'
import fs from 'node:fs'
if(!process.argv.includes('--js')){
 await MeshoptEncoder.ready
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
 const doc=await io.read((process.env.STUDIO_OUT||'D:/SuiRoom')+'/studio.glb')
 // Keep the atlas UV through meshopt's internal pruning. The runtime binds three lighting states.
 const atlas=doc.getRoot().listMaterials().find(m=>m.getName()==='Atlas')
 atlas.setBaseColorTexture(doc.getRoot().listTextures()[0])
 await doc.transform(dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}))
 doc.getRoot().listMaterials().find(m=>m.getName()==='Atlas').setBaseColorTexture(null)
 await io.write('../docs/room/studio.glb',doc)
}
await build({entryPoints:['world.js'],bundle:true,minify:true,outfile:'../docs/room/bundle.js',target:'es2022'})
fs.writeFileSync('../docs/room/licenses.txt',['three/LICENSE','meshoptimizer/LICENSE.md'].map(x=>fs.readFileSync('node_modules/'+x,'utf8')).join('\n'))
