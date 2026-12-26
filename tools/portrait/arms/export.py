# Both arms as the page reads them: wear/arms.bin.gz and its two pictures; and the outfits without the hands they had.
import sys,os,gzip,struct,json,re; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.append(HERE+'/..')
from layout import *; import table as tab,pack; from stance import stance,lie,turned,cuffs
from scipy.spatial import cKDTree
MEN=HERE+'/../../../src/assets/men/'; OUT=MEN+'wear/'; OLD='old/'
exec(re.search(r'def open_to.*?return see[^\n]*\n',open(HERE+'/../wear/dress.py').read(),re.S).group(0))
def hands(h,A):
    """Which part of an outfit is the hands it came with."""
    return next(i for i,p in enumerate(h['parts']) if p['name']=='skin' and tab.places(h,A,i)[:,1].min()<-80)
def keep():
    """What the steps before this one have written is put by, and all here is made from that: nothing is moved or let out twice."""
    os.makedirs(OLD,exist_ok=True)
    for f in ['head.bin.gz']+['wear/'+f for f in sorted(os.listdir(OUT)) if f.endswith('.bin.gz') and f!='arms.bin.gz']:
        b=open(MEN+f,'rb').read(); z=gzip.decompress(b); h=json.loads(z[4:4+struct.unpack('<I',z[:4])[0]])
        if 'cuff' not in h and 'bodyLow' not in h: open(OLD+os.path.basename(f),'wb').write(b); print('kept',f)
    if Image.open(OUT+'skin.webp').height>256: open(OLD+'skin.webp','wb').write(open(OUT+'skin.webp','rb').read())
def arm(side):
    """One arm as a left one: corners, split where the picture is, with what the page has to know at each."""
    p=np.load(f'posed_{side}.npz'); P,Q,U,c,t=shown(1,p); near=(c[:,0]>14.5)&(c[:,1]<-24)&np.isin(t[:,0]*(t[:,1]==2),(2,3)); N=vn(P,tri(p['Q1'][(P[p['Q1']].mean(1)[:,0]>8)])); Q,U,t=Q[near],U[near],t[near,0]; X=place(U,t); return P,N,Q,X
def made():
    body=tab.read(OLD+'tshirt.bin.gz'); i=hands(*body); old=dict(P=tab.places(*body,i),arm=body[1][f'{i}Arm']); L,R=arm('left'),arm('right'); assert (L[2]==R[2]).all()
    Q,X=L[2],L[3]; key=np.c_[Q.reshape(-1),np.round(X.reshape(-1,2)*8).astype(int)]; u,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); at=u[:,0]; uv=X.reshape(-1,2)[first]/[W,H]; F=tri(inv.reshape(-1,4))
    palm=np.load('palm.npy'); px=np.clip(np.round(uv*[W,H]-.5).astype(int),0,[W-1,H-1]); pal=palm[px[:,1],px[:,0]]
    F,order_=pack.order(F,len(at)); at,uv,pal=at[order_],uv[order_],pal[order_]; print('corners',len(at),'triangles',len(F))
    parts=[]
    for s,(P,N,_,_) in ((1,L),(-1,R)):
        m=np.array([s,1,1]); p_,n_=P[at]*m,N[at]*m; k=old['P'][:,0]*s>0; d,j=cKDTree(old['P'][k]).query(p_,k=8); w=1/np.maximum(d,.15)**2; a=(old['arm'][k][:,0]/21845)[j]; a=(a*w).sum(1)/w.sum(1); parts.append([p_,n_,a,F if s>0 else F[:,[1,0,2]]])
    # the light: from under the shirt without its sleeves, and with both arms away
    h,A=body; V_=[];Fs=[];n=0
    for i,q in enumerate(h['parts']):
        if q['name']=='skin': continue
        p_=tab.places(h,A,i); f=A[f'{i}Index']; a=A[f'{i}Arm'][:,0]/21845; f=f[a[f].max(1)<.35]; V_.append(p_); Fs.append(f+n); n+=len(p_)
    body_=np.concatenate(V_),np.concatenate(Fs); allp=np.concatenate([body_[0]]+[q[0] for q in parts]); k=np.cumsum([len(body_[0])]+[len(q[0]) for q in parts]); allf=np.concatenate([body_[1]]+[q[3]+k[i] for i,q in enumerate(parts)])
    out=[]
    for s,q in zip((1,-1),parts):
        o=open_to(q[0],q[1],allp,allf); t=np.radians(72)*s; M=np.array([[np.cos(t),-np.sin(t),0],[np.sin(t),np.cos(t),0],[0,0,1]]); o2=open_to(q[0]@M.T,q[1]@M.T,q[0]@M.T,q[3]); print('light',np.percentile(o,[5,50,95]).round(2),'away',np.percentile(o2,[5,50,95]).round(2)); out.append((o,o2))
    # The right arm's triangles go the other way round, and so its corners are first met in another order.
    f=parts[1][3]; met,first=np.unique(f.reshape(-1),return_index=True); o_=met[np.argsort(first)]; new=np.empty(len(o_),int); new[o_]=np.arange(len(o_)); parts[1]=[q[o_] for q in parts[1][:3]]+[new[f]]; out[1]=tuple(q[o_] for q in out[1])
    n=len(at); return dict(P=np.concatenate([q[0] for q in parts]),N=np.concatenate([q[1] for q in parts]),U=np.concatenate([uv,uv[o_]]),A=np.concatenate([q[2] for q in parts]),F=np.concatenate([parts[0][3],parts[1][3]+n]),O=np.concatenate([o[0] for o in out]),O2=np.concatenate([o[1] for o in out]),palm=np.concatenate([pal,pal[o_]]))
def write(p):
    P=stance(p['P'],p['A']); N=turned(p['N'],p['P'],P,p['F']); lo=P.min(0)-.01; sp=float((P.max(0)-lo).max()+.01); head=dict(low=lo.round(5).tolist(),span=round(sp,5),parts=[dict(name='skin',map='arms.webp',normal='arms-n.webp')],arrays={}); blob=b''
    def put(k,raw,**kw):
        nonlocal blob; head['arrays'][k]=dict(at=len(blob),**kw); blob+=raw; print(k,len(gzip.compress(raw,9)))
    table=lambda k,a,shift:put(k,pack.rows(a,shift),count=len(a),stride=a.shape[1],shift=shift); six=lambda v:np.round(v.clip(0,1)*65535).astype(int)>>10
    table('0Position',np.round((P-lo)/sp*65535).clip(0,65535),1); table('0Normal',pack.octa(N),7); table('0Uv',np.round(p['U'].clip(0,1)*65535),3); table('0Open',np.round(np.stack([p['O'],p['palm']],1).clip(0,1)*65535),10); table('0Arm',np.round(p['A']/3*65535)[:,None],4); table('0Away',(six(p['O2'])-six(p['O']))[:,None],0)
    put('0Index',pack.index(p['F'].reshape(-1)),count=int(p['F'].size)); h=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(h))+h+blob,9,mtime=0); open(OUT+'arms.bin.gz','wb').write(z); print('arms.bin.gz',len(z))
def pictures():
    c=Image.open('arm_colour.png'); c.save(OUT+'arms.webp',quality=86,method=6); n=Image.open('arm_relief.png'); n.save(OUT+'arms-n.webp',quality=84,method=6); print('pictures',os.path.getsize(OUT+'arms.webp'),os.path.getsize(OUT+'arms-n.webp'))
def fine(V,F,n):
    """Places all over each triangle."""
    B=[(i/n,j/n,1-(i+j)/n) for i in range(n+1) for j in range(n+1-i)]; return np.concatenate([V[F[:,0]]*a+V[F[:,1]]*b+V[F[:,2]]*c for a,b,c in B])
def roomy(V,W,parts_F,arms,joints,ends):
    """The sleeves were cut to thinner arms: round each arm they are let out by what it needs, all their layers alike."""
    from scipy.ndimage import gaussian_filter,maximum_filter
    out=V.copy(); most=0
    for s,(a,b,c) in zip((1,-1),joints):
        L1=np.linalg.norm(b-a)
        def polar(P):
            d1=(b-a)/L1; d2=(c-b)/np.linalg.norm(c-b); t1=(P-a)@d1; t2=(P-b)@d2; low=((P-b)@(d1+d2))>0; t=np.where(low,L1+t2,t1); foot=np.where(low[:,None],b+t2[:,None]*d2,a+t1[:,None]*d1); r=P-foot; u=np.array([0,0,1.])-d1*d1[2]; u/=np.linalg.norm(u); w=np.cross(d1,u); return t,(np.arctan2(r@w,r@u)/(2*np.pi)%1),np.linalg.norm(r,axis=1),r
        nt,na,dt=110,64,.6; f=parts_F[(W[parts_F].min(1)>.45)&(V[parts_F][:,:,0].min(1)*s>-99)&((V[parts_F][:,:,0]*s).min(1)>8)]
        if not len(f): continue
        def grid(P,how,empty):
            t,g,r,_=polar(P); i=np.floor(t/dt).astype(int); j=np.floor(g*na).astype(int)%na; k=(i>=0)&(i<nt); G=np.full((nt,na),empty); how.at(G,(i[k],j[k]),r[k]); return G
        Z=arms['P'][arms['P'][:,0]*s>0]; F_=arms['F'][(arms['P'][arms['F']][:,:,0]*s).min(1)>0]; A=grid(fine(arms['P'],F_,4),np.maximum,-1.); C=grid(fine(V,f,5),np.minimum,99.); C=np.where(C>90,np.inf,C); need=np.where((A>0)&np.isfinite(C),A+.22-C,0).clip(0,1.6); y=(a[1]-(np.arange(nt)+.5)*dt*.97)[:,None]; need=np.minimum(need,.6+np.clip((ends+6-y)/3,0,1)); need*=np.clip((-30-y)/5,0,1)
        need=maximum_filter(need,(3,5),mode=('nearest','wrap')); need=gaussian_filter(need,(1.2,1.6),mode=('nearest','wrap')); most=max(most,need.max())
        k=(W>.5)&(V[:,0]*s>8); t,g,r,R=polar(V[k]); from scipy.ndimage import map_coordinates
        pad=np.concatenate([need[:,-1:],need,need[:,:1]],1); d=map_coordinates(pad,[np.clip(t/dt-.5,0,nt-1),g*na+.5],order=1); out[k]=V[k]+R/np.maximum(r,.1)[:,None]*(d*np.clip((W[k]-.5)/.4,0,1))[:,None]
    return out,most
def hems(V,W):
    """How low each sleeve comes, all round the arm."""
    for s,(_,a,b) in zip((1,-1),JOINTS):
        d=(b-a)/np.linalg.norm(b-a); k=(V[:,0]*s>14)&(W>.9)&(V[:,1]>-92); r=V[k]-a; u=np.cross(d,[0,0,1]); u/=np.linalg.norm(u); g=((np.arctan2(r@u,r@np.cross(d,u))/np.pi+1)*12).astype(int)%24; yield np.array([V[k][g==i][V[k][g==i,1].argmin()] for i in range(24) if (g==i).any()])
def brim(V,W):
    """The sleeves' ends as a slope: how high it is at the middle of the body, how much it falls to each side and to the front; and about how high it is at the arm. A vent is no slope."""
    q=np.concatenate([p[p[:,1]<np.median(p[:,1])+2.5] for p in hems(V,W)]); A=np.c_[np.ones(len(q)),np.abs(q[:,0])-23,q[:,2]]; w=np.ones(len(q))
    for _ in range(8): c=np.linalg.lstsq(A*w[:,None],q[:,1]*w,rcond=None)[0]; w=1/np.maximum(np.abs(q[:,1]-A@c),.4)**.5
    c[1:]=c[1:].clip(-.6,.6); c[0]=np.median(q[:,1]-A[:,1:]@c[1:]); return [round(float(c[0]-23*c[1]),2),round(float(c[1]),3),round(float(c[2]),3)],float(c[0])
def scraps(V,F):
    """What the coverall's buttons were made fewer triangles into: bits that hang in the air beside it."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    key=np.unique(np.round(V,2),axis=0,return_inverse=True)[1].reshape(-1); f=key[F]; n=key.max()+1; lab=connected_components(coo_matrix((np.ones(2*len(f)),(f[:,:2].T.reshape(-1),f[:,1:].T.reshape(-1))),(n,n)),directed=False)[1][key]; c=np.bincount(lab[F[:,0]],minlength=lab.max()+1)
    return [k for k in (lab==l for l in np.where((c>0)&(c<=12))[0]) if cKDTree(V[~k]).query(V[k])[0].min()>.5]
def bare():
    """The outfits, to the last bit as they were, without their hands; and up to where the arms are seen in each."""
    for f in sorted(os.listdir(OLD)):
        if not f.endswith('.bin.gz') or f=='head.bin.gz': continue
        b=gzip.open(OLD+f).read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); _,A=tab.read(OLD+f); hand=hands(h,A); blob=b''; arrays={}; parts=[]
        ps=[i for i in range(len(h['parts'])) if i!=hand]; V=[tab.places(h,A,i) for i in ps]; n_=np.cumsum([0]+[len(v) for v in V]); W=np.concatenate([A[f'{i}Arm'][:,0]/21845 if h['parts'][i]['name']!='skin' else 0*A[f'{i}Arm'][:,0] for i in ps]); FF=np.concatenate([A[f'{i}Index']+n_[k] for k,i in enumerate(ps)]); VV=np.concatenate(V); cuff,ends=brim(VV,W); wide,most=roomy(VV,W,FF,ARMS,JOINTS,ends); cuff,_=brim(wide,W); how=lie(wide,W); stood=stance(wide,W,how); cuff=cuffs(cuff,how[2]); low=np.array(h['low']); under_=((stood-low).min(0)).clip(None,0); step=4*h['span']/65535; low=low-np.ceil(-under_/step)*step; h['low']=low.round(7).tolist(); assert ((stood-low)/h['span']).max()<=1; NN=turned(np.concatenate([tab.normals(A,f'{i}Normal') for i in ps]),VV,stood,FF)
        for k in scraps(VV,FF): stood[k]=stood[k].mean(0); print('a scrap of',k.sum(),'corners is put away')
        for i,p in enumerate(h['parts']):
            if i==hand: continue
            for k,s in h['arrays'].items():
                m=re.match(r'(\d+)(\D+)',k)
                if int(m[1])!=i: continue
                size=s['count']*s.get('stride',1)*2; raw=b[4+n+s['at']:4+n+s['at']+size]; s=dict(s)
                if p['name']=='skin' and m[2]=='Uv': u=A[k].astype(float)/65535; assert u[:,1].min()>.66; u[:,1]=(u[:,1]-2/3)*3; raw=pack.rows(np.round(u.clip(0,1)*65535),s.get('shift',0))
                if m[2]=='Position': k_=ps.index(i); raw=pack.rows(np.round((stood[n_[k_]:n_[k_+1]]-low)/h['span']*65535).clip(0,65535),s.get('shift',0))
                if m[2]=='Normal': k_=ps.index(i); raw=pack.rows(pack.octa(NN[n_[k_]:n_[k_+1]]),s.get('shift',0))
                s['at']=len(blob); blob+=raw; arrays[f'{len(parts)}{m[2]}']=s
            parts.append(p)
        h['parts'],h['arrays'],h['cuff']=parts,arrays,cuff; j=json.dumps(h,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(j))+j+blob,9,mtime=0); open(OUT+f,'wb').write(z); print(f,os.path.getsize(OLD+f),'->',len(z),'small of the back',round(how[1],1),'shoulders up',round(how[2],1),'cuff',h['cuff'],'let out by up to',round(float(most),2))
    im=Image.open(OLD+'skin.webp').convert('RGB'); im.crop((0,512,1024,768)).save(OUT+'skin.webp',quality=90,method=6); print('skin.webp',os.path.getsize(OUT+'skin.webp'))
def bust():
    """What there is of the jumper until it has come, in the head's own file: moved with the rest. To its head, eyes and hair not a byte is done."""
    f=MEN+'head.bin.gz'; b=gzip.open(OLD+'head.bin.gz').read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); _,A=tab.read(OLD+'head.bin.gz'); body=b[4+n:]; low=np.array(h['low']); step=4*h['span']/65535
    P=low+A['bodyPosition']/65535*h['span']; F=A['bodyIndex']; _,W=tab.read(OLD+'jumper.bin.gz'); hw=next(i for i,p in enumerate(_['parts']) if p['name']=='wool'); d,j=cKDTree(tab.places(_,W,hw)).query(P); print('the bust is the jumper to',d.max().round(3)); a=W[f'{hw}Arm'][j,0]/21845; Q=stance(P,a,lie(tab.places(_,W,hw),W[f'{hw}Arm'][:,0]/21845)); N=turned(tab.normals(A,'bodyNormal'),P,Q,F); mine=low-np.ceil((low-Q.min(0)).clip(0)/step)*step
    new=dict(bodyPosition=np.round((Q-mine)/h['span']*65535),bodyNormal=pack.octa(N)); assert new['bodyPosition'].min()>=0 and new['bodyPosition'].max()<=65535; blob=b''
    for k,s in h['arrays'].items():
        size=s['count']*s.get('stride',1)*(1 if s.get('bytes') else 2); raw=pack.rows(new[k],s.get('shift',0)) if k in new else body[s['at']:s['at']+size]; assert len(raw)==size; s['at']=len(blob); blob+=raw
    h['bodyLow']=mine.round(5).tolist(); j=json.dumps(h,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(j))+j+blob,9,mtime=0); open(f,'wb').write(z); print('head.bin.gz',len(z))
JOINTS=[(np.array((18.547,-22.096,-2.373)),np.array((22.815,-47.203,-3.88)),np.array((24.597,-72.658,2.739))),(np.array((-18.547,-22.096,-2.373)),np.array((-22.821,-47.236,-3.127)),np.array((-24.574,-72.288,4.889)))]
if __name__=='__main__': keep(); ARMS=made(); write(ARMS); pictures(); bare(); bust()
