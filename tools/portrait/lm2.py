# The same points on the later photographs, one of which lies on its side.
import mediapipe as mp, numpy as np, json
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
from PIL import Image
d=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path='dl/mp/face_landmarker.task'),num_faces=1,min_face_detection_confidence=.2,min_face_presence_confidence=.2))
out={}
for i in range(8,24):
    im=Image.open(f'w/{i}.png'); turned=i==23
    if turned: im=im.rotate(-90,expand=True)
    w0,h0=im.size; r=None
    for a,b,c,e in ((0,0,1,1),(.1,.2,.9,.95),(-.3,-.3,1.3,1.3),(.15,.15,.85,.85)):
        box=(int(a*w0),int(b*h0),int(c*w0),int(e*h0)); cr=np.ascontiguousarray(np.array(im.crop(box))); r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cr))
        if r.face_landmarks: break
    if r.face_landmarks:
        w,h=box[2]-box[0],box[3]-box[1]; q=[[box[0]+p.x*w,box[1]+p.y*h] for p in r.face_landmarks[0]]
        if turned: q=[[y,w0-x] for x,y in q]
        out[i]=q
    print(i,len(out.get(i,[])))
json.dump(out,open('w/lm2.json','w'))
