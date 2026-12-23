# Blends the photographs, unlit, into the head's two charts: the face (2048) and the back of the head (1024).
import time
from bake import *
from scipy.ndimage import gaussian_filter, zoom, median_filter
from PIL import Image
t0=time.time(); l=np.load('w/light.npz'); ps[4]=torch.tensor(l['p4']); XV[4]=X3; S_={v:l[f's{v}'] for v in (3,4,5,7)}
def down(a): a=gaussian_filter(a,(1,1)+(0,)*(a.ndim-2)); return a[::2,::2]
def up(a,s): b=np.repeat(np.repeat(a,2,0),2,1)[:s[0],:s[1]]; return gaussian_filter(b,(1,1)+(0,)*(a.ndim-2))
def fill(c,m):
    """Push-pull: what no photograph saw takes the colour round it."""
    P=[(c*m[...,None],m)]
    while P[-1][0].shape[0]>2: a,w=P[-1]; a,w=down(a),down(w); g=np.minimum(1,w*3)/np.maximum(w,1e-6); P.append((a*g[...,None],w*g))
    o=P[-1][0]/np.maximum(P[-1][1],1e-6)[...,None]
    for a,w in P[-2::-1]: o=a+up(o,a.shape)*(1-w)[...,None]
    return o
def blend(cs,ws,levels=6):
    """Multi-band: broad colour is mixed broadly and pores are not."""
    tot=sum(ws)+1e-6; ws=[w/tot for w in ws]; out=None; G=[(c,w) for c,w in zip(cs,ws)]; bands=[]
    for i in range(levels):
        nx=[(down(c),down(w)) for c,w in G]; den=sum(w for _,w in G)+1e-6; bands.append(sum((c-up(d_,c.shape))*w[...,None] for (c,w),(d_,_) in zip(G,nx))/den[...,None]); G=nx
    den=sum(w for _,w in G)+1e-6; o=sum(c*w[...,None] for c,w in G)/den[...,None]
    for b_ in bands[::-1]: o=up(o,b_.shape)+b_
    return o
GAIN={3:np.ones(3)}
def unshine(c,m):
    """Takes the shine off: nothing on skin is much brighter than the skin round it."""
    l_=c@[.3,.55,.15]; mean=gaussian_filter(l_*m,24)/np.maximum(gaussian_filter(m*1.,24),1e-3); g=np.where(l_>mean*1.18,(mean*1.18+(l_-mean*1.18)*.25)/np.maximum(l_,1e-4),1); return c*g[...,None]
def chart(part,uvp,S,pref,first):
    tx=Texels(part,uvp,S); cs=[];ws=[]
    base=None
    for v,g_ in pref:
        c,f,_=look(tx,XV[v],v,ps); s=np.clip(tx.at(S_[v][:,None])[:,0],.42,1.9)**.85; lum=c@[.3,.55,.15]; y=tx.at(X3)[:,1]
        cloth=(y<-5.5)&(lum<.05); f=np.where(cloth,0,f); c=c/s[:,None]; w=g_(tx.at(X3),f)*(1 if v!=4 else (c[:,0]>c[:,2]*1.02)|(lum<.06))*np.clip((f-.12)/.88,0,1)**2.5
        I=np.zeros((S,S,3)); I[tx.on]=c; I=unshine(I,tx.on)*(GAIN[v] if v==pref[0][0] and v in GAIN else 1); Wm=np.zeros((S,S)); Wm[tx.on]=w; Wm=np.minimum(Wm,gaussian_filter(Wm,3)*1.0) 
        cs.append(I); ws.append(Wm)
    # one white balance: the others are brought to the first by the skin both see
    for k in range(1,len(cs)):
        if pref[k][0] in GAIN: cs[k]*=GAIN[pref[k][0]]; continue
        m=(ws[0]>.02)&(ws[k]>.02)&(cs[0].sum(-1)>.45)&(cs[k].sum(-1)>.45)
        if m.sum()>500: g_=np.median(cs[0][m],0)/np.median(cs[k][m],0); 
        else: g_=np.ones(3)
        print('view',pref[k][0],'balance',g_.round(2),m.sum()); GAIN[pref[k][0]]=g_; cs[k]*=g_
    cs=[fill(c,np.clip(w*50,0,1)) for c,w in zip(cs,ws)]
    o=blend(cs,ws); cov=np.clip(sum(ws)*30,0,1); o=fill(np.clip(o,0,2),cov); return o,cov,tx
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
front=lambda q,f:sm(7.6,5.2,np.abs(q[:,0]))*sm(-8,-6,q[:,1])+1e-3
side=lambda s:(lambda q,f:np.maximum(sm(3.2,6.4,q[:,0]*s),.04*sm(.6,1.6,q[:,0]*s)))
crown=lambda q,f:.5*sm(2,5,q[:,2])*sm(4,7,q[:,1])
rear=lambda q,f:.05*sm(1.5,-1,q[:,2])*sm(-7.5,-5,q[:,1])
back=lambda q,f:sm(0,-4,q[:,2])*.6
face,cf,tx=chart(tri(F4[FACE]),UV[tri(T4[FACE])],2048,[(3,front),(7,side(1)),(5,side(-1)),(4,rear)],None); print('face',round(time.time()-t0,1))
skin=np.median(face[(cf>.9)&(face.sum(-1)>.6)],0); print('skin',skin.round(3))
bk,cb,txb=chart(tri(F4[BACK]),UV[tri(T4[BACK])]-[1,0],1024,[(7,side(1)),(5,side(-1)),(4,back),(3,crown)],skin); print('back',round(time.time()-t0,1))
# where nothing was seen: the neck's own colour rather than the stubble's beside it, and the neck's own grain
def finish(o,cov,t,seed):
    q=np.zeros(o.shape); q[t.on]=t.at(X3); un=gaussian_filter(1-cov,10); k=un*sm(1.5,-1,abs(q[...,0])-3)*sm(-5.2,-6.5,q[...,1]); tone=gaussian_filter(o,(30,30,0)); goal=np.array(skin)*[.93,.92,.9]; o=o*(1-.75*k[...,None])+goal*.75*k[...,None]
    g_=face[1500:1756,120:376].mean(-1); g_=g_/gaussian_filter(g_,12)-1; r=np.random.default_rng(seed); S=o.shape[0]; T_=np.tile(np.block([[g_,g_[:,::-1]],[g_[::-1],g_[::-1,::-1]]]),(S//512+1,)*2)[:S,:S]; return o*(1+.18*T_*un)[...,None]
face=finish(face,cf,tx,1)
from ear import make
earness=make(X3,normals(X3,Tall),np.unique(Tall))
def behind(o,t):
    """The backs of the ears, seen only against the light: the colour of their fronts, with the light and dark of what was seen."""
    q=np.zeros(o.shape); q[t.on]=t.at(X3); n=np.zeros(o.shape); n[t.on]=t.at(normals(X3,Tall)); e=earness(q); fr=(e>.8)&(n[...,2]>.35)&(o.sum(-1)>.3); tone=np.median(o[fr],0) if fr.sum()>500 else np.array(skin); w=(e*sm(.3,-.1,n[...,2]))[...,None]; l_=np.clip((o@[.3,.55,.15])/(tone@[.3,.55,.15]),.75,1.15)[...,None]; l_=gaussian_filter(l_,(6,6,0)); print('ear',tone.round(3)); return o*(1-w)+tone*1.12*l_*w
face=behind(face,tx); bk=behind(bk,txb)
def collar(o,t):
    """Down by the collar the photographs saw wool, and behind, light from the wrong side: the neck's own colour there, keeping what is fine on it."""
    q=np.zeros(o.shape); q[t.on]=t.at(X3); z=np.clip(q[...,2],-6.6,6.6); b_=-8.5-.3615*z-.0343*z*z-q[...,1]; lum=o@[.3,.55,.15]; S=o.shape[0]
    m_=(np.abs(q).sum(-1)>0)*1.; low=np.stack([gaussian_filter(o[...,c]*m_,S/85)/np.maximum(gaussian_filter(m_,S/85),.05) for c in range(3)],-1); tone=np.array(skin)*[1.13,1.19,1.12]; back_=sm(-2.6,-4.6,q[...,1])*sm(2.5,-.5,q[...,2])*.8*sm(.03,.11,gaussian_filter(lum,S/300)); k=np.maximum(sm(-2.6,-1.1,b_),back_)*(q[...,1]<-2)
    fine=np.clip(lum/np.maximum(low@[.3,.55,.15],.02),.75,1.2); fine=1+(fine-1)*sm(-.9,-2,b_)
    m=(np.abs(q).sum(-1)>0)*1.; k=(gaussian_filter(k*m,S/400)/np.maximum(gaussian_filter(m,S/400),.05))[...,None]; o=o*(1-k)+tone*fine[...,None]*k; ax=np.abs(q[...,0]); h=(sm(4.5,5.3,q[...,1])*(1-earness(q))*sm(5.6,6.1,ax)*sm(-6,-5,q[...,2])*sm(2.2,1.2,q[...,2]))[...,None]; return o*(1-h)+np.minimum(o,np.array([.045,.038,.034]))*h
face=collar(face,tx); bk=collar(bk,txb)
hz=np.zeros((1024,1024,3)); hz[txb.on]=txb.at(X3); lum=bk@[.3,.55,.15]; dark=sm(.14,.05,lum)*sm(-7.,-5.,hz[...,1]); bk=bk*(1-dark[...,None])+np.minimum(lum,.05)[...,None]*np.array([1.05,.97,.9])*dark[...,None]
# where the two charts meet they must be one colour: half the difference to each, fading as it goes from the seam
vf=set(np.unique(tri(F4[FACE]))); seam=np.array(sorted(vf&set(np.unique(tri(F4[BACK]))))); fv=tri(F4[FACE]).reshape(-1); ft=tri(T4[FACE]).reshape(-1); bv=tri(F4[BACK]).reshape(-1); bt=tri(T4[BACK]).reshape(-1)
def at_seam(o,v_,t_,S,du):
    lo=np.stack([gaussian_filter(o[...,c],S/256) for c in range(3)],-1); f=dict(zip(v_,t_)); u=np.array([UV[f[i]] for i in seam])-[du,0]; return np.stack([map_coordinates(lo[...,c],[S-u[:,1]*S-.5,u[:,0]*S-.5],order=1,mode='nearest') for c in range(3)],-1)
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
a_=at_seam(face,fv,ft,2048,0); b_=at_seam(bk,bv,bt,1024,1); lg=np.log(np.maximum(b_,.01)/np.maximum(a_,.01)); ok=(a_.sum(-1)>.12)&(b_.sum(-1)>.12); lg=np.clip(lg,-.6,.6)*ok[:,None]; T3=cKDTree(X3[seam]); print('seam',len(seam),np.abs(lg).mean().round(3))
def mend(o,t,sg):
    d,i=T3.query(t.at(X3),k=12); w=1/(d+.08)**2; c=(lg[i]*w[...,None]).sum(1)/w.sum(1)[:,None]; o=o.copy(); o[t.on]*=np.exp(sg*.5*c*sm(3.2,0,d[:,0])[:,None]); return o
face=mend(face,tx,1); bk=mend(bk,txb,-1)
np.savez_compressed('w/atlas.npz',face=face.astype(np.float16),cf=cf.astype(np.float16),back=bk.astype(np.float16),cb=cb.astype(np.float16))
sv=lambda a,f:Image.fromarray((np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)).save(f)
sv(face,'w/face.png'); sv(bk,'w/back.png')
