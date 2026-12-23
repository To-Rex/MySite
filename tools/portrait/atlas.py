# Blends the photographs, unlit, into the head's two charts: the face (2048) and the back of the head (1024).
import time, sys
from bake import *
from scipy.ndimage import gaussian_filter, zoom, median_filter
from PIL import Image
t0=time.time(); l=np.load('w/light.npz'); S_={v:l[f's{v}'] for v in ps}; o_=np.load('w/off.npz'); tex.OFF.update({int(k[1:]):o_[k] for k in o_.files})
def down(a): a=gaussian_filter(a,(1,1)+(0,)*(a.ndim-2),truncate=2.5); return a[::2,::2]
def up(a,s): b=np.repeat(np.repeat(a,2,0),2,1)[:s[0],:s[1]]; return gaussian_filter(b,(1,1)+(0,)*(a.ndim-2),truncate=2.5)
def fill(c,m):
    """Push-pull: what no photograph saw takes the colour round it."""
    c=np.asarray(c,np.float32); m=np.asarray(m,np.float32); P=[(c*m[...,None],m)]
    while P[-1][0].shape[0]>2: a,w=P[-1]; a,w=down(a),down(w); g=np.minimum(1,w*3)/np.maximum(w,1e-6); P.append((a*g[...,None],w*g))
    o=P[-1][0]/np.maximum(P[-1][1],1e-6)[...,None]
    for a,w in P[-2::-1]: o=a+up(o,a.shape)*(1-w)[...,None]
    return o
def blend(cs,ws,levels=7):
    """Multi-band: broad colour is mixed broadly, and what is fine comes from the one photograph that sees it best."""
    num=[0]*(levels+1); den=[0]*(levels+1); tot=np.sqrt(sum(w**2 for w in ws))+1e-6
    for c,w in zip(cs,ws):
        c=c.astype(np.float32); w=(w/tot).astype(np.float32); w5=w**5
        for i in range(levels):
            d_,wd,w5d=down(c),down(w),down(w5); k=(w5 if i<4 else w)+1e-9; num[i]=num[i]+(c-up(d_,c.shape))*k[...,None]; den[i]=den[i]+k; c,w,w5=d_,wd,w5d
        num[levels]=num[levels]+c*(w[...,None]+1e-9); den[levels]=den[levels]+w+1e-9
    o=num[levels]/den[levels][...,None]
    for i in range(levels-1,-1,-1): b_=num[i]/den[i][...,None]; o=up(o,b_.shape)+b_
    return o
GAIN={}
HOLE=np.zeros(len(X3)); HOLE[fit.NOSE]=1; HOLE[X3[:,1]>.9]=0
def unshine(c,m):
    """Takes the shine off: nothing on skin is much brighter than the skin round it."""
    l_=c@[.3,.55,.15]; mean=gaussian_filter(l_*m,24)/np.maximum(gaussian_filter(m*1.,24),1e-3); g=np.where(l_>mean*1.15,(mean*1.15+(l_-mean*1.15)*.1)/np.maximum(l_,1e-4),1); return c*g[...,None]
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
EYES=np.stack([X3[[L68[i] for i in range(36,42)]].mean(0),X3[[L68[i] for i in range(42,48)]].mean(0)]); MOUTH=X3[[L68[i] for i in range(48,60)]].mean(0)
from ear import make
earness=make(X3,normals(X3,Tall),np.unique(Tall))
off_eyes=lambda q:sm(1.45,2.2,np.linalg.norm(q[:,None]-EYES,axis=2).min(1))
off_mouth=lambda q:sm(2.4,3.4,np.linalg.norm((q-MOUTH)*[.8,1.2,.6],axis=1))
on=lambda s,a,b:(lambda q:sm(a,b,q[:,0]*s))
SEAM=d['seam']; UNDER=lambda q:sm(-.06,.02,q[:,1]-np.interp(q[:,0],SEAM[:,0],SEAM[:,1]))*sm(.5,.25,q[:,1]-np.interp(q[:,0],SEAM[:,0],SEAM[:,1]))*sm(-.1,.2,q[:,2]-np.interp(q[:,0],SEAM[:,0],SEAM[:,2]))*sm(2.8,2.2,np.abs(q[:,0]))  # the underside of the upper lip, which only the one from below sees
WHERE={3:lambda q:sm(7.6,5.2,np.abs(q[:,0]))*sm(-8,-6,q[:,1])*(1+3*(1-off_eyes(q)))+1e-3, 14:lambda q:.9*sm(7.6,5.2,np.abs(q[:,0]))*sm(-9,-7,q[:,1])*(.1+.9*off_eyes(q)),
 9:lambda q:on(-1,.3,2.5)(q)*off_eyes(q), 12:lambda q:on(-1,.5,3)(q)*off_eyes(q)*off_mouth(q), 11:lambda q:on(-1,2.5,5)(q)*off_eyes(q), 5:lambda q:on(-1,4.5,6.8)(q)+.02*on(-1,.6,1.6)(q)*off_eyes(q),
 10:lambda q:on(1,.3,2.5)(q)*off_eyes(q), 17:lambda q:.7*on(1,.5,3)(q)*off_eyes(q)*off_mouth(q), 13:lambda q:on(1,2.5,5)(q)*off_eyes(q), 7:lambda q:on(1,4.5,6.8)(q)+.02*on(1,.6,1.6)(q)*off_eyes(q),
 19:lambda q:1.3*off_eyes(q)*off_mouth(q)*sm(-3.6,-2.4,q[:,1])*(np.abs(q[:,0])<7), 23:lambda q:1.4*off_eyes(q)*sm(1.,2.2,q[:,1]), 18:lambda q:1.3*off_eyes(q)*sm(.6,1.8,q[:,1])*on(-1,-2.,0)(q),
 15:lambda q:.8*sm(-7.2,-8.6,q[:,1])*sm(-1,2,q[:,2])*sm(7.5,6,np.abs(q[:,0]))+2.*UNDER(q), 16:lambda q:.25*sm(5,7,q[:,1])*off_eyes(q),
 20:lambda q:1.2*on(-1,3,5)(q)*sm(1.,-.6,q[:,2]), 21:lambda q:.6*on(-1,3,5)(q)*sm(.6,-.8,q[:,2]), 22:lambda q:1.2*on(1,3,5)(q)*sm(1.6,-.2,q[:,2]), 4:lambda q:.04*sm(1.5,-1,q[:,2])*sm(-7.5,-5,q[:,1])}
NOSE_=lambda q:sm(1.5,.9,np.abs(q[:,0]))*sm(-3.2,-2.6,q[:,1])*sm(3.4,2.4,q[:,1])*sm(5,7,q[:,2])  # one light on the whole nose, or its shine comes from everywhere at once
ORDER=(3,14,9,10,19,23,18,12,11,13,17,5,7,15,16,22,20,21,4)
def chart(part,uvp,S,order):
    tx=Texels(part,uvp,S); cs=[];ws=[];acc=np.zeros((S,S,3),np.float32); wa=np.zeros((S,S),np.float32); q=tx.at(X3); see=np.zeros((S,S),np.float32)
    for v in order:
        g_=WHERE[v](q)*(1 if v in (3,14) else 1-.97*NOSE_(q))
        if (g_>.01).sum()<50: continue
        c,f,_=look(tx,X3,v,ps,14 if v in (20,21,22) else 5); s=np.clip(tx.at(S_[v][:,None])[:,0],.36,2.)**.96; lum=c@[.3,.55,.15]
        cloth=(q[:,1]<-5.5)&(lum<.05); f=np.where(cloth,0,f); rim_=np.zeros((S,S)); rim_[tx.on]=(tx.at(HOLE[:,None])[:,0]>.5)&(lum<.075); f=np.where(gaussian_filter(rim_,2.)[tx.on]>.06,0,f)  # the dark of the nostrils stays out of their rims
        eye=-rodr(ps[v][:3]).numpy().T@ps[v][3:6].numpy(); near_=float(ps[v][6])/np.linalg.norm(eye-q,axis=1)*(.77 if 8<=v<=22 else 1.); w=g_*np.clip((f-.15)/.85,0,1)**2.5*np.clip(near_/70,.3,2)**1.3
        I=np.zeros((S,S,3),np.float32); I[tx.on]=c/s[:,None]; I=unshine(I,tx.on); Wm=np.zeros((S,S),np.float32); Wm[tx.on]=w; Wm=np.minimum(Wm,gaussian_filter(Wm,4)); F_=np.zeros((S,S)); F_[tx.on]=f*np.clip(g_*4,0,1); see=np.maximum(see,F_)
        if v not in GAIN:
            if not GAIN: GAIN[v]=np.ones(3)
            else:
                m=(wa>.02)&(Wm>.02)&(I.sum(-1)>.45); r=acc[m]/wa[m][:,None]; m2=r.sum(-1)>.45; GAIN[v]=np.median(r[m2]/I[m][m2],0) if m2.sum()>400 else np.ones(3); print('view',v,'balance',GAIN[v].round(2),m2.sum())
        I*=GAIN[v].astype(np.float32); acc+=I*Wm[...,None]; wa+=Wm; cs.append(fill(I,np.clip(Wm*50,0,1)).astype(np.float16)); ws.append(Wm)
    o=blend(cs,ws); cov=np.clip(sum(ws)*30,0,1); o=fill(np.clip(o,0,2),cov); return o,cov,tx,see
def charts(which):
    a=chart(tri(F4[FACE]),UV[tri(T4[FACE])],2048,ORDER) if which=='face' else chart(tri(F4[BACK]),UV[tri(T4[BACK])]-[1,0],1024,(5,7,11,13,20,22,21,4,15,3)); print(which,round(time.time()-t0,1),flush=True); np.savez(f'w/raw_{which}.npz',o=a[0].astype(np.float16),cov=a[1].astype(np.float16),see=a[3].astype(np.float16),gain=json.dumps({v:g.tolist() for v,g in GAIN.items()}))
if len(sys.argv)>1: charts(sys.argv[1]); sys.exit()
def raw(which,part,uvp,S): z=np.load(f'w/raw_{which}.npz'); return z['o'].astype(np.float32),z['cov'].astype(np.float32),Texels(part,uvp,S),z['see'].astype(np.float32)
face,cf,tx,seef=raw('face',tri(F4[FACE]),UV[tri(T4[FACE])],2048); bk,cb,txb,seeb=raw('back',tri(F4[BACK]),UV[tri(T4[BACK])]-[1,0],1024)
skin=np.median(face[(cf>.9)&(face.sum(-1)>.6)],0); print('skin',skin.round(3))
SPOTS=(1310,1269,34),(931,599,24),(757,206,20)
def calm(o):
    """Three red spots that will be gone in a week take the skin round them; moles stay. And the redness of cheeks and nose, two thirds of it."""
    y,x=np.mgrid[:2048,:2048]
    for cx,cy,r in SPOTS:
        d=np.hypot(x-cx,y-cy); ring=(d>r*1.15)&(d<r*1.9); k=sm(1.1,.7,d/r)[...,None]; near=np.median(o[ring],0); dx=int(r*2.4); src=np.roll(o,(0,dx),(0,1)); fine=src/np.maximum(gaussian_filter(src,(r/3,r/3,0)),.02); o=o*(1-k)+near*np.clip(fine,.8,1.2)*k
    lum=o@np.array([.3,.55,.15]); r_=np.log(np.maximum(o,.01)/np.maximum(lum,.01)[...,None]); low=gaussian_filter(r_,(28,28,0)); ref=np.median(low[600:1000,300:1750].reshape(-1,3),0); q=np.zeros(o.shape); q[tx.on]=tx.at(X3); k=(sm(-5,-4,q[...,1])*sm(5,3.5,q[...,1])*sm(6.5,5,np.abs(q[...,0]))*off_mouth(q.reshape(-1,3)).reshape(2048,2048))[...,None]; return o*np.exp((np.clip(ref-low,-.4,.4)*.34)*gaussian_filter(k,(12,12,0)))
LUM_=np.array([.3,.55,.15])
def level(o,m,s,goal,much,colour=1.):
    """What is broad in a place goes towards one tone, and what is fine on it stays: the photographs have their own shade on the wings of the nose, and here the lamps make it."""
    w=[gaussian_filter(m*1.,s)]; low=np.stack([gaussian_filter(o[...,c]*m,s) for c in range(3)],-1)/np.maximum(w[0],.02)[...,None]; r_=np.log(np.maximum(goal,.01)/np.maximum(low,.01)); y=(r_@LUM_)[...,None]; return o*np.exp((y+(r_-y)*colour)*much[...,None])
def nose(o):
    q=np.full(o.shape,99.); q[tx.on]=tx.at(X3); ax=np.abs(q[...,0]); lum=o@LUM_; k=sm(2.75,2.1,ax+1.1*sm(1.8,3.6,q[...,1]))*sm(-2.75,-2.35,q[...,1])*sm(5.,3.6,q[...,1])*sm(7.2,8.,q[...,2]); k=gaussian_filter(k,5); m=tx.on*(lum>.09)*(q[...,1]>-2.6)*(ax<3.4)*(q[...,2]>7.)
    # the crease beside each wing is a matter of shape: painted on, it stands a millimetre from the one the shape has, and frays
    kc=sm(1.5,1.75,ax)*sm(2.6,2.35,ax)*sm(-1.45,-1.1,q[...,1])*sm(1.2,.7,q[...,1])*sm(9.5,9.8,q[...,2])*sm(11.9,11.4,q[...,2])*tx.on; clean=(kc<.02)*tx.on*(q[...,2]>8.5)*(lum>.12); new=fill(o,clean); new=np.stack([gaussian_filter(new[...,c],7) for c in range(3)],-1); g_=o[1500:1756,120:376].mean(-1); g_=g_/gaussian_filter(g_,9)-1; T_=np.tile(np.block([[g_,g_[:,::-1]],[g_[::-1],g_[::-1,::-1]]]),(4,4)); kc=gaussian_filter(kc,4)[...,None]; o=o*(1-kc)+new*(1+.6*T_)[...,None]*kc
    broad=np.stack([gaussian_filter(o[...,c]*m,70) for c in range(3)],-1)/np.maximum(gaussian_filter(m*1.,70),.02)[...,None]; broad=broad/np.maximum(broad@LUM_,.02)[...,None]*(skin@LUM_)*1.02
    o=level(o,m,20,broad,.85*k,.6); return level(o,m,8,broad,.5*k,.5)
from scipy.spatial import cKDTree
face=nose(calm(face))
# the upper lip is in its own shadow in every photograph: it is of one colour with the lower one, only a little deeper
def lip(o):
    from fit import UPPER
    v_=np.zeros(len(X3)); v_[:NV][UPPER]=1; m=np.zeros((2048,2048)); m[tx.on]=tx.at(v_[:,None])[:,0]; low_=np.zeros(len(X3)); low_[fit.LIPS]=1; low_[:NV][UPPER]=0; n_=np.zeros((2048,2048)); n_[tx.on]=tx.at(low_[:,None])[:,0]; q=np.full(o.shape,99.); q[tx.on]=tx.at(X3); red=lambda c:c[...,0]/np.maximum(c[...,1],.01)
    n_=(n_>.9)&(red(o)>1.9)&(q[...,2]>8); m=gaussian_filter((m>.5)*sm(1.4,1.6,gaussian_filter(red(o),4)),4)[...,None]; a=np.median(o[n_],0); b_=np.median(o[(m[...,0]>.8)&(q[...,2]>8.5)],0); print('lips',a.round(3),b_.round(3)); g_=np.clip((a*[.86,.8,.82]/b_),.9,1.45); o=o*(1+(g_-1)*m); both=gaussian_filter(((m[...,0]>.5)|n_)*1.,2)*(q[...,2]>7.5); r_=both>.5; ref=np.median(o[r_],0); return level(o,r_,26,ref*np.array([1.,1.,1.]),.6*np.clip(both,0,1),1.)
face=lip(face)
# where nothing was seen: the neck's own colour rather than the stubble's beside it, and the neck's own grain
def finish(o,cov,t,seed):
    q=np.zeros(o.shape); q[t.on]=t.at(X3); un=gaussian_filter(1-cov,10); k=un*sm(1.5,-1,abs(q[...,0])-3)*sm(-5.2,-6.5,q[...,1]); tone=gaussian_filter(o,(30,30,0)); goal=np.array(skin)*[.93,.92,.9]; o=o*(1-.75*k[...,None])+goal*.75*k[...,None]
    g_=face[1500:1756,120:376].mean(-1); g_=g_/gaussian_filter(g_,12)-1; r=np.random.default_rng(seed); S=o.shape[0]; T_=np.tile(np.block([[g_,g_[:,::-1]],[g_[::-1],g_[::-1,::-1]]]),(S//512+1,)*2)[:S,:S]; return o*(1+.4*T_*un)[...,None]
face=finish(face,cf,tx,1)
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
    rs=(sm(2.,1.5,((q[...,1]-.7)/4.4)**2+((q[...,2]+.8)/2.6)**2)*sm(4.8,5.6,ax)*sm(.6,-.4,q[...,2])*(1-e)*on*sm(.06,.11,lum)); rs=(np.clip(soft(rs,S/300),0,1)*.85)[...,None]; lo_=np.maximum(even(o,t,on*(1-e)*sm(.05,.1,lum),S/110),.02); o=o*(1-rs)+np.array(skin)*[1.02,1.05,1.04]*np.clip(lum/np.maximum(lo_@LUM,.02),.6,1.3)[...,None]*np.clip((lo_@LUM)/(skin@LUM),.72,1.1)[...,None]*rs
    # the beard goes on over the edge of the chin and under it, where no photograph looks squarely
    u_=(sm(-7.3,-8.5,q[...,1])*sm(5.2,7.6,q[...,2])*sm(5.6,3.2,ax)*on)[...,None]; o=o*(1-u_*(1-np.array([.66,.73,.8])*(1+.9*r_)[...,None]))
    # by the hair at the temples the photographs mix hair into the skin, and it goes pale
    pale=(sm(3.6,5.2,ax)*sm(4.5,6.5,q[...,1])*sm(.07,.15,o@LUM)*.75)[...,None]*on[...,None]; o=o*(1-pale)+(o@LUM)[...,None]*np.array(skin)/(skin@LUM)*pale
    # all round the ear the photographs disagree, with a shine in front of it and its red shadow behind: the tone of the cheek there, and only what is fine
    lum=o@LUM; rg=(sm(2.1,1.35,((q[...,1]-.7)/4.4)**2+((q[...,2]+.1)/3.05)**2)*sm(4.8,5.6,ax)*on); ao_=np.zeros(o.shape[:2]); ao_[t.on]=t.at(l['ao'][:,None])[:,0]; rg=rg*np.maximum(sm(.3,.55,ao_),hid)*(1-see*sm(1.05,.75,((q[...,1]-.9)/4)**2+((q[...,2]+.6)/1.95)**2)); m=on*sm(.05,.1,lum)*(1-e); lo_=np.maximum(even(o,t,m,S/130),.02); rg=(np.clip(soft(rg,S/200),0,1)*sm(.25,.7,soft(m,S/130)))[...,None]; o=o*(1-rg)+np.array(skin)*[1.03,1.04,1.02]*np.clip(lum/np.maximum(lo_@LUM,.02),.62,1.15)[...,None]*rg; lum=o@LUM
    # the ear: one colour, the light and shade of the photograph halved, the colour of its shade not kept
    em=on*(e>.3); mid=np.maximum(even(np.repeat(lum[...,None],3,-1),t,em,S/400)[...,0],.01); ref=np.median(mid[(em>0)&(see>.8)]) if ((em>0)&(see>.8)).sum()>400 else skin@LUM; fine=np.clip(lum/mid,.8,1.2); own=np.clip(o/np.maximum(lum,.01)[...,None]*(EAR_TONE@LUM),0,1); front=(EAR_TONE*.62+own*.38)*(np.clip(mid/ref,.05,1.08)**.5*fine)[...,None]
    rear_=EAR_TONE*[1.,.95,.94]*(1+.45*r_)[...,None]; w=np.clip(soft(hid,S/700),0,1)[...,None]; ec=front*(1-w)+rear_*w; hr=(sm(.17,.085,lum)*sm(4.4,5.2,ax)*sm(-4,-3,q[...,1])*sm(3,1.5,q[...,2])*(1-e)*sm(1.,1.25,((q[...,1]-.7)/4.3)**2+((q[...,2]+.6)/2.6)**2))[...,None]; o=o*(1-hr)+lum[...,None]*np.array([1.06,.985,.9])*hr; print('ear seen',round(float(see[em>0].mean()),2)); o=o*(1-e[...,None])+ec*e[...,None]
    # what is left of the red shadow between the ear and the hair, and of the hair that strayed over it
    lum=o@LUM; m=on*(1-e)*sm(.03,.06,lum); k=sm(4.4,5.2,ax)*sm(-5.2,-4.2,q[...,1])*sm(4.4,3.4,q[...,1])*sm(-5.4,-4.4,q[...,2])*sm(.3,-.6,q[...,2])*(1-e)*on*sm(.055,.1,gaussian_filter(lum*on,S/340)/np.maximum(gaussian_filter(on,S/340),.02)); k=np.clip(gaussian_filter(k,S/500),0,1)
    for s_,w_ in ((S/110,.8),(S/300,.6)): o=level(o,m,s_,np.array(skin)*[1.0,1.02,1.0],w_*k,.9)
    kr=(k*(q[...,0]<0)*sm(-1.,-2.,q[...,2]))[...,None]; lo_=np.maximum(even(o,t,m,S/300),.02); o=o*(1-kr)+lo_*np.clip(o/lo_,.95,1.05)*(1+.3*r_)[...,None]*kr
    return o
face0=face; face=sides(face,tx,seef,3); bk=sides(bk,txb,seeb,4)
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
    k=np.zeros(len(X3)); k[NOSE]=1; k[earness(X3)>.3]=1; s=d['seam']; k[LIPS]=sm(-.02,.12,np.interp(X3[LIPS][:,0],s[:,0],s[:,2])-X3[LIPS][:,2])  # the lips are lips as far as where they touch
    A_=l['ao'][:,None]; f=lambda v:gaussian_filter((lambda z:(z.__setitem__(t.on,t.at(v)[:,0]),z)[1])(np.zeros(o.shape[:2])),1.5)[...,None]
    dk=np.clip(f(k[:,None]*sm(.27,.1,A_)),0,1); deep=np.clip(f(k[:,None]*sm(.13,.03,A_)),0,1); low_=np.clip((-.25-(lambda z:(z.__setitem__(t.on,t.at(X3)[:,1]),z)[1])(np.full(o.shape[:2],9.)))/.6,0,1)[...,None]; deep=deep*(1-.45*low_); ear_=f(sm(.1,.5,earness(X3))[:,None]); sf=lambda z:gaussian_filter(z,(5,5,0)); dk=dk*(1-ear_)+sf(dk)*ear_; deep=deep*(1-ear_)+sf(deep)*ear_; c=np.minimum(o,np.array([.12,.052,.042])*(1-ear_)+np.array([.13,.06,.045])*ear_); return o*(1-dk)+(c*(1-deep)+np.array([.013,.005,.004])*deep)*dk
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
SAVE=lambda:np.savez('w/atlas.npz',face=face.astype(np.float16),cf=cf.astype(np.float16),back=bk.astype(np.float16),cb=cb.astype(np.float16))
def eyes(o):
    """The skin round the eyes is the first head's, as its shape is (eyes.py): the same chart, so it goes back where it was, brought to the light of what is round it."""
    from free import path,l as mark; was=np.load('w/eyes.npz')['face'].astype(np.float32); at_=dict(zip(tri(F4[FACE]).reshape(-1),tri(T4[FACE]).reshape(-1))); yy,xx=np.mgrid[:2048,:2048]; k,off=np.zeros((2,2048,2048))
    for a in (range(36,42),range(42,48)):
        u=np.array([UV[at_[i]] for i in path(mark(*a,a[0]))]); u=np.stack([u[:,0]*2048-.5,2048-u[:,1]*2048-.5],-1); t=np.linspace(0,len(u)-1,600); u=np.stack([np.interp(t,np.arange(len(u)),u[:,c]) for c in (0,1)],-1); s_=1 if u[:,0].mean()>1024 else -1
        sl=np.s_[int(u[:,1].min())-230:int(u[:,1].max())+230,int(u[:,0].min())-230:int(u[:,0].max())+230]; p_=np.stack([xx[sl],yy[sl]],-1).astype(float); d=cKDTree(u).query(p_)[0]; high=np.interp(p_[...,0],*u[np.argsort(u[:,0])].T)-p_[...,1]
        reach=np.where(high>0,IN_[0],IN_[1]); k[sl]=np.maximum(k[sl],sm(reach+OUT_,reach,d)); off[sl]=np.maximum(off[sl],sm(150,110,d))
    for cx,cy,r in SPOTS: k*=sm(r,2.2*r,np.hypot(xx-cx,yy-cy))  # but not the red spots, which are gone
    # its light: what the two differ by outside the eyes, carried across them
    w=tx.on*(1-off)*(o.sum(-1)>.2)*(was.sum(-1)>.2)+1e-6; r=np.log(np.maximum(o,.01)/np.maximum(was,.01)); r=np.stack([gaussian_filter(r[...,c]*w,42)/gaussian_filter(w,42) for c in range(3)],-1); k=gaussian_filter(k,4)[...,None]; print('eyes: light differs by',np.exp(np.median(r[k[...,0]>.5],0)).round(3)); return o*(1-k)+was*np.exp(np.clip(r,-.35,.35))*k
IN_=(58,95); OUT_=50
face=face*np.array([1.06,1.,.955]); bk=bk*np.array([1.06,1.,.955])
face=eyes(face)
sv=lambda a,f:Image.fromarray((np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)).save(f)
sv(face,'w/face.png'); sv(bk,'w/back.png')
SAVE()
