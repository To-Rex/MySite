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
HOLE=np.zeros(len(X3)); HOLE[fit.NOSE]=1; HOLE[X3[:,1]>.9]=0
def unshine(c,m):
    """Takes the shine off: nothing on skin is much brighter than the skin round it."""
    l_=c@[.3,.55,.15]; mean=gaussian_filter(l_*m,24)/np.maximum(gaussian_filter(m*1.,24),1e-3); g=np.where(l_>mean*1.15,(mean*1.15+(l_-mean*1.15)*.1)/np.maximum(l_,1e-4),1); return c*g[...,None]
def chart(part,uvp,S,pref,first):
    tx=Texels(part,uvp,S); cs=[];ws=[]
    base=None
    for v,g_ in pref:
        c,f,_=look(tx,XV[v],v,ps); s=np.clip(tx.at(S_[v][:,None])[:,0],.42,1.9)**.85; lum=c@[.3,.55,.15]; y=tx.at(X3)[:,1]
        cloth=(y<-5.5)&(lum<.05); f=np.where(cloth,0,f); rim_=np.zeros((S,S)); rim_[tx.on]=(tx.at(HOLE[:,None])[:,0]>.5)&(lum<.075); f=np.where(gaussian_filter(rim_,2.)[tx.on]>.06,0,f)  # the dark of the nostrils stays out of their rims
        c=c/s[:,None]; w=g_(tx.at(X3),f)*(1 if v!=4 else (c[:,0]>c[:,2]*1.02)|(lum<.06))*np.clip((f-.12)/.88,0,1)**2.5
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
    g_=face[1500:1756,120:376].mean(-1); g_=g_/gaussian_filter(g_,12)-1; r=np.random.default_rng(seed); S=o.shape[0]; T_=np.tile(np.block([[g_,g_[:,::-1]],[g_[::-1],g_[::-1,::-1]]]),(S//512+1,)*2)[:S,:S]; return o*(1+.4*T_*un)[...,None]
face=finish(face,cf,tx,1)
from ear import make
earness=make(X3,normals(X3,Tall),np.unique(Tall))
def squarely(t):
    """How squarely each place is seen by the photograph taken from its own side."""
    x=t.at(X3)[:,0]; f=np.where(x>0,look(t,XV[7],7,ps)[1],look(t,XV[5],5,ps)[1]); F=np.zeros((t.S,t.S)); F[t.on]=f; return F
def even(o,t,m,s): return np.stack([gaussian_filter(o[...,c]*m,s)/np.maximum(gaussian_filter(m,s),.02) for c in range(3)],-1)
LUM=np.array([.3,.55,.15]); EAR_TONE=np.array([.405,.207,.143])
def sides(o,t,F,seed):
    """The jaw, the neck and the ears, which every photograph has in a light of its own: skin of one tone, keeping what is fine on it and most of what is broad; and where no photograph looked, behind the ears, that tone alone."""
    S=o.shape[0]; on=t.on*1.; q=np.zeros(o.shape); q[t.on]=t.at(X3); e=earness(q)*on; lum=o@LUM; ax=np.abs(q[...,0])
    soft=lambda z,s:gaussian_filter(z*on,s)/np.maximum(gaussian_filter(on,s),.02)  # as much at the edge of the chart as inside it, or the two charts meet in a line
    m=on*sm(.05,.1,lum)*(1-e); k=np.maximum(sm(4.6,6.2,ax),sm(-6.4,-7.8,q[...,1]+1.1*sm(4.2,2.6,ax)*sm(6,8,q[...,2])))*sm(.3,.8,soft(m,S/45))*(1-e); low=np.maximum(even(o,t,m,S/45),.02); o=o*(low/np.array(skin))**(-.68*k[...,None])
    g_=face0[1500:1756,120:376].mean(-1); g_=g_/gaussian_filter(g_,10)-1; r_=np.tile(np.block([[g_,g_[:,::-1]],[g_[::-1],g_[::-1,::-1]]]),(S//512+1,)*2)[:S,:S]*(S/2048)**.5
    see=sm(.1,.34,even(np.repeat(F[...,None],3,-1),t,on,S/500)[...,0]); hid=(1-see)*on
    # behind the ear, on the skull
    b_=hid*(1-e)*sm(4.2,5,ax)*sm(-4.6,-3.2,q[...,1])*sm(5.2,4.4,q[...,1])*sm(-6.4,-5.4,q[...,2])*sm(1.5,.5,q[...,2]); b_=np.clip(soft(b_,S/300),0,1)*on; o=o*(1-b_[...,None])+np.array(skin)*[1.06,1.07,1.03]*(1+.5*r_)[...,None]*b_[...,None]
    # the beard goes on over the edge of the chin and under it, where no photograph looks squarely
    u_=(sm(-7.3,-8.5,q[...,1])*sm(5.2,7.6,q[...,2])*sm(5.6,3.2,ax)*on)[...,None]; o=o*(1-u_*(1-np.array([.66,.73,.8])*(1+.9*r_)[...,None]))
    # by the hair at the temples the photographs mix hair into the skin, and it goes pale
    pale=(sm(3.6,5.2,ax)*sm(4.5,6.5,q[...,1])*sm(.07,.15,o@LUM)*.75)[...,None]*on[...,None]; o=o*(1-pale)+(o@LUM)[...,None]*np.array(skin)/(skin@LUM)*pale
    # all round the ear the photographs disagree, with a shine in front of it and its red shadow behind: the tone of the cheek there, and only what is fine
    lum=o@LUM; rg=(sm(2.1,1.35,((q[...,1]-.7)/4.4)**2+((q[...,2]+.1)/3.05)**2)*sm(4.8,5.6,ax)*on); ao_=np.zeros(o.shape[:2]); ao_[t.on]=t.at(l['ao'][:,None])[:,0]; rg=rg*np.maximum(sm(.3,.55,ao_),hid)*(1-see*sm(1.05,.75,((q[...,1]-.9)/4)**2+((q[...,2]+.6)/1.95)**2)); m=on*sm(.05,.1,lum)*(1-e); lo_=np.maximum(even(o,t,m,S/130),.02); rg=(np.clip(soft(rg,S/200),0,1)*sm(.25,.7,soft(m,S/130)))[...,None]; o=o*(1-rg)+np.array(skin)*[1.03,1.04,1.02]*np.clip(lum/np.maximum(lo_@LUM,.02),.45,1.15)[...,None]*rg; lum=o@LUM
    # the ear: one colour, the light and shade of the photograph halved, the colour of its shade not kept
    em=on*(e>.3); mid=np.maximum(even(np.repeat(lum[...,None],3,-1),t,em,S/400)[...,0],.01); ref=np.median(mid[(em>0)&(see>.8)]) if ((em>0)&(see>.8)).sum()>400 else skin@LUM; fine=np.clip(lum/mid,.8,1.2); own=np.clip(o/np.maximum(lum,.01)[...,None]*(EAR_TONE@LUM),0,1); front=(EAR_TONE*.62+own*.38)*(np.clip(mid/ref,.05,1.08)**.5*fine)[...,None]
    rear_=EAR_TONE*[1.,.95,.94]*(1+.45*r_)[...,None]; w=np.clip(soft(hid,S/700),0,1)[...,None]; ec=front*(1-w)+rear_*w; print('ear seen',round(float(see[em>0].mean()),2)); return o*(1-e[...,None])+ec*e[...,None]
face0=face; face=sides(face,tx,squarely(tx),3); bk=sides(bk,txb,squarely(txb),4)
def collar(o,t):
    """Down by the collar the photographs saw wool, and behind, light from the wrong side: the neck's own colour there, keeping what is fine on it."""
    q=np.zeros(o.shape); q[t.on]=t.at(X3); z=np.clip(q[...,2],-6.6,6.6); b_=-8.5-.3615*z-.0343*z*z-q[...,1]; lum=o@[.3,.55,.15]; S=o.shape[0]
    m_=(np.abs(q).sum(-1)>0)*1.; low=np.stack([gaussian_filter(o[...,c]*m_,S/85)/np.maximum(gaussian_filter(m_,S/85),.05) for c in range(3)],-1); tone=np.array(skin)*[1.13,1.19,1.12]; back_=sm(-2.6,-4.6,q[...,1])*sm(2.5,-.5,q[...,2])*.8*sm(.03,.11,gaussian_filter(lum,S/300)); k=np.maximum(sm(-2.6,-1.1,b_),back_)*(q[...,1]<-2)
    fine=np.clip(lum/np.maximum(low@[.3,.55,.15],.02),.75,1.2); fine=1+(fine-1)*sm(-.9,-2,b_)
    m=(np.abs(q).sum(-1)>0)*1.; k=(gaussian_filter(k*m,S/400)/np.maximum(gaussian_filter(m,S/400),.05))[...,None]; o=o*(1-k)+tone*fine[...,None]*k; ax=np.abs(q[...,0]); h=(sm(4.5,5.3,q[...,1])*(1-earness(q))*sm(5.6,6.1,ax)*sm(-6,-5,q[...,2])*sm(2.2,1.2,q[...,2]))[...,None]; return o*(1-h)+np.minimum(o,np.array([.045,.038,.034]))*h
face=collar(face,tx); bk=collar(bk,txb)
# inside the nostrils and behind the lips there is only the dark, and it is red
def inside(o,t):
    from fit import NOSE,LIPS
    from free import path,l as mark
    k=np.zeros(len(X3)); k[NOSE]=1; k[earness(X3)>.3]=1; s=X3[path(mark(60,61,62,63,64))]; s=s[np.argsort(s[:,0])]; k[LIPS]=sm(-.02,.12,np.interp(X3[LIPS][:,0],s[:,0],s[:,2])-X3[LIPS][:,2])  # the lips are lips as far as where they touch
    A_=l['ao'][:,None]; f=lambda v:gaussian_filter((lambda z:(z.__setitem__(t.on,t.at(v)[:,0]),z)[1])(np.zeros(o.shape[:2])),1.5)[...,None]
    dk=np.clip(f(k[:,None]*sm(.34,.12,A_)),0,1); deep=np.clip(f(k[:,None]*sm(.2,.05,A_)),0,1); low_=np.clip((-.25-(lambda z:(z.__setitem__(t.on,t.at(X3)[:,1]),z)[1])(np.full(o.shape[:2],9.)))/.6,0,1)[...,None]; deep=deep*(1-.45*low_); ear_=f(sm(.1,.5,earness(X3))[:,None]); sf=lambda z:gaussian_filter(z,(5,5,0)); dk=dk*(1-ear_)+sf(dk)*ear_; deep=deep*(1-ear_)+sf(deep)*ear_; c=np.minimum(o,np.array([.12,.052,.042])*(1-ear_)+np.array([.13,.06,.045])*ear_); return o*(1-dk)+(c*(1-deep)+np.array([.013,.005,.004])*deep)*dk
face=inside(face,tx)
hz=np.zeros((1024,1024,3)); hz[txb.on]=txb.at(X3); lum=bk@[.3,.55,.15]; dark=sm(.14,.05,lum)*sm(-7.,-5.,hz[...,1]); bk=bk*(1-dark[...,None])+np.minimum(lum,.05)[...,None]*np.array([1.05,.97,.9])*dark[...,None]
# where the two charts meet they must be one colour: half the difference to each, fading as it goes from the seam
vf=set(np.unique(tri(F4[FACE]))); seam=np.array(sorted(vf&set(np.unique(tri(F4[BACK]))))); fv=tri(F4[FACE]).reshape(-1); ft=tri(T4[FACE]).reshape(-1); bv=tri(F4[BACK]).reshape(-1); bt=tri(T4[BACK]).reshape(-1)
def at_seam(o,v_,t_,S,du):
    lo=np.stack([gaussian_filter(o[...,c],S/256) for c in range(3)],-1); f=dict(zip(v_,t_)); u=np.array([UV[f[i]] for i in seam])-[du,0]; return np.stack([map_coordinates(lo[...,c],[S-u[:,1]*S-.5,u[:,0]*S-.5],order=1,mode='nearest') for c in range(3)],-1)
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
face=fill(face,tx.on*1.); bk=fill(bk,txb.on*1.); a_=at_seam(face,fv,ft,2048,0); b_=at_seam(bk,bv,bt,1024,1); lg=np.log(np.maximum(b_,.01)/np.maximum(a_,.01)); ok=(a_.sum(-1)>.12)&(b_.sum(-1)>.12); lg=np.clip(lg,-.6,.6)*ok[:,None]; T3=cKDTree(X3[seam]); print('seam',len(seam),np.abs(lg).mean().round(3))
def mend(o,t,sg):
    d,i=T3.query(t.at(X3),k=12); w=1/(d+.08)**2; c=(lg[i]*w[...,None]).sum(1)/w.sum(1)[:,None]; o=o.copy(); o[t.on]*=np.exp(sg*.5*c*sm(3.2,0,d[:,0])[:,None]); return o
face=mend(face,tx,1); bk=mend(bk,txb,-1)
# whatever is off the chart takes the colour of its edge, or it shows as a line where the picture is read between two of its points
face=fill(face,tx.on*1.); bk=fill(bk,txb.on*1.)
np.savez_compressed('w/atlas.npz',face=face.astype(np.float16),cf=cf.astype(np.float16),back=bk.astype(np.float16),cb=cb.astype(np.float16))
sv=lambda a,f:Image.fromarray((np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)).save(f)
sv(face,'w/face.png'); sv(bk,'w/back.png')
