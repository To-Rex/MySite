# Each outfit as the page reads it: one table file, and its pictures. What the hands and an open collar show is painted off this person's own neck.
import sys,struct,gzip,time; sys.path.append('..'); os_=__import__('os')
from dress import *; import pack
OUT=os_.environ.get('OUT','../../../src/assets/men/wear/'); os_.makedirs(OUT,exist_ok=True); S_=1024
def pic(q,*keys):
    for f in [*(q['mat'].get(k) for k in keys),*(['*Normal_OpenGL.png'] if 'normalmapTexture' in keys else [])]:
        f=f and glob.glob(glob.escape(MH+'cl/'+q['name']+'/')+os.path.basename(f))
        if f: return Image.open(f[0]).convert('RGB')
def filled(q,im,size):
    """What lies round the pieces in a picture would come in at their seams: they are drawn out over it."""
    from PIL import ImageDraw; from scipy.ndimage import binary_erosion,distance_transform_edt
    im=im.resize((size,size),Image.LANCZOS) if im.size[0]!=size else im; m=Image.new('1',(size,size)); d=ImageDraw.Draw(m)
    g=garment(q['name']); k=tri_of(g)[1]  # the whole of it, for other outfits show other parts of the same picture
    for t in g['T'][k]*[size,-size]+[0,size]: d.polygon([tuple(p) for p in t],fill=1,outline=1)
    m=np.array(m); m=binary_erosion(m,iterations=2); a=np.array(im); i=distance_transform_edt(~m,return_distances=False,return_indices=True); return Image.fromarray(a[i[0],i[1]])
def pieces(q):
    """A garment as the stuffs it is made of."""
    look=dict(LOOK.get(q['name'],{}),**(q.get('look') or {})); of=look.pop('of',[]); left=np.ones(len(q['F']),bool); out=[]
    for boxes,other in of:
        k=cut_from(q['U'],q['F'],boxes)&left; left&=~k; assert k.any(),(q['name'],boxes)
        if other is not None: out.append((k,other))
    for k,l in [(left,look)]+out: f=q['F'][k]; u=np.unique(f); r=np.zeros(len(q['P']),int); r[u]=np.arange(len(u)); yield dict({k_:v[u] if k_ in('P','N','U','O','W','A','O2') else v for k_,v in q.items() if k_!='look'},**l,F=r[f])
def across(q):
    """By how many centimetres of cloth its picture is across."""
    e=q['F'][:,[0,1]]; return float(np.median(np.linalg.norm(q['P'][e[:,0]]-q['P'][e[:,1]],axis=1)/np.maximum(np.linalg.norm(q['U'][e[:,0]]-q['U'][e[:,1]],axis=1),1e-6)))
def metred(q):
    """Without a picture, its places are centimetres of cloth, each piece by its own measure."""
    if q['mat']:
        c=parts(dict(F3=q['F'],P=q['U'])); U=q['U'].copy(); d=c[q['F'][:,0]]
        for i in range(c.max()+1): U[c==i]*=across(dict(q,F=q['F'][d==i])) if (d==i).any() else 1
    else: U=q['U'].copy()
    U-=U.min(0); cm=float(U.max()+1e-3); return dict(q,U=U/cm,cm=round(cm,2))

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
# How each is drawn. weave: the cloth that is drawn on it by the metre, on the page (menCloth.ts); alone: and nothing else is, but its folds; dye: a visitor may give it another colour (its light parts take that colour if `mid` says how light they are); of: pieces it was cut from, by where they are in its picture, that are something else, or nothing.
BLACK=dict(weave='wool',color='#101114',rough=.9)
LOOK={'mindfront_knitted_sweater_01':dict(knit=1,dye=1),'punkduck_male_classic_jeans':dict(color='#a9b2c2',rough=.92,big=1024,weave='denim'),'toigo_wool_pants':dict(rough=.95,big=2048),'male_casualsuit02':dict(rough=.8,dye=1),'shoes04':dict(rough=.5),'shoes03':dict(rough=.34),'shoes01':dict(rough=.45),'shoes06':dict(rough=.6),'punkduck_running_shoes_01':dict(rough=.7),
 'mindfront_shoes_monk_strap_male':dict(rough=.4),'mindfront_shoes_oxford_male':dict(rough=.35),'punkduck_riding_boots':dict(rough=.45),'mindfront_shoes_biker_boots_male':dict(rough=.55),
 'male_elegantsuit01':dict(rough=.8,weave='wool',dye=1,of=[(((.37,.85,.47,.95),(.33,.56,.36,.62)),dict(rough=.75,weave='poplin')),(((.25,.9,.31,.96),(.14,.91,.19,.97)),dict(rough=.4))]),
 'male_casualsuit06':dict(rough=.9,weave='jersey',dye=1,of=[(((.15,.25,.65,.33),),dict(rough=.92,weave='denim'))]),
 'male_casualsuit01':dict(rough=.85,weave='poplin',dye=1,of=[(((.5,.2,.56,.8),),dict(rough=.9,weave='twill'))]),
 'male_casualsuit05':dict(rough=.85,weave='twill',dye=1,of=[(((.1,.2,.5,.25),),dict(rough=.92,weave='denim'))]),
 'male_casualsuit03':dict(rough=.85,weave='poplin',dye=1,mid=.35,of=[(((.2,.65,.7,.75),),dict(rough=.92,weave='denim'))]),
 'male_worksuit01':dict(rough=.92,weave='denim',dye=1,of=[(((.45,.75,.55,.85),),dict(rough=.9,weave='jersey',color='#e8e8e4',alone=1))]),
 'elvs_male_coveralls_1':dict(folds=0,rough=.88,weave='twill',dye=1,of=[(((.49,.83,.55,.88),(.46,.93,.54,.96)),None),(((.6,.6,.72,.72),),dict(rough=.35,weave='metal',color='#aeb1b5',alone=1))]),
 'mindfront_male_trousers_1':dict(big=1024,relief=512,rough=.92,weave='denim',of=[(((.05,.79,.23,.87),),None)]),
 'mindfront_male_trousers_2':dict(rough=.9,weave='twill',color='#1b1c1f',alone=1),
 'toigo_fisherman_sweater':dict(big=1536,q=52,rough=.95,dye=1),'mindfront_knitted_sweater_02':dict(big=1536,q=55,rough=.95,dye=1),
 'namuhekam_male_polo_shirt':dict(rough=.9,weave='pique',color='#2c4a63',alone=1,folds=0,dye=1),
 'toigo_male_double-breasted_suit':dict(folds=0,rough=.88,weave='chalk',color='#20273b',alone=1,dye=1,of=[(((.86,.86,.9,.9),),dict(rough=.35,weave='plain',color='#11131a',alone=1)),(((.5,.82,.72,.93),),dict(rough=.8,weave='poplin',color='#eceef1',alone=1)),(((.5,.72,.54,.81),),dict(rough=.42,weave='satin',color='#5a1722',alone=1))]),
 'toigo_suit_with_dinner_jacket':dict(BLACK,folds=0,alone=1,dye=1,of=[(((.05,.2,.4,.35),),dict(BLACK,alone=1)),(((.18,.75,.3,.85),(.68,.03,.82,.08),(.22,.57,.3,.63)),dict(rough=.34,weave='satin',color='#0d0d10',alone=1)),(((.5,.34,.56,.6),),dict(rough=.8,weave='poplin',color='#f0f1f3',alone=1)),(((.75,.7,1,1),),dict(rough=.35,weave='plain',color='#0c0c0e',alone=1))])}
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
        table(f'{i}Position',np.round((P-lo)/sp_*65535).clip(0,65535),2); table(f'{i}Normal',pack.octa(N),7); table(f'{i}Uv',np.round(U.clip(0,1)*65535),3 if p.get('map') or p['kind']=='skin' else 2); table(f'{i}Open',np.round(np.stack([O,p.get('rib',np.zeros(len(P)))[old] if p.get('knit') else np.zeros(len(P))],1)[:, :2 if p.get('knit') else 1].clip(0,1)*65535),10); table(f'{i}Arm',np.round(p['A'][old]/3*65535)[:,None],4); table(f'{i}Away',(six(p['O2'][old])-six(O))[:,None],0); put(f'{i}Index',pack.index(idx.reshape(-1)),count=int(idx.size)); head['parts'].append({k:v for k,v in dict(name=p['kind'],color=p.get('color'),rough=p.get('rough'),cm=p.get('cm'),map=p.get('map'),normal=p.get('normal'),weave=p.get('weave'),dye=p.get('dye'),mid=p.get('mid')).items() if v is not None})
    h=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(h))+h+blob,9,mtime=0); open(OUT+file,'wb').write(z); print(name,'corners',[len(p['P']) for p in parts],'file',len(z)//1024,'kB'); return sz
def ready(name):
    ps=[]
    for q in np.load(f'w/{name}.npz',allow_pickle=True)['parts']:
        n=q['name']; q=dict(q)
        if n=='neck': q=joined(q)
        if n in('hands','neck'): q['U']=to_skin(q); q['kind']='skin'; ps.append(q); continue
        short=''.join(c for c in n if c.isalnum()).lower(); own=LOOK.get(n,{}); d=nm=None
        if own.get('knit'): q.update(own,kind='wool'); ps.append(woollen(q)); continue
        if not own.get('alone') and q['mat']:
            d=pic(q,'diffuseTexture'); ao=pic(q,'aomapTexture'); d=clean(n,d); d=striped(q,Image.fromarray((np.array(d)*np.array([.28,.31,.38])).round().astype(np.uint8))) if 'wool_pants' in n else d; d=filled(q,d,min(d.size[0],own.get('big',1024 if 'shoes' in n else 2048)))
            if ao: a=np.array(filled(q,ao,d.size[0])).astype(float)/255; a=a if n!='male_casualsuit02' else soft(a); d=Image.fromarray((np.array(d)*(.35+.65*a)).round().astype(np.uint8))
            d.save(OUT+short+'.webp',quality=own.get('q',74),method=6); light=(np.array(d.resize((512,512),Image.BOX))/255.)**2.2@np.array([.2126,.7152,.0722])
        if q['mat'] and own.get('folds',1): nm=pic(q,'normalmapTexture','bumpTexture')
        if nm: nm=filled(q,flat(n,nm),min(nm.size[0],own.get('relief',512 if 'shoes' in n else 1024))); nm.save(OUT+short+'-n.webp',quality=74 if 'q' in own else 84,method=6)
        for p in pieces(q):
            p['kind']='cloth'; alone=p.get('alone') or d is None
            if not alone: p['map']=short+'.webp'
            if nm and (not alone or own.get('alone') or n=='male_worksuit01'): p['normal']=short+'-n.webp'
            if not p.get('weave') : p.pop('cm',None)
            elif p.get('map') or p.get('normal'): p['cm']=round(across(p),1)
            else: p=metred(p)
            if p.get('dye') and p.get('map') and 'mid' not in p: x,y=((p['U']%1)*[511,-511]+[0,511]).astype(int).T; p['mid']=round(float(np.median(light[y,x])),4)
            ps.append(p)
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
