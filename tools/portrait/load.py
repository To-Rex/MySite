# Reads the ICT face model's OBJ files into one array file.
import numpy as np, sys, json
from concurrent.futures import ThreadPoolExecutor
D='dl/ict/'
def verts(f): return np.array([l.split()[1:4] for l in open(D+f) if l.startswith('v ')],float)
names=[l.strip()[:-4] for l in open('dl/list.txt') if l.strip().endswith('.obj')][1:]
B=verts('generic_neutral_mesh.obj'); uv=[];Fc=[];Ft=[];mat=[];cur=None;mats=[]
for l in open(D+'generic_neutral_mesh.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='vt': uv.append([float(p[1]),float(p[2])])
    elif p[0] in('usemtl','g','o'): cur=l.strip(); mats.append((cur,len(Fc)))
    elif p[0]=='f':
        q=[x.split('/') for x in p[1:]]; Fc.append([int(x[0])-1 for x in q]); Ft.append([int(x[1])-1 for x in q])
print(B.shape,B.min(0),B.max(0),len(uv),len(Fc),{len(f) for f in Fc},mats[:30])
M=np.stack([verts(n+'.obj')-B for n in names]).astype(np.float32); print(M.shape)
np.savez('w/ict.npz',B=B,M=M,names=np.array(names),uv=np.array(uv),F=np.array([f if len(f)==4 else f+[-1] for f in Fc]),Ft=np.array([f if len(f)==4 else f+[-1] for f in Ft]))
j=json.load(open(D+'vertex_indices.json')); print({k:(len(v) if hasattr(v,'__len__') else v) for k,v in j.items()})
