"""Handcrafted record/book cabinet. All coordinates are Blender world metres."""
from pathlib import Path
from math import sin, cos, pi
import random

import bpy
import bmesh


def build():
    rng = random.Random(904)
    smooth = set()
    rounded = set()
    mats, verts, faces, indices, uvs = [], [], [], [], []

    def mat(name, col, metallic=0., glow=0., texture=None):
        m = bpy.data.materials.new('Library.'+name)
        m.use_nodes = True
        nodes = m.node_tree.nodes
        p = nodes['Principled BSDF']
        p.inputs['Base Color'].default_value = (*col, 1)
        p.inputs['Metallic'].default_value = metallic
        p.inputs['Roughness'].default_value = .32 if metallic else .55
        if name in ('Porcelain','Grooves','Record'):
            p.inputs['Roughness'].default_value = .22
            p.inputs['Coat Weight'].default_value = .27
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
    trim = mat('Oak trim', (.32,.12,.05), texture=Path(__file__).resolve().with_name('wood_table_001_diff_2k.jpg'))
    dark = mat('Shadow', (.048,.018,.016))
    gold = mat('Brass', (.83,.46,.13), .72)
    bone = mat('Porcelain', (.94,.84,.65))
    red = mat('Scarlet', (.54,.028,.032))
    green = mat('Sea green', (.022,.19,.16))
    ink = mat('Ink', (.018,.023,.049))
    glow = mat('Filament', (1,.34,.056), 0, 3.2)
    portrait = mat('Snapshot', (1,1,1), texture='sui-avatar.webp')
    paper = mat('Vellum',(.77,.58,.37))
    wine = mat('Burgundy',(.212,.021,.036))
    leather = mat('Saddle',(.28,.098,.038))
    grooves = mat('Grooves',(.043,.04,.056),.36)
    record = mat('Record',(.008,.008,.014),.19)
    print_stock = mat('Print', (1,1,1), texture=Path(__file__).with_suffix('.jpg').resolve())
    colors = [red,ink,green,paper,leather,dark,ink,wine]

    def face(points, col, uv=None):
        faces.append(tuple(points))
        indices.append(col)
        uvs.extend(uv or [(0,0)]*len(points))

    def box(x,y,z,w,d,h,col):
        a = len(verts)
        if min(w,d,h) >= .018 and col != portrait:
            rounded.update(range(a,a+8))
        verts.extend((x+i*w*.5,y+j*d*.5,z+k*h*.5)
                     for k in (-1,1) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1)))
        for q in ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
            face((a+i for i in q), col, ((0,0),(1,0),(1,1),(0,1)))

    def print_front(x,y,z,w,h,left,top,width,height):
        a = len(verts)
        coords = []
        for u,v in ((0,0),(1,0),(1,1),(0,1)):
            verts.append((x+(u-.5)*w,y,z+(v-.5)*h))
            coords.append(((left+u*width)/1024, 1-(top+(1-v)*height)/1024))
        face(range(a,a+4),print_stock,coords)

    def serial(x,y,z,w,h,num):
        print_front(x,y,z,w,h,642+(num%8)*48,3+(num//8%4)*160,44,154)

    def oval(x,y,z,w,d,h,col,n=16):
        start = len(verts)
        begin = len(faces)
        lat = 12 if n>=20 else 7
        for i in range(1,lat):
            t = -pi*.5 + i*pi/lat
            for j in range(n):
                u = j*2*pi/n
                verts.append((x+w*cos(t)*cos(u), y+d*cos(t)*sin(u), z+h*sin(t)))
        top = len(verts)
        verts.extend([(x,y,z+h),(x,y,z-h)])
        for j in range(n):
            a, b = start+j, start+(j+1)%n
            face([b,a,top+1], col)
            for i in range(lat-2):
                face([a,b,b+n,a+n], col)
                a,b = a+n,b+n
            face([a,b,top], col)

        smooth.update(range(begin,len(faces)))

    def disc(x,y,z,r,col):
        a = len(verts)
        verts.extend((x+r*cos(i*pi/24),y,z+r*sin(i*pi/24)) for i in range(48))
        face(range(a,a+48),col)

    def ring(x,y,z,r,width,col):
        a = len(verts)
        n = 64
        for i in range(n):
            t = 2*pi*i/n
            verts.extend((x+k*cos(t),y,z+k*sin(t)) for k in (r,r-width))
        for i in range(n):
            l, r = a+2*i, a+2*((i+1)%n)
            face((l,r,r+1,l+1),col)

    def star(x,y,z,w,h,col):
        # Four-pointed brass inlay on a cloth spine.
        a = len(verts)
        for i in range(8):
            t = i*pi/4
            size = .34 if i%2 else 1.
            verts.append((x+w*cos(t)*size,y,z+h*sin(t)*size))
        face(range(a,a+8),col)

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
        serial_id = 0
        while x+.05 < hi:
            begin = len(verts)
            serial_id += 1
            w = rng.uniform(.023,.044) if albums else rng.uniform(.042,.083)
            h = rng.uniform(.33,.36) if albums else rng.uniform(.218,.413)
            w = min(w, hi-x)
            y = rng.uniform(1.58,1.64)
            if serial_id in (4,13,19):
                y -= .033
            c = rng.choice(colors)
            x += w/2
            # Shallow convex cloth binding with thin foil bands. The same
            # profile controls the book block and the gilt to prevent gaps.
            depth = min(.012,w*.19)
            def spine(bottom,top,col,offset=0.):
                a = len(verts)
                for j in range(7):
                    t = j/3.-1.
                    for k in (bottom,top):
                        verts.append((x+t*w/2,y-depth*(1.-t*t)-offset,z+k))
                for j in range(6):
                    k = a+j*2
                    face((k,k+2,k+3,k+1),col)
                    smooth.add(len(faces)-1)
                if not offset:
                    face(range(a+12,a-1,-2),col)
                    face(range(a+1,a+14,2),col)
            spine(0,h,c)
            # Hard covers proud of the page block.
            if not albums:
                for sign in (-1,1):
                    box(x+sign*(w/2-.002),y+.148,z+h/2,.004,.296,h,c)
                box(x,y+.145,z+h/2,w-.008,.29,h-.009,paper)
                stamped = serial_id % 3 == 0
                for f in ((.27,.67) if stamped else (.27,)):
                    spine(h*f-.014,h*f+.014,c,.001)
                    spine(h*f-.012,h*f-.010,gold,.0016)
                    spine(h*f+.010,h*f+.012,gold,.0016)
                contrast=gold if c!=paper else wine
                if stamped:
                    star(x,y-depth-.002,z+h*.47,w*.21,h*.093,contrast)
                    for f in (.34,.6):
                        star(x,y-depth-.002,z+h*f,.004,.006,contrast)
                else:
                    serial(x,y-depth-.001,z+h*.62,w*.67,min(.116,h*.45),int(z*11)+serial_id)
                for off in (.014,.021,h-.02,h-.014):
                    spine(off,off+.002,gold,.0008)
            else:
                box(x,y+.148,z+h/2,w,.296,h,c)
                spine(.022,.028,gold,.0008)
                spine(h-.024,h-.022,gold,.0008)
                serial(x,y-depth-.001,z+h*.74,w*.88,.091,serial_id-1)
            # Lean the outboard book into the free space, pivoting on its foot.
            if serial_id == 1 and z == 1.168:
                angle = .19
                for i in range(begin,len(verts)):
                    a,b,d = verts[i]
                    dx,dz = a-x+w/2,d-z
                    verts[i]=(x-w/2+dx*cos(angle)-dz*sin(angle),b,z+dx*sin(angle)+dz*cos(angle))
            x += w/2+.005
    books(1.29,2.31,.668,True)
    books(2.76,2.98,.668)
    books(2.27,2.98,1.168)
    books(1.30,1.65,1.688)
    books(1.29,2.14,2.208)
    # Red and gold label on a lacquer disc displayed in a square jacket.
    box(2.68,1.71,1.877,.372,.065,.378,ink)
    print_front(2.68,1.676,1.877,.369,.375,2,2,635,635)
    for x,z in ((2.53,.668),):
        box(x,1.71,z+.189,.372,.065,.378,trim)
        box(x,1.673,z+.189,.345,.01,.351,bone)
        for i,(r,c) in enumerate(((.162,record),(.054,wine),(.009,gold),(.005,ink))):
            disc(x,1.663-i*.003,z+.189,r,c)
        for radius in (.159,.154,.151,.131,.128,.11,.108,.09,.088,.071,.06):
            ring(x,1.662,z+.189,radius,.0017,grooves)
        ring(x,1.659,z+.189,.049,.0019,gold)
        star(x,1.658,z+.219,.006,.012,gold)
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
            box(x+i*.013,1.627,z+.024+i*.048,.484-i*.043,.011,.034,paper)
            print_front(x+i*.013,1.620,z+.024+i*.048,.484-i*.043,.034,4,648+i*113,1016,92)
        z+=.144
        if z>2:
            # Metal archive case with reinforced corners and a recessed pull.
            box(x,1.77,z+.103,.40,.294,.206,green)
            box(x,1.77,z+.190,.414,.307,.035,ink)
            box(x,1.618,z+.099,.166,.018,.076,gold)
            box(x,1.608,z+.099,.148,.007,.06,ink)
            box(x,1.597,z+.099,.106,.018,.012,gold)
            for sign in (-1,1):
                box(x+sign*.18,1.619,z+.024,.035,.018,.04,gold)
            continue
        # Tiny porcelain white finch with a red scarf.
        oval(x,1.75,z+.09,.133,.103,.098,bone,28)
        oval(x-.043,1.719,z+.174,.094,.09,.094,bone,28)
        oval(x-.038,1.718,z+.13,.098,.096,.018,red,24)
        oval(x+.092,1.664,z+.085,.064,.026,.051,ink,24)
        oval(x+.031,1.652,z+.119,.019,.015,.018,red)
        oval(x+.04,1.648,z+.09,.013,.011,.04,wine)
        oval(x+.059,1.645,z+.103,.012,.011,.025,red)
        for i in (-1,1):
            oval(x-.043+i*.043,1.638,z+.185,.011,.009,.014,ink,10)
            oval(x-.046+i*.043,1.63,z+.19,.003,.002,.003,bone,8)
        oval(x-.043,1.626,z+.157,.021,.017,.013,gold,10)

    data = bpy.data.meshes.new('Library')
    data.from_pydata(verts,[],faces)
    for m in mats:
        data.materials.append(m)
    layer = data.uv_layers.new(name='UVMap')
    for f,idx in zip(data.polygons,indices):
        f.material_index=idx
        f.use_smooth=f.index in smooth
    layer.data.foreach_set('uv',[v for uv in uvs for v in uv])
    data.update()
    # Restrict roundovers to the casework and chunky covers, keeping the
    # photograph, foil and emissive strips intact.
    bm = bmesh.new()
    bm.from_mesh(data)
    edges = [edge for edge in bm.edges if all(v.index in rounded for v in edge.verts)]
    bmesh.ops.bevel(bm,geom=edges,offset=.0035,segments=3,profile=.5,affect='EDGES')
    bm.to_mesh(data)
    bm.free()
    data.update()
    ob=bpy.data.objects.new('Library',data)
    bpy.context.collection.objects.link(ob)
    return ob
