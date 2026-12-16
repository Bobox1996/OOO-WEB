"""OOO-01 in decimetres. Run with Blender 4.5 LTS in background or its bpy wheel.
Design coordinates are glTF coordinates: X right, Y up, Z towards the viewer.
"""
import math as m
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODEL = ROOT / "public/console/models"
MODEL.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


def finish(name, hex_rgb, metal, rough, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgb = [(v / 255) ** 2.2 for v in bytes.fromhex(hex_rgb)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Alpha"].default_value = alpha
    mat.diffuse_color = (*rgb, alpha)
    mat.use_backface_culling = True
    return mat


silver = finish("Aluminium", "d4d5d7", .50, .32)
nickel = finish("Brushed", "bcbfc2", .85, .28)
chrome = finish("Chamfer", "dededf", .96, .19)
rubber = finish("Rubber", "131417", .08, .58)
seam = finish("Joint", "393c40", .45, .4)
dark = finish("Graphite", "343639", .24, .33)
glass = finish("Glass", "101114", .18, .16)
lcd = finish("Display", "09090a", 0, .5)
orange = finish("Signal", "ff521b", .06, .29)
ink = finish("Ink", "a4a6a5", .1, .42)
resin = finish("Resin", "399cff", .05, .20, .49)
edge = finish("Moulding", "368fff", .22, .24, .87)
board = finish("Board", "164377", .28, .46)
copper = finish("Copper", "ecb962", .76, .32)
trace = finish("Traces", "6e9fff", .45, .36)
paper = finish("Artwork", "fffdef", 0, .6)


def put(obj, parent, pos):
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    x, y, z = pos
    obj.location = (x, -z, y)
    return obj


def group(name, parent=None, pos=(0, 0, 0)):
    obj = put(bpy.data.objects.new(name, None), parent, pos)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = .13
    return obj


def profile(name, points, depth, bevel, mat, parent, pos, steps=3):
    n = len(points)
    verts = [(x, -z, y) for z in (-depth / 2, depth / 2) for x, y in points]
    faces = [list(reversed(range(n))), list(range(n, 2*n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j+n, i+n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    obj = put(bpy.data.objects.new(name, mesh), parent, pos)
    if bevel:
        mod = obj.modifiers.new("Machined radius", 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel, steps, 'ANGLE'
        mod.angle_limit = .56
        mod.use_clamp_overlap = False
        for p in mesh.polygons:
            p.use_smooth = True
        normals = obj.modifiers.new("Face weighting", 'WEIGHTED_NORMAL')
        normals.keep_sharp = True
        normals.weight = 75
    return obj


def rect(parent, name, mat, x, y, z, w, h, d, r=.01, b=.003, steps=3):
    points = []
    r = min(r, w*.499, h*.499)
    for i, (sx, sy) in enumerate([(1,1), (-1,1), (-1,-1), (1,-1)]):
        for a in range(9 if r else 1):
            angle = (i + a / 8) * m.pi / 2
            points.append((sx*(w/2-r) + r*m.cos(angle), sy*(h/2-r) + r*m.sin(angle)))
    return profile(name, points, d, b, mat, parent, (x,y,z), steps)


def disc(parent, name, mat, x, y, z, r, d, b=.003, n=48):
    obj = profile(name, [(r*m.cos(i*m.tau/n), r*m.sin(i*m.tau/n)) for i in range(n)],
                  d, b, mat, parent, (x,y,z), 4)
    return obj


def axle(parent, name, mat, x, y, z, r, d, b=.008):
    obj = disc(parent, name, mat, x, y, z, r, d, b)
    obj.rotation_euler.z = m.pi/2
    return obj


def screw(parent, x, y, z, s=1):
    bolt = group("Torx", parent, (x, y, z))
    bolt.scale = (s, s, s)
    disc(bolt, "Bore", seam, 0, 0, 0, .079, .008, .002, 24)
    disc(bolt, "Flange", chrome, 0, 0, .005, .068, .012, .005, 24)
    disc(bolt, "Socket", rubber, 0, 0, .012, .034, .004, 0, 6)


body = group("Console")
rect(body,"Bottom",nickel, 0,0,-.224, 7.58,6.68,.232,.34,.069,5)
rect(body,"Gasket",seam, 0,0,-.109, 7.555,6.655,.031,.33,.01)
# The middle frame is open beside the display. The board slides between the two skins.
for name, y, h, x, w in [
        ("Spine",0,6.64,-1.09,5.36), ("Lower", -1.145,4.35,2.50,2.54),
        ("Upper",3.06,.52,2.50,2.54)]:
    rect(body,name,nickel,x,y,.009,w,h,.218,.332 if name=="Spine" else .255,.015)
rect(body,"Slot bed",rubber,2.63,1.915,-.104,2.23,1.77,.011,.05,.005)
for y in [1.044,2.785]:
    rect(body,"Guide",rubber,2.71,y,.011,2.16,.03,.221,.01,.005)
rect(body,"Unibody",silver,0,0,.235,7.6,6.7,.223,.34,.068,6)
rect(body,"Polished rim",chrome,0,.97,.344,7.252,4.39,.036,.235,.014)
rect(body,"Screen seal",rubber,0,.97,.359,7.206,4.355,.04,.226,.013)
rect(body,"Cover glass",glass,0,.97,.376,7.175,4.327,.047,.212,.021,5)
rect(body,"LCD",lcd,0,.97,.4,6.90,4.045,.006,.11,.002)
for x in [-3.51,3.51]:
    for y in [-1.47,-3.064]:
        screw(body,x,y,.348)

# D-pad with four index arrows, pivot in the centre of the rocker.
def cross(parent, name, mat, x, y, z, d, r, t, b):
    path = [(t,r),(-t,r),(-t,t),(-r,t),(-r,-t),(-t,-t),
            (-t,-r),(t,-r),(t,-t),(r,-t),(r,t),(t,t)]
    return profile(name, path, d, b, mat, parent, (x,y,z), 5)


dx, dy = -2.35, -2.25
cross(body,"Rocker well",seam,dx,dy,.353,.066,.878,.319,.031)
cross(body,"Rocker gasket",rubber,dx,dy,.38,.063,.848,.299,.026)
pad = group("Rocker",body,(dx,dy,.39))
cross(pad,"D pad",dark,0,0,.08,.193,.787,.254,.061)
disc(pad,"Pivot rim",seam,0,0,.176,.159,.008)
disc(pad,"Pivot",dark,0,0,.18,.141,.009)
for i in range(4):
    a = i*m.pi/2
    marker = profile("Direction", [(-.076,-.04),(.076,-.04),(0,.052)], .005, 0,
                     ink, pad, (-.564*m.sin(a), .564*m.cos(a), .179))
    marker.rotation_euler.y = -a

for name, mat, x, y in [("KeyB",dark,1.643,-2.415),("KeyA",orange,2.759,-2.025)]:
    disc(body,"Recess",nickel,x,y,.348,.517,.024,.01,64)
    disc(body,"Collar",seam,x,y,.359,.489,.036,.013,64)
    disc(body,"Switch base",rubber,x,y,.386,.461,.071,.022,64)
    key = group(name,body,(x,y,.393))
    disc(key,"Key cap",mat,0,0,.071,.408,.20,.066,80)

for name,x in [("Team",-.471),("App",.471)]:
    rect(body,"Machined well",nickel,x,-2.455,.35,.795,.305,.02,.15,.009)
    rect(body,"Seal",seam,x,-2.455,.365,.747,.269,.044,.134,.014)
    key = group(name,body,(x,-2.455,.38))
    rect(key,"Function",silver,0,0,.037,.679,.209,.108,.102,.04,5)

# Laser drilled speaker holes and inset sound switch.
for i in range(8):
    for j in range(3):
        disc(body,"Vent",rubber,2.45+i*.086,-3.092+j*.077,.347,.024,.004,0,12)
rect(body,"Audio well",seam,-.002,-3.02,.349,.47,.145,.018,.071,.008)
rect(body,"Audio toggle",dark,-.002,-3.02,.369,.42,.106,.044,.052,.02)
# Rotating crank. Axis is local X, grip counter-rotates at the far end.
axle(body,"Boss",seam,3.81,-.60,0,.27,.14)
axle(body,"Bearing",chrome,3.904,-.60,0,.22,.148)
crank = group("Crank",body,(4.08,-.60,0))
arm = rect(crank,"Lever",nickel,0,-.652,0,.353,1.665,.211,.176,.038,5)
arm.rotation_euler.z = m.pi/2
axle(crank,"Pivot bolt",seam,.108,0,0,.115,.024)
axle(crank,"Pin",chrome,.124,0,0,.084,.02)
axle(crank,"Spacer",seam,.147,-1.304,0,.127,.105)
grip = group("Grip",crank,(.197,-1.304,0))
rect(grip,"Handle",orange,.31,0,0,.644,.285,.302,.081,.046,5)
for i in range(7):
    rect(grip,"Grip tread",orange,.343+i*.034,0,0,.013,.286,.312,.006,.005,2)

card = group("Cartridge")
# The connector leads on the left and the moulded serial tab stays exposed.
rect(card,"Rear",edge,.044,0,-.07,2.152,1.648,.046,.116,.017)
rect(card,"Circuit board",board,-.052,0,-.023,2.12,1.48,.04,.064,.009)
rect(card,"Socket",rubber,-1.028,0,-.001,.213,1.367,.022,.03,.007)
for i in range(16):
    y = (i-7.5)*.08
    rect(card,"Contact",copper,-1.054,y,.016,.151,.053,.019,0,0)
    rect(card,"Pin trace",trace,-.803,y,.006,.38,.014,.01,0,0)
for y in [-.7,.695]:
    for i in range(3):
        rect(card,"Bus",trace,.042,y-i*m.copysign(.036,y),.003,1.82-i*.14,.011,.007,0,0)
for x in [-.765,.347,.739]:
    rect(card,"Chip",rubber,x,0,.013,.219,1.05,.05,.021,.005)
    for i in range(15):
        rect(card,"Solder",chrome,x,(i-7)*.068,.022,.268,.018,.013,0,0)
rect(card,"Clear lid",resin,.087,0,.063,2.067,1.642,.056,.11,.021,4)
for y in (-.775,.775):
    rect(card,"Edge rail",edge,.079,y,.018,1.959,.064,.125,.029,.013)
for x in [-.892,.792,1.057]:
    rect(card,"Rib",edge,x,0,.023,.057,1.526,.127,.027,.013)
for i in range(4):
    rect(card,"Finger groove",edge,.923+i*.036,0,.088,.016,.911,.018,.007,.005,2)
for x in [-.844,.939]:
    for y in [-.657,.657]:
        screw(card,x,y,.094,.71)
rect(card,"Label well",seam,-.031,0,.089,1.646,1.39,.016,.07,.005)
rect(card,"Label",paper,-.031,0,.099,1.602,1.348,.008,.049,.003)

# Match the assembled card position without parenting the interchangeable part.
card.location = (3.018,0,1.915)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name("OOO-01.blend")), compress=True)
card.location = (0,0,0)
for obj in [body,card]:
    bpy.ops.object.select_all(action='DESELECT')
    for part in [obj, *obj.children_recursive]:
        part.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(MODEL / (obj.name.lower() + ".glb")),
                              use_selection=True, export_apply=True, export_format="GLB",
                              export_yup=True, export_texcoords=False, export_tangents=False)
