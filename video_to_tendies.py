# Python 3, video_to_tendies.py, needs ffmpeg/ffprobe in PATH. Target: Nugget PosterBoard (iOS 17+/18 lock screen).
# Reproduces Nugget 5.2 "Export Video" (src/controllers/video_handler.py create_caml +
# src/tweaks/posterboard/posterboard_tweak.py create_video_loop_files, commit 26e0c50)
# with its defaults: loop_video=True, reverse_video=False, use_foreground=False, calculationMode='linear'.
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid

FRAME_LIMIT = 400  # Nugget refuses more frames unless "ignore frame limit" is set
WALLPAPER_DIR = "9183.Custom-810w-1080h@2x~ipad.wallpaper"
FLOATING_CA = "9183.Custom_Floating-810w-1080h@2x~ipad.ca"
BACKGROUND_CA = "9183.Custom_Background-810w-1080h@2x~ipad.ca"

CAML_HEAD = """<?xml version="1.0" encoding="UTF-8"?>

<caml xmlns="http://www.apple.com/CoreAnimation/1.0">
  <CALayer allowsEdgeAntialiasing="1" allowsGroupOpacity="1" bounds="0 0 {w} {h}" contentsFormat="RGBA8" cornerCurve="circular" hidden="0" name="_FLOATING" position="{cx} {cy}">
    <sublayers>
      <CATransformLayer allowsEdgeAntialiasing="1" allowsGroupOpacity="1" allowsHitTesting="1" bounds="0 0 {w} {h}" contentsFormat="RGBA8" cornerCurve="circular" name="Chip" position="{cx} {cy}">
\t<sublayers>
\t  <CALayer allowsEdgeAntialiasing="1" allowsGroupOpacity="1" bounds="0 0 {w} {h}" contentsFormat="RGBA8" cornerCurve="circular" name="CALayer1" position="{cx} {cy}">
\t    <contents type="CGImage" src="assets/0.jpg"/>
\t    <animations>
\t      <animation type="CAKeyframeAnimation" calculationMode="{mode}" keyPath="contents" beginTime="1e-100" duration="{dur}" removedOnCompletion="0" repeatCount="inf" repeatDuration="0" speed="1" timeOffset="0" autoreverses="{rev}">
\t\t<values>
"""

CAML_TAIL = """\t\t</values>
\t      </animation>
\t    </animations>
\t  </CALayer>
\t</sublayers>
      </CATransformLayer>
    </sublayers>
    <states>
      <LKState name="Locked">
\t<elements/>
      </LKState>
      <LKState name="Unlock">
\t<elements/>
      </LKState>
      <LKState name="Sleep">
\t<elements/>
      </LKState>
    </states>
    <stateTransitions>
      <LKStateTransition fromState="*" toState="Unlock">
\t<elements/>
      </LKStateTransition>
      <LKStateTransition fromState="Unlock" toState="*">
\t<elements/>
      </LKStateTransition>
      <LKStateTransition fromState="*" toState="Locked">
\t<elements/>
      </LKStateTransition>
      <LKStateTransition fromState="Locked" toState="*">
\t<elements/>
      </LKStateTransition>
      <LKStateTransition fromState="*" toState="Sleep">
\t<elements/>
      </LKStateTransition>
      <LKStateTransition fromState="Sleep" toState="*">
\t<elements/>
      </LKStateTransition>
    </stateTransitions>
  </CALayer>
</caml>
"""

INDEX_XML = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>assetManifest</key>
\t<string>assetManifest.caml</string>
\t<key>documentHeight</key>
\t<real>{h}</real>
\t<key>documentResizesToView</key>
\t<true/>
\t<key>documentWidth</key>
\t<real>{w}</real>
\t<key>dynamicGuidesEnabled</key>
\t<true/>
\t<key>geometryFlipped</key>
\t<false/>
\t<key>guidesEnabled</key>
\t<true/>
\t<key>interactiveMouseEventsEnabled</key>
\t<true/>
\t<key>interactiveShowsCursor</key>
\t<true/>
\t<key>interactiveTouchEventsEnabled</key>
\t<false/>
\t<key>loopEnd</key>
\t<real>0.0</real>
\t<key>loopStart</key>
\t<real>0.0</real>
\t<key>loopingEnabled</key>
\t<false/>
\t<key>multitouchDisablesMouse</key>
\t<false/>
\t<key>multitouchEnabled</key>
\t<false/>
\t<key>presentationMouseEventsEnabled</key>
\t<true/>
\t<key>presentationShowsCursor</key>
\t<true/>
\t<key>presentationTouchEventsEnabled</key>
\t<false/>
\t<key>rootDocument</key>
\t<string>main.caml</string>
\t<key>savesWindowFrame</key>
\t<false/>
\t<key>scalesToFitInPlayer</key>
\t<true/>
\t<key>showsTouches</key>
\t<true/>
\t<key>snappingEnabled</key>
\t<true/>
\t<key>timelineMarkers</key>
\t<string>[(null)]</string>
\t<key>touchesColor</key>
\t<string>1 1 0 0.8</string>
\t<key>unitsInPixelsInPlayer</key>
\t<true/>
</dict>
</plist>
"""


def probe(video: str) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
         "-show_entries", "stream=width,height,nb_read_frames,r_frame_rate:format=duration",
         "-of", "json", video],
        check=True, capture_output=True, text=True).stdout
    data = json.loads(out)
    s = data["streams"][0]
    num, den = (int(x) for x in s["r_frame_rate"].split("/"))
    return {"width": int(s["width"]), "height": int(s["height"]),
            "frames": int(s["nb_read_frames"]), "fps": num / den,
            "duration": float(data["format"]["duration"])}


def pick_fps(src_fps: float, duration: float, limit: int) -> float:
    if src_fps * duration <= limit:
        return src_fps
    for fps in (24, 20, 15, 12, 10):
        if fps * duration <= limit:
            return float(fps)
    raise SystemExit(f"video too long: {duration:.2f}s does not fit {limit} frames even at 10 fps; trim it")


def build(video: str, template_dir: str, out_path: str, fps: float | None, reverse: bool, mode: str) -> str:
    info = probe(video)
    target_fps = fps if fps else pick_fps(info["fps"], info["duration"], FRAME_LIMIT)

    work = tempfile.mkdtemp()
    try:
        root = os.path.join(work, f"Nugget-Export-{uuid.uuid4()}")
        desc = os.path.join(root, "descriptor", "VideoCAML")
        shutil.copytree(template_dir, desc)
        ca_dir = os.path.join(desc, "versions", "1", "contents", WALLPAPER_DIR, BACKGROUND_CA)
        assets = os.path.join(ca_dir, "assets")
        os.makedirs(assets)

        vf = f"fps={target_fps}" if target_fps != info["fps"] else "null"
        subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vf", vf, "-start_number", "0",
                        "-q:v", "2", os.path.join(assets, "%d.jpg")], check=True)

        frames = sorted((int(f[:-4]) for f in os.listdir(assets) if f.endswith(".jpg")))
        if not frames or frames != list(range(len(frames))):
            raise SystemExit("frame extraction produced a non-contiguous sequence")
        if len(frames) > FRAME_LIMIT:
            raise SystemExit(f"{len(frames)} frames > {FRAME_LIMIT}; pass a lower --fps")

        w, h = info["width"], info["height"]
        duration = len(frames) / target_fps
        with open(os.path.join(ca_dir, "main.caml"), "w", newline="\n") as caml:
            caml.write(CAML_HEAD.format(w=w, h=h, cx=int(w / 2), cy=int(h / 2), mode=mode,
                                        dur=duration, rev=1 if reverse else 0))
            for i in frames:
                caml.write(f'\t\t\t<CGImage src="assets/{i}.jpg"/>\n')
            caml.write(CAML_TAIL)
        with open(os.path.join(ca_dir, "index.xml"), "w", newline="\n") as idx:
            idx.write(INDEX_XML.format(w=w, h=h))

        base = os.path.splitext(out_path)[0]
        archive = shutil.make_archive(base, "zip", root)
        os.replace(archive, out_path)
        print(f"{out_path}: {len(frames)} frames @ {target_fps:g} fps, {duration:.3f}s, {w}x{h}")
        return out_path
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Video -> Nugget PosterBoard .tendies (looping CAML wallpaper)")
    ap.add_argument("video")
    ap.add_argument("-o", "--output", required=True, help="output .tendies path")
    ap.add_argument("--template", required=True, help="path to Nugget files/posterboard/VideoCAML")
    ap.add_argument("--fps", type=float, default=None, help="override frame rate (default: source, reduced to fit 400 frames)")
    ap.add_argument("--reverse", action="store_true", help="autoreverses=1 (ping-pong loop)")
    ap.add_argument("--mode", choices=("linear", "discrete"), default="linear")
    a = ap.parse_args()
    if not os.path.isfile(os.path.join(a.template, "com.apple.posterkit.provider.descriptor.identifier")):
        sys.exit("template dir is not Nugget's VideoCAML descriptor")
    build(a.video, a.template, a.output, a.fps, a.reverse, a.mode)


if __name__ == "__main__":
    main()
