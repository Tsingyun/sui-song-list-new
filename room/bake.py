# Run at end of studio.py, same namespace.
O.select_all(action='DESELECT')
shell.select_set(True)
bpy.context.view_layer.objects.active=shell
grain=bpy.data.materials['Oak'].node_tree
uv=grain.nodes.new('ShaderNodeUVMap');uv.uv_map=shell.data.uv_layers[0].name
grain.links.new(uv.outputs[0],next(n for n in grain.nodes if n.type=='TEX_IMAGE').inputs[0])
atlas=shell.data.uv_layers.new(name='Light')
shell.data.uv_layers.active=atlas
atlas.active_render=True
O.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.2,island_margin=.003)
O.mode_set(mode='OBJECT')
im=bpy.data.images.new('Indirect',2048,2048)
for m in set(shell.data.materials):
 nt=m.node_tree
 target=nt.nodes.new('ShaderNodeTexImage');target.image=im
 nt.nodes.active=target
s.cycles.samples=int(os.getenv("BAKE_SAMPLES","128"))
s.cycles.use_denoising=True
s.render.bake.margin=5
s.render.bake.use_pass_color=True
def bake(name):
 O.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT','COLOR'})
 im.filepath_raw=str(web/name);im.file_format='JPEG';im.save()
pool=s.objects['Pool'].data
pool.energy=0
glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0
bake('baked.jpg')
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.07,.12,.42,1)
sky.hide_render=True
s.objects['Sun'].data.energy=.42
s.objects['Sun'].data.color=(.16,.27,1)
s.objects['Bounce'].data.energy=18
s.objects['Horizon'].data.energy=60
s.objects['Horizon'].data.color=(.19,.36,1)
bake('moon.jpg')
pool.energy=42
glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=2.2
bake('lit.jpg')
sky.hide_render=False
# Flatten static surfaces only for web export; retain the source material graph in Studio.blend.
shell.data.materials.clear()
for p in shell.data.polygons:p.material_index=0
shell.data.materials.append(mat('Atlas',(1,1,1)))
shell.data.uv_layers.remove(shell.data.uv_layers[0])
bpy.ops.export_scene.gltf(filepath=str(out/'studio.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_apply=True,export_animations=False,export_image_format='AUTO')
