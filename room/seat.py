"""SUI-09 adjustable studio chair. World units are metres, local front is +Y."""
import bpy
from math import sin, cos, pi
from mathutils import Vector as V


def build():
    vertices, faces, indices, smooth, palette = [], [], [], [], []

    def paint(label, color, metallic=0, roughness=.43):
        material = bpy.data.materials.new('StudioSeat.' + label)
        material.use_nodes = True
        bsdf = material.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        palette.append(material)
        return len(palette) - 1

    wine = paint('Ruby', (.32, .043, .044), 0, .84)
    cord = paint('RubyPiping', (.14, .013, .019), 0, .75)
    bone = paint('Shell', (.69, .63, .51))
    slate = paint('Graphite', (.054, .065, .079), .52, .32)
    rubber = paint('Boot', (.012, .014, .022), .04, .62)
    alloy = paint('Titanium', (.45, .47, .49), .82, .24)
    gold = paint('Brass', (.83, .35, .074), .66, .34)
    safety = paint('Tab', (.95, .125, .018), .1)

    def polygon(seq, mat, soft=False):
        faces.append(tuple(seq))
        indices.append(mat)
        smooth.append(soft)

    def rings(rows, mat):
        n = len(rows[0])
        for i, row in enumerate(rows):
            k = len(vertices)
            vertices.extend(row)
            if not i:
                polygon(reversed(range(k, k+n)), mat)
                continue
            for j in range(n):
                a, b = k+j, k+(j+1)%n
                polygon((a-n,b-n,b,a), mat, True)
        polygon(range(k, k+n), mat)

    def post(p, q, r, mat, n=20):
        axis = (V(q)-V(p)).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        circle = [r*(u*cos(2*pi*i/n)+v*sin(2*pi*i/n)) for i in range(n)]
        rings([[V(origin)+a for a in circle] for origin in (p, q)],mat)

    def contoured(profile, mat, back=False):
        # Filleted rectangular layers, crowned pad and concave lumbar shell.
        rows = []
        for depth, w, h, r in profile:
            row = []
            for j, (x, y) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                for k in range(9):
                    a=(j+k/8)*pi/2
                    u, v = x*(w-r)+r*cos(a), y*(h-r)+r*sin(a)
                    if back:
                        row.append((u, -.296-depth+.85*u*u-.136*v, .759+v))
                    else:
                        row.append((u, v+.023, depth))
            rows.append(row)
        rings(rows, mat)

    # Four short splayed outriggers, rubber pads and a chromed gas lift.
    for j in range(4):
        a = (.25+j*.5)*pi
        u, v = V((cos(a), sin(a),0)),V((-sin(a),cos(a),0))
        tip = u*.331
        post((*tip.xy,.026), (*tip.xy,.049), .038, rubber)
        post((*tip.xy,.049), (*tip.xy,.066), .033, alloy)
        rows = []
        for d,width,height in ((.012,.038,.123),(.148,.028,.105),(.327,.024,.068),(.352,.02,.065)):
            c = d*u + V((0,0,height))
            rows.append([c+width*cos(i*pi/6)*v+V((0,0,.022*sin(i*pi/6))) for i in range(12)])
        rings(rows,slate)
    for low,high,r,mat in ((.069,.137,.072,slate),(.132,.148,.066,rubber),(.148,.252,.045,slate),
                           (.241,.253,.047,gold),(.253,.372,.031,alloy),(.366,.411,.089,rubber)):
        post((0,0,low),(0,0,high),r,mat,32)
    contoured([(.385,.245,.19,.088),(.402,.304,.244,.089),(.425,.327,.265,.092)],slate)
    contoured([(.425,.303,.249,.098),(.434,.327,.269,.092),(.442,.333,.273,.09)],bone)
    contoured([(.442,.326,.269,.088),(.452,.339,.273,.089),(.473,.342,.276,.092),
               (.495,.335,.272,.094),(.518,.299,.246,.09),(.525,.235,.19,.082)],wine)
    contoured([(.464,.341,.276,.092),(.469,.344,.279,.094),(.473,.342,.277,.093)],cord)

    # Inset rear panel, separate upholstery roll and perimeter welt.
    contoured([(-.065,.21,.103,.046),(-.055,.272,.132,.058),(-.023,.302,.145,.066),
               (-.005,.306,.146,.066),(.009,.298,.143,.068)],wine,True)
    contoured([(-.009,.305,.145,.067),(-.003,.309,.148,.069),(.002,.304,.147,.068)],cord,True)
    contoured([(.001,.303,.141,.068),(.008,.303,.141,.067),(.021,.29,.131,.058)],rubber,True)
    contoured([(.013,.297,.137,.064),(.028,.295,.135,.063),(.038,.284,.122,.052),
               (.04,.264,.112,.051)],bone,True)

    for side in (-1,1):
        x = side*.211
        post((x,-.08,.392),(x,-.257,.392),.024,slate)
        post((x,-.251,.392),(x,-.289,.723),.022,slate)
        post((x,-.263,.499),(x,-.279,.608),.023,alloy)
        post((x,-.254,.421),(x,-.255,.435),.024,safety)
        for r,dep,mat in ((.04,.312,rubber),(.032,.317,slate),(.018,.32,alloy),(.011,.321,rubber)):
            post((x,-.276,.721),(x,-dep,.721),r,mat,24 if r>.012 else 6)
        for z in (.68,.834):
            y=-.336+.85*.237**2-.136*(z-.759)
            post((side*.237,y+.01,z),(side*.237,y-.004,z),.006,slate,8)
    post((.09,.1,.396),(.339,.072,.359),.008,alloy)
    post((.337,.072,.359),(.34,.133,.359),.017,rubber)
    post((.34,.11,.359),(.34,.123,.359),.0175,safety)

    mesh=bpy.data.meshes.new('StudioSeat')
    mesh.from_pydata(vertices, [], faces)
    for item in palette:
        mesh.materials.append(item)
    for poly,mat,soft in zip(mesh.polygons,indices,smooth):
        poly.material_index=mat
        poly.use_smooth=soft
    mesh.update()
    chair=bpy.data.objects.new('StudioSeat',mesh)
    bpy.context.collection.objects.link(chair)
    # Screen-printed signature on the shell.
    label_y=-.336+.85*(.264-.051)**2-.136*(.78-.759)-.0012
    bpy.ops.object.text_add(location=(0,label_y,.78),rotation=(pi/2+.135,0,0))
    mark=bpy.context.object
    mark.data.body='S U I    /    09'
    mark.data.align_x=mark.data.align_y='CENTER'
    mark.data.size=.033
    mark.data.resolution_u=3
    mark.data.materials.append(palette[slate])
    bpy.ops.object.convert(target='MESH')
    mark=bpy.context.object
    bpy.ops.object.select_all(action='DESELECT')
    for item in (chair,mark):
        item.select_set(True)
    bpy.context.view_layer.objects.active=chair
    bpy.ops.object.join()
    chair.rotation_euler.z=-.31
    chair.location=(-.39,-.29,0)
    return chair
