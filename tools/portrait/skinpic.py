# The picture for the hands, the forearms and the foot of the neck: MakeHuman's CC0 skin, in this person's own colour.
import glob,os
from bake import *
from PIL import Image
from scipy.ndimage import map_coordinates,gaussian_filter
from pack import rim
MH=os.environ.get('MH','dl/mh/'); smooth=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
def skin_picture():
    """Two halves over a band: a hand, a forearm, and the foot of the neck rolled out."""
    at=np.load('w/atlas.npz'); face=at['face'].astype(float); src=Image.open(glob.glob(MH+'cl/skin_young_asian_male/*.png')[0]).convert('RGB'); s=src.size[0]; lin=lambda im:(np.array(im).astype(float)/255)**2.2
    hand=lin(src.crop((int(.361*s),int((1-.197)*s),int(.554*s),int((1-.012)*s))).resize((512,512),Image.LANCZOS)); arm=lin(src.crop((int(.009*s),int((1-.898)*s),int(.267*s),int((1-.725)*s))).resize((512,512),Image.LANCZOS))
    f_,t_=tri(F4[FACE]).reshape(-1),tri(T4[FACE]).reshape(-1); m=(X3[f_,1]<-7.5)&(X3[f_,1]>-12.5)&(X3[f_,2]>-2); u=UV[t_[m]]; H=face.shape[0]; c=np.stack([map_coordinates(gaussian_filter(face[...,k],6),[H-u[:,1]*H-.5,u[:,0]*H-.5],order=1) for k in range(3)],-1); th=np.arctan2(X3[f_[m],0],X3[f_[m],2]+.2); neck=np.median(c,0); print('neck colour',neck.round(3))
    gain=lambda im,tone:im*(neck*tone/np.median(im.reshape(-1,3)[(im.reshape(-1,3).max(1)<.9)],0)); hand=gain(hand,.9); arm=gain(arm,.92)
    # The foot of the neck goes on in the colour the head's own skin has where it ends, and is one colour a hand lower.
    B=np.load('w/built.npz'); lit=lin(Image.open('w/skin.png')); u=B['U']; h_,w_=lit.shape[:2]; c=np.stack([map_coordinates(gaussian_filter(lit[...,k],5),[u[:,1]*h_-.5,u[:,0]*w_-.5],order=1,mode='nearest') for k in range(3)],-1); edge=rim(B['P'],B['idx'],c); a=(np.arange(1024)+.5)/1024*2*np.pi-np.pi; low=edge[np.abs(a)<1.2,1:].mean(0); print('at the edge',edge[::128].round(3).tolist(),'below',low.round(3))
    band=np.zeros((256,1024,3)); r=np.random.default_rng(2); y=-31+20*(255.5-np.arange(256))[:,None]/256; k=smooth(5.5,0,edge[None,:,0]-y)[...,None]; g=sum(gaussian_filter(r.normal(0,1,(256,1024)),(q,q),mode=('nearest','wrap'))*q*w_ for q,w_ in ((.7,.05),(2,.05),(9,.06)))[...,None]; band[:]=(edge[None,:,1:]*k+low*(1-k))*(1+g*np.array([.8,1.,1.1]))
    A=np.concatenate([np.concatenate([hand,arm],1),band],0); return Image.fromarray(((A.clip(0,1)**(1/2.2))*255).round().astype(np.uint8))
if __name__=='__main__': im=skin_picture(); im.save('../../src/assets/men/wear/skin.webp',quality=86,method=6); im.save('w/skinpic.png')
