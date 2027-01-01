"""Small botanical studies for the listening room. Coordinates are local, in metres."""
from math import sin, cos, pi
from random import Random

import bpy
from mathutils import Vector as V


def build():
    rng = Random(904)
    detail = Random(417)
    vertices, faces, colors, materials = [], [], [], {}
    tones = []
    up = V((0, 0, 1))

    def pigment(key, rgb, shine=.55):
        m = bpy.data.materials.new('Botanical.' + key)
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        col = tuple((c / 255)**2.2 for c in bytes.fromhex(rgb)) + (1,)
        b.inputs['Base Color'].default_value = m.diffuse_color = col
        b.inputs['Roughness'].default_value = shine
        if key == 'brass':
            b.inputs['Metallic'].default_value = .54
        if key in ('pine','jade','leaf','lime','umber'):
            tree = m.node_tree
            veins = tree.nodes.new('ShaderNodeVertexColor')
            veins.layer_name = 'Veins'
            veins.location = (-700, 240)
            multiply = tree.nodes.new('ShaderNodeMixRGB')
            multiply.location = (-485, 260)
            multiply.blend_type = 'MULTIPLY'
            multiply.inputs[0].default_value = 1
            multiply.inputs[1].default_value = col
            tree.links.new(veins.outputs[0], multiply.inputs[2])
            tree.links.new(multiply.outputs[0], b.inputs['Base Color'])
        m.use_backface_culling = False
        materials[key] = m

    for name, color in [('pine','17514F'), ('jade','338679'), ('leaf','73A969'),
                        ('lime','B5CE6D'), ('umber','54342A'), ('blush','FA91AA'),
                        ('shell','FFCED7'), ('milk','FFF1E6'), ('sun','FFBC43')]:
        pigment(name,color)
    pigment('glaze','397C8D',.24)
    pigment('clay','FFDEA2',.36)
    pigment('brass','E5A34E',.25)

    def save(name, origin):
        me = bpy.data.meshes.new(name)
        me.from_pydata(vertices, [], faces)
        tint = me.color_attributes.new(name='Veins', type='FLOAT_COLOR', domain='POINT')
        for pt, rgb in zip(tint.data,tones):
            pt.color=(*rgb,1)
        tones.clear()
        chosen = list(dict.fromkeys(colors))
        for key in chosen:
            me.materials.append(materials[key])
        for f, key in zip(me.polygons, colors):
            f.material_index = chosen.index(key)
            f.use_smooth = True
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = origin
        vertices.clear()
        faces.clear()
        colors.clear()
        return ob

    def patch(rows, key, wrap=False):
        width = len(rows[0])
        for i, row in enumerate(rows):
            offset = len(vertices)
            vertices.extend(row)
            tones.extend([(1,1,1)]*width)
            if i:
                for j in range(width if wrap else width-1):
                    a = offset + j
                    b = offset + (j+1) % width
                    faces.append((a-width, b-width, b, a))
                    colors.append(key if isinstance(key,str) else key[j])

    def radial(a):
        return V((cos(a),sin(a),0))

    def pot(key, profile, count=32):
        patch([[up*z + radial(2*pi*k/count)*r for k in range(count)]
               for z,r in profile],key,True)

    def twig(points, start, end, color='umber', count=5):
        tangent=(points[-1]-points[0]).normalized()
        a=tangent.orthogonal().normalized()
        b=tangent.cross(a)
        patch([[pt+(a*cos(2*pi*j/count)+b*sin(2*pi*j/count)) *
                (start+(end-start)*i/(len(points)-1)) for j in range(count)]
               for i,pt in enumerate(points)],color,True)

    def leaf(o, delta, width, arc, normal, shade, small=False):
        # Transport a twisting blade along a curved midrib. The side veins
        # follow the same surface, including the curled, scalloped margin.
        normal = normal.normalized()
        twist = detail.uniform(-.54,.54)
        bend = detail.uniform(-.16,.16)
        phase = detail.uniform(-pi,pi)
        across = normal.cross(delta).normalized()
        def sample(t,f):
            wave = sin(pi*t)
            drift = up*arc+across*(width*bend)
            center = o+delta*t+drift*wave
            tangent = (delta+drift*(pi*cos(pi*t))).normalized()
            side = (across-tangent*across.dot(tangent)).normalized()
            n = tangent.cross(side)
            roll = twist*(t-.24)+.13*sin(6*t+phase)
            x = side*cos(roll)+n*sin(roll)
            z = tangent.cross(x)
            radius = width*max(.009,wave)**(.56 if small else .73)*(1.32-.73*t)
            dist = abs(f)
            ripple = sin(20*t+f*2+phase)
            h = -.16*dist-.29*f*f+.08*dist**3*ripple+.05*f
            return center+radius*(x*f*(1+.044*ripple)+z*h),z
        rows, ribs = [], []
        blade=[]
        steps=9 if small else 22
        spans = [-1,-.57,-.04,.04,.57,1] if small else [-1,-.91,-.73,-.41,-.15,-.018,.018,.15,.41,.73,.91,1]
        for i in range(steps+1):
            t=i/steps
            row=[]
            for f in reversed(spans):
                row.append(sample(t,f)[0])
                rib = abs(f)<.05
                lateral = (.5+.5*cos(35*t-6*abs(f)))**4
                tint=(.39+.49*t+.09*f+.18*lateral)*(1-.31*abs(f)**4)
                blade.append((tint+.38*rib,tint+.26*rib,tint*.89+.05*rib))
            rows.append(row)
            ribs.append(sample(t,0)[0])
        # One pigment per blade; a broad tonal roll replaces the abrupt
        # colour split that made the centre look like folded paper.
        key = detail.choice(shade)
        patch(rows,key)
        tones[-len(blade):]=blade
        if not small:
            twig(ribs[:-1],.0034,.00045,'leaf',4)
            for sign in (-1,1):
                for j in range(5):
                    root = .095+j*.15+detail.uniform(-.023,.023)
                    vein = []
                    for k in range(7):
                        s = k/6
                        t = root+.175*s+.042*s*s
                        _,n = sample(t,sign*s*.87)
                        dt = .0038*(1-.85*s)
                        vein.append([sample(t+u*dt,sign*s*.87)[0]+n*.00085 for u in (-sign,sign)])
                    patch(vein,key)
                    tones[-14:]=[(1,.95,.71)]*14

    def soil():
        # Shallow mound, granular peat and scattered pale perlite chips.
        def level(r):
            return .358+.016*(1-(r/.21)**2)
        rings, tone = [], []
        for i in range(12):
            r = .205*(1-i/11)+.0003
            row = []
            for j in range(36):
                row.append(radial(2*pi*j/36)*r+up*(level(r)+detail.uniform(-.004,.004)))
                warm = detail.uniform(.28,.9)
                tone.append((warm,warm*.91,warm*.82))
            rings.append(row)
        patch(rings,'umber',True)
        tones[-len(tone):]=tone
        for i in range(105):
            r = .19*detail.random()**.5
            center = radial(detail.uniform(0,2*pi))*r+up*level(r)
            size = detail.uniform(.003,.012)
            edge = [(radial(j*2*pi/5)*detail.uniform(.73,1.21)) for j in range(5)]
            rings = [[center+size*(f*v+up*h) for v in edge] for f,h in
                     ((.65,-.5),(1,.19),(.39,.78),(.015,.81))]
            patch(rings,'clay' if i%9==0 else 'umber',True)
            value = detail.uniform(.21,.85)
            tones[-20:] = [(value,value*.9,value*.75)]*20

    # Tall bird-of-paradise leaves, nested turquoise slip bands.
    pot('clay',[(0,.001),(0,.16),(.035,.186),(.36,.221),(.39,.217),(.39,.203),(.32,.196)])
    pot('glaze',[(.044,.19),(.075,.194),(.084,.193)])
    pot('brass',[(.333,.219),(.343,.221)])
    soil()
    for i in range(19):
        a = i*2.4
        d = radial(a)
        s = radial(a+pi/2)
        tier = i/18
        length = (.36-.18*tier) * rng.uniform(.85,1.08)
        h = .53+.665*tier+rng.uniform(-.055,.055)
        base = d*rng.uniform(.03,.094)+up*.35
        node = d*(.22-.14*tier)+up*h
        twig([base,(base+node)*.5-d*.05,node],.01,.007,'pine')
        normal=(d*.7+s*rng.uniform(-.46,.46)-up*.4).normalized()
        shade = [('pine','jade'),('jade','leaf'),('pine','jade'),('leaf','lime')][i%4]
        leaf(node,d*length+up*(.15+.44*tier),rng.uniform(.093,.149),
             .133-.06*tier,normal,shade)
    large = save('Botanical Floor',(-2.58,.12,0))

    # The small bud vase and five-petalled cherry sprays.
    pot('glaze',[(0,.001),(0,.064),(.02,.083),(.096,.098),(.136,.088),
                 (.167,.056),(.196,.037),(.257,.034),(.262,.027),(.218,.027)])
    pot('brass',[(.241,.035),(.252,.036)])
    pot('clay',[(.055,.092),(.059,.093)])
    pot('clay',[(.069,.095),(.073,.096)])

    def blossom(o, r):
        n = V((rng.uniform(-.96,.85),rng.uniform(-1,.3),rng.uniform(-.35,1))).normalized()
        a=n.orthogonal().normalized()
        b=n.cross(a)
        for i in range(5):
            w=2*pi*i/5
            d=(a*cos(w)+b*sin(w))*r
            s=n.cross(d)
            key=rng.choice(['shell','shell','milk'])
            patch([[o+d*k+s*width*j+n*r*(h+.18*abs(j)) for j in (-1,0,1)]
                  for k,width,h in [(0,.07,0),(.45,.31,.08),(.83,.435,.24),(1,.19,.37)]],
                  [key,'blush' if i%3==0 else key])
        twig([o,o+n*r*.36,o+n*r*.42],r*.26,r*.018,'sun')

    for i in range(6):
        d=radial(i*2.4)
        top=.51+.039*i
        start=V((0,0,.21))
        bend=d*.081+up*.398
        tip=d*(.258-.036*i)+up*top
        twig([start,d*.015+up*.266,bend,tip],.005,.002)
        for k in range(4):
            node=bend.lerp(tip,k/4)
            branch=radial(i*2.4+(-1)**k*1.07)
            end=node+branch*.064+up*.04
            twig([node,end],.0024,.0014)
            blossom(end,rng.uniform(.025,.041))
            if k%2:
                leaf(node,branch*.062+up*.005,.014,.018,up,['leaf','lime'],True)
                blossom(end-branch*.031+up*.017,.024)
        blossom(tip,.032)
    vase = save('Botanical Sakura',(.57,1.23,.86))

    # String of hearts, arranged to leave a gap for the window.
    for i in range(7):
        start=V(((i-3)*.066,0,0))
        points=[]
        a=i*1.44
        height=[.45,.68,.48,.7,.59,.32,.53][i]
        for k in range(13):
            t=k/12
            o=start+V((.052*sin(t*6+a),-.066-.055*cos(a+t*3),-t*height))
            points.append(o)
            v=radial(-1.12+(-1)**k*1.35+a*.16)*rng.uniform(.04,.075)-up*.05
            leaf(o,v,.04,.024,V((.2,-1,.3)),rng.choice([
                ('jade','pine'),('leaf','jade'),('lime','leaf')]),True)
        twig(points,.004,.001,'jade',4)
    ivy = save('Botanical Ivy',(1.52,1.5,2.73))
    return large,vase,ivy
