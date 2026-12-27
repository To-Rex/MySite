# The folds a face makes when it moves, side by side: what the photograph of each has, finer than a centimetre and a half, that the skin at rest under the same flash would not.
from showfit import *; from scipy.ndimage import gaussian_filter, map_coordinates, minimum_filter; from scipy.spatial import cKDTree; from free import path,l
S=512; lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); WHO={'broad':'28','laugh':'29','bared':'25'}
HF_=tri(F4[FACE]).astype(np.int64); FT=tri(T4[FACE]).astype(np.int64); uv=np.stack([UV[:,0]*S,S-UV[:,1]*S],-1); t_,b_,c_,_=raster(uv,np.zeros(len(uv)),FT,S,S); on=t_>=0; tt=HF_[t_[on]]; w=np.stack([1-b_[on]-c_[on],b_[on],c_[on]],-1)
at=np.load('w/atlas.npz')['face'].astype(np.float32); at=gaussian_filter(at,(2,2,0))[2::4,2::4]; alb=at@np.float32([.4,.5,.1]); Pr=(G[tt]*w[...,None]).sum(1)
lid=np.concatenate([L['up'][0],L['up'][1],L['lo'][0],L['lo'][1]]).astype(int); farlid=cKDTree(G[lid]).query(Pr)[0]
def poly(vs): return np.array(path(l(*vs)))
lipc=cKDTree(G[np.concatenate([poly((48,49,50,51,52,53,54,55,56,57,58,59,48)),poly((60,61,62,63,64,65,66,67,60))])]).query(Pr)[0]; brow=cKDTree(G[np.concatenate([poly((17,18,19,20,21)),poly((22,23,24,25,26))])]).query(Pr)[0]; nost=cKDTree(G[np.array(L68)[31:36]]).query(Pr)[0]
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
spot=G[l(54)[0]]+[.75,-.95,-.3]; browy=np.interp(Pr[:,0],G[np.array(L68)[17:27]][:,0],G[np.array(L68)[17:27]][:,1])
keep=sm(.3,.6,farlid)*sm(.45,1.,lipc)*sm(.55,1.,brow)*sm(.9,1.4,nost)*np.where(np.abs(Pr[:,0])<1.6,sm(7.3,6.6,Pr[:,1]),sm(-.2,-.7,Pr[:,1]-browy))*sm(4.,6.,Pr[:,2])*sm(-7.6,-6.4,Pr[:,1])*sm(.55,.95,np.linalg.norm(Pr-spot,axis=1))*np.maximum(sm(1.7,2.4,np.abs(Pr[:,0])),sm(3.2,4.2,Pr[:,1]))
tiles=[]
def soft(a,m,s): return gaussian_filter(a*m,s)/np.maximum(gaussian_filter(m,s),.03)
for k,v in WHO.items():
    q=F['cam_'+v]; X=face(v); r=Ro.from_rotvec(q[:3]).as_matrix(); Y=X@r.T+q[3:6]; z=-Y[:,2]; P=np.stack([1512+q[6]*1000*Y[:,0]/z,2016-q[6]*1000*Y[:,1]/z],-1); N=normals(X[:11248],np.concatenate([HF_,tri(F4[BACK])]))
    ph=np.asarray(ImageOps.exif_transpose(Image.open(f'raw/{v}.jpg')).convert('RGB')).astype(np.float32)/255; ph=lin(ph)@np.float32([.4,.5,.1]); step=np.linalg.norm(np.diff(P[HF_[:,:2]],axis=1)[:,0],axis=1).mean()/np.linalg.norm(np.diff(uv[FT[:,:2]],axis=1)[:,0],axis=1).mean(); ph=gaussian_filter(ph,step*.6)
    p=(P[tt]*w[...,None]).sum(1); d=(z[tt]*w).sum(1); n=(N[tt]*w[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; pos=(X[tt]*w[...,None]).sum(1); eye=-r.T@q[3:6]; e=eye-pos; e/=np.linalg.norm(e,axis=1,keepdims=True); f=(n*e).sum(1)
    *_,Z=raster(P*.25,z,T0.astype(np.int64),756,1008); j=np.clip((p*.25).astype(int),0,[755,1007]); see=(d<Z[j[:,1],j[:,0]]+.25)*sm(.2,.45,f); I=map_coordinates(ph,[p[:,1]-.5,p[:,0]-.5],order=1,mode='nearest'); burnt=sm(.75,.5,I)
    R=np.zeros((S,S),np.float32); M=np.zeros((S,S),np.float32); R[on]=np.log(I+.01)-np.log(alb[on]*np.clip(f,.15,1)/d**2*1200+.01); M[on]=see*burnt*keep; M=minimum_filter(M,3)
    D_=soft(R,M,.9)-soft(R,M,15); D_=np.clip(D_,-.7,.35)*np.clip(gaussian_filter(M,6)*1.6-.45,0,1); print(k,'texel is %.1f px of the photograph'%step,'spread',D_[M>.5].std().round(3),np.percentile(D_[M>.5],[1,99]).round(2)); tiles.append(D_)
# ---- and the lines across a forehead when the brows go up, which no photograph shows of this person: drawn, and faint
def lines():
    x,y=Pr[:,0],Pr[:,1]; over=y-np.interp(0,G[np.array(L68)[17:27]][:,0],G[np.array(L68)[17:27]][:,1]); D=np.zeros(len(Pr)); rng=np.random.default_rng(5)
    for h,deep,half in ((1.25,.13,1.7),(1.85,.2,2.9),(2.5,.17,2.6),(3.1,.1,2.)):
        a,b,c=rng.uniform(0,6,3); off=over-h-.1*np.cos(x*.75)+.05*np.sin(x*1.9+a)-.02*np.sin(x*5.1+b)
        D+=deep*(.72+.28*np.sin(x*2.3+c))*sm(half+.9,half-.5,np.abs(x-rng.uniform(-.3,.3)))*(.45*np.exp(-((np.abs(off)-.17)/.1)**2)-np.exp(-(off/.05)**2))
    out=np.zeros((S,S),np.float32); out[on]=D*sm(4.,6.,Pr[:,2]); return gaussian_filter(out,.5)
tiles.append(lines())
A=np.concatenate(tiles,1); im=np.clip(np.round(160+A*200),0,255).astype(np.uint8); Image.fromarray(im).save('w/folds.png'); Image.fromarray(im).convert('RGB').save('w/folds.webp',quality=72,method=6); import os; print('folds',os.path.getsize('w/folds.webp')//1024,'KB'); import shutil; shutil.copy('w/folds.webp','../../src/assets/men/folds.webp')
