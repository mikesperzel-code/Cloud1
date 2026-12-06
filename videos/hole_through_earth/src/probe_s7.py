import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import lib, shots, bpy
from bpy_extras.object_utils import world_to_camera_view
out = {}
def fake(shot, f0, f1, setter):
    sc = bpy.context.scene
    for f in range(f0, f1):
        setter(f, (f - f0) / 30)
        bpy.context.view_layer.update()
        w = [o for o in bpy.data.objects if o.name == 'wonky_root'][0]
        p = world_to_camera_view(sc, sc.camera, w.matrix_world.translation)
        out[f] = (p.x, 1 - p.y)
shots.render_frames = fake
shots.shot_s7()
json.dump(out, open(os.path.join(os.path.dirname(__file__), 's7_pos.json'), 'w'))
print('ok', out[700], out[790])
