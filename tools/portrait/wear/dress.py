# One outfit, whole: garments made finer, laid over each other and let hang, the hands and what an open collar shows, how much light reaches each place. Writes w/<name>.npz and its pictures.
import sys,importlib
from sim import *
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates,gaussian_filter
os.makedirs('w',exist_ok=True); smooth=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
# garment, how: finer (times); stiff (tailored, keeps its cut); tucked; only (one layer of it), all (it is one layer, that one); keep (what is not under something else: of places and pieces); pick (which of its pieces, by how low and high they are and of how many corners), under (what comes after lies on it); held (its pieces that are nowhere lower keep their shape, a collar). made: what is made here on top of that (made_*.py)
OUTFITS={
 'jumper':dict(wear=[('shoes04',{}),('punkduck_male_classic_jeans',dict(fine=1)),('mindfront_knitted_sweater_01',dict(fine=2))],arms=-68),
 'tshirt':dict(wear=[('shoes06',{}),('male_casualsuit06',dict(fine=1))],arms=-34,neck=1),
 'shirt':dict(wear=[('shoes01',{}),('male_casualsuit01',dict(fine=1,tucked=1))],arms=-66,neck=1),
 'jacket':dict(wear=[('shoes04',{}),('male_casualsuit05',dict(fine=1,stiff=1))],arms=-66,neck=1),
 'suit':dict(wear=[('shoes03',{}),('male_elegantsuit01',dict(fine=1,stiff=1))],arms=-68),
 'dinner':dict(wear=[('shoes03',{}),('toigo_suit_with_dinner_jacket',dict(stiff=1))],made=['small.dinner'],arms=-74),
 'double':dict(wear=[('shoes03',{}),('toigo_male_double-breasted_suit',dict(stiff=1))],made=['small.double'],arms=-74),
 'stripe':dict(wear=[('shoes04',{}),('male_casualsuit03',dict(fine=1,stiff=1))],arms=-68,neck=1),
 'overalls':dict(wear=[('shoes06',{}),('male_worksuit01',dict(fine=1,pick=lambda low,high,n:low>-58 and high>-20,under=1)),('male_worksuit01',dict(fine=1,pick=lambda low,high,n:not(low>-58 and high>-20),all='top',stiff=1))],arms=-34,neck=1),
 'coverall':dict(wear=[('mindfront_shoes_biker_boots_male',{}),('elvs_male_coveralls_1',dict(stiff=1))],made=['small.coverall'],arms=-68,neck=1),
 'rib':dict(wear=[('shoes01',{}),('mindfront_male_trousers_1',dict(fine=1)),('toigo_fisherman_sweater',dict(fine=1))],arms=-68,neck=1),
 'cable':dict(wear=[('mindfront_shoes_monk_strap_male',{}),('mindfront_male_trousers_2',{}),('mindfront_knitted_sweater_02',dict(fine=2))],arms=-68,neck=1),
 'polo':dict(wear=[('shoes04',{}),('mindfront_male_trousers_2',{}),('namuhekam_male_polo_shirt',dict(fine=1,all='top',held=-19))],made=['small.polo'],arms=-34,neck=1),
 'sport':dict(wear=[('punkduck_running_shoes_01',{}),('toigo_wool_pants',dict(fine=1)),('male_casualsuit02',dict(fine=2,only='top'))],arms=-68,neck=1),
 'hoodie':dict(wear=[('shoes06',{}),('punkduck_male_classic_jeans',{}),('mindfront_knitted_sweater_02',dict(fine=2))],arms=-68,neck=1,made=['crew.hoodie']),
 'puffer':dict(wear=[('shoes06',{}),('punkduck_male_classic_jeans',{}),('mindfront_knitted_sweater_02',dict(fine=2))],arms=-68,neck=1,made=['crew.puffer']),
 'chapan':dict(wear=[('punkduck_riding_boots',{}),('mindfront_male_trousers_2',{})],arms=-72,neck=1,made=['robe.chapan']),
 'coat':dict(wear=[('mindfront_shoes_oxford_male',{}),('mindfront_male_trousers_2',dict(keep=lambda X,c:X[:,1]<-107)),('toigo_fisherman_sweater',dict(fine=1,keep=lambda X,c:(np.abs(X[:,0])<14+.2*X[:,1])&(X[:,1]>-52)&((X[:,2]>2)|(X[:,1]>-19))))],arms=-76,neck=1,made=['coat.overcoat']),
}
HEAD=np.load('../w/built.npz'); HP,HN,HI=HEAD['P'],HEAD['NN'],HEAD['idx']; col=lambda *s:WM[:,[ix[b] for b in ix if b.startswith(s)]].sum(1)
def take(g,m,F='F3',FT='FT3'):
    """The part of a garment whose corners m names."""
    k=m[g[F]].all(1); f,t=g[F][k],g[FT][k]; u=np.unique(f); r=np.full(len(m),-1); r[u]=np.arange(len(u)); ut=np.unique(t); rt=np.full(len(g['T']),-1); rt[ut]=np.arange(len(ut)); return dict(g,P=g['P'][u],W=g['W'][u],T=g['T'][ut],F3=r[f],FT3=rt[t],X=g['X'][u] if 'X' in g else None)
def cut_from(T,F,boxes):
    """The triangles of the pieces of cloth that have their middle in one of these boxes of the picture: left, low, right, high."""
    c=parts(dict(F3=F,P=T)); o=np.argsort(c,kind='stable'); at=np.r_[0,np.flatnonzero(np.diff(c[o]))+1]; m=(np.minimum.reduceat(T[o],at)+np.maximum.reduceat(T[o],at))/2; return np.any([((m>=b[:2])&(m<=b[2:])).all(1) for b in boxes],0)[c[F[:,0]]]
def kept(g,k):
    """Those triangles of a garment, and the corners they stand on."""
    f,t=g['F3'][k],g['FT3'][k]; u,ut=np.unique(f),np.unique(t); r=np.full(len(g['P']),-1); r[u]=np.arange(len(u)); rt=np.full(len(g['T']),-1); rt[ut]=np.arange(len(ut)); return dict(g,P=g['P'][u],W=g['W'][u],X=g['X'][u],T=g['T'][ut],F3=r[f],FT3=rt[t],was=u)
def open_to(P,N,V_,F_,dirs=160,cell=.55):
    """How much of the room each place sees: from many sides, which of all the points is the nearest."""
    rng=np.random.default_rng(3); i=np.arange(dirs)+.5; ph=np.arccos(1-2*i/dirs); th=np.pi*(1+5**.5)*i; D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
    a=np.linalg.norm(np.cross(V_[F_[:,1]]-V_[F_[:,0]],V_[F_[:,2]]-V_[F_[:,0]]),axis=1)/2; m=np.maximum(1,np.ceil(a/(cell*cell)*1.6)).astype(int); q=np.repeat(np.arange(len(F_)),m); r=np.sqrt(rng.random(len(q))); s=rng.random(len(q)); S_=V_[F_[q,0]]*(1-r)[:,None]+V_[F_[q,1]]*(r*(1-s))[:,None]+V_[F_[q,2]]*(r*s)[:,None]
    see=np.zeros(len(P)); al=np.zeros(len(P))
    for d in D:
        c=N@d; on=c>.03
        if not on.any(): continue
        u=np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0]); u/=np.linalg.norm(u); v=np.cross(d,u); A=np.floor(np.stack([S_@u,S_@v],1)/cell).astype(int); lo=A.min(0)-2; A-=lo; W_=A.max(0)+4; Z=np.full(W_[0]*W_[1],-1e9); np.maximum.at(Z,A[:,0]*W_[1]+A[:,1],S_@d); p=P[on]+N[on]*.35; b=np.floor(np.stack([p@u,p@v],1)/cell).astype(int)-lo; ok=(b>=0).all(1)&(b<W_).all(1); z=np.full(len(p),-1e9); z[ok]=Z[b[ok,0]*W_[1]+b[ok,1]]; w=c[on]; sky=.55+.45*max(d[1],-.3); al[on]+=w*sky; see[on]+=w*sky*(z<p@d+.9)
    return see/np.maximum(al,1e-6)
def neck_patch():
    """The foot of the neck and what lies above the chest, from inside the head's own neck down to under the cloth."""
    m=(X[:,1]>-31)&(np.abs(X[:,0])<17)&(col('head','jaw','special','upperarm','lowerarm')<.3)&np.isin(np.arange(NB),body); f=BODY[m[BODY].all(1)]; f=f[X[f][:,:,1].mean(1)>-29]; u=np.unique(f); r=np.full(NB,-1); r[u]=np.arange(len(u)); g=dict(P=X[u],W=np.zeros((len(u),1)),T=np.zeros((1,2)),F=r[f].tolist(),FT=np.zeros_like(f).tolist()); g=finer(g,1); P=g['P']; F=g['F3']
    ax=np.array([0,0,-.2]); low=(HP[:,1]<-7.2)&(np.hypot(HP[:,0],HP[:,2]+.2)<9)&(HP[:,2]<7.5); t=cKDTree(np.stack([np.arctan2(HP[low,0],HP[low,2]+.2)*6,HP[low,1]],1)); hr=np.hypot(HP[low,0],HP[low,2]+.2); th=np.arctan2(P[:,0],P[:,2]+.2);
    rim=lambda z:-12.6-.42*z; edge=rim(np.cos(th)*6.); ring=np.median(np.sort(hr[t.query(np.stack([th*6,edge+.2],1),k=6)[1]],1),1)
    r0=np.hypot(P[:,0],P[:,2]+.2); k=smooth(-3.6,.6,P[:,1]-edge)*smooth(4.,1.5,r0-ring); want=ring-.12-.25*smooth(0,1.5,P[:,1]-edge); rn=r0*(1-k)+np.minimum(want,99)*k; s=np.where(r0>1e-3,rn/r0,1); P=P.copy(); P[:,0]*=s; P[:,2]=(P[:,2]+.2)*s-.2; keep=(P[F][:,:,1]-edge[F]<2.2).all(1); F=F[keep]; return P,F,edge
def together(at,lack,r=1.5):
    """Layers that lie on each other go together: each corner as far as the one beside it that has farthest to go."""
    far=np.linalg.norm(lack,axis=1); j=np.flatnonzero(far>1e-4)
    if not len(j): return lack
    d,i=cKDTree(at[j]).query(at,k=np.arange(1,min(32,len(j))+1),distance_upper_bound=r); on=np.isfinite(d); i=np.where(on,i,0); w=np.where(on,smooth(r,.35*r,np.where(on,d,r)),0)*far[j][i]; b=w.argmax(1); k=np.arange(len(at)); i=j[i[k,b]]; return lack[i]*(w[k,b]/far[i])[:,None]
def unrolled(p,f,n,U):
    """The picture goes once round the neck; where it closes, each corner is there twice."""
    x=U[f][:,:,0]; over=(np.ptp(x,axis=1)>.5)[:,None]&(x<.5); u=np.unique(f[over]); r=np.full(len(p),-1); r[u]=np.arange(len(u))+len(p); V=U[u].copy(); V[:,0]=1; return dict(P=np.concatenate([p,p[u]]),F=np.where(over,r[f],f),N=np.concatenate([n,n[u]]),U=np.concatenate([U,V]))
def dress(name):
    o=OUTFITS[name]; t0=time.time(); under=[Solid(X,BODY,.3,WM)]; neck=Solid(HP[HP[:,1]<99],HI,.12); done=[]
    feet=None
    for gn,how in o['wear']:
        g=garment(gn); g=finer(g,how.get('fine',0)) if how.get('fine') else dict(g,**dict(zip(('F3','FT3'),tri_of(g)))); g['X']=posed(g); c=parts(g);
        if 'pick' in how: yy=g['X'][:,1]; g=kept(g,np.array([how['pick'](yy[c==i].min(),yy[c==i].max(),(c==i).sum()) for i in range(c.max()+1)])[c][g['F3']].all(1)); c=parts(g)
        y=g['X'][:,1]; tops=np.array([y[c==i].max() for i in range(c.max()+1)])[c]; feet_=gn.startswith('shoes') or any(k in gn for k in ('shoes','sneak','boots'))
        layers=[('feet',np.ones(len(c),bool))] if feet_ else [(how['all'],np.ones(len(c),bool))] if 'all' in how else [('legs',tops<=-45),('top',tops>-45)]
        for lay,m in layers:
            if m.sum()<30 or how.get('only') not in (None,lay): continue
            q=take(g,m); X0=q['X']
            if feet_: k=X0[q['F3']][:,:,1].min(1)<-148.5; q=dict(q,F3=q['F3'][k],FT3=q['FT3'][k])  # the socks go no higher than the trousers do
            if feet_: Xs=X0; feet=Solid(Xs,q['F3'],.3)
            else:
                pin=pins(q,X0); y=X0[:,1]
                if how.get('stiff') and lay=='top': pin=np.ones(len(y))
                if 'held' in how: k=parts(q); pin[np.array([y[k==i].min() for i in range(k.max()+1)])[k]>how['held']]=1
                if how.get('tucked') and lay=='top': pin=np.maximum(pin,smooth(-62,-65,y))
                so=under+([feet] if feet and y.min()<-140 else []); Xs=settle(q['P'],X0,q['F3'],pin,so,g=.003,iters=12,ease=1.01,steps=130 if pin.min()<1 else 2,lab=limb(q['W']));
                if pin.min()<.5: Xs=hemmed(Xs,q['F3'])
                # nothing comes up through what is worn over it
                for s in so+([neck] if lay=='top' else []):
                    for turn in range(4):
                        a,n,d=s.near(Xs,limb(q['W'])); h=((Xs-a)*n).sum(1); lack=np.where((h<s.out)&(h>-5)&(d<5),s.out-h,0)[:,None]*n
                        # what is pushed takes what is round it along, or the pattern on it would go in waves
                        if turn<3: k=lack; e=np.concatenate([q['F3'][:,[0,1]],q['F3'][:,[1,2]],q['F3'][:,[2,0]]]); A_=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(Xs),)*2).tocsr(); A_=sp.diags(1/np.maximum(np.asarray(A_.sum(1)).ravel(),1))@A_; big=np.linalg.norm(lack,axis=1); k=[lack:=.35*lack+.65*(A_@lack) for _ in range(14)][-1]; k=k*(1.6 if big.max()>0 else 1); lack=k
                        if how.get('stiff'): lack=together(X0,lack)
                        Xs=Xs+lack
                if lay=='legs' or how.get('under'): under=under+[Solid(Xs,q['F3'],.45,None,True)]
            if os.environ.get('WHY') and not feet_: j=np.argsort(-np.linalg.norm(Xs-X0,axis=1))[:400:40]; print(np.c_[q['P'][j],X0[j],Xs[j],pin[j]].round(1))
            if 'keep' in how: q=kept(dict(q,X=Xs),how['keep'](Xs,parts(q))[q['F3']].any(1)); X0,Xs=X0[q['was']],q['X']
            q['X']=Xs; q['lay']=lay; done.append(q); print(name,gn,lay,len(Xs),len(q['F3']),'moved',np.linalg.norm(Xs-X0,axis=1).max().round(1),round(time.time()-t0),'s',flush=True)
    for n in o.get('made',()): kind,n=n.split('.'); getattr(importlib.import_module('made_'+kind),n)(done)
    ps=[]
    for gn in dict.fromkeys(q['name'] for q in done):
        P=[];U=[];F=[];Nn=[];W_=[];k=0
        for q in done:
            if q['name']!=gn: continue
            p,t,f,w=split(dict(q,F=q['F3'].tolist(),FT=q['FT3'].tolist()),q['X']); P.append(p);U.append(t);W_.append(q['W'][w]);Nn.append(normals(p,f,w));F.append(f+k);k+=len(p)
        ps.append(dict(name=gn,W=np.concatenate(W_),P=np.concatenate(P),U=np.concatenate(U),N=np.concatenate(Nn),F=np.concatenate(F),mat=q['mat'] if q['name']==gn else [z for z in done if z['name']==gn][0]['mat'],dir=MH+'cl/'+gn+'/',look=[z for z in done if z['name']==gn][0].get('look',{})))
    # hands, by the picture of them
    A=(col('lowerarm','wrist','finger','metacarpal','upperarm')>.35)&(X[:,1]<o['arms']+5); B_=[(f,t) for f,t,g in zip(BF,BFT,BG) if g=='body' and all(A[j] for j in f)]; hp,hu,hf,hw=split(dict(F=[b for b,_ in B_],FT=[t for _,t in B_],T=BT),X); hands=dict(name='hands',W=WM[hw],P=hp,U=hu,F=hf,N=normals(hp,hf,hw)); ps.append(hands)
    if o.get('neck'): p,f,edge=neck_patch(); u=np.unique(f); r=np.full(len(p),-1); r[u]=np.arange(len(u)); p,f=p[u],r[f]; ps.append(dict(name='neck',**unrolled(p,f,normals(p,f),np.stack([np.arctan2(p[:,0],p[:,2]+.2)/(2*np.pi)+.5,np.clip((p[:,1]+31)/20,0,1)],1))))
    AV=np.concatenate([HP]+[q['P'] for q in ps]); k=np.cumsum([len(HP)]+[len(q['P']) for q in ps]); AF=np.concatenate([HI]+[q['F']+k[i] for i,q in enumerate(ps)])
    for q in ps: q['O']=open_to(q['P'],q['N'],AV,AF)
    print(name,'light',[(q['name'],np.percentile(q['O'],[5,50]).round(2).tolist()) for q in ps],round(time.time()-t0),'s'); np.savez(f'w/{name}.npz',parts=np.array(ps,object)); return ps
if __name__=='__main__':
    for n in sys.argv[1:]: dress(n)
