"""OOO team dolls. Run with Blender 4.5 LTS or bpy 4.5.3. See README.md."""
import math
import os
import random
from math import cos, sin, pi, sqrt, exp, tau, radians
from pathlib import Path

import bpy
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'build' / 'team'
OUTPUT.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES', '24'))
scene.cycles.max_bounces = 5
scene.cycles.use_denoising = True
scene.cycles.transparent_max_bounces = 8
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_percentage = int(os.getenv('SCALE', '100'))
scene.render.resolution_x, scene.render.resolution_y = 600, 1200
scene.render.threads_mode = 'FIXED'
scene.render.threads = min(os.cpu_count() or 4, 14)
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.view_settings.look = 'None'
scene.view_settings.exposure = -.37
scene.world = bpy.data.worlds.new('Porcelain')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.64, .62, .59, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .67
bpy.context.preferences.filepaths.save_version = 0

# Draw in front elevation, x right, y towards camera, z up.
def xyz(x, y, z):
    return Vector((x, -y, z))


def group(name):
    global current
    current = bpy.data.collections.new(name)
    scene.collection.children.link(current)
    return current


def link(data, name):
    obj = bpy.data.objects.new(name, data)
    current.objects.link(obj)
    return obj


def aim(obj, location, target):
    obj.location = xyz(*location)
    obj.rotation_euler = (xyz(*target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


stage = group('Studio')
camera = link(bpy.data.cameras.new('Portrait lens'), 'Camera')
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 7.44
aim(camera, (2.3, 23, 5.04), (0, 0, 3.59))
scene.camera = camera


def light(name, position, power, size, color):
    lamp = link(bpy.data.lights.new(name, 'AREA'), name)
    lamp.data.energy = power
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    lamp.data.color = color
    aim(lamp, position, (0, 0, 3.6))


# Broad daylight from camera right, with soft ivory spill on the shadow side.
light('Softbox', (4.1, 5.8, 9.2), 1000, 6.3, (1, .96, .933))
light('Bounce', (-4.1, 5.2, 3.7), 205, 5.8, (1, .957, .925))
light('Hair light', (2.8, -2.2, 8.1), 380, 4.7, (1, .962, .916))
light('Reflector', (-3.5, -2.1, 5.3), 220, 4.6, (1, .875, .76))


def rgb(code):
    return [((int(code[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1]


def finish(name, code, rough=.46, metal=0, fabric=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgb(code)
    mat.use_nodes = True
    tree = mat.node_tree
    surface = tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = rgb(code)
    surface.inputs['Roughness'].default_value = rough
    surface.inputs['Metallic'].default_value = metal
    if fabric:
        surface.inputs['Sheen Weight'].default_value = .17
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 170
        noise.inputs['Detail'].default_value = 2
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .21
        bump.inputs['Distance'].default_value = .004
        tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs[0], surface.inputs['Normal'])
    return mat


def sculpt(name, verts, faces, mat, sub=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([xyz(*v) for v in verts], [], faces)
    data.materials.append(mat)
    data.update()
    data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
    obj = link(data, name)
    if sub:
        obj.modifiers.new('Silhouette', 'SUBSURF').levels = sub
        obj.modifiers[-1].render_levels = sub
    return obj


def round_form(name, rings, mat, sub=1, cap=True):
    n = len(rings[0])
    faces = []
    for j in range(len(rings) - 1):
        for i in range(n):
            l = n*j + i
            r = n*j + (i+1) % n
            faces.append((l, r, r+n, l+n))
    if cap:
        faces += [tuple(reversed(range(n))), tuple(range(n*(len(rings)-1), n*len(rings)))]
    return sculpt(name, [v for ring in rings for v in ring], faces, mat, sub)


def loft(name, sections, mat, sub=2, n=40, warp=None):
    # Each horizontal cross section is z, half width, depth, x and y.
    def point(row, a):
        z, w, d, x, y = (*row, 0, 0)[:5]
        v = (x + w*sin(a), y + d*cos(a), z)
        return warp(*v, a) if warp else v
    return round_form(name, [[point(row, i*tau/n) for i in range(n)] for row in sections], mat, sub)


spheres = {}


def ball(name, x, y, z, w, d, h, mat, tilt=0, turn=0):
    if mat not in spheres:
        sections = [(sin(i*pi/20), cos(i*pi/20), cos(i*pi/20)) for i in range(-10, 11)]
        obj = loft(name, sections, mat, sub=0, n=36)
        spheres[mat] = obj.data
    else:
        obj = link(spheres[mat], name)
    obj.location = xyz(x, y, z)
    obj.scale = (w, d, h)
    obj.rotation_euler[1] = radians(tilt)
    obj.rotation_euler[2] = radians(turn)
    return obj


def strand(name, points, mat, width=.02, depth=1, sub=2, n=10, closed=False):
    """Swept oval sections, parallel to the face for locks of hair and piping."""
    rings = []
    for i, p in enumerate(points):
        last = points[i-1 if i or closed else 0]
        fwd = points[(i+1) % len(points) if closed else min(i+1, len(points)-1)]
        normal = xyz(fwd[0]-last[0], fwd[1]-last[1], fwd[2]-last[2]).normalized()
        axis = normal.cross(Vector((0, -1, 0)))
        if axis.length < .001:
            axis = Vector((1, 0, 0))
        axis.normalize()
        other = normal.cross(axis)
        radius = p[3] if len(p) > 3 else width
        ring = []
        for k in range(n):
            v = xyz(*p[:3]) + radius * (axis*cos(tau*k/n) + other*depth*sin(tau*k/n))
            ring.append((v.x, -v.y, v.z))
        rings.append(ring)
    if closed:
        rings += rings[:2]
    return round_form(name, rings, mat, sub, not closed)


def oval(name, x, y, z, w, h, mat, wire=.016, tilt=0, power=1, curve=0):
    def signed(f):
        return math.copysign(abs(f)**power, f)
    def point(a):
        dx = w*signed(sin(a))
        return x+dx, y - curve*((x+dx)**2-x*x), z+h*signed(cos(a)) + tilt*dx
    return strand(name, [point(i*tau/40) for i in range(40)], mat, wire, closed=True, sub=1)


def trim(name, x, y, z, w, d, mat, wire=.012, slope=0):
    return strand(name, [(x+w*sin(t), y+d*cos(t), z+slope*sin(t))
                         for t in [tau*i/44 for i in range(44)]], mat, wire, closed=True, sub=1)


def plaque(name, points, mat, bevel=.015):
    obj = sculpt(name, points, [tuple(range(len(points)))], mat)
    obj.modifiers.new('Thickness', 'SOLIDIFY').thickness = .018
    edge = obj.modifiers.new('Fillet', 'BEVEL')
    edge.width, edge.segments = bevel, 3
    return obj


PEACH = 'ffd0b7'
skin = finish('Peach vinyl', PEACH, .56)
rose = finish('Ear', 'f5ae8d', .53)
lip = finish('Rosewood', '914635')
white = finish('Opal', 'fffaf4', .26)
pupil = finish('Obsidian', '1c100e', .23)
iris = finish('Chestnut', '60321c', .32)
lash = finish('Ink', '28130d')
silver = finish('Palladium', 'ede6dc', .22, .88)
gold = finish('Vermeil', 'f9bc61', .24, .8)
black = finish('Rubber', '281c17', .59)
patent = finish('Patent', '382119', .33, .17)
cocoa = finish('Cocoa', '87452b', .58, fabric=True)
red = finish('Rose', 'c95361', .52, fabric=True)
cream = finish('Ivory', 'fff4e6', .63, fabric=True)
felt = finish('Felt', '462e24', .72, fabric=True)
hair = [finish('Hair ' + str(i), h, .488) for i, h in enumerate(
    ['5d3425', '492822', '523228', '381e17', '472b20', 'b5a99c', '67392f'])]

NAMES = ('Chrissie', 'Ruoqi', 'Yibo', 'Shimin', 'Changshu', 'David', 'Maggie')


def sleepy_eye(side, size, slope, offset):
    cx = side*.361
    cy = 5.495 + offset
    radius = .266 * size

    def front(x, z):
        return .783 - .49*x*x - .31*(z-5.46)**2

    def segment(name, x, r, height, centre, elevation, material):
        rings = []
        for j in range(11):
            ring = []
            f = j/10
            for i in range(41):
                u = sin(pi*(i/40-.5))
                xx = x + r * u
                arc = sqrt(max(0, 1-u*u))
                cap = cy + slope*side*(xx-cx)
                zz = min(cap, centre+height*arc)*(1-f) + (centre-height*arc)*f
                y = front(xx, zz)+elevation + .06*arc*sin(pi*f*.75)
                ring.append((xx, y, zz))
            rings.extend(ring)
        faces = [(i, i+41, i+42, i+1) for i in range(410) if i % 41 < 40]
        return sculpt(name, rings, faces, material)

    segment('Sclera', cx, radius, radius*.9, cy, .01, white)
    segment('Iris', cx-.03, radius*.65, radius*.62, cy-.003, .047, iris)
    segment('Pupil', cx-.03, radius*.56, radius*.54, cy-.003, .061, pupil)
    ball('Catchlight', cx-.083, front(cx-.083, cy)+.116, cy-.048, .019, .012, .013, white)
    points = []
    for u in [-1.04, -.79, -.28, .25, .75, 1, 1.1]:
        x = cx + radius*side*u
        z = cy + slope*side*(x-cx)+.008*u*u
        points.append((x, front(x, z)+.077, z, .004 if abs(u) > 1 else .016))
    strand('Lid', points, lash, depth=1.7)


def face(k):
    width = [1, 1.035, 1.02, .96, 1, .962, 1.02][k]
    jaw = [.65, .69, .72, .64, .72, .67, .64][k]
    cheek = finish('Blush '+NAMES[k], PEACH)
    mat = cheek.node_tree
    blush = mat.nodes.new('ShaderNodeAttribute')
    blush.attribute_name = 'Rouge'
    mat.links.new(blush.outputs['Color'], mat.nodes['Principled BSDF'].inputs['Base Color'])
    chin = loft('Face', [(4.79,.14,.22,0,.015),(4.825,.38,.42,0,.02),(4.95,jaw,.61,0,.04),
        (5.14,.802,.708,0,.042),(5.36,.862,.765,0,.008),(5.62,.86,.772),
        (5.93,.858,.77),(6.28,.69,.66),(6.46,.34,.36),(6.49,.09,.09)], cheek, n=88)
    shades = chin.data.color_attributes.new(name='Rouge', type='FLOAT_COLOR', domain='POINT')
    for v in chin.data.vertices:
        x, y, z = v.co
        amount = min(.92, exp(-((abs(x)-.55)/.22)**2 - ((z-5.19)/.13)**2)*1.05) if y < 0 else 0
        shades.data[v.index].color = tuple(a*(1-amount)+b*amount for a,b in zip(rgb(PEACH),rgb('ffa17b')))
    for side in [-1,1]:
        ball('Ear',side*.902,-.04,5.405,.217,.147,.289,skin,side*21)
        ball('Helix',side*.962,.067,5.424,.108,.05,.164,rose,side*21)
        ball('Tragus',side*.913,.107,5.358,.071,.034,.106,skin,side*21)
        if k in (0, 3, 6):
            ball('Stud', side*.937,.078,5.192,.049,.049,.049, silver)
            if k == 0:
                oval('Hoop',side*.952,.08,5.085,.068,.125,gold,.021)
            if k == 6:
                strand('Drop',[(side*.937,.078,5.19),(side*.94,.085,4.86)],black,.023)
                ball('Tip',side*.94,.085,4.867,.032,.032,.044,silver)
        sleepy_eye(side, [.96,1.02,.925,.975,.91,.91,1][k],
                   [.095,-.01,.078,.14,.045,-.055,.05][k], .012 if k==5 else 0)
        brow = [5.842, 5.824, 5.805, 5.797, 5.838, 5.84, 5.838][k]
        strand('Brow', [(side*.17,.769,brow-.014,.013), (side*.3,.749,brow,.042),
                        (side*.493,.642,brow+.048,.036),(side*.599,.554,brow+.016,.007)],
               hair[k] if k != 5 else felt, depth=.52)
    ball('Nose',0,.753,5.148,.081,.078,.055,skin)
    if k in (1,2,5,6):
        smile = .043 if k in (2,1) else -.01
        strand('Expression',[(-.092,.67,5.014+smile,.004), (0,.694,5.006,.011),
                             (.092,.67,5.014+smile,.004)],lip)
    if k == 2:
        rng = random.Random(k)
        for _ in range(108):
            x, z = rng.uniform(-.47,.47), rng.uniform(4.87, 5.11)
            if abs(x)<.135 and z > 4.96:
                continue
            if z<4.97 and abs(x)>.30:
                continue
            y = .678 + .69*(z-5.01) - .61*x*x
            ball('Stubble',x,y,z,.008,.012,.01,lip)
    if k in (4,5,6):
        for side in [-1,1]:
            frame = silver if k==4 else patent
            thickness = [.014,.034,.031][k-4]
            oval('Frame',side*.385,.895,5.434,.335,.236,frame,thickness,
                 (.03 if k!=6 else .155)*side,.61 if k!=6 else .78,.255)
            strand('Temple',[(side*.712,.804,5.528),(side*.872,.676,5.54),
                             (side*.91,.3,5.61),(side*.933,-.14,5.582)],frame,thickness*.74)
            ball('Rivet',side*.717,.816,5.54,.024,.02,.02,silver)
        strand('Bridge',[(-.061,.923,5.454),(0,.961,5.538),(.061,.923,5.454)],frame,.018)
    for obj in current.objects:
        obj.location.x *= width
        obj.scale.x *= width


def hairdo(k):
    mat = hair[k]
    # Crown follows the forehead and drops at the nape of the neck.
    def scalp(a, v):
        length = 1.735-.706*cos(a) - .17*max(0,cos(a))**3 + .11*cos(a*2) + .037*sin(3*a)
        a1 = length*v
        return (.931*sin(a1)*sin(a), .884*sin(a1)*cos(a)-.067, 5.676+.979*cos(a1))
    round_form('Crown', [[scalp(i*tau/64, j/26) for i in range(64)] for j in range(26,-1,-1)],mat)
    def lock(points, depth=.72):
        strand('Lock', points, mat, depth=depth, n=14)
    if k == 0:
        for i in range(7):
            x = -.87+.256*i
            lock([(x*.57,-.37,6.37,.32),(x,-.4,5.57,.316),(x*1.11,-.35,5.21,.237),
                  (x*1.195,-.32,4.859,.229),(x*1.24,-.336,4.79,.177)])
        for side in [-1,1]:
            lock([(-.11,.145,6.59,.147),(.098*side,.656,6.408,.211),
                  (.548*side,.767,6.019,.103),(.836*side,.454,5.615,.021)])
            for i in range(4):
                u = i*.115
                lock([(-.118+side*.06,.153-u,6.586,.084),(.328*side,.62-u,6.402+u,.244),
                      (.677*side,.596-u,6.084+u,.189),(.841*side,.374-u,5.891,.136),
                      (.848*side,.141-u,5.606,.121),(.857*side,-.216,5.18,.067)])
        for i in range(5):
            x = -.82-i*.064
            lock([(-.168,.58-i*.054,6.42,.045),(-.724,.652-i*.07,6.02+i*.08,.167),
                  (x,.456-i*.089,5.52,.107),(x+.065,.593-i*.11,5.078,.148),
                  (x-.097,.564-i*.082,4.859,.137),(x+.042,.574-i*.08,4.516-i*.07,.139),
                  (x+.13,.589-i*.06,4.264-i*.083,.103),(x-.012,.593-i*.031,4.092-i*.121,.064),
                  (x+.056,.51,3.937-i*.112,.006)])
        lock([(.56,-.3,6.04,.19),(.932,-.36,5.52,.217),(1.01,-.268,5.02,.24),
              (.817,-.43,4.72,.21),(.884,-.36,4.228,.119),(.75,-.28,4.083,.011)])
    elif k in (1,6):
        for side in [-1,1]:
            for i in range(10):
                a = 1.012 + .209*i if k == 1 else 1.145 + .202*i
                x, y = side*sin(a),cos(a)
                hem = 4.86 if k == 1 else 5.036
                lock([(x*.21,y*.17,6.61,.165),(x*.835,y*.81,6.262,.211),
                      (x*.918,y*.88,5.76,.172),(x*.945,y*.92,5.38,.17),
                      (x*(.94 if k==1 else .882),y*.895,hem+.098,.15),
                      (x*.832,y*.791,hem+.026*sin(i*4),.09 if k==1 else .012)])
        if k == 1:
            for i in range(8):
                x = (i-3.5)*.161
                lock([(x*.45,.213,6.569,.11),(x*.75,.744,6.31,.14),(x,.891-.47*x*x,5.941,.127),
                      (x*1.012,.894-.458*x*x,5.724+.045*cos(i*2),.104),
                      (x*1.03,.854-.45*x*x,5.703+.046*cos(i*2),.058)])
        else:
            for side in [-1,1]:
                for j in range(4):
                    lock([(-.18,.16,6.623,.105),(-.185+side*.247,.71-j*.085,6.24+.12*j,.179),
                          (side*.502,.831-j*.08,5.97+.096*j,.127),
                          (side*.771,.542,5.766+.05*j,.091),(side*.911,.293,5.622,.003)])
            lock([(-.17,.21,6.63,.103),(-.294,.855,6.1,.11),(-.08,.864,5.919,.072),
                  (.128,.797,5.774,.009)])
    elif k == 5:
        rng = random.Random(5)
        for j in range(43):
            x, y = rng.uniform(-.88, .88), rng.uniform(-.35, .315)
            height = rng.uniform(6.62,7.058)
            lock([(x*.45,y,6.104,.188),(x*.71,y,6.397,.152),
                  (x*.94+.108,y+.095,height-.211,.164),
                  (x-.218,y+.25,height+.018,.042),(x-.33,y+.31,height-.06,.003)])
        for side in [-1,1]:
            strand('Expression line', [(side*.203,.742,5.973,.004),(side*.083,.763,5.96,.011),
                                       (0,.768,5.964,.003)],rose)
        for side in [-1,1]:
            for i in range(40):
                a = rng.uniform(.53, 2.98)
                x, y = side*sin(a), cos(a)
                h = rng.uniform(6.507,7.085)
                lock([(.79*x,.76*y-.13,5.89,.132),(.78*x,.69*y-.14,6.238,.21),
                      (.85*x,.571*y-.04,6.332,.133),(1.025*x,.54*y, h-.224,.081),
                      (x*1.25-.091,.51*y+.13,h-.166,.004)])
        for side in [-1,1]:
            for i in range(5):
                lock([(side*(i*.111-.195),.442,6.481,.122),
                      (side*(.355+i*.092),.669-i*.067,6.531,.179),
                      (side*(.578+i*.047),.62-i*.089,6.541,.11),
                      (side*(.724+i*.082),.524-i*.044,6.588,.005)])
            lock([(.625*side,-.025,6.347,.202),(.942*side,-.007,6,.201),
                  (.84*side,.119,5.645,.141),(.873*side,.18,5.343,.011)])
    elif k == 3:
        ball('Fringe',0,.467,6.149,.801,.387,.406,mat)
        rng = random.Random(9)
        for i in range(31):
            x = rng.uniform(-.91,.91)
            end = rng.uniform(5.6,6.2)+abs(x)*.057
            lock([(x*.656-.22,.11,6.587,.091),(x*.71-.088,.41,6.645+.078*sin(i)-.276*x*x,.207),
                  (x+.055,.798-.415*x*x,6.246,.163),(x+.136,.85-.551*x*x,end+.17,.069),
                  (x+.022,.92-.574*x*x,end,.006)])
        for side in [-1,1]:
            for i in range(9):
                y = .241-.066*i
                lock([(.46*side,y,6.393,.201),(.888*side,y,6.012,.154),
                      ((.96+.086*sin(i*8))*side,y,5.817+sin(i)*.21,.019)])
            lock([(.74*side,-.39,5.687,.22),(.891*side,-.41,5.081,.159),(.858*side,-.441,4.791,.006)])
        lock([(-.423,.214,6.4,.22),(.22,.131,6.966,.116),(.571,.111,6.694,.004)])
    else:
        part = .295 if k==2 else .035
        for side in [-1,1]:
            for j in range(6):
                off = .083*j
                lock([(part,.28-off,6.589,.111),(part+side*.382,.706-off,6.471+.432*off,.213),
                      (.735*side,.69-off,6.149+.741*off,.197),
                      (.887*side,.382-off,5.778+.226*off,.143),
                      (.813*side,.256-off,5.465-.212*off,.071),
                      (.842*side,.224-off,5.313-.102*off,.01)])
            if k == 4:
                lock([(.68*side,-.31,5.93,.331),(.926*side,-.24,5.416,.198),
                      (.951*side,-.303,5.119,.135),(.782*side,-.197,4.695,.111),
                      (.697*side,-.28,4.614,.018)])
        if k == 2:
            lock([(.26,.34,6.589,.121),(-.025,.821,6.312,.194),(-.63,.821,6,.11),
                  (-.783,.532,5.74,.014)])
            lock([(.241,.247,6.529,.172),(-.19,.26,6.914,.093),(-.42,.264,6.773,.006)])


def show(visible):
    for col in scene.collection.children:
        col.hide_render = col.hide_viewport = col != stage and col not in visible


def render(key, collections, region=(0, 1)):
    show(collections)
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_y, scene.render.border_max_y = region
    scene.render.filepath = str(OUTPUT / (key+'.png'))
    bpy.ops.render.render(write_still=True)


def build_heads():
    heads = []
    for k, name in enumerate(NAMES):
        heads.append(group(name))
        face(k)
        hairdo(k)
        centre = xyz(0,0,5.45)
        transform = (Matrix.Translation(centre) @
                     Matrix.Rotation(radians([-6,7,-2,-9,3,0,6][k]),4,'Z') @
                     Matrix.Rotation(radians([-4,2,-6,3,-1,2,-3][k]),4,'Y') @
                     Matrix.Translation(-centre))
        for obj in current.objects:
            obj.matrix_world = transform @ obj.matrix_basis
    return heads


def device():
    if os.getenv('DEVICE', 'OPTIX') == 'CPU':
        return
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = os.getenv('DEVICE', 'OPTIX')
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == prefs.compute_device_type
        if d.use:
            scene.cycles.device = 'GPU'


def circles(x, y, z, size, mat, tilt=0):
    for i in [-1,0,1]:
        oval('OOO',x+i*size*1.61,y,z+i*tilt,size,size*1.11,mat,size*.26)


def accessories():
    cap = group('01 · Club cap')
    loft('Canvas', [(5.936,1.071,1.025),(6,1.089,1.039),(6.392,1.02,.986),
                   (6.718,.78,.812),(6.861,.379,.4),(6.888,.07,.08)], cocoa)
    trim('Tape',0,0,5.969,1.086,1.037,cocoa,.024)
    ball('Button',0,0,6.88,.082,.078,.052,cocoa)
    for direction in [-1,1]:
        strand('Panelling',[(direction*.657,.829,5.954),(direction*.64,.85,6.082),
               (direction*.609,.798,6.43),(direction*.424,.699,6.67),
               (direction*.252,.495,6.81),(0,0,6.91)],cocoa,.014)
        ball('Eyelet',direction*.816,.518,6.392,.045,.047,.048,black)
    circles(0,1.051,6.312,.104,white)
    visor = ball('Visor',-.105,.981,5.972,1.021,.641,.065,cocoa,-4)
    visor.rotation_euler.x = radians(7)
    beret = group('02 · Left Bank')
    loft('Band', [(5.937,1.015,1),(6.103,1.075,1.033)], patent,sub=1)
    loft('Beret',[(5.991,1.027,.986),(6.06,1.201,1.074,.048),(6.217,1.34,1.086,.098),
                  (6.459,1.147,1.077,.047),(6.818,.772,.722,-.081),(6.86,.23,.294,-.125)],
         felt, warp=lambda x,y,z,a: (x,y,z-.132*x))
    strand('Stem',[(-.127,0,6.846),(-.15,0,6.99),(-.116,0,7.026)],felt,.047)
    for i in range(4):
        a = pi*i/2
        x, y, z = .765,.895,6.241
        strand('Star pin',[(x,y,z,.061),(x+sin(a)*.074,y-.033*sin(a),z+cos(a)*.075,.042),
                           (x+sin(a)*.178,y-.083*sin(a),z+cos(a)*.173,.004)],silver)
    beanie = group('03 · Signal')
    loft('Crown',[(5.949,1.048,1.039),(6.488,1.092,1.094),(6.847,.872,.838),
                  (7.063,.412,.45,.151),(7.065,.057,.052,.21)],red)
    loft('Turn-up',[(5.893,1.066,1.033),(5.932,1.16,1.162),
                    (6.331,1.179,1.142),(6.38,1.096,1.1)],red)
    for i in range(92):
        a = tau*i/92
        strand('Rib',[(w*sin(a),w*cos(a),z) for w,z in
               [(1.084,5.93),(1.161,5.951),(1.164,6.124),(1.17,6.325),(1.089,6.365)]],
               red,.019,sub=1,n=6)
    plaque('Woven label',[(-.263,1.199,6.025),(.263,1.199,6.025),(.263,1.199,6.284),(-.263,1.199,6.284)],cream)
    circles(0,1.221,6.16,.066,black)
    phones = group('04 · Stereo')
    for side in [-1,1]:
        strand('Headband',[(-.072*side,0,6.851),(0,0,6.851),(.652*side,0,6.851),(1.076*side,0,6.344),
                          (1.176*side,0,5.821),(1.146*side,0,5.554)],silver,.062,depth=3)
        for dx,d,h,mat in [(1.057,.372,.418,patent),(1.149,.339,.398,black),
                           (1.221,.321,.374,silver),(1.268,.293,.341,silver)]:
            ball('Ear cup',dx*side,.018,5.418,.138,d,h,mat,side*4)
        ball('Dial',1.26*side,.173,5.77,.055,.082,.076,silver)
    ball('Headband joint',0,0,6.85,.133,.186,.065,silver)
    return [cap,beret,beanie,phones]


def fit(head):
    # Compress the volume hidden under a hat, keeping the original cut editable.
    for obj in head.objects:
        if not obj.name.startswith(('Lock','Crown')):
            continue
        inv = obj.matrix_world.inverted()
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            f = max(0,min(1,(p.z-5.89)/.63))
            p.x *= 1-.22*f
            p.y *= 1-.25*f
            if p.z>6:
                p.z = 6 + (p.z-6)*.499
            v.co = inv @ p
        obj.data.update()


def portrait_renders(heads, hats):
    for i, h in enumerate(heads):
        render(f'face-{i}-0',[h],(.44,1))
        render(f'face-{i}-4',[h,hats[3]],(.44,1))
        fit(h)
        for j in range(3):
            render(f'face-{i}-{j+1}',[h,hats[j]],(.44,1))


oat = finish('Oatmeal', 'f0d9c4', .63, fabric=True)
seam = finish('Piping', 'b08361', .52)
leather = finish('Rose leather', 'ce596d', .46, .07, True)
knit = finish('Rib', '97384b', .62, fabric=True)
walnut = finish('Walnut twill', '694032', .67, fabric=True)
thread = finish('Saddle stitch', 'a37354', .69, fabric=True)
twill = finish('Olive', '999367', .67, fabric=True)
sand = finish('Flax', 'b6a57b', .67, fabric=True)
oxford = finish('Butter poplin', 'f1d8bc', .6, fabric=True)
graphite = finish('Lambskin', '39251f', .44, fabric=True)
stripe = finish('Pinstripe', 'fff4e1', .59, fabric=True)


def mannequin():
    base = group('Body')
    loft('Neck',[(4.325,.226,.218),(4.521,.218,.217),(4.771,.193,.194),(5.09,.23,.23)],skin)
    for s in [-1,1]:
        x = s*1.073
        # Continuous shoulder, elbow, forearm and softly curled palm.
        loft('Arm',[(2.252,.103,.124,x,.148),(2.356,.209,.155,x,.149),
              (2.585,.232,.17,x,.135),(2.786,.226,.182,x,.121),(3.049,.214,.178,s*1.037,.048),
              (3.418,.184,.181,s*.939,-.042),(3.564,.172,.188,s*.899,-.034),
              (4.059,.217,.23,s*.717,0),(4.39,.232,.224,s*.559,0),(4.4,.087,.116,s*.49,0)],skin)
        for j in range(4):
            dx = (j-1.44)*.102
            z = [2.114,2.038,2.066,2.145][j] + .037*s
            loft('Finger',[(z,.024,.031,x+s*(dx-.035),.132),
                 (z+.04,.059,.065,x+s*dx,.17),(2.263,.062,.091,x+s*dx,.213),
                 (2.411,.071,.093,x+s*dx*.94,.191)],skin,n=18)
        ball('Thumb',x-.172*s,.237,2.398,.086,.119,.192,skin,s*16)
    return base


def fold(x, y, z, a):
    f = 1 + .032*sin(7*a+z*1.82) + .019*sin(a*12+z*3)
    return x*f, y*f, z + .037*sin(3*a+z*1.8)


def tee():
    top = group('01 · Studio jersey')
    loft('Jersey',[(3.349,.476,.336),(3.392,.645,.407),(3.491,.64,.394),
        (3.878,.561,.36),(4.225,.637,.353),(4.403,.682,.347),(4.54,.422,.289),
        (4.573,.255,.236)],cream,n=72,warp=fold)
    trim('Crew',0,0,4.558,.27,.251,cream,.054)
    trim('Crew stitch',0,0,4.544,.308,.255,black,.009)
    for s in [-1,1]:
        loft('Dropped sleeve',[(3.57,.317,.305,s*.884),(3.591,.324,.317,s*.884),
            (3.672,.322,.312,s*.887),(4.14,.286,.29,s*.744),(4.39,.285,.299,s*.627),
            (4.451,.16,.183,s*.475),(4.457,.06,.096,s*.426)],cream,
            warp=lambda x,y,z,a:(x,y+.019*sin(6*a),z-.102*s*sin(a)))
        trim('Hem',s*.888,0,3.669,.326,.312,cream,.014,-s*.102)
        trim('Tape',s*.888,0,3.636,.326,.312,cocoa,.011,-s*.102)
    for i in [-1,0,1]:
        oval('Logo',i*.173,.431-.033*abs(i),4.071,.135,.121,cocoa,.025,tilt=.31,curve=.32)
    plaque('Flag',[(.354,.33,3.378),(.455,.262,3.42),(.455,.257,3.526),(.354,.329,3.514)],cocoa)
    return top


def bomber():
    top = group('02 · Racing blouson')
    loft('Blouson',[(3.354,.54,.34),(3.48,.571,.37),(3.56,.731,.424),(3.818,.687,.428),
                    (4.11,.635,.445),(4.33,.782,.421),(4.497,.643,.361),(4.634,.29,.312)],leather,
         n=60,warp=fold)
    loft('Rib knit',[(3.277,.539,.363),(3.29,.589,.394),(3.496,.609,.392),
                    (3.514,.528,.35)],knit)
    trim('Welt',0,0,3.345,.589,.388,cream,.016)
    loft('Collar',[(4.497,.371,.314),(4.59,.365,.34),(4.757,.283,.27)],knit)
    for s in [-1,1]:
        loft('Sleeve',[(2.691,.206,.184,s*1.066,.142),(2.798,.331,.309,s*1.052,.123),
                       (2.96,.353,.34,s*1.067,.082),(3.166,.275,.304,s*.976,.059),
                       (3.27,.353,.341,s*1.002,.06),(3.461,.286,.31,s*.947,.031),
                       (3.584,.347,.327,s*.931,.062),(4.27,.332,.316,s*.783),
                       (4.503,.316,.306,s*.604),(4.531,.122,.178,s*.491)],leather)
        loft('Cuff',[(2.539,.229,.191,s*1.073,.119),(2.561,.254,.221,s*1.073,.119),
                    (2.771,.262,.231,s*1.073,.115),(2.82,.236,.211,s*1.069,.118)],knit)
        trim('Cuff stripe',1.073*s,.118,2.634,.259,.225,cream,.017)
        for d in [0,.124]:
            strand('Racing stripe',[(s*(1.146+d),.437-d*.32,2.894),(s*(1.137+d),.405-d*.32,3.221),
                  (s*(.987+d),.387-d*.32,3.735),(s*(.874+d),.355-d*.32,4.101),
                  (s*(.741+d),.374-d*.36,4.373),(s*.456,.289-d*.36,4.554),(s*.298,.198,4.581)],
                  cream,.043,depth=.33)
        strand('Pocket',[(s*.343,.371,3.549),(s*.457,.358,3.732),
                         (s*.545,.268,3.883)],knit,.036)
        ball('Rivet',s*.476,.33,3.774,.027,.024,.029,silver)
    for mat, radius in [(knit,.037),(silver,.017)]:
        strand('Zip',[(0,.406,3.28),(0,.407,3.447),(0,.459,3.687),(0,.444,4.054),
                      (0,.47,4.355),(0,.344,4.54),(0,.291,4.732)],mat,radius)
    oval('Pull tab',0,.494,4.266,.047,.078,silver,.014)
    oval('Patch',.368,.382,4.148,.135,.122,cream,.021,curve=.46)
    circles(.368,.396,4.147,.032,cream)
    return top


def shirt():
    top = group('03 · Banker')
    loft('Shirt',[(2.978,.813,.516),(3.03,.846,.55),(3.27,.827,.557),
                  (3.635,.703,.477),(4.017,.613,.368),(4.338,.723,.398),(4.533,.568,.328),
                  (4.604,.228,.248)],oxford,n=60,warp=fold)
    for i in range(-8,9):
        a = i*.119
        path = []
        for j in range(13):
            z = 3.061+j*.118
            w = .654 + .196*max(0, 1-(z-3.061)/.907)
            d = .395 + .18*max(0, 1-(z-3.188)/.733)
            path.append(fold((w+.018)*sin(a),(d+.006)*cos(a),z,a))
        strand('Pinstripe',path,stripe,.006,sub=1,n=6)
    trim('Stand collar',0,0,4.614,.254,.256,oxford,.074)
    for s in [-1,1]:
        loft('Shirt sleeve',[(2.709,.208,.186,s*1.074,.131),(2.821,.287,.304,s*1.071,.103),
              (3.016,.325,.333,s*1.055,.068),(3.338,.249,.266,s*.984,.061),
              (3.47,.305,.31,s*.975,.053),(3.718,.239,.242,s*.881,.027),
              (4.292,.307,.286,s*.792),(4.485,.26,.27,s*.717),(4.526,.122,.163,s*.514)],oxford,
              warp=lambda x,y,z,a:(x+.025*sin(6*a+z),y+.021*cos(a*6-z),z+.045*sin(5*a-z)))
        loft('French cuff',[(2.527,.251,.224,s*1.076,.118),(2.55,.258,.23,s*1.076,.12),
                           (2.818,.259,.235,s*1.075,.116),(2.879,.23,.212,s*1.074,.113)],oxford)
        ball('Cufflink',s*1.235,.298,2.699,.038,.031,.04,silver)
        plaque('Point collar',[(s*.08,.417,4.491),(s*.248,.282,4.697),
              (s*.395,.382,4.551),(s*.336,.433,4.216)],stripe,.023)
    for j in range(6):
        ball('Mother of pearl',0,.584-.037*j,3.201+j*.229,.021,.019,.021,white)
    plaque('Silk tie',[(-.103,.484,4.491),(.077,.484,4.491),(.158,.569,3.585),
           (.022,.591,3.421),(-.111,.568,3.579)],graphite)
    ball('Knot',0,.433,4.466,.117,.079,.124,graphite)
    strand('Tie bar',[(-.091,.566,3.831),(.144,.568,3.859)],silver,.014)
    return top


def shell():
    top = group('04 · Sculpture')
    loft('Funnel neck',[(3.119,.88,.56),(3.158,.873,.554),(3.398,.814,.54),(3.641,.644,.433),
          (3.969,.566,.381),(4.305,.715,.403),(4.403,.837,.363),(4.543,.86,.338),
          (4.519,.493,.317),(4.59,.298,.28),(4.707,.312,.304),(4.761,.282,.291)],graphite,n=72,
          warp=lambda x,y,z,a:(x,y+.023*sin(a*5+z*11),z+.354*x*max(0,4-z)))
    strand('Fold', [(-.708,.357,3.214),(-.456,.437,3.594),(.037,.463,3.864),
                   (.51,.336,4.213),(.788,.127,4.486)],patent,.029)
    for i in [0,1]:
        oval('Brooch',.444+i*.054,.392,4.22+i*.033,.083,.145,silver,.017,tilt=.44)
    for s in [-1,1]:
        trim('Bangle',s*1.067,.095,2.839,.244,.203,silver,.031,s*.035)
        trim('Bangle',s*1.067,.093,2.931,.249,.21,silver,.019,-s*.031)
    return top


def shoes(style):
    for s in [-1,1]:
        x = s*.506
        sneaker = style in [0,2]
        color = cream if sneaker else patent
        sole = oat if style == 0 else twill if style == 2 else black
        foot = x+s*.065
        loft('Sole',[(.002,.347,.503,foot,.162),(.016,.384,.546,foot,.172),
             (.098,.391,.565,foot,.186),(.182,.361,.549,foot,.174),(.191,.316,.431,x,.121)],
             sole,warp=lambda x,y,z,a:(x+s*.102*y,y,z+.012*cos(a*3)))
        for i in range(5):
            y = .657-i*.158
            ball('Tread',foot+s*.11*y,y,.061,.299*(1-abs(y-.264)*.25),.102,.061,sole)
        loft('Upper',[(.125,.345,.524,foot,.191),(.161,.359,.558,foot,.181),
             (.24,.361,.539,foot,.179),(.31,.327,.458,foot,.134),
             (.346,.302,.361,x,.042),(.415,.267,.301,x,.004),(.589,.246,.251,x,0)],
             color,warp=lambda x,y,z,a:(x+s*.085*y,y,z))
        trim('Welt',foot,.177,.161,.37,.556, cream if sneaker else graphite, .021)
        if sneaker:
            for j in range(3):
                strand('Lace',[(x-.155,.316+j*.059,.387-j*.015),
                       (x,.347+j*.063,.416-j*.031),(x+.174,.314+j*.061,.378-j*.021)],white,.022)
            for j in range(2):
                strand('Trainer inset', [(foot+s*.331,.057+.102*j,.164),
                       (foot+s*.349,.223+.093*j,.241),
                       (foot+s*.177,.457+.115*j,.314)], oat if style==0 else walnut,.031)
        elif style == 1:
            strand('Mary Jane',[(x-.282,.204,.237),(x-.204,.277,.37),
                   (x,.299,.42),(x+.25,.277,.373),(x+.282,.221,.241)],patent,.061)
            oval('Buckle',x,.365,.348,.116,.065,silver,.015,power=.45)
        else:
            for j in [-1,0,1]:
                ball('Grommet',foot+j*.102,.503,.309,.022,.029,.016,silver)


def waist(mat):
    loft('Yoke',[(2.793,.519,.116),(2.967,.656,.213),(3.179,.676,.351),
         (3.418,.53,.339),(3.551,.488,.321)],mat)
    loft('Belt',[(3.166,.711,.465),(3.189,.718,.472),(3.351,.617,.431)],patent)
    oval('Buckle',0,.486,3.26,.107,.068,silver,.017,power=.57)


def trousers(cargo=False):
    cloth = twill if cargo else oat
    bottoms = group('03 · Utility' if cargo else '01 · Oatmeal track')
    waist(cloth)
    shoes(2 if cargo else 0)
    for s in [-1,1]:
        def wrinkle(x,y,z,a):
            shift = .051*sin(a*6+z*1.4) + .04*sin(a*4+z*2.72)
            flare = (.7+cos(a*2+z*2)*.3) * (.5+cos(z*3.84-2)*.39)
            return (x+.021*sin(a*8+z*4),y+shift*flare,z+.048*sin(3*a+z*3))
        loft('Leg',[(.292,.379,.365,s*.5),(.351,.452,.413,s*.49),
            (.44,.471,.425,s*.485),(.548,.456,.436,s*.496),(.739,.407,.356,s*.493),
            (.891,.462,.393,s*.452),(1.074,.414,.36,s*.465),(1.346,.413,.357,s*.436),
            (1.597,.405,.352,s*.419),(1.668,.37,.343,s*.407),(1.794,.435,.378,s*.439),
            (2.307,.403,.383,s*.395),(2.573,.397,.391,s*.388),(2.851,.402,.379,s*.31),
            (3.078,.39,.359,s*.296),(3.304,.291,.312,s*.276),(3.384,.271,.297,s*.281)],cloth,
            warp=wrinkle,n=76)
        if cargo:
            for i in [0,1]:
                x,z = s*(.622-i*.141),1.986+i*.744
                loft('Bellows pocket',[(z-.268,.194,.121,x,.257),(z-.223,.249,.141,x,.261),
                      (z+.213,.238,.14,x,.277),(z+.255,.21,.134,x,.269)],sand)
                plaque('Pocket flap',[(x-.214,.368,z+.246),(x+.204,.368,z+.246),
                       (x+.212,.425,z+.147),(x,.436,z+.057),(x-.205,.42,z+.13)],twill)
                ball('Snap',x,.443,z+.129,.031,.018,.03,silver)
            trim('Ankle adjuster',s*.484,0,.59,.476,.436,sand,.027)
        else:
            for i in [0,1]:
                path = [(s*(x-.092*i),y+.071*i,z) for x,y,z in [(.852,.295,.332),(.888,.255,.508),
                        (.831,.291,.737),(.855,.315,.935),(.79,.29,1.249),(.741,.236,1.621),
                        (.774,.288,1.834),(.715,.276,2.54),(.628,.249,2.935),(.517,.25,3.172)]]
                strand('Side tape',path,cream if i==0 else seam,.034 if not i else .026)
            strand('Slash pocket',[(s*.281,.372,3.172),(s*.442,.382,2.91),
                   (s*.621,.261,2.77)],seam,.024)
            trim('Ankle piping',s*.495,0,.409,.465,.437,seam,.016)
    return bottoms


def skirt():
    bottoms = group('02 · Pleated walnut')
    shoes(1)
    for s in [-1,1]:
        loft('Leg',[(.216,.178,.186,s*.511),(.789,.224,.204,s*.476),
              (1.441,.228,.226,s*.436),(1.782,.215,.226,s*.418),
              (2.234,.284,.263,s*.371),(3.16,.341,.319,s*.336)],skin)
        loft('Sock',[(.283,.216,.206,s*.503),(.523,.236,.231,s*.492),
              (.648,.256,.262,s*.481),(.724,.227,.226,s*.486),(.811,.261,.245,s*.468),
              (.942,.233,.214,s*.461),(1.371,.251,.232,s*.445),(1.436,.239,.23,s*.437)],cream,
              warp=lambda x,y,z,a:(x,y+.009*cos(17*a),z+.024*sin(3*a+z*2)))
        for z in [1.288,1.359]:
            trim('Stripe',s*.447,0,z,.248,.236,walnut,.018)
    def pleat(x,y,z,a):
        f = (sin(23*a)*.094+cos(46*a)*.031)*(3.46-z)
        return x*(1+f),y*(1+f),z+.031*sin(a*4)
    loft('Pleats',[(1.972,.884,.537),(1.984,.892,.542),(2.778,.764,.466),
         (3.118,.665,.409),(3.521,.458,.32)],walnut,warp=pleat,n=184)
    for z in [2.052,2.128]:
        strand('Pinstripe',[pleat(.908*sin(t),.556*cos(t),z,t)
              for t in [tau*i/230 for i in range(230)]],thread,.013,closed=True,sub=1,n=6)
    for x in [-.174,.174]:
        for i in range(3):
            ball('Button',x,.424+i*.027,3.216-i*.156,.039,.03,.042,silver)
    return bottoms


def shorts():
    bottoms = group('04 · Tailored shorts')
    shoes(3)
    waist(felt)
    for s in [-1,1]:
        loft('Leg',[(.286,.169,.191,s*.514),(.891,.224,.207,s*.484),
              (1.419,.226,.237,s*.426),(1.805,.205,.233,s*.418),
              (2.232,.268,.259,s*.379),(3.102,.353,.306,s*.31)],skin)
        loft('Boot',[(.209,.288,.342,s*.521,.052),(.455,.286,.31,s*.505),
              (.552,.287,.31,s*.511),(.738,.233,.225,s*.47),
              (.945,.307,.282,s*.483),(1.378,.307,.265,s*.448),(1.434,.287,.266,s*.433)],graphite)
        trim('Collar',s*.444,0,1.361,.302,.275,patent,.042)
        oval('Clasp',s*.51,.271,1.363,.103,.069,silver,.02,power=.44)
        loft('Bermudas',[(1.834,.412,.321,s*.446),(1.89,.43,.348,s*.441),(2.074,.426,.358,s*.437),
              (2.738,.405,.369,s*.356),(3.171,.353,.358,s*.292),(3.309,.301,.307,s*.31)],felt,
              warp=fold)
        strand('Pleat',[(s*.494,.349,1.881),(s*.474,.378,2.258),(s*.344,.384,3.221)],graphite,.019)
        trim('Hem',s*.445,0,1.912,.428,.355,graphite,.018)
    return bottoms


def clothes():
    return [tee(),bomber(),shirt(),shell()], [trousers(),skirt(),trousers(True),shorts()]


def outfits(base, tops, bottoms, hats):
    dummy = group('Shadow only')
    ball('Chin',0,0,5.531,.87,.766,.76,skin).visible_camera = False
    for i, top in enumerate(tops):
        for j, bottom in enumerate(bottoms):
            render(f'look-{i}-{j}',[base,dummy,top,bottom],(0,.72))
    for name, parts, region in [('hat',hats,(.655,1)), ('top',tops,(.327,.67)), ('bottom',bottoms,(0,.501))]:
        for i, part in enumerate(parts):
            render(f'{name}-{i}',[part],region)


def main():
    device()
    heads, hats, base = build_heads(), accessories(), mannequin()
    tops, bottoms = clothes()
    show([heads[0],base,tops[0],bottoms[0]])
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / 'OOO-Team.blend'), compress=True)
    if os.getenv('PASS') != 'faces':
        outfits(base,tops,bottoms,hats)
    if os.getenv('PASS') != 'clothes':
        portrait_renders(heads,hats)


if __name__ == '__main__':
    main()
