# Puts it all in one small file: the head, the jumper, the eyes, and where every hair starts, bends and ends.
import json, struct, sys, time
from bake import *
from free import path,l,CURVES
from scipy.spatial.transform import Rotation as Ro
from scipy.ndimage import gaussian_filter
rng=np.random.default_rng(7); L_=np.load('w/light.npz'); at=np.load('w/atlas.npz'); X=X3.copy(); N=normals(X,Tall); from ear import make; earness=make(X3,N,np.unique(Tall)); sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
rimy=lambda z:-8.5-.3615*z-.0343*z*z
# ---- the neck goes into the collar
below=rimy(np.clip(X[:,2],-6.6,6.6))-X[:,1]; k=sm(-1.5,1.,below)*(X[:,1]<-5.5); c0=np.array([0,0,-.4]);
rad=np.hypot(X[:,0]/6.35,(X[:,2]+.1)/np.where(X[:,2]>0,5.6,6.)); over=np.maximum(rad,1); X[:,0]=X[:,0]*(1-k*(1-1/over)); X[:,2]=(X[:,2]+.1)*(1-k*(1-1/over))-.1; N=normals(X,Tall)
# ---- the lips meet: the lower one is pressed up into the one above it
from fit import LIPS,UPPER
s_=X[path(l(60,61,62,63,64))]; s_=s_[np.argsort(s_[:,0])]; low_=np.zeros(NV,bool); low_[LIPS]=1; low_&=~UPPER; X[low_,1]+=.14*sm(.05,.7,np.minimum(X[low_,0]-s_[0,0],s_[-1,0]-X[low_,0]))*sm(-.3,-.05,np.interp(X[low_,0],s_[:,0],s_[:,2])-X[low_,2]); N=normals(X,Tall)
# ---- eyes: a ball behind each pair of lids, and the lids laid on it along the camera's own rays, so that the photograph still fits
R0=1.5; eyes=[]; f_=np.concatenate([tri(F4[FACE])]); E_=np.unique(np.sort(np.concatenate([f_[:,[0,1]],f_[:,[1,2]],f_[:,[2,0]]]),1),axis=0); import scipy.sparse as sp, scipy.sparse.linalg as sl
G_=sp.coo_matrix((np.ones(2*len(E_)),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),shape=(NV,NV)).tocsr(); Lp=sp.diags(np.asarray(G_.sum(1)).ravel())-G_
for vs_,c in ((l(36,37,38,39,40,41,36),(1259.3,1975.8)),(l(42,43,44,45,46,47,42),(1800.3,1991.7))):
    ids=np.unique(path(vs_)); lid=X[ids]; p=ps[3].numpy().astype(float); R=Ro.from_rotvec(p[:3]).as_matrix(); eye=-R.T@p[3:6]; ry=np.array([(c[0]-W/2)/p[6],-(c[1]-H/2)/p[6],-1])@R; ry/=np.linalg.norm(ry); best=None
    ray=lid-eye; far=np.linalg.norm(ray,axis=1); ray/=far[:,None]
    def onball(cen,RR):
        o=eye-cen; b_=ray@o; q_=b_*b_-(o@o-RR*RR); return np.where(q_>0,-b_-np.sqrt(np.maximum(q_,0)),-b_)-far
    for z in np.arange(lid[:,2].max()-1.0,lid[:,2].max()+.5,.01):
        q=eye+(z-eye[2])/ry[2]*ry; cen=q+ry*(R0*np.cos(np.arcsin(.585/R0))); m=onball(cen,R0+.02); e=np.abs(np.sort(np.abs(m))[:int(.85*len(m))]).mean()
        if best is None or e<best[0]: best=(e,cen,m)
    m=np.clip(best[2],-.6,.6); d2,_=cKDTree(lid).query(X); free=(d2<1.7)&(np.arange(NV)<9409)&(np.asarray(G_.sum(1)).ravel()>0); fixed=np.zeros(NV); fixed[ids]=m; free[ids]=False; fi=np.where(free)[0]; K=(Lp@Lp+.0*Lp).tocsr(); K1=Lp.tocsr(); A_=(K+.05*K1)[fi]; sol=sl.spsolve(A_[:,fi].tocsc(),-(A_@fixed)); fixed[fi]=sol
    rr=X-eye; rr/=np.linalg.norm(rr,axis=1,keepdims=True); X=X+rr*fixed[:,None]; d_=X-best[1]; dn=np.linalg.norm(d_,axis=1); inn=(dn<R0+.025)&(np.arange(NV)<9409)&(np.asarray(G_.sum(1)).ravel()>0)&(X[:,2]>best[1][2]-.2); X[inn]=best[1]+d_[inn]/dn[inn,None]*(R0+.025); print('pushed out',inn.sum()); lid=X[ids]; g_=np.linalg.norm(lid-best[1],axis=1)-R0
    up=X[path(vs_[:4])]; lo=X[path(vs_[3:])]; print('eye',best[1].round(2),'moved',round(best[0],3),'most',np.abs(best[2]).max().round(2),'spread',np.abs(fixed).max().round(2),'gaps',g_.min().round(2),g_.max().round(2)); eyes.append(dict(center=best[1].round(4).tolist(),gaze=(-ry).round(4).tolist(),upper=up.round(3).tolist(),lower=lo.round(3).tolist()))
N=normals(X,Tall)
part=[(tri(F4[FACE]),tri(T4[FACE]),0),(tri(F4[BACK]),tri(T4[BACK]),1)]
def lid():
    """The mouth is open behind the lips, and between them, at the corners, one could see through the head: a wall across it, from edge to edge."""
    f_,t_,_=part[0]; at_=dict(zip(f_.reshape(-1),t_.reshape(-1))); e=np.sort(np.concatenate([f_[:,[0,1]],f_[:,[1,2]],f_[:,[2,0]]]),1); e,k=np.unique(e,axis=0,return_counts=True); e=e[k==1]; c=X[l(48,54)].mean(0); e=e[(np.linalg.norm(X[e[:,0]]-c,axis=1)<4)&(np.abs(X[e[:,0],1]-c[1])<1.5)]; nx={}
    for a,b_ in e: nx.setdefault(a,[]).append(b_); nx.setdefault(b_,[]).append(a)
    s=min(nx,key=lambda i:X[i,0]); r=[s]
    while len(r)<len(nx): r.append(next(i for i in nx[r[-1]] if i not in r))
    n=len(r); q=[]
    for i in range(n//2): a,b_,c_,d_=r[i],r[i+1],r[n-1-i],r[(n-i)%n]; q+=[(a,b_,c_),(a,c_,d_)]
    q=np.array([t for t in q if len(set(t))==3]); z=np.cross(X[q[:,1]]-X[q[:,0]],X[q[:,2]]-X[q[:,0]])[:,2]; q[z<0]=q[z<0][:,::-1]; print('wall behind the lips',len(q)); return q,np.vectorize(at_.get)(q),0
part.append(lid())
vs=[];key={};idx=[]
for f_,t_,o in part:
    ok=(below[f_]<4.6).any(1)|(X[f_][:,:,1]>-5.5).any(1); f_=f_[ok]; t_=t_[ok]
    for a,b_ in zip(f_.reshape(-1),t_.reshape(-1)):
        q=(a,b_)
        if q not in key: key[q]=len(vs); vs.append(q)
        idx.append(key[q])
vs=np.array(vs); U=UV[vs[:,1]].copy(); bk=U[:,0]>1; U[bk]=np.stack([2048/2560+(U[bk,0]-1)*512/2560,U[bk,1]*.5+.5],-1); U[~bk,0]*=2048/2560
ax_=np.abs(X[:,0]); wk=(sm(1.15,1.6,ax_)*sm(2.7,2.45,ax_)*sm(-1.3,-.9,X[:,1])*sm(1.8,1.2,X[:,1])*sm(10.5,10.9,X[:,2])*sm(13.4,12.8,X[:,2]))[:,None]; dg=np.maximum(np.asarray(G_.sum(1)),1); N1=N.copy()  # the wings of the nose are round: their shading does not turn a corner where the mesh does
for _ in range(5): N1=N1*(1-.55*wk)+.55*wk*(G_@N1)/dg; N1/=np.linalg.norm(N1,axis=1,keepdims=True)+1e-9
N=N1
P=X[vs[:,0]]; NN=N[vs[:,0]]; ao=L_['ao'][vs[:,0]]; bl=below[vs[:,0]]; ao=ao*(1-.6*sm(-.9,.3,bl)); ao=ao*(1-.5*sm(.3,.8,-NN[:,1])*sm(-6,-7.4,P[:,1])*sm(1,4.5,P[:,2]))  # the chin stands over what is under it
ear=np.zeros(NV); er=np.unique(F4[FACE][F4[FACE]>=0]); ear=earness(X3,.5,1.5);  # how thin it is: the rim lets light through, where it joins the skull does not
gloss=np.exp(-((X-np.array([0,.6,12.4]))**2).sum(1)/3.)*.9+np.exp(-((X-np.array([0,8.2,9.2]))**2/[14,5,8]).sum(1))*.6; lipv=np.zeros(NV,bool); lipv[np.unique(np.concatenate([path(l(48,49,50,51,52,53,54)),path(l(54,55,56,57,58,59,48))]))]=1; mc=X[l(48,54)].mean(0); gloss+=np.exp(-((X-mc-np.array([0,-.3,0]))**2/[4.5,.7,3]).sum(1))*.8
print('head',len(vs),len(idx)//3)
# ---- the jumper: rings by their front, back and side
rings=[((-13.8,5.6),(-9.2,-5.9),(6.5,-10,0),2.),((-12.45,5.75),(-7.8,-6.15),(6.65,-8.6,0),2.),((-12.2,6.05),(-7.5,-6.45),(6.9,-8.3,0),2.),((-12.5,6.4),(-7.75,-6.75),(7.25,-8.6,0),2.),((-14.3,6.2),(-9.2,-7.5),(7.75,-9.8,-.3),2.),((-16.2,7.6),(-11.2,-8.4),(9.2,-11.0,-.6),2.05),((-17.6,8.8),(-13.2,-9.1),(11.8,-12.4,-.9),2.1),((-19.6,9.9),(-16.6,-10.1),(15.1,-14.0,-1.3),2.2),((-22.4,11),(-20,-11.2),(18.2,-15.6,-1.6),2.3),((-25.5,12.2),(-23.7,-12.2),(20.7,-17.6,-1.8),2.4),((-29,13.4),(-27.5,-12.9),(22.5,-20.4,-1.8),2.45),((-33,14.4),(-31,-13.4),(23.5,-24.6,-1.8),2.5),((-38,15.),(-38,-13.8),(23.9,-34,-1.6),2.5)]
Q=np.array([[*a,*b_,*s_,e] for a,b_,s_,e in rings]); from scipy.interpolate import PchipInterpolator
tt=np.array([0,.6,1,1.4,2.4,3.6,4.6,6,7.4,8.8,10.2,11.6,13.4]); ts=np.concatenate([np.linspace(0,1.4,9),np.linspace(1.4,13.4,56)[1:]]); Q=PchipInterpolator(tt,Q)(ts); C=112; th=np.linspace(0,2*np.pi,C+1); J=[];JU=[]
for r,(fy,fz,by,bz,sx,sy,sz,e) in enumerate(Q):
    s_,c=np.sin(th),np.cos(th); se=np.sign(s_)*np.abs(s_)**(2/e); ce=np.sign(c)*np.abs(c)**(2/e); z=sz+np.where(c>0,(fz-sz)*ce,(sz-bz)*ce); y=sy+np.where(c>0,(fy-sy),(by-sy))*np.abs(c)**2; x=sx*se
    wob=.06*np.sin(3*th+ts[r]*1.1)+.05*np.sin(5*th-ts[r]*1.7)+.14*sm(4,7,ts[r])*np.sin(2*th+1+ts[r]*.9)*np.sin(ts[r]*1.3+2*np.sin(th)); J.append(np.stack([x*(1+wob*.03),y+wob*.6*sm(1.4,4,ts[r]),z*(1+wob*.05)],-1)); JU.append(np.stack([th/(2*np.pi),np.full(C+1,ts[r]/13.4)],-1))
J=np.array(J); JI=[]
for r in range(len(J)-1):
    for c in range(C): a=r*(C+1)+c; b_=a+C+1; JI+=[[a,b_,a+1],[a+1,b_,b_+1]]
JV=J.reshape(-1,3); JI=np.array(JI); jn=normals(JV,JI); g_=jn.reshape(-1,C+1,3); g_[:,0]=g_[:,-1]=g_[:,0]+g_[:,-1]; jn=g_.reshape(-1,3); jn/=np.linalg.norm(jn,axis=1,keepdims=True)
if (jn[(C+1)*30]@[0,0,1])<0: JI=JI[:,[0,2,1]]; jn=-jn
print('jumper',len(JV),len(JI))
# ---- hair
def pick4(x,y):
    p,z=proj(torch.tensor(X3,dtype=torch.float32),ps[4]); i=np.argmin(np.hypot(p[:,0].numpy()-x,p[:,1].numpy()-y)+np.where((N@[0,0,-1])>0,0,1e6)); return X3[i]
C0=pick4(1531,1500); print('whorl',C0.round(1)); tree=cKDTree(X3[:11248]); used=np.zeros(NV,bool); used[np.unique(Tall)]=1; ui=np.where(used)[0]; tree=cKDTree(X3[ui])
lf=gaussian_filter(at['face'].astype(np.float32)@np.float32([.3,.55,.15]),4); lb=gaussian_filter(at['back'].astype(np.float32)@np.float32([.3,.55,.15]),3)
def lumuv(u,back_): S=1024 if back_ else 2048; im=lb if back_ else lf; x=(u[:,0]-(1 if back_ else 0))*S-.5; y=S-u[:,1]*S-.5; return map_coordinates(im,[y,x],order=1,mode='nearest')
vl=np.full(NV,.3)
for f_,t_,o in part[:2]: vl[f_.reshape(-1)]=lumuv(UV[t_.reshape(-1)],o)
hot=(X3[:,1]>9.5)&(X3[:,2]<5); vl[hot]=.02  # the top, which only the longest lens would see
def roots(n):
    out=[]
    for f_,t_,o in part[:2]:
        f_=f_; a=np.linalg.norm(np.cross(X3[f_[:,1]]-X3[f_[:,0]],X3[f_[:,2]]-X3[f_[:,0]]),axis=1)/2; ok=(X3[f_][:,:,1].max(1)>-9); a=a*ok; m=int(n*a.sum()/A0); q=rng.choice(len(f_),m,p=a/a.sum()); r=np.sqrt(rng.random(m)); s_=rng.random(m); b3=np.stack([1-r,r*(1-s_),r*s_],-1); pt=(X3[f_[q]]*b3[...,None]).sum(1); nn=(N[f_[q]]*b3[...,None]).sum(1); u=(UV[t_[q]]*b3[...,None]).sum(1); out.append((pt,nn,lumuv(u,o)))
    return [np.concatenate(z) for z in zip(*out)]
A0=sum((np.linalg.norm(np.cross(X3[f_[:,1]]-X3[f_[:,0]],X3[f_[:,2]]-X3[f_[:,0]]),axis=1)/2*(X3[f_][:,:,1].max(1)>-9)).sum() for f_,_,_ in part[:2])
p,n,lu=roots(60000); n/=np.linalg.norm(n,axis=1,keepdims=True); top=sm(.28,.85,n[:,1])*sm(4,8,p[:,1]); over_ear=lambda q:(q[:,1]>4.7)&(earness(q)<.3)&(np.abs(q[:,0])>5.8)&(q[:,2]>-6)&(q[:,2]<2.); lu=np.where(((p[:,1]>9.5)&(p[:,2]<5))|over_ear(p),.02,lu)
vl[(X3[:,1]>4.4)&(np.abs(X3[:,0])>5.8)&(X3[:,2]>-6)&(X3[:,2]<3.2)]=.02
tan=lambda v,n:(lambda t:t/(np.linalg.norm(t,axis=1,keepdims=True)+1e-9))(v-(v*n).sum(1,keepdims=True)*n)
away=tan(p-C0,n); down=tan(np.tile([0,-1.,0],(len(p),1)),n); swirl=np.cross(n,away); near=np.exp(-((p-C0)**2).sum(1)/6); dr=tan(away+down*(1-top)[:,None]*.9+swirl*(near*.9)[:,None]+np.array([0,0,.35])*(top*(p[:,2]>0))[:,None],n)
dr=tan(dr+rng.normal(0,.16,p.shape),n)
nape=sm(2.5,-4.5,p[:,1])*sm(1,-1,p[:,2]); front_=sm(5,9,p[:,2]); length=(1.75+.7*top)*(1-.62*nape)*(1-.3*front_*top)*rng.uniform(.75,1.15,len(p)); length*=np.where((p[:,2]>1.)&(p[:,1]<6.5),.75,1)
length=np.where((np.abs(p[:,0])>6)&(p[:,2]>-2.6)&(p[:,2]<1.8)&(p[:,1]>4.8),np.minimum(length,np.maximum(p[:,1]-4.4,.5)),length); length*=1+.08*sm(3.5,6.5,p[:,2])*sm(7,8.5,p[:,1]); thick=(.09+1.0*top+.42*sm(1,-5,p[:,2])*sm(-2,5,p[:,1]))*(1-.86*nape)*rng.uniform(.5,1.12,len(p))
def lay(p,dr,length):
    q=p+dr*length[:,None]; d_,i=tree.query(q); i=ui[i]; m=N[i]; return q-((q-X3[i])*m).sum(1,keepdims=True)*m,m,vl[i]
tip0,nt,lt=lay(p,dr,length*.75); jit=rng.normal(0,.22,len(p)); py=p[:,1]+jit; pz=p[:,2]+jit*.6; edge=np.where((pz>4.2)&(np.abs(p[:,0])<6.7),sm(7.4,8.9,py),np.where(pz>-2.4,sm(3.0,3.5,py),sm(-4.7,-2.2,py))); mid=sm(4.6,3.8,np.abs(p[:,0])); fr0=sm(3.5,6.,p[:,2])*sm(10.75,11.15,py)*mid; dens=np.maximum(sm(.165+.02*mid,.075,lu)**1.2*sm(.25,.12,lt),.85*fr0)*edge*(earness(p)<.25)*~((np.abs(p[:,0])>6)&(p[:,1]<4.55)&(p[:,2]>-2.7)&(p[:,2]<1.35)); keep=rng.random(len(p))<dens
print('roots kept',keep.sum(),'of',len(p)); p,n,dr,length,thick=[a[keep] for a in (p,n,dr,length,thick)]
tip,nt,_=lay(p,dr,length); fr=sm(0.,8.,p[:,2])*sm(5,8,p[:,1]); thick*=1-.78*fr; tip=tip+nt*thick[:,None];
ctrl=p+(tip-p)*.45+n*(thick*.62)[:,None]
cl=rng.choice(len(p),len(p)//16,False); _,ci=cKDTree(p[cl]).query(p); ci=cl[ci]; pull=(.45*rng.random(len(p)))[:,None]; tip=tip+((tip[ci]-p[ci])+p-tip)*0+((tip[ci])-tip)*pull*.8; g_=np.linalg.norm(tip-p,axis=1); print('hair length',np.percentile(g_,[5,50,95]).round(2))
# none grows into an ear: one that would is cut short of it, or is not there
for k_ in (.7,.5,.35):
    bad=(earness(tip)>.3)|(earness(ctrl)>.3)|(earness((ctrl+tip)/2)>.3); ctrl[bad]=p[bad]+(ctrl[bad]-p[bad])*k_/.8; tip[bad]=p[bad]+(tip[bad]-p[bad])*k_/.8+n[bad]*.12
bad=(earness(tip)>.3)|(earness(ctrl)>.3); print('in the ears',bad.sum()); p,ctrl,tip=p[~bad],ctrl[~bad],tip[~bad]
cosine=lambda a,b:(a*b).sum(1)/(np.linalg.norm(a,axis=1)*np.linalg.norm(b,axis=1)+1e-9); curl=cosine(ctrl-p,tip-ctrl)<.45; print('curled back on themselves',curl.sum()); p,ctrl,tip=p[~curl],ctrl[~curl],tip[~curl]
hair=np.stack([p,ctrl,tip],1)
# ---- brows, off the darkest of the skin's picture; lashes, off the edge of the lids
tf=Texels(tri(F4[FACE]),UV[tri(T4[FACE])],2048); lum=at['face'].astype(np.float32)@np.float32([.3,.55,.15]); q=tf.at(X3); nq=tf.at(N); Qm=np.zeros((2048,2048,3)); Qm[tf.on]=q
# which way each hair of a brow lies is in the picture: across the grain is where it changes most
ld=np.log(np.maximum(lum,.02)); hp=ld-gaussian_filter(ld,5); gy,gx=np.gradient(gaussian_filter(hp,.8)); Jxx,Jyy,Jxy=[gaussian_filter(z,7) for z in (gx*gx,gy*gy,gx*gy)]; th_=.5*np.arctan2(2*Jxy,Jxx-Jyy)+np.pi/2; sure=np.hypot(Jxx-Jyy,2*Jxy)/(Jxx+Jyy+1e-9)
soft_=gaussian_filter(lum,6)[tf.on]; brow=(q[:,1]>4.3)&(q[:,1]<7.2)&(np.abs(q[:,0])>.9)&(np.abs(q[:,0])<6.4)&(q[:,2]>4.5); w=brow*np.clip(.17-soft_,0,None)**1.1; w=w*(cKDTree(np.concatenate([np.array(e['upper']) for e in eyes])).query(q)[0]>1.2); s_=rng.choice(len(q),760,False,p=w/w.sum()); near=np.array([len(z) for z in cKDTree(q[s_]).query_ball_point(q[s_],.4)]); print('brow hairs on their own',(near<9).sum()); s_=s_[near>=9]; bp=q[s_]; bn=nq[s_]; bn/=np.linalg.norm(bn,axis=1,keepdims=True); sg=np.sign(bp[:,0]); xo=sm(1,5.8,np.abs(bp[:,0]))
yx=np.stack(np.where(tf.on),-1)[s_]; t_=th_[yx[:,0],yx[:,1]]; e_=6; at2=lambda s:np.stack([map_coordinates(Qm[...,c],[yx[:,0]+s*e_*np.sin(t_),yx[:,1]+s*e_*np.cos(t_)],order=1) for c in range(3)],-1); bd=tan(at2(1)-at2(-1),bn); bd*=np.sign(bd[:,0]*sg+bd[:,1]*.45)[:,None]
ang=np.radians(58-78*xo); model=tan(np.stack([sg*np.cos(ang),np.sin(ang),0*ang],-1),bn); bad=(sure[yx[:,0],yx[:,1]]<.25)|((bd*model).sum(1)<.35); bd=tan(np.where(bad[:,None],model,bd)+rng.normal(0,.12,bp.shape),bn); print('lie as in the picture',(~bad).sum(),'of',len(bad))
bl_=(.42+.34*np.sin(np.pi*xo))*rng.uniform(.6,1.1,len(bp)); bt,bm,_=lay(bp,bd,bl_); lift=rng.uniform(.015,.075,len(bp)); bt=bt+bm*lift[:,None]; brows=np.stack([bp-bn*.01,bp+(bt-bp)*.5+bn*(lift*.8)[:,None],bt],1)
lash=[]
for e in eyes:
    for kind,nm,k1 in (('upper',165,1),('lower',30,0)):
        c=np.array(e[kind]); s_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]; s_/=s_[-1]; cen=np.array(e['center']); u=np.sort(rng.random(nm))**.85*.86+.12  # from the inner corner, where there are none
        if abs(c[0,0])>abs(c[-1,0]): u=1-u
        r=np.stack([np.interp(u,s_,c[:,i]) for i in range(3)],-1); lat=(r[:,0]-cen[0])/1.5; fan=np.clip(lat*np.sign(cen[0]),-.7,1)
        # out from the lid's edge and a little down, fanning to the sides; nearly straight, the end turned up a little
        if k1: d_=np.stack([lat*.62+rng.normal(0,.06,nm),-.3+rng.normal(0,.05,nm)+.1*np.abs(lat),np.ones(nm)],-1); ln=(.56+.24*fan)*rng.uniform(.75,1.1,nm); bend=np.array([0,-.03,0]); end=np.array([0,.07,0])
        else: d_=np.stack([lat*.6+rng.normal(0,.1,nm),-.7+rng.normal(0,.08,nm),np.full(nm,.8)],-1); ln=rng.uniform(.1,.24,nm); bend=np.array([0,0,.03]); end=np.array([0,.02,0])
        d_/=np.linalg.norm(d_,axis=1,keepdims=True); r=r+np.array([0,-.01 if k1 else -.02,.02]); lash.append(np.stack([r,r+d_*(ln*.5)[:,None]+bend*ln[:,None],r+d_*ln[:,None]+end*ln[:,None]],1))
lash=np.concatenate(lash)
cover=np.array([len(z) for z in cKDTree(np.concatenate([ctrl,tip])).query_ball_point(P+NN*.25,.75)]); cover=np.clip(cover/45.,0,1); ao=ao*(1-.55*cover)
# ---- where the surface turns within one edge of the mesh, the edge is cut and its middle set on the curve: ears, nostrils and lips have no corners in outline
LOOK=np.stack([ao,ear[vs[:,0]],np.clip(gloss[vs[:,0]],0,1)],-1); idx=np.array(idx).reshape(-1,3); own=vs[:,0].astype(np.int64)
for turn in range(2):
    e=np.concatenate([idx[:,[0,1]],idx[:,[1,2]],idx[:,[2,0]]]); u_=np.unique(np.sort(e,1),axis=0); a,b_=u_.T; ln=np.linalg.norm(P[a]-P[b_],axis=1); m=(P[a]+P[b_])/2; eyed=np.min([np.linalg.norm(m-np.array(q['center']),axis=1) for q in eyes],0)<2.5
    cut=((NN[a]*NN[b_]).sum(1)<np.cos(np.radians(15)))&(ln>.06)&~eyed&(np.abs(m[:,1])<9)&(L_['ao'][own[a]]>.04 if turn==0 else True); a,b_=a[cut],b_[cut]; m=m[cut]; pull=lambda i:((m-P[i])*NN[i]).sum(1,keepdims=True)*NN[i]
    P2=m-.25*(pull(a)+pull(b_)); n2=NN[a]+NN[b_]; n2/=np.linalg.norm(n2,axis=1,keepdims=True)+1e-9; new={(x,y):len(P)+k for k,(x,y) in enumerate(zip(a.tolist(),b_.tolist()))}; P=np.concatenate([P,P2]); NN=np.concatenate([NN,n2]); U=np.concatenate([U,(U[a]+U[b_])/2]); LOOK=np.concatenate([LOOK,(LOOK[a]+LOOK[b_])/2]); own=np.concatenate([own,own[a]]); out=[]
    for t in idx.tolist():
        k=[new.get((min(t[i],t[(i+1)%3]),max(t[i],t[(i+1)%3]))) for i in range(3)]; c=sum(q is not None for q in k)
        if c==0: out.append(t); continue
        if c==3: x,y,z=k; out+=[[t[0],x,z],[x,t[1],y],[z,y,t[2]],[x,y,z]]; continue
        r=next(i for i in range(3) if k[i] is not None and (c==1 or k[(i+1)%3] is not None)); t=t[r:]+t[:r]; k=k[r:]+k[:r]
        out+=[[t[0],k[0],t[2]],[k[0],t[1],t[2]]] if c==1 else [[k[0],t[1],k[1]],[t[0],k[0],k[1]],[t[0],k[1],t[2]]]
    idx=np.array(out); print('finer',len(P),len(idx))
assert len(P)<65536
# ---- one file: a header, then arrays, everything in 16 bits
allp=np.concatenate([P,JV,hair.reshape(-1,3),lash.reshape(-1,3)]); lo_=allp.min(0); sp_=(allp.max(0)-lo_).max(); qz=lambda a:np.round((a-lo_)/sp_*65535).clip(0,65535).astype('<u2'); nz=lambda a:np.round(a*127).clip(-127,127).astype('i1')
import pack, gzip, os
idx,old=pack.order(idx,len(P)); P,NN,U,LOOK=P[old],NN[old],U[old],LOOK[old]
hq=qz(hair.reshape(-1,3)).reshape(-1,9)[pack.morton(hair[:,0],.35)]; bq=qz(brows.reshape(-1,3)).reshape(-1,9); bq=bq[pack.morton(brows[:,0],.2)]; lq=qz(lash.reshape(-1,3)).reshape(-1,9); U=U.copy(); U[:,1]=1-U[:,1]  # the picture is read from its top
def tuft(a):
    """A hair is where it stands, and from there how far it goes."""
    a=a.astype(np.int64); d=a.copy(); d[:,3:6]-=a[:,:3]; d[:,6:]-=a[:,:3]; return d
head={'low':lo_.round(5).tolist(),'span':round(float(sp_),5),'eyes':eyes,'arrays':{}}; blob=b''; sizes={}
def put(name,raw,**kw):
    global blob
    head['arrays'][name]=dict(at=len(blob),**kw); blob+=raw; sizes[name]=round(len(gzip.compress(raw,9))/1024,1)
def table(name,a,shift,delta=True): put(name,pack.rows(a,shift,delta),count=len(a),stride=a.shape[1],shift=shift,**({} if delta else {'plain':1}))
JI,oj=pack.order(JI,len(JV)); JV,jn=JV[oj],jn[oj]; J_uv=np.concatenate(JU)[oj]; J_uv=np.round(J_uv*65535).clip(0,65535)
table('headPosition',qz(P),2); table('headNormal',pack.octa(NN),5); table('headUv',np.round(U*65535).clip(0,65535),3); table('headLook',np.round(LOOK*65535).clip(0,65535),10); put('headIndex',pack.index(idx.reshape(-1)),count=int(idx.size))
table('bodyPosition',qz(JV),2); table('bodyNormal',pack.octa(jn),6); table('bodyUv',J_uv,0); put('bodyIndex',pack.index(JI.reshape(-1)),count=int(JI.size))
for name,a in (('hair',hq),('brows',bq),('lashes',lq)): t_=tuft(a); table(name+'Root',t_[:,:3],2); table(name+'Way',t_[:,3:],5 if name=='hair' else 3,False)
print(sizes)
for e in eyes: e['upper']=[[round(float(v),3) for v in q_] for q_ in np.array(e['upper'])]; e['lower']=[[round(float(v),3) for v in q_] for q_ in np.array(e['lower'])]
h=json.dumps(head,separators=(',',':')).encode(); out=struct.pack('<I',len(h))+h+blob; z=gzip.compress(out,9,mtime=0); open('w/head.bin','wb').write(out); open('w/head.bin.gz','wb').write(z); print('file',len(out)//1024,'KB, packed',len(z)//1024,'KB','corners',len(P),'hairs',len(hair),len(brows),len(lash))
f=(np.clip(at['face'].astype(np.float32),0,1)**(1/2.2)*255).round().astype(np.uint8); b_=(np.clip(at['back'].astype(np.float32),0,1)**(1/2.2)*255).round().astype(np.uint8); A2=np.zeros((2048,2560,3),np.uint8); A2[:,:2048]=f; b5=np.array(Image.fromarray(b_).resize((512,1024),Image.LANCZOS)); A2[:1024,2048:]=b5; A2[1024:,2048:]=b5[-1:]
Image.fromarray(A2).save('w/skin.png'); Image.fromarray(A2).save('w/skin.webp',quality=86,method=6); import os; print('skin',os.path.getsize('w/skin.webp')//1024,'KB')

print('hairline in front',[ (x_, round(float(p[(np.abs(p[:,0]-x_)<.4)&(p[:,2]>4)][:,1].min()),2) if ((np.abs(p[:,0]-x_)<.4)&(p[:,2]>4)).any() else None) for x_ in (-6,-4,-2,0,2,4,6)])
import shutil; [shutil.copy('w/'+f,'../../src/assets/men/'+f) for f in ('head.bin.gz','skin.webp')]
