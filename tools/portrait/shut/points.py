# the points of the face in the photographs with the eyes shut
import mediapipe as mp, numpy as np, json
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
from PIL import Image, ImageOps
d=V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path='dl/mp/face_landmarker.task'),num_faces=1,output_face_blendshapes=True,min_face_detection_confidence=.2,min_face_presence_confidence=.2))
out={}
for i in range(36,43):
    im=Image.open(f'raw/{i}.jpg'); ex=im.getexif().get_ifd(0x8769); im=ImageOps.exif_transpose(im).convert('RGB')
    for k in (1,.5,.25):
        a=np.array(im.resize((int(im.width*k),int(im.height*k)))); r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(a)))
        if r.face_landmarks: break
    print(i,im.size,'35mm',ex.get(41989),'mm',ex.get(37386),'zoom',ex.get(41988),'found',bool(r.face_landmarks),{c.category_name:round(c.score,2) for c in r.face_blendshapes[0] if 'Blink' in c.category_name or c.score>.3} if r.face_landmarks else '')
    if r.face_landmarks: out[i]=[[p.x*im.width,p.y*im.height] for p in r.face_landmarks[0]]
json.dump(out,open('w/lm36.json','w'))
