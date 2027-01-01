"""Twin-link counterbalanced task light. All dimensions in Blender metres."""
from math import sin, cos, tau, pi
import bpy
from mathutils import Vector as V


def build(glow):
    vertices, faces, attrs, palette = [], [], [], []
    X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))

    def finish(name, color, metallic, roughness):
        m = bpy.data.materials.new('Task.'+name)
        m.use_nodes = True
        bs = m.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (*color, 1)
        bs.inputs['Metallic'].default_value = metallic
        bs.inputs['Roughness'].default_value = roughness
        palette.append(m)
        return len(palette)-1

    bone = finish('Enamel', (.84, .77, .62), .18, .27)
    coal = finish('Graphite', (.027, .032, .042), .54, .33)
    orange = finish('Vermilion', (.93, .135, .014), .23, .31)
    steel = finish('Aluminium', (.49, .53, .56), .8, .28)
    black = finish('Gasket', (.008, .011, .015), 0, .68)

    def mesh(name, materials):
        data = bpy.data.meshes.new(name)
        data.from_pydata(vertices, [], faces)
        for m in materials:
            data.materials.append(m)
        for p, (shade, smooth) in zip(data.polygons, attrs):
            p.material_index, p.use_smooth = shade, smooth
        data.update()
        ob = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(ob)
        vertices.clear()
        faces.clear()
        attrs.clear()
        return ob

    def skin(rows, shade, cap=True, smooth=True):
        n, base = len(rows[0]), len(vertices)
        for i,row in enumerate(rows):
            start = len(vertices)
            vertices.extend(row)
            if i:
                for j in range(n):
                    a, b = start+j, start+(j+1)%n
                    faces.append((a-n,b-n,b,a))
                    attrs.append((shade, smooth))
        if cap:
            faces.extend((tuple(range(base+n-1,base-1,-1)),tuple(range(start,start+n))))
            attrs.extend([(shade,False)]*2)

    def basis(axis):
        u = axis.cross(Y if abs(axis.y)<.92 else Z).normalized()
        return u, axis.cross(u)

    def lathe(p, direction, profile, shade, n=32, cap=True):
        axis = direction.normalized()
        u,v = basis(axis)
        rays = [u*cos(tau*i/n)+v*sin(tau*i/n) for i in range(n)]
        skin([[p+axis*d+r*ray for ray in rays] for d,r in profile],shade,cap)

    def pin(p, axis, a, b, radius, shade, n=20):
        lathe(p,axis,[(a,radius),(b,radius)],shade,n)

    def cable(points, r, shade, n=6):
        rows=[]
        for i,p in enumerate(points):
            axis=(points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
            if not i:
                u,v = basis(axis)
            else:
                v=axis.cross(u).normalized()
                u=v.cross(axis)
            rows.append([p+r*(u*cos(tau*k/n)+v*sin(tau*k/n)) for k in range(n)])
        skin(rows,shade)

    def curve(a,b,c,d,r,shade):
        cable([a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
               for t in (i/20 for i in range(21))], r, shade)

    # Low spun plinth, recessed rocker, non-slip foot and rotary swivel.
    p = V((.95,.91,.86))
    pin(p,Z,0,.013,.134,black,48)
    lathe(p,Z,[(.01,.138),(.013,.145),(.021,.145),(.025,.144),(.026,.14)],coal,56)
    lathe(p,Z,[(.025,.138),(.03,.141),(.036,.139),(.049,.119),(.052,.108)],bone,56)
    pin(p,Z,.022,.025,.1445,orange,56)
    switch=p-.081*Y-.025*X
    pin(switch,Z,.051,.057,.026,coal,24)
    lathe(switch,Z,[(.057,.022),(.064,.022),(.067,.019)],orange,24)
    pin(switch,Z,.067,.068,.004,bone,12)
    q=p+.027*Y
    lathe(q,Z,[(.051,.063),(.062,.063),(.067,.058),(.07,.045),(.105,.038),(.11,.032)],coal)
    pin(q,Z,.082,.089,.044,steel)
    pin(q,Z,.102,.146,.025,bone)
    a, b, c = q+.145*Z, V((1.173,.977,1.435)), V((.886,.867,1.656))

    # Octagonal-section rails, with stepped ferrules and a tension spring.
    def bar(a,b,w,h,m):
        d=(b-a).normalized()
        u,v=basis(d)
        coords=[(1,.72),(.72,1),(-.72,1),(-1,.72),(-1,-.72),(-.72,-1),(.72,-1),(1,-.72)]
        skin([[p+u*x*w+v*y*h for x,y in coords] for p in (a,b)],m,smooth=False)

    for i,(lo,hi) in enumerate(((a,b),(b,c))):
        d=(hi-lo).normalized()
        u,v=basis(d)
        for offset,color in ((.018,bone),(-.018,coal)):
            start,end=lo+offset*u,hi+offset*u
            bar(start,end,.009,.015,color)
            bar(start+d*.04,start+d*.066,.011,.017,orange if offset>0 else steel)
            bar(end-d*.07,end-d*.032,.011,.017,coal)
        # Exposed return spring and solid pins anchoring its two hooks.
        if not i:
            origin=lo+d*.086-u*.046
            for t in (0,.166):
                pin(origin+d*t,u,-.004,.036,.006,coal,12)
            cable([origin+d*.166*t+.01*(u*cos(32*pi*t)+v*sin(32*pi*t))
                   for t in (j/176 for j in range(177))],.0024,steel,5)

    for center in (a,b,c):
        lathe(center,Y,[(-.037,.031),(-.032,.038),(.032,.038),(.037,.031)],coal)
        pin(center,Y,-.039,-.036,.028,bone)
        pin(center,Y,-.042,-.039,.021,orange)
        pin(center,Y,-.047,-.042,.012,steel,6)
        pin(center,Y,-.048,-.047,.006,black,6)

    # Cable has free loops at the joints rather than rigid straight runs.
    tail=c+.016*X+.028*Y
    curve(q+.068*Z,b+.162*X,b-.06*Z,b+.032*Y,.0045,black)
    curve(b+.032*Y,b+.129*Z,c+.087*Z,tail,.0045,black)
    edge=p+.744*Y+.005*Z
    curve(p+.122*Y+.018*Z,p+.28*Y+.005*Z,p+.48*Y+.005*Z-.12*X,edge,.005,black)
    curve(edge,edge+.05*Y+.02*X,edge+.015*Y-.14*Z,edge+.035*Y-.27*Z,.005,black)

    # Two spun shells sandwich a rolled graphite rim and opal diffuser.
    head=V((.79,.78,1.54))
    axis=V((-.57,-.51,-.64)).normalized()
    bar(c,head-.104*axis,.022,.022,steel)
    lathe(head,axis,[(-.163,.048),(-.157,.053),(-.105,.053),(-.10,.066)],coal,40)
    pin(head,axis,-.137,-.125,.054,orange,40)
    pin(head,axis,-.115,-.102,.061,black,40)
    lathe(head,axis,[(-.102,.061),(-.098,.077),(-.09,.084),(-.068,.087),(-.05,.097),
                     (.053,.158),(.073,.167),(.086,.167),(.088,.164),(.088,.156)],bone,64,False)
    pin(head,axis,-.065,-.059,.091,coal,48)
    lathe(head,axis,[(.08,.168),(.084,.17),(.09,.17),(.094,.166),(.094,.159),
                     (.09,.155),(.076,.153)],coal,64,False)
    pin(head,axis,.077,.08,.168,orange,64)
    lathe(head,axis,[(.077,.154),(.082,.156),(.087,.151)],bone,64,False)
    body=mesh('StudioLamp',palette)
    lathe(head,axis,[(.083,.152),(.088,.148),(.092,.11),(.094,.07),(.095,.016)],0,64)
    return body,mesh('Shade',[glow])
