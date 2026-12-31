"""Window studio: an original belt-drive deck, walnut monitor and record jacket.
Blender Z up. Vinyl has a local, centered axis for glTF animation.
"""
import math
from math import pi, cos, sin
from pathlib import Path

import bpy
from mathutils import Vector, Euler


def build():
    ops = bpy.ops.object
    context = bpy.context
    static, moving = [], []
    batch = static

    def mat(label, rgb, metal=0, rough=.38, glow=0):
        m = bpy.data.materials.new('Deck.' + label)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs['Base Color'].default_value = (*rgb, 1)
        b.inputs['Metallic'].default_value = metal
        b.inputs['Roughness'].default_value = rough
        if glow:
            b.inputs['Emission Color'].default_value = (*rgb, 1)
            b.inputs['Emission Strength'].default_value = glow
        return m

    ebony = mat('Ebony', (.014, .012, .016), .12)
    lacquer = mat('Lacquer', (.012, .014, .023), .52, .21)
    vinyl = mat('Pressed', (.019,.022,.035), .45, .32)
    walnut = mat('Rosewood', (.22,.061,.027), .07, .31)
    brass = mat('Bronze', (.79,.44,.165), .78, .29)
    steel = mat('Chrome', (.48,.53,.58), .89, .19)
    cream = mat('Ivory', (.91,.74,.47))
    red = mat('Vermilion', (.62,.027,.028), .04)
    paper = mat('Cone', (.06,.044,.037), 0, .77)
    amber = mat('Tungsten', (1,.38,.07), .05,.45,2)

    def finish(label, material, bevel=0):
        ob = context.object
        ob.name = 'Deck.' + label
        ob.data.materials.append(material)
        if bevel:
            mod = ob.modifiers.new('Chamfer', 'BEVEL')
            mod.width = bevel
            mod.segments = 3
            mod.harden_normals = True
            ops.modifier_apply(modifier=mod.name)
        batch.append(ob)
        return ob

    def box(x,y,z,w,d,h,m,r=0,rot=(0,0,0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z), rotation=rot)
        ob = context.object
        ob.scale = (w,d,h)
        ops.transform_apply(location=False,rotation=False,scale=True)
        return finish('Block',m,r)

    def disk(x,y,z,r,h,m,rot=(0,0,0),n=48):
        bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r,depth=h,location=(x,y,z),rotation=rot)
        ob=finish('Spindle',m)
        for f in ob.data.polygons:
            f.use_smooth = len(f.vertices)==4
        return ob

    def rod(a,b,r,m):
        a,b = Vector(a),Vector(b)
        disk(*((a+b)/2),r,(b-a).length,m,(b-a).to_track_quat('Z','Y').to_euler(),24)

    def surface(x,y,z,profile,m,front=False,n=72):
        """Lathed open profile from rim inward."""
        points=[]
        for radius,t in profile:
            for i in range(n):
                u,v = radius*cos(2*pi*i/n), radius*sin(2*pi*i/n)
                points.append((u,-t,v) if front else (u,v,t))
        faces=[(k+i,k+(i+1)%n,k+n+(i+1)%n,k+n+i)
               for k in range(0,len(points)-n,n) for i in range(n)]
        mesh=bpy.data.meshes.new('Deck.Lathe')
        mesh.from_pydata(points, [], faces)
        ob=bpy.data.objects.new('Deck.Lathe',mesh)
        context.collection.objects.link(ob)
        ob.location=(x,y,z)
        mesh.materials.append(m)
        for f in mesh.polygons:
            f.use_smooth=True
        batch.append(ob)

    def combine(group,label):
        ops.select_all(action='DESELECT')
        for ob in group:
            ob.select_set(True)
        context.view_layer.objects.active=group[0]
        ops.join()
        ob=group[0]
        ob.name=ob.data.name=label
        ob.select_set(False)
        return ob

    # Floating plinth with rubber feet, recessed aluminium top, inlaid pin stripes.
    for x in (-1.45,-.55):
        for y in (.71,1.29):
            disk(x,y,.88,.057,.04,ebony)
            disk(x,y,.896,.058,.009,brass)
    box(-1,1,.969,1.14,.78,.145,walnut,.021)
    box(-1,1,.923,1.141,.781,.007,brass,.003)
    box(-1,1,1.043,1.096,.743,.022,ebony,.01)
    box(-1,1,1.054,1.072,.728,.006,paper,.002)
    for x in (-1.46,-1.345):
        for r,d,m in ((.047,.02,ebony),(.041,.024,brass),(.036,.028,steel)):
            disk(x,.612,.981,r,d,m,(pi/2,0,0))
        box(x-.01,.595,1,.003,.002,.019,ebony)
    for x in (-.81,-.67):
        box(x,.609,.98,.13,.008,.067,ebony,.004)
        box(x,.603,.98,.112,.005,.049,amber,.002)
        for i in range(-4,5):
            box(x+i*.01,.6,.993,.002,.001,.009,ebony)
        box(x-.009,.599,.977,.003,.002,.04,ebony,rot=(0,-.51,0))
    x,y=-1.17,1.0
    for r,z,h,m in ((.344,1.063,.018,ebony),(.337,1.08,.024,steel),
                    (.339,1.08,.006,brass),(.33,1.097,.013,ebony)):
        disk(x,y,z,r,h,m,n=96)

    batch=moving
    disk(x,y,1.107,.323,.006,lacquer,n=112)
    for start,end in ((.316,.275),(.271,.216),(.212,.162),(.159,.128)):
        surface(x,y,1.1103,[(start,0),(end,0)],vinyl,n=96)
    for r in (.304,.293,.283,.263,.252,.241,.225,.2,.187,.175,.145,.138):
        surface(x,y,1.1105,[(r,0),(r-.0009,0)],lacquer)
    disk(x,y,1.111,.108,.0015,red,n=64)
    surface(x,y,1.112,[(.098,0),(.095,0)],cream)
    disk(x,y,1.112,.035,.002,cream)
    for j,w in enumerate((.086,.066,.044)):
        box(x,y+.061+j*.008,1.1125,w,.004,.001,cream)
    disk(x,y-.063,1.1125,.014,.001,cream,n=12)
    combine(moving,'Vinyl')
    batch=static
    disk(x,y,1.12,.009,.018,steel,n=24)

    # Articulated tone arm, counterweight, cue lever and cartridge.
    for z,r,h,m in ((1.068,.101,.022,ebony),(1.086,.083,.016,brass),
                    (1.132,.054,.08,steel),(1.171,.064,.045,ebony),
                    (1.197,.045,.01,brass)):
        disk(-.69,1.19,z,r,h,m)
    arm=[(-.635,1.302,1.17),(-.69,1.19,1.17),(-.835,.894,1.166),(-.936,.841,1.16)]
    for a,b in zip(arm,arm[1:]):
        rod(a,b,.011,steel)
    rod(arm[0],(-.666,1.24,1.17),.049,ebony)
    rod(arm[0],(-.642,1.288,1.17),.05,brass)
    box(-.939,.84,1.152,.077,.041,.024,brass,.004,(0,0,.48))
    box(-.947,.836,1.131,.042,.032,.02,red,.004,(0,0,.48))
    disk(-.947,.836,1.116,.002,.011,steel,n=12)
    rod((-.71,1.09,1.059),(-.71,1.09,1.144),.006,steel)
    rod((-.71,1.09,1.144),(-.669,1.042,1.144),.006,ebony)
    box(-.525,.98,1.058,.017,.313,.005,ebony)
    box(-.525,.974,1.069,.064,.028,.02,steel,.003)
    for i in range(13):
        box(-.554,.837+.024*i,1.058,.022 if i%3==0 else .012,.003,.003,cream)
    for x0 in (-.715,-.572):
        disk(x0,.731,1.06,.049,.006,brass)
        disk(x0,.731,1.075,.042,.028,ebony)
        disk(x0,.731,1.09,.031,.002,steel)
        disk(x0,.803,1.06,.007,.005,amber,n=16)
    combine(static,'Deck.Player')

    batch=[]
    x=-1.95
    box(x,1.17,1.228,.47,.415,.736,walnut,.022)
    box(x,.962,1.23,.427,.018,.686,ebony,.008)
    for z,r in ((1.114,.188),(1.439,.108)):
        surface(x,.923,z,[(r,-.034),(r,0)],ebony,True)
        for m,pr in ((brass,[(1,0),(1,.04),(.96,.067),(.925,.067)]),
                     (vinyl,[(.93,.064),(.86,.064),(.81,.15),(.74,.15),(.69,.035)]),
                     (paper,[(.7,.04),(.37,-.10),(.25,-.10)]),
                     (brass,[(.34,-.10),(.305,.01),(.2,.095),(.11,.12),(0,.13)])):
            surface(x,.923,z,[(a*r,b*r) for a,b in pr],m,True)
    combine(batch,'Deck.Monitor')

    # Archive mascot printed on a red record sleeve.
    batch=[]
    jacket=mat('Archive',(.8,.8,.8),0,.55)
    nt=jacket.node_tree
    tex=nt.nodes.new('ShaderNodeTexImage')
    path=Path(__file__).resolve().parents[1]/'docs/assets/sui-bird.png'
    tex.image=bpy.data.images.load(str(path),check_existing=True)
    nt.links.new(tex.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
    nt.links.new(tex.outputs[1],nt.nodes['Principled BSDF'].inputs['Alpha'])
    size=.36
    rot=Euler((1.30,0,.38))
    center=Vector((-2.179,.802,.86+sin(rot.x)*(size+.013)/2+cos(rot.x)*.0105))
    box(*center,size+.013,size+.013,.021,mat("Print",(.42,.037,.04)),.002,rot)
    bpy.ops.mesh.primitive_plane_add(size=size,location=center+rot.to_matrix()@Vector((0,0,.014)),rotation=rot)
    bpy.context.object.scale=(.83,.83*265/372,1)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish('Jacket',jacket)
    combine(batch,'Deck.Archive')
