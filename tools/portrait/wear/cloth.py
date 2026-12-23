# A garment of MakeHuman's: each of its corners hangs from three of the base mesh, so it fits whatever shape that is given.
from pose import *; import glob
def garment(name):
    d=MH+'cl/'+name+'/'; f=glob.glob(d+'*.mhclo')[0]; s={}; rows=[]; on=False; dele=[]; o=None; mat=None; delon=False
    for ln in open(f,errors='replace'):
        p=ln.split('#')[0].split()
        if not p: continue
        if p[0] in('x_scale','y_scale','z_scale'): s[p[0][0]]=(int(p[1]),int(p[2]),float(p[3])); continue
        if p[0]=='obj_file': o=p[1]; continue
        if p[0]=='material': mat=p[1]; continue
        if p[0]=='verts': on=True; continue
        if p[0]=='delete_verts': on=False; delon=True; p=p[1:]
        if delon:
            j=0
            while j<len(p):
                if j+2<len(p) and p[j+1]=='-': dele+=range(int(p[j]),int(p[j+2])+1); j+=3
                elif p[j].isdigit(): dele.append(int(p[j])); j+=1
                else: break
            continue
        if on and re.fullmatch(r'\d+',p[0]):
            if len(p)==1: rows.append([int(p[0]),0,0,1,0,0,0,0,0])
            elif len(p)>=6: rows.append([int(x) for x in p[:3]]+[float(x) for x in p[3:]]+[0]*(9-len(p)))
    Rw=np.array(rows,float); I=Rw[:,:3].astype(int); w=Rw[:,3:6]; off=Rw[:,6:9]
    VT_,T_,F_,FT_,G_,M_=obj(d+o); assert len(VT_)==len(Rw),(len(VT_),len(Rw))
    k=np.array([abs(V[s[a][0],i]-V[s[a][1],i])/s[a][2] if a in s else 1. for i,a in enumerate('xyz')]); P=(V[I]*w[...,None]).sum(1)+off*k; WX=(WM[I]*w[...,None]).sum(1); WX=np.clip(WX,0,None); WX/=WX.sum(1,keepdims=True)
    props={}
    m=glob.glob(d+(mat or '*.mhmat')) or glob.glob(d+'*.mhmat')
    if m:
        for ln in open(m[0],errors='replace'):
            p=ln.split(None,1)
            if len(p)==2: props[p[0]]=p[1].strip()
    return dict(name=name,dir=d,P=P,W=WX,F=F_,FT=FT_,T=T_,hide=np.array(sorted(set(dele)),int),mat=props)
def split(g,P=None):
    """Corners of the drawing: one for each place and place in the picture."""
    P=g['P'] if P is None else P; key={}; vs=[]; idx=[]
    for f,ft in zip(g['F'],g['FT']):
        c=[]
        for q in zip(f,ft):
            if q not in key: key[q]=len(vs); vs.append(q)
            c.append(key[q])
        idx+= [[c[0],c[1],c[2]],[c[0],c[2],c[3]]] if len(c)==4 else [c] if len(c)==3 else []
    vs=np.array(vs); return P[vs[:,0]],g['T'][vs[:,1]] if len(g['T']) else None,np.array(idx),vs[:,0]
def normals(P,F,weld=None):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P); [np.add.at(N,F[:,i],n) for i in range(3)]
    if weld is not None: M=np.zeros((weld.max()+1,3)); np.add.at(M,weld,N); N=M[weld]
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
posed=lambda g:skin(g['P'],g['W'],R_,P_)
if __name__=='__main__':
    import sys,shutil; from tosee import *
    z=np.load('../w/built.npz'); arms=np.isin(BODY,np.where(WM[:,[ix[b] for b in ix if b.startswith(('lowerarm','wrist','finger','metacarpal'))]].sum(1)>.5)[0]).all(1); ms=[]
    for names in sys.argv[2].split(';'):
        ms=[mesh('head',z['P'],z['idx'],nor=z['NN'],color='#b08a74')]; gone=np.zeros(NB,bool)
        for n in names.split('+'):
            g=garment(n); gone[g['hide']]=1; P,T_,F,w=split(g,posed(g)); tx={}
            for k,to_ in (('diffuseTexture','map'),('normalmapTexture','normalMap'),('aomapTexture','ao')):
                f=g['mat'].get(k); f=f and glob.glob(g['dir']+os.path.basename(f))
                if f: from PIL import Image; q=f'{n}_{to_}.png'; os.makedirs('see',exist_ok=True); Image.open(f[0]).convert('RGBA' if to_=='map' else 'RGB').save('see/'+q); tx[to_]=q
            print(n,'corners',len(P),'triangles',len(F),{k:v for k,v in g['mat'].items() if 'Texture' in k or k in('transparent','diffuseColor')},[Image.open('see/'+q).size for q in tx.values()] if tx else '')
            ms.append(mesh(n,P,F,uv=T_,nor=normals(P,F,w),**tx))
        ms.append(mesh('arms',X,BODY[arms&~gone[BODY].any(1)],color='#b08a74')); show(sys.argv[1]+'-'+names.split('+')[0]+'.jpg',ms,floor=float(FLOOR),views=WHOLE[:2]+[dict(**{'from':[20,-20,120]},at=[0,-35,0],fov=33)])
