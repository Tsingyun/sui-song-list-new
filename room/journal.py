"""Open folio. Dimensioned in metres, baked as a single mesh."""
from math import cos, sin, exp, pi
from pathlib import Path
import bpy
from mathutils import Vector


def build():
    verts, faces, slots, uv, materials = [], [], [], [], []

    def surface(name, color, rough=.6, metal=0):
        mat = bpy.data.materials.new('Journal_' + name)
        mat.use_nodes = True
        tree = mat.node_tree
        bsdf = tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        if name == 'Score':
            tex = tree.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(str(Path(__file__).with_suffix('.jpg')), check_existing=True)
            tree.links.new(tex.outputs['Color'], bsdf.inputs["Base Color"])
        materials.append(mat)
        return len(materials)-1

    score = surface('Score', (.8,.7,.5))
    hide = surface('Leather', (.022,.073,.082), .45)
    paper = surface('Paper', (.75,.61,.42))
    seam = surface('Edges', (.46,.302,.18))
    brass = surface('Brass', (.92,.51,.18), .23, .78)
    resin = surface('Lacquer', (.009,.026,.044), .17, .25)
    ribbon = surface('Silk', (.92,.13,.019), .4)

    pool = {}
    def face(points, mat, coords=None):
        indices = []
        for point in points:
            key = tuple(point)
            if key not in pool:
                pool[key] = len(verts)
                verts.append(key)
            indices.append(pool[key])
        faces.append(indices)
        slots.append(mat)
        uv.extend(coords or [(0.,0.)]*len(points))

    def join(a,b,mat):
        for i in range(len(a)):
            face([a[i-1],a[i],b[i],b[i-1]],mat)

    # Rolled leather rim.
    def rim(z,r):
        return [(sx*.267+r*cos(t),sy*.167+r*sin(t),z)
                for k,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
                for t in [(k+j/6)*pi/2 for j in range(7)]]
    rings = [rim(z,r) for z,r in ((.0006,.010),(.002,.013),(.006,.013),(.008,.010))]
    face(rings[0][::-1],hide)
    for a,b in zip(rings,rings[1:]):
        join(a,b,hide)
    face(rings[-1],hide)

    def page(u,v,h=1):
        x = abs(u)
        z = .024 + .009*sin(pi*x) - .011*exp(-x*20) + .0018*cos(4*x+3*v)*x
        return (.268*u,.169*v,.008+h*(z-.008))

    us = sorted({i/16 for i in range(-16,17)} | {-.025,.025,-.01,.01})
    vs = [i/4 for i in range(-4,5)]
    for a,b in zip(us,us[1:]):
        for c,d in zip(vs,vs[1:]):
            q = [(a,c),(b,c),(b,d),(a,d)]
            face([page(u,v) for u,v in q],score,[((u+1)/2,(v+1)/2) for u,v in q])
    border = [(x,-1) for x in us[:-1]]+[(1,y) for y in vs[:-1]]+[(x,1) for x in us[:0:-1]]+[(-1,y) for y in vs[:0:-1]]
    outline = lambda h:[page(u,v,h) for u,v in border]
    heights = [0,.24,.28,.56,.6,.88,.92,1]
    for i,(a,b) in enumerate(zip(heights,heights[1:])):
        join(outline(a),outline(b),seam if i%2 else paper)

    # Silk marker drops over the fore-edge.
    spans = [(-.13,.015),(-.168,.015),(-.174,.013),(-.183,.005),(-.191,.002),(-.226,.002)]
    for (y,z),(t,w) in zip(spans,spans[1:]):
        face([(.18*k+d,k,h) for k,h,d in [(t,w,-.008),(t,w,.008),(y,z,.008),(y,z,-.008)]],ribbon)

    def lathe(start,end,profile,n=16):
        p = Vector(start)
        axis = (Vector(end)-p).normalized()
        side = Vector((0,0,1)).cross(axis).normalized()
        up = axis.cross(side)
        prev = None
        for t,r,m in profile:
            ring = [p+axis*t+r*(cos(i*2*pi/n)*side+sin(i*2*pi/n)*up) for i in range(n)]
            if prev is None:
                face(ring[::-1],m)
            else:
                join(prev,ring,m)
            prev = ring
        face(prev,m)

    def wire(a,b,r):
        lathe(a,b,[(0,r,brass),((Vector(a)-Vector(b)).length,r,brass)],8)

    # Bent brass paperclip across the head of the left page.
    clip = [(-.206,.126,.0318),(-.21,.174,.031),(-.208,.178,.028),(-.201,.179,.025),
            (-.197,.175,.024),(-.193,.116,.025),(-.195,.112,.029),(-.2,.114,.032),(-.204,.16,.032)]
    for a,b in zip(clip,clip[1:]):
        wire(a,b,.00115)

    lathe((.086,-.142,.043),(.247,.041,.033),
          [(t*.001,r*.001,m) for t,r,m in [
            (0,.6,brass),(9,3,brass),(16,4.1,brass),(17,6.4,brass),(20,6.4,brass),
            (26,5.8,resin),(44,7.3,resin),(46,7.3,brass),(48,7.6,resin),
            (107,7.7,resin),(108,8.3,brass),(112,8.3,brass),(114,8.1,resin),
            (115,8.2,brass),(151,8,resin),(154,7.6,brass),(157,6,resin),(158,4,resin)]],24)
    wire((.186,-.029,.043),(.181,-.035,.049),.0016)
    wire((.181,-.035,.049),(.158,-.061,.050),.0016)
    mesh = bpy.data.meshes.new('StudioJournal')
    mesh.from_pydata(verts,[],faces)
    for mat in materials:
        mesh.materials.append(mat)
    for poly,idx in zip(mesh.polygons,slots):
        poly.material_index = idx
    layout = mesh.uv_layers.new(name='UVMap')
    for item,coord in zip(layout.data,uv):
        item.uv = coord
    mesh.update()
    obj = bpy.data.objects.new('StudioJournal',mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (.055,.73,.86)
    obj.rotation_euler.z = -.042
    return obj
