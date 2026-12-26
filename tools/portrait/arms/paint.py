# The arm's skin, painted on what is under it: its colour, its small relief, and what of it shines. Everything is laid by place and not by picture, so no seam shows.
from layout import *
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
import time
T0=time.time(); u=dict(np.load('under.npz')); M=u['hit']&(u['hit1']>=0); X=u['place'][M].astype(float); N=u['normal'][M].astype(float); N/=np.linalg.norm(N,axis=1,keepdims=True); cav=u['cav'][M].astype(float); lab=u['lab'][M]; tri1=u['hit1'][M]; rest=u['rest']; bones=u['restbones']  # index middle ring little thumb
n_=lambda v:np.asarray(v,float)/np.linalg.norm(v); sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); bell=lambda x,s:np.exp(-(x/s)**2/2)
back=n_([.887,.454,.091]); up=n_(np.array([-.437,.886,-.155])-back*(np.array([-.437,.886,-.155])@back)); rt=np.cross(up,back)
def lattice(P,seed):
    """Smooth noise from numbers at whole places, reckoned and not stored: the arm is long and the grain fine."""
    i=np.floor(P).astype(np.int64); f=P-i; f=f*f*(3-2*f); out=np.zeros(len(P))
    for c in range(8):
        o=np.array([c&1,c>>1&1,c>>2&1]); q=i+o; h=(q[:,0]*73856093^q[:,1]*19349663^q[:,2]*83492791^seed*2654435761)&0xffffffff; h=((h^h>>15)*2246822519)&0xffffffff; h=((h^h>>13)*3266489917)&0xffffffff; h^=h>>16; out+=np.where(o,f,1-f).prod(1)*(h/2**31-1)
    return out
TURN=np.linalg.qr(np.random.default_rng(1).normal(0,1,(3,3)))[0]
def noise(scale,seed,octaves=1):
    out=0
    for o in range(octaves): out=out+.5**o*lattice((X@TURN+o*7.7)/(scale/2**o),seed*10+o)
    return out/out.std()
def tick(n): print(n,round(time.time()-T0,1),flush=True)
# --- where on the arm each point is
hand=lab<=1; e,w=rest[1],rest[2]; ax=n_(w-e); along=(X-e)@ax/np.linalg.norm(w-e)     # 0 elbow, 1 wrist
seam=np.concatenate([X[lab==0][cKDTree(X[lab==1]).query(X[lab==0],distance_upper_bound=.06)[0]<.06]]); d=cKDTree(seam).query(X,workers=4)[0]; strip=cKDTree(X[lab==2][::7]).query(X,workers=4)[0]
sd=np.where(lab==1,d,np.where(lab==0,-d,-3)); palm=sm(-.28,.32,sd+.10*noise(.5,1,2))*np.where(lab==1,sm(-.1,.9,strip),np.where(lab==0,sm(.3,1.4,strip),0)); dors=1-palm
near=np.full(len(X),9.); seg=np.zeros(len(X),int); s_=np.zeros(len(X)); 
FI=np.zeros(len(X),int)
for f in range(5):
    q=bones[f]
    for i in range(3):
        a,b=q[i],q[i+1]; L=np.linalg.norm(b-a); t=np.clip((X-a)@(b-a)/L/L,0,1); dd=np.linalg.norm(X-a-t[:,None]*(b-a),axis=1); k=hand&(dd<near); near[k]=dd[k]; seg[k]=i; s_[k]=t[k]*L; FI[k]=f
# along the finger from each joint, and across it, on its back
def joint(f,i,ahead=0):
    q=bones[f]; a=q[i]; t=n_(q[1]-q[0]) if i==0 else n_(q[3]-q[2]) if i==3 else n_(q[i+1]-q[i])*.5+n_(q[i]-q[i-1])*.5; t=n_(t); r=X-a-ahead*t; s=r@t; nb=back if f<4 else n_(N[(lab==0)&(np.linalg.norm(X-q[3],axis=1)<1.)].mean(0)); c=n_(np.cross(t,nb)); return s,r@c,np.linalg.norm(r,axis=1),(FI==f)|(i==0)
print('ready',round(time.time()-T0,1),'palm',palm[hand].mean().round(2))
mel=np.zeros(len(X)); hem=np.zeros(len(X)); vein=np.zeros(len(X)); rise=np.zeros(len(X)); shine=np.full(len(X),.22); lines=np.zeros(len(X))
# --- broad patches, then small ones
mel+=.040*noise(2.6,11,2)*(1-.6*palm)+.018*noise(.55,12,2)+.022*noise(.10,13); hem+=.040*noise(2.0,14,2)+.032*noise(.38,15,2)+.024*noise(.11,16)
tick('joints'); # --- joints: darker, redder, wrinkled across
for f in range(5):
    for i,(h,m,size) in enumerate(((.17,.09,.95),(.23,.20,.68),(.18,.10,.48)) if f<4 else ((.08,.05,.9),(.16,.10,.85),(.21,.18,.64))):
        s,c,r,own=joint(f,i,-.05 if i else .1); k=np.exp(-((s/size)**2+(c/(size*1.05))**2)/1.1)*dors*own*(r<3); hem+=h*k; mel+=m*k*(1+.25*noise(.2,20+i))
        if i or f==4 and i==1:   # folds: arcs across the joint, close together at its middle
            q=s+.10*noise(.35,30+f*3+i,2)+.22*c*c*np.sign(s); wave=np.abs(((q/(.15+.05*np.abs(s)))%1)-.5)*2; fold=sm(.72,1.,wave)*bell(s,size*.62)*bell(c,size*.62)*dors*own*(r<2.4); fold*=np.clip(.75+.5*noise(.22,40+f*3+i),0,1.3); rise-=.017*fold; hem+=.20*fold; mel+=.34*fold
tick('the palm'); # --- the palm: lighter, blotched, its pads redder
mel-=.30*palm; blot=noise(.42,50,2); hem+=palm*(.05+.035*np.clip(blot,-1.2,2))
for f in range(5):
    s,c,r,own=joint(f,3,-.55); hem+=.15*palm*own*np.exp(-(r/.8)**2); mel+=.04*palm*own*np.exp(-(r/.8)**2)
    s,c,r,own=joint(f,3,0); hem+=.14*dors*own*np.exp(-(r/1.0)**2)           # round the nails
    if f<4: r=np.linalg.norm(X-bones[f][0]+back*1.2,axis=1); hem+=.07*palm*np.exp(-(r/.9)**2)
th=bones[4]; mid=th[0]*.45+th[1]*.55-back*1.2; hem+=.09*palm*np.exp(-(np.linalg.norm(X-mid,axis=1)/1.9)**2); hy=bones[3][0]*.42+w*.58-back*1.2-rt*.0; hem+=.09*palm*np.exp(-(np.linalg.norm(X-hy,axis=1)/2.0)**2)
tick('hollows'); # --- hollows and creases of the sculpt itself
fine,mid_,wide=cav.T; deep=np.clip(fine*70,0,1.4)*(1-.75*np.exp(-(np.linalg.norm(X-(th[0]+back*.6),axis=1)/1.8)**2)); hem+=deep*(.10*dors+.30*palm); mel+=deep*(.12*dors+.12*palm)
# --- the arm: the side that sees the sun; the elbow; the crook of it, thin and bluish
arm=~hand; ra=X-e-((X-e)@ax)[:,None]*ax; ra/=np.linalg.norm(ra,axis=1,keepdims=True); sun=ra@back; mel+=arm*(.10*sun); 
o_=n_(-(n_(w-e)-n_(e-rest[0]))); el=e+o_*4.0; r=np.linalg.norm(X-el,axis=1); k=np.exp(-(r/2.2)**2); hem+=.20*k; mel+=.20*k*(1+.3*noise(.3,60)); q=((X-el)@ax)+.12*noise(.5,61,2); fold=sm(.7,1,np.abs((q/.42)%1-.5)*2)*np.exp(-(r/2.)**2); rise-=.010*fold; mel+=.12*fold
tick('veins'); # --- veins: under the skin of the back of the hand and up the forearm
S1=cKDTree(X)
def onhand(x,y): b=X@back; m=np.flatnonzero((np.abs(X@rt-x)<.15)&(np.abs(X@up-y)<.15)&(lab!=1)); return X[m[np.argmax(b[m])]] if len(m) else None
side_=n_(np.cross(ax,back))
def onarm(t,deg): c=e+(w-e)*t; dr=np.cos(np.radians(deg))*n_(back-ax*(back@ax))+np.sin(np.radians(deg))*side_; k=np.flatnonzero((lab!=0)&(lab!=1)&(np.abs(along-t)<.012)); q=X[k]-c; q=q-(q@ax)[:,None]*ax; return X[k[np.argmax((q/np.linalg.norm(q,axis=1,keepdims=True))@dr)]]
VE=[(.105,1.,[onhand(*p) for p in ((-13.0,51.6),(-12.8,53.4),(-12.0,55.4),(-12.1,57.4),(-13.0,59.4))]),(.09,.9,[onhand(*p) for p in ((-11.0,51.4),(-11.3,52.9),(-12.8,53.6))]),(.10,1.,[onhand(*p) for p in ((-9.0,51.1),(-9.4,53.),(-9.3,55.),(-8.2,57.2),(-7.5,59.4))]),(.08,.8,[onhand(*p) for p in ((-11.3,52.9),(-10.4,53.7),(-9.4,53.2))]),(.075,.7,[onhand(*p) for p in ((-9.3,55.),(-10.7,56.4),(-12.1,57.4))]),
    (.12,.75,[onhand(-13.0,59.4)]+[onarm(t,a) for t,a in ((.93,40),(.8,52),(.62,66),(.42,84),(.2,104),(.02,118))]),(.11,.6,[onhand(-7.5,59.4)]+[onarm(t,a) for t,a in ((.9,-50),(.72,-68),(.5,-92),(.25,-118),(.03,-140))]),(.085,.5,[onarm(t,a) for t,a in ((.97,178),(.8,170),(.6,150),(.38,142),(.12,134))]),(.08,.5,[onarm(t,a) for t,a in ((.96,150),(.78,140),(.62,120),(.5,78))])]
for j,(wide_,much,pts) in enumerate(VE):
    pts=np.array([p for p in pts if p is not None]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]; t=np.linspace(0,L[-1],int(L[-1]/.05)+2); from_=np.stack([np.interp(t,L,pts[:,c]) for c in range(3)],1); from_=gaussian_filter(from_,(12,0),mode='nearest'); r=np.random.default_rng(70+j); wob=np.stack([gaussian_filter(r.normal(0,1,len(t)),14,mode='nearest') for _ in range(3)],1); wob/=wob.std(0)+1e-9; from_=from_+wob*.12; from_=X[S1.query(from_)[1]]; from_=gaussian_filter(from_,(4,0),mode='nearest'); dd,k=cKDTree(from_).query(X,distance_upper_bound=.6); ok=np.isfinite(dd); fade=np.zeros(len(X)); kk=k[ok]/len(from_); fade[ok]=sm(0,.12,kk)*sm(1.,.9,kk) if j not in (0,2) else sm(0,.15,kk); dd=np.where(ok,dd,9); vein=np.maximum(vein,much*fade*bell(dd,wide_*1.7)); rise+=.020*much*fade*bell(dd,wide_*1.1)*np.where(hand,1,.6)
vein*=1-.8*palm
tick('the net'); # --- the net of fine lines in all skin; along the forearm it is wider
def net(cell,seed,k=3):
    r=np.random.default_rng(seed); area=(u['px'][tri1]**2); n=int(area.sum()/cell**2*1.0); i=r.choice(len(X),n,p=area/area.sum()); d=cKDTree(X[i]).query(X,k=2,workers=4)[0]; return np.clip(1-(d[:,1]-d[:,0])/(cell*.30),0,1)
g=np.where(hand,net(.10,81),net(.17,82)); soft=.6+.4*np.clip(noise(.8,83)+.4,0,1.3); lines=g*dors*soft; rise-=lines*np.where(hand,.0036,.0028); mel+=.085*lines; g2=net(.34,84)**2; rise-=.005*g2*dors*hand*soft; mel+=.08*g2*dors*hand
g3=net(.42,85)**3*palm; rise-=.0045*g3; hem+=.10*g3; rise+=.0012*noise(.07,86)*(1-.5*palm)
tick('nails'); # --- nails
nail=np.zeros((H,W)); moon=np.zeros((H,W)); edge=np.zeros((H,W)); cv=np.zeros((H,W)); cv[M]=fine
tip2=[]; I=np.argwhere(M); tree=cKDTree(X[lab==0]); back_px=I[lab==0]
for f in range(5):
    q=bones[f]; a=q[3]-n_(q[3]-q[2])*(.55 if f<4 else .75); nb=back if f<4 else n_(N[(lab==0)&(np.linalg.norm(X-q[3],axis=1)<1.)].mean(0)); c0=back_px[tree.query(a+nb*.75)[1]].astype(float); far=back_px[tree.query(q[3]+nb*.2)[1]].astype(float)
    for _ in range(6):   # the hollow all round it, looked for from its middle
        A=np.linspace(0,2*np.pi,72,endpoint=False); R_=np.arange(8,36,.5); yy=c0[0]+R_[:,None]*np.sin(A); xx=c0[1]+R_[:,None]*np.cos(A); v=map_coordinates(cv,[yy,xx],order=1)*np.exp(-((R_[:,None]-22)/11)**2); rr=R_[v.argmax(0)]; good=v.max(0)>.004; rr=np.where(good,rr,np.nan); med=np.nanmedian(rr); rr=np.where(np.abs(rr-med)>.45*med,np.nan,rr); idx=np.arange(72); g_=np.isfinite(rr); rr=np.interp(idx,np.r_[idx[g_]-72,idx[g_],idx[g_]+72],np.tile(rr[g_],3)); rr=gaussian_filter(rr,1.6,mode='wrap'); py,px_=c0[0]+rr*np.sin(A),c0[1]+rr*np.cos(A); c0=np.array([(py.min()+py.max())/2,(px_.min()+px_.max())/2])
    yy,xx=np.mgrid[int(c0[0])-50:int(c0[0])+50,int(c0[1])-50:int(c0[1])+50]; ok=(yy>=0)&(xx>=0)&(yy<H)&(xx<W); dy,dx=yy-c0[0],xx-c0[1]; ang=np.arctan2(dy,dx)%(2*np.pi); rad=np.hypot(dy,dx); lim=np.interp(ang/(2*np.pi)*72,np.arange(73),np.r_[rr,rr[0]]); q_=np.where(ok,sm(1.02,.90,rad/lim),0); d_=n_(far-c0); s=(dy*d_[0]+dx*d_[1])/(np.interp((np.arctan2(d_[0],d_[1])%(2*np.pi))/(2*np.pi)*72,np.arange(73),np.r_[rr,rr[0]])); c=(-dy*d_[1]+dx*d_[0])/med
    yy,xx=np.clip(yy,0,H-1),np.clip(xx,0,W-1); nail[yy,xx]=np.maximum(nail[yy,xx],q_); moon[yy,xx]=np.maximum(moon[yy,xx],q_*sm(-.50,-.66,s+.30*c*c)*(1. if f in(0,1,4) else .5)); edge[yy,xx]=np.maximum(edge[yy,xx],q_*sm(.70,.80,s+.16*c*c)); print('nail',f,c0.round(),rr.min().round(1),rr.max().round(1))
nl,mo,ed=nail[M],moon[M],edge[M]
mel*=1-nl; hem*=1-nl; mel+=nl*(-.34+.03*noise(.3,90)); hem+=nl*(.22+.04*noise(.25,91)-.16*mo-.32*ed); mel-=nl*(.10*mo+.12*ed); rise*=1-nl; vein*=1-nl; lines*=1-nl
shine=np.where(hand,.26,.20)+.10*palm; shine=shine*(1-nl)+nl*.80; shine-=.10*lines
tick('colour'); # --- colour: the brown and the red of skin, over this person's own
srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055); lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
own=lin(np.array([166,128,107])/255.); MEL=np.array([.42,.72,1.05]); HEM=np.array([.16,.82,.70]); m0,h0=np.median(mel[(lab==0)&(nl<.1)]),np.median(hem[(lab==0)&(nl<.1)]); C=own*np.exp(-(mel-m0)[:,None]*MEL-(hem-h0)[:,None]*HEM)*np.exp(-vein[:,None]*np.array([.130,.045,.030])); C=C*(1-ed[:,None]*.35)+ed[:,None]*.35*np.array([.62,.55,.46])
img=np.zeros((H,W,3)); img[M]=C; print('colours',[(n,(srgb(np.median(C[k],0))*255).round()) for n,k in (('back',(lab==0)&(nl<.1)),('palm',palm>.9),('wrist',lab==2),('arm',lab==3),('nail',nl>.9))])
tick('hair'); # --- hair: fine and dark, down the outer side of the forearm; a few on the back of the hand and on the fingers
gx,gy=u['gx'],u['gy']; r=np.random.default_rng(99); from PIL import ImageDraw; him=Image.new('L',(W*2,H*2)); dr=ImageDraw.Draw(him); HM=u['hit1']
area=u['px'][tri1]**2; way=n_(np.array([0,0,0]))if False else None
def strokes(weight,count,length,dark,slant):
    pr=weight*area; pr=np.clip(pr,0,None); pr/=pr.sum(); made=0
    for i in r.choice(len(X),count,p=pr):
        y,x=I[i]+.5; L=length*r.uniform(.6,1.35); turn=r.normal(0,.22); bend=r.normal(0,.35); pts=[(x*2,y*2)]; st=L/7
        for k in range(7):
            yi,xi=int(y),int(x)
            if not(0<=yi<H and 0<=xi<W) or HM[yi,xi]<0: break
            t=HM[yi,xi]; n=u['normal'][yi,xi]; P=u['place'][yi,xi]; d=ax*1.0; r_=P-e; r_=r_-(r_@ax)*ax; round_=np.cross(ax,n_(r_)); d=d+round_*slant(P); d=d-n*(d@n); d=n_(d); c=np.cross(n,d); a=turn+bend*k/7; d=d*np.cos(a)+c*np.sin(a); x+=gx[t]@d*st; y+=gy[t]@d*st; pts.append((x*2,y*2))
        if len(pts)>2: dr.line(pts,fill=int(255*min(1,dark*r.uniform(.5,1.)*.034/u['px'][tri1[i]])),width=1); made+=1
    return made
fa=(lab>=2)&(along>.02)&(along<.99); outer=sm(-.35,.55,sun+.15*noise(1.5,95)); dens=np.where(fa,outer*sm(.0,.25,along)*sm(1.0,.70,along)*.9+.05*sm(1.,.8,along),0)
n1=strokes(dens,1500,1.35,.85,lambda P:-.55); up_=(lab==3)&(along<.0); n2=strokes(np.where(up_,.2+.8*sm(-.2,.6,sun),0),260,.9,.45,lambda P:-.3)
db=(lab==0)&(nl<.05); y_=X@up; x_=X@rt; ph=np.zeros(len(X))
for f in range(4): s,c,rr_,o=joint(f,0,1.9 if f<3 else 1.5); ph=np.maximum(ph,o*np.exp(-(s/.75)**2-(c/.55)**2))
n3=strokes(np.where(db,ph*dors,0),130,.62,.55,lambda P:0.); n4=strokes(np.where(db,sm(-11,-7.6,x_)*sm(53,55,y_)*dors,0),120,.8,.5,lambda P:-.3); print('hairs',n1,n2,n3,n4)
ha=np.array(him.resize((W,H),Image.BOX)).astype(float)/255; ha=np.where(M,ha,0); img=img*(1-ha[...,None]*.80)+ha[...,None]*.80*np.array([.030,.019,.013])
tick('relief'); # --- relief: the sculpt's own over the coarse mesh, and what is drawn above
hgt=np.zeros((H,W)); hgt[M]=rise; hgt+=ha*.0015; idx=distance_transform_edt(~M,return_distances=False,return_indices=True); hgt=hgt[idx[0],idx[1]]; hy_,hx_=np.gradient(hgt); t=tri1; Nl=u['low'][M]; Nl/=np.linalg.norm(Nl,axis=1,keepdims=True)
T=gx[t]-Nl*(gx[t]*Nl).sum(1,keepdims=True); B=gy[t]-Nl*(gy[t]*Nl).sum(1,keepdims=True); sc=1/np.maximum(np.linalg.norm(T,axis=1),np.linalg.norm(B,axis=1))[:,None]; T*=sc; B*=sc
tb=(T*B).sum(1); tt_=(T*T).sum(1); bb=(B*B).sum(1); a=(N*T).sum(1); b=(N*B).sum(1); de=tt_*bb-tb*tb; x=(a*bb-b*tb)/de; y=(b*tt_-a*tb)/de; z=np.maximum((N*Nl).sum(1),.2); sx,sy=x/z,y/z; pc=1/u['px'][t]
sx=sx-hx_[M]*pc; sy=sy-hy_[M]*pc; l=1/np.sqrt(1+sx*sx+sy*sy); nm=np.zeros((H,W,3)); nm[M]=np.stack([sx*l*.5+.5,sy*l*.5+.5,shine],1)
def spill(A): return A[idx[0],idx[1]]
img,nm=spill(img),spill(nm); Image.fromarray((np.clip(srgb(img),0,1)*255+.5).astype(np.uint8)).save('arm_colour.png'); Image.fromarray((np.clip(nm,0,1)*255+.5).astype(np.uint8)).save('arm_relief.png')
pm=np.zeros((H,W)); pm[M]=np.maximum(palm,.75*nl); np.save('palm.npy',spill(pm).astype(np.float32)); print('done',round(time.time()-T0,1))
