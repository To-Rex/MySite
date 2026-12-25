# What moves: every shape as it is on this head, and the mouth behind the lips. Everything in ICT's own numbering, 0:21451 (face, back, socket, gums, teeth).
import scipy.sparse as sp, scipy.sparse.linalg as sl
from expr import *
from scipy.spatial import cKDTree
from free import path,l
NT=21451; T_=lambda V:V@R.T*s+t; G=T_(B[:NT]); G[:9409]=HERE[:9409]; G[9409:11248]=HERE[9409:11248]
used=np.zeros(NT,bool); used[np.unique(F4[:11144][F4[:11144]>=0])]=1
# ---- the socket hangs from the lips of this head
SF=tri(F4[11144:14034]); sock=np.unique(SF); mouth=(SF[(SF>=11248).any(1)]); keep=(mouth<13294).all(1); SM=mouth[keep]; ids=np.unique(SM); rim=ids[ids<11248]; inn=ids[ids>=11248]
e=np.unique(np.sort(np.concatenate([SM[:,[0,1]],SM[:,[1,2]],SM[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(NT,NT)).tocsr(); deg=np.asarray(A.sum(1)).ravel(); Lp=sp.diags(deg)-A
def hang(D,much=.02): D=D.copy(); K=(Lp+much*sp.eye(NT)).tocsr(); D[inn]=sl.splu(K[inn][:,inn].tocsc()).solve(-(K[inn]@np.where((np.arange(NT)<11248)[:,None],D,0))); return D
off=np.zeros((NT,3)); off[rim]=HERE[rim]-T_(B[rim]); off=hang(off); G[inn]=T_(B[inn])+off[inn]
# ---- plain shapes
SH={n:(Z_[n][:NT].astype(float)*s@R.T) for n in NAMES}
# ---- the lids go round the ball
eyes=json.loads(str(np.load('w/head.npz')['eyes'])); RINGS=(l(36,37,38,39,40,41,36),l(42,43,44,45,46,47,42)); BALL=1.5; info=[]
def ball(i0,i1): q=B[i0:i1]; A_=np.c_[2*q,np.ones(len(q))]; r=np.linalg.lstsq(A_,(q**2).sum(1),rcond=None)[0]; return r[:3],np.sqrt(r[3]+(r[:3]**2).sum())
def ang(P): return np.arctan2(P[...,0],P[...,2]),np.arctan2(P[...,1],np.hypot(P[...,0],P[...,2])),np.linalg.norm(P,axis=-1)
def back(a,e_,r): return np.stack([np.sin(a)*np.cos(e_),np.sin(e_),np.cos(a)*np.cos(e_)],-1)*r[...,None]
# how far above the edge the fold of each upper lid is, cm, along the opening (cm from the middle of the ball): read off the portrait at rest, square on. A lid moved by one distance all along pulls the fold down where the two are closest
FOLD={'R':((-.75,-.38,0,.38,.75,1.13,1.43),(.44,.255,.195,.22,.29,.41,.42)),'L':((-1.28,-1.05,-.75,-.38,0,.38,.75,1.13),(.49,.48,.375,.25,.22,.31,.405,.5))}
over=lambda side,a:np.interp(np.sin(a)*1.55,*FOLD[side])
LID=('eyeBlink','eyeSquint','eyeWide','eyeLookUp','eyeLookDown')
# where the edge of the upper lid comes to lie when the eye is shut, and how far over it the fold is then, degrees up the ball at so many along it (0 is ahead, more is to the person's left):
# read off the photographs with the eyes shut by hand (shut/lines.py), and set to the inner corners this head has. The outer corner goes down with them, further on their left
SHUT={'R':((-42,-40,-30,-20,-10,0,10,20,30,40,50,60,70),(-19.5,-20,-20,-19.7,-18.7,-17.7,-16,-15,-14.3,-14,-14.5,-15,-14.5),(15,15,16,17,17.5,17,16,15,13.5,12.5,12.5,13,13)),
      'L':((-67,-60,-50,-40,-30,-20,-10,0,10,20,30,40,50,58),(-15.5,-16.5,-16.2,-15.8,-15.8,-16.8,-18.2,-20.2,-21.8,-23,-23.8,-24,-23.5,-22.5),(13,13,13,14,15,16.5,18.5,20,20.5,20,19,18,16.5,15))}
# and the picture of the shut lids (shut/picture.py), laid out flat: how far round the ball it goes, and from how low to how high, degrees
FLAT={'R':(-72.,78.),'L':(-78.,72.)}; FLAT_UP=(-34.,48.)
from scipy.interpolate import PchipInterpolator
ease=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1)); E1=tri(F4[FACE]).astype(int); E1=np.unique(np.sort(np.concatenate([E1[:,[0,1]],E1[:,[1,2]],E1[:,[2,0]]]),1),axis=0); A1=sp.coo_matrix((np.ones(2*len(E1)),(np.r_[E1[:,0],E1[:,1]],np.r_[E1[:,1],E1[:,0]])),shape=(9409,9409)).tocsr(); deg1=np.asarray(A1.sum(1)).ravel(); L1=sp.diags(deg1)-A1; K1=(L1@L1+.05*L1).tocsr()
BR=np.load('w/built.npz'); BR=BR['brows'].reshape(-1,9)[:,:3]/65535*BR['span']+BR['low']; bx=np.arange(-7.,7.1,.35); by=np.array([np.percentile(v,6)-.15 if len(v:=BR[np.abs(BR[:,0]-x)<.3][:,1])>8 else np.nan for x in bx]); under=lambda x:np.interp(x,bx[np.isfinite(by)],by[np.isfinite(by)])  # the lower edge of the brows, which stay where they are
def shut(side,P,co,skin,upper_,lower_):
    """The skin round one eye (P, from the middle of the ball) with the eye shut. In degrees round the ball: the edge of the upper lid goes down to its line and the fold to its own, and the lower lid comes to the line from under it. What is between that and the brow, the nose, the temple and the cheek is a skin drawn from the one to the other."""
    d=np.degrees; a,e,r=ang(P); a_,e_=d(a),d(e); x,line,wide=SHUT[side]; ua,ue=map(d,upper_); la,le=map(d,lower_); c0,c1=max(ua.min(),la.min()),min(ua.max(),la.max()); q=np.clip(a_,c0,c1); at_=lambda v:PchipInterpolator(x,v)(np.clip(q,x[0],x[-1]))
    line_,wide_=at_(line),at_(wide); e0=np.interp(q,ua,ue); el=np.interp(q,la,le); h=d(over(side,np.radians(q))/1.65); s=e_-e0; up=e_>=np.minimum(e0,(e0+el)/2+.5); rim=2.
    lid=np.where(s<rim,line_+s,line_+rim+(s-rim)*(wide_-rim)/(h-rim)); w=np.clip((el-e_)/34,0,1); low=e_+(line_+.6-el)*(1-w)**2*(1+w); inside=skin&(P[:,2]>0)&(a_>=c0-.5)&(a_<=c1+.5)&(r<2.3)
    known=inside&np.where(up,s<=h*1.05,(w<.35)&(r<1.95)); Y=P.copy(); Y[known]=back(a,np.radians(np.where(up,lid,low)),np.where(up,np.maximum(r,np.minimum(r,1.72)),r))[known]
    far=cKDTree(P[known]).query(P)[0]; brow=under(P[:,0]+co[0])-P[:,1]-co[1]; f=np.where(skin&~known&(far<np.where(e_>0,1.9,1.1))&(brow>0))[0]; inner=a_*(1 if side=='R' else -1); keep=ease(np.where(e_>0,np.maximum(np.maximum((far-.8)/1.1,1-brow/.45),(inner-38)/22),1)); Y[f]=sl.splu(K1[f][:,f].tocsc()).solve((K1@P)[f]*keep[f][:,None]-K1[f]@np.where(np.isin(np.arange(len(P)),f)[:,None],0,Y))
    k=(ease((inner-52)/14)*ease((1.3-far)/.5)*(skin&~(known&(r<1.6))))[:,None]
    for _ in range(25): Y=Y*(1-.7*k)+.7*k*(P+(A1@(Y-P))/np.maximum(deg1,1)[:,None])
    a2,e2,r2=ang(Y); in_=ease(1-np.maximum(np.maximum(c0-a_,a_-c1),0)/10)*(up&(Y[:,2]>0)); n_=(d(e2)-line_-wide_)/3.; r3=np.maximum(r2,np.where(in_>0,np.minimum(r,1.72),0))+in_*(.03*np.exp(-(n_-1.6)**2)-.03*np.exp(-2*n_**2)); return back(a2,e2,r3)
for vs,eye,side,rng_ in zip(RINGS,eyes,'RL',((23021,23791),(21451,22221))):
    ci,ri=ball(*rng_); co=np.array(eye['center']); up=np.array(path(vs[:4])); lo=np.array(path(vs[3:])); print(side,'their ball',ci.round(2),ri.round(2),'ours',co.round(2),'upper lid',len(up),'lower',len(lo))
    info.append((up,lo,co))
    near=np.where((np.linalg.norm(B[:9409]-ci,axis=1)<4.5))[0]; Pi=B[near]-ci; Po=G[near]-co; ai,ei,r_i=ang(Pi); ao,eo,r_o=ang(Po)
    au,eu,_=ang(B[up]-ci); al,el,_=ang(B[lo]-ci); bu,fu,_=ang(G[up]-co); bl,fl,_=ang(G[lo]-co)
    # how far along the opening, corner to corner, each stands
    def gap(au,eu,al,el,x): i,j=np.argsort(au),np.argsort(al); x0,x1=max(au.min(),al.min()),min(au.max(),al.max()); x=np.clip(x,x0,x1); return np.interp(x,au[i],eu[i])-np.interp(x,al[j],el[j])
    gi,go=gap(au,eu,al,el,ai),gap(bu,fu,bl,fl,ao); mid=lambda g:np.maximum(g,.12); k_=np.clip(mid(go)/mid(gi),.5,1.6)
    for n in LID:
        D=Z_[f'{n}_{side}'][:9409].astype(float)[near]; a2,e2,r2=ang(Pi+D); mv=np.linalg.norm(D,axis=1)>1e-4; near_=np.clip((np.linalg.norm(Pi,axis=1)-1.9)/1.2,0,1)
        q=back(ao+(a2-ai)*mv,eo+(e2-ei)*k_*mv,r_o+(r2-r_i)*mv)-Po; lin=D*s@R.T; w=(near_**2*(3-2*near_))[:,None]; F_=np.zeros((NT,3)); F_[near]=np.where(mv[:,None],q*(1-w)+lin*w,0); SH[f'{n}_{side}']=F_
    # looking down: the upper lid towards the lower one, its edge all the way and what is above it less and less, so that the fold over it opens out and stays about where it is
    n=f'eyeBlink_{side}'; F_=SH[n]; i=np.argsort(bu); j=np.argsort(bl); rim_=lambda a:np.interp(a,bu[i],fu[i]); Q=G[lo]+F_[lo]; cl,gl,_=ang(Q-co); jj=np.argsort(cl); x0,x1=max(bu.min(),bl.min()),min(bu.max(),bl.max()); xs=np.linspace(x0,x1,60); from scipy.ndimage import gaussian_filter1d
    fall=np.maximum(rim_(xs)-np.interp(xs,cl[jj],gl[jj])+.012,0)*np.clip(np.minimum(xs-x0,x1-xs)/.08,0,1); fall=gaussian_filter1d(fall,2,mode='nearest'); A_=lambda a:np.interp(a,xs,fall)*np.clip(1-np.maximum(x0-a,a-x1)/.12,0,1)
    margin=np.interp(ao,bu[i],fu[i]); u_=np.maximum(eo-margin,0)*1.5; lowm=np.interp(ao,bl[j],fl[j]); upper=eo>(margin+lowm)/2; part=np.where(upper,1/(1+(u_/(.38*over(side,ao)))**2.1),0)*(np.cos(ao)>0)*np.clip((3.-np.linalg.norm(Po,axis=1))/.6,0,1)
    down_=np.where(upper,A_(ao)*part,0); e3=np.where(upper,eo-down_,ang(Po+F_[near])[1]); r_=np.where(upper,r_o,ang(Po+F_[near])[2]); a_=np.where(upper,ao,ang(Po+F_[near])[0])
    bulge=lambda P:BALL+.17*np.clip(1-(np.hypot(P[...,0],P[...,1]-.12)/(.585*1.12))**2,0,1)**1.25*(P[...,2]>0)
    def lay(e): P3=back(a_,e,r_); r3=np.maximum(r_,np.where((part>.04)&(r_<1.9),bulge(P3)+.035,0)); return back(a_,e,r3)-Po
    # it goes with the eye, four tenths of the way; the lower one gives way as theirs does
    mv=(np.linalg.norm(lay(e3),axis=1)>2e-4)&(np.linalg.norm(Po,axis=1)<4.2)
    g_=SH[f'eyeLookDown_{side}']; low_=g_[near]*(~upper)[:,None]; g_[:]=0; g_[near]=np.where((upper&mv)[:,None],lay(eo-.42*down_),low_)
    # shut: as photographs 36 to 40 have it
    new=(shut(side,G[:9409]-co,co,deg1>0,(bu[i],fu[i]),(bl[j],fl[j]))-(G[:9409]-co))[near]; P3=Po+new; mv=np.linalg.norm(new,axis=1)>2e-4; F_[:]=0; F_[near]=np.where(mv[:,None],new,0)
    # and half way they are still on the ball: what a straight way there would cut off
    a4,e4,r4=ang(P3); on_=mv&(r_o<2.6)&(Po[:,2]>.2); half=back((ao+a4)/2,(eo+e4)/2,np.maximum((r_o+r4)/2,np.minimum(np.minimum(r_o,r4),BALL+.03)))-Po; C=np.zeros((NT,3)); C[near]=np.where(on_[:,None],half-F_[near]/2,0); SH[f'eyeHalf_{side}']=C
for n in SH: SH[n][used==0]=np.where((np.arange(NT)>=11248)[:,None],SH[n],0)[used==0]
TF=tri(F4[MATS_:=np.where(MATS=='M_Teeth')[0]]); GF=tri(F4[np.where(MATS=='M_GumsTongue')[0]])
if __name__=='__main__':
    np.savez('w/living.npz',G=G,SM=SM,TF=TF,GF=GF,names=np.array(list(SH)),D=np.stack(list(SH.values())).astype(np.float32),up=np.array([i[0] for i in info],object),lo=np.array([i[1] for i in info],object))
    print('biggest move, cm',{n:round(float(np.linalg.norm(v,axis=1).max()),2) for n,v in SH.items() if n.startswith('eye')}); print('lip rim',len(rim),'socket',len(inn),'teeth',len(TF),'gums',len(GF))
    tv=G[17039:21451]; f=tv[(tv[:,2]>tv[:,2].max()-.6)]; print('front teeth z',f[:,2].max().round(2),'seam',np.load('w/head.npz')['seam'][45].round(2),'teeth y',tv[:,1].min().round(2),tv[:,1].max().round(2))
