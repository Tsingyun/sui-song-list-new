"""Blender 5.2 • evening broadcast room. Run from a clean background process."""
import bpy,sys,os,random,math
from math import pi,sin,cos
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
out=Path(os.getenv('STUDIO_OUT','D:/SuiRoom'))
out.mkdir(exist_ok=True,parents=True)
web=root.parent/'docs/room'
O=bpy.ops.object
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.world=bpy.data.worlds.new('Apricot')
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.22,.33,.69,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.48
s.cycles.samples=80
s.cycles.use_denoising=True
s.cycles.max_bounces=5
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
 prefs.compute_device_type='OPTIX'
 prefs.get_devices()
 for d in prefs.devices:d.use=d.type=='OPTIX'
 if any(d.use for d in prefs.devices):s.cycles.device='GPU'
except Exception:pass
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.render.resolution_percentage=100
random.seed(102)
R=random.uniform
P=pi/2
def mat(name,c,metal=0,glow=0,tex=None):
 m=bpy.data.materials.new(name);m.use_nodes=True
 nt=m.node_tree;b=nt.nodes['Principled BSDF']
 b.inputs['Base Color'].default_value=(*c,1)
 b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=.43
 if tex:
  t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(tex),check_existing=True)
  if name=='Edition':
   uv=nt.nodes.new('ShaderNodeUVMap');uv.uv_map='UVMap'
   nt.links.new(uv.outputs[0],t.inputs[0])
  nt.links.new(t.outputs[0],b.inputs['Base Color'])
 if glow:
  b.inputs['Emission Strength'].default_value=glow;b.inputs['Emission Color'].default_value=(*c,1)
  if tex:nt.links.new(t.outputs[0],b.inputs['Emission Color'])
 return m
wood=mat('Oak',(.4,.16,.07),tex=root/'wood_table_001_diff_2k.jpg')
# Poly Haven's scanned wood. A tangent-space normal and independent varnish roughness.
nt=wood.node_tree
for signal,socket in [('nor_gl','Normal'),('rough','Roughness')]:
 t=nt.nodes.new('ShaderNodeTexImage')
 t.image=bpy.data.images.load(str(root/('wood_table_001_'+signal+'_1k.jpg')))
 t.image.colorspace_settings.name='Non-Color'
 if socket=='Normal':
  normal=nt.nodes.new('ShaderNodeNormalMap')
  normal.inputs['Strength'].default_value=.45
  nt.links.new(t.outputs[0],normal.inputs['Color'])
  t=normal
 nt.links.new(t.outputs[0],nt.nodes['Principled BSDF'].inputs[socket])
walnut=mat('Walnut',(.142,.068,.039))
ink=mat('Lacquer',(.024,.017,.033))
gold=mat('Aged brass',(.69,.31,.082),.7)
ivory=mat('Porcelain',(.92,.76,.54))
wall=mat('Mineral',(.22,.29,.42))
red=mat('Ruby',(.44,.026,.045))
linen=mat('Linen',(.84,.65,.51))
velvet=mat('Marine',(.035,.106,.135))
glow=mat('Honey',(1,.39,.082),0,2.2)
pearl=mat('Fairy',(1,.53,.15),0,6)
base=[];props=[]
def finish(pos,m,name='Detail',rot=(0,0,0),baked=False):
 o=bpy.context.object;o.location=pos;o.name=name;o.rotation_euler=rot;o.data.materials.append(m)
 if baked:base.append(o)
 elif name=='Detail':props.append(o)
 return o
def box(pos,size,m,bev=0,rot=(0,0,0),baked=False,name='Detail'):
 bpy.ops.mesh.primitive_cube_add(size=1)
 o=finish(pos,m,name,rot,baked)
 for v in o.data.vertices:
  for i in range(3):v.co[i]*=size[i]
 if bev:
  mod=o.modifiers.new('Roundover','BEVEL');mod.width=bev;mod.segments=3
 return o
def cyl(pos,r,h,m,rot=(0,0,0),n=40,name='Detail'):
 bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h)
 return finish(pos,m,name,rot)
def ball(pos,size,m,name='Detail'):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12)
 o=finish(pos,m,name);o.scale=size
 for p in o.data.polygons:p.use_smooth=True
 return o
def tube(a,b,r,m):
 d=Vector(b)-Vector(a)
 return cyl((Vector(a)+Vector(b))/2,r,d.length,m,d.to_track_quat('Z','Y').to_euler(),12)
def plane(pos,size,m,name):
 bpy.ops.mesh.primitive_plane_add(size=1)
 o=finish(pos,m,name,(P,0,0));o.scale=(*size,1);return o
def light(name,pos,target,w,c,size,kind='AREA'):
 bpy.ops.object.light_add(type=kind,location=pos);o=bpy.context.object;o.name=name
 o.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
 o.data.energy=w;o.data.color=c
 if kind=='AREA':o.data.size=size
 if kind=='POINT':o.data.shadow_soft_size=size
 if kind=='SUN':o.data.angle=size
 return o
def merge(group,name):
 O.select_all(action='DESELECT')
 for ob in group:ob.select_set(True)
 bpy.context.view_layer.objects.active=group[0]
 O.convert(target='MESH')
 if len(group)>1: O.join()
 ob=bpy.context.object;ob.name=name
 O.transform_apply(location=False,rotation=False,scale=True)
 return ob
# studio shell
for i in range(25):box((0,1.87-i*.32,-.053),(6.38,.317,.1),wood,baked=True)
for x in [-3.24,3.24]:box((x,-1.7,1.77),(.14,7.6,3.54),wall,baked=True)
for x,w in [(-3,.4),(2.15,2.1)]:box((x,2.08,1.75),(w,.16,3.5),wall,baked=True)
box((-.85,2.08,.42),(3.9,.16,.84),walnut,baked=True)
box((-.85,2.08,3.33),(3.9,.16,.34),wall,baked=True)
box((0,-1.7,3.58),(6.48,7.6,.16),wall,baked=True)

def surface(name,verts,faces,m):
 data=bpy.data.meshes.new(name)
 data.from_pydata(verts,[],faces)
 ob=bpy.data.objects.new(name,data)
 bpy.context.collection.objects.link(ob)
 ob.data.materials.append(m)
 for poly in data.polygons:poly.use_smooth=True
 return ob

exec((root/'architecture.py').read_text('utf8'))
# writing desk
desk=box((-.6,1.045,.81),(3.6,1.21,.1),wood,.016,name='Desk')
for loop in desk.data.loops:
 v=desk.data.vertices[loop.vertex_index].co
 desk.data.uv_layers[0].data[loop.index].uv=(v.y/2.29+.49+v.z*.38,v.x/3.62+.5+v.z*.35)
merge([desk],'Desk')
import journal
journal.build()
# cup and handle
def pottery(profile,m):
 verts=[];faces=[]
 for i,(r,z) in enumerate(profile):
  for k in range(64):
   a=k*pi/32
   verts.append((-.298+r*cos(a),1.067+r*sin(a),z))
   if i:
    h=i*64+k;g=i*64+(k+1)%64
    faces.append((h-64,g-64,g,h))
 props.append(surface('Porcelain',verts,faces,m))
pottery([(.001,.862),(.059,.862),(.071,.863),(.104,.876),(.113,.882),(.114,.885),(.11,.888),(.067,.873),(.001,.872)],ivory)
pottery([(.001,.873),(.04,.873),(.046,.883),(.059,.897),(.067,.922),(.071,.99),(.073,1.019),(.072,1.022),(.069,1.022),(.067,1.018),(.065,.99)],ivory)
pottery([(.0732,1.011),(.0734,1.014)],gold)
cyl((-.298,1.067,1.003),.067,.002,mat('Tea',(.046,.009,.003)))
bpy.ops.mesh.primitive_torus_add(major_radius=.043,minor_radius=.011,major_segments=24,minor_segments=8)
finish((-.227,1.067,.956),ivory,rot=(P,0,0))
import lamp
lamp.build(glow)
# rug
for r,m,h in [(1.25,velvet,.011),(1.19,ivory,.015),(1.174,velvet,.018),(1.1,wood,.02),(1.09,velvet,.023)]:
 cyl((.14,-.46,h),r,.01,m,n=96)
for i in range(56):
 a=i*2*pi/56
 box((.14+1.143*cos(a),-.46+1.143*sin(a),.026),(.044,.012,.003),ivory,rot=(0,0,a+.41))
import seat
seat.build()
merge(props,'Studio')
shell=merge(base,'Room')
import turntable
turntable.build()
for mod in ['library','flora']:
 if (root/(mod+'.py')).exists():__import__(mod).build()
sky=plane((-.68,5,1.62),(12,6),mat('Sky',(1,1,1),glow=1.5,tex=root/'vista.png'),'Coast')
sky.visible_shadow=False
light('Horizon',(-1,2.57,2.65),(0,.15,.51),105,(1,.72,.54),3.3)
light('Sun',(-2.6,5,2.05),(0,0,0),10.8,(1,.57,.29),.034,'SUN')
light('Bounce',(1,-2,3),(0,1,.55),112,(.41,.66,1),4)
light('Pool',(.683,.68,1.42),(.21,.49,.86),17,(1,.42,.135),.16,'POINT')
light('Shelf',(2.06,1.26,2.63),(2,1.84,.55),18,(1,.55,.24),1.12)
bpy.ops.object.camera_add(location=(1.65,-3.8,2.35))
cam=s.camera=bpy.context.object
cam.rotation_euler=(Vector((-.15,1.2,1.38))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=31
s.render.resolution_x=2560;s.render.resolution_y=1440
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=94
s.render.filepath=str(web/'poster.jpg')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Studio.blend'))
if not os.getenv('DRAFT'): bpy.ops.render.render(write_still=True)

exec((root/'bake.py').read_text('utf8'))
