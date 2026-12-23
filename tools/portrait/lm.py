# 478 points on each face that shows one.
import mediapipe as mp, numpy as np, json
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
d=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path='dl/mp/face_landmarker.task'),num_faces=1,min_face_detection_confidence=.2,min_face_presence_confidence=.2))
from PIL import Image
out={}
for i in range(1,8):
    im=Image.open(f'w/{i}.png')
    r=None
    for box in ((0,0,3024,4032),(300,900,2700,3300),(600,1000,2300,2700),(500,600,2100,2500)):
        c=np.ascontiguousarray(np.array(im.crop(box))); r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=c))
        if r.face_landmarks: break
    if r.face_landmarks:
        w,h=box[2]-box[0],box[3]-box[1]; out[i]=[[box[0]+p.x*w,box[1]+p.y*h,p.z*w] for p in r.face_landmarks[0]]
    print(i,box if i in out else None, len(out.get(i,[])))
json.dump(out,open('w/lm.json','w'))
