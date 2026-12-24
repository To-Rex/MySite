# Each outfit as the page reads it: one table file, and its pictures. What the hands and an open collar show is painted off this person's own neck.
import sys,struct,gzip,time; sys.path.append('..'); os_=__import__('os')
from dress import *; import pack
OUT=os_.environ.get('OUT','../../../src/assets/men/wear/'); os_.makedirs(OUT,exist_ok=True); S_=1024
def pic(q,key):
    f=q['mat'].get(key); f=f and glob.glob(q['dir']+os.path.basename(f)); return Image.open(f[0]).convert('RGB') if f else None
def clean(name,im):
    """The marks of real makers come off, and the track suit is dyed."""
    a=np.array(im).astype(float); h,w=a.shape[:2]; box=lambda x0,x1,y0,y1:(slice(int(y0/600*h),int(y1/600*h)),slice(int(x0/600*w),int(x1/600*w)))
    if name=='male_casualsuit06':
        for b in ((118,176,68,102),(266,374,70,124),(436,456,88,110)): s=box(*b); p=a[s]; far=np.abs(p-np.median(p.reshape(-1,3),0)).max(-1)>5; far=gaussian_filter(far.astype(float),2)[...,None]>.02; p[:]=np.where(far,np.median(p.reshape(-1,3),0)+np.random.default_rng(1).normal(0,.6,p.shape),p)
    if name=='shoes06':
        s,p=box(278,313,478,495.5),a[box(278,313,495.5,513)]; n,m=p.shape[:2]; k=np.clip(np.minimum(np.minimum(np.arange(n),np.arange(n)[::-1])[:,None],np.minimum(np.arange(m),np.arange(m)[::-1])[None])/(.004*h),0,1)[...,None]; a[s]=a[s][:n]*(1-k)+p[:a[s].shape[0]]*k
    if name=='male_casualsuit02':
        s=box(290,384,56,142); t=box(290,384,144,230); hh=min(a[s].shape[0],a[t].shape[0]); p=a[t][:hh].copy(); k=np.ones(p.shape[:2]); e=int(.006*h); r=np.minimum(np.arange(hh),np.arange(hh)[::-1])/e; c=np.minimum(np.arange(p.shape[1]),np.arange(p.shape[1])[::-1])/e; k=np.clip(np.minimum(r[:,None],c[None]),0,1)[...,None]; a[s[0].start:s[0].start+hh,s[1]]=a[s[0].start:s[0].start+hh,s[1]]*(1-k)+p*k
        lin=(a/255)**2.2; warm=np.clip((a[...,0]-a[...,2])/90,0,1)[...,None]; blue=lin@np.array([.2,.6,.2]); dark=blue[...,None]*np.array([.16,.19,.27])*1.25; a=255*(dark*(1-warm)+np.array([.62,.63,.65])*warm)**(1/2.2)
    if name=='male_casualsuit01':
        # a worn place by the hem, white as paper
        l=a.mean(-1); m=np.zeros((h,w),bool); s=box(215,425,270,300); m[s]=1; s=box(215,425,570,597); m[s]=1; spot=gaussian_filter(((l>150)&m).astype(float),6)[...,None]; k=np.clip(spot*6,0,1); far=gaussian_filter(np.where((l>150)[...,None],0,a),(24,24,0))/(gaussian_filter(np.where(l>150,0,1.),24)[...,None]+1e-3); a=a*(1-k)+(far+np.random.default_rng(4).normal(0,7,(h,w,1)))*k
    return Image.fromarray(a.clip(0,255).round().astype(np.uint8))
def flat(name,im):
    """And off the relief too."""
    a=np.array(im).astype(float); h,w=a.shape[:2]
    for b in {'male_casualsuit06':((114,180,64,106),(262,378,66,128)),'male_casualsuit02':((282,390,46,160),)}.get(name,()):
        k=np.zeros((h,w)); k[int(b[2]/600*h):int(b[3]/600*h),int(b[0]/600*w):int(b[1]/600*w)]=1; k=gaussian_filter(k,.006*w)[...,None]; a=a*(1-k)+(np.array([128,128,255.])*.9+gaussian_filter(a,(.05*w,.05*w,0))*.1)*k
    return Image.fromarray(a.clip(0,255).round().astype(np.uint8))
def soft(a): h,w=a.shape[:2]; k=np.zeros((h,w)); k[int(50/600*h):int(152/600*h),int(284/600*w):int(386/600*w)]=1; k=gaussian_filter(k,.006*w)[...,None]; return a*(1-k)+gaussian_filter(a,(.04*w,.04*w,0))*k
def striped(q,im):
    """Two white stripes down the outside of each leg."""
    a=np.array(im).astype(float); h,w=a.shape[:2]; F=q['F']; r=np.random.default_rng(6); P=q['P']; ar=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1); n=900000; t=r.choice(len(F),n,p=ar/ar.sum()); s=np.sqrt(r.random(n)); v=r.random(n); B=np.stack([1-s,s*(1-v),s*v],1); p=(P[F[t]]*B[...,None]).sum(1); u=(q['U'][F[t]]*B[...,None]).sum(1); nx=(q['N'][F[t]]*B[...,None]).sum(1)
    side=np.sign(p[:,0]); band=np.floor(-p[:,1]/3).astype(int); mid={}
    for k in np.unique(band*2+(side>0)):
        m=(band*2+(side>0))==k; far=np.abs(p[m,0]); z=p[m,2][far>np.percentile(far,96)]; mid[k]=z.mean()
    ks=np.array(sorted(mid)); zc=np.zeros(n)
    for g in (0,1):
        k=ks[ks%2==g]; o=(side>0)==(g==1); zc[o]=np.interp(-p[o,1]/3-.5,k//2,gaussian_filter(np.array([mid[i] for i in k]),2,mode='nearest'))
    d=np.abs(p[:,2]-zc-.0); on=((np.abs(d-1.15)<.5)&(nx[:,0]*side>.3)); M=np.zeros((h,w)); C=np.zeros((h,w)); y=((1-u[:,1])*h).astype(int).clip(0,h-1); x=(u[:,0]*w).astype(int).clip(0,w-1); np.add.at(M,(y,x),on); np.add.at(C,(y,x),1); k=np.clip(gaussian_filter(M,1.2)/(gaussian_filter(C,1.2)+1e-3)*1.6-.3,0,1)[...,None]; return Image.fromarray((a*(1-k)+np.array([226,228,232.])*(.8+.2*a.mean(-1,keepdims=True)/a.mean())*k).clip(0,255).round().astype(np.uint8))
LOOK={'mindfront_knitted_sweater_01':dict(knit=1),'punkduck_male_classic_jeans':dict(color='#a9b2c2',rough=.92,big=1024),'toigo_wool_pants':dict(rough=.95,big=2048),'male_casualsuit02':dict(rough=.8),'shoes04':dict(rough=.5),'shoes03':dict(rough=.34),'shoes01':dict(rough=.45),'shoes06':dict(rough=.6),'punkduck_running_shoes_01':dict(rough=.7),'male_elegantsuit01':dict(rough=.8),'male_casualsuit06':dict(rough=.9)}
def to_skin(q):
    U=q['U'].copy()
    if q['name']=='neck': U[:,1]=U[:,1]*256/768; return U
    u,v=U.T; hand=v<.3; left=np.where(hand,u>.56,u>.49); u=np.where(left,np.where(hand,1.124-u,.761-u),u); return np.where(hand[:,None],np.stack([(u-.361)/.193*.5,1/3+(v-.012)/.185*2/3],1),np.stack([.5+(u-.009)/.258*.5,1/3+(v-.725)/.173*2/3],1))
def joined(q):
    """The foot of the neck goes on where the head's own skin ends: as light as that is there, and facing the same way."""
    edge=pack.rim(HP,HI,np.c_[HEAD['LOOK'][:,0],HN]); P=q['P']; i=((np.arctan2(P[:,0],P[:,2]+.2)/(2*np.pi)+.5)*len(edge)).astype(int)%len(edge); y,o,n=edge[i,0],edge[i,1],edge[i,2:]; k=smooth(-4,0,P[:,1]-y); f=smooth(-1.5,0,P[:,1]-y)[:,None]; N=q['N']*(1-f)+n*f
    return dict(q,O=q['O']*(1-k)+o*k,O2=q['O2']*(1-k)+o*k,N=N/np.linalg.norm(N,axis=1,keepdims=True))
def knit(q):
    """Along the columns of stitches, in centimetres over KNIT: up the body, and along each sleeve; and where they gather into ribs."""
    U=q['U'].copy(); e=q['F'][:,[0,1]]; L=np.linalg.norm(q['P'][e[:,0]]-q['P'][e[:,1]],axis=1); l=np.linalg.norm(U[e[:,0]]-U[e[:,1]],axis=1); cm=np.median(L/np.maximum(l,1e-6)); print('cm across the picture',cm.round(1)); return U,cm
def write(name,parts,file):
    allp=np.concatenate([p['P'] for p in parts]); lo=allp.min(0)-.01; sp_=float((allp.max(0)-lo).max()+.01); head=dict(low=lo.round(5).tolist(),span=round(sp_,5),parts=[],arrays={}); blob=b''; sz={}
    def put(k,raw,**kw):
        nonlocal blob
        head['arrays'][k]=dict(at=len(blob),**kw); blob+=raw; sz[k]=round(len(gzip.compress(raw,9))/1024,1)
    table=lambda k,a,shift:put(k,pack.rows(a,shift),count=len(a),stride=a.shape[1],shift=shift)
    six=lambda v:np.round(v.clip(0,1)*65535).astype(int)>>10
    for i,p in enumerate(parts):
        idx,old=pack.order(p['F'],len(p['P'])); P,N,U,O=p['P'][old],p['N'][old],p['U'][old].copy(),p['O'][old]; U[:,1]=1-U[:,1]; assert len(P)<65536
        table(f'{i}Position',np.round((P-lo)/sp_*65535).clip(0,65535),2); table(f'{i}Normal',pack.octa(N),7); table(f'{i}Uv',np.round(U.clip(0,1)*65535),3 if not p.get('knit') else 2); table(f'{i}Open',np.round(np.stack([O,p.get('rib',np.zeros(len(P)))[old] if p.get('knit') else np.zeros(len(P))],1)[:, :2 if p.get('knit') else 1].clip(0,1)*65535),10); table(f'{i}Arm',np.round(p['A'][old]/3*65535)[:,None],4); table(f'{i}Away',(six(p['O2'][old])-six(O))[:,None],0); put(f'{i}Index',pack.index(idx.reshape(-1)),count=int(idx.size)); head['parts'].append({k:v for k,v in dict(name=p['kind'],color=p.get('color'),rough=p.get('rough'),cm=p.get('cm'),map=p.get('map'),normal=p.get('normal')).items() if v is not None})
    h=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(h))+h+blob,9,mtime=0); open(OUT+file,'wb').write(z); print(name,'corners',[len(p['P']) for p in parts],'file',len(z)//1024,'kB'); return sz
def ready(name):
    ps=[]; o=OUTFITS[name]
    for q in np.load(f'w/{name}.npz',allow_pickle=True)['parts']:
        n=q['name']; q=dict(q)
        if n=='neck': q=joined(q)
        if n in('hands','neck'): q['U']=to_skin(q); q['kind']='skin'; ps.append(q); continue
        q['kind']='cloth'; q.update({k:v for k,v in LOOK.get(n,{}).items()}); short=''.join(c for c in n if c.isalnum()).lower()
        if q.get('knit'): q['kind']='wool'; ps.append(woollen(q)); continue
        d=pic(q,'diffuseTexture'); nm=pic(q,'normalmapTexture'); ao=pic(q,'aomapTexture')
        d=clean(n,d); nm=nm and flat(n,nm); d=striped(q,Image.fromarray((np.array(d)*np.array([.28,.31,.38])).round().astype(np.uint8))) if 'wool_pants' in n else d; big=min(d.size[0],q.get('big',1024 if 'shoes' in n else 2048)); d=d.resize((big,big),Image.LANCZOS) if d.size[0]!=big else d
        if ao: a=np.array(ao.resize(d.size,Image.LANCZOS)).astype(float)/255; a=a if n!='male_casualsuit02' else soft(a); d=Image.fromarray((np.array(d)*(.35+.65*a)).round().astype(np.uint8))
        q['map']=short+'.webp'; d.save(OUT+q['map'],quality=74,method=6)
        if nm: s=min(nm.size[0],512 if 'shoes' in n else 1024); nm.resize((s,s),Image.LANCZOS).save(OUT+short+'-n.webp',quality=84,method=6); q['normal']=short+'-n.webp'
        ps.append(q)
    return ps
def woollen(q):
    """The jumper has no picture: its stitches are drawn, along the body and along each sleeve."""
    U,cm=knit(q); P,F=q['P'],q['F']; from scipy.spatial import cKDTree
    T=cKDTree(X[body]); arm=limb(WM)[body][T.query(P,k=1)[1]]; arm=np.isin(arm,(1,3)); sl=arm[F].sum(1)>=2; key={}; vs=[]; idx=[]
    for f,s in zip(F.tolist(),sl.tolist()):
        for v in f:
            k=(v,s)
            if k not in key: key[k]=len(vs); vs.append(k)
            idx.append(key[k])
    vs=np.array(vs); i=vs[:,0]; s=vs[:,1]==1; U=np.where(s[:,None],U[i][:,::-1],U[i]);
    pos=np.unique(P.round(4),axis=0,return_inverse=True)[1].reshape(-1); e=np.sort(np.concatenate([pos[F[:,[0,1]]],pos[F[:,[1,2]]],pos[F[:,[2,0]]]]),1); ue,c=np.unique(e,axis=0,return_counts=True); b=np.unique(ue[c==1]); bp=np.isin(pos,b); d=cKDTree(P[bp]).query(P)[0]; rib=smooth(5.2,4.7,d); print('ribs',(rib>.5).mean().round(2))
    np.savez('w/jumper-top.npz',P=P[i],N=q['N'][i],O=q['O'][i],U=U,F=np.array(idx).reshape(-1,3),rib=rib[i],cm=round(float(cm),2))
    return dict(q,P=P[i],N=q['N'][i],O=q['O'][i],O2=q['O2'][i],A=q['A'][i],U=U,F=np.array(idx).reshape(-1,3),rib=rib[i],cm=round(float(cm),2),kind='wool',knit=1)
if __name__=='__main__':
    for n in sys.argv[1:]:
        if n in OUTFITS: sz=write(n,ready(n),n+'.bin.gz')
    print({f:os.path.getsize(OUT+f)//1024 for f in sorted(os.listdir(OUT))})
