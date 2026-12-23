# The shape under the clothes: an ordinary grown man's, off MakeHuman's CC0 base mesh, put under this head. Only what clothes leave open of it (hands, forearms, the foot of the neck) ever leaves here.
import numpy as np, json, os, re
MH=os.environ.get('MH','../dl/mh/'); HEIGHT=175.
def obj(path):
    V=[];VT=[];F=[];FT=[];G=[];M=[];g=m=''
    for ln in open(path,errors='replace'):
        p=ln.split()
        if not p: continue
        if p[0]=='v': V.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': VT.append([float(x) for x in p[1:3]])
        elif p[0] in('g','o'): g=' '.join(p[1:])
        elif p[0]=='usemtl': m=' '.join(p[1:])
        elif p[0]=='f':
            q=[(x.split('/')+['0'])[:2] for x in p[1:]]; F.append([int(a[0])-1 for a in q]); FT.append([int(a[1] or 0)-1 for a in q]); G.append(g); M.append(m)
    return np.array(V),np.array(VT),F,FT,G,M
B0,BT,BF,BFT,BG,_=obj(MH+'base/base.obj')
def target(name,k,V):
    for ln in open(MH+'base/'+name+'.target'):
        if ln[0]=='#' or not ln.strip(): continue
        i,x,y,z=ln.split(); V[int(i)]+=k*np.array([float(x),float(y),float(z)])
V=B0.copy(); target('caucasian-male-young',.5,V); target('asian-male-young',.5,V); target('universal-male-young-averagemuscle-averageweight',1,V)
body=np.unique(np.concatenate([np.array(f) for f,g in zip(BF,BG) if g=='body'])); RIG=json.load(open(MH+'base/default.mhskel')); W=json.load(open(MH+'base/default_weights.mhw'))['weights']
joint=lambda V,n:V[RIG['joints'][n]].mean(0)
def tris(F): return np.array([t for f in F for t in ([[f[0],f[1],f[2]],[f[0],f[2],f[3]]] if len(f)==4 else [f])])
BODY=tris([f for f,g in zip(BF,BG) if g=='body'])
tall=np.ptp(V[body,1]); V*=HEIGHT/tall;
if __name__=='__main__':
    print('as made, dm',tall,'groups',sorted(set(BG))[:12],len(set(BG))); print({b:(v['head'],v['parent']) for b,v in RIG['bones'].items() if any(s in b for s in('eye','head','neck','shoulder','upperarm','lowerarm','wrist','clavicle','upperleg','lowerleg','foot','spine'))})
    b=V[body]; print('low, high',b.min(0),b.max(0))
    for n in('head','neck02','neck01','eye.L','clavicle.L','upperarm01.L','lowerarm01.L','wrist.L','upperleg01.L','lowerleg01.L','foot.L'):
        if n in RIG['bones']: print(n,joint(V,RIG['bones'][n]['head']).round(1))
