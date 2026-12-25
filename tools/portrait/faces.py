# The second file of the head: how it blinks and looks up and down, the expressions of the photographs, and the mouth they open. Everything in steps from the face at rest.
import json, struct, gzip, sys, time
from showfit import *; import pack; from scipy.spatial import cKDTree; from scipy.sparse import csr_matrix; from free import path,l
smooth=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1)); BUILT=np.load('w/built.npz'); LL=np.load('w/living.npz',allow_pickle=True); eyes=EY
MSH=np.concatenate([SM,GF,TF]).astype(np.int64); HD=tri(F4[:11144]).astype(np.int64); ALL=np.concatenate([HD,MSH])
# ---- the teeth stand side by side, on an arch as wide as the photographs show it
tf=TF.astype(np.int64); import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components; ee=np.concatenate([tf[:,[0,1]],tf[:,[1,2]]]); _,tl=connected_components(sp.coo_matrix((np.ones(len(ee)),(ee[:,0],ee[:,1])),shape=(len(G),)*2),directed=False); TV=np.unique(tf); mid0=G[TV][:,0].mean()
for q in np.unique(tl[TV]):
    i=TV[tl[TV]==q]; c=G[i].mean(0); front=smooth(8.8,9.8,c[2]); along=np.array([1.,0,0])*front+np.array([np.sign(c[0]-mid0)*.35,0,-1.])*(1-front); along/=np.linalg.norm(along); G[i]+=((G[i]-c)@along)[:,None]*along*.085
wide=(np.arange(len(G))>=14062); G[wide,0]=mid0+(G[wide,0]-mid0)*1.07
# ---- what each expression is made of: the photograph it is from (its shapes and what is left bent into the skin), and round the eyes the shapes alone
EYEISH=[i for i,n in enumerate(SHAPES) if n.startswith('eye')]
lidline=np.concatenate([G[np.concatenate([a,b]).astype(int)] for a,b in zip(LL['up'],LL['lo'])]); farlid=cKDTree(lidline).query(G[:9409])[0]; clear=smooth(.35,1.3,farlid)[:,None]
def made(photo=None,add={},much=1.):
    X=np.zeros_like(G)
    if photo: w=F['w_'+photo].copy(); w[EYEISH]=0; X+=much*np.tensordot(w,np.stack([D[NM.index(n)] for n in SHAPES]),1); X[:9409]+=much*clear*F['bend_'+photo]
    for k,v in add.items():
        for q in ([k] if k in NM else [k+'_L',k+'_R']): X+=v*D[NM.index(q)]
    return X
FACES={'smile':made(add={'mouthSmile_L':.5,'mouthSmile_R':.44,'cheekSquint':.35,'eyeSquint':.3,'mouthDimple':.2,'mouthPress':.15}),
 'broad':made('28',{'eyeSquint':.45,'cheekSquint':.3}),'laugh':made('29',{'eyeSquint':.35,'cheekSquint':.25}),'bared':made('25',{'eyeSquint':.35,'cheekSquint':.2,'browDown':.35}),
 'open':made('26',{'eyeWide':.3,'browInnerUp':.35,'browOuterUp':.45}),'tongue':made('27',{'eyeWide':.12,'browInnerUp':.2}),'stern':made(add={'browDown':.55,'eyeSquint':.22,'mouthFrown':.32,'mouthPress':.35,'mouthShrugLower':.12})}
# ---- the lids stay outside the ball
for X in FACES.values():
    for e in eyes:
        c=np.array(e['center']); r0=np.linalg.norm(G[:9409]-c,axis=1); m=(r0<1.95)&(G[:9409,2]>c[2]); v=G[:9409][m]+X[:9409][m]-c; r=np.linalg.norm(v,axis=1); want=np.maximum(r,np.minimum(r0[m],1.535)); X[:9409][m]+=v*(want/r-1)[:,None]
# ---- where the lips run into each other at the corners the move is evened out, or the skin there tears
E2=np.unique(np.sort(np.concatenate([HD[:,[0,1]],HD[:,[1,2]],HD[:,[2,0]]]),1),axis=0); n_=len(G); AD=csr_matrix((np.ones(2*len(E2)),(np.r_[E2[:,0],E2[:,1]],np.r_[E2[:,1],E2[:,0]])),shape=(n_,n_)); dg=np.maximum(np.asarray(AD.sum(1)),1); cor=np.minimum(*[np.linalg.norm(G-G[l(k)[0]],axis=1) for k in (48,54)]); kc=smooth(1.7,.5,cor)[:,None]; kc[11248:]=0;
from living import hang
for k,X in FACES.items():
    X0=X.copy()
    for _ in range(30): X[:]=X*(1-kc)+kc*(AD@X)/dg
    X+=hang(np.where((np.arange(n_)<11248)[:,None],X-X0,0))*(np.arange(n_)>=11248)[:,None]*(np.arange(n_)<13294)[:,None]
# ---- the tongue, out: along a line over the lower teeth and the lip and down
gi=np.where(np.load('w/expr.npz')['mats']=='M_GumsTongue')[0]; import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
TT=tri(T4[gi]); FF=tri(F4[gi]); e_=np.concatenate([TT[:,[0,1]],TT[:,[1,2]]]); _,lab=connected_components(sp.coo_matrix((np.ones(len(e_)),(e_[:,0],e_[:,1])),shape=(len(UV),)*2),directed=False); tip=[q for q in np.unique(lab[TT[:,0]]) if (lab[TT[:,0]]==q).sum()==866][0]; TG=np.unique(FF[lab[TT[:,0]]==tip])
def stick(X):
    """The tongue's own cross-sections, laid along another line."""
    P=G[TG]; z0,z1=P[:,2].min(),P[:,2].max(); u=(P[:,2]-z0)/(z1-z0); bins=np.linspace(0,1,15); top=[];bot=[]
    for b in bins: m=np.abs(u-b)<.06; top.append(P[m,1].max()); bot.append(P[m,1].min())
    top,bot=np.interp(u,bins,top),np.interp(u,bins,bot); mid,half=(top+bot)/2,np.maximum((top-bot)/2,.05); v=(P[:,1]-mid)/half
    Y=G+X; lip=Y[np.array(path(l(64,65,66,67,60)))]; lip=lip[np.abs(lip[:,0])<.8].mean(0); tooth=Y[17039:21451]; lowr=np.linalg.norm(D[NM.index('jawOpen')][17039:21451],axis=1)>.05; edge=tooth[lowr&(np.abs(tooth[:,0])<.6)]; edge=edge[edge[:,1]>edge[:,1].max()-.15].mean(0); print('lip',lip.round(2),'teeth',edge.round(2))
    C=np.array([[-5.2,3.0],[edge[1]+.35,6.5],[edge[1]+.62,edge[2]-.6],[lip[1]+.72,lip[2]-.1],[lip[1]+.35,lip[2]+1.25],[lip[1]-.75,lip[2]+1.75],[lip[1]-2.,lip[2]+1.7],[lip[1]-2.75,lip[2]+1.45]]); from scipy.interpolate import CubicSpline
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(C,axis=0).T))]; s/=s[-1]; cs=CubicSpline(s,C); q=u**.8; c=cs(q); d=cs(q,1); d/=np.linalg.norm(d,axis=1,keepdims=True); n=np.stack([d[:,1],-d[:,0]],-1); n*=np.sign(-n[:,1:]*0-1) if 0 else 1
    n=np.where((n[:,0]<0)[:,None]&(q<.5)[:,None],-n,n); up=np.stack([d[:,1],-d[:,0]],-1)  # (y,z): up from the line, in front of it once it hangs
    if up[u<.2][:,0].mean()<0: up=-up
    h=np.interp(q,[0,.35,.5,.7,.9,1],[1.,.6,.48,.46,.42,.3]); w=np.interp(q,[0,.4,.56,.7,.85,.95,1],[1.,.94,.9,1.08,1.28,1.45,1.6]); groove=-.16*np.exp(-(P[:,0]/.22)**2)*smooth(.3,.6,q)*smooth(1.,.8,q)*(v>0)
    out=np.stack([(P[:,0])*w+Y[L68[62],0]*.6,c[:,0]+up[:,0]*(v*h+groove),c[:,1]+up[:,1]*(v*h+groove)],-1); X[TG]=out-P
stick(FACES['tongue'])
# the tongue lies on the floor of an open mouth, and is seen behind the teeth of a laugh
for k,a in (('open',.35),('laugh',.55)): X=FACES[k]; X[TG,1]+=a*smooth(4,9,G[TG,2])
LIFE={k:D[NM.index(k)] for k in ('eyeBlink_L','eyeBlink_R','eyeHalf_L','eyeHalf_R')}; LIFE['up']=D[NM.index('eyeLookUp_L')]+D[NM.index('eyeLookUp_R')]; LIFE['down']=D[NM.index('eyeLookDown_L')]+D[NM.index('eyeLookDown_R')]; LIFE['brows']=made(add={'browInnerUp':.5,'browOuterUp':.6})
# something is about to get into its eyes: all that is round them goes together. The edges of the lids stay where they are, for they are shut on each other then, and so are the lips
lipline=G[np.array(path(l(60,61,62,63,64,65,66,67,60)))]; LIFE['wince']=made(add={'browDown':1.,'cheekSquint':1.,'noseSneer':.6}); LIFE['wince'][:9409]*=(smooth(.12,1.1,farlid)*smooth(.7,2.4,cKDTree(lipline).query(G[:9409])[0]))[:,None]; LIFE['wince'][9409:]=0; LIFE['wince']+=made(add={'mouthPress':.45,'mouthDimple':.3})
# ---- how open to the room each place is, in each expression
def dirs(n): i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i; return np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],-1)
DD=dirs(160); DD=DD[DD[:,2]>-.45]
def nrm(X): a=normals(X,HD); b=normals(X,MSH); n=a.copy(); n[11248:]=b[11248:]; rim=np.unique(SM[SM<11248]); n[rim]=a[rim]; return n
def open_(X,S=700):
    """Of the light a place would have from all round, how much reaches it past the rest of the head."""
    N=nrm(X); c=np.array([0,-.5,3.]); s=S/34; got=np.zeros(len(X)); all_=np.zeros(len(X))
    for d in DD:
        u=np.array([0,1,0.]) if abs(d[1])<.9 else np.array([1,0,0.]); r=np.cross(u,d); r/=np.linalg.norm(r); R_=np.stack([r,np.cross(d,r),d]); V=(X-c)@R_.T; P=np.stack([S/2+V[:,0]*s,S/2-V[:,1]*s],-1); *_,Z=raster(P,-V[:,2],ALL,S,S); w=N@d; j=np.clip((P+N@R_[:2].T*[1.5,-1.5]).astype(int),0,S-1); got+=np.where((w>0)&(-V[:,2]<Z[j[:,1],j[:,0]]+.14),w,0); all_+=np.clip(w,0,None)
    return got/np.maximum(all_,1e-6)
if __name__=='__main__':
    t0=time.time(); rest=open_(G); AO={k:open_(G+X) for k,X in FACES.items()}; AO['shut']=open_(G+LIFE['eyeBlink_L']+LIFE['eyeBlink_R']); AO['wince']=open_(G+LIFE['wince']); print('sky',round(time.time()-t0,1)); np.savez('w/composed.npz',rest=rest,**{'x_'+k:v for k,v in FACES.items()},**{'a_'+k:v for k,v in AO.items()},**{'l_'+k:v for k,v in LIFE.items()},TG=TG)

    # ---- one file, in the head's own way of writing (build.py)
    MX=csr_matrix((BUILT['md'],BUILT['mi'],BUILT['mp']),shape=(len(BUILT['P']),11248)); P=BUILT['P']; idx=BUILT['idx']; LOOK=BUILT['LOOK'][:,0]; head={'low':[0,0,0],'span':1,'arrays':{}}; blob=b''; sizes={}
    def put(name,raw,**kw):
        global blob
        head['arrays'][name]=dict(at=len(blob),**kw); blob+=raw; sizes[name]=round(len(gzip.compress(raw,9))/1024,1)
    def table(name,a,plain=False): a=np.round(np.asarray(a)).astype(np.int64); a=a.reshape(len(a),-1); put(name,pack.rows(a,0,not plain),count=len(a),stride=a.shape[1],**({'plain':1} if plain else {}))
    STEP=.002; TONE=1/250
    U,inv=np.unique(MSH,return_inverse=True); tri_=inv.reshape(-1,3); tri_,old=pack.order(tri_,len(U)); U=U[old]; kind=np.where(U>=17039,1,np.where(np.isin(U,TG),2,np.where(U>=14062,3,0)))
    a0=MX@rest[:11248]
    for k in [*LIFE,*FACES]:
        X=LIFE[k] if k in LIFE else FACES[k]; d=MX@X[:11248]; sky=AO.get('shut' if 'Blink' in k else k); tone=np.zeros(len(d)) if sky is None else (np.clip(LOOK*(MX@sky[:11248]+.03)/(a0+.03),0,1)-LOOK)*(np.abs(d).any(1) if k in LIFE else 1); table(k,np.c_[d/STEP,tone/TONE])
        if k in FACES: table('in_'+k,np.c_[X[U]/STEP,np.clip(AO[k][U],0,1)**.7/TONE])
    # the mouth: where it is, and its colours, measured against the skin's in the photographs
    at=np.load('w/atlas.npz')['face'].astype(float); uvof=dict(zip(HD[:len(tri(F4[FACE]))].reshape(-1),tri(T4[FACE]).reshape(-1))); lipc=np.median([at[int(2048-UV[uvof[i],1]*2048)-1,int(UV[uvof[i],0]*2048)] for i in np.array(path(l(60,61,62,63,64,65,66,67,60))) if i in uvof],0); print('the inside of the lips',lipc.round(3))
    col=np.zeros((len(U),3)); GUM=np.array([.30,.095,.08]); col[:]=GUM; rimd=cKDTree(G[np.unique(SM[SM<11248])]).query(G[U])[0]; s_=kind==0; col[s_]=(GUM*.95)+(lipc-GUM*.95)*smooth(.9,.1,rimd[s_])[:,None]
    q=kind==1; low_=np.linalg.norm(D[NM.index('jawOpen')][U],axis=1)>.05; h=np.where(low_,-3.62-G[U,1],G[U,1]+3.75); ramp=lambda h,xs,cs:np.stack([np.interp(h,xs,[c[i] for c in cs]) for i in range(3)],-1); col[q]=ramp(h[q],[0,.12,.5,.85,1.1],[(.43,.375,.30),(.50,.43,.325),(.51,.43,.31),(.46,.365,.245),(.38,.27,.18)]); own_=np.random.default_rng(3).uniform(.93,1.04,tl.max()+1); col[q]*=own_[tl[U[q]]][:,None]*np.array([1,.995,.97])**(own_[tl[U[q]]][:,None]*6-5.5)
    q=kind==2; col[q]=np.array([.32,.115,.115])+np.array([.035,.03,.025])*(np.exp(-(G[U][q][:,0]/1.1)**2)*smooth(3,7,G[U][q][:,2])*(normals(G,MSH)[U][q][:,1]>0))[:,None]
    table('mouth',(G[U]+20)/40*32767); table('mouthTone',np.c_[col*1000,kind]); put('mouthIndex',pack.index(tri_.reshape(-1)),count=int(tri_.size)); table('wall',np.where(BUILT['wall'])[0])
    # what the skin carries: every hair of the brows and lashes by the triangle it stands in, and the points of the lids
    cen=P[idx].mean(1); good=~BUILT['wall']; ci=np.where(good)[0]; kt=cKDTree(cen[good])
    def on(a):
        r=a.reshape(-1,9)[:,:3]/65535*BUILT['span']+BUILT['low']; out=[]
        for p in r:
            c=ci[kt.query(p,40)[1]]; v=P[idx[c]]; e1,e2=v[:,1]-v[:,0],v[:,2]-v[:,0]; n=np.cross(e1,e2); A=(n**2).sum(1)+1e-12; w=p-v[:,0]; b=np.clip((np.cross(w,e2)*n).sum(1)/A,0,1); g=np.clip((np.cross(e1,w)*n).sum(1)/A,0,1); o=np.maximum(b+g,1); b,g=b/o,g/o; dd=np.linalg.norm(w-b[:,None]*e1-g[:,None]*e2,axis=1); out.append(c[dd.argmin()])
        return np.array(out)
    for n in ('brows','lashes'): table(n+'On',on(BUILT[n]))
    # how the lashes of the upper lids hang when it is down, root, bend and tip from the skin they stand in: longer than they look from ahead with the eye open, down and forward, fanned out to the temple, and sticking together by threes and fours.
    # And more of them than one tells apart in an open eye, where they point at whoever looks: those are there only as far as it is shut
    ls=BUILT['lashes'].reshape(-1,3,3)/65535*BUILT['span']+BUILT['low']; hang_=ls-ls[:,:1]; rng=np.random.default_rng(4); more=[]; tri3=lambda t,b:(P[idx[t]]*b[...,None]).sum(-2)
    for e,sd in zip(eyes,'RL'):
        c=np.array(e['center']); out=np.sign(c[0]); u,w=(cKDTree(np.array(e[k])).query(ls[:,0])[0] for k in ('upper','lower')); i=np.where((np.sign(ls[:,0,0])==out)&(u<w))[0]; az_=lambda q:np.arctan2(q[:,0]-c[0],q[:,2]-c[2])*out; edge=np.array(e['upper']); ea=az_(edge); o=np.argsort(ea); az=az_(ls[i,0]); far=ea.max()
        n=95; am=np.sort(-.8+(far+.76)*rng.uniform(0,1,n)**.8); at_=np.stack([np.interp(am,ea[o],edge[o,k]) for k in range(3)],-1)+[0,.012,.012]; tr=on(np.concatenate([at_]*3,1).reshape(n,3,3).__sub__(BUILT['low'])/BUILT['span']*65535); T3=P[idx[tr]]; e1,e2=T3[:,1]-T3[:,0],T3[:,2]-T3[:,0]; nn=np.cross(e1,e2); A=(nn**2).sum(1)+1e-12; w0=at_-T3[:,0]; b=np.clip((np.cross(w0,e2)*nn).sum(1)/A,0,1); g=np.clip((np.cross(e1,w0)*nn).sum(1)/A,0,1); s_=np.maximum(b+g,1); b,g=b/s_,g/s_
        al=np.r_[az,am]; size=np.r_[np.linalg.norm(hang_[i,2],axis=-1)*1.4,rng.uniform(.5,.86,n)]*np.interp(al,[-1.1,-.6,-.1,.5],[.5,.72,1,1.05]); size=np.clip(size,.3,.95)*rng.uniform(.88,1.06,len(al)); o=np.argsort(al); a=al[o]; own=a*.42+.05+rng.normal(0,.09,len(a)); lock=np.repeat(np.arange(len(a)),rng.integers(3,9,len(a)))[:len(a)]; to=np.array([own[lock==k].mean() for k in lock]); mid_=np.array([a[lock==k].mean() for k in lock]); L_=size[o]
        way=lambda yaw,f:(lambda v:v/np.linalg.norm(v,axis=1,keepdims=True)*[out,1,1])(np.stack([np.sin(yaw),np.full(len(yaw),np.tan(f)),np.cos(yaw)],-1)); root=np.stack([np.sin(a)*out,np.full(len(a),-.05),np.cos(a)],-1)*.1; bend=root+way(own,-.72)*(L_*.5)[:,None]; tip=bend+way(to*.7+own*.3-(a-mid_)*1.5/L_,-1.)*(L_*.5)[:,None]; H=np.zeros((len(al),3,3)); H[o]=np.stack([root,bend,tip],1); hang_[i]=H[:len(i)]; more.append(np.c_[tr,b*1000,g*1000,H[len(i):].reshape(-1,9)/STEP])
    table('lashesShut',hang_.reshape(-1,9)/STEP); table('lashesMore',np.concatenate(more))
    # the skin that shows the picture of the shut lids when they are: which corners, where in the picture (one eye over the other), and how much
    from living import FLAT,FLAT_UP; laid=[]
    for k,(e,sd) in enumerate(zip(eyes,'RL')):
        go=MX@LIFE['eyeBlink_'+sd][:11248]; q=P+go-np.array(e['center']); az,el,r_=np.degrees(np.arctan2(q[:,0],q[:,2])),np.degrees(np.arctan2(q[:,1],np.hypot(q[:,0],q[:,2]))),np.linalg.norm(q,axis=1); lo_=np.array(e['lower']); up_=np.array(e['upper']); q0=P-np.array(e['center']); az0=np.degrees(np.arctan2(q0[:,0],q0[:,2])); edge=lambda v:(lambda w:np.interp(az0,*(lambda a,h:(a[np.argsort(a)],h[np.argsort(a)]))(np.degrees(np.arctan2(w[:,0],w[:,2])),w[:,1])))(v-np.array(e['center']))
        over_=q0[:,1]>=np.maximum(np.minimum(edge(up_),9),(edge(up_)+edge(lo_))/2)-.004; inner=az*(1 if sd=='R' else -1); much=over_*smooth(.02,.11,np.linalg.norm(go,axis=1))*smooth(64,54,inner)*np.maximum(smooth(2.3,1.9,r_),smooth(50,36,inner))*smooth(-70,-58,inner)*(q[:,2]>-.3)*(r_<4.5); i=np.unique(idx[(much[idx]>.004).any(1)]); laid.append(np.c_[i,(az[i]-FLAT[sd][0])/(FLAT[sd][1]-FLAT[sd][0])*32767,(k+(FLAT_UP[1]-el[i])/(FLAT_UP[1]-FLAT_UP[0]))/2*32767,much[i]*32767])
    laid=np.concatenate(laid); laid[:,1:]=laid[:,1:].clip(0,32767); table('lidsLaid',laid); print('skin under the picture of the lids',len(laid))
    kv=cKDTree(P); table('lids',kv.query(np.concatenate([np.array(e[k]) for e in eyes for k in ('upper','lower')]))[1]); head['step']=STEP; head['tone']=TONE
    print(sizes); h_=json.dumps(head,separators=(',',':')).encode(); out=struct.pack('<I',len(h_))+h_+blob; z=gzip.compress(out,9,mtime=0); open('w/faces.bin.gz','wb').write(z); print('file',len(out)//1024,'KB, packed',len(z)//1024,'KB; mouth corners',len(U),'triangles',len(tri_))
    import shutil; shutil.copy('w/faces.bin.gz','../../src/assets/men/faces.bin.gz')
