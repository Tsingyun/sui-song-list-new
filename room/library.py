"""Handcrafted record/book cabinet. All coordinates are Blender world metres."""
from pathlib import Path
from math import sin, cos, pi
import random

import bpy


def build():
    rng = random.Random(904)
    mats, verts, faces, indices, uvs = [], [], [], [], []

    def mat(name, col, metallic=0., glow=0., texture=None):
        m = bpy.data.materials.new('Library.'+name)
        m.use_nodes = True
        nodes = m.node_tree.nodes
        p = nodes['Principled BSDF']
        p.inputs['Base Color'].default_value = (*col, 1)
        p.inputs['Metallic'].default_value = metallic
        p.inputs['Roughness'].default_value = .32 if metallic else .55
        if texture:
            tex = nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(str(Path(__file__).resolve().parents[1]/'docs/assets'/texture), check_existing=True)
            m.node_tree.links.new(tex.outputs['Color'], p.inputs['Base Color'])
        if glow:
            p.inputs['Emission Color'].default_value = (*col, 1)
            p.inputs['Emission Strength'].default_value = glow
        mats.append(m)
        return len(mats)-1

    wood = mat('Mahogany', (.18,.058,.029))
    trim = mat('Oak trim', (.32,.12,.05), texture=Path(__file__).resolve().with_name('grain.jpg'))
    dark = mat('Shadow', (.048,.018,.016))
    gold = mat('Brass', (.83,.46,.13), .72)
    bone = mat('Porcelain', (.94,.84,.65))
    red = mat('Scarlet', (.54,.028,.032))
    green = mat('Sea green', (.022,.19,.16))
    ink = mat('Ink', (.018,.023,.049))
    glow = mat('Filament', (1,.34,.056), 0, 3.2)
    portrait = mat('Snapshot', (1,1,1), texture='sui-avatar.webp')
    colors = [red,ink,green,bone,trim,dark,ink,red]

    def face(points, col, uv=None):
        faces.append(tuple(points))
        indices.append(col)
        uvs.extend(uv or [(0,0)]*len(points))

    def box(x,y,z,w,d,h,col):
        a = len(verts)
        verts.extend((x+i*w*.5,y+j*d*.5,z+k*h*.5)
                     for k in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1)))
        for q in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            face((a+i for i in q), col, ((0,0),(1,0),(1,1),(0,1)))

    def oval(x,y,z,w,d,h,col,n=16):
        start = len(verts)
        for i in range(1,8):
            t = -pi*.5 + i*pi/8
            for j in range(n):
                u = j*2*pi/n
                verts.append((x+w*cos(t)*cos(u), y+d*cos(t)*sin(u), z+h*sin(t)))
        top = len(verts)
        verts.extend([(x,y,z+h),(x,y,z-h)])
        for j in range(n):
            a, b = start+j, start+(j+1)%n
            face([b,a,top+1], col)
            for i in range(6):
                face([a,b,b+n,a+n], col)
                a,b = a+n,b+n
            face([a,b,top], col)

    def disc(x,y,z,r,col):
        a = len(verts)
        verts.extend((x+r*cos(i*pi/24),y,z+r*sin(i*pi/24)) for i in range(48))
        face(range(a,a+48),col)

    box(2.14,1.98,1.36,1.83,.04,2.64,dark)
    for x in (1.245,3.035):
        box(x,1.765,1.36,.07,.45,2.68,wood)
        box(x,1.545,1.36,.022,.03,2.68,trim)
    for z in (.11,.64,1.14,1.66,2.18,2.7):
        box(2.14,1.765,z,1.88,.47,.055,wood)
        box(2.14,1.529,z,1.84,.009,.026,trim)
        box(2.14,1.522,z+.008,1.82,.006,.003,gold)
        if z>1.2:
            box(2.14,1.61,z-.034,1.65,.012,.009,glow)
    box(2.14,1.78,.05,1.79,.4,.1,dark)
    for x in (1.709,2.571):
        box(x,1.746,.37,.842,.366,.461,wood)
        box(x,1.557,.37,.778,.02,.399,trim)
        box(x,1.543,.37,.743,.01,.364,wood)
        box(x,1.53,.41,.205,.019,.098,gold)
        box(x,1.518,.41,.185,.01,.077,dark)
        box(x,1.509,.41,.17,.009,.062,bone)
        box(x,1.503,.41,.104,.005,.008,ink)
        oval(x,1.51,.29,.035,.032,.034,gold)
    def books(lo, hi, z, albums=False):
        x = lo
        while x+.05 < hi:
            w = rng.uniform(.023,.044) if albums else rng.uniform(.042,.083)
            h = rng.uniform(.33,.36) if albums else rng.uniform(.218,.413)
            w = min(w, hi-x)
            y = rng.uniform(1.58,1.64)
            c = rng.choice(colors)
            x += w/2
            box(x,y+.148,z+h/2,w,.296,h,c)
            if w>.044:
                box(x,y+.16,z+h,w-.012,.265,.004,bone)
                box(x,y-.002,z+h*.65,w*.62,.006,h*.32,dark if c==bone else bone)
                box(x,y-.006,z+h*.66,.006,.003,h*.21,red if c!=red else ink)
            for offset in (.024,h-.027):
                box(x,y-.002,z+offset,w*.93,.005,.005,gold)
            x += w/2+.005
    books(1.29,2.31,.668,True)
    books(2.76,2.98,.668)
    books(2.27,2.98,1.168)
    books(1.30,1.65,1.688)
    books(1.29,2.14,2.208)
    # Red and gold label on a lacquer disc displayed in a square jacket.
    for x,z in ((2.53,.668),(2.68,1.688)):
        box(x,1.71,z+.189,.372,.065,.378,trim)
        box(x,1.673,z+.189,.345,.01,.351,bone)
        for i,(r,c) in enumerate(((.162,ink),(.064,red),(.036,gold),(.021,red),(.009,ink))):
            disc(x,1.663-i*.003,z+.189,r,c)
    # Framed autograph photograph, supported from behind.
    box(2.03,1.779,1.891,.349,.168,.16,wood)
    box(2.03,1.687,1.9,.411,.042,.425,gold)
    box(2.03,1.659,1.9,.389,.019,.404,bone)
    box(2.03,1.647,1.917,.343,.008,.343,portrait)
    for x in (1.885,2.175):
        oval(x,1.638,1.716,.009,.007,.009,gold,8)
    for x,z in ((1.74,1.168),(2.57,2.208)):
        for i,c in enumerate((red,green,ink)):
            box(x+i*.013,1.76,z+.024+i*.048,.52-i*.043,.26,.046,c)
            box(x+i*.013,1.627,z+.024+i*.048,.484-i*.043,.011,.034,bone)
        z+=.144
        # Tiny porcelain white finch with a red scarf.
        oval(x,1.75,z+.09,.133,.103,.098,bone)
        oval(x-.043,1.719,z+.174,.094,.09,.094,bone)
        oval(x-.038,1.718,z+.13,.098,.096,.018,red)
        oval(x+.092,1.664,z+.085,.064,.026,.051,ink)
        for i in (-1,1):
            oval(x-.043+i*.043,1.638,z+.185,.011,.009,.014,ink,10)
        oval(x-.043,1.626,z+.157,.021,.017,.013,gold,10)

    data = bpy.data.meshes.new('Library')
    data.from_pydata(verts,[],faces)
    for m in mats:
        data.materials.append(m)
    layer = data.uv_layers.new(name='UVMap')
    for f,idx in zip(data.polygons,indices):
        f.material_index=idx
    layer.data.foreach_set('uv',[v for uv in uvs for v in uv])
    data.update()
    ob=bpy.data.objects.new('Library',data)
    bpy.context.collection.objects.link(ob)
    return ob
