"""Coastal recording station. Executed in studio.py, in metres."""
enamel=mat('Enamel',(.58,.635,.63),.19)
gun=mat('Anodised',(.072,.109,.16),.48)
seal=mat('Gasket',(.011,.017,.021))
alloy=mat('Milled',(.375,.474,.53),.75)
orange=mat('Vermilion',(.86,.102,.023),.23)
strip=mat('Pilot',(.97,.41,.079),0,3.4)
ice=mat('Monitor',(.39,.86,1),0,2.8)
# Continuous bevelled section around the observation window, with stepped reveals.
rings=[(2.12,-.092,.27,gun),(1.84,-.092,.27,gun),(1.809,-.064,.26,enamel),
       (1.809,.048,.215,enamel),(1.834,.074,.20,alloy),(1.855,.074,.2,seal),
       (1.855,.105,.18,seal),(1.897,.135,.17,gun),(1.95,.135,.17,gun),
       (1.95,.149,.166,alloy),(1.959,.156,.16,seal),(2.102,.156,.16,seal),
       (2.12,-.092,.27,gun)]
verts=[];faces=[]
for i,(y,d,a,m) in enumerate(rings):
 w=1.95-d;h=1.16-d
 for x,z in [(-w+a,-h),(w-a,-h),(w,-h+a),(w,h-a),(w-a,h),(-w+a,h),(-w,h-a),(-w,-h+a)]:
  verts.append((x-.85,y,z+2))
 if i:
  for k in range(8):
   j=(i-1)*8+k;t=(i-1)*8+(k+1)%8
   faces.append((j,t,t+8,j+8))
port=surface('Observation',verts,faces,gun)
for i,(_,_,_,m) in enumerate(rings[1:]):
 port.data.materials.append(m)
 for f in list(port.data.polygons)[8*i:8*i+8]:
  f.material_index=i+1;f.use_smooth=False
props.append(port)
def bolt(x,y,z,r=.013):
 cyl((x,y,z),r,.009,alloy,(P,0,0),12)
 cyl((x,y-.005,z),r*.54,.003,seal,(P,0,0),6)
for sign in (-1,1):
 x=-.85+sign*1.97
 for z in (1.35,2.65):
  box((x,1.775,z),(.179,.112,.437),gun,.024)
  box((x,1.704,z),(.124,.055,.238),orange,.012)
  box((x,1.671,z),(.066,.022,.098),seal,.008)
  for dz in (-.166,.166):bolt(x,1.715,z+dz,.018)
 box((x,1.793,2),(.061,.05,.718),seal,.009)
 box((x,1.764,2),(.02,.01,.65),ice,.004)
 for z in (.83,3.17):
  for k in range(4):bolt(-.85+sign*(.24+k*.433),1.804,z)
# Downward facing sun shades and a pair of structural glass joints
for i in range(3):
 box((-.85,1.78,3.085-i*.066),(3.39,.192,.023),gun,.006,(.22,0,0))
for x in (-2.196,.48):
 box((x,2,2),(.052,.127,2.11),gun,.009)
 box((x,1.933,2),(.012,.01,2.05),alloy)
 for z in (1.075,2.92):
  box((x,1.93,z),(.09,.077,.161),gun,.007)
  bolt(x,1.889,z)
box((-.85,1.795,.893),(4.09,.283,.069),gun,.016)
box((-.85,1.65,.893),(3.9,.012,.014),alloy)
# Acoustic fins and screen printed station number on an isolated baffle
for side in (-1,1):
 x=side*3.11
 box((x,.16,1.66),(.079,3.7,3.29),gun,.012)
 for i in range(32):
  box((side*3.046,1.92-.114*i,1.7),(.081,.049,3.2),walnut,.006)
 for z in (.11,1.18,3.24):
  box((side*3.017,.16,z),(.146,3.72,.092),gun,.009)
box((-2.981,.765,2.235),(.109,.915,1.18),seal,.022)
box((-2.915,.765,2.235),(.031,.862,1.122),alloy,.011)
print_mat=mat('Edition',(.9,.9,.9),tex=root/'station.jpg')
bpy.ops.mesh.primitive_plane_add(size=1)
panel=finish((-2.892,.765,2.235),print_mat,rot=(P,0,P))
panel.scale=(.821,1.095,1)
# Keep the artwork's render UV active when joining custom meshes without UVs.
props.remove(panel)
props.insert(0,panel)
box((-2.934,.765,2.866),(.227,.83,.053),gun,.009)
box((-2.844,.765,2.835),(.028,.755,.014),ice)
light('Number',(-2.744,.78,2.8),(-2.9,.78,2.2),4.6,(.54,.83,1),.59)
# Floating hardwood slab in a metal chassis
box((-.6,1.045,.756),(3.628,1.222,.045),gun,.014)
box((-.6,.432,.756),(3.48,.012,.008),alloy)
box((-.6,1.48,.55),(3.29,.12,.422),gun,.016)
for i in range(24):
 box((-1.936+i*.108,1.412,.585),(.064,.025,.176),seal,.004)
for z in (.092,.69):
 box((-2.21,1.05,z),(.194,1.027,.103),gun,.021)
for y in (.636,1.427):
 box((-2.21,y,.391),(.157,.17,.589),enamel,.02)
 box((-2.21,y,.034),(.141,.146,.068),seal,.009)
box((-2.21,.542,.393),(.042,.018,.405),gun,.004)
box((-2.21,.528,.54),(.024,.014,.085),orange)
for z in (.153,.62):bolt(-2.21,.543,z)
# Recessed handles, interlocking panels, separate rubber foot
box((.705,1,.073),(.749,.816,.14),seal,.018)
box((.705,1,.39),(.89,.97,.682),gun,.027)
for i in range(3):
 z=.188+.207*i
 box((.705,.514,z),(.805,.046,.201),seal,.009)
 box((.705,.484,z),(.784,.045,.189),enamel,.012)
 box((.705,.459,z+.035),(.53,.016,.063),gun,.007)
 box((.705,.441,z+.052),(.453,.031,.021),alloy,.006)
 box((.37,.458,z+.035),(.047,.009,.062),orange if i==2 else gun,.003)
 for k in range(3):box((.969+.027*k,.459,z-.056),(.011,.008,.018),seal)
for x in (.297,1.113):
 for z in (.092,.692):bolt(x,.511,z)
# Framed record storage. Keep the timber shelves, protect the high-wear edges.
for x in (1.248,3.032):
 box((x,1.504,1.4),(.067,.066,2.63),gun,.009)
 for z in (.14,.64,1.66,2.68):
  box((x,1.469,z),(.079,.029,.082),alloy,.008)
  bolt(x,1.45,z)
box((2.14,1.691,2.751),(1.867,.416,.073),gun,.019)
box((2.14,1.481,2.748),(1.7,.014,.011),alloy)
