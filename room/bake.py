"""Executed after studio.py. Keep texture UVs and a second UV set for irradiance."""
def select(items):
    O.select_all(action='DESELECT')
    for ob in items:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = items[0]

# The record turns, foliage is two-sided, and luminous surfaces do not need an atlas.
furniture = [ob for ob in s.objects if ob.name.startswith(('Studio','Desk','Deck.','Library','Drape'))]
def unwrap(items, margin):
    select(items)
    for ob in items:
        maps = ob.data.uv_layers
        if not len(maps):
            maps.new(name='UVMap')
        maps[0].name='UVMap'
        light = maps.new(name='Light')
        maps.active = light
        light.active_render=True
    # The light atlas is square, even when colour maps are not.
    for ob in items:
        for material in ob.data.materials:
            if material and material.node_tree:
                material.node_tree.nodes.active=material.node_tree.nodes.get('Principled BSDF')
    O.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=.99, correct_aspect=False, island_margin=margin, margin_method='FRACTION', area_weight=.8)
    # A second, conservative pack over ALL objects avoids interleaving
    # long thin bevel islands with the front faces of neighbouring pieces.
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,rotate_method='CARDINAL',margin_method='ADD',
                            margin=margin,shape_method='AABB',merge_overlap=False)
    O.mode_set(mode='OBJECT')

unwrap([shell], .0026)
unwrap(furniture, .00115)
# A single temporary mesh prevents Cycles from rebaking the entire atlas
# once per prop. The editable objects and their UVs survive for GLB export.
select(furniture)
O.duplicate()
O.join()
proxy=bpy.context.object
for ob in furniture: ob.hide_render=True
from lightmap import clean
targets={}
for ob in [shell]+furniture:
    for m in ob.data.materials:
        if not m or m in targets: continue
        nt=m.node_tree
        for tex in list(nt.nodes):
            if tex.type=='TEX_IMAGE' and not tex.inputs[0].is_linked:
                uv=nt.nodes.new('ShaderNodeUVMap')
                uv.uv_map='UVMap'
                nt.links.new(uv.outputs[0],tex.inputs[0])
        target=nt.nodes.new('ShaderNodeTexImage')
        nt.nodes.active=target
        targets[m]=target

s.cycles.samples=int(os.getenv('BAKE_SAMPLES','64'))
s.cycles.use_denoising=True
s.render.bake.margin=4
s.render.bake.margin_type='EXTEND'
s.render.bake.use_clear=True
# Separate short-range occlusion from global illumination. Fold the mask
# into all three states to avoid a GPU lookup, including on mobile.
import numpy as np
def contact_mask(res):
    select([proxy])
    im=bpy.data.images.new('Contact',res,res,float_buffer=True)
    mat=bpy.data.materials.new('Contact pass')
    mat.use_nodes=True
    nt=mat.node_tree
    ao=nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value=.17
    ao.samples=8
    em=nt.nodes.new('ShaderNodeEmission')
    nt.links.new(ao.outputs['AO'],em.inputs['Color'])
    nt.links.new(em.outputs[0],nt.nodes['Material Output'].inputs['Surface'])
    target=nt.nodes.new('ShaderNodeTexImage')
    target.image=im
    nt.nodes.active=target
    original=proxy.data
    temporary=original.copy()
    proxy.data=temporary
    temporary.materials.clear()
    temporary.materials.append(mat)
    samples=s.cycles.samples
    s.cycles.samples=8
    O.bake(type='EMIT',uv_layer='Light')
    s.cycles.samples=samples
    proxy.data=original
    bpy.data.meshes.remove(temporary)
    values=np.empty(res*res*4,np.float32)
    im.pixels.foreach_get(values)
    bpy.data.materials.remove(mat)
    bpy.data.images.remove(im)
    return .39+.61*np.clip(values[::4],0,1)**1.6

size=3584
from atlas import check_layout
proxy.data.calc_loop_triangles()
coords=np.array([u.uv[:] for u in proxy.data.uv_layers['Light'].data])
tris=np.array([t.loops[:] for t in proxy.data.loop_triangles])
conflicts=check_layout(coords[tris],size)
print('Overlapping lightmap texels:',conflicts,flush=True)
if conflicts:
    raise RuntimeError('Overlapping light UVs. Repack before baking.')
mask=contact_mask(size)
def bake(name):
    for objects,prefix,res,passes in [([shell],'',2048,{'DIRECT','INDIRECT','COLOR'}),
                                      ([proxy],'bounce-',size,{'DIRECT','INDIRECT'})]:
        print('Baking',prefix+name,flush=True)
        select(objects)
        im=bpy.data.images.new('Indirect',res,res,float_buffer=True)
        for target in targets.values():
            target.image=im
        O.bake(type='DIFFUSE',pass_filter=passes,uv_layer='Light')
        clean(im)
        if prefix:
            # Leave two stops of headroom for direct sunlight on varnished wood.
            pixels=np.empty(res*res*4,np.float32)
            im.pixels.foreach_get(pixels)
            pixels.reshape(-1,4)[:,:3]*=(mask*.25)[:,None]
            im.pixels.foreach_set(pixels)
            im.update()
        im.filepath_raw=str(web/(prefix+name));im.file_format='JPEG';im.save()
        bpy.data.images.remove(im)
pool=s.objects['Pool'].data
pool.energy=0
glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0
bake('baked.jpg')
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.07,.12,.42,1)
sky.hide_render=True
s.objects['Sun'].data.energy=.42
s.objects['Sun'].data.color=(.16,.27,1)
s.objects['Bounce'].data.energy=14
s.objects['Horizon'].data.energy=52
s.objects['Horizon'].data.color=(.19,.36,1)
bake('moon.jpg')
pool.energy=17
glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=2.2
bake('lit.jpg')
bpy.data.objects.remove(proxy,do_unlink=True)
for ob in furniture: ob.hide_render=False
sky.hide_render=False
for m,node in targets.items():
    m.node_tree.nodes.remove(node)
shell.data.materials.clear()
for p in shell.data.polygons:p.material_index=0
shell.data.materials.append(mat('Atlas',(1,1,1)))
shell.data.uv_layers.remove(shell.data.uv_layers[0])
for ob in furniture:
    ob.data.uv_layers[0].active_render=True
    ob.data.uv_layers.active_index=0
bpy.ops.export_scene.gltf(filepath=str(out/'studio.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_apply=True,export_animations=False,export_image_format='AUTO')
