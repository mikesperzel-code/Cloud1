import bpy, bmesh, math, random, os
from mathutils import Vector, Euler, noise

RES = (720, 1280)
FPS = 30


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = int(os.environ.get('SAMPLES', 20))
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.05
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 4
    sc.cycles.diffuse_bounces = 2
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 2
    sc.cycles.transparent_max_bounces = 4
    sc.render.use_persistent_data = True
    scale = float(os.environ.get('RSCALE', 1.0))
    sc.render.resolution_x = int(RES[0] * scale)
    sc.render.resolution_y = int(RES[1] * scale)
    sc.render.resolution_percentage = 100
    sc.render.fps = FPS
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.compression = 15
    sc.view_settings.view_transform = 'AgX'
    for lk in ('AgX - Punchy', 'Punchy'):
        try:
            sc.view_settings.look = lk
            break
        except Exception:
            pass
    sc.world = bpy.data.worlds.new('W')
    return sc


# ---------------------------------------------------------------- materials
def mat(name, color, rough=0.45, coat=0.0, metal=0.0, emit=None, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = estr
    return m


def noise_mat(name, c1, c2, scale=6.0, rough=0.8, bump=0.3, detail=6, emit=False, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    if bump > 0:
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    if emit:
        nt.links.new(ramp.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = estr
    return m


def strata_mat(name, colors, scale=3.0, emit=0.0, offset_node=False):
    """Rock wall with horizontal layered bands (by object Z) + noise wobble."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mapn = nt.nodes.new('ShaderNodeMapping')
    nt.links.new(tc.outputs['Object'], mapn.inputs['Vector'])
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 2.5
    nz.inputs['Detail'].default_value = 8
    nz.inputs['Roughness'].default_value = 0.65
    nt.links.new(mapn.outputs['Vector'], nz.inputs['Vector'])
    wave = nt.nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Z'
    wave.inputs['Scale'].default_value = scale
    wave.inputs['Distortion'].default_value = 14.0
    wave.inputs['Detail Scale'].default_value = 2.5
    wave.inputs['Detail'].default_value = 4
    nt.links.new(mapn.outputs['Vector'], wave.inputs['Vector'])
    mix = nt.nodes.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY_ADD'
    nt.links.new(wave.outputs['Fac'], mix.inputs[0])
    mix.inputs[1].default_value = 0.45
    nt.links.new(nz.outputs['Fac'], mix.inputs[2])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].position = 0.2; els[0].color = (*colors[0], 1)
    els[1].position = 1.2 if len(colors) < 2 else 1.0; els[1].color = (*colors[-1], 1)
    for i, c in enumerate(colors[1:-1]):
        e = els.new(0.2 + 0.8 * (i + 1) / (len(colors) - 1))
        e.color = (*c, 1)
    nt.links.new(mix.outputs[0], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = 0.6
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    if emit > 0:
        nt.links.new(ramp.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emit
    m['mapping'] = mapn.name
    return m


# ---------------------------------------------------------------- helpers
def smooth(o, sub=2):
    for p in o.data.polygons:
        p.use_smooth = True
    if sub:
        md = o.modifiers.new('sub', 'SUBSURF')
        md.levels = sub
        md.render_levels = sub
    return o


def sphere(name, loc, scale, m, parent=None, seg=48, rings=24, sub=1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(m)
    smooth(o, sub)
    if parent:
        o.parent = parent
    return o


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    if parent:
        o.parent = parent
    return o


def camera(loc, target, lens=35):
    cd = bpy.data.cameras.new('Cam')
    cd.lens = lens
    cd.clip_end = 2000
    cd.clip_start = 0.002
    c = bpy.data.objects.new('Cam', cd)
    bpy.context.scene.collection.objects.link(c)
    c.location = loc
    look(c, target)
    bpy.context.scene.camera = c
    return c


def look(o, target, roll=0.0):
    d = Vector(target) - o.location
    q = d.to_track_quat('-Z', 'Y')
    o.rotation_mode = 'XYZ'
    e = q.to_euler()
    o.rotation_euler = e
    if roll:
        o.rotation_euler.rotate_axis('Z', roll)


def sun(rot, energy=3.0, color=(1, 0.95, 0.88), angle=0.05):
    ld = bpy.data.lights.new('Sun', 'SUN')
    ld.energy = energy
    ld.color = color
    ld.angle = angle
    o = bpy.data.objects.new('Sun', ld)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = rot
    return o


def area(loc, target, energy=200, size=3, color=(1, 1, 1)):
    ld = bpy.data.lights.new('Area', 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    o = bpy.data.objects.new('Area', ld)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    look(o, target)
    return o


def point(loc, energy=100, color=(1, 1, 1), radius=0.2):
    ld = bpy.data.lights.new('Pt', 'POINT')
    ld.energy = energy
    ld.color = color
    ld.shadow_soft_size = radius
    o = bpy.data.objects.new('Pt', ld)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    return o


def world_gradient(top, horizon, strength=1.0):
    w = bpy.context.scene.world
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*horizon, 1)
    ramp.color_ramp.elements[1].position = 0.45
    ramp.color_ramp.elements[1].color = (*top, 1)
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength


def world_sky(elev=35, rot=30, strength=0.25):
    w = bpy.context.scene.world
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    sk = nt.nodes.new('ShaderNodeTexSky')
    sk.sky_type = 'MULTIPLE_SCATTERING'
    sk.sun_disc = False
    sk.sun_elevation = math.radians(elev)
    sk.sun_rotation = math.radians(rot)
    nt.links.new(sk.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength


def world_space(strength=1.0):
    w = bpy.context.scene.world
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 220
    nt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
    ramp.color_ramp.elements[1].position = 0.035
    ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
    nt.links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 2.0
    nt.links.new(tc.outputs['Generated'], nz.inputs['Vector'])
    neb = nt.nodes.new('ShaderNodeValToRGB')
    neb.color_ramp.elements[0].position = 0.45
    neb.color_ramp.elements[0].color = (0.004, 0.006, 0.02, 1)
    neb.color_ramp.elements[1].position = 0.75
    neb.color_ramp.elements[1].color = (0.05, 0.02, 0.09, 1)
    nt.links.new(nz.outputs['Fac'], neb.inputs['Fac'])
    add = nt.nodes.new('ShaderNodeMix')
    add.data_type = 'RGBA'
    add.blend_type = 'ADD'
    add.inputs['Factor'].default_value = 1.0
    nt.links.new(neb.outputs['Color'], add.inputs['A'])
    nt.links.new(ramp.outputs['Color'], add.inputs['B'])
    nt.links.new(add.outputs['Result'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength


# ---------------------------------------------------------------- character
class Wonky:
    """Toy-like high-poly character. Root at hips; feet ~0.55 below root; head top ~1.35 above."""

    def __init__(self, shirt=(0.02, 0.42, 0.62)):
        M = {
            'skin': mat('skin', (0.95, 0.62, 0.45), 0.5, 0.15),
            'shirt': mat('shirt', shirt, 0.5, 0.25),
            'pants': mat('pants', (0.08, 0.16, 0.45), 0.6, 0.1),
            'shoe': mat('shoe', (0.92, 0.92, 0.9), 0.4, 0.4),
            'sole': mat('sole', (0.85, 0.12, 0.1), 0.5),
            'eye': mat('eye', (0.95, 0.95, 0.95), 0.15, 0.8),
            'pupil': mat('pupil', (0.01, 0.01, 0.01), 0.1, 1.0),
            'hair': mat('hair', (0.12, 0.06, 0.03), 0.55, 0.2),
            'mouth': mat('mouth', (0.07, 0.01, 0.01), 0.5),
            'helmet': mat('helmet', (1.0, 0.82, 0.05), 0.3, 0.6),
        }
        self.M = M
        r = self.root = empty('wonky_root')
        self.torso = sphere('torso', (0, 0, 0.42), (0.34, 0.27, 0.44), M['shirt'], r)
        sphere('belt', (0, 0, 0.05), (0.33, 0.26, 0.16), M['pants'], r)
        self.head_p = empty('head_p', (0, 0, 0.86), r)
        h = self.head_p
        sphere('head', (0, 0, 0.3), (0.33, 0.31, 0.32), M['skin'], h)
        # helmet (miner style) - fits the 'digging' theme
        sphere('helmet', (0, 0.0, 0.42), (0.35, 0.33, 0.22), M['helmet'], h)
        sphere('brim', (0, -0.05, 0.36), (0.39, 0.38, 0.05), M['helmet'], h)
        lamp = sphere('lamp', (0, -0.33, 0.47), (0.07, 0.05, 0.07), mat('lampm', (1, 1, 0.9), 0.1, emit=(1, 0.95, 0.7), estr=4), h)
        sphere('ear_l', (0.32, 0.0, 0.3), (0.06, 0.05, 0.08), M['skin'], h)
        sphere('ear_r', (-0.32, 0.0, 0.3), (0.06, 0.05, 0.08), M['skin'], h)
        sphere('nose', (0, -0.31, 0.26), (0.06, 0.06, 0.055), M['skin'], h)
        self.eyes = []
        self.pupils = []
        for sx in (1, -1):
            e = sphere('eye', (0.115 * sx, -0.25, 0.36), (0.1, 0.07, 0.12), M['eye'], h)
            p = sphere('pupil', (0.115 * sx, -0.315, 0.35), (0.045, 0.02, 0.05), M['pupil'], h)
            self.eyes.append(e)
            self.pupils.append(p)
            sphere('brow', (0.12 * sx, -0.27, 0.5), (0.08, 0.02, 0.022), M['hair'], h).rotation_euler = (0, 0.25 * sx, 0)
        self.brows = [o for o in h.children if o.name.startswith('brow')]
        self.mouth = sphere('mouth', (0, -0.265, 0.13), (0.09, 0.03, 0.05), M['mouth'], h)
        # arms
        self.arm = {}
        for side, sx in (('l', 1), ('r', -1)):
            p = empty('arm_' + side, (0.34 * sx, 0, 0.66), r)
            sphere('upper', (0.0, 0, -0.26), (0.095, 0.095, 0.3), M['shirt'], p)
            sphere('hand', (0.0, 0, -0.58), (0.11, 0.1, 0.12), M['skin'], p)
            self.arm[side] = p
        self.leg = {}
        for side, sx in (('l', 1), ('r', -1)):
            p = empty('leg_' + side, (0.15 * sx, 0, 0.02), r)
            sphere('thigh', (0, 0, -0.26), (0.115, 0.115, 0.3), M['pants'], p)
            sphere('shoe', (0, -0.07, -0.56), (0.13, 0.2, 0.09), M['shoe'], p)
            sphere('sole', (0, -0.07, -0.62), (0.135, 0.205, 0.035), M['sole'], p)
            self.leg[side] = p
        self.set_pose('stand')

    def set_pose(self, name, t=0.0, amt=1.0):
        A, L = self.arm, self.leg
        w = math.sin(t * 14)
        if name == 'stand':
            A['l'].rotation_euler = (0, 0.12, 0)
            A['r'].rotation_euler = (0, -0.12, 0)
            L['l'].rotation_euler = (0, 0, 0)
            L['r'].rotation_euler = (0, 0, 0)
        elif name == 'flail':  # arms up waving, legs kicking
            A['l'].rotation_euler = (0.3 * w, 2.5 + 0.35 * w, 0)
            A['r'].rotation_euler = (-0.3 * w, -2.5 + 0.35 * w, 0)
            L['l'].rotation_euler = (0.5 * w, 0.2, 0)
            L['r'].rotation_euler = (-0.5 * w, -0.2, 0)
        elif name == 'freeze':
            A['l'].rotation_euler = (0.4, 2.6, 0)
            A['r'].rotation_euler = (-0.3, -2.3, 0)
            L['l'].rotation_euler = (0.6, 0.25, 0)
            L['r'].rotation_euler = (-0.5, -0.15, 0)
        elif name == 'jump':
            A['l'].rotation_euler = (-0.4, 2.9, 0)
            A['r'].rotation_euler = (-0.4, -2.9, 0)
            L['l'].rotation_euler = (0.9, 0.1, 0)
            L['r'].rotation_euler = (-0.2, -0.1, 0)
        elif name == 'crouch':
            A['l'].rotation_euler = (0.9, 0.3, 0)
            A['r'].rotation_euler = (0.9, -0.3, 0)
            L['l'].rotation_euler = (-0.5, 0, 0)
            L['r'].rotation_euler = (-0.5, 0, 0)
        elif name == 'wave':
            A['l'].rotation_euler = (0, 2.7 + 0.35 * math.sin(t * 16), 0)
            A['r'].rotation_euler = (0, -0.3, 0)
            L['l'].rotation_euler = (0.15, 0.1, 0)
            L['r'].rotation_euler = (-0.15, -0.1, 0)
        elif name == 'superman':
            A['l'].rotation_euler = (0, 2.9, 0)
            A['r'].rotation_euler = (0, -2.9, 0)
            L['l'].rotation_euler = (0.2 * w, 0.08, 0)
            L['r'].rotation_euler = (-0.2 * w, -0.08, 0)

    def face(self, mood):
        # mouth shapes
        m = self.mouth
        if mood == 'happy':
            m.scale = (0.11, 0.03, 0.035)
            for b in self.brows:
                b.location.z = 0.5
        elif mood == 'scared':
            m.scale = (0.08, 0.04, 0.09)
            for b in self.brows:
                b.location.z = 0.56
        elif mood == 'shock':
            m.scale = (0.1, 0.045, 0.12)
            for b in self.brows:
                b.location.z = 0.58
        elif mood == 'dizzy':
            m.scale = (0.12, 0.03, 0.03)

    def look_dir(self, dx, dz):
        for p, e in zip(self.pupils, self.eyes):
            p.location.x = e.location.x + dx * 0.04
            p.location.z = e.location.z + dz * 0.04


# ---------------------------------------------------------------- environment pieces
def tube(name, r, z0, z1, nseg, nring):
    """Open cylinder with inward-facing normals and many rings (for displacement)."""
    bm = bmesh.new()
    rows = []
    for j in range(nring + 1):
        z = z0 + (z1 - z0) * j / nring
        rows.append([bm.verts.new((math.cos(i / nseg * math.tau) * r, math.sin(i / nseg * math.tau) * r, z)) for i in range(nseg)])
    for j in range(nring):
        for i in range(nseg):
            a, b = rows[j][i], rows[j][(i + 1) % nseg]
            c, d = rows[j + 1][(i + 1) % nseg], rows[j + 1][i]
            bm.faces.new((a, d, c, b))  # inward normals
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


def ground_with_hole(size=40, hole_r=1.1, grass=((0.08, 0.35, 0.04), (0.25, 0.55, 0.08)), rim_mat=None, wall_mat=None, depth=30, seed=1):
    """Ground grid with circular hole, rocky rim and tunnel walls."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=260, y_segments=260, size=size / 2)
    rnd = random.Random(seed)
    kill = [v for v in bm.verts if (v.co.x ** 2 + v.co.y ** 2) < hole_r ** 2]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    for v in bm.verts:
        d = math.hypot(v.co.x, v.co.y)
        h = noise.noise(Vector((v.co.x * 0.15, v.co.y * 0.15, 0.3))) * 0.6
        h *= min(1.0, max(0.0, (d - hole_r - 1.0) / 4))
        v.co.z = h
    me = bpy.data.meshes.new('ground')
    bm.to_mesh(me)
    bm.free()
    g = bpy.data.objects.new('ground', me)
    bpy.context.scene.collection.objects.link(g)
    g.data.materials.append(noise_mat('grass', grass[0], grass[1], scale=3, rough=0.9, bump=0.4))
    smooth(g, 0)
    # tunnel
    t = tube('tunnel', hole_r * 1.02, -depth, 0.05, 128, int(depth * 12))
    t.data.materials.append(wall_mat or strata_mat('rock', [(0.25, 0.15, 0.08), (0.45, 0.3, 0.18), (0.18, 0.1, 0.06), (0.55, 0.38, 0.22)], scale=1.2))
    smooth(t, 0)
    dmt = t.modifiers.new('d', 'DISPLACE')
    txt = bpy.data.textures.new('twall', 'CLOUDS'); txt.noise_scale = 0.4
    dmt.texture = txt; dmt.strength = 0.12
    # rim rocks
    rm = rim_mat or noise_mat('rimrock', (0.3, 0.28, 0.26), (0.55, 0.52, 0.48), scale=8, bump=0.8)
    n = 34
    for i in range(n):
        a = i / n * math.tau + rnd.uniform(-0.05, 0.05)
        rr = hole_r + 0.18 + rnd.uniform(-0.03, 0.1)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1, location=(math.cos(a) * rr, math.sin(a) * rr, 0.02))
        o = bpy.context.object
        s = rnd.uniform(0.16, 0.28)
        o.scale = (s * rnd.uniform(0.9, 1.4), s, s * rnd.uniform(0.5, 0.8))
        o.rotation_euler = (rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), a)
        dm = o.modifiers.new('d', 'DISPLACE')
        tx = bpy.data.textures.new('rk%d' % i, 'CLOUDS')
        tx.noise_scale = 0.5
        dm.texture = tx
        dm.strength = 0.25
        o.data.materials.append(rm)
        smooth(o, 1)
    return g, t


def tree(loc, s=1.0, rnd=None, leaf=(0.1, 0.42, 0.08)):
    rnd = rnd or random
    trunk_m = bpy.data.materials.get('trunk') or noise_mat('trunk', (0.22, 0.12, 0.05), (0.35, 0.2, 0.1), scale=20, bump=0.5)
    leaf_m = bpy.data.materials.get('leaf') or noise_mat('leaf', leaf, (leaf[0] * 1.8, leaf[1] * 1.35, leaf[2] * 1.5), scale=4, rough=0.7, bump=0.3)
    root = empty('tree', loc)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.12 * s, depth=1.2 * s, location=(0, 0, 0.6 * s))
    tr = bpy.context.object
    tr.data.materials.append(trunk_m)
    tr.parent = root
    smooth(tr, 1)
    for k in range(4):
        sphere('leaf', (rnd.uniform(-.3, .3) * s, rnd.uniform(-.3, .3) * s, (1.4 + k * 0.25 + rnd.uniform(-.1, .1)) * s),
               (0.55 * s * (1 - k * 0.15),) * 3, leaf_m, root, seg=32, rings=16)
    return root


def planet_cut(radius=5.0, cut='wedge', cloud=True):
    """Earth with a cutaway; layered interior coloured by object-space radius."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=radius)
    e = bpy.context.object
    e.name = 'earth'
    for p in e.data.polygons:
        p.use_smooth = True
    m = bpy.data.materials.new('earthm')
    m.use_nodes = True
    nt = m.node_tree
    out = nt.nodes['Material Output']
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    tc = nt.nodes.new('ShaderNodeTexCoord')
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    nt.links.new(tc.outputs['Object'], ln.inputs[0])
    div = nt.nodes.new('ShaderNodeMath'); div.operation = 'DIVIDE'; div.inputs[1].default_value = radius
    nt.links.new(ln.outputs['Value'], div.inputs[0])
    # interior ramp
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 6
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    wob = nt.nodes.new('ShaderNodeMath'); wob.operation = 'MULTIPLY_ADD'
    nt.links.new(nz.outputs['Fac'], wob.inputs[0]); wob.inputs[1].default_value = 0.035
    nt.links.new(div.outputs[0], wob.inputs[2])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    E = ramp.color_ramp.elements
    E[0].position = 0.0; E[0].color = (1.0, 0.97, 0.75, 1)
    E[1].position = 1.0; E[1].color = (0.25, 0.14, 0.07, 1)
    E[0].color = (1.0, 0.95, 0.7, 1)
    E[1].color = (0.3, 0.2, 0.12, 1)
    for pos, col in ((0.19, (1.0, 0.85, 0.4)), (0.2, (1.0, 0.5, 0.03)), (0.53, (0.95, 0.28, 0.01)), (0.545, (0.45, 0.05, 0.01)),
                     (0.8, (0.3, 0.035, 0.01)), (0.975, (0.16, 0.03, 0.01)), (0.98, (0.3, 0.2, 0.12))):
        el = E.new(pos); el.color = (*col, 1)
    ramp.color_ramp.interpolation = 'LINEAR'
    nt.links.new(wob.outputs[0], ramp.inputs['Fac'])
    # emission strength by depth (core glows)
    er = nt.nodes.new('ShaderNodeMapRange')
    er.inputs['From Min'].default_value = 0.15
    er.inputs['From Max'].default_value = 0.9
    er.inputs['To Min'].default_value = 1.4
    er.inputs['To Max'].default_value = 0.0
    nt.links.new(div.outputs[0], er.inputs['Value'])
    inner = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(ramp.outputs['Color'], inner.inputs['Base Color'])
    nt.links.new(ramp.outputs['Color'], inner.inputs['Emission Color'])
    nt.links.new(er.outputs['Result'], inner.inputs['Emission Strength'])
    inner.inputs['Roughness'].default_value = 0.9
    # surface: land/ocean
    sn = nt.nodes.new('ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 0.55; sn.inputs['Detail'].default_value = 10; sn.inputs['Roughness'].default_value = 0.6
    nt.links.new(tc.outputs['Object'], sn.inputs['Vector'])
    lr = nt.nodes.new('ShaderNodeValToRGB')
    L = lr.color_ramp.elements
    L[0].position = 0.5; L[0].color = (0.01, 0.06, 0.25, 1)
    L[1].position = 0.75; L[1].color = (0.5, 0.42, 0.3, 1)
    for pos, col in ((0.535, (0.03, 0.18, 0.45)), (0.545, (0.75, 0.68, 0.45)), (0.56, (0.12, 0.38, 0.08)), (0.64, (0.1, 0.3, 0.06))):
        el = L.new(pos); el.color = (*col, 1)
    nt.links.new(sn.outputs['Fac'], lr.inputs['Fac'])
    # polar ice by |z|
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
    az = nt.nodes.new('ShaderNodeMath'); az.operation = 'ABSOLUTE'; nt.links.new(sep.outputs['Z'], az.inputs[0])
    icef = nt.nodes.new('ShaderNodeMapRange')
    icef.inputs['From Min'].default_value = radius * 0.86; icef.inputs['From Max'].default_value = radius * 0.9
    nt.links.new(az.outputs[0], icef.inputs['Value'])
    icemix = nt.nodes.new('ShaderNodeMix'); icemix.data_type = 'RGBA'
    nt.links.new(icef.outputs['Result'], icemix.inputs['Factor'])
    nt.links.new(lr.outputs['Color'], icemix.inputs['A'])
    icemix.inputs['B'].default_value = (0.92, 0.95, 1.0, 1)
    surf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(icemix.outputs['Result'], surf.inputs['Base Color'])
    # ocean shinier
    rr = nt.nodes.new('ShaderNodeMapRange')
    rr.inputs['From Min'].default_value = 0.53; rr.inputs['From Max'].default_value = 0.55
    rr.inputs['To Min'].default_value = 0.2; rr.inputs['To Max'].default_value = 0.85
    nt.links.new(sn.outputs['Fac'], rr.inputs['Value'])
    nt.links.new(rr.outputs['Result'], surf.inputs['Roughness'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25
    nt.links.new(sn.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], surf.inputs['Normal'])
    # select surface vs interior
    nrm = nt.nodes.new('ShaderNodeVectorMath'); nrm.operation = 'NORMALIZE'
    nt.links.new(tc.outputs['Object'], nrm.inputs[0])
    dot = nt.nodes.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    nt.links.new(tc.outputs['Normal'], dot.inputs[0])
    nt.links.new(nrm.outputs['Vector'], dot.inputs[1])
    sel = nt.nodes.new('ShaderNodeMath'); sel.operation = 'GREATER_THAN'; sel.inputs[1].default_value = 0.8
    nt.links.new(dot.outputs['Value'], sel.inputs[0])
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(sel.outputs[0], mix.inputs['Fac'])
    nt.links.new(inner.outputs[0], mix.inputs[1])
    nt.links.new(surf.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    e.data.materials.append(m)
    objs = [e]
    if cloud:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=radius * 1.015)
        c = bpy.context.object
        c.name = 'clouds'
        for p in c.data.polygons:
            p.use_smooth = True
        cm = bpy.data.materials.new('cloudm'); cm.use_nodes = True
        ct = cm.node_tree
        cb = ct.nodes['Principled BSDF']
        cb.inputs['Base Color'].default_value = (1, 1, 1, 1)
        cb.inputs['Roughness'].default_value = 0.9
        ctc = ct.nodes.new('ShaderNodeTexCoord')
        cn = ct.nodes.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = 1.4; cn.inputs['Detail'].default_value = 8
        ct.links.new(ctc.outputs['Object'], cn.inputs['Vector'])
        cr = ct.nodes.new('ShaderNodeValToRGB')
        cr.color_ramp.elements[0].position = 0.55; cr.color_ramp.elements[0].color = (0, 0, 0, 1)
        cr.color_ramp.elements[1].position = 0.68; cr.color_ramp.elements[1].color = (0.85, 0.85, 0.85, 1)
        ct.links.new(cn.outputs['Fac'], cr.inputs['Fac'])
        ct.links.new(cr.outputs['Color'], cb.inputs['Alpha'])
        c.data.materials.append(cm)
        objs.append(c)
    if cut:
        bpy.ops.mesh.primitive_cube_add(size=1)
        k = bpy.context.object
        k.name = 'cutter'
        if cut == 'wedge':   # remove quadrant x>0, y<0 (toward camera at -y)
            k.scale = (radius * 2.2, radius * 2.2, radius * 2.4)
            k.location = (radius * 1.1, -radius * 1.1, 0)
        elif cut == 'half':  # remove top half (z>0)
            k.scale = (radius * 2.4, radius * 2.4, radius * 2.4)
            k.location = (0, 0, radius * 1.2)
        elif cut == 'front':  # remove y<0 half
            k.scale = (radius * 2.4, radius * 2.4, radius * 2.4)
            k.location = (0, -radius * 1.2, 0)
        k.hide_render = True
        k.display_type = 'WIRE'
        for o in objs:
            md = o.modifiers.new('cut', 'BOOLEAN')
            md.operation = 'DIFFERENCE'
            md.object = k
        objs.append(k)
    return objs


def flatten_cuts(o, radius, extra=()):
    """Apply modifiers and flat-shade faces lying inside the sphere (cut planes)."""
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)
    for p in o.data.polygons:
        if p.center.length < radius * 0.995:
            p.use_smooth = False


def render_frames(shot, f0, f1, setter):
    sc = bpy.context.scene
    outdir = os.path.join(os.path.dirname(__file__), 'frames', shot)
    os.makedirs(outdir, exist_ok=True)
    only = os.environ.get('ONLY')
    frames = range(f0, f1)
    if only:
        frames = [int(x) for x in only.split(',') if f0 <= int(x) < f1]
    for f in frames:
        path = os.path.join(outdir, '%04d.png' % f)
        if os.path.exists(path) and not os.environ.get('FORCE'):
            continue
        setter(f, (f - f0) / FPS)
        sc.frame_set(f)
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
