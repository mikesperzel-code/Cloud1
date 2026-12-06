import sys, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k=Kokoro("tts/kokoro-v1.0.onnx","tts/voices-v1.0.bin")
voice=sys.argv[1] if len(sys.argv)>1 else "am_michael"
lines=[
 ("hook","You jump into a hole that goes straight through the Earth."),
 ("freeze","Freeze. With no air in the way, you'd keep speeding up for nineteen minutes."),
 ("speed","By the center, you're flying at about thirty thousand kilometers per hour. And you're weightless."),
 ("heat","All around you, the core is about as hot as the surface of the Sun."),
 ("pop","Thirty-eight minutes after you jumped, you pop out on the other side. For one second."),
 ("back","Then you fall back in. Forever."),
 ("twist","One catch: dig it anywhere but pole to pole, and Earth's spin slams you into the wall."),
 ("real","The deepest hole we ever dug? Twelve kilometers. Not even one percent of the way. So... would you jump?"),
]
out=[];meta=[];t=0;sr=24000
for key,txt in lines:
    a,sr=k.create(txt,voice=voice,speed=1.12,lang="en-us")
    # trim silence
    th=0.01*np.abs(a).max(); idx=np.where(np.abs(a)>th)[0]; a=a[max(0,idx[0]-200):idx[-1]+800]
    sf.write(f"ep/vo/{key}.wav",a,sr)
    meta.append({"key":key,"text":txt,"dur":len(a)/sr})
    print(key, round(len(a)/sr,2))
print("total", sum(m['dur'] for m in meta))
json.dump(meta,open("ep/vo/meta.json","w"),indent=1)
