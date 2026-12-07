import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
from lib import *

# global timeline (frames @30fps)
SHOTS = {
    's1': (0, 81), 's2': (81, 201), 's3': (201, 353), 's4': (353, 461),
    's5': (461, 590), 's6': (590, 647), 's7': (647, 797), 's8a': (797, 920), 's8b': (920, 978),
}


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return Vector(a).lerp(Vector(b), t)


# ------------------------------------------------------------ surface (s1, s8b)
def surface_scene(other_side=False):
    sc = reset()
    if other_side:
        world_sky(9, 200, 0.35)
        g, t = ground_with_hole(grass=((0.55, 0.42, 0.22), (0.75, 0.62, 0.38)), seed=5)
        sun((math.radians(72), 0, math.radians(-40)), 4.0, (1.0, 0.75, 0.5))
        leaf = (0.12, 0.38, 0.12)
    else:
        world_sky(35, 30, 0.22)
        g, t = ground_with_hole(seed=1)
        sun((math.radians(50), math.radians(10), math.radians(30)), 4.5)
        leaf = (0.1, 0.42, 0.08)
    rnd = random.Random(3 if not other_side else 9)
    for i in range(16):
        a = rnd.uniform(0, math.tau)
        d = rnd.uniform(5.5, 14)
        p = (math.cos(a) * d, math.sin(a) * d + 3, 0)
        if p[1] < -2 and abs(p[0]) < 6:
            continue
        tree(p, rnd.uniform(0.9, 1.6), rnd, leaf)
    # warning sign
    pm = mat('post', (0.5, 0.35, 0.2), 0.7)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.05, depth=1.4, location=(-2.1, 1.0, 0.7))
    bpy.context.object.data.materials.append(pm)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-2.1, 0.97, 1.35))
    s = bpy.context.object
    s.scale = (0.75, 0.05, 0.5)
    s.rotation_euler = (0, 0, 0.25)
    s.data.materials.append(mat('signm', (1.0, 0.8, 0.0), 0.4, 0.5))
    smooth(s, 0)
    bev = s.modifiers.new('b', 'BEVEL'); bev.width = 0.03; bev.segments = 3
    w = Wonky()
    lamp = point((0, 0, 0), 6, (1, 0.9, 0.7), 0.1)
    lamp.parent = w.head_p
    lamp.location = (0, -0.9, 0.3)
    return sc, w


def shot_s1():
    f0, f1 = SHOTS['s1']
    sc, w = surface_scene()
    cam = camera((0.6, -6.2, 3.4), (0, 0.6, 0.4), lens=30)
    area((3, -4, 5), (0, 0, 0), 600, 4, (1, 0.95, 0.9))
    start = Vector((0, 1.55, 0.72))

    def setp(f, t):
        r = w.root
        r.rotation_euler = (0, 0, 0)
        if t < 0.35:
            k = ease(t / 0.35)
            r.location = start + Vector((0, 0, -0.18 * k))
            w.set_pose('crouch' if k > 0.3 else 'stand')
            w.face('happy'); w.look_dir(0, -1)
        elif t < 0.75:
            k = (t - 0.35) / 0.4
            r.location = vlerp(start, (0, 0.6, 2.0), math.sin(k * math.pi / 2))
            w.set_pose('jump'); w.face('happy'); w.look_dir(0, 0)
            r.rotation_euler = (0.25 * k, 0, 0)
        else:
            tt = t - 0.75
            z = 2.0 - 4.9 * 1.3 * tt * tt
            y = 0.6 - 0.6 * min(1, tt / 0.4)
            r.location = (0, y, z)
            r.rotation_euler = (0.25, 0, math.sin(tt * 9) * 0.1)
            w.set_pose('flail', t); w.face('shock'); w.look_dir(0, 1)
        # camera: hold, then fly over hole and dive in
        if t < 1.05:
            cam.location = (0.6, -6.2, 3.4)
            look(cam, (0, 0.6 - 0.3 * ease(t / 1.05), 0.4 + 0.6 * ease((t - 0.3) / 0.6)))
        else:
            k = ease((t - 1.05) / 0.75)
            k2 = ease((t - 1.6) / 1.1)
            p = vlerp((0.6, -6.2, 3.4), (0.05, -0.15, 3.0), k)
            p.z -= 9.0 * k2 * k2
            cam.location = p
            tgt = vlerp((0, 0.3, 1.0), (0, 0, r.location.z), k)
            look(cam, tgt)
    render_frames('s1', f0, f1, setp)


def shot_s8b():
    f0, f1 = SHOTS['s8b']
    sc, w = surface_scene()
    cam = camera((0.6, -6.2, 3.4), (0, 0.6, 0.4), lens=30)
    area((3, -4, 5), (0, 0, 0), 600, 4, (1, 0.95, 0.9))
    start = Vector((0, 1.55, 0.72))
    n = f1 - f0

    def setp(f, t):
        r = w.root
        r.location = start
        k = (f - f0) / (n - 1)
        # lean to peek into hole, then straighten and face camera (matches s1 frame 0)
        lean = math.sin(min(1, k / 0.75) * math.pi) * 0.35
        r.rotation_euler = (lean, 0, 0)
        w.set_pose('stand')
        w.face('scared' if k < 0.6 else 'happy')
        w.look_dir(0, -1 if k < 0.75 else -1)
        cam.location = (0.6, -6.2, 3.4)
        look(cam, (0, 0.6, 0.4))
    render_frames('s8b', f0, f1, setp)


# ------------------------------------------------------------ tunnel (s2 freeze, s4 heat)
def tunnel_scene(hot=False):
    sc = reset()
    w0 = bpy.context.scene.world
    w0.use_nodes = True
    w0.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    if hot:
        wm = strata_mat('hotrock', [(0.05, 0.01, 0.0), (0.9, 0.25, 0.01), (0.08, 0.015, 0.0), (1.0, 0.55, 0.05), (0.06, 0.01, 0.0)], scale=0.6, emit=0.9)
    else:
        wm = strata_mat('rock', [(0.22, 0.13, 0.07), (0.5, 0.33, 0.2), (0.15, 0.09, 0.05), (0.6, 0.45, 0.3), (0.3, 0.22, 0.18)], scale=0.9)
    t = tube('tun', 2.6, -25, 25, 160, 400)
    if hot:
        try:
            wm.cycles.emission_sampling = 'NONE'
        except Exception:
            pass
    t.data.materials.append(wm)
    smooth(t, 0)
    cm = mat('cap', (1, 0.6, 0.2), 0.5, emit=(1.0, 0.55, 0.15) if hot else (0.02, 0.015, 0.01), estr=3.0 if hot else 0.0)
    for zz in (-24.5, 24.5):
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=3.0, fill_type='NGON', location=(0, 0, zz))
        bpy.context.object.data.materials.append(cm)
    dm = t.modifiers.new('d', 'DISPLACE')
    tx = bpy.data.textures.new('tw', 'CLOUDS'); tx.noise_scale = 0.6
    dm.texture = tx; dm.strength = 0.25; dm.direction = 'NORMAL'
    w = Wonky()
    lamp = point((0, 0, 0), 12, (1, 0.9, 0.7), 0.1)
    lamp.parent = w.head_p
    lamp.location = (0, -0.9, 0.3)
    # floating pebbles / dust
    rnd = random.Random(7)
    pm = noise_mat('peb', (0.25, 0.18, 0.12), (0.5, 0.4, 0.3), scale=10, bump=0.6)
    pebs = []
    for i in range(26):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(rnd.uniform(-1.4, 1.4), rnd.uniform(-1.4, 1.4), rnd.uniform(-2.5, 3)))
        o = bpy.context.object
        s = rnd.uniform(0.03, 0.09)
        o.scale = (s, s * rnd.uniform(.6, 1), s * rnd.uniform(.6, 1))
        o.rotation_euler = (rnd.random() * 6, rnd.random() * 6, rnd.random() * 6)
        o.data.materials.append(pm)
        smooth(o, 1)
        pebs.append(o)
    return sc, w, t, wm, pebs


def shot_s2():
    f0, f1 = SHOTS['s2']
    sc, w, tun, wm, pebs = tunnel_scene(False)
    cam = camera((0, -1.9, 0.6), (0, 0, 0.5), lens=22)
    cold1 = area((1.2, -1.2, 2.2), (0, 0, 0.5), 120, 1, (0.55, 0.75, 1.0))
    cold2 = area((-1.3, 1.0, -1), (0, 0, 0.5), 90, 1, (0.4, 0.6, 1.0))
    mapn = wm.node_tree.nodes[wm['mapping']]
    w.root.location = (0, 0, 0)

    def setp(f, t):
        dur = (f1 - f0) / 30
        # first 0.25 s: still falling fast (walls streaking), then FREEZE
        if t < 0.15:
            mapn.inputs['Location'].default_value[2] = -t * 30
        else:
            mapn.inputs['Location'].default_value[2] = -0.15 * 30
        w.set_pose('freeze')
        w.face('shock')
        w.look_dir(0.6, 0.2)
        w.root.rotation_euler = (0.15, -0.1, 0.2)
        a = -0.6 + 2.2 * ease(t / dur)  # orbit
        rad = 1.9 - 0.25 * ease(t / dur)
        cam.location = (math.sin(a) * rad, -math.cos(a) * rad, 0.9 - 0.6 * ease(t / dur))
        look(cam, (0, 0, 0.55))
    render_frames('s2', f0, f1, setp)


def shot_s4():
    f0, f1 = SHOTS['s4']
    sc, w, tun, wm, pebs = tunnel_scene(True)
    for o in pebs:
        o.hide_render = True
    cam = camera((0, -1.5, -1.2), (0, 0.3, 1.0), lens=22)
    area((0, -1.0, -2.5), (0, 0, 0.5), 60, 1, (1, 0.6, 0.3))
    mapn = wm.node_tree.nodes[wm['mapping']]

    def setp(f, t):
        mapn.inputs['Location'].default_value[2] = t * 9.0
        w.root.location = (math.sin(t * 2.1) * 0.15, math.cos(t * 1.7) * 0.1, 0)
        w.root.rotation_euler = (0.2, math.sin(t * 1.3) * 0.25, t * 0.6)
        w.set_pose('flail', t * 0.8)
        w.face('shock')
        w.look_dir(math.sin(t * 3), 0.3)
        a = t * 0.5
        cam.location = (math.sin(a) * 1.5, -math.cos(a) * 1.5, -1.2 + 0.2 * math.sin(t))
        look(cam, (-math.sin(a) * 0.4, math.cos(a) * 0.4, 1.0))
    render_frames('s4', f0, f1, setp)


# ------------------------------------------------------------ cutaway earth (s3, s6, s8a)
def cut_scene(cut='wedge', fig_scale=0.42):
    sc = reset()
    world_space(1.0)
    objs = planet_cut(5.0, cut, cloud=False)
    flatten_cuts(objs[0], 5.0)
    sun((math.radians(60), 0, math.radians(-30)), 2.5)
    area((6, -10, 6), (0, 0, 0), 600, 8, (0.8, 0.85, 1.0))
    w = Wonky()
    w.root.scale = (fig_scale,) * 3
    tm = mat('trail', (0.2, 0.9, 1.0), 0.3, emit=(0.2, 0.9, 1.0), estr=6)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.03, depth=10.6, location=(0.12, -0.12, 0))
    trail = bpy.context.object
    trail.data.materials.append(tm)
    return sc, w, objs, trail


def shot_s3():
    f0, f1 = SHOTS['s3']
    sc, w, objs, trail = cut_scene()
    cam = camera((12, -15, 6), (0, 0, 1.5), lens=40)
    gl = point((0, 0, 0), 20, (0.6, 0.95, 1.0), 0.2)

    def setp(f, t):
        dur = (f1 - f0) / 30
        k = min(1, t / 3.4)
        z = 5.4 * (1 - k * k)  # accelerating fall to centre
        if t > 3.4:
            z = -(t - 3.4) * 0.25  # slow-mo through centre
        w.root.location = (0.35, -0.35, z)
        w.root.rotation_euler = (0.2, 0, 0.6 + t * (0.3 if t < 3.4 else 1.5))
        w.set_pose('superman' if t < 3.4 else 'freeze', t)
        w.face('shock' if t < 3.4 else 'happy')
        gl.location = w.root.location + Vector((0, -0.5, 0.3))
        # trail only above figure
        top = 5.3
        trail.scale.z = max(0.001, (top - z) / 10.6)
        trail.location = (0.12, -0.12, (top + z) / 2)
        kk = ease(t / dur)
        cam.location = vlerp((12, -15, 6.5), (4.0, -5.4, 1.0), kk)
        look(cam, vlerp((0, 0, 1.8), (0, 0, 0.0), kk))
    render_frames('s3', f0, f1, setp)


def shot_s6():
    f0, f1 = SHOTS['s6']
    sc, w, objs, trail = cut_scene()
    cam = camera((11, -14, 2.5), (0, 0, 0), lens=36)
    trail.scale.z = 1.0
    trail.location = (0.12, -0.12, 0)

    def setp(f, t):
        ph = t * math.tau * 0.85
        z = 5.2 * math.cos(ph)
        w.root.location = (0.35, -0.35, z)
        w.root.rotation_euler = (0.2 + (math.pi if math.sin(ph) > 0 else 0) * 0, 0, 0.6 + t * 2)
        w.set_pose('flail', t)
        w.face('dizzy')
    render_frames('s6', f0, f1, setp)


def shot_s8a():
    f0, f1 = SHOTS['s8a']
    sc, w, objs, trail = cut_scene()
    w.root.hide_render = True
    for o in w.root.children_recursive:
        o.hide_render = True
    trail.hide_render = True
    # Kola borehole: 12.262 km of 6371 km -> to scale
    depth = 5.0 * 12.262 / 6371.0
    km = mat('kola', (1, 0.1, 0.05), 0.4, emit=(1, 0.1, 0.05), estr=20)
    ztop = math.sqrt(25 - 0.09)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0008, depth=depth, location=(0.0015, -0.3, ztop - depth / 2))
    bpy.context.object.data.materials.append(km)
    cam = camera((1, -1, 5), (0, -0.3, ztop), lens=50)
    dirv = Vector((1.0, -0.35, 0.25)).normalized()

    def setp(f, t):
        dur = (f1 - f0) / 30
        k = ease((t - 0.6) / (dur - 0.7))
        d = 0.05 * (340 ** k)  # exponential pull-back
        dend = 0.05 * 340
        tgt = vlerp((0.0, -0.3, ztop - depth / 2), (0, -0.6, 0.6), min(1.0, 0.024 * d * (1 - k ** 8) + k ** 8))
        cam.location = tgt + dirv * d
        look(cam, tgt)
    render_frames('s8a', f0, f1, setp)


# ------------------------------------------------------------ other side (s5)
def shot_s5():
    f0, f1 = SHOTS['s5']
    sc, w = surface_scene(other_side=True)
    cam = camera((0.3, -5.8, 1.3), (0, 0.3, 1.3), lens=30)
    area((-3, -4, 4), (0, 0, 1), 500, 4, (1, 0.85, 0.7))

    def setp(f, t):
        r = w.root
        if t < 1.6:
            k = t / 1.6
            z = lerp(-5.0, 1.15, 1 - (1 - k) ** 2)
            w.set_pose('superman', t); w.face('shock')
        elif t < 3.9:
            z = 1.15 + 0.1 * math.sin((t - 1.6) / 2.3 * math.pi)
            w.set_pose('wave', t); w.face('happy')
        else:
            tt = t - 3.9
            z = 1.15 - 4.9 * 1.5 * tt * tt
            w.set_pose('flail', t); w.face('shock')
        r.location = (0, 0, z)
        r.rotation_euler = (0, 0, math.sin(t * 2) * 0.15)
        w.look_dir(0, 0)
        cam.location = (0.3 + 0.2 * t / 4.3, -5.8 + 0.5 * t / 4.3, 1.3)
        look(cam, (0, 0.3, 1.1))
    render_frames('s5', f0, f1, setp)


# ------------------------------------------------------------ twist (s7)
def shot_s7():
    f0, f1 = SHOTS['s7']
    sc = reset()
    world_space(1.0)
    objs = planet_cut(5.0, 'half', cloud=False)
    earth = objs[0]
    # equatorial tunnel groove (rotates with Earth)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, -0.25))
    gr = bpy.context.object
    gr.scale = (12, 1.0, 0.7)
    gr.hide_render = True
    gr.display_type = 'WIRE'
    md = earth.modifiers.new('groove', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = gr
    flatten_cuts(earth, 5.0)
    sun((math.radians(30), 0, math.radians(-30)), 3.5)
    area((0, -8, 12), (0, 0, 0), 2500, 8)
    w = Wonky()
    w.root.scale = (0.6,) * 3
    cam = camera((-2.5, -5.6, 6.6), (-2.5, 0.3, 0), lens=32)
    omega = math.radians(8)
    t_rel = 2.9
    r0 = 5.0
    hit = {'t': None, 'local': None}

    def rot(v, a):
        c, s_ = math.cos(a), math.sin(a)
        return Vector((v.x * c - v.y * s_, v.x * s_ + v.y * c, v.z))

    def setp(f, t):
        th = omega * t
        earth.rotation_euler = (0, 0, th)
        # before release: standing in the tunnel mouth, carried by the spin
        if t < t_rel:
            p = rot(Vector((-r0, 0, -0.15)), th)
            w.set_pose('stand'); w.face('happy')
            w.root.rotation_euler = (math.pi / 2, 0, th - math.pi / 2)
        else:
            th0 = omega * t_rel
            p0 = rot(Vector((-r0, 0, -0.15)), th0)
            radial = -p0.normalized() * 4.0
            radial.z = 0
            tang = rot(Vector((0, -1, 0)), th0) * (omega * r0)  # surface velocity (eastward)
            dt = t - t_rel
            p = p0 + (radial + tang) * dt
            # lateral offset from rotating tunnel axis
            loc = rot(p, -th)
            if hit.get('pre') and hit['t'] is None and abs(loc.y) > 0.28:
                hit['t'] = t
                hit['local'] = loc.copy()
            if hit['t'] is not None and t >= hit['t']:
                p = rot(hit['local'], th)
                w.set_pose('freeze'); w.face('dizzy')
                wob = 0.35 * math.sin((t - hit['t']) * 22) * math.exp(-(t - hit['t']) * 3)
                w.root.rotation_euler = (math.pi / 2, wob, th - math.pi / 2 + 0.5)
            else:
                w.set_pose('superman', t); w.face('shock')
                w.root.rotation_euler = (math.pi / 2, 0, th0 - math.pi / 2)
        w.root.location = p
    # pre-run to determine hit time deterministically
    hit['pre'] = True
    for ff in range(f0, f1):
        setp(ff, (ff - f0) / 30)
    hit['pre'] = False
    with open(os.path.join(os.path.dirname(__file__), 'frames', 's7_hit.txt'), 'w') as fh:
        fh.write(str(hit['t']))
    render_frames('s7', f0, f1, setp)


if __name__ == '__main__':
    os.makedirs(os.path.join(os.path.dirname(__file__), 'frames'), exist_ok=True)
    name = sys.argv[-1]
    globals()['shot_' + name]()
