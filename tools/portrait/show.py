# Clay pictures of the moved head, and the parts it is made of (G at rest, D the shapes, NM their names).
import sys; from expr import *; from PIL import Image, ImageOps
L=np.load('w/living.npz',allow_pickle=True); G=L['G']; NM=list(L['names']); D=L['D'].astype(float); HF=tri(F4[:11144]); SM=L['SM']; TF=L['TF']; GF=L['GF']
T=np.concatenate([HF,SM,TF,GF]); COL=np.concatenate([np.tile([225,205,190],(len(HF),1)),np.tile([150,70,70],(len(SM),1)),np.tile([240,235,215],(len(TF),1)),np.tile([215,110,110],(len(GF),1))]).astype(float)
def body(w):
    X=G.copy()
    for k,v in w.items():
        for q in ([k] if k in NM else [k+'_L',k+'_R']): X=X+v*D[NM.index(q)]
    for sd in 'LR':
        b=w.get('eyeBlink',0)+w.get('eyeBlink_'+sd,0)
        if b: X=X+4*b*(1-b)*D[NM.index('eyeHalf_'+sd)]
    return X
EY=json.loads(str(np.load('w/head.npz')['eyes'])); import trimesh; sph=trimesh.creation.icosphere(4,1.5)
def withballs(X): V=[X]; F=[T]; C=[COL]; n=len(X);
def draw(X,P,z,W,H,Rv,light=(.35,.45,.82)):
    V=X; N=normals(V,T); t,b,c,_=raster(P,z,T.astype(np.int64),W,H); on=t>=0; tt=T[t[on]]; w=np.stack([1-b[on]-c[on],b[on],c[on]],-1); nn=((N@Rv.T)[tt]*w[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; im=np.full((H,W,3),30,np.uint8); l_=np.clip(nn@np.array(light),0,1)*.85+.12; im[on]=(COL[t[on]]*l_[:,None]).clip(0,255); return im
def balls(X):
    global T,COL
    n=len(X); V=[X]; F=[T0]; C=[COL0]
    for e in EY: V.append(sph.vertices+np.array(e['center'])); F.append(sph.faces+n); r=np.hypot(sph.vertices[:,0],sph.vertices[:,1]-.12)[sph.faces].mean(1); C.append(np.where(((r<.55)&(sph.vertices[sph.faces][:,:,2].mean(1)>0))[:,None],[60,40,30],[250,250,250])); n+=len(sph.vertices)
    T=np.concatenate(F).astype(np.int64); COL=np.concatenate(C).astype(float); return np.concatenate(V)
T0,COL0=T,COL
def ortho(X,yaw,pitch,sc,W,H,c): a,e=np.radians([yaw,pitch]); r=np.array([np.cos(a),0,-np.sin(a)]); n=np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); R_=np.stack([r,np.cross(n,r),n]); Y=(X-np.array(c))@R_.T; return draw(X,np.stack([W/2+Y[:,0]*sc,H/2-Y[:,1]*sc],-1),-Y[:,2],W,H,R_)
