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
    veneer = walnut.node_tree.nodes.new('ShaderNodeTexImage')
    veneer.image = bpy.data.images.load(str(Path(__file__).with_name('wood_table_001_diff_2k.jpg')),check_existing=True)
    walnut.node_tree.links.new(veneer.outputs[0],walnut.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    brass = mat('Bronze', (.79,.44,.165), .78, .29)
    steel = mat('Chrome', (.48,.53,.58), .89, .19)
    cream = mat('Ivory', (.91,.74,.47))
    red = mat('Vermilion', (.62,.027,.028), .04)
    paper = mat('Cone', (.06,.044,.037), 0, .77)
    amber = mat('Tungsten', (.98,.48,.17), .05,.45,.72)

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

    def detail(points, faces, material):
        mesh=bpy.data.meshes.new('Deck.Detail')
        mesh.from_pydata(points, [], faces)
        mesh.materials.append(material)
        ob=bpy.data.objects.new('Deck.Detail',mesh)
        context.collection.objects.link(ob)
        batch.append(ob)

    def lettering(x,y,z,text,size,m,flat=False):
        bpy.ops.object.text_add(location=(x,y,z),rotation=(0 if flat else pi/2,0,0))
        data=context.object.data
        data.body=text
        data.align_x='CENTER'
        data.align_y='CENTER'
        data.resolution_u=3
        data.size=size
        ops.convert(target='MESH')
        finish('Print',m)

    def grip(x,y,z,radius,height,count,front=False):
        # A single corrugated cylinder catches glints without individual screw objects.
        v,f=[],[]
        for i in range(2*count):
            a=pi*i/count
            r=radius-(i%2)*.0015
            u,w=r*cos(a),r*sin(a)
            for t in [0,height]:
                v.append((x+u,y-t,z+w) if front else (x+u,y+w,z+t))
            j=i*2
            k=(j+2)%(count*4)
            f.append((j,k,k+1,j+1))
        detail(v,f,steel)

    def dial(x,angle):
        box(x,.609,.98,.132,.010,.071,brass,.004)
        box(x,.605,.98,.126,.008,.065,ebony,.003)
        box(x,.6,.98,.114,.004,.051,amber,.001)
        # Two-tone dB arc and graduated tick marks.
        for start,end,m in [(-.90,.49,ebony),(.49,.90,red)]:
            v,f=[],[]
            for j in range(33):
                a=start+(end-start)*j/32
                for r in (.061,.062):
                    v.append((x+sin(a)*r,.596,.938+cos(a)*r))
                k=2*j
                if j:f.append((k-2,k-1,k+1,k))
            detail(v,f,m)
        for j in range(-9,10):
            a=j*.10
            length=.006 if j%3==0 else .003
            r=.061-length*.5
            box(x+r*sin(a),.596,.938+r*cos(a),.0016,.001,length,
                red if j>=5 else ebony,rot=(0,a,0))
        lettering(x,.596,.969,'V U',.010,ebony)
        box(x+sin(angle)*.021,.594,.957+cos(angle)*.021,.0016,.0015,.042,
            ebony,rot=(0,angle,0))
        disk(x,.594,.956,.004,.003,ebony,(pi/2,0,0),12)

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
    for x,a in ((-1.46,-.69),(-1.345,.21)):
        for r,d,m in ((.046,.02,ebony),(.042,.024,brass),(.036,.045,steel)):
            disk(x,.612,.981,r,d,m,(pi/2,0,0))
        grip(x,.6,.981,.0375,.009,48,True)
        surface(x,.589,.981,[(.036,0),(.034,.002),(.032,.002)],brass,True,40)
        box(x+.024*sin(a),.588,.981+.024*cos(a),.003,.002,.018,ebony,rot=(0,a,0))
        for i in range(-6,7):
            u=i*.31
            box(x+.051*sin(u),.6085,.981+.051*cos(u),.0017,.001,.005,cream,rot=(0,u,0))
    box(-1.11,.609,.98,.229,.008,.069,brass,.003)
    box(-1.11,.604,.98,.222,.005,.062,ebony,.002)
    lettering(-1.11,.596,.98,'S U I    /    09',.034,mat('Inlay',(.92,.67,.32),0,.41,.43))
    lettering(-1.11,.6,.966,'BELT DRIVE     STEREO',.010,brass)
    for x in (-1.21,-1.01):
        disk(x,.601,.98,.004,.003,brass,(pi/2,0,0),12)
    dial(-.81,-.43)
    dial(-.67,.29)
    for x in (-.515,-.555):
        disk(x,.604,.977,.014,.019,ebony,(pi/2,0,0),20)
        disk(x,.594,.977,.009,.005,brass,(pi/2,0,0),20)
    lettering(-.535,.608,.999,'P H O N O',.011,cream)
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
    # Finger lift and two mounting screws; a polished cantilever rests on the groove.
    for t in (-1,1):
        disk(-.941-.005*t,.84+.01*t,1.165,.004,.003,steel,n=12)
    rod((-.936,.828,1.156),(-.914,.786,1.177),.003,brass)
    rod((-.914,.786,1.177),(-.929,.778,1.178),.004,ebony)
    rod((-.94,.839,1.124),(-.959,.832,1.111),.0019,steel)
    disk(-.959,.832,1.1115,.0016,.002,ebony,n=10)
    for j in range(4):
        disk(-.69,1.19,1.112+j*.006,.055,.002,ebony,n=32)
    rod((-.685,1.185,1.17),(-.699,1.169,1.17),.018,brass)
    rod((-.71,1.09,1.059),(-.71,1.09,1.144),.006,steel)
    rod((-.71,1.09,1.144),(-.669,1.042,1.144),.006,ebony)
    box(-.525,.98,1.058,.017,.313,.005,ebony)
    box(-.525,.974,1.069,.064,.028,.02,steel,.003)
    for i in range(13):
        box(-.554,.837+.024*i,1.058,.022 if i%3==0 else .012,.003,.003,cream)
    for x0 in (-.715,-.572):
        disk(x0,.731,1.06,.049,.006,brass)
        disk(x0,.731,1.075,.042,.028,ebony)
        grip(x0,.731,1.067,.0435,.021,48)
        surface(x0,.731,1.088,[(.043,0),(.039,.003),(.035,.003)],brass,n=48)
        disk(x0,.731,1.09,.033,.002,steel)
        box(x0,.753,1.092,.003,.015,.001,ebony)
        disk(x0,.803,1.06,.007,.005,amber,n=16)
    lettering(-.642,.672,1.058,'33     /     45',.016,cream,True)
    for x in (-1.514,-.488):
        for y in (.67,1.33):
            disk(x,y,1.058,.011,.003,steel,n=12)
            box(x,y,1.060,.014,.003,.001,ebony,rot=(0,0,.68))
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
        for i in range(6):
            a=i*pi/3
            disk(x+cos(a)*r*.935,.923-.068*r,z+sin(a)*r*.935,
                 .0045,.003,ebony,(pi/2,0,0),10)
        for i in range(5):
            q=.40+i*.059
            t=(.04-(.7-q)*.14/.33)*r+.0005
            surface(x,.923,z,[(q*r,t),((q-.009)*r,t-.0002)],ebony,True,48)
    # Fine formed grille over the tweeter. Both directions share a single mesh.
    v,f=[],[]
    for j in range(-12,13):
        a=j*.007
        h=math.sqrt(.090**2-a**2)
        for flip in range(2):
            k=len(v)
            for u,w in [(a-.0007,-h),(a+.0007,-h),(a+.0007,h),(a-.0007,h)]:
                if flip:u,w=w,-u
                v.append((x+u,.904-flip*.0007,1.439+w))
            f.append((k,k+1,k+2,k+3))
    detail(v,f,ebony)
    surface(x,.923,1.439,[(.096,.007),(.093,.019),(.089,.020)],brass,True)
    for dx in (-.192,.192):
        for z in (.924,1.532):
            disk(x+dx,.951,z,.007,.005,steel,(pi/2,0,0),12)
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
