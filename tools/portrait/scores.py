import mediapipe as mp, numpy as np, json
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
from PIL import Image, ImageOps
d=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path='dl/mp/face_landmarker.task'),num_faces=1,output_face_blendshapes=True,output_facial_transformation_matrixes=True,min_face_detection_confidence=.2,min_face_presence_confidence=.2))
out={}
for i in range(25,36):
    im=ImageOps.exif_transpose(Image.open(f'raw/{i}.jpg')).convert('RGB')
    for k in (1,.5,.25):
        a=np.array(im.resize((int(im.width*k),int(im.height*k)))); r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(a)))
        if r.face_landmarks: break
    if not r.face_landmarks: print(i,'none'); continue
    s={c.category_name:round(c.score,2) for c in r.face_blendshapes[0]}
    out[i]=dict(lm=[[p.x*im.width,p.y*im.height,p.z*im.width] for p in r.face_landmarks[0]],s=s)
    print(i,{k:v for k,v in s.items() if v>.12 and 'Look' not in k})
json.dump(out,open('w/scores.json','w'))
